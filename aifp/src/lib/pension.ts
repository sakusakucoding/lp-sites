import { ASSUMED, PENSION } from "./rates.ts";
import { hasCompanyInsurance, pensionablePay } from "./social.ts";
import type { Person } from "./types.ts";

export const koseiFrom = (pensionable: number) => pensionable * PENSION.koseiRate;

/** 受け取り開始年齢による増減 */
export function timingFactor(startAge: number): number {
  const a = Math.min(75, Math.max(60, startAge));
  return a < 65 ? 1 - (65 - a) * 12 * PENSION.earlyPerMonth : 1 + (a - 65) * 12 * PENSION.latePerMonth;
}

export const basicPension = (months = 480) => PENSION.basicFullAnnual * (Math.min(480, Math.max(0, months)) / 480);

/** これまでの加入分の厚生年金（年額）。定期便の数字がなければ年収から推定する */
export function pastKosei(p: Person, startYear: number): { annual: number; estimated: boolean } {
  if (p.pension?.earnedKosei !== undefined) return { annual: p.pension.earnedKosei, estimated: false };
  if (!hasCompanyInsurance(p)) return { annual: 0, estimated: true };
  const bonusRate = p.gross > 0 ? (p.bonus ?? 0) / p.gross : 0;
  let annual = 0;
  for (let y = p.birthYear + (p.pension?.careerStartAge ?? 22); y < startYear; y++) {
    if (y - p.birthYear >= 70) break;
    const gross = p.gross / (1 + ASSUMED.pastRaise) ** (startYear - y);
    annual += koseiFrom(pensionablePay(gross, gross * bonusRate, startYear));
  }
  return { annual, estimated: true };
}

/** 働きながら受け取る場合の減額（年） */
export function workingCut(koseiAnnual: number, pensionableAnnual: number): number {
  const over = koseiAnnual / 12 + pensionableAnnual / 12 - PENSION.workingLimitMonthly;
  return Math.min(koseiAnnual, Math.max(0, over / 2) * 12);
}
