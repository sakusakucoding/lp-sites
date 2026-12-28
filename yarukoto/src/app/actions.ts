"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";
import { pushReady, sendPush, type PushTarget } from "@/lib/push";
import { db, loadComments, loadSnapshot } from "@/lib/data";
import { CATS, isDate, isMonth, jstToday, type Category, type Comment, type Snapshot } from "@/lib/model";

// ok で snap がないとき = 保存はできたが、そのあとの読み込みだけ失敗した（もう一度押すと二重になるので、失敗とは分ける）
export type ActionResult = { ok: true; snap?: Snapshot; settled?: boolean } | { ok: false; error: string; snap?: Snapshot };

// DB の関数が返すエラーを、画面に出すことばにする
function message(e: unknown): string {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : "";
  if (m.includes("child can check only today") || m.includes("child can uncheck only today")) return "チェックできるのは今日の分だけだよ";
  if (m.includes("future date")) return "まだ先の日です";
  if (m.includes("not enough money")) return "貯金箱の お金が足りないよ";
  if (m.includes("bad amount")) return "10円ずつの金額を入れてね";
  if (m.includes("no piggy bank")) return "この子に貯金箱はありません";
  if (m.includes("not enough points")) return "ポイントが足りないよ";
  if (m.includes("parent account only")) return "親のアカウント（メールでログイン）からだけできます";
  if (m.includes("parent only")) return "親のアカウントからだけできます";
  if (m.includes("not scheduled")) return "この日のやることではありません";
  if (m.includes("another family")) return "そのアドレスはほかの家族で使われています";
  if (m.includes("cannot remove yourself") || m.includes("cannot demote yourself")) return "自分自身は変えられません";
  if (m.includes("pin must be 4 digits")) return "番号は数字4けたです";
  if (m.includes("bonus already played")) return "このボーナスは もう あそんだよ";
  if (m.includes("bonus not available")) return "いまは ボーナスが ないよ";
  if (m.includes("day off date required")) return "休む日を選んでね";
  if (m.includes("day off in the past")) return "休む日は 今日からあとの日を選んでね";
  if (m.includes("day already achieved")) return "その日はもう花丸なので、有給は使えません";
  if (m.includes("day off already requested")) return "その日はもう有給を申請しています";
  if (m.includes("bad category")) return "この子には、その種類のやることは作れません";
  if (m.includes("kid not found")) return "その子は見つかりません";
  if (m.includes("child only")) return "ボーナスゲームは子どものアカウントで あそべるよ";
  if (m.includes("not a family member")) return "家族の一覧に入っていません";
  console.error("ykc action", m);
  return "うまくいきませんでした。もう一度ためしてください";
}

/** 書き込みのあとの読み直し。1回だけやり直し、それでもだめなら undefined（書き込みの結果は変えない） */
async function reread<T>(load: () => Promise<T>): Promise<T | undefined> {
  for (let i = 0; i < 2; i++) {
    try {
      return await load();
    } catch (e) {
      console.error("ykc reread", (e as { message?: string } | null)?.message);
    }
  }
  return undefined;
}

/** RPC を1つ呼んで、最新の画面データを返す */
async function run(month: unknown, fn: string, args: Record<string, unknown> = {}): Promise<ActionResult> {
  const ym = isMonth(month) ? month : jstToday().slice(0, 7);
  const supabase = await db();
  const { data, error } = await supabase.rpc(fn, args);
  const snap = await reread(() => loadSnapshot(supabase, ym));
  if (snap === null) redirect("/login");
  if (error) return { ok: false, error: message(error), snap };
  const settled = data === true || (data && typeof data === "object" && (data as { settled?: boolean }).settled === true);
  return { ok: true, snap, settled: Boolean(settled) };
}

const cat = (c: unknown): Category => (CATS.includes(c as Category) ? (c as Category) : "help");
const date = (d: unknown) => {
  if (!isDate(d)) throw new Error("bad date");
  return d;
};
const text = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);
const int = (n: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));

export async function refreshAction(month: string): Promise<ActionResult> {
  const supabase = await db();
  const snap = await loadSnapshot(supabase, isMonth(month) ? month : jstToday().slice(0, 7));
  if (!snap) redirect("/login");
  return { ok: true, snap };
}

