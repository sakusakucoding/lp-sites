import { HOUSEHOLD_WEIGHT, type CollegeKind, type HouseKind } from "./rates.ts";
import { homeBudget, TARGETS, type HomeOptions } from "./goals.ts";
import { koseiFrom } from "./pension.ts";
import { SCENARIOS } from "./scenarios.ts";
import { hasCompanyInsurance, pensionablePay } from "./social.ts";
import type { Child, LifeEvent, Person, Plan, Scenario, ScenarioName, SchoolChoice, Work } from "./types.ts";

const man = 10_000;

export type Value = number | string | boolean;
export type Source = "choice" | "exact" | "unknown";
export type ChildAnswer = { birthYear: number; early?: boolean; path?: string; away?: boolean };
export type EventAnswer = { key: string; name: string; amount: number; year: number; every?: number; until?: number };
export type Assume = { scenarios?: Partial<Record<ScenarioName, Partial<Omit<Scenario, "name">>>>; comfortableRatio?: number; limitRatio?: number };
export type Answers = {
  version: 1;
  v: Record<string, Value>;
  src: Record<string, Source>;
  memo: Record<string, string>;
  children: ChildAnswer[];
  events: EventAnswer[];
  assume: Assume;
  step: number;
  done: boolean;
};
export const emptyAnswers = (): Answers => ({ version: 1, v: {}, src: {}, memo: {}, children: [], events: [], assume: {}, step: 0, done: false });

/** 計算を始める年。年の後半なら翌年から */
export const startYearOf = (now: Date) => now.getFullYear() + (now.getMonth() >= 6 ? 1 : 0);

export type Field = {
  id: string;
  label: string;
  unit: string;
  /** 入力した数字に掛けて、円や小数に直す */
  scale: number;
  /** 空欄のときの値。省略すると入力が必要 */
  empty?: number;
  min?: number;
  max?: number;
  help?: string;
  optional?: boolean;
};
export type Option = { value: Value; label: string; note?: string; extra?: Field[] };
export type Question = {
  id: string;
  section: string;
  title: string;
  help?: string;
  kind: "choice" | "fields" | "year" | "children" | "events";
  when?: (a: Answers) => boolean;
  options?: Option[] | ((a: Answers) => Option[]);
  fields?: Field[];
  /** 選択肢のほかに、正確な数字を入れられる */
  exact?: Field;
  /** 「わからない」のときに使う値と、その説明 */
  unknown?: { value: (a: Answers) => Value; note: string };
};

const yen = (id: string, label: string, o: Partial<Field> = {}): Field => ({ id, label, unit: "万円", scale: man, min: 0, max: 100_000, ...o });
const has = (a: Answers, id: string, ...values: Value[]) => values.includes(a.v[id]);
export const hasSpouse = (a: Answers) => has(a, "spouse", "yes", "plan");
const owns = (a: Answers) => has(a, "home", "loan", "own");
const range = (values: [number, string][]): Option[] => values.map(([v, label]) => ({ value: v * man, label }));

export const PATHS: Record<string, { label: string; schools: Partial<Record<"kinder" | "elementary" | "junior" | "high", SchoolChoice>>; college: CollegeKind }> = {
  public: { label: "すべて公立・国立大学", schools: {}, college: "national" },
  arts: { label: "高校まで公立・私立大学（文系）", schools: {}, college: "private-arts" },
  science: { label: "高校まで公立・私立大学（理系）", schools: {}, college: "private-science" },
  high: { label: "高校から私立", schools: { high: "private" }, college: "private-arts" },
  junior: { label: "中学から私立", schools: { junior: "private", high: "private" }, college: "private-arts" },
  elementary: { label: "小学校から私立", schools: { elementary: "private", junior: "private", high: "private" }, college: "private-arts" },
  medical: { label: "高校まで公立・私立の医歯系", schools: {}, college: "private-medical" },
  short: { label: "高校まで公立・短大や専門学校", schools: {}, college: "short" },
  none: { label: "高校まで（進学しない）", schools: {}, college: "none" },
};

