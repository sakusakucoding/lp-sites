"use client";

import { useActionState } from "react";
import { sendMail, verifyCode, type LoginState } from "@/app/admin/login/actions";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, send, sending] = useActionState<LoginState, FormData>(sendMail, {});
  if (state.email) return <CodeForm email={state.email} />;
  return (
    <form action={send} className="stack">
      <div className="field">
        <label htmlFor="email">メールアドレス</label>
        <input id="email" name="email" type="email" required autoComplete="email" />
      </div>
      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
      {!state.error && linkError ? <p role="alert" className="error">リンクの期限が切れているか、すでに使われています。もう一度メールを送ってください。</p> : null}
      <button type="submit" className="btn" disabled={sending}>{sending ? "送っています…" : "ログイン用のメールを送る"}</button>
    </form>
  );
}

function CodeForm({ email }: { email: string }) {
  const [state, verify, verifying] = useActionState(verifyCode.bind(null, email), {});
  return (
    <form action={verify} className="stack">
      <p>{email} が管理者として登録されていれば、メールが届きます。メールのリンクを開くとログインできます。数字のコードが書かれている場合は、ここに入力しても構いません。</p>
      <div className="field">
        <label htmlFor="token">コード</label>
        <input id="token" name="token" inputMode="numeric" autoComplete="one-time-code" required />
      </div>
      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
      <button type="submit" className="btn" disabled={verifying}>{verifying ? "確認しています…" : "ログイン"}</button>
    </form>
  );
}
