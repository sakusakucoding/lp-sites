"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data";

export async function saveProfile(_prev: string | null, formData: FormData): Promise<string | null> {
  const { supabase, userId, member } = await getViewer();
  if (!member) redirect("/");
  const n = (k: string) => Number(formData.get(k));
  const row = {
    user_id: userId,
    sex: String(formData.get("sex")),
    height_cm: n("height_cm"),
    weight_kg: n("weight_kg"),
    age: Math.round(n("age")),
    activity: String(formData.get("activity")),
    target_kcal: Math.round(n("target_kcal")),
    ratio_p: Math.round(n("ratio_p")),
    ratio_f: Math.round(n("ratio_f")),
    ratio_c: Math.round(n("ratio_c")),
    updated_at: new Date().toISOString(),
  };
  if (row.ratio_p + row.ratio_f + row.ratio_c !== 100) return "PFC の割合は、合計が 100 になるようにしてください。";
  const { error } = await supabase.from("mg_profiles").upsert(row);
  if (error) {
    console.error("mg_profiles", error.message);
    return "保存できませんでした。入力した数字の範囲を確認してください。";
  }
  revalidatePath("/");
  redirect("/");
}