export const EVENT_PRESETS: { key: string; name: string; amount: number; after: number; every?: number; note?: string }[] = [
  { key: "car", name: "車の買い替え", amount: 250 * man, after: 3, every: 8 },
  { key: "trip", name: "旅行", amount: 30 * man, after: 0, every: 1 },
  { key: "reform", name: "リフォーム", amount: 300 * man, after: 15 },
  { key: "wedding", name: "結婚式", amount: 300 * man, after: 2 },
  { key: "care", name: "親の介護", amount: 100 * man, after: 15 },
  { key: "study", name: "留学", amount: 300 * man, after: 10 },
  { key: "business", name: "起業・独立", amount: 500 * man, after: 5 },
  { key: "appliance", name: "家電・家具の買い替え", amount: 30 * man, after: 3, every: 5 },
];

/** 今の生活費を、退職後の大人の人数に合わせた額 */
function adultLiving(a: Answers): number {
  const adults = hasSpouse(a) ? 2 : 1;
  const now = (has(a, "spouse", "yes") ? 2 : 1) + a.children.filter((c) => c.birthYear <= new Date().getFullYear()).length;
  const w = (n: number) => HOUSEHOLD_WEIGHT[Math.min(n, HOUSEHOLD_WEIGHT.length - 1)];
  return (num(a, "living") * w(adults)) / w(now);
}
const round = (n: number) => Math.round(n / man);

