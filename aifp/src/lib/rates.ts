// 制度の数字（令和8年度・2026年）。毎年ここだけを差し替える。金額は円、率は小数。
// status: confirmed = 公的資料の原文で確認 / secondary = 検索結果や二次資料で確認 / assumed = AIFP の仮置き

export type Status = "confirmed" | "secondary" | "assumed";
export type Source = { label: string; status: Status; url?: string; note?: string };

export const RATES_YEAR = 2026;

export const SOCIAL = {
  healthRate: 0.0985, // 協会けんぽ東京。会社と折半
  careRate: 0.0162, // 40〜64歳。会社と折半
  childSupportRate: 0.0023, // 会社と折半
  pensionRate: 0.183, // 会社と折半
  employmentRate: 0.005, // 一般の事業の本人負担（全額）
  healthMonthlyCap: 1_390_000,
  healthBonusCap: 5_730_000, // 年度の合計
  pensionBonusCap: 1_500_000, // 1回あたり
  nationalPensionMonthly: 17_920,
} as const;

/** 厚生年金の標準報酬月額の上限。引上げは9月からなので、翌年から全額を反映する */
export function pensionMonthlyCap(year: number): number {
  if (year >= 2030) return 750_000;
  if (year >= 2029) return 710_000;
  if (year >= 2028) return 680_000;
  return 650_000;
}

export const PENSION = {
  basicFullAnnual: 70_608 * 12,
  koseiRate: 5.481 / 1000,
  earlyPerMonth: 0.004,
  latePerMonth: 0.007,
  workingLimitMonthly: 650_000,
  survivorRatio: 0.75,
} as const;

export const INCOME_TAX_BRACKETS = [
  { upTo: 1_950_000, rate: 0.05, minus: 0 },
  { upTo: 3_300_000, rate: 0.1, minus: 97_500 },
  { upTo: 6_950_000, rate: 0.2, minus: 427_500 },
  { upTo: 9_000_000, rate: 0.23, minus: 636_000 },
  { upTo: 18_000_000, rate: 0.33, minus: 1_536_000 },
  { upTo: 40_000_000, rate: 0.4, minus: 2_796_000 },
  { upTo: Infinity, rate: 0.45, minus: 4_796_000 },
] as const;

/** 復興特別所得税。2027年からは防衛特別所得税との合計で同じ率 */
export const SURTAX = 0.021;

export const RESIDENT = {
  rate: 0.1,
  perCapita: 5_000, // 均等割 4,000円＋森林環境税 1,000円
  basicDeduction: 430_000,
} as const;

export const HOUSING_CREDIT = {
  rate: 0.007,
  incomeLimit: 20_000_000,
  residentRate: 0.05,
  residentCap: 97_500,
  // 2026〜2030年に入居。[通常, 子育て・若者夫婦世帯の上乗せ後]
  kinds: {
    "new-long": { limit: [45_000_000, 50_000_000], years: 13 },
    "new-zeh": { limit: [35_000_000, 45_000_000], years: 13 },
    "new-eco": { limit: [20_000_000, 30_000_000], years: 13 }, // 2028年以降に建築確認を受けたものは対象外
    "used-high": { limit: [35_000_000, 45_000_000], years: 13 },
    "used-eco": { limit: [20_000_000, 30_000_000], years: 13 },
    "used-other": { limit: [20_000_000, 20_000_000], years: 10 },
    none: { limit: [0, 0], years: 0 },
  },
  lastMoveInYear: 2030,
} as const;
export type HouseKind = keyof typeof HOUSING_CREDIT.kinds;

// 学習費（令和5年度、2026年1月16日訂正後）。年額
export const SCHOOL = {
  kinder: { public: 184_646, private: 347_338 },
  elementary: { public: 366_599, private: 1_741_516 },
  junior: { public: 542_450, private: 1_560_359 },
  // 2026年度から授業料の支援が所得制限なしになったため、統計から授業料（45,272円／279,170円）を引く
  high: { public: 596_954 - 45_272, private: 1_179_261 - 279_170 },
} as const;

// 大学など。annual = 授業料＋施設設備費。awayExtra = 下宿による増加分（JASSO 令和6年度、自宅との差）
export const COLLEGE = {
  national: { entrance: 282_000, annual: 535_800, years: 4, awayExtra: 598_100 },
  "private-arts": { entrance: 219_951, annual: 850_392 + 141_892, years: 4, awayExtra: 783_700 },
  "private-science": { entrance: 245_362, annual: 1_195_313 + 161_378, years: 4, awayExtra: 783_700 },
  "private-medical": { entrance: 1_088_248, annual: 2_825_359 + 865_535, years: 6, awayExtra: 783_700 },
  short: { entrance: 236_054, annual: 734_328 + 170_132, years: 2, awayExtra: 674_900 },
  none: { entrance: 0, annual: 0, years: 0, awayExtra: 0 },
} as const;
export type CollegeKind = keyof typeof COLLEGE;

/** 扶養する子が3人以上の世帯の減免の上限（所得制限なし） */
export const MULTI_CHILD_AID = {
  national: { entrance: 280_000, annual: 540_000 },
  private: { entrance: 260_000, annual: 700_000 },
} as const;

