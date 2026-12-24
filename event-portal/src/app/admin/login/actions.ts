"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { authClient, authEnv, isAdminEmail, signedInByMail } from "@/lib/admin";
import { hit, ipKey } from "@/lib/secret";

export type LoginState = { email?: string; error?: string };

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** ログイン用のメールを送る。許可リストにないアドレスには送らないが、返事は同じにして登録の有無を知らせない */
export async function sendMail(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!isEmail(email)) return { error: "メールアドレスを確認してください。" };
  if (!(await hit(`login:${await ipKey()}`, 10, 600))) return { error: "続けて送れません。10分ほどおいてお試しください。" };
  if (!isAdminEmail(email)) return { email };

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  // メールのリンクはメールアプリ側のブラウザで開かれることが多いので、送った端末でなくても使える方式で送る。
  // 戻り先の /admin/auth/callback がトークンを受け取る
  const { url, key } = authEnv();
  const mailer = createClient(url, key, { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { error } = await mailer.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: `${proto}://${host}/admin/auth/callback` } });
  if (error) {
    console.error("signInWithOtp", error.status, error.message);
    return { error: error.status === 429 ? "メールの送りすぎで、いまは送れません。少し時間をおいてお試しください。" : "メールを送れませんでした。少し時間をおいてお試しください。" };
  }
  return { email };
}

export async function verifyCode(email: string, _prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const token = String(form.get("token") ?? "").normalize("NFKC").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { error: "コードは数字で入力してください。" };
  if (!(await hit(`verify:${await ipKey()}`, 10, 600))) return { error: "続けて試せません。10分ほどおいてお試しください。" };
  if (!isAdminEmail(email)) return { error: "コードが違うか、期限が切れています。" };
  const { error } = await (await authClient()).auth.verifyOtp({ email, token, type: "email" });
  if (error) return { error: "コードが違うか、期限が切れています。" };
  redirect("/admin");
}

/** メールのリンクに付いてきたトークンで、この端末をログイン状態にする。管理者でなければ、すぐにログアウトさせる */
export async function acceptSession(accessToken: string, refreshToken: string): Promise<void> {
  const supabase = await authClient();
  const { data, error } = await supabase.auth.setSession({ access_token: String(accessToken), refresh_token: String(refreshToken) });
  if (error) redirect("/admin/login?error=link");
  if (!isAdminEmail(data.user?.email) || !(await signedInByMail(supabase))) {
    await supabase.auth.signOut({ scope: "local" }); // 管理者本人の、ほかの端末のログインは切らない
    redirect("/admin/login?error=link");
  }
  redirect("/admin");
}

export async function logout() {
  await (await authClient()).auth.signOut({ scope: "local" }); // ほかの端末のログインは残す
  redirect("/admin/login");
}
