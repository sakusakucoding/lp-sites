"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { step: "email", email: "" });
  return (
    <form action={action} className="stack">
      {state.step === "email" ? (
        <label key="email" className="field">
          メールアドレス
          <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        </label>
      ) : (
        <label key="token" className="field">
          {state.email} に届いたコード
          <input name="token" inputMode="numeric" autoComplete="one-time-code" />
        </label>
      )}
      <button className="btn" disabled={pending}>
        {pending ? "お待ちください…" : state.step === "email" ? "コードを送る" : "ログイン"}
      </button>
      {state.step === "code" && (
        <button className="link" name="restart" value="1" disabled={pending}>
          アドレスを入れ直す
        </button>
      )}
      {state.error && <p role="alert" className="error">{state.error}</p>}
    </form>
  );
}
