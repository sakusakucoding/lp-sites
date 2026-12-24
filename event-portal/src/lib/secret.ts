import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { db, rows } from "./db";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** サーバーだけが作れる署名。環境変数を増やさないよう、secret キーから用途別の鍵を作る */
export function sign(s: string): string {
  const key = createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update("evp-sign-v1").digest();
  return createHmac("sha256", key).update(s).digest("base64url");
}

export function same(a: string, b: string): boolean {
  const x = Buffer.from(sha256(a));
  const y = Buffer.from(sha256(b));
  return timingSafeEqual(x, y);
}

/** 回数制限に使うための、接続元のハッシュ（IP そのものは保存しない） */
export async function ipKey(): Promise<string> {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return sign(`ip:${ip}`).slice(0, 22);
}

/** key ごとに windowSec 秒で limit 回まで。超えたら false */
export async function hit(key: string, limit: number, windowSec: number): Promise<boolean> {
  return rows(await db().rpc("evp_hit", { p_key: key, p_limit: limit, p_window: windowSec })) as boolean;
}

/** 数えずに、すでに制限に達しているかだけを見る */
export async function blocked(key: string, limit: number, windowSec: number): Promise<boolean> {
  const { data } = await db().from("evp_rate_limits").select("hits, window_start").eq("key", key).maybeSingle();
  return Boolean(data && data.hits >= limit && Date.now() - Date.parse(data.window_start) < windowSec * 1000);
}
