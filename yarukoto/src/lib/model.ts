// 画面とサーバーで共有する型と、DB を呼ばない計算（日付・予定・花丸・ゲームOK）。
// 判定の本体は DB の関数（ykc_check / ykc_private.settle）にあり、ここは表示用に同じルールをなぞる。

export type Category = "help" | "learn" | "try";
export const CATS: Category[] = ["help", "learn", "try"];
export const CAT_NAME: Record<Category, string> = { help: "家のお手伝い", learn: "学ぼう", try: "やってみよう" };
export const CAT_KID: Record<Category, string> = { help: "家のお手伝い", learn: "学ぼう", try: "やってみよう" };

export type Role = "parent" | "child";

/** 子ども（ページの単位）。points=ポイント制（3種類）、simple=ポイントなし（家のお手伝い・やってみようの2種類。花丸の日は貯金箱にお金が入る） */
export type KidKind = "points" | "simple";
export type Kid = { id: string; name: string; kind: KidKind; daily_yen: number; sort: number };

/** その子どもに使うやることの種類（DB の ykc_private.kid_cats と同じ） */
export function catsOf(kind: KidKind): Category[] {
  return kind === "simple" ? ["help", "try"] : CATS;
}

export type Me = {
  user_id: string;
  email: string;
  role: Role;
  display_name: string;
  family_id: string;
  family_name: string;
  has_pin: boolean;
  parent_unlocked_until: string | null;
  today: string;
};

export type Task = {
  id: string;
  kid_id: string;
  name: string;
  category: Category;
  points: number;
  weekdays: number[];
  only_date: string | null;
  added_role: Role;
  archived: boolean;
  sort: number;
};

export type CheckStatus = "applied" | "approved";
export type Check = {
  task_id: string;
  kid_id: string;
  date: string;
  category: Category;
  points: number;
  status: CheckStatus;
  checked_at: string;
};

export type DayResult = { kid_id: string; date: string; manual: boolean; achieved_at: string };

export type Comment = {
  id: string;
  date: string;
  author_id: string;
  author_name: string;
  author_role: Role;
  body: string;
  created_at: string;
};

export type Reward = { id: string; name: string; cost: number; note: string | null; sort: number; day_off: boolean }; // day_off=休む日を選んで申請するメニュー（有給）

export type RedemptionStatus = "requested" | "approved" | "rejected" | "cancelled";
export type Redemption = {
  id: string;
  reward_id: string | null;
  reward_name: string;
  cost: number;
  status: RedemptionStatus;
  requested_by: string;
  requested_at: string;
  decided_at: string | null;
  day_off_date: string | null; // 有給で休む日
};

/** 有給の日。requested=申請中、approved=休み（花丸は付かず、連続も途切れない） */
export type DayOff = { kid_id: string; date: string; status: "requested" | "approved" };

export type BonusPlay = { kid_id: string; date: string; points: number; finished_at: string | null };

export type Points = { earned: number; bonus?: number; pending: number; spent: number; reserved: number; balance: number; available: number };

/** 貯金箱の集計（円）。earned=入った累積、spent=払い出し済み、reserved=申請中、balance=いまの残高、available=申請に使える額 */
export type PiggySummary = { earned: number; spent: number; reserved: number; balance: number; available: number };
export type PiggyWithdrawal = {
  id: string;
  kid_id: string;
  amount: number;
  status: RedemptionStatus;
  requested_by: string;
  requested_at: string;
  decided_at: string | null;
};
export const EMPTY_PIGGY: PiggySummary = { earned: 0, spent: 0, reserved: 0, balance: 0, available: 0 };

export type Member = { email: string; role: Role; display_name: string };

export type Snapshot = {
  me: Me;
  month: string; // YYYY-MM
  tasks: Task[];
  checks: Check[]; // 表示中の月（＋前月末日）のチェック と、日付を問わず申請中のもの
  results: DayResult[];
  bonus: BonusPlay[]; // 花丸ボーナスゲームを遊んだ日（直近だけ）
  commentDays: string[]; // 表示中の月でチャットに書き込みがある日
  rewards: Reward[];
  redemptions: Redemption[];
  daysOff: DayOff[]; // 有給の日（申請中と承認済み）
  points: Points;
  members: Member[];
  kids: Kid[]; // 子ども（ページ）の一覧。最初の子どもが先頭
  piggy: Record<string, PiggySummary>; // 子どもごとの貯金箱（累積・払い出し・残高）
  piggyReqs: PiggyWithdrawal[]; // 貯金箱の払い戻し申請（新しい順）
};

/** 1人の子どものページとして見せる画面データ（やること・チェック・花丸・ボーナスをその子の分だけにする） */
export function forKid(snap: Snapshot, kidId: string): Snapshot {
  return {
    ...snap,
    tasks: snap.tasks.filter((t) => t.kid_id === kidId),
    checks: snap.checks.filter((c) => c.kid_id === kidId),
    results: snap.results.filter((r) => r.kid_id === kidId),
    bonus: snap.bonus.filter((b) => b.kid_id === kidId),
    daysOff: snap.daysOff.filter((d) => d.kid_id === kidId),
  };
}

