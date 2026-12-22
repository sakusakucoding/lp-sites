import { companySocial, hasCompanyInsurance, hasEmploymentInsurance } from "./social.ts";
import { calcTax, type TaxInput } from "./tax.ts";
import type { Person } from "./types.ts";

/** 今の年収が続いた場合の年間の手取り（給与明細・源泉徴収票との答え合わせ用） */
export function takeHome(p: Person, year: number, family: Pick<TaxInput, "spouse" | "dependentsGeneral" | "dependentsSpecific" | "dependentsYoung" | "housingCredit"> = {}) {
  const age = year - p.birthYear;
  const social = companySocial({ gross: p.gross, bonus: p.bonus ?? 0, age, year, insured: hasCompanyInsurance(p), employment: hasEmploymentInsurance(p), healthRate: p.healthRate });
  const tax = calcTax({ salary: p.gross, pension: 0, age, year, social, ...family });
  return { gross: p.gross, social, incomeTax: tax.incomeTax, residentTax: tax.residentTax, net: p.gross - social - tax.incomeTax - tax.residentTax };
}