// ---- チェック・承認
export async function checkAction(month: string, taskId: string, d: string) {
  return run(month, "ykc_check", { p_task: taskId, p_date: date(d) });
}
export async function uncheckAction(month: string, taskId: string, d: string) {
  return run(month, "ykc_uncheck", { p_task: taskId, p_date: date(d) });
}
export async function approveAction(month: string, taskId: string, d: string, points: number | null) {
  return run(month, "ykc_approve", { p_task: taskId, p_date: date(d), p_points: points == null ? null : int(points, 0, 1000) });
}
export async function unapproveAction(month: string, taskId: string, d: string) {
  return run(month, "ykc_unapprove", { p_task: taskId, p_date: date(d) });
}
export async function approveAllAction(month: string, d: string | null) {
  return run(month, "ykc_approve_all", { p_date: d ? date(d) : null });
}
export async function addDayTaskAction(month: string, d: string, name: string, category: string, points: number | null, kidId: string | null = null) {
  const nm = text(name, 20);
  if (!nm) return { ok: false, error: "名前を入れてね" } as ActionResult;
  return run(month, "ykc_add_day_task", { p_date: date(d), p_name: nm, p_category: cat(category), p_points: points == null ? null : int(points, 0, 1000), p_kid: kidId });
}
export async function markAchievedAction(month: string, d: string, on: boolean, kidId: string | null = null) {
  return run(month, on ? "ykc_mark_achieved" : "ykc_unmark_achieved", { p_date: date(d), p_kid: kidId });
}

// ---- やることのマスタ
export async function saveTaskAction(month: string, input: { id: string | null; kidId: string | null; name: string; category: string; points: number; weekdays: number[]; onlyDate: string | null }) {
  const nm = text(input.name, 20);
  if (!nm) return { ok: false, error: "名前を入れてください" } as ActionResult;
  const days = [...new Set((input.weekdays ?? []).map(Number).filter((w) => w >= 0 && w <= 6))];
  if (!days.length && !isDate(input.onlyDate)) return { ok: false, error: "曜日を1つ以上選んでください" } as ActionResult;
  return run(month, "ykc_upsert_task", {
    p_id: input.id || null, p_name: nm, p_category: cat(input.category), p_points: int(input.points, 0, 1000),
    p_weekdays: days, p_only_date: days.length ? null : input.onlyDate, p_kid: input.id ? null : input.kidId,
  });
}
export async function archiveTaskAction(month: string, id: string) {
  return run(month, "ykc_archive_task", { p_id: id });
}

// ---- チャット
export async function commentsAction(d: string): Promise<Comment[]> {
  return loadComments(await db(), date(d));
}
export async function postCommentAction(d: string, body: string): Promise<{ ok: boolean; error?: string; comments?: Comment[] }> {
  const supabase = await db();
  const b = text(body, 500);
  let error: string | undefined;
  if (b) {
    const r = await supabase.rpc("ykc_post_comment", { p_date: date(d), p_body: b });
    if (r.error) error = message(r.error);
    else if (typeof r.data === "string") after(() => notifyComment(r.data as string));
  }
  return { ok: !error, error, comments: await reread(() => loadComments(supabase, date(d))) };
}
/** 書き込みの新着を、書いた人以外の家族の端末へ通知する（失敗しても書き込みには影響しない） */
async function notifyComment(id: string) {
  try {
    const secret = process.env.CRON_SECRET;
    const env = supabaseEnv();
    if (!secret || !env || !pushReady()) return;
    const supabase = createClient(env.url, env.key, { auth: { persistSession: false } });
    const { data, error } = await supabase.rpc("ykc_push_comment", { p_secret: secret, p_comment_id: id });
    if (error || !data) return;
    const n = data as { title: string; body: string; date: string; targets: PushTarget[] };
    await Promise.all(n.targets.map(async (t) => {
      const r = await sendPush(t, { title: n.title, body: n.body, url: "/", tag: `chat-${n.date}` }, 60 * 60 * 24);
      if (r === "gone") await supabase.rpc("ykc_push_drop", { p_secret: secret, p_endpoint: t.endpoint });
    }));
  } catch (e) {
    console.error("ykc chat push", (e as Error).message);
  }
}

export async function deleteCommentAction(d: string, id: string) {
  const supabase = await db();
  const r = await supabase.rpc("ykc_delete_comment", { p_id: id });
  return { ok: !r.error, error: r.error ? message(r.error) : undefined, comments: await reread(() => loadComments(supabase, date(d))) };
}

