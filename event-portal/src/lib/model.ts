// 画面とサーバーの両方で使う、型・上限・入力の検証。DB の check 制約と同じ値にしておく。

export const LIMITS = {
  title: 60,
  nickname: 20,
  bio: 140,
  message: 500,
  long: 4000,
  venue: 200,
  photoNote: 1000,
  pageTitle: 16,
  resourceTitle: 80,
  resourceNote: 300,
  schedule: 60,
  blocks: 60,
} as const;

export const ICON_COUNT = 18;
export const ICON_MAX_BYTES = 1_000_000; // 端末側で縮小してから送るので、ふつうは 50KB 以下
export const FILE_MAX_BYTES = 50 * 1024 * 1024;
export const FILE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "画像",
  "image/jpeg": "画像",
  "image/webp": "画像",
  "image/gif": "画像",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
};

// ---- アイコンの9色。main に ink（こい色）か白を重ねる。tint は名札の背景などの淡い色
export type Color = { no: number; name: string; main: string; ink: string; tint: string };
export const COLORS: Color[] = [
  { no: 1, name: "あか", main: "#e5484d", ink: "#5a0f16", tint: "#ffe1e1" },
  { no: 2, name: "オレンジ", main: "#f5822a", ink: "#542400", tint: "#ffe6d1" },
  { no: 3, name: "きいろ", main: "#f7c11e", ink: "#463300", tint: "#fff2c4" },
  { no: 4, name: "きみどり", main: "#84bd22", ink: "#283d00", tint: "#e8f5cb" },
  { no: 5, name: "みどり", main: "#149a70", ink: "#003827", tint: "#cdf1e2" },
  { no: 6, name: "みずいろ", main: "#25addc", ink: "#00384d", tint: "#d2f1fc" },
  { no: 7, name: "あお", main: "#3464e4", ink: "#0a1c5c", tint: "#dbe5ff" },
  { no: 8, name: "むらさき", main: "#8755da", ink: "#2b105e", tint: "#eadfff" },
  { no: 9, name: "ピンク", main: "#ee639f", ink: "#570c31", tint: "#ffe0ec" },
];
export const GRAY: Color = { no: 0, name: "なし", main: "#8d96b3", ink: "#232a45", tint: "#e7eaf3" };
export const colorOf = (no: number | null | undefined): Color => COLORS.find((c) => c.no === no) ?? GRAY;

export type Icon =
  | { kind: "default"; color: number | null }
  | { kind: "standard"; no: number; color: number }
  | { kind: "custom"; v: string; color: number | null };

export type Person = { id: string; nickname: string; bio: string; icon: Icon };

export type PageKind = "overview" | "participants" | "resources" | "chat" | "custom";
export type Tab = { id: string; kind: PageKind; title: string; visible: boolean };
export const tabPath = (t: { id: string; kind: PageKind }) => (t.kind === "custom" ? `p/${t.id}` : t.kind);

export type ScheduleItem = { time: string; title: string; note: string };

export type Block =
  | { type: "heading"; text: string }
  | { type: "text"; text: string }
  | { type: "image"; fileId: string; alt: string }
  | { type: "file"; fileId: string; label: string }
  | { type: "link"; url: string; label: string };
export const BLOCK_NAMES: Record<Block["type"], string> = {
  heading: "見出し",
  text: "文章",
  image: "画像",
  file: "PDF・資料",
  link: "リンク",
};

export type ChatMessage = { id: string; body: string; at: string; mine: boolean; author: Person; hearts: number; hearted: boolean };

// ---- 検証

/** 文字数。絵文字などのサロゲートペアも1文字と数える（Postgres の char_length と同じ） */
export const len = (s: string) => Array.from(s).length;

// 制御文字と、文字の並びを逆転させてなりすましに使える記号
const UNSAFE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** 1行の入力。改行や連続する空白は1つの空白にする */
export const line = (v: unknown) => String(v ?? "").replace(UNSAFE, "").replace(/\s+/g, " ").trim();
/** 複数行の入力。3行以上の空行はつめる */
export const text = (v: unknown) =>
  String(v ?? "").replace(/\r\n?/g, "\n").replace(UNSAFE, "").replace(/\n{4,}/g, "\n\n\n").trim();

/** 入力されたイベントIDを保存形にそろえる（全角・大文字・前後の空白を直す）。形が違えば null */
export function normalizeCode(v: unknown): string | null {
  const s = String(v ?? "").normalize("NFKC").replace(/[‐‑–—−ー]/g, "-").replace(/\s/g, "").toLowerCase();
  return /^[a-z0-9][a-z0-9-]{2,30}[a-z0-9]$/.test(s) ? s : null;
}

/** http(s) の URL だけを通す（javascript: などを弾く）。だめなら null */
export function httpUrl(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s || s.length > 2000 || !/^https?:\/\//i.test(s)) return null;
  try {
    return new URL(s).href;
  } catch {
    return null;
  }
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);

