import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { addDays, monthRange, type Comment, type Me, type Snapshot } from "@/lib/model";

export async function db() {
  const supabase = await createClient();
  if (!supabase) throw new Error("Supabase の接続情報がありません（NEXT_PUBLIC_SUPABASE_URL など）");
  return supabase;
}

/** 今見ている人（未ログイン・家族の一覧にない人は null） */
export async function getMe(supabase: SupabaseClient): Promise<Me | null> {
  const { data, error } = await supabase.rpc("ykc_me");
  if (error) throw error;
  return (data as Me | null) ?? null;
}

/** 画面に出すものをまとめて読む。読み取りは RLS で自分の家族の行だけになる */
export async function loadSnapshot(supabase: SupabaseClient, month: string): Promise<Snapshot | null> {
  const me = await getMe(supabase);
  if (!me) return null;
  const { first, last } = monthRange(month);
  const from = addDays(first, -1); // 1日のゲームOKには前月末日の花丸が要る
  // 今日のゲームOK・今日のシートは、別の月を見ているときも要る
  const lo = me.today < from ? addDays(me.today, -1) : from;
  const hi = me.today > last ? me.today : last;

  const [tasks, checks, pending, results, comments, rewards, redemptions, points, members, bonus, kids, piggy, piggyReqs, daysOff] = await Promise.all([
    supabase.from("ykc_tasks").select("id,kid_id,name,category,points,weekdays,only_date,added_role,archived,sort").order("sort"),
    supabase.from("ykc_checks").select("task_id,kid_id,date,category,points,status,checked_at").gte("date", lo).lte("date", hi),
    supabase.from("ykc_checks").select("task_id,kid_id,date,category,points,status,checked_at").eq("status", "applied").or(`date.lt.${lo},date.gt.${hi}`),
    // 連続日数を数えるため、花丸は少し前から読む
    supabase.from("ykc_day_results").select("kid_id,date,manual,achieved_at").gte("date", addDays(lo, -100)).lte("date", hi),
    supabase.from("ykc_daily_comments").select("date").gte("date", first).lte("date", last),
    supabase.from("ykc_rewards").select("id,name,cost,note,sort,day_off").eq("archived", false).order("cost").order("sort"),
    supabase.from("ykc_redemptions").select("id,reward_id,reward_name,cost,status,requested_by,requested_at,decided_at,day_off_date").order("requested_at", { ascending: false }).limit(60),
    supabase.rpc("ykc_points"),
    supabase.from("ykc_members").select("email,role,display_name").order("role").order("display_name"),
    supabase.from("ykc_bonus_plays").select("kid_id,date,points,finished_at").gte("date", addDays(me.today, -7)),
    supabase.from("ykc_kids").select("id,name,kind,daily_yen,sort").order("sort").order("created_at"),
    supabase.rpc("ykc_piggy_summary"),
    supabase.from("ykc_piggy_withdrawals").select("id,kid_id,amount,status,requested_by,requested_at,decided_at").order("requested_at", { ascending: false }).limit(60),
    supabase.from("ykc_redemptions").select("kid_id,date:day_off_date,status").not("day_off_date", "is", null).in("status", ["requested", "approved"]),
  ]);
  for (const r of [tasks, checks, pending, results, comments, rewards, redemptions, points, members, bonus, kids, piggy, piggyReqs, daysOff]) {
    if (r.error) throw r.error;
  }
  return {
    me,
    month,
    tasks: tasks.data ?? [],
    checks: [...(checks.data ?? []), ...(pending.data ?? [])],
    results: results.data ?? [],
    bonus: bonus.data ?? [],
    commentDays: [...new Set((comments.data ?? []).map((c) => c.date as string))],
    rewards: rewards.data ?? [],
    redemptions: redemptions.data ?? [],
    points: points.data,
    members: members.data ?? [],
    kids: kids.data ?? [],
    piggy: (piggy.data ?? {}) as Snapshot["piggy"],
    piggyReqs: piggyReqs.data ?? [],
    daysOff: daysOff.data ?? [],
  } as Snapshot;
}

export async function loadComments(supabase: SupabaseClient, date: string): Promise<Comment[]> {
  const { data, error } = await supabase
    .from("ykc_daily_comments")
    .select("id,date,author_id,author_name,author_role,body,created_at")
    .eq("date", date)
    .order("created_at");
  if (error) throw error;
  return (data ?? []) as Comment[];
}
