import Link from "next/link";
import { notFound } from "next/navigation";
import { getRun, requireMember } from "@/lib/data";
import { toDraft } from "@/lib/model";
import { deleteRun, saveRun } from "../../actions";
import { RunForm } from "../../record/run-form";

export const metadata = { title: "記録を直す" };

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireMember();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const run = await getRun(supabase, id);
  if (!run) notFound();
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">記録を直す</h1>
        <Link className="link" href="/runs">もどる</Link>
      </header>
      <RunForm initial={toDraft(run)} id={run.id} save={saveRun} />
      <details className="card">
        <summary className="danger">この記録を削除する</summary>
        <form action={deleteRun} className="mt-3">
          <input type="hidden" name="id" value={run.id} />
          <button className="btn warn">削除する（元に戻せません）</button>
        </form>
      </details>
    </main>
  );
}
