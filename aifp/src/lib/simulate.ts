import { ASSUMED, HOUSEHOLD_WEIGHT, HOUSING_CREDIT, PENSION, SOCIAL } from "./rates.ts";
import { atHome, childAllowance, educationCost } from "./education.ts";
import { payYear } from "./loan.ts";
import { basicPension, koseiFrom, pastKosei, timingFactor, workingCut } from "./pension.ts";
import { companySocial, hasCompanyInsurance, hasEmploymentInsurance, localHealth, pensionablePay, seniorCare } from "./social.ts";
import { calcTax, severanceTax, totalIncome } from "./tax.ts";
import type { Person, Plan, Scenario } from "./types.ts";

/** 1年分の結果。金額はすべて将来の実額。inflation で割ると今の物価になる */
export type Year = {
  year: number;
  selfAge: number;
  spouseAge?: number;
  childAges: number[];
  inflation: number;
  /** その年の出来事。amount は一時的な支出（実額） */
  events: { label: string; amount?: number }[];
  income: { salary: number; pension: number; allowance: number; severance: number; other: number; total: number };
  expense: { tax: number; social: number; living: number; housing: number; education: number; events: number; total: number };
  /** 運用益を含まない収支 */
  net: number;
  returns: number;
  cash: number;
  invest: number;
  assets: number;
  loanBalance: number;
  /** 収入から税と社会保険料を引いた額（退職金を除く） */
  takeHome: number;
};
export type Result = { years: Year[]; estimated: string[]; shortageYear?: number };

const weight = (n: number) => HOUSEHOLD_WEIGHT[Math.min(n, HOUSEHOLD_WEIGHT.length - 1)];

/** その年の額面年収（今の物価）。働いていなければ0 */
function grossAt(p: Person, year: number, startYear: number, wageGap: number): number {
  const age = year - p.birthYear;
  if (p.work === "none" || age > p.retireAge) return 0;
  const lag = (1 + wageGap) ** (year - startYear);
  const step = p.payPlan?.filter((s) => s.age <= age).sort((a, b) => b.age - a.age)[0];
  if (step) return step.gross * lag;
  const raise = p.realRaise ?? (p.work === "employee" ? ASSUMED.employeeRaise : 0);
  const startAge = startYear - p.birthYear;
  const raisedYears = Math.max(0, Math.min(age, 55) - Math.min(startAge, 55));
  // もう60歳を過ぎている人の年収は、すでに下がった後とみなす
  const after60 = age > 60 && startAge <= 60 ? (p.after60Ratio ?? (p.work === "employee" ? ASSUMED.after60PayRatio : 1)) : 1;
  return p.gross * (1 + raise) ** raisedYears * after60 * lag;
}

