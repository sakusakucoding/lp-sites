import { redirect } from "next/navigation";
import { connection } from "next/server";
import { db, loadSnapshot } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { jstToday } from "@/lib/model";
import { demoSnapshot } from "@/lib/demo";
import { signOutAction } from "./actions";
import { App } from "./ui/app";

export default async function Home({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await connection(); // ログインした人ごとに毎回つくる
  // Supabase 未接続のまま開発サーバーで見た目を確かめるための見本（本番ビルドでは使わない）
  if (!isSupabaseConfigured() && process.env.NODE_ENV !== "production") {
    return <App initial={demoSnapshot((await searchParams).demo === "parent" ? "parent" : "child")} />;
  }
  const supabase = await db();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login");
  const snap = await loadSnapshot(supabase, jstToday().slice(0, 7));
  if (!snap) {
    return (
      <main className="app">
        <section className="card" style={{ marginTop: 40 }}>
          <h2>家族の一覧に入っていません</h2>
          <p className="sub">このアドレス（{String(data.claims.email ?? "")}）は、まだ家族に登録されていません。親の画面の「せってい」→「家族」で登録してもらってから、もう一度ログインしてください。</p>
          <form action={signOutAction} style={{ marginTop: 12 }}><button className="btn ghost">ログアウト</button></form>
        </section>
      </main>
    );
  }
  return <App initial={snap} />;
}
