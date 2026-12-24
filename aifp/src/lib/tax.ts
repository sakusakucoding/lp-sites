import { INCOME_TAX_BRACKETS, RESIDENT, SURTAX } from "./rates.ts";

const man = 10_000;
const floor1000 = (n: number) => Math.max(0, Math.floor(n / 1000) * 1000);

/** 給与所得控除。最低額は2026・2027年が74万円、その後は69万円とみなす */
export function salaryDeduction(gross: number, year: number): number {
  const min = year <= 2027 ? 74 * man : 69 * man;
  const byFormula =
    gross <= 360 * man ? gross * 0.3 + 8 * man
    : gross <= 660 * man ? gross * 0.2 + 44 * man
    : gross <= 850 * man ? gross * 0.1 + 110 * man
    : 195 * man;
  return Math.min(gross, Math.max(min, byFormula));
}

/** 公的年金等控除（年金以外の所得が1,000万円以下の場合） */
export function pensionDeduction(pension: number, age: number): number {
  const min = age >= 65 ? 110 * man : 60 * man;
  const byFormula =
    pension <= 410 * man ? pension * 0.25 + 27.5 * man
    : pension <= 770 * man ? pension * 0.15 + 68.5 * man
    : pension <= 1000 * man ? pension * 0.05 + 145.5 * man
    : 195.5 * man;
  return Math.min(pension, Math.max(min, byFormula));
}

/** 給与と年金から合計所得金額を出す。hasYoungDependent は23歳未満の扶養親族がいるか */
export function totalIncome(o: { salary: number; pension: number; age: number; year: number; hasYoungDependent?: boolean }): number {
  const sd = salaryDeduction(o.salary, o.year);
  let pd = pensionDeduction(o.pension, o.age);
  // 2027年から、2つの控除の合計は280万円まで
  if (o.year >= 2027 && o.salary > 0 && o.pension > 0) pd = Math.max(0, pd - Math.max(0, sd + pd - 280 * man));
  const adjust = o.hasYoungDependent && o.salary > 850 * man ? (Math.min(o.salary, 1000 * man) - 850 * man) * 0.1 : 0;
  let salaryIncome = o.salary - sd - adjust;
  const pensionIncome = o.pension - pd;
  // 給与と年金の両方がある人の調整（最大10万円）
  if (salaryIncome > 0 && pensionIncome > 0)
    salaryIncome -= Math.max(0, Math.min(salaryIncome, 10 * man) + Math.min(pensionIncome, 10 * man) - 10 * man);
  return Math.max(0, salaryIncome) + pensionIncome;
}

export function basicDeduction(income: number, year: number): number {
  if (income > 2500 * man) return 0;
  if (income > 2450 * man) return 16 * man;
  if (income > 2400 * man) return 32 * man;
  if (income > 2350 * man) return 48 * man;
  if (year <= 2027) return income <= 489 * man ? 104 * man : income <= 655 * man ? 67 * man : 62 * man;
  return income <= 132 * man ? 99 * man : 62 * man;
}

function residentBasic(income: number): number {
  if (income > 2500 * man) return 0;
  if (income > 2450 * man) return 15 * man;
  if (income > 2400 * man) return 29 * man;
  return RESIDENT.basicDeduction;
}

/** 配偶者控除・配偶者特別控除 */
export function spouseDeduction(income: number, spouseIncome: number, spouseAge: number): { national: number; resident: number } {
  if (income > 1000 * man || spouseIncome > 133 * man) return { national: 0, resident: 0 };
  const step = (base: number) => (income <= 900 * man ? base : Math.ceil((base * (income <= 950 * man ? 2 : 1)) / 3 / man) * man);
  if (spouseIncome <= 62 * man)
    return spouseAge >= 70 ? { national: step(48 * man), resident: step(38 * man) } : { national: step(38 * man), resident: step(33 * man) };
  const table: [number, number][] = [[95, 38], [100, 36], [105, 31], [110, 26], [115, 21], [120, 16], [125, 11], [130, 6], [133, 3]];
  const base = (table.find(([upTo]) => spouseIncome <= upTo * man)?.[1] ?? 0) * man;
  return { national: step(base), resident: step(Math.min(base, 33 * man)) };
}

