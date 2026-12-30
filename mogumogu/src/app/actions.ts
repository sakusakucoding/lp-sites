"use server";

// サーバーアクションは直接 POST でも呼べるので、どれも最初にログインと登録を確かめる
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMeals, getProfile, getViewer } from "@/lib/data";
import { estimateMeal, EstimateError } from "@/lib/gemini";
import { createClient } from "@/lib/supabase/server";
import { cleanItems, jstToday, SAVED_COOKIE, SLOTS, sumItems, validEatenOn, type Estimate, type Slot } from "@/lib/model";

async function requireMember() {
  const v = await getViewer();
  if (!v.member) redirect("/");
  return v;
}

export type EstimateResult = { ok: true; estimate: Estimate } | { ok: false; error: string };

export async function estimate(text: string, eatenOn?: string): Promise<EstimateResult> {
  const { supabase } = await requireMember();
  // 見積もりが参照する「ここまでの食事」は、記録する日（選んだ日）にそろえる
  const day = validEatenOn(eatenOn ?? jstToday());
  if (!day) return { ok: false, error: "日付が正しくありません。選び直してください。" };
  const input = String(text).trim();
  if (!input) return { ok: false, error: "食べたものを入れてください。" };
  if (input.length > 500) return { ok: false, error: "500文字までにしてください。" };
  const [profile, meals] = await Promise.all([getProfile(supabase), getMeals(supabase, day)]);
  try {
    const result = await estimateMeal(input, {
      eaten: sumItems(meals.flatMap((m) => m.items)),
      targetKcal: profile?.target_kcal ?? 2000,
    });
    if (result.items.length === 0) return { ok: false, error: "食事が読み取れませんでした。料理名と量を書いてみてください。" };
    return { ok: true, estimate: result };
  } catch (e) {
    if (e instanceof EstimateError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function saveMeal(input: { slot: Slot; memo: string; comment: string; note: string; items: unknown; eatenOn: string }) {
  const { supabase } = await requireMember();
  const items = cleanItems(input.items);
  // 日付は入力開始時（または本人が選んだ日）。保存した瞬間の日付にはしない
  const day = validEatenOn(input.eatenOn);
  if (!day) return { error: "日付が正しくありません。選び直してください。" };
  if (!SLOTS.includes(input.slot) || items.length === 0) return { error: "料理名を1つ以上入れてください。" };
  const { error } = await supabase.rpc("mg_save_meal", {
    p_eaten_on: day,
    p_slot: input.slot,
    p_memo: String(input.memo).slice(0, 500),
    p_ai_comment: String(input.comment).slice(0, 400),
    p_ai_note: String(input.note).slice(0, 200),
    p_items: items,
  });
  if (error) {
    console.error("mg_save_meal", error.message);
    return { error: "保存できませんでした。もう一度お試しください。" };
  }
  // 保存できたときだけ、検証済みの日付をホームへ渡す（画面側で読んで消すので httpOnly にしない）
  (await cookies()).set(SAVED_COOKIE, day, { path: "/", maxAge: 60, sameSite: "lax" });
  revalidatePath("/");
  redirect("/");
}

export async function deleteMeal(formData: FormData) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("mg_meals").delete().eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/");
}

export async function signOut() {
  const supabase = await createClient();
  // 同じ Supabase を使うほかのアプリのログインは残す
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
