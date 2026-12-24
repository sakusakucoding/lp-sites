import "server-only";
import { cookies } from "next/headers";
import { db, FILES, rows } from "./db";
import { same, sign } from "./secret";
import type { EventRow } from "./viewer";

export type FileRow = { id: string; name: string; mime: string; size: number };
export type ResourceRow = {
  id: string;
  title: string;
  note: string;
  url: string | null;
  visible: boolean;
  file: FileRow | null;
};

export async function listResources(eventId: string, onlyVisible: boolean): Promise<ResourceRow[]> {
  let q = db()
    .from("evp_resources")
    .select("id, title, note, url, visible, file:evp_files(id, name, mime, size)")
    .eq("event_id", eventId)
    .order("sort")
    .order("created_at");
  if (onlyVisible) q = q.eq("visible", true);
  return rows(await q) as unknown as ResourceRow[];
}

/** 資料・画像の期限つきURL。ブラウザで開けない形式（PowerPoint など）は、元のファイル名で保存させる */
export async function signedUrl(path: string, name: string, mime: string): Promise<string> {
  const inline = mime === "application/pdf" || mime.startsWith("image/");
  const { data, error } = await db().storage.from(FILES).createSignedUrl(path, 600, inline ? undefined : { download: name });
  if (error) throw new Error(`storage: ${error.message}`);
  return data.signedUrl;
}

// ---- 写真の合言葉。合っていた端末に、合言葉ごとの署名を Cookie で渡す（合言葉を変えると、前の署名は無効になる）
type PhotoEvent = Pick<EventRow, "id" | "photo_url" | "photo_pass">;
export const photoCookie = (e: PhotoEvent) => `evp_photo_${e.id.slice(0, 8)}`;
export const photoProof = (e: PhotoEvent) => sign(`photo:${e.id}:${e.photo_pass}`);

export async function photosUnlocked(e: PhotoEvent): Promise<boolean> {
  if (!e.photo_pass) return true;
  const v = (await cookies()).get(photoCookie(e))?.value;
  return Boolean(v && same(v, photoProof(e)));
}
