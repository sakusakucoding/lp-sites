// 型と計算（画面にもサーバーにも依存しない。tests/ で確かめる）

export const KINDS = ["jog", "long", "workout", "race", "other"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { jog: "ジョグ", long: "ロング走", workout: "ポイント練習", race: "レース", other: "その他" };
export const WEEKDAYS = ["月", "火", "水", "木", "金", "土", "日"];

export type Source = "manual" | "screenshot";
export type Run = {
  id: string;
  ran_on: string; // YYYY-MM-DD
  started_at: string | null; // HH:MM
  distance_km: number;
  duration_sec: number;
  avg_hr: number | null;
  kind: Kind;
  effort: number | null;
  memo: string;
  source: Source;
};
/** 画面の入力欄そのまま（すべて文字列） */
export type RunDraft = {
  ran_on: string;
  started_at: string;
  distance_km: string;
  duration: string;
  avg_hr: string;
  kind: Kind;
  effort: string;
  memo: string;
};
export type Profile = { birth_year: number | null; history: string; run_days: number[]; best: string };
export type Note = { id: string; content: string; noted_on: string };
export type Thread = { id: string; title: string };
export type Message = { id: string; role: "user" | "coach"; content: string };

/** 日本時間の今日（YYYY-MM-DD） */
export function jstToday(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);
}

/** 0=月 … 6=日 */
export const weekday = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
export const weekStart = (date: string) => addDays(date, -weekday(date));

export function isDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** "1:02:03" "32:10" "45"（分）を秒にする。読めなければ null */
export function parseDuration(text: string): number | null {
  const s = text.trim().replace(/：/g, ":");
  if (!/^\d{1,3}(:[0-5]?\d){0,2}(\.\d+)?$/.test(s)) return null;
  const parts = s.replace(/\.\d+$/, "").split(":").map(Number);
  const sec = parts.length === 1 ? parts[0] * 60 : parts.reduce((a, n) => a * 60 + n, 0);
  return sec > 0 && sec <= 604800 ? sec : null;
}

export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** 1km あたりのペース */
export function formatPace(sec: number, km: number): string {
  if (!(sec > 0) || !(km > 0)) return "-";
  const p = Math.round(sec / km);
  return `${Math.floor(p / 60)}'${String(p % 60).padStart(2, "0")}"/km`;
}

export const formatKm = (km: number) => String(Math.round(km * 100) / 100);

export function totals(runs: Run[]) {
  return { km: Math.round(runs.reduce((a, r) => a + r.distance_km, 0) * 100) / 100, count: runs.length };
}

/** その月のカレンダー（月曜始まり）。月の外は null */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(weekday(first)).fill(null);
  for (let d = 0; d < days; d++) cells.push(addDays(first, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export const emptyDraft = (today: string): RunDraft => ({
  ran_on: today, started_at: "", distance_km: "", duration: "", avg_hr: "", kind: "jog", effort: "", memo: "",
});

export const toDraft = (r: Run): RunDraft => ({
  ran_on: r.ran_on,
  started_at: r.started_at ?? "",
  distance_km: String(r.distance_km),
  duration: formatDuration(r.duration_sec),
  avg_hr: r.avg_hr === null ? "" : String(r.avg_hr),
  kind: r.kind,
  effort: r.effort === null ? "" : String(r.effort),
  memo: r.memo,
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const time = (v: unknown) => (/^([01]\d|2[0-3]):[0-5]\d/.test(str(v, 8)) ? str(v, 8).slice(0, 5) : "");

/** 画面から来た入力を確かめて、DB に入る形にする */
export function cleanRun(raw: unknown, today: string): { run: Omit<Run, "id" | "source"> } | { error: string } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ran_on = str(o.ran_on, 10);
  if (!isDate(ran_on)) return { error: "日付を入れてください。" };
  if (ran_on > today) return { error: "先の日付は記録できません。" };
  const km = Math.round(Number(str(o.distance_km, 10)) * 100) / 100;
  if (!(km > 0 && km <= 500)) return { error: "距離（km）を確認してください。" };
  const sec = parseDuration(str(o.duration, 12));
  if (sec === null) return { error: "時間は「32:10」や「1:05:00」の形で入れてください。" };
  const optional = (v: unknown, min: number, max: number) => {
    const s = str(v, 5);
    if (!s) return null;
    const n = Math.round(Number(s));
    return n >= min && n <= max ? n : NaN;
  };
  const avg_hr = optional(o.avg_hr, 30, 250);
  if (Number.isNaN(avg_hr)) return { error: "平均心拍を確認してください。" };
  const effort = optional(o.effort, 1, 10);
  if (Number.isNaN(effort)) return { error: "きつさは 1〜10 で入れてください。" };
  return {
    run: {
      ran_on,
      started_at: time(o.started_at) || null,
      distance_km: km,
      duration_sec: sec,
      avg_hr,
      kind: KINDS.includes(o.kind as Kind) ? (o.kind as Kind) : "other",
      effort,
      memo: str(o.memo, 500),
    },
  };
}

export const parseJson = (text: string) =>
  JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, "")) as Record<string, unknown>;

/** スクショ読み取りの返事を入力欄の形にする。読めなかった項目は空のまま。ランでなければ null */
export function parseShot(text: string, today: string): RunDraft | null {
  const o = parseJson(text);
  if (o?.is_run !== true) return null;
  const date = str(o.date, 10);
  const km = Number(o.distance_km);
  const sec = parseDuration(str(o.duration, 12));
  const hr = Math.round(Number(o.avg_hr));
  return {
    ...emptyDraft(today),
    ran_on: isDate(date) && date <= today ? date : "",
    started_at: time(o.start_time),
    distance_km: km > 0 && km <= 500 ? formatKm(km) : "",
    duration: sec === null ? "" : formatDuration(sec),
    avg_hr: hr >= 30 && hr <= 250 ? String(hr) : "",
  };
}

/** コーチに毎回渡す前提（氏名・メールは入れない） */
export function coachContext(today: string, profile: Profile | null, runs: Run[], notes: Note[]): string {
  const age = profile?.birth_year ? `${Number(today.slice(0, 4)) - profile.birth_year}歳前後` : "未入力";
  const days = profile?.run_days.length ? profile.run_days.map((d) => WEEKDAYS[d]).join("") : "未入力";
  const lines = runs.map((r) =>
    [
      `${r.ran_on}(${WEEKDAYS[weekday(r.ran_on)]}) ${KIND_LABEL[r.kind]} ${formatKm(r.distance_km)}km ${formatDuration(r.duration_sec)} ${formatPace(r.duration_sec, r.distance_km)}`,
      r.avg_hr ? `心拍${r.avg_hr}` : "",
      r.effort ? `きつさ${r.effort}/10` : "",
      r.memo ? `メモ: ${r.memo}` : "",
    ].filter(Boolean).join(" "),
  );
  return [
    `今日: ${today}(${WEEKDAYS[weekday(today)]})`,
    `年齢: ${age}`,
    `走歴: ${profile?.history || "未入力"}`,
    `走れる曜日: ${days}`,
    `自己ベスト: ${profile?.best || "未入力"}`,
    "",
    "## コーチノート（決めたこと）",
    ...(notes.length ? notes.map((n) => `- ${n.content}（${n.noted_on}）`) : ["なし"]),
    "",
    "## 直近4週の記録",
    ...(lines.length ? lines : ["なし"]),
  ].join("\n");
}

/** 更新結果（`.select("id")` の戻り）が、ちょうど1件のときだけ true。0件・null・複数件は成功扱いにしない */
export const updatedOne = (rows: unknown): boolean => Array.isArray(rows) && rows.length === 1;
