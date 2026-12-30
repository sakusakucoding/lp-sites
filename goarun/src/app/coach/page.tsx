import Link from "next/link";
import { getNotes, getThreads, requireMember } from "@/lib/data";
import { addNote, createThread, deleteNote } from "../actions";
import { Nav } from "../ui/nav";
import { NoteForm, Notes } from "./notes";

export const metadata = { title: "コーチ" };

export default async function CoachPage() {
  const { supabase } = await requireMember();
  const [threads, notes] = await Promise.all([getThreads(supabase), getNotes(supabase)]);
  return (
    <main className="page">
      <h1 className="title">コーチ</h1>
      <section className="card stack">
        <h2>相談テーマ</h2>
        <form action={createThread} className="input-row">
          <input name="title" required maxLength={60} placeholder="例：膝が気になる週" aria-label="新しい相談テーマ" />
          <button className="btn small">始める</button>
        </form>
        <ul>
          {threads.map((t) => (
            <li key={t.id} className="line"><Link href={`/coach/${t.id}`} className="block py-2.5">{t.title}</Link></li>
          ))}
        </ul>
      </section>
      <section className="card stack">
        <h2>コーチノート</h2>
        <p className="sub">決めたことを1行で残します。コーチは毎回これを読みます。</p>
        <Notes notes={notes} remove={deleteNote} />
        <NoteForm add={addNote} threadId={null} />
      </section>
      <Nav current="/coach" />
    </main>
  );
}
