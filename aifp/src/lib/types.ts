import type { CollegeKind, HouseKind } from "./rates.ts";

export type Work = "employee" | "director" | "part" | "none" | "other";

export type Person = {
  /** 誕生年。年齢は「その年の12月31日時点」で数える */
  birthYear: number;
  work: Work;
  /** 額面の年収（賞与を含む、今の物価） */
  gross: number;
  bonus?: number;
  /** 会社の社会保険に入っているか。省略時：会社員・役員は true、パートは年収130万円以上で true */
  socialInsurance?: boolean;
  /** 雇用保険に入っているか。省略時：役員は false */
  employmentInsurance?: boolean;
  /** 健康保険の料率（会社と本人の合計）。省略時は協会けんぽ東京 */
  healthRate?: number;
  /** work が other のときの手取り（年） */
  netOverride?: number;
  /** この年齢まで働く（この年齢になる年の末に退職） */
  retireAge: number;
  /** 物価を超える昇給率。省略時：会社員1%（55歳まで）、ほかは0 */
  realRaise?: number;
  /** 60歳以降の収入の割合。省略時：会社員0.7、ほかは1 */
  after60Ratio?: number;
  /** 「何歳から年収いくら」の予定（今の物価）。昇給より優先する */
  payPlan?: { age: number; gross: number }[];
  severance?: { amount: number; years: number };
  pension?: {
    startAge?: number;
    /** 定期便の「これまでの加入実績に応じた」厚生年金の年額 */
    earnedKosei?: number;
    /** 60歳までの国民年金の納付見込み月数（最大480） */
    basicMonths?: number;
    /** 会社で働き始めた年齢。定期便がないときの推定に使う */
    careerStartAge?: number;
    /** work が other などで、65歳からの年金見込額（年）を直接入れる */
    annualOverride?: number;
  };
};

export type SchoolChoice = "public" | "private";
export type Child = {
  birthYear: number;
  /** 1月1日〜4月1日生まれ */
  earlyBorn?: boolean;
  kinder?: SchoolChoice;
  elementary?: SchoolChoice;
  junior?: SchoolChoice;
  high?: SchoolChoice;
  college?: CollegeKind;
  away?: boolean;
};

export type Loan = {
  balance: number;
  rate: number;
  years: number;
  /** 住宅ローン控除を受けられる最後の年と、借入限度額 */
  creditUntil?: number;
  creditLimit?: number;
};
export type Purchase = {
  year: number;
  price: number;
  /** 省略時は物件価格の10% */
  downPayment?: number;
  rate: number;
  years: number;
  kind: HouseKind;
};
export type Housing = {
  /** 家賃など毎月の住居費（今の物価） */
  monthlyRent: number;
  loan?: Loan;
  /** 持ち家の固定資産税・管理費・修繕費（年） */
  ownCost?: number;
  purchase?: Purchase;
};

export type LifeEvent = { name: string; year: number; amount: number; every?: number; until?: number };

export type Plan = {
  startYear: number;
  self: Person;
  spouse?: Person;
  /** これから結婚する場合の年。その前は配偶者を家計に入れない */
  marriageYear?: number;
  children: Child[];
  /** 住居費・教育費を除く毎月の生活費 */
  monthlyLiving: number;
  /** 退職後の毎月の生活費（住居費を除く） */
  retiredMonthlyLiving: number;
  housing: Housing;
  cash: number;
  invest: number;
  monthlyInvest: number;
  events: LifeEvent[];
  /** 相続や贈与など、臨時の収入（今の物価） */
  windfalls?: { name: string; year: number; amount: number }[];
  /** 何歳まで計算するか */
  endAge?: number;
};

export type ScenarioName = "good" | "base" | "bad";
export type Scenario = {
  name: ScenarioName;
  inflation: number;
  investReturn: number;
  cashReturn: number;
  /** 年金の伸びと物価の差 */
  pensionGap: number;
  /** 給料の伸びと物価の差 */
  wageGap: number;
  /** 数年後に上乗せされるローン金利 */
  loanRateRise: number;
};