export const QUESTIONS: Question[] = [
  { id: "birth", section: "あなた", title: "生まれた年は？", kind: "year" },
  {
    id: "work", section: "あなた", title: "働き方は？", kind: "choice",
    help: "自営業と公務員には、これから対応します。",
    options: [
      { value: "employee", label: "会社員" },
      { value: "director", label: "会社役員・経営者", note: "会社の社会保険に入っている" },
      { value: "none", label: "働いていない", note: "退職後を含む" },
    ],
  },
  {
    id: "gross", section: "あなた", title: "年収は？", help: "税金などが引かれる前の額面。賞与も含めます。", kind: "choice", when: (a) => !has(a, "work", "none"),
    options: range([[250, "300万円未満"], [350, "300〜400万円"], [450, "400〜500万円"], [550, "500〜600万円"], [650, "600〜700万円"], [750, "700〜800万円"], [850, "800〜900万円"], [950, "900〜1,000万円"], [1100, "1,000〜1,200万円"], [1350, "1,200〜1,500万円"], [1750, "1,500〜2,000万円"], [2400, "2,000万円以上"]]),
    exact: yen("gross", "正確な年収", { min: 50 }),
    unknown: { value: () => 460 * man, note: "年収460万円で計算します" },
  },
  {
    id: "spouse", section: "家族", title: "配偶者は？", kind: "choice",
    options: [
      { value: "yes", label: "いる" },
      { value: "no", label: "いない" },
      { value: "plan", label: "結婚の予定がある", extra: [{ id: "marriageIn", label: "何年後", unit: "年後", scale: 1, min: 1, max: 40, empty: 2 }] },
    ],
  },
  { id: "spouseBirth", section: "家族", title: "配偶者の生まれた年は？", help: "予定の場合は、おおよそで大丈夫です。", kind: "year", when: hasSpouse },
  {
    id: "spouseWork", section: "家族", title: "配偶者の働き方と年収は？", kind: "choice", when: hasSpouse,
    options: [
      { value: "employee", label: "会社員", extra: [yen("spouseGross", "額面の年収", { empty: 400 * man })] },
      { value: "director", label: "会社役員", extra: [yen("spouseGross", "額面の年収", { empty: 400 * man })] },
      { value: "part", label: "パート・アルバイト", extra: [yen("spouseGross", "額面の年収", { empty: 100 * man })] },
      { value: "none", label: "収入なし" },
      { value: "other", label: "自営業・公務員など", extra: [yen("spouseNet", "1年の手取り", { empty: 350 * man }), yen("spousePension", "65歳からの年金の見込み（年）", { empty: 80 * man })] },
    ],
  },
  { id: "children", section: "家族", title: "お子さんは？", help: "これから生まれる予定の子も、生まれる年で追加できます。", kind: "children" },
  {
    id: "path", section: "家族", title: "進路の希望は？", help: "全員に同じ進路を当てはめます。子どもごとの違いは、結果のあとの「詳しく」で変えられます。", kind: "choice", when: (a) => a.children.length > 0,
    options: Object.entries(PATHS).map(([value, p]) => ({ value, label: p.label })),
    unknown: { value: () => "arts", note: "高校まで公立、大学は私立文系で計算します" },
  },
  {
    id: "living", section: "暮らし", title: "毎月の生活費は？", help: "家賃やローンなどの住居費と、教育費は除きます。食費・光熱費・通信費・保険料・お小遣いなどの合計です。", kind: "choice",
    options: range([[12, "15万円未満"], [17.5, "15〜20万円"], [22.5, "20〜25万円"], [27.5, "25〜30万円"], [32.5, "30〜35万円"], [37.5, "35〜40万円"], [45, "40〜50万円"], [55, "50万円以上"]]),
    exact: yen("living", "正確な金額（月）", { min: 1, max: 1000 }),
    unknown: {
      value: (a) => {
        const n = (has(a, "spouse", "yes") ? 2 : 1) + a.children.filter((c) => c.birthYear <= new Date().getFullYear()).length;
        return Math.round(HOUSEHOLD_WEIGHT[Math.min(n, HOUSEHOLD_WEIGHT.length - 1)] * 0.85) * man;
      },
      note: "同じ人数の世帯の平均から計算します",
    },
  },
  {
    id: "home", section: "住まい", title: "今の住まいは？", kind: "choice",
    options: [
      { value: "rent", label: "賃貸" },
      { value: "loan", label: "持ち家（ローンあり）" },
      { value: "own", label: "持ち家（ローンなし）" },
      { value: "parents", label: "実家" },
      { value: "company", label: "社宅・寮", note: "退職後の家賃は別に見込んでください" },
    ],
  },
  {
    id: "rentPage", section: "住まい", title: "毎月の住居費は？", help: "家賃・管理費・駐車場代など。実家なら、家に入れている額です。", kind: "fields", when: (a) => has(a, "home", "rent", "parents", "company"),
    fields: [yen("rent", "毎月の住居費", { max: 1000 })],
    unknown: { value: (a) => (has(a, "home", "rent") ? 8 * man : 3 * man), note: "賃貸は月8万円、実家・社宅は月3万円で計算します" },
  },
  {
    id: "loanPage", section: "住まい", title: "住宅ローンは？", kind: "fields", when: (a) => has(a, "home", "loan"),
    fields: [
      yen("loanBalance", "残高"),
      { id: "loanRate", label: "金利", unit: "%", scale: 0.01, min: 0, max: 15, empty: 0.01 },
      { id: "loanYears", label: "残りの年数", unit: "年", scale: 1, min: 1, max: 50 },
      yen("ownCost", "固定資産税・管理費・修繕費（年）", { empty: 30 * man }),
    ],
  },
  { id: "ownPage", section: "住まい", title: "家の維持費は？", kind: "fields", when: (a) => has(a, "home", "own"), fields: [yen("ownCost", "固定資産税・管理費・修繕費（年）", { empty: 30 * man })] },
  {
    id: "buy", section: "住まい", title: "家を買う予定は？", help: "価格を空欄にすると、無理のない額を計算して当てはめます。", kind: "choice", when: (a) => a.v.home !== undefined && !owns(a),
    options: [[3, "3年以内"], [5, "5年以内"], [10, "10年以内"], [7, "いつか買いたい"], [0, "買わない"]].map(([value, label]) => ({
      value: label === "いつか買いたい" ? "someday" : (value as number), label: label as string,
      extra: value === 0 ? undefined : [
        yen("price", "物件の価格（諸費用を除く）", { optional: true, min: 100 }),
        yen("down", "頭金", { optional: true, help: "空欄なら価格の10%" }),
        { id: "rate", label: "金利", unit: "%", scale: 0.01, min: 0, max: 15, empty: 0.012 },
        { id: "years", label: "返済の年数", unit: "年", scale: 1, min: 1, max: 50, empty: 35 },
      ],
    })),
  },
  {
    id: "cash", section: "お金", title: "預貯金は？", help: "世帯の合計です。", kind: "choice",
    options: range([[50, "100万円未満"], [200, "100〜300万円"], [400, "300〜500万円"], [750, "500〜1,000万円"], [1500, "1,000〜2,000万円"], [3500, "2,000〜5,000万円"], [6000, "5,000万円以上"]]),
    exact: yen("cash", "正確な金額"),
    unknown: { value: () => 300 * man, note: "300万円で計算します" },
  },
  { id: "investPage", section: "お金", title: "投資は？", help: "NISAや投資信託、株など。なければ空欄のままで大丈夫です。", kind: "fields", fields: [yen("invest", "今の残高", { empty: 0 }), yen("monthlyInvest", "毎月の積立", { empty: 0, max: 1000 })] },
  {
    id: "retire", section: "これから", title: "何歳まで働きますか？", kind: "choice", when: (a) => !has(a, "work", "none"),
    options: [[60, "60歳"], [65, "65歳"], [70, "70歳"], [75, "75歳"], [80, "働ける限り（80歳）"]].map(([value, label]) => ({ value, label: label as string })),
    exact: { id: "retire", label: "ほかの年齢", unit: "歳", scale: 1, min: 30, max: 90 },
    unknown: { value: () => 65, note: "65歳で計算します" },
  },
  {
    id: "old", section: "これから", title: "老後はどう暮らしたいですか？", help: "住居費を除く毎月の額の目安です。今の物価で考えてください。", kind: "choice",
    options: (a) => {
      const b = adultLiving(a);
      return [[0.8, "つつましく"], [1, "今と同じくらい"], [1.25, "旅行や趣味も楽しむ"], [1.6, "ゆとりを重視"]].map(([r, label]) => ({ value: `x${r}`, label: label as string, note: `月 約${round(b * (r as number))}万円` }));
    },
    exact: yen("old", "正確な金額（月）", { min: 1, max: 1000 }),
    unknown: { value: () => "x1", note: "今と同じくらいで計算します" },
  },
  { id: "events", section: "これから", title: "大きな予定は？", help: "当てはまるものを選び、金額と年を直してください。", kind: "events" },
];