export function simulate(plan: Plan, sc: Scenario): Result {
  const endAge = plan.endAge ?? 95;
  const people = plan.spouse ? [plan.self, plan.spouse] : [plan.self];
  const lastYear = Math.max(...people.map((p) => p.birthYear)) + endAge;
  const estimated: string[] = [];
  const joinYear = [plan.startYear, plan.marriageYear ?? plan.startYear];
  const state = people.map((p, i) => {
    const past = pastKosei(p, joinYear[i]);
    if (past.estimated && p.pension?.annualOverride === undefined) estimated.push(i === 0 ? "本人の年金" : "配偶者の年金");
    return { kosei: past.annual, prevIncome: undefined as number | undefined, prevResident: undefined as number | undefined };
  });

  let cash = plan.cash;
  let invest = plan.invest;
  let loan = plan.housing.loan ? { ...plan.housing.loan } : undefined;
  let home: { balance: number; rate: number; years: number } | undefined;
  const purchase = plan.housing.purchase;
  const baseSize = joinYear.slice(0, people.length).filter((y) => y <= plan.startYear).length + plan.children.filter((c) => atHome(c, plan.startYear)).length;
  const years: Year[] = [];

  for (let year = plan.startYear; year <= lastYear; year++) {
    const i = year - plan.startYear;
    const infl = (1 + sc.inflation) ** i;
    const labels: Year["events"] = [];
    const within = people.map((p) => year - p.birthYear <= endAge);
    const alive = people.map((_, k) => within[k] && year >= joinYear[k]);
    if (plan.marriageYear === year && people.length === 2) labels.push({ label: "結婚" });
    const kids = plan.children.filter((c) => atHome(c, year));
    const rateAdd = i >= ASSUMED.loanRateRiseAfter ? sc.loanRateRise : 0;

    // ── 収入（ここから税までは今の物価で計算し、最後に実額へ直す）
    const base = people.map((p, k) => {
      const age = year - p.birthYear;
      const gross = alive[k] ? grossAt(p, year, plan.startYear, sc.wageGap) : 0;
      const working = gross > 0;
      const insured = working && hasCompanyInsurance(p);
      const bonus = p.gross > 0 ? gross * ((p.bonus ?? 0) / p.gross) : 0;
      const pensionable = insured && age < 70 ? pensionablePay(gross, bonus, year) : 0;
      // 年金
      const startAge = p.pension?.startAge ?? 65;
      const part = age > startAge ? 1 : age === startAge ? 0.5 : 0;
      const index = (1 + sc.pensionGap) ** i;
      let basic = 0;
      let kosei = 0;
      if (alive[k] && part > 0) {
        if (p.pension?.annualOverride !== undefined) basic = p.pension.annualOverride * timingFactor(startAge) * index * part;
        else {
          basic = basicPension(p.pension?.basicMonths) * timingFactor(startAge) * index * part;
          const full = state[k].kosei * timingFactor(startAge) * index;
          kosei = (full - workingCut(full, insured ? pensionablePay(gross, bonus, year) : 0)) * part;
        }
      }
      return { p, k, age, gross, working, insured, bonus, pensionable, basic, kosei, net: p.work === "other" && working ? (p.netOverride ?? 0) : undefined };
    });
    // 遺族厚生年金（非課税）：亡くなった人の厚生年金の4分の3と自分の厚生年金の差
    let survivor = 0;
    if (people.length === 2 && within[0] !== within[1] && year >= joinYear[1]) {
      const live = within[0] ? 0 : 1;
      const index = (1 + sc.pensionGap) ** i;
      survivor = Math.max(0, state[1 - live].kosei * PENSION.survivorRatio * index - base[live].kosei);
    }

    // ── 社会保険料
    const incomes = base.map((b) => (b.net !== undefined ? 0 : totalIncome({ salary: b.gross, pension: b.basic + b.kosei, age: b.age, year })));
    const social = base.map((b) => {
      if (!alive[b.k] || b.net !== undefined) return 0;
      let s = companySocial({ gross: b.gross, bonus: b.bonus, age: b.age, year, insured: b.insured, employment: b.working && hasEmploymentInsurance(b.p), healthRate: b.p.healthRate });
      const revenue = b.gross + b.basic + b.kosei;
      const other = base[1 - b.k];
      const dependent = !b.insured && other !== undefined && other.insured && other.age < 75 && b.age < 75 && revenue < (b.age >= 60 ? 1_800_000 : 1_300_000);
      if (!(b.insured && b.age < 75) && !dependent) s += localHealth(state[b.k].prevIncome ?? incomes[b.k], b.age);
      if (b.age >= 65) s += seniorCare(state[b.k].prevIncome ?? incomes[b.k]);
      // 国民年金：会社の年金にも、会社員の扶養（第3号）にも入らない60歳未満
      if (b.age < 60 && !b.insured && !(dependent && other.age < 65)) s += SOCIAL.nationalPensionMonthly * 12;
      return s;
    });

    // ── 住宅
    let housing = 0; // 実額
    let creditNominal = 0;
    if (loan) {
      const r = payYear(loan.balance, loan.rate + rateAdd, loan.years);
      housing += r.paid;
      loan = r.end > 0 ? { ...loan, balance: r.end, years: loan.years - 1 } : undefined;
      const h = plan.housing.loan!;
      if (h.creditUntil && year <= h.creditUntil) creditNominal = Math.min(r.end, h.creditLimit ?? 20_000_000) * HOUSING_CREDIT.rate;
    }
    const bought = purchase !== undefined && year >= purchase.year;
    if (!bought) housing += (plan.housing.monthlyRent * 12 + (plan.housing.ownCost ?? 0)) * infl;
    else {
      if (year === purchase.year) {
        const price = purchase.price * infl;
        const down = Math.min(price, (purchase.downPayment ?? purchase.price * 0.1) * infl);
        housing += down + price * ASSUMED.purchaseCostRate;
        home = { balance: price - down, rate: purchase.rate, years: purchase.years };
        if (purchase.price > 0) labels.push({ label: "住宅の購入（頭金と諸費用）", amount: down + price * ASSUMED.purchaseCostRate });
      }
      housing += purchase.price * ASSUMED.ownershipCostRate * infl;
      if (home) {
        const r = payYear(home.balance, home.rate + rateAdd, home.years);
        housing += r.paid;
        home = r.end > 0 ? { ...home, balance: r.end, years: home.years - 1 } : undefined;
        const kind = HOUSING_CREDIT.kinds[purchase.kind];
        const young = plan.children.some((c) => c.birthYear <= purchase.year && purchase.year - c.birthYear < 19) || (people.length === 2 && people.some((p) => purchase.year - p.birthYear < 40));
        if (purchase.year <= HOUSING_CREDIT.lastMoveInYear && year < purchase.year + kind.years)
          creditNominal += Math.min(r.end, kind.limit[young ? 1 : 0]) * HOUSING_CREDIT.rate;
      }
    }

    // ── 税金。子の扶養とローン控除は所得の多い方につける
    const main = incomes.length === 2 && incomes[1] > incomes[0] ? 1 : 0;
    const ages = kids.map((c) => year - c.birthYear);
    const taxes = base.map((b) => {
      if (!alive[b.k] || b.net !== undefined) return { incomeTax: 0, residentTax: 0, income: 0 };
      const o = 1 - b.k;
      return calcTax({
        salary: b.gross, pension: b.basic + b.kosei, age: b.age, year, social: social[b.k],
        spouse: b.k === main && people.length === 2 && alive[o] && base[o].net === undefined ? { income: incomes[o], age: base[o].age } : undefined,
        dependentsGeneral: b.k === main ? ages.filter((a) => a >= 16 && a <= 18).length : 0,
        dependentsSpecific: b.k === main ? ages.filter((a) => a >= 19 && a <= 22).length : 0,
        dependentsYoung: b.k === main ? ages.filter((a) => a < 16).length : 0,
        housingCredit: b.k === main && incomes[b.k] <= HOUSING_CREDIT.incomeLimit ? creditNominal / infl : 0,
      });
    });
    // 住民税は前年の所得に対して払う
    let tax = 0;
    taxes.forEach((t, k) => {
      if (alive[k]) tax += t.incomeTax * infl + (state[k].prevResident ?? t.residentTax * infl);
      state[k].prevResident = t.residentTax * infl;
      state[k].prevIncome = incomes[k];
    });

    // ── 退職金
    let severance = 0;
    people.forEach((p, k) => {
      if (!alive[k]) return;
      if (p.severance && alive[k] && year - p.birthYear === p.retireAge) {
        severance += p.severance.amount * infl;
        tax += severanceTax(p.severance.amount, p.severance.years, p.work === "director") * infl;
        labels.push({ label: k === 0 ? "退職金" : "配偶者の退職金" });
      }
      if (year - p.birthYear === p.retireAge + 1 && p.work !== "none") labels.push({ label: k === 0 ? "退職後の生活が始まる" : "配偶者が退職" });
      if (year - p.birthYear === (p.pension?.startAge ?? 65)) labels.push({ label: k === 0 ? "年金の受け取り開始" : "配偶者の年金開始" });
    });

    // ── 支出
    const education = kids.reduce((sum, c) => {
      const e = educationCost(c, year, { dependents: kids.length, daycare: base.every((b) => b.working) });
      if (e.label) labels.push({ label: `第${plan.children.indexOf(c) + 1}子 ${e.label}`, amount: e.amount * infl });
      return sum + e.amount;
    }, 0);
    const size = alive.filter(Boolean).length + kids.length;
    const retired = year - plan.self.birthYear > plan.self.retireAge;
    const living = (retired ? (plan.retiredMonthlyLiving * weight(size)) / weight(people.length) : (plan.monthlyLiving * weight(size)) / weight(baseSize)) * 12;
    let events = 0;
    for (const e of plan.events) {
      const hit = e.every ? year >= e.year && (year - e.year) % e.every === 0 && year <= (e.until ?? Infinity) : year === e.year;
      if (hit) {
        events += e.amount;
        labels.push({ label: e.name, amount: e.amount * infl });
      }
    }

    // ── 集計（実額）
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    const income = {
      salary: sum(base.map((b) => b.net ?? b.gross)) * infl,
      pension: (sum(base.map((b) => b.basic + b.kosei)) + survivor) * infl,
      allowance: childAllowance(plan.children, year) * infl,
      severance,
      other: 0,
      total: 0,
    };
    for (const w of plan.windfalls ?? [])
      if (w.year === year) {
        income.other += w.amount * infl;
        labels.push({ label: w.name });
      }
    income.total = income.salary + income.pension + income.allowance + severance + income.other;
    const expense = { tax, social: sum(social) * infl, living: living * infl, housing, education: education * infl, events: events * infl, total: 0 };
    expense.total = expense.tax + expense.social + expense.living + expense.housing + expense.education + expense.events;
    const net = income.total - expense.total;

    const returns = Math.max(0, cash) * sc.cashReturn + invest * sc.investReturn;
    cash += Math.max(0, cash) * sc.cashReturn + net;
    invest += invest * sc.investReturn;
    if (base[0].working && cash > 0) {
      const add = Math.min(cash, plan.monthlyInvest * 12);
      cash -= add;
      invest += add;
    } else if (cash < 0 && invest > 0) {
      const sell = Math.min(-cash, invest);
      cash += sell;
      invest -= sell;
    }

    years.push({
      year, selfAge: year - plan.self.birthYear, spouseAge: plan.spouse ? year - plan.spouse.birthYear : undefined,
      childAges: plan.children.map((c) => year - c.birthYear), inflation: infl, events: labels, income, expense, net, returns, cash, invest,
      assets: cash + invest, loanBalance: (loan?.balance ?? 0) + (home?.balance ?? 0),
      takeHome: income.total - severance - income.other - expense.social - sum(taxes.map((t) => t.incomeTax + t.residentTax)) * infl,
    });
    base.forEach((b) => (state[b.k].kosei += koseiFrom(b.pensionable)));
  }
  return { years, estimated, shortageYear: years.find((y) => y.assets < 0)?.year };
}
