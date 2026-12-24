import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";

// 管理者の確認。Supabase のメール認証に加えて、環境変数 ADMIN_EMAILS にあるアドレスだけを通す。

export function authEnv() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL と SUPABASE_PUBLISHABLE_KEY を設定してください");
  return { url, key };
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.trim().toLowerCase());
}

export async function authClient() {
  const { url, key } = authEnv();
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" },
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // サーバーコンポーネントからは書けない。セッションの更新は proxy.ts が行う
        }
      },
    },
  });
}

/** ログイン中の管理者のアドレス。そうでなければ null。Cookie の中身は信用せず、毎回 Supabase に確かめる */
export const currentAdmin = cache(async (): Promise<string | null> => {
  // 参加者（ログインしていない人）のために Supabase へ問い合わせない
  if (!(await cookies()).getAll().some((c) => c.name.startsWith("sb-"))) return null;
  const { data } = await (await authClient()).auth.getUser();
  const user = data.user;
  return user?.email_confirmed_at && isAdminEmail(user.email) ? user.email! : null;
});

/** 管理画面のすべてのページ・操作の先頭で呼ぶ */
export async function requireAdmin(): Promise<string> {
  return (await currentAdmin()) ?? redirect("/admin/login");
}
