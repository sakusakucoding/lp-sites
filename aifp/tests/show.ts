// 確認用：node tests/show.ts [家族名] で結果を表示
import { FAMILIES } from "./families.ts";
import { SCENARIOS } from "../src/lib/scenarios.ts";
import { simulate } from "../src/lib/simulate.ts";
import { bigExpenses, educationGoal, homeBudget, retirementGoal } from "../src/lib/goals.ts";
const m = (n: number) => Math.round(n / 10_000);
for (const [name, plan] of Object.entries(FAMILIES)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`\n■ ${name}`);
  for (const s of ["good", "base", "bad"] as const) {
    const r = simulate(plan, SCENARIOS[s]);
    const e = r.years.at(-1)!;
    console.log(s, "最後の残高(今の物価)", m(e.assets / e.inflation), "不足の年", r.shortageYear ?? "なし");
  }
  const r = simulate(plan, SCENARIOS.base);
  if (process.argv[2]) console.table(r.years.map((y) => ({ 年: y.year, 歳: y.selfAge, 給与: m(y.income.salary / y.inflation), 年金: m(y.income.pension / y.inflation), 税: m(y.expense.tax / y.inflation), 社保: m(y.expense.social / y.inflation), 生活: m(y.expense.living / y.inflation), 住居: m(y.expense.housing / y.inflation), 教育: m(y.expense.education / y.inflation), 残高: m(y.assets / y.inflation), 出来事: y.events.map((x) => x.label).join("・") })));
  const ed = educationGoal(plan);
  console.log("教育費", ed.children.map((c) => [m(c.total), m(c.college), c.monthlySaving && Math.round(c.monthlySaving)]), "ピーク", ed.peak);
  if (!plan.housing.loan && !plan.housing.ownCost) {
    const o = { year: 2030, rate: 0.012, years: 35, kind: "new-zeh" as const };
    console.log("家", homeBudget(plan, o, "comfortable"), homeBudget(plan, o, "limit"));
  }
  const g = retirementGoal(plan, SCENARIOS.base);
  console.log("老後 必要", m(g.needed), "見込み", m(g.expected), "差", m(g.gap), g.fixes ?? "");
  if (process.argv[2]) console.log(bigExpenses(r).map((x) => `${x.year} ${x.label} ${m(x.amount)}万`).join("\n"));
}
