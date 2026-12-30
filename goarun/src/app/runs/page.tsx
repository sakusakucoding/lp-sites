import Link from "next/link";
import { getRuns, requireMember } from "@/lib/data";
import { addDays, isDate, jstToday, monthGrid, shiftMonth } from "@/lib/model";
import { Nav } from "../ui/nav";
import { Calendar, RunList } from "../ui/runs";

export const metadata = { title: "一覧" };

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { supabase } = await requireMember();
  const today = jstToday();
  const { m } = await searchParams;
  const month = m && isDate(`${m}-01`) ? m : today.slice(0, 7);
  // 週の合計のために、月をまたぐ週の日も取る
  const last = monthGrid(month).at(-1)!.filter(Boolean).at(-1)!;
  const runs = await getRuns(supabase, addDays(`${month}-01`, -6), addDays(last, 6));
  return (
    <main className="page">
      <header className="row">
        <Link className="link" href={`/runs?m=${shiftMonth(month, -1)}`}>← 前の月</Link>
        <h1 className="title">{month.slice(0, 4)}年{Number(month.slice(5))}月</h1>
        <Link className="link" href={`/runs?m=${shiftMonth(month, 1)}`}>次の月 →</Link>
      </header>
      <Calendar month={month} today={today} runs={runs} />
      <section className="card stack">
        <h2>この月のラン</h2>
        <RunList runs={runs.filter((r) => r.ran_on.startsWith(month))} />
      </section>
      <Link className="btn" href="/record">記録する</Link>
      <Nav current="/runs" />
    </main>
  );
}
