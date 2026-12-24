import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { cleanItems, type Meal, type Profile } from "./model";

/** ログイン中で、登録されている人か */
export async function getViewer() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  const { data: member, error } = await supabase.rpc("mg_is_member");
  if (error) throw new Error(error.message);
  return { supabase, userId: data.claims.sub, member: member === true };
}

type Client = Awaited<ReturnType<typeof createClient>>;

export async function getProfile(supabase: Client): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("mg_profiles")
    .select("sex,height_cm,weight_kg,age,activity,target_kcal,ratio_p,ratio_f,ratio_c")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Profile | null;
}

export async function getMeals(supabase: Client, date: string): Promise<Meal[]> {
  const { data, error } = await supabase
    .from("mg_meals")
    .select("id,slot,memo,ai_comment,ai_note,mg_meal_items(name,amount,kcal,p,f,c,position)")
    .eq("eaten_on", date)
    .order("created_at")
    .order("position", { referencedTable: "mg_meal_items" });
  if (error) throw new Error(error.message);
  return data.map(({ mg_meal_items, ...m }) => ({ ...(m as Omit<Meal, "items">), items: cleanItems(mg_meal_items) }));
}
