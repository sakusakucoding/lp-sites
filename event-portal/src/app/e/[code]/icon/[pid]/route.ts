import { currentAdmin } from "@/lib/admin";
import { db, ICONS } from "@/lib/db";
import { isUuid } from "@/lib/model";
import { findEvent } from "@/lib/viewer";

/** 参加者がアップロードしたアイコン。非表示にされたものは管理者にだけ返す */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; pid: string }> }) {
  const { code, pid } = await params;
  const event = await findEvent(code);
  if (!event || !isUuid(pid)) return new Response("Not found", { status: 404 });
  const { data: p } = await db()
    .from("evp_participants")
    .select("icon_path, icon_hidden, hidden")
    .eq("id", pid)
    .eq("event_id", event.id)
    .maybeSingle();
  if (!p?.icon_path || (p.icon_hidden && !(await currentAdmin()))) return new Response("Not found", { status: 404 });
  const { data: image } = await db().storage.from(ICONS).download(p.icon_path);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(image, {
    // URL の v= は画像を替えるたびに変わるので、長く持たせてよい
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=86400, immutable" },
  });
}
