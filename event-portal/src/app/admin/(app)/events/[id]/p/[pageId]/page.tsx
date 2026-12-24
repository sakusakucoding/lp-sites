import { notFound } from "next/navigation";
import { adminEvent } from "@/lib/admin-data";
import { db, rows } from "@/lib/db";
import type { FileRow } from "@/lib/resources";
import { PageEditor } from "@/ui/admin/page-editor";

export default async function CustomPageAdmin({ params }: { params: Promise<{ id: string; pageId: string }> }) {
  const { id, pageId } = await params;
  const e = await adminEvent(id);
  const page = e.pages.find((p) => p.id === pageId && p.kind === "custom") ?? notFound();
  const files = rows(await db().from("evp_files").select("id, name, mime, size").eq("event_id", e.id)) as FileRow[];
  return <PageEditor key={page.id} eventId={e.id} pageId={page.id} initial={{ title: page.title, visible: page.visible, blocks: page.blocks }} files={files} />;
}
