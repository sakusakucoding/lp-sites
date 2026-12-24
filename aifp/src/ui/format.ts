/** 円を「1,234万円」「1億2,000万円」に */
export function yen(n: number): string {
  const m = Math.round(Math.abs(n) / 10_000);
  const sign = n < 0 && m > 0 ? "−" : "";
  const oku = Math.floor(m / 10_000);
  const rest = m % 10_000;
  return sign + (oku > 0 ? `${oku}億${rest > 0 ? rest.toLocaleString("ja-JP") + "万" : ""}円` : `${m.toLocaleString("ja-JP")}万円`);
}
export const man = (n: number) => {
  const m = Math.round(n / 10_000);
  return m === 0 ? "0" : m.toLocaleString("ja-JP").replace("-", "−");
};
/** 1か月あたりなど、細かい額 */
export const yenFine = (n: number) => `${(Math.round(n / 1000) / 10).toLocaleString("ja-JP")}万円`;
export const SCENARIO_LABEL = { good: "楽観", base: "標準", bad: "悲観" } as const;
