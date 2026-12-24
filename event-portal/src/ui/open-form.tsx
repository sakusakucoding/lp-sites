"use client";

import { useActionState } from "react";
import { openEvent, type OpenState } from "@/app/actions";

export function OpenForm() {
  const [state, action, pending] = useActionState<OpenState, FormData>(openEvent, {});
  return (
    <form action={action}>
      <label htmlFor="code">イベントID</label>
      <input id="code" name="code" key={state.code} defaultValue={state.code} required maxLength={60} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "code-error" : undefined} />
      {state.error ? <p id="code-error" role="alert" className="error">{state.error}</p> : null}
      <button type="submit" className="btn" disabled={pending}>{pending ? "開いています…" : "イベントを開く"}</button>
    </form>
  );
}
