import { test } from "node:test";
import assert from "node:assert/strict";
import { takeHome } from "../src/lib/takehome.ts";
import { basicDeduction, pensionDeduction, salaryDeduction, severanceTax, spouseDeduction } from "../src/lib/tax.ts";
import { basicPension, koseiFrom, timingFactor, workingCut } from "../src/lib/pension.ts";
import { childAllowance, educationCost, grade } from "../src/lib/education.ts";
import { monthlyPayment, payYear } from "../src/lib/loan.ts";
import type { Child, Person } from "../src/lib/types.ts";

const near = (a: number, b: number, tol: number, msg = "") => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} は ${b}±${tol} の外`);
const within = (a: number, b: number, pct: number, msg = "") => near(a, b, Math.abs(b) * pct, msg);

test("控除：国税庁の表と区分の境目", () => {
  assert.equal(salaryDeduction(2_200_000, 2026), 740_000);
  assert.equal(salaryDeduction(3_600_000, 2026), 1_160_000);
  assert.equal(salaryDeduction(6_600_000, 2026), 1_760_000);
  assert.equal(salaryDeduction(9_000_000, 2026), 1_950_000);
  assert.equal(basicDeduction(4_890_000, 2026), 1_040_000);
  assert.equal(basicDeduction(4_890_001, 2026), 670_000);
  assert.equal(basicDeduction(4_000_000, 2028), 620_000);
  assert.equal(3_500_000 - pensionDeduction(3_500_000, 65), 2_350_000); // 国税庁 No.1600 の計算例
  assert.deepEqual(spouseDeduction(5_000_000, 0, 40), { national: 380_000, resident: 330_000 });
  assert.equal(spouseDeduction(9_200_000, 0, 40).national, 260_000);
  assert.equal(spouseDeduction(9_700_000, 1_000_000, 40).national, 120_000);
});

test("手取り：手計算と一致（35歳・年収500万・独身）", () => {
  const p: Person = { birthYear: 1991, work: "employee", gross: 5_000_000, retireAge: 65 };
  const r = takeHome(p, 2026);
  near(r.social, 734_500, 1); // 健保・支援金 252,000 ＋ 厚年 457,500 ＋ 雇用 25,000
  assert.equal(r.incomeTax, 91_100);
  assert.equal(r.residentTax, 242_000);
  near(r.net, 3_932_400, 1);
});

test("会社役員は雇用保険料だけが会社員と違う", () => {
  const base = { birthYear: 1981, gross: 9_000_000, retireAge: 65 };
  const e = takeHome({ ...base, work: "employee" }, 2026);
  const d = takeHome({ ...base, work: "director" }, 2026);
  near(e.social - d.social, 45_000, 1);
  assert.ok(d.net > e.net);
  // 雇用保険に入る兼務役員は会社員と同じ
  assert.deepEqual(takeHome({ ...base, work: "director", employmentInsurance: true }, 2026), e);
});

test("手取りは年収が増えれば増える（200万〜4,000万円）", () => {
  let prev = 0;
  for (let g = 2_000_000; g <= 40_000_000; g += 100_000) {
    const net = takeHome({ birthYear: 1980, work: "director", gross: g, retireAge: 65 }, 2026).net;
    // 年収2,545万円を超えると基礎控除が段階的に減るため、制度上その境目だけ手取りが少し下がる
    const cliff = [2350, 2400, 2450, 2500].some((x) => g - 100_000 - 1_950_000 <= x * 10_000 && g - 1_950_000 > x * 10_000);
    assert.ok(net > prev - (cliff ? 35_000 : 0), `年収${g} ${net - prev}`);
    prev = net;
  }
});

test("退職金：38年勤続は軽減あり、役員5年以下は軽減なし", () => {
  assert.equal(severanceTax(20_000_000, 38, false), 0);
  near(severanceTax(25_000_000, 38, false), 345_072, 1);
  near(severanceTax(10_000_000, 5, true), 2_029_284, 1);
  assert.ok(severanceTax(10_000_000, 5, true) > severanceTax(10_000_000, 6, true));
});

test("年金：厚生労働省のモデル（平均45.5万円・40年）と10%以内", () => {
  const model = 237_279 - 70_608 * 2; // 夫婦の標準的な年金額から基礎年金2人分を引いた月額
  within(koseiFrom(455_000 * 480) / 12, model, 0.1);
  assert.equal(basicPension(), 847_296);
  near(timingFactor(60), 0.76, 1e-9);
  near(timingFactor(70), 1.42, 1e-9);
  near(timingFactor(75), 1.84, 1e-9);
  near(workingCut(1_200_000, 7_200_000), 300_000, 1);
  assert.equal(workingCut(1_200_000, 6_000_000), 0);
});

test("教育費：文部科学省の15年間の合計と10%以内", () => {
  const sum = (c: Child) => Array.from({ length: 15 }, (_, i) => educationCost(c, c.birthYear + 4 + i, { dependents: 1, daycare: false }).amount).reduce((a, b) => a + b, 0);
  const tuition = { public: 45_272 * 3, private: 279_170 * 3 }; // 支援の拡充で差し引いた授業料を戻して比べる
  within(sum({ birthYear: 2020, kinder: "public", college: "none" }) + tuition.public, 6_140_000, 0.1, "すべて公立");
  within(sum({ birthYear: 2020, kinder: "private", elementary: "private", junior: "private", high: "private", college: "none" }) + tuition.private, 19_690_000, 0.1, "すべて私立");
});

test("学年：早生まれは1年早い", () => {
  assert.equal(grade({ birthYear: 2020 }, 2027), 0);
  assert.equal(grade({ birthYear: 2020, earlyBorn: true }, 2026), 0);
});

test("大学：扶養3人以上なら減免、下宿なら加算", () => {
  const c: Child = { birthYear: 2008, college: "national" };
  const at = (dependents: number, away = false) => educationCost({ ...c, away }, 2027, { dependents, daycare: false }).amount;
  assert.equal(at(1), 282_000 + 535_800);
  assert.equal(at(3), 2_000);
  assert.equal(at(1, true) - at(1), 598_100);
});

test("児童手当：3人目は月3万円、高校卒業で終わる", () => {
  const kids: Child[] = [{ birthYear: 2015 }, { birthYear: 2018 }, { birthYear: 2025 }];
  assert.equal(childAllowance(kids, 2027), (10_000 + 10_000 + 30_000) * 12);
  assert.equal(childAllowance([{ birthYear: 2008 }], 2027), 0);
});

test("ローン：3,000万円・1%・35年は月84,685円", () => {
  near(monthlyPayment(30_000_000, 0.01, 35), 84_685, 1);
  let b = 30_000_000;
  for (let y = 35; y > 0; y--) b = payYear(b, 0.01, y).end;
  assert.equal(b, 0);
});
