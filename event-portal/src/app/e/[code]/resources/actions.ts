"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { photoCookie, photoProof } from "@/lib/resources";
import { blocked, hit, ipKey, same } from "@/lib/secret";
import { getTab } from "@/lib/viewer";

// 4桁は1万通りしかないので、まちがいの回数を接続元ごとに数えて総当たりを止める。
// 会場のWi-Fiでは全員が同じ接続元になるため、正しい入力は数えず、上限にも余裕を持たせる
const MISSES = 30;
const WINDOW = 15 * 60;

export async function unlockPhotos(code: string, _prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { event } = await getTab(code, "resources");
  if (!event.photo_url || !event.photo_pass) return {};
  const key = `photo:${event.id}:${await ipKey()}`;
  if (await blocked(key, MISSES, WINDOW)) return { error: "まちがいが続いたため、しばらく受け付けられません。15分ほどおいてお試しください。" };
  const pass = String(form.get("pass") ?? "").normalize("NFKC").trim();
  if (!same(pass, event.photo_pass)) {
    await hit(key, MISSES, WINDOW);
    return { error: "合言葉が違います。" };
  }
  (await cookies()).set(photoCookie(event), photoProof(event), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/e/${event.code}`,
    maxAge: 90 * 24 * 3600,
  });
  refresh();
  return {};
}
