import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db, ICONS } from "./db";
import { ICON_MAX_BYTES, InputError } from "./model";

/**
 * プロフィール画像を 256×256 の WebP に作り直して保存し、保存先を返す。
 * 送られてきたファイルはそのまま使わない（撮影場所などのメタデータと、画像以外の中身がここで落ちる）
 */
export async function storeIcon(eventId: string, file: File): Promise<string> {
  if (file.size > ICON_MAX_BYTES) throw new InputError("画像が大きすぎます。別の画像を選んでください。");
  let image: Buffer;
  try {
    const src = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 });
    const { format } = await src.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error(`format: ${format}`);
    image = await src.rotate().resize(256, 256, { fit: "cover" }).flatten({ background: "#fff" }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new InputError("この画像は使えません。JPEG・PNG・WebP の画像を選んでください。");
  }
  const path = `${eventId}/${randomUUID()}.webp`;
  const { error } = await db().storage.from(ICONS).upload(path, image, { contentType: "image/webp" });
  if (error) throw new Error(`storage: ${error.message}`);
  return path;
}

/** 使わなくなった画像を消す。失敗しても、もうどこからも参照されないので操作は続ける */
export async function dropIcon(path: string | null | undefined) {
  if (!path) return;
  const { error } = await db().storage.from(ICONS).remove([path]);
  if (error) console.error("dropIcon", error.message);
}
