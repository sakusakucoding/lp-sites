import Link from "next/link";
import { redirect } from "next/navigation";
import { getMeals, getProfile, getViewer } from "@/lib/data";
import { jstToday } from "@/lib/model";
import { deleteMeal, signOut } from "./actions";
import { SaveNotice } from "./ui/save-notice";
import { Today } from "./ui/today";

export default async function Home() {
  const { supabase, member } = await getViewer();
  if (!member) {
    return (
      <main className="page">
        <h1 className="title">もぐもぐ</h1>
        <section className="card stack">
          <p>このアドレスは、まだ使えるように登録されていません。</p>
          <form action={signOut}><button className="btn">ログアウト</button></form>
        </section>
      </main>
    );
  }
  const profile = await getProfile(supabase);
  if (!profile) redirect("/settings");
  const date = jstToday();
  const meals = await getMeals(supabase, date);
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">もぐもぐ</h1>
        <Link className="link" href="/settings">設定</Link>
      </header>
      <SaveNotice today={date} />
      <Today date={date} targets={profile} meals={meals} onDelete={deleteMeal} />
      <Link className="btn fab" href="/record">記録する</Link>
    </main>
  );
}
