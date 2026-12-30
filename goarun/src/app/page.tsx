import Link from "next/link";
import { getRecentRuns, getRuns, getViewer } from "@/lib/data";
import { jstToday, weekStart } from "@/lib/model";
import { signOut } from "./actions";
import { Nav } from "./ui/nav";
import { RunList, WeekSummary } from "./ui/runs";

export default async function Home() {
  const { supabase, member } = await getViewer();
  if (!member) {
    return (
      <main className="page">
        <h1 className="title">GOARUN</h1>
        <section className="card stack">
          <p>このアドレスは、まだ使えるように登録されていません。</p>
          <form action={signOut}><button className="btn">ログアウト</button></form>
        </section>
      </main>
    );
  }
  const today = jstToday();
  const [week, recent] = await Promise.all([getRuns(supabase, weekStart(today), today), getRecentRuns(supabase, 5)]);
  return (
    <main className="page">
      <h1 className="title">GOARUN</h1>
      <WeekSummary today={today} runs={week} />
      <Link className="btn" href="/record">記録する</Link>
      <section className="card stack">
        <h2>最近のラン</h2>
        <RunList runs={recent} />
      </section>
      <Nav current="/" />
    </main>
  );
}
