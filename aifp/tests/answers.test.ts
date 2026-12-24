import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlan, emptyAnswers, isComplete, parseField, parseSaved, QUESTIONS, startYearOf, visibleQuestions, type Answers } from "../src/lib/answers.ts";
import { simulate } from "../src/lib/simulate.ts";

const now = new Date("2026-12-22T12:00:00+09:00");
const base = (v: Answers["v"], o: Partial<Answers> = {}): Answers => ({
  ...emptyAnswers(),
  v: { birth: 1988, work: "employee", gross: 6_500_000, spouse: "no", "children.done": true, living: 200_000, home: "rent", rent: 100_000, "rentPage.done": true, buy: 0, cash: 4_000_000, "investPage.done": true, retire: 65, old: "x1", "events.done": true, ...v },
  ...o,
});

test("質問は、独身なら短く、最大でも16問前後", () => {
  assert.ok(isComplete(base({})));
  assert.equal(visibleQuestions(base({})).length, 14);
  const full = base({ spouse: "yes" }, { children: [{ birthYear: 2020 }] });
  assert.equal(visibleQuestions(full).length, 17);
  assert.ok(!isComplete(full));
});

test("年の後半は翌年から計算する", () => {
  assert.equal(startYearOf(now), 2027);
  assert.equal(startYearOf(new Date("2027-03-01")), 2027);
});

test("すべての選択肢・「わからない」で計算できる", () => {
  for (const q of QUESTIONS.filter((x) => x.kind === "choice")) {
    const start = base(q.id.startsWith("spouse") ? { spouse: "yes", spouseBirth: 1990, spouseWork: "none" } : {}, { children: [{ birthYear: 2020 }], v: undefined as never });
    const a = { ...start, v: { ...base({ spouse: "yes", spouseBirth: 1990, spouseWork: "none", path: "arts" }).v } };
    const options = typeof q.options === "function" ? q.options(a) : q.options!;
    for (const o of options) {
      const b = buildPlan({ ...a, v: { ...a.v, [q.id]: o.value } }, now);
      const y = simulate(b.plan, b.scenarios.base).years;
      assert.ok(y.length > 20 && y.every((r) => Number.isFinite(r.assets)), `${q.id} ${o.label}`);
    }
    if (q.unknown) {
      const b = buildPlan({ ...a, src: { [q.id]: "unknown" } }, now);
      assert.ok(simulate(b.plan, b.scenarios.base).years.every((r) => Number.isFinite(r.assets)), q.id);
      assert.equal(b.guessed.length, 1, q.id);
    }
  }
});

test("家の価格が空欄なら、無理のない額を当てはめる", () => {
  const b = buildPlan(base({ buy: 5 }), now);
  assert.equal(b.autoPrice, "comfortable");
  assert.ok(b.plan.housing.purchase!.price > 0);
  assert.equal(buildPlan(base({ buy: 5, price: 40_000_000 }), now).plan.housing.purchase!.price, 40_000_000);
  assert.equal(buildPlan(base({}), now).plan.housing.purchase, undefined);
});

test("結婚の予定：その年から配偶者の収入と年金が入る", () => {
  const b = buildPlan(base({ spouse: "plan", marriageIn: 3, spouseBirth: 1990, spouseWork: "employee", spouseGross: 4_000_000 }), now);
  const y = simulate(b.plan, b.scenarios.base).years;
  assert.ok(y[3].income.salary > y[2].income.salary + 3_500_000);
  const solo = buildPlan(base({}), now);
  const s = simulate(solo.plan, solo.scenarios.base).years;
  assert.ok(y.find((r) => r.selfAge === 72)!.income.pension > s.find((r) => r.selfAge === 72)!.income.pension * 1.6);
});

test("50歳以上の定期便は、これからの加入分を引いて使う", () => {
  const young = buildPlan(base({ kosei: 500_000 }), now).plan.self.pension!.earnedKosei;
  assert.equal(young, 500_000);
  const older = buildPlan(base({ birth: 1970, kosei: 1_200_000 }), now).plan.self.pension!.earnedKosei!;
  assert.ok(older < 1_200_000 && older > 1_000_000, String(older));
});

test("数字の入力：全角・カンマ・範囲", () => {
  const f = { id: "x", label: "", unit: "万円", scale: 10_000, min: 0, max: 1000 };
  assert.equal(parseField(f, "１，２").value, 120_000);
  assert.equal(parseField({ ...f, scale: 0.01 }, "1.2").value, 0.012);
  assert.ok(parseField(f, "2000").error);
  assert.ok(parseField(f, "abc").error);
  assert.ok(parseField(f, "").error);
  assert.deepEqual(parseField({ ...f, optional: true }, ""), {});
});

test("書き出したファイルは同じ内容で戻り、別のファイルは断る", () => {
  const a = base({ gross: 7_000_000 }, { children: [{ birthYear: 2020, early: true, path: "public", away: false }], events: [{ key: "car", name: "車", amount: 2_000_000, year: 2030, every: 8, until: 2060 }] });
  assert.deepEqual(buildPlan(parseSaved(JSON.stringify(a)), now), buildPlan(a, now));
  for (const bad of ["", "{}", "[]", '{"version":2,"v":{}}', '{"version":1}']) assert.throws(() => parseSaved(bad));
  assert.deepEqual(parseSaved('{"version":1,"v":{"x":null},"children":[{"birthYear":"a"}],"events":[{}]}').children, []);
});
