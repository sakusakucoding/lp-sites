import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

/** ログイン中の人として DB にアクセスする（RLS がその人で効く） */
export async function createClient() {
  const env = supabaseEnv();
  if (!env) throw new Error("Supabase の環境変数がありません");
  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // サーバーコンポーネントからは書けない。セッションの更新は proxy.ts が行う
        }
      },
    },
  });
}
