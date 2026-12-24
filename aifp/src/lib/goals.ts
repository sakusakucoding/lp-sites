import { atHome, educationCost, grade } from "./education.ts";
import { SCENARIOS } from "./scenarios.ts";
import { simulate, type Result, type Year } from "./simulate.ts";
import type { HouseKind } from "./rates.ts";
import type { Plan, Scenario, ScenarioName } from "./types.ts";

export const TARGETS = {
  comfortable: { housingRatio: 0.2, scenario: "bad" },
  limit: { housingRatio: 0.25, scenario: "base" },
  reserveMonths: 6,
} as const;

/** ok を満たす最大の値（ok は小さい値ほど満たしやすいこと）。0でも満たさなければ undefined */
export function maxOk(hi: number, step: number, ok: (v: number) => boolean): number | undefined {
  if (!ok(0)) return undefined;
  let lo = 0;
  let top = Math.floor(hi / step);
  while (lo < top) {
    const mid = Math.ceil((lo + top) / 2);
    if (ok(mid * step)) lo = mid;
    else top = mid - 1;
  }
  return lo * step;
}
/** ok を満たす最小の値（大きい値ほど満たしやすいこと） */
export function minOk(hi: number, step: number, ok: (v: number) => boolean): number | undefined {
  let lo = 0;
  let top = Math.floor(hi / step);
  if (!ok(top * step)) return undefined;
  while (lo < top) {
    const mid = Math.floor((lo + top) / 2);
    if (ok(mid * step)) top = mid;
    else lo = mid + 1;
  }
  return lo * step;
}

// ── 1. 教育費 ─────────────────────────────
export type EducationGoal = {
  children: { total: number; college: number; monthlySaving?: number }[];
  total: number;
  /** すべての子を合わせて最もかかる年（今の物価） */
  peak?: { year: number; amount: number };
};
/** 今年から先にかかる教育費（今の物価）。monthlySaving は大学分を入学までに用意する場合の月額（運用なし） */
export function educationGoal(plan: Plan): EducationGoal {
  const byYear = new Map<number, number>();
  const children = plan.children.map((c) => {
    let total = 0;
    let college = 0;
    for (let y = plan.startYear; atHome(c, y) || y < c.birthYear; y++) {
      const dependents = plan.children.filter((x) => atHome(x, y)).length;
      const { amount } = educationCost(c, y, { dependents, daycare: false });
      total += amount;
      if (grade(c, y) >= 12) college += amount;
      byYear.set(y, (byYear.get(y) ?? 0) + amount);
    }
    const months = -(grade(c, plan.startYear) - 12) * 12;
    return { total, college, monthlySaving: college > 0 && months > 0 ? college / months : undefined };
  });
  const top = [...byYear].sort((a, b) => b[1] - a[1])[0];
  return { children, total: children.reduce((s, c) => s + c.total, 0), peak: top && top[1] > 0 ? { year: top[0], amount: top[1] } : undefined };
}

// ── 2. 家の予算 ────────────────────────────
export type HomeOptions = { year: number; rate: number; years: number; kind: HouseKind; downPayment?: number };
export type HomeBudget = {
  price?: number;
  /** 上限を決めている条件。none は家を買わなくても貯蓄が足りない */
  reason: "ratio" | "assets" | "none" | "max";
};
const MAX_PRICE = 300_000_000;

const withHome = (plan: Plan, o: HomeOptions, price: number): Plan => ({
  ...plan,
  housing: { ...plan.housing, purchase: { ...o, price } },
});
const reserveOf = (plan: Plan, y: Year) => plan.monthlyLiving * TARGETS.reserveMonths * y.inflation;

function checkHome(plan: Plan, o: HomeOptions, price: number, ratio: number, sc: Scenario) {
  const years = simulate(withHome(plan, o, price), sc).years.filter((y) => y.year >= o.year);
  // 購入の翌年（頭金や諸費用を含まない最初の年）の住居費で判定する
  const next = years[1];
  return {
    ratio: price === 0 || (next !== undefined && next.expense.housing <= next.takeHome * ratio),
    assets: years.every((y) => y.assets >= reserveOf(plan, y)),
  };
}

