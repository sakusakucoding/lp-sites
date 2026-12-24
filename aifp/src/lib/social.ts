import { ASSUMED, SOCIAL, pensionMonthlyCap } from "./rates.ts";
import type { Person } from "./types.ts";

export function hasCompanyInsurance(p: Person): boolean {
  if (p.work === "none" || p.work === "other") return false;
  return p.socialInsurance ?? (p.work !== "part" || p.gross >= 1_300_000);
}
export function hasEmploymentInsurance(p: Person): boolean {
  if (p.work === "none" || p.work === "other") return false;
  return p.employmentInsurance ?? (p.work === "employee" || (p.work === "part" && hasCompanyInsurance(p)));
}

/** 厚生年金の計算のもとになる年間の報酬。賞与は年2回とみなす */
export function pensionablePay(gross: number, bonus: number, year: number): number {
  const b = Math.min(bonus, gross);
  return Math.min((gross - b) / 12, pensionMonthlyCap(year)) * 12 + Math.min(b / 2, SOCIAL.pensionBonusCap) * 2;
}

/** 勤め先で引かれる社会保険料（本人負担・年） */
export function companySocial(o: { gross: number; bonus: number; age: number; year: number; insured: boolean; employment: boolean; healthRate?: number }): number {
  const bonus = Math.min(o.bonus, o.gross);
  let total = o.employment ? o.gross * SOCIAL.employmentRate : 0;
  if (o.insured) {
    if (o.age < 75) {
      const base = Math.min((o.gross - bonus) / 12, SOCIAL.healthMonthlyCap) * 12 + Math.min(bonus, SOCIAL.healthBonusCap);
      const rate = (o.healthRate ?? SOCIAL.healthRate) + SOCIAL.childSupportRate + (o.age >= 40 && o.age < 65 ? SOCIAL.careRate : 0);
      total += (base * rate) / 2;
    }
    if (o.age < 70) total += (pensionablePay(o.gross, bonus, o.year) * SOCIAL.pensionRate) / 2;
  }
  return Math.round(total);
}

/** 65歳以上の介護保険料（概算） */
export function seniorCare(income: number): number {
  const f = income < 800_000 ? 0.5 : income < 2_100_000 ? 1 : income < 4_200_000 ? 1.5 : 2;
  return ASSUMED.careOver65Base * f;
}

/** 会社の健康保険に入っていない人の医療保険料（概算）。所得は前年のもの */
export function localHealth(prevIncome: number, age: number): number {
  const rate = ASSUMED.localHealthRate + (age >= 40 && age < 65 ? 0.02 : 0);
  return Math.min(ASSUMED.localHealthCap, Math.max(0, prevIncome - 430_000) * rate + ASSUMED.localHealthPerPerson);
}