/** 詳しい質問。空欄のままでも計算できる */
export const DETAILS: { title: string; when?: (a: Answers) => boolean; fields: (Field & { when?: (a: Answers) => boolean })[] }[] = [
  {
    title: "年金（ねんきん定期便）",
    fields: [
      yen("kosei", "あなたの老齢厚生年金（年額）", { optional: true, help: "50歳未満は「これまでの加入実績に応じた年金額」、50歳以上は「65歳からの見込額」の、厚生年金の欄" }),
      { id: "basicMonths", label: "国民年金を納める月数（60歳まで）", unit: "か月", scale: 1, min: 0, max: 480, optional: true, help: "空欄なら満額の480か月" },
      { id: "pensionStart", label: "年金を受け取り始める年齢", unit: "歳", scale: 1, min: 60, max: 75, optional: true, help: "空欄なら65歳" },
      { ...yen("spouseKosei", "配偶者の老齢厚生年金（年額）", { optional: true }), when: (a: Answers) => hasSpouse(a) && !has(a, "spouseWork", "other") },
    ],
  },
  {
    title: "仕事",
    when: (a) => !has(a, "work", "none"),
    fields: [
      yen("bonus", "年収のうち賞与", { optional: true }),
      { id: "healthRate", label: "健康保険の料率（会社と本人の合計）", unit: "%", scale: 0.01, min: 3, max: 15, optional: true, help: "空欄なら協会けんぽ東京の9.85%。組合健保の人は、健保のサイトで確認できます" },
      yen("severance", "退職金の見込み", { optional: true }),
      { id: "severanceYears", label: "退職までの勤続年数", unit: "年", scale: 1, min: 1, max: 60, optional: true, help: "空欄なら22歳から退職まで。役員は、役員としての年数" },
      { id: "payAge", label: "年収が変わる年齢", unit: "歳", scale: 1, min: 20, max: 90, optional: true },
      yen("payGross", "その年齢からの年収", { optional: true }),
    ],
  },
  {
    title: "配偶者の仕事",
    when: (a) => hasSpouse(a) && !has(a, "spouseWork", "none"),
    fields: [
      { ...yen("spouseBonus", "年収のうち賞与", { optional: true }), when: (a: Answers) => !has(a, "spouseWork", "other") },
      { id: "spouseRetire", label: "何歳まで働くか", unit: "歳", scale: 1, min: 20, max: 90, optional: true, help: "空欄なら65歳" },
      { ...yen("spouseSeverance", "退職金の見込み", { optional: true }), when: (a: Answers) => !has(a, "spouseWork", "other") },
    ],
  },
  {
    title: "住まいと借入",
    fields: [
      { id: "creditUntil", label: "住宅ローン控除が終わる年", unit: "年", scale: 1, min: 2020, max: 2050, optional: true, when: (a) => has(a, "home", "loan") },
      yen("debtMonthly", "ほかの借入の返済（月）", { optional: true, max: 1000, help: "車のローンや奨学金など" }),
      { id: "debtYears", label: "その返済の残り年数", unit: "年", scale: 1, min: 1, max: 40, optional: true },
    ],
  },
  {
    title: "臨時の収入",
    fields: [
      yen("windfall", "相続や贈与などの見込み", { optional: true }),
      { id: "windfallAfter", label: "何年後", unit: "年後", scale: 1, min: 0, max: 60, optional: true, help: "空欄なら10年後" },
    ],
  },
];

