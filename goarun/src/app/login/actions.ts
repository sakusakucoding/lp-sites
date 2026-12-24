"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { step: "email" | "code"; email: string; error?: string };

export async function login(prev: LoginState, formData: FormData): Promise<LoginState> {
  if (formData.has("restart")) return { step: "email", email: "" };
  const supabase = await createClient();

  if (prev.step === "email") {
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { step: "email", email, error: "メールアドレスを確認してください。" };
    // 同じ Supabase をほかのアプリと共用しているので、登録済みの人にだけメールを送る。
    // 未登録でも同じ画面に進み、登録の有無が分からないようにする
    const { data: allowed } = await supabase.rpc("gr_can_sign_up", { p_email: email });
    if (allowed === true) {
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
      if (error) {
        console.error("signInWithOtp", error.status, error.message);
        return {
          step: "email",
          email,
          error: error.status === 429 ? "メールの送りすぎです。1時間ほどおいてください。" : "メールを送れませんでした。",
        };
      }
    }
    return { step: "code", email };
  }

  const token = String(formData.get("token") ?? "").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { ...prev, error: "コードは数字で入れてください。" };
  const { error } = await supabase.auth.verifyOtp({ email: prev.email, token, type: "email" });
  if (error) return { ...prev, error: "コードが違うか、期限が切れています。" };
  redirect("/");
}
