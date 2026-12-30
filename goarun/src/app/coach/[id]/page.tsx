import Link from "next/link";
import { notFound } from "next/navigation";
import { getMessages, getThread, requireMember } from "@/lib/data";
import { addNote, deleteThread, sendMessage } from "../../actions";
import { Chat } from "./chat";

export const metadata = { title: "相談" };
export const maxDuration = 60;

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireMember();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const thread = await getThread(supabase, id);
  if (!thread) notFound();
  const messages = await getMessages(supabase, thread.id, 100);
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">{thread.title}</h1>
        <Link className="link shrink-0" href="/coach">もどる</Link>
      </header>
      <Chat threadId={thread.id} messages={messages} send={sendMessage} add={addNote} />
      <details className="card">
        <summary className="danger">この相談を削除する</summary>
        <p className="sub mt-2">やりとりは元に戻せません。コーチノートは残ります。</p>
        <form action={deleteThread} className="mt-3">
          <input type="hidden" name="id" value={thread.id} />
          <button className="btn warn">削除する</button>
        </form>
      </details>
    </main>
  );
}
