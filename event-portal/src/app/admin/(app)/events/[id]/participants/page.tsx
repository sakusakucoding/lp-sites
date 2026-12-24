import { adminEvent } from "@/lib/admin-data";
import { db, rows } from "@/lib/db";
import { PARTICIPANT_COLUMNS, toAdminPerson, type ParticipantRow } from "@/lib/viewer";
import { PersonRow } from "@/ui/admin/people";
import { AutoRefresh } from "@/ui/admin/shell";

export default async function ParticipantsAdmin({ params }: { params: Promise<{ id: string }> }) {
  const e = await adminEvent((await params).id);
  const people = rows(await db().from("evp_participants").select(PARTICIPANT_COLUMNS).eq("event_id", e.id).order("created_at").limit(1000)) as ParticipantRow[];
  return (
    <section className="card stack">
      <h2>登録した人<small>{people.length}人</small></h2>
      {people.length === 0 ? <p className="hint">まだ登録した人はいません。</p> : (
        <ul className="rows">{people.map((p) => <PersonRow key={p.id} eventId={e.id} code={e.code} person={toAdminPerson(p)} />)}</ul>
      )}
      <AutoRefresh seconds={20} />
    </section>
  );
}