export function homeBudget(plan: Plan, o: HomeOptions, level: "comfortable" | "limit", scenarios: Record<ScenarioName, Scenario> = SCENARIOS, ratio: number = TARGETS[level].housingRatio): HomeBudget {
  const t = { housingRatio: ratio };
  const sc = scenarios[TARGETS[level].scenario];
  const step = 100_000;
  const price = maxOk(MAX_PRICE, step, (v) => {
    const c = checkHome(plan, o, v, t.housingRatio, sc);
    return c.ratio && c.assets;
  });
  if (price === undefined || price === 0) return { price: undefined, reason: "none" };
  if (price >= MAX_PRICE) return { price, reason: "max" };
  return { price, reason: checkHome(plan, o, price + step, t.housingRatio, sc).ratio ? "assets" : "ratio" };
}

// ── 3. 老後 ──────────────────────────────
export type RetirementGoal = {
  /** 退職した年の翌年の初めに必要な額と、そのときの見込み額（どちらも今の物価） */
  needed: number;
  expected: number;
  gap: number;
  /** 不足をなくす方法。それだけでは足りないときは undefined */
  fixes?: { saveMonthly?: number; workYears?: number; cutMonthly?: number };
};

export function neededAt(result: Result, plan: Plan, sc: Scenario): { needed: number; expected: number } {
  const retireYear = plan.self.birthYear + plan.self.retireAge;
  const after = result.years.filter((y) => y.year > retireYear);
  if (after.length === 0) return { needed: 0, expected: 0 };
  const last = result.years.find((y) => y.year === retireYear);
  const start = last ? { assets: last.assets, invest: last.invest, inflation: last.inflation } : { assets: plan.cash + plan.invest, invest: plan.invest, inflation: 1 };
  const share = start.assets > 0 ? Math.min(1, Math.max(0, start.invest / start.assets)) : 0;
  const r = share * sc.investReturn + (1 - share) * sc.cashReturn;
  // 後ろの年から順に、「その年の初めにいくらあれば最後まで足りるか」を求める
  let need = 0;
  for (const y of [...after].reverse()) need = Math.max(0, (need - y.net) / (1 + r));
  return { needed: need / start.inflation, expected: start.assets / start.inflation };
}

export function retirementGoal(plan: Plan, sc: Scenario): RetirementGoal {
  const result = simulate(plan, sc);
  const { needed, expected } = neededAt(result, plan, sc);
  const gap = expected - needed;
  if (gap >= 0) return { needed, expected, gap };

  const enough = (p: Plan) => simulate(p, sc).years.every((y) => y.year <= p.self.birthYear + p.self.retireAge || y.assets >= 0);
  const working = plan.startYear - plan.self.birthYear <= plan.self.retireAge && plan.self.work !== "none";
  const saveMonthly = working ? minOk(plan.monthlyLiving, 1_000, (v) => enough({ ...plan, monthlyLiving: plan.monthlyLiving - v })) : undefined;
  const cutMonthly = minOk(plan.retiredMonthlyLiving, 1_000, (v) => enough({ ...plan, retiredMonthlyLiving: plan.retiredMonthlyLiving - v }));
  let workYears: number | undefined;
  if (working)
    for (let n = 1; plan.self.retireAge + n <= 80; n++)
      if (enough({ ...plan, self: { ...plan.self, retireAge: plan.self.retireAge + n } })) {
        workYears = n;
        break;
      }
  return { needed, expected, gap, fixes: { saveMonthly, cutMonthly, workYears } };
}

/** 大きな支出の一覧（1件で min 以上、今の物価） */
export function bigExpenses(result: Result, min = 500_000) {
  return result.years.flatMap((y) =>
    y.events
      .filter((e) => e.amount !== undefined && e.amount / y.inflation >= min)
      .map((e) => ({ year: y.year, age: y.selfAge, label: e.label, amount: e.amount! / y.inflation })),
  );
}