export const CHILD_ALLOWANCE = { under3: 15_000, older: 10_000, third: 30_000 } as const; // 月額

/** 世帯人数による消費支出の比。家計調査 2025年：1人17.3万、2人28.1万、4人36.3万円。3人と5人以上は補間 */
export const HOUSEHOLD_WEIGHT = [0, 17.3, 28.1, 32.2, 36.3, 39.5, 42.5] as const;

// ここから下は概算のための仮置き
export const ASSUMED = {
  // 会社の健康保険を抜けた後（国民健康保険・後期高齢者医療）。自治体で大きく違う
  localHealthRate: 0.1,
  localHealthPerPerson: 55_000,
  localHealthCap: 1_000_000,
  careOver65Base: 75_000, // 65歳以上の介護保険料。所得で0.5〜2倍
  purchaseCostRate: 0.07, // 物件価格に対する諸費用
  ownershipCostRate: 0.012, // 固定資産税・修繕など（年）
  daycareUnder3: 360_000, // 0〜2歳の保育料（共働き）
  after60PayRatio: 0.7, // 会社員の60歳以降の収入
  employeeRaise: 0.01, // 会社員の物価を超える昇給（55歳まで）
  pastRaise: 0.02, // 過去の年収の推定
  loanRateRiseAfter: 5, // 金利上昇を何年後から反映するか
} as const;

export const SOURCES: Record<string, Source> = {
  salaryDeduction: { label: "給与所得控除", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm", note: "2028年以降の最低額69万円は、特例が終わる前提の仮置き" },
  basicDeduction: { label: "基礎控除（所得税）", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1199.htm" },
  incomeTax: { label: "所得税の税率", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/2260.htm" },
  spouse: { label: "配偶者控除・配偶者特別控除", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1195.htm" },
  dependents: { label: "扶養控除", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1180.htm" },
  resident: { label: "住民税", status: "confirmed", url: "https://www.city.fukuoka.lg.jp/zaisei/zeisei/life/kojinshiminkenminzei/002.html", note: "均等割は東京都の額。自治体で少し違う" },
  adjustment: { label: "所得金額調整控除（年収850万円超で23歳未満の子がいる場合）", status: "secondary", note: "原文は未確認" },
  pensionDeduction: { label: "公的年金等控除", status: "secondary", url: "https://www.jinji.go.jp/content/000018559.pdf" },
  retirement: { label: "退職金の税金", status: "confirmed", url: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/gensen/2737.htm" },
  health: { label: "健康保険・介護保険・支援金の料率", status: "confirmed", url: "https://www.kyoukaikenpo.or.jp/about/business/insurance_rate/rate_prefectures/r08/index.html", note: "協会けんぽ東京。月額の上限139万円と折半は二次資料で確認" },
  employment: { label: "雇用保険料率", status: "confirmed", url: "https://www.mhlw.go.jp/content/001692566.pdf" },
  kosei: { label: "厚生年金の料率と上限", status: "confirmed", url: "https://www.nenkin.go.jp/service/kounen/hokenryo/hoshu/20150515-01.html" },
  pension: { label: "年金額", status: "confirmed", url: "https://www.mhlw.go.jp/stf/houdou/0000191631_00020.html", note: "乗率5.481/1000は日本年金機構の説明を検索結果で確認" },
  pensionTiming: { label: "年金の繰上げ・繰下げ", status: "confirmed", url: "https://www.nenkin.go.jp/service/jukyu/seido/roureinenkin/kuriage-kurisage/20140421-02.html" },
  pensionWorking: { label: "働きながらの年金", status: "confirmed", url: "https://www.nenkin.go.jp/tokusetsu/zairoukaisei.html" },
  housing: { label: "住宅ローン控除", status: "confirmed", url: "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk2_000017.html" },
  school: { label: "幼稚園〜高校の学習費", status: "confirmed", url: "https://www.mext.go.jp/content/20260116-mxt_chousa01-000039333_1.pdf" },
  privateCollege: { label: "私立大学の学費", status: "confirmed", url: "https://www.mext.go.jp/content/20251226-mxt_sigakujo-000046463_1.pdf" },
  nationalCollege: { label: "国立大学の学費（標準額）", status: "secondary", note: "東京大学など、標準額より高い大学もある" },
  away: { label: "下宿による費用の増加", status: "confirmed", url: "https://www.jasso.go.jp/statistics/gakusei_chosa/2024.html" },
  multiChild: { label: "多子世帯の大学授業料の減免", status: "secondary", url: "https://www.mext.go.jp/a_menu/koutou/hutankeigen/index.htm" },
  childAllowance: { label: "児童手当", status: "confirmed", url: "https://www.cfa.go.jp/policies/kokoseido/jidouteate/annai" },
  household: { label: "世帯人数による生活費の差", status: "secondary", url: "https://www.jili.or.jp/lifeplan/houseeconomy/845.html" },
  assumed: { label: "退職後の医療・介護保険料、住宅の維持費、諸費用、昇給など", status: "assumed" },
};