// ---- 交換
export async function requestRewardAction(month: string, rewardId: string, dayOff?: { date: string; kidId: string }) {
  if (dayOff && !isDate(dayOff.date)) return { ok: false, error: "休む日を選んでね" } as ActionResult;
  return run(month, "ykc_request_reward", dayOff ? { p_reward: rewardId, p_date: dayOff.date, p_kid: dayOff.kidId } : { p_reward: rewardId });
}
export async function cancelRequestAction(month: string, id: string) {
  return run(month, "ykc_cancel_request", { p_id: id });
}
export async function decideRequestAction(month: string, id: string, approve: boolean) {
  return run(month, "ykc_decide_request", { p_id: id, p_approve: approve });
}
export async function saveRewardAction(month: string, input: { id: string | null; name: string; cost: number; note: string; dayOff: boolean }) {
  const nm = text(input.name, 30);
  if (!nm) return { ok: false, error: "名前を入れてください" } as ActionResult;
  return run(month, "ykc_upsert_reward", { p_id: input.id || null, p_name: nm, p_cost: int(input.cost, 1, 100000), p_note: text(input.note, 60), p_day_off: input.dayOff === true });
}
export async function archiveRewardAction(month: string, id: string) {
  return run(month, "ykc_archive_reward", { p_id: id });
}


// ---- 貯金箱の払い戻し（10円単位。ポイントの交換と同じ申請→承認）
export async function piggyRequestAction(month: string, kidId: string, amount: number) {
  return run(month, "ykc_piggy_request", { p_kid: kidId, p_amount: int(amount, 0, 1_000_000) });
}
export async function piggyCancelAction(month: string, id: string) {
  return run(month, "ykc_piggy_cancel", { p_id: id });
}
export async function piggyDecideAction(month: string, id: string, approve: boolean) {
  return run(month, "ykc_piggy_decide", { p_id: id, p_approve: approve });
}

// ---- 家族のメンバー（親のアカウントだけ）
export async function saveMemberAction(month: string, email: string, role: string, name: string) {
  const e = text(email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { ok: false, error: "メールアドレスを確認してください" } as ActionResult;
  const nm = text(name, 20);
  if (!nm) return { ok: false, error: "呼び名を入れてください" } as ActionResult;
  return run(month, "ykc_upsert_member", { p_email: e, p_role: role === "parent" ? "parent" : "child", p_name: nm });
}
export async function removeMemberAction(month: string, email: string) {
  return run(month, "ykc_remove_member", { p_email: email });
}

// ---- 花丸ボーナスゲーム（子どものアカウントだけ。1日1回）
export async function bonusStartAction(month: string, d: string, kidId: string | null = null) {
  return run(month, "ykc_bonus_start", { p_date: date(d), p_kid: kidId });
}
export async function bonusFinishAction(month: string, d: string, points: number, kidId: string | null = null) {
  return run(month, "ykc_bonus_finish", { p_date: date(d), p_points: int(points, 0, 10), p_kid: kidId });
}

// ---- 子ども（ページ）の追加と名前の変更（親のアカウントだけ）
export async function addKidAction(month: string, name: string, kind: string) {
  const nm = text(name, 20);
  if (!nm) return { ok: false, error: "名前を入れてください" } as ActionResult;
  return run(month, "ykc_add_kid", { p_name: nm, p_kind: kind === "points" ? "points" : "simple" });
}
export async function renameKidAction(month: string, id: string, name: string) {
  const nm = text(name, 20);
  if (!nm) return { ok: false, error: "名前を入れてください" } as ActionResult;
  return run(month, "ykc_rename_kid", { p_id: id, p_name: nm });
}

// ---- 通知（家族の端末）
export async function pushSubscribeAction(sub: { endpoint: string; p256dh: string; auth: string }): Promise<{ ok: boolean; error?: string }> {
  const supabase = await db();
  const { error } = await supabase.rpc("ykc_push_subscribe", { p_endpoint: text(sub.endpoint, 1000), p_p256dh: text(sub.p256dh, 200), p_auth: text(sub.auth, 100) });
  return error ? { ok: false, error: message(error) } : { ok: true };
}
export async function pushUnsubscribeAction(endpoint: string): Promise<{ ok: boolean }> {
  const supabase = await db();
  const { error } = await supabase.rpc("ykc_push_unsubscribe", { p_endpoint: text(endpoint, 1000) });
  return { ok: !error };
}

export async function signOutAction() {
  const supabase = await db();
  await supabase.rpc("ykc_lock_parent");
  await supabase.auth.signOut();
  redirect("/login");
}