export const visibleQuestions = (a: Answers) => QUESTIONS.filter((q) => !q.when || q.when(a));
export const isAnswered = (a: Answers, q: Question) => (q.kind === "choice" || q.kind === "year" ? a.v[q.id] !== undefined : a.v[`${q.id}.done`] === true);
export const isComplete = (a: Answers) => visibleQuestions(a).every((q) => isAnswered(a, q));

/** 数字の答え。「わからない」なら決まった値を使う */
export function num(a: Answers, id: string, fallback = 0): number {
  const v = valueOf(a, id);
  return typeof v === "number" ? v : fallback;
}
function valueOf(a: Answers, id: string): Value | undefined {
  if (a.src[id] === "unknown") return QUESTIONS.find((q) => q.id === id)?.unknown?.value(a);
  return a.v[id];
}

/** 入力欄の文字を数字に直す。全角やカンマも受け付ける */
export function parseField(f: Field, text: string): { value?: number; error?: string } {
  const t = text.normalize("NFKC").replace(/[,\s]/g, "");
  if (t === "") return f.empty !== undefined || f.optional ? {} : { error: "数字を入れてください" };
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: "数字だけで入れてください" };
  const n = Number(t);
  if (n < (f.min ?? 0) || n > (f.max ?? Infinity)) return { error: `${f.min ?? 0}〜${(f.max ?? 0).toLocaleString("ja-JP")}の範囲で入れてください` };
  return { value: Number((n * f.scale).toPrecision(12)) };
}

export function childPlan(c: ChildAnswer, commonPath: string): Child {
  const p = PATHS[c.path ?? commonPath] ?? PATHS.arts;
  return { birthYear: c.birthYear, earlyBorn: c.early, ...p.schools, college: p.college, away: c.away };
}

export function scenariosOf(assume: Assume): Record<ScenarioName, Scenario> {
  const one = (n: ScenarioName): Scenario => ({ ...SCENARIOS[n], ...assume.scenarios?.[n], name: n });
  return { good: one("good"), base: one("base"), bad: one("bad") };
}

export type Built = {
  plan: Plan;
  scenarios: Record<ScenarioName, Scenario>;
  ratios: { comfortable: number; limit: number };
  /** 家の予算を計算する条件。持ち家なら undefined */
  home?: HomeOptions;
  /** 価格の希望がなく、無理のない額（なければ上限額）を当てはめたか */
  autoPrice?: "comfortable" | "limit" | "none";
  /** 平均値や仮の値で補った質問 */
  guessed: string[];
};

