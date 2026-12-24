import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/**
 * secret キーのクライアント。RLS を通り抜けるので、呼ぶ前に必ず
 * viewer.ts（参加者）か admin.ts（管理者）で「だれが・どのイベントを」を確かめること。
 */
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL と SUPABASE_SECRET_KEY を設定してください");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

/** エラーなら投げ、そうでなければ中身を返す */
export function rows<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(`db: ${r.error.message}`);
  return r.data as NonNullable<T>;
}

export const FILES = "evp-files";
export const ICONS = "evp-icons";
