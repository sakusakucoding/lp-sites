import { ASSUMED, CHILD_ALLOWANCE, COLLEGE, MULTI_CHILD_AID, SCHOOL } from "./rates.ts";
import type { Child } from "./types.ts";

/** 小学校入学の年を0とする学年。-3〜-1 幼稚園、0〜5 小、6〜8 中、9〜11 高、12〜 大学 */
export const grade = (c: Child, year: number) => year - (c.birthYear + 7 - (c.earlyBorn ? 1 : 0));

const collegeOf = (c: Child) => COLLEGE[c.college ?? "private-arts"];

/** 家計で養っている間か（生まれてから卒業まで） */
export const atHome = (c: Child, year: number) => year >= c.birthYear && grade(c, year) < 12 + collegeOf(c).years;

/** その年の教育費（今の物価） */
export function educationCost(c: Child, year: number, o: { dependents: number; daycare: boolean }): { amount: number; label?: string } {
  if (year < c.birthYear) return { amount: 0 };
  const g = grade(c, year);
  if (g < -3) return { amount: o.daycare && year > c.birthYear ? ASSUMED.daycareUnder3 : 0 };
  if (g < 0) return { amount: SCHOOL.kinder[c.kinder ?? "private"], label: g === -3 ? "入園" : undefined };
  if (g < 6) return { amount: SCHOOL.elementary[c.elementary ?? "public"], label: g === 0 ? "小学校入学" : undefined };
  if (g < 9) return { amount: SCHOOL.junior[c.junior ?? "public"], label: g === 6 ? "中学校入学" : undefined };
  if (g < 12) return { amount: SCHOOL.high[c.high ?? "public"], label: g === 9 ? "高校入学" : undefined };
  const col = collegeOf(c);
  const n = g - 12;
  if (n >= col.years) return { amount: 0 };
  let entrance: number = n === 0 ? col.entrance : 0;
  let annual: number = col.annual;
  if (o.dependents >= 3) {
    const aid = c.college === "national" ? MULTI_CHILD_AID.national : MULTI_CHILD_AID.private;
    entrance = Math.max(0, entrance - aid.entrance);
    annual = Math.max(0, annual - aid.annual);
  }
  return { amount: entrance + annual + (c.away ? col.awayExtra : 0), label: n === 0 ? "大学などに入学" : undefined };
}

/** その年の児童手当の合計。22歳になる年度までの子を上から数えて3人目以降は増額 */
export function childAllowance(children: Child[], year: number): number {
  const counted = children.filter((c) => c.birthYear <= year && grade(c, year) < 16).sort((a, b) => a.birthYear - b.birthYear);
  return counted.reduce((sum, c, i) => {
    if (grade(c, year) >= 12) return sum;
    const monthly = i >= 2 ? CHILD_ALLOWANCE.third : year - c.birthYear < 3 ? CHILD_ALLOWANCE.under3 : CHILD_ALLOWANCE.older;
    return sum + monthly * (year === c.birthYear ? 6 : 12);
  }, 0);
}
