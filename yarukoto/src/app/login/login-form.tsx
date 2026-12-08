"use client";

import { useActionState } from "react";
import { sendCode, verifyCode, type LoginState } from "./actions";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, send, sending] = useActionState<LoginState, FormData>(sendCode, { step: "email" });
  const [codeState, verify, verifying] = useActionState<LoginState | null, FormData>(verifyCode, null);

  if (state.step === "email") {
    return (
      <form action={send}>
        <label className="f">メールアドレス<input name="email" type="email" required autoComplete="email" /></label>
        <button type="submit" className="btn" disabled={sending} style={{ width: "100%" }}>
          {sending ? "送っています…" : "ログイン用のメールを送る"}
        </button>
        {state.error ? <p role="alert" className="err">{state.error}</p> : null}
        {!state.error && linkError ? <p role="alert" className="err">リンクの期限が切れているか、すでに使われています。もう一度メールを送ってください。</p> : null}
      </form>
    );
  }
  const cur = codeState?.step === "code" ? codeState : state;
  return (
    <form action={verify}>
      <input type="hidden" name="email" value={state.email} />
      <p className="sub">{cur.email} あて</p>
      {cur.info ? <p className="sub">{cur.info}</p> : null}
      <label className="f">メールに書かれたコード<input name="token" inputMode="numeric" autoComplete="one-time-code" required /></label>
      <button type="submit" className="btn" disabled={verifying} style={{ width: "100%" }}>
        {verifying ? "確認しています…" : "ログイン"}
      </button>
      {cur.error ? <p role="alert" className="err">{cur.error}</p> : null}
      {codeState?.step === "email" && codeState.error ? <p role="alert" className="err">{codeState.error}</p> : null}
    </form>
  );
}
