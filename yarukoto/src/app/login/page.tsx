import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { Hanamaru } from "@/app/ui/hanamaru";

export const metadata: Metadata = { title: "ログイン" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="app">
      <header className="top"><div className="logo"><Hanamaru className="logo-st" />やることカレンダー</div></header>
      <section className="card">
        <h2>ログイン</h2>
        <p className="sub">メールに届くリンクかコードでログインします。パスワードはいりません。</p>
        <LoginForm linkError={error === "link"} />
      </section>
      <section className="card">
        <h2 style={{ fontSize: 18 }}>むすめさんの スマホ</h2>
        <p className="sub">親の画面の「せってい」で家族に入れたアドレスでログインします。一度ログインすれば、そのまま使えます。メールを親が受け取る場合は、届いたコードをむすめさんのスマホに入れてください。</p>
        <h2 style={{ fontSize: 18, marginTop: 14 }}>親の番号（PIN）を わすれたら</h2>
        <p className="sub">親のスマホでこの画面からメールでログインし、「せってい」の「親の番号」で新しい番号を決めてください。</p>
      </section>
    </main>
  );
}