export function incomeTaxOf(taxable: number): number {
  const t = floor1000(taxable);
  const b = INCOME_TAX_BRACKETS.find((x) => t < x.upTo)!;
  return t * b.rate - b.minus;
}

export type TaxInput = {
  salary: number;
  pension: number;
  age: number;
  year: number;
  social: number;
  /** 同じ家計の配偶者。いなければ省略 */
  spouse?: { income: number; age: number };
  /** 16〜18歳 */
  dependentsGeneral?: number;
  /** 19〜22歳 */
  dependentsSpecific?: number;
  /** 16歳未満（住民税の非課税の判定だけに使う） */
  dependentsYoung?: number;
  /** 住宅ローン控除の額 */
  housingCredit?: number;
};
export type TaxResult = { income: number; incomeTax: number; residentTax: number };

export function calcTax(o: TaxInput): TaxResult {
  const general = o.dependentsGeneral ?? 0;
  const specific = o.dependentsSpecific ?? 0;
  const young = o.dependentsYoung ?? 0;
  const income = totalIncome({ ...o, hasYoungDependent: general + specific + young > 0 });
  const sp = o.spouse ? spouseDeduction(income, o.spouse.income, o.spouse.age) : { national: 0, resident: 0 };

  const taxable = floor1000(income - o.social - basicDeduction(income, o.year) - sp.national - general * 38 * man - specific * 63 * man);
  const beforeCredit = incomeTaxOf(taxable);
  const credit = o.housingCredit ?? 0;
  const usedCredit = Math.min(beforeCredit, credit);
  const incomeTax = Math.floor(((beforeCredit - usedCredit) * (1 + SURTAX)) / 100) * 100;

  // 住民税
  const spouseDependent = o.spouse !== undefined && o.spouse.income <= 62 * man;
  const heads = 1 + (spouseDependent ? 1 : 0) + general + specific + young;
  if (income <= (heads > 1 ? 35 * man * heads + 31 * man : 45 * man)) return { income, incomeTax, residentTax: 0 };
  const rTaxable = floor1000(income - o.social - residentBasic(income) - sp.resident - general * 33 * man - specific * 45 * man);
  // 調整控除：所得税との控除額の差の5%
  const gap = 5 * man + (sp.national > 0 ? sp.national - sp.resident : 0) + general * 5 * man + specific * 18 * man;
  const adjust =
    income > 2500 * man ? 0
    : rTaxable <= 200 * man ? Math.min(gap, rTaxable) * 0.05
    : Math.max((gap - (rTaxable - 200 * man)) * 0.05, 2_500);
  const noIncomePart = heads > 1 && income <= 35 * man * heads + 42 * man;
  const beforeR = noIncomePart ? 0 : Math.max(0, rTaxable * RESIDENT.rate - adjust);
  const rCredit = Math.min(credit - usedCredit, taxable * 0.05, 97_500);
  return { income, incomeTax, residentTax: Math.floor(Math.max(0, beforeR - rCredit) / 100) * 100 + RESIDENT.perCapita };
}

/** 退職金の税金（所得税＋住民税）。director は役員としての退職金か */
export function severanceTax(amount: number, years: number, director: boolean): number {
  const y = Math.max(1, Math.ceil(years));
  const deduction = y <= 20 ? Math.max(80 * man, 40 * man * y) : 800 * man + 70 * man * (y - 20);
  const rest = Math.max(0, amount - deduction);
  const taxable = floor1000(
    y > 5 ? rest / 2
    : director ? rest
    : rest <= 300 * man ? rest / 2 : 150 * man + (rest - 300 * man),
  );
  return Math.floor(incomeTaxOf(taxable) * (1 + SURTAX)) + Math.floor(taxable * RESIDENT.rate);
}
