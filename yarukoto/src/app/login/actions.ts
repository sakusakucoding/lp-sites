"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { supabaseEnv } from "@/lib/supabase/env";

export type LoginState =
  | { step: "email"; error?: string }
  | { step: "code"; email: string; error?: string; info?: string };

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const codeStep = (email: string): LoginState => ({
  step: "code",
  email,
  info: "登録されているアドレスなら、ログイン用のメールが届きます。メールのリンクを開くか、書かれているコードを入れてください。",
});

export async function sendCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!isEmail(email)) return { step: "email", error: "メールアドレスを確認してください。" };
  const supabase = await createClient();
  if (!supabase) return { step: "email", error: "準備中です（Supabase 未接続）。" };

  // ほかのアプリと同じ Supabase を使っているので、家族の一覧（ykc_members）にあるアドレスだけ新しくアカウントを作る。
  // 一覧にない人にも同じ返事をして、登録の有無が分からないようにする
  const { data: allowed } = await supabase.rpc("ykc_can_sign_up", { p_email: email });

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  // メールのリンクは別の端末で開かれることが多い（娘さんのスマホのログインを、親のメールで受けるなど）ので、
  // リンクだけでログインできる方式で送る。戻り先 /auth/callback がトークンを受け取る
  const env = supabaseEnv()!;
  const mailer = createPlainClient(env.url, env.key, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await mailer.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: allowed === true, emailRedirectTo: `${proto}://${host}/auth/callback` },
  });
  if (error) {
    console.error("signInWithOtp", error.status, error.message);
    if (allowed !== true) return codeStep(email);
    if (error.status === 429) return { step: "email", error: "メールの送りすぎで、いまは送れません。1時間ほどおいてからお試しください。" };
    return { step: "email", error: "メールを送れませんでした。少し時間をおいてお試しください。" };
  }
  return codeStep(email);
}

export async function verifyCode(_prev: LoginState | null, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!isEmail(email)) return { step: "email", error: "最初からやり直してください。" };
  const token = String(formData.get("token") ?? "").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { step: "code", email, error: "コードは数字で入れてください。" };
  const supabase = await createClient();
  if (!supabase) return { step: "email", error: "準備中です（Supabase 未接続）。" };
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { step: "code", email, error: "コードが違うか、期限が切れています。" };
  redirect("/");
}

/** /auth/callback から。メールのリンクに付いてきたトークンで、この端末をログイン状態にする */
export async function acceptSession(accessToken: string, refreshToken: string) {
  const supabase = await createClient();
  if (!supabase || !accessToken || !refreshToken) redirect("/login?error=link");
  const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  if (error) redirect("/login?error=link");
  redirect("/");
}
