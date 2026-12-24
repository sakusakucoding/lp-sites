import { LoginForm } from "./login-form";

export const metadata = { title: "ログイン" };

export default function LoginPage() {
  return (
    <main className="page">
      <h1 className="title">GOARUN</h1>
      <section className="card stack">
        <p className="sub">メールに届くコードでログインします。パスワードはいりません。</p>
        <LoginForm />
      </section>
    </main>
  );
}
