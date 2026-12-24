import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { db, rows } from "@/lib/db";
import { formatDate } from "@/lib/model";
import { Glyph } from "@/ui/glyphs";

type Row = { id: string; code: string; title: string; published: boolean; starts_at: string | null; participants: number; messages: number };

export default async function EventsPage() {
  await requireAdmin();
  const events = rows(
    await db().from("evp_event_summaries").select("id, code, title, published, starts_at, participants, messages").order("starts_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false }),
  ) as Row[];
  return (
    <main className="ad-main stack">
      <div className="ad-title">
        <h1 className="section-title">イベント一覧</h1>
        <Link href="/admin/events/new" className="btn"><Glyph name="plus" />新しいイベント</Link>
      </div>
      {events.length === 0 ? <p className="empty">まだイベントがありません。「新しいイベント」から作成してください。</p> : (
        <ul className="ad-events">
          {events.map((e) => (
            <li key={e.id}>
              <Link href={`/admin/events/${e.id}`} prefetch={false}>
                <span className="state" data-on={e.published}>{e.published ? "公開中" : "非公開"}</span>
                <strong>{e.title}</strong>
                <span className="sub">ID：{e.code}</span>
                <span className="sub">{e.starts_at ? formatDate(e.starts_at) : "日時未定"}・登録{e.participants}人・投稿{e.messages}件</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
