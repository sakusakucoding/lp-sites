/** 元利均等返済の毎月の返済額 */
export function monthlyPayment(balance: number, rate: number, years: number): number {
  const n = Math.round(years * 12);
  if (n <= 0 || balance <= 0) return 0;
  const r = rate / 12;
  return r === 0 ? balance / n : (balance * r) / (1 - (1 + r) ** -n);
}

/** 1年分の返済額と年末残高 */
export function payYear(balance: number, rate: number, yearsLeft: number): { paid: number; end: number } {
  if (balance <= 0 || yearsLeft <= 0) return { paid: 0, end: 0 };
  const months = Math.min(12, Math.round(yearsLeft * 12));
  const m = monthlyPayment(balance, rate, yearsLeft);
  let b = balance;
  for (let i = 0; i < months; i++) b = b * (1 + rate / 12) - m;
  return { paid: m * months, end: Math.max(0, b < 1 ? 0 : b) };
}