export function buildPlan(a: Answers, now = new Date()): Built {
  const startYear = startYearOf(now);
  const opt = (id: string) => (typeof a.v[id] === "number" ? (a.v[id] as number) : undefined);
  const birthYear = num(a, "birth", 1985);
  const work = (a.v.work ?? "employee") as Work;
  const working = work !== "none";
  const retireAge = working ? num(a, "retire", 65) : startYear - birthYear - 1;
  const payAge = opt("payAge");
  const payGross = opt("payGross");
  const self: Person = {
    birthYear, work, gross: working ? num(a, "gross") : 0, bonus: opt("bonus"), healthRate: opt("healthRate"), retireAge,
    employmentInsurance: work === "director" && a.v.employmentInsurance === true ? true : undefined,
    payPlan: payAge !== undefined && payGross !== undefined ? [{ age: payAge, gross: payGross }] : undefined,
    severance: working && opt("severance") ? { amount: opt("severance")!, years: opt("severanceYears") ?? Math.max(1, retireAge - 22) } : undefined,
    pension: { basicMonths: opt("basicMonths"), startAge: opt("pensionStart") },
  };
  self.pension!.earnedKosei = earnedFrom(self, opt("kosei"), startYear);

  let spouse: Person | undefined;
  if (hasSpouse(a)) {
    const w = (a.v.spouseWork ?? "none") as Work;
    const sBirth = num(a, "spouseBirth", birthYear);
    const sRetire = w === "none" ? 0 : (opt("spouseRetire") ?? 65);
    const earns = w !== "none" && w !== "other";
    spouse = {
      birthYear: sBirth, work: w, gross: earns ? (opt("spouseGross") ?? (w === "part" ? 100 : 400) * man) : 0, bonus: earns ? opt("spouseBonus") : undefined, retireAge: sRetire,
      netOverride: w === "other" ? (opt("spouseNet") ?? 350 * man) : undefined,
      severance: earns && opt("spouseSeverance") ? { amount: opt("spouseSeverance")!, years: Math.max(1, sRetire - 22) } : undefined,
      pension: w === "other" ? { annualOverride: opt("spousePension") ?? 80 * man } : {},
    };
    if (w !== "other") spouse.pension!.earnedKosei = earnedFrom(spouse, opt("spouseKosei"), startYear);
  }

  const living = num(a, "living");
  const oldRaw = valueOf(a, "old");
  const old = typeof oldRaw === "number" ? oldRaw : adultLiving(a) * Number(String(oldRaw ?? "x1").slice(1));
  const home = String(a.v.home ?? "rent");
  const commonPath = String(valueOf(a, "path") ?? "arts");

  const events: LifeEvent[] = a.events.map(({ name, year, amount, every, until }) => ({ name, year, amount, every, until }));
  const debt = opt("debtMonthly");
  if (debt) events.push({ name: "ほかの借入の返済", year: startYear, amount: debt * 12, every: 1, until: startYear + (opt("debtYears") ?? 5) - 1 });

  const plan: Plan = {
    startYear, self, spouse, marriageYear: a.v.spouse === "plan" ? startYear + num(a, "marriageIn", 2) : undefined,
    children: a.children.map((c) => childPlan(c, commonPath)),
    monthlyLiving: living, retiredMonthlyLiving: old,
    housing: {
      monthlyRent: owns(a) ? 0 : a.src.rentPage === "unknown" ? (home === "rent" ? 8 : 3) * man : num(a, "rent"),
      ownCost: owns(a) ? num(a, "ownCost", 30 * man) : 0,
      loan: home === "loan" ? { balance: num(a, "loanBalance"), rate: num(a, "loanRate", 0.01), years: num(a, "loanYears", 20), creditUntil: opt("creditUntil"), creditLimit: 3000 * man } : undefined,
    },
    cash: num(a, "cash"), invest: num(a, "invest"), monthlyInvest: num(a, "monthlyInvest"), events,
    windfalls: opt("windfall") ? [{ name: "臨時の収入", year: startYear + (opt("windfallAfter") ?? 10), amount: opt("windfall")! }] : undefined,
  };

  const scenarios = scenariosOf(a.assume);
  const ratios = { comfortable: a.assume.comfortableRatio ?? TARGETS.comfortable.housingRatio, limit: a.assume.limitRatio ?? TARGETS.limit.housingRatio };
  const guessed = visibleQuestions(a).filter((q) => a.src[q.id] === "unknown").map((q) => q.title.replace(/は？$|？$/, ""));
  if (owns(a)) return { plan, scenarios, ratios, guessed };

  const buy = a.v.buy === "someday" ? 7 : num(a, "buy");
  const options: HomeOptions = {
    year: startYear + (buy || 5), rate: num(a, "rate", 0.012), years: num(a, "years", 35), kind: (a.v.houseKind as HouseKind | undefined) ?? "new-zeh", downPayment: opt("down"),
  };
  let autoPrice: Built["autoPrice"];
  if (buy > 0) {
    let price = opt("price");
    if (price === undefined) {
      const c = homeBudget(plan, options, "comfortable", scenarios, ratios.comfortable).price;
      price = c ?? homeBudget(plan, options, "limit", scenarios, ratios.limit).price;
      autoPrice = c !== undefined ? "comfortable" : price !== undefined ? "limit" : "none";
    }
    if (price !== undefined) plan.housing.purchase = { ...options, price };
  }
  return { plan, scenarios, ratios, home: options, autoPrice, guessed };
}