/** 親として操作できるか（親のアカウント、または PIN で切り替え中） */
export function isParentMode(me: Me, now = Date.now()) {
  if (me.role === "parent") return true;
  return me.parent_unlocked_until != null && Date.parse(me.parent_unlocked_until) > now;
}

// ---------------------------------------------------------------------------
// 日付（すべて日本時間の "YYYY-MM-DD"。0時で厳密に切り替える）
// ---------------------------------------------------------------------------

const JST = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });

/** 日本時間の今日 */
export function jstToday(now: Date = new Date()) {
  return JST.format(now); // en-CA は YYYY-MM-DD
}

const pad = (n: number) => String(n).padStart(2, "0");
const toUTC = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUTC = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function addDays(s: string, n: number) {
  const d = toUTC(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}
export function weekday(s: string) {
  return toUTC(s).getUTCDay();
}
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
export function daysInMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function monthRange(ym: string) {
  return { first: `${ym}-01`, last: `${ym}-${pad(daysInMonth(ym))}` };
}
export function isMonth(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}
export function isDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(toUTC(s)) === s;
}
export function md(s: string) {
  const [, m, d] = s.split("-").map(Number);
  return `${m}/${d}`;
}

// ---------------------------------------------------------------------------
// 予定・花丸・ゲームOK
// ---------------------------------------------------------------------------

/** その日に予定されているやること（DB の ykc_private.scheduled と同じ） */
export function scheduled(tasks: Task[], date: string) {
  const w = weekday(date);
  return tasks.filter((t) => !t.archived && (t.only_date ? t.only_date === date : t.weekdays.includes(w)));
}

/** その日にシートへ出すやること：予定のもの＋（あとで曜日が変わっても）チェックが付いているもの */
export function dayTasks(tasks: Task[], checks: Check[], date: string) {
  const list = scheduled(tasks, date);
  const ids = new Set(list.map((t) => t.id));
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const c of checks) {
    if (c.date !== date || ids.has(c.task_id)) continue;
    const t = byId.get(c.task_id);
    if (t) {
      list.push({ ...t, category: c.category });
      ids.add(t.id);
    }
  }
  return list.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "ja"));
}

/** その日、承認済みになっている種類（花丸の判定に使う） */
export function doneCategories(checks: Check[], date: string) {
  return new Set(checks.filter((c) => c.date === date && c.status === "approved").map((c) => c.category));
}

/** その日、申請中（まだ承認されていない）のものがある種類 */
export function appliedCategories(checks: Check[], date: string) {
  return new Set(checks.filter((c) => c.date === date && c.status === "applied").map((c) => c.category));
}

/** 3つの種類それぞれ1つ以上が承認済みなら条件達成（DB の ykc_private.settle と同じ） */
export function meetsCondition(checks: Check[], date: string) {
  const s = doneCategories(checks, date);
  return CATS.every((c) => s.has(c));
}

/** 花丸が確定しているか（一度確定したら、チェックを外してもタスクが変わっても消えない） */
export function achieved(results: DayResult[], date: string) {
  return results.some((r) => r.date === date);
}

/** その日の有給（申請中か承認済み）。なければ undefined */
export function dayOff(daysOff: DayOff[], date: string) {
  return daysOff.find((d) => d.date === date);
}

/** 花丸の連続日数（今日がまだなら昨日から数える）。承認済みの有給の日は、数えずにとばす（途切れない） */
export function streak(results: DayResult[], daysOff: DayOff[], today: string) {
  const ok = new Set(results.map((r) => r.date));
  const off = new Set(daysOff.filter((d) => d.status === "approved").map((d) => d.date));
  let d = ok.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok.has(d) || off.has(d)) {
    if (ok.has(d)) n++;
    d = addDays(d, -1);
  }
  return n;
}

/** 有給を事後に申請できる日数（7日前まで）。DB の ykc_request_reward と同じ */
export const DAY_OFF_BACK = 7;

/** その日はゲームOKか：前の日に花丸が確定しているか、前の日が承認済みの有給 */
export function gameOK(results: DayResult[], daysOff: DayOff[], date: string) {
  const prev = addDays(date, -1);
  return achieved(results, prev) || dayOff(daysOff, prev)?.status === "approved";
}

/** 花丸ボーナスゲームの遊べる日の幅（今日をふくめて、さかのぼる日数） */
export const BONUS_DAYS = 3;

/** いま遊べる花丸ボーナスの日（いちばん新しいもの）。なければ null */
export function bonusDate(results: DayResult[], bonus: BonusPlay[], today: string): string | null {
  for (let k = 0; k <= BONUS_DAYS; k++) {
    const d = addDays(today, -k);
    if (achieved(results, d) && !bonus.some((b) => b.date === d)) return d;
  }
  return null;
}
