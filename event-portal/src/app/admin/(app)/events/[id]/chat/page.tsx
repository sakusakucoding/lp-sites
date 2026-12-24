import { adminEvent } from "@/lib/admin-data";
import { db, rows } from "@/lib/db";
import { PARTICIPANT_COLUMNS, toAdminPerson, type ParticipantRow } from "@/lib/viewer";
import { MessageRow } from "@/ui/admin/people";
import { AutoRefresh } from "@/ui/admin/shell";

const MAX = 500;

export default async function ChatAdmin({ params }: { params: Promise<{ id: string }> }) {
  const e = await adminEvent((await params).id);
  const messages = rows(
    await db().from("evp_messages").select(`id, body, hidden, created_at, author:evp_participants!inner(${PARTICIPANT_COLUMNS})`)
      .eq("event_id", e.id).order("created_at", { ascending: false }).limit(MAX),
  ) as unknown as { id: string; body: string; hidden: boolean; created_at: string; author: ParticipantRow }[];
  return (
    <section className="card stack">
      <h2>チャットの投稿<small>新しい順{messages.length === MAX ? `・最新の${MAX}件` : ""}</small></h2>
      {messages.length === 0 ? <p className="hint">まだ投稿はありません。</p> : (
        <ul className="rows">
          {messages.map((m) => (
            <MessageRow key={m.id} eventId={e.id} code={e.code} message={{ id: m.id, body: m.body, at: m.created_at, hidden: m.hidden, author: toAdminPerson(m.author) }} />
          ))}
        </ul>
      )}
      <AutoRefresh seconds={10} />
    </section>
  );
}
