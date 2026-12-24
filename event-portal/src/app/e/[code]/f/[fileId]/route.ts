import { currentAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { isUuid } from "@/lib/model";
import { signedUrl } from "@/lib/resources";
import { findEvent } from "@/lib/viewer";

type FileRow = { path: string; name: string; mime: string };

/** 資料・画像。公開中のイベントの、表示中のタブに載っているものだけを、10分だけ有効なURLへ案内する */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string; fileId: string }> }) {
  const { code, fileId } = await params;
  const event = await findEvent(code);
  if (!event || !isUuid(fileId)) return new Response("Not found", { status: 404 });
  const { data } = await db().rpc("evp_viewable_file", { p_event: event.id, p_file: fileId });
  let file = (data as FileRow[] | null)?.[0];
  if (!file && (await currentAdmin())) {
    // 編集中でまだ載せていないものも、管理者は確かめられる
    const r = await db().from("evp_files").select("path, name, mime").eq("id", fileId).eq("event_id", event.id).maybeSingle();
    file = r.data ?? undefined;
  }
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(null, {
    status: 302,
    headers: { Location: await signedUrl(file.path, file.name, file.mime), "Cache-Control": "private, max-age=300" },
  });
}
