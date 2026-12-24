import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Message, Note, Profile, Run, Thread } from "./model";

/** ログイン中で、登録されている人か */
export async function getViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  const { data: member, error } = await supabase.rpc("gr_is_member");
  if (error) throw new Error(error.message);
  return { supabase, userId: data.claims.sub, member: member === true };
}

/** 登録されていない人はホーム（案内）へ */
export async function requireMember() {
  const v = await getViewer();
  if (!v.member) redirect("/");
  return v;
}

type Client = Awaited<ReturnType<typeof createClient>>;

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

const RUN_COLUMNS = "id,ran_on,started_at,distance_km,duration_sec,avg_hr,kind,effort,memo,source";
const toRun = (r: Record<string, unknown>) =>
  ({ ...r, distance_km: Number(r.distance_km), started_at: (r.started_at as string | null)?.slice(0, 5) ?? null }) as Run;

/** from〜to（両端を含む）の記録。新しい順 */
export async function getRuns(supabase: Client, from: string, to: string): Promise<Run[]> {
  const rows = check(
    await supabase.from("gr_runs").select(RUN_COLUMNS).gte("ran_on", from).lte("ran_on", to)
      .order("ran_on", { ascending: false }).order("created_at", { ascending: false }),
  );
  return (rows ?? []).map(toRun);
}

export async function getRecentRuns(supabase: Client, limit: number): Promise<Run[]> {
  const rows = check(
    await supabase.from("gr_runs").select(RUN_COLUMNS)
      .order("ran_on", { ascending: false }).order("created_at", { ascending: false }).limit(limit),
  );
  return (rows ?? []).map(toRun);
}

export async function getRun(supabase: Client, id: string): Promise<Run | null> {
  const row = check(await supabase.from("gr_runs").select(RUN_COLUMNS).eq("id", id).maybeSingle());
  return row ? toRun(row) : null;
}

export async function getProfile(supabase: Client): Promise<Profile | null> {
  return check(await supabase.from("gr_profiles").select("birth_year,history,run_days,best").maybeSingle()) as Profile | null;
}

export async function getNotes(supabase: Client): Promise<Note[]> {
  return check(
    await supabase.from("gr_notes").select("id,content,noted_on").order("created_at", { ascending: false }).limit(50),
  ) as Note[];
}

export async function getThreads(supabase: Client): Promise<Thread[]> {
  return check(await supabase.from("gr_threads").select("id,title").order("created_at", { ascending: false })) as Thread[];
}

export async function getThread(supabase: Client, id: string): Promise<Thread | null> {
  return check(await supabase.from("gr_threads").select("id,title").eq("id", id).maybeSingle()) as Thread | null;
}

/** 直近の limit 件を古い順で */
export async function getMessages(supabase: Client, threadId: string, limit: number): Promise<Message[]> {
  const rows = check(
    await supabase.from("gr_messages").select("id,role,content").eq("thread_id", threadId)
      .order("seq", { ascending: false }).limit(limit),
  ) as Message[];
  return rows.reverse();
}
