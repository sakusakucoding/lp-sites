// 型と計算（画面にもサーバーにも依存しない。tests/ で確かめる）

export const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABEL: Record<Slot, string> = { breakfast: "朝", lunch: "昼", dinner: "夕", snack: "間食" };

export type Item = { name: string; amount: string; kcal: number; p: number; f: number; c: number };
export type Meal = { id: string; slot: Slot; memo: string; ai_comment: string; ai_note: string; items: Item[] };

export type Sex = "male" | "female";
export type Activity = "low" | "mid" | "high";
export type Body = { sex: Sex; height_cm: number; weight_kg: number; age: number; activity: Activity };
export type Targets = { target_kcal: number; ratio_p: number; ratio_f: number; ratio_c: number };
export type Profile = Body & Targets;

export const DEFAULT_RATIO = { ratio_p: 15, ratio_f: 25, ratio_c: 60 };
// 身体活動レベル（日本人の食事摂取基準の「低い・ふつう・高い」）
export const PAL: Record<Activity, number> = { low: 1.5, mid: 1.75, high: 2.0 };

/** 目安カロリー。基礎代謝（Mifflin-St Jeor の式）× 活動量。10kcal 単位 */
export function estimateKcal(b: Body): number {
  const bmr = 10 * b.weight_kg + 6.25 * b.height_cm - 5 * b.age + (b.sex === "male" ? 5 : -161);
  return Math.min(6000, Math.max(800, Math.round((bmr * PAL[b.activity]) / 10) * 10));
}

export type Total = { kcal: number; p: number; f: number; c: number };

export const round1 = (n: number) => Math.round(n * 10) / 10;

export function sumItems(items: Item[]): Total {
  const t = items.reduce(
    (a, i) => ({ kcal: a.kcal + i.kcal, p: a.p + i.p, f: a.f + i.f, c: a.c + i.c }),
    { kcal: 0, p: 0, f: 0, c: 0 },
  );
  return { kcal: Math.round(t.kcal), p: round1(t.p), f: round1(t.f), c: round1(t.c) };
}

/** 目標の PFC をグラムにする（P・C は 4kcal/g、F は 9kcal/g） */
export function targetGrams(t: Targets) {
  return {
    p: Math.round((t.target_kcal * t.ratio_p) / 100 / 4),
    f: Math.round((t.target_kcal * t.ratio_f) / 100 / 9),
    c: Math.round((t.target_kcal * t.ratio_c) / 100 / 4),
  };
}

/** 日本時間の今日（YYYY-MM-DD） */
export function jstToday(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 時刻から、選ばれていそうな区分 */
export function defaultSlot(now = new Date()): Slot {
  const h = new Date(now.getTime() + 9 * 3600_000).getUTCHours();
  if (h >= 4 && h < 10) return "breakfast";
  if (h >= 10 && h < 15) return "lunch";
  if (h >= 17 && h < 23) return "dinner";
  return "snack";
}

const num = (v: unknown, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? round1(Math.min(max, Math.max(0, n))) : 0;
};
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** AI や画面から来た料理の一覧を、DB に入る形にそろえる。名前のないものは捨てる */
export function cleanItems(raw: unknown): Item[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 30)
    .map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      return {
        name: str(o.name, 100),
        amount: str(o.amount, 50),
        kcal: num(o.kcal, 10000),
        p: num(o.p, 1000),
        f: num(o.f, 1000),
        c: num(o.c, 2000),
      };
    })
    .filter((i) => i.name !== "");
}

export type Estimate = { items: Item[]; comment: string; note: string };

export function parseEstimate(text: string): Estimate {
  const o = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, "")) as Record<string, unknown>;
  return { items: cleanItems(o?.items), comment: str(o?.comment, 400), note: str(o?.note, 200) };
}

/** 食事日の検証。YYYY-MM-DD の実在する日で、今日の1年前〜明日までだけ許す。だめなら null */
export function validEatenOn(raw: unknown, today = jstToday()): string | null {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const t = Date.parse(`${raw}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== raw) return null;
  const base = Date.parse(`${today}T00:00:00Z`);
  const day = 86_400_000;
  return t >= base - 366 * day && t <= base + day ? raw : null;
}

/** 保存に成功した食事日を、ホームへ一度だけ渡す Cookie の名前 */
export const SAVED_COOKIE = "mg_saved_day";

/** Cookie の文字列から、保存できた食事日を取り出す。ない・正しくないときは null */
export function savedDayFrom(cookie: string, today = jstToday()): string | null {
  const pair = cookie.split(";").map((s) => s.trim()).find((s) => s.startsWith(`${SAVED_COOKIE}=`));
  return pair ? validEatenOn(pair.slice(SAVED_COOKIE.length + 1), today) : null;
}

/** 保存できたことのお知らせ。今日以外の日なら、画面の集計は今日の分だと添える */
export function savedMessage(day: string, today: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const saved = `${y === ty ? "" : `${y}年`}${m}月${d}日の食事として保存しました。`;
  return day === today ? saved : `${saved}下の集計は今日（${tm}月${td}日）の分です。`;
}