export const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

export class InputError extends Error {}
function must(ok: boolean, message: string): asserts ok {
  if (!ok) throw new InputError(message);
}
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];

/** プロフィールの文字の部分 */
export function parseProfile(v: { nickname: unknown; bio: unknown }) {
  const nickname = line(v.nickname);
  const bio = text(v.bio);
  must(nickname !== "", "ニックネームを入力してください。");
  must(len(nickname) <= LIMITS.nickname, `ニックネームは${LIMITS.nickname}文字以内で入力してください。`);
  must(len(bio) <= LIMITS.bio, `自己紹介は${LIMITS.bio}文字以内で入力してください。`);
  return { nickname, bio };
}

export function parseSchedule(v: unknown): ScheduleItem[] {
  const items = list(v)
    .map((x) => ({ time: line(x.time), title: line(x.title), note: text(x.note) }))
    .filter((x) => x.time || x.title || x.note);
  must(items.length <= LIMITS.schedule, `スケジュールは${LIMITS.schedule}件までです。`);
  for (const x of items) {
    must(len(x.time) <= 20, "スケジュールの時刻は20文字以内で入力してください。");
    must(len(x.title) <= 100, "スケジュールの内容は100文字以内で入力してください。");
    must(len(x.note) <= 500, "スケジュールの補足は500文字以内で入力してください。");
  }
  return items;
}

/** 独自ページの中身。空の部品は捨てる */
export function parseBlocks(v: unknown): Block[] {
  const out: Block[] = [];
  for (const x of list(v)) {
    if (x.type === "heading") {
      const t = line(x.text);
      must(len(t) <= 80, "見出しは80文字以内で入力してください。");
      if (t) out.push({ type: "heading", text: t });
    } else if (x.type === "text") {
      const t = text(x.text);
      must(len(t) <= LIMITS.long, `文章は1つ${LIMITS.long}文字以内で入力してください。`);
      if (t) out.push({ type: "text", text: t });
    } else if (x.type === "image" && isUuid(x.fileId)) {
      out.push({ type: "image", fileId: x.fileId, alt: line(x.alt).slice(0, 200) });
    } else if (x.type === "file" && isUuid(x.fileId)) {
      out.push({ type: "file", fileId: x.fileId, label: line(x.label).slice(0, 200) });
    } else if (x.type === "link") {
      if (!line(x.url) && !line(x.label)) continue;
      const url = httpUrl(x.url);
      must(url !== null, "リンクは https:// から始まるURLを入力してください。");
      out.push({ type: "link", url, label: line(x.label).slice(0, 200) });
    }
  }
  must(out.length <= LIMITS.blocks, `1ページに置ける部品は${LIMITS.blocks}個までです。`);
  return out;
}

// ---- 日時（日本時間）

const JST = "Asia/Tokyo";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("ja-JP", { timeZone: JST, ...o });
const DATE = fmt({ year: "numeric", month: "long", day: "numeric", weekday: "short" });
const SHORT = fmt({ month: "long", day: "numeric", weekday: "short" });
const TIME = fmt({ hour: "numeric", minute: "2-digit", hour12: false });

export const formatDate = (iso: string) => DATE.format(new Date(iso));
export const formatDay = (iso: string) => SHORT.format(new Date(iso));
export const formatTime = (iso: string) => TIME.format(new Date(iso));

/** 開催日時。同じ日なら終了は時刻だけにする */
export function formatPeriod(start: string | null, end: string | null): string {
  if (!start) return "";
  const from = `${formatDate(start)} ${formatTime(start)}`;
  if (!end) return `${from}〜`;
  return formatDate(start) === formatDate(end)
    ? `${from}〜${formatTime(end)}`
    : `${from}〜${formatDate(end)} ${formatTime(end)}`;
}

/** <input type="datetime-local"> の値（日本時間）⇔ ISO */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  return new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 16);
}
export function fromLocalInput(v: unknown): string | null {
  const s = String(v ?? "");
  if (!s) return null;
  must(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s), "日時を正しく入力してください。");
  const d = new Date(`${s}:00+09:00`);
  must(!Number.isNaN(d.getTime()), "日時を正しく入力してください。");
  return d.toISOString();
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/** 文章の中の URL を切り出す。末尾の句読点や閉じかっこはリンクに含めない */
export function splitLinks(s: string): { text: string; url?: string }[] {
  const out: { text: string; url?: string }[] = [];
  let last = 0;
  for (const m of s.matchAll(/https?:\/\/[^\s<>"'、。，．（）「」『』【】]+/g)) {
    const raw = m[0].replace(/[.,!?:;)\]]+$/, "");
    const url = httpUrl(raw);
    if (!url) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: raw, url });
    last = m.index + raw.length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