/** 50歳以上の定期便は「60歳まで働いた見込み」なので、これからの加入分を引いて実績に直す */
function earnedFrom(p: Person, input: number | undefined, startYear: number): number | undefined {
  if (input === undefined) return undefined;
  const age = startYear - p.birthYear;
  if (age < 50 || !hasCompanyInsurance(p)) return input;
  const future = Math.max(0, Math.min(60, p.retireAge + 1) - age) * koseiFrom(pensionablePay(p.gross, p.bonus ?? 0, startYear));
  return Math.max(0, input - future);
}

/** 書き出したファイルを読み込む。形が違えばエラー */
export function parseSaved(text: string): Answers {
  const fail = () => new Error("AIFPで書き出したファイルではないようです");
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    throw fail();
  }
  if (typeof d !== "object" || d === null || (d as Answers).version !== 1) throw fail();
  const o = d as Record<string, unknown>;
  const isRec = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
  const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  const pick = <T,>(x: unknown, ok: (v: unknown) => v is T): Record<string, T> => (isRec(x) ? (Object.fromEntries(Object.entries(x).filter(([, v]) => ok(v))) as Record<string, T>) : {});
  const isValue = (v: unknown): v is Value => fin(v) || typeof v === "string" || typeof v === "boolean";
  const isSource = (v: unknown): v is Source => v === "choice" || v === "exact" || v === "unknown";
  const isStr = (v: unknown): v is string => typeof v === "string";
  if (!isRec(o.v)) throw fail();
  const children = (Array.isArray(o.children) ? o.children : []).filter((c): c is ChildAnswer => isRec(c) && fin(c.birthYear) && c.birthYear > 1900 && c.birthYear < 2200).slice(0, 10)
    .map((c) => ({ birthYear: c.birthYear, early: c.early === true, path: typeof c.path === "string" && c.path in PATHS ? c.path : undefined, away: c.away === true }));
  const events = (Array.isArray(o.events) ? o.events : []).filter((e): e is EventAnswer => isRec(e) && isStr(e.name) && isStr(e.key) && fin(e.amount) && e.amount >= 0 && fin(e.year)).slice(0, 50)
    .map((e) => ({ key: e.key, name: e.name, amount: e.amount, year: e.year, every: fin(e.every) && e.every >= 1 ? e.every : undefined, until: fin(e.until) ? e.until : undefined }));
  const as = isRec(o.assume) ? o.assume : {};
  const sc = isRec(as.scenarios) ? as.scenarios : {};
  const rate = (v: unknown): v is number => fin(v) && v >= -0.1 && v <= 0.3;
  return {
    version: 1, v: pick(o.v, isValue), src: pick(o.src, isSource), memo: pick(o.memo, isStr), children, events,
    assume: {
      scenarios: Object.fromEntries((["good", "base", "bad"] as const).map((n) => [n, pick(isRec(sc[n]) ? sc[n] : {}, rate)])),
      comfortableRatio: fin(as.comfortableRatio) ? as.comfortableRatio : undefined,
      limitRatio: fin(as.limitRatio) ? as.limitRatio : undefined,
    },
    step: fin(o.step) ? Math.max(0, Math.floor(o.step)) : 0,
    done: o.done === true,
  };
}
