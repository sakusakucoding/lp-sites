import { test } from "node:test";
import assert from "node:assert/strict";
import { FAMILIES } from "./families.ts";
import { SCENARIOS } from "../src/lib/scenarios.ts";
import { simulate } from "../src/lib/simulate.ts";
import { educationGoal, homeBudget, retirementGoal, TARGETS } from "../src/lib/goals.ts";
import type { Plan, ScenarioName } from "../src/lib/types.ts";

const names = Object.keys(SCENARIOS) as ScenarioName[];
const last = (p: Plan, s: ScenarioName) => {
  const y = simulate(p, SCENARIOS[s]).years.at(-1)!;
  return y.assets / y.inflation;
};
const home = { year: 2030, rate: 0.012, years: 35, kind: "new-zeh" as const };

for (const [name, plan] of Object.entries(FAMILIES)) {
  test(`${name}：毎年の残高のつじつまが合う`, () => {
    for (const s of names) {
      let before = plan.cash + plan.invest;
      for (const y of simulate(plan, SCENARIOS[s]).years) {
        assert.ok(Math.abs(before + y.net + y.returns - y.assets) < 1, `${s} ${y.year}`);
        for (const v of [...Object.values(y.income), ...Object.values(y.expense), y.assets]) assert.ok(Number.isFinite(v));
        for (const v of [...Object.values(y.income), ...Object.values(y.expense)]) assert.ok(v >= 0, `${s} ${y.year} ${v}`);
        assert.ok(y.invest >= 0);
        before = y.assets;
      }
    }
  });
  test(`${name}：楽観 ＞ 標準 ＞ 悲観、同じ回答なら同じ結果`, () => {
    assert.ok(last(plan, "good") > last(plan, "base") && last(plan, "base") > last(plan, "bad"));
    assert.deepEqual(simulate(plan, SCENARIOS.base), simulate(plan, SCENARIOS.base));
  });
}

test("家の予算：無理のない額は上限額以下で、上限額は条件を満たす", () => {
  for (const name of ["独身会社員", "共働き子2人", "会社役員"]) {
    const plan = FAMILIES[name];
    const a = homeBudget(plan, home, "comfortable").price!;
    const b = homeBudget(plan, home, "limit").price!;
    assert.ok(a > 0 && a <= b, name);
    const years = simulate({ ...plan, housing: { ...plan.housing, purchase: { ...home, price: b } } }, SCENARIOS.base).years.filter((y) => y.year >= home.year);
    assert.ok(years[1].expense.housing <= years[1].takeHome * TARGETS.limit.housingRatio);
    assert.ok(years.every((y) => y.assets > 0));
  }
});

test("家を買うと老後の余裕が減る（3つの問いが連動する）", () => {
  const plan = FAMILIES["共働き子2人"];
  const gap = (price: number) => retirementGoal({ ...plan, housing: { ...plan.housing, purchase: { ...home, price } } }, SCENARIOS.base).gap;
  assert.ok(gap(60_000_000) < gap(40_000_000));
});

test("貯蓄が足りないと、家の予算は「難しい」になる", () => {
  const poor = { ...FAMILIES["独身会社員"], monthlyLiving: 260_000, cash: 0, invest: 0 };
  assert.deepEqual(homeBudget(poor, home, "limit"), { price: undefined, reason: "none" });
});

test("老後：不足の判定が表と一致し、提案どおりにすると不足がなくなる", () => {
  const plan: Plan = { ...FAMILIES["独身会社員"], monthlyLiving: 190_000, retiredMonthlyLiving: 170_000 };
  const g = retirementGoal(plan, SCENARIOS.base);
  const r = simulate(plan, SCENARIOS.base);
  assert.ok(g.gap < 0 && r.shortageYear !== undefined);
  assert.ok(g.fixes?.saveMonthly && g.fixes.cutMonthly && g.fixes.workYears);
  const ok = (p: Plan) => simulate(p, SCENARIOS.base).years.at(-1)!.assets >= 0;
  assert.ok(ok({ ...plan, monthlyLiving: plan.monthlyLiving - g.fixes.saveMonthly }));
  assert.ok(!ok({ ...plan, monthlyLiving: plan.monthlyLiving - g.fixes.saveMonthly + 2_000 }));
  assert.ok(ok({ ...plan, retiredMonthlyLiving: plan.retiredMonthlyLiving - g.fixes.cutMonthly }));
  assert.ok(ok({ ...plan, self: { ...plan.self, retireAge: 65 + g.fixes.workYears } }));
});

test("教育費：これから生まれる子も数える", () => {
  const plan: Plan = { ...FAMILIES["独身会社員"], children: [{ birthYear: 2030, college: "national" }] };
  const g = educationGoal(plan);
  assert.ok(g.total > 7_000_000 && g.total < 10_000_000, String(g.total));
  assert.equal(g.peak!.year, 2049);
});

test("退職の翌年も、前年の所得にかかる住民税が残る", () => {
  const plan = FAMILIES["会社役員"];
  const years = simulate(plan, SCENARIOS.base).years;
  const first = years.find((y) => y.selfAge === 71)!;
  const second = years.find((y) => y.selfAge === 72)!;
  assert.ok(first.expense.tax > second.expense.tax + 300_000);
});
