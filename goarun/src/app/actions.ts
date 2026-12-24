"use server";

// サーバーアクションは直接 POST でも呼べるので、どれも最初にログインと登録を確かめる
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMessages, getNotes, getProfile, getRuns, getThread, requireMember } from "@/lib/data";
import { AiError, askCoach, readShot } from "@/lib/gemini";
import { createClient } from "@/lib/supabase/server";
import { addDays, cleanRun, coachContext, jstToday, updatedOne, type RunDraft, type Source } from "@/lib/model";

type Failed = { error: string };

function fail(label: string, message: string): Failed {
  console.error(label, message);
  return { error: "保存できませんでした。もう一度お試しください。" };
}

export async function readScreenshot(base64: string): Promise<{ draft: RunDraft } | Failed> {
  await requireMember();
  if (typeof base64 !== "string" || !base64 || base64.length > 2_800_000) return { error: "画像が大きすぎます。" };
  try {
    const draft = await readShot(base64, jstToday());
    return draft ? { draft } : { error: "ランの記録が読み取れませんでした。距離と時間が写った画面を選んでください。" };
  } catch (e) {
    if (e instanceof AiError) return { error: e.message };
    throw e;
  }
}

/** id があれば直す、なければ足す */
export async function saveRun(input: unknown, id: string | null, source: Source): Promise<Failed | void> {
  const { supabase } = await requireMember();
  const cleaned = cleanRun(input, jstToday());
  if ("error" in cleaned) return cleaned;
  if (id) {
    // 更新は、対象の1件が実際に更新できたときだけ成功にする（別の画面で消えていたら新規作成もしない）
    const { data, error } = await supabase.from("gr_runs").update(cleaned.run).eq("id", String(id)).select("id");
    if (error) return fail("gr_runs", error.message);
    if (!updatedOne(data)) return { error: "この記録は見つかりませんでした（別の画面で削除された可能性があります）。入力はそのまま残しています。「記録」の一覧を開き直して確認してください。" };
  } else {
    const { error } = await supabase.from("gr_runs").insert({ ...cleaned.run, source: source === "screenshot" ? "screenshot" : "manual" });
    if (error) return fail("gr_runs", error.message);
  }
  revalidatePath("/", "layout");
  redirect(id ? "/runs" : "/");
}

export async function deleteRun(formData: FormData) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("gr_runs").delete().eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/runs");
}

export async function createThread(formData: FormData) {
  const { supabase } = await requireMember();
  const title = String(formData.get("title") ?? "").trim().slice(0, 60);
  if (!title) redirect("/coach");
  const { data, error } = await supabase.from("gr_threads").insert({ title }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/coach/${data.id}`);
}

export async function deleteThread(formData: FormData) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("gr_threads").delete().eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/coach");
  redirect("/coach");
}

export async function sendMessage(threadId: string, message: string): Promise<Failed | void> {
  const { supabase } = await requireMember();
  const text = String(message).trim();
  if (!text) return { error: "相談したいことを入れてください。" };
  if (text.length > 1000) return { error: "1000文字までにしてください。" };
  const thread = await getThread(supabase, String(threadId));
  if (!thread) return { error: "この相談は見つかりません。" };

  const today = jstToday();
  const [profile, runs, notes, history] = await Promise.all([
    getProfile(supabase),
    getRuns(supabase, addDays(today, -27), today),
    getNotes(supabase),
    getMessages(supabase, thread.id, 20),
  ]);
  let reply: string;
  try {
    const context = `${coachContext(today, profile, runs, notes)}\n\n## 今の相談テーマ\n${thread.title}`;
    reply = await askCoach(context, history, text);
  } catch (e) {
    if (e instanceof AiError) return { error: e.message };
    throw e;
  }
  // 返事がもらえたときだけ、質問と返事をまとめて残す
  const { error } = await supabase.from("gr_messages").insert([
    { thread_id: thread.id, role: "user", content: text },
    { thread_id: thread.id, role: "coach", content: reply },
  ]);
  if (error) return fail("gr_messages", error.message);
  revalidatePath(`/coach/${thread.id}`);
}

export async function addNote(content: string, threadId: string | null): Promise<Failed | void> {
  const { supabase } = await requireMember();
  const text = String(content).replace(/\s+/g, " ").trim();
  if (!text || text.length > 200) return { error: "ノートは1〜200文字で入れてください。" };
  const { error } = await supabase.from("gr_notes").insert({ content: text, noted_on: jstToday(), thread_id: threadId });
  if (error) return fail("gr_notes", error.message);
  revalidatePath("/coach", "layout");
}

export async function deleteNote(formData: FormData) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("gr_notes").delete().eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/coach");
}

export async function saveProfile(_prev: string | null, formData: FormData): Promise<string | null> {
  const { supabase, userId } = await requireMember();
  const year = String(formData.get("birth_year") ?? "").trim();
  const { error } = await supabase.from("gr_profiles").upsert({
    user_id: userId,
    birth_year: year ? Math.round(Number(year)) : null,
    history: String(formData.get("history") ?? "").trim().slice(0, 500),
    run_days: [...new Set(formData.getAll("run_days").map(Number))].filter((d) => d >= 0 && d <= 6).sort(),
    best: String(formData.get("best") ?? "").trim().slice(0, 300),
    updated_at: new Date().toISOString(),
  });
  if (error) return fail("gr_profiles", error.message).error;
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  // 同じ Supabase を使うほかのアプリのログインは残す
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
