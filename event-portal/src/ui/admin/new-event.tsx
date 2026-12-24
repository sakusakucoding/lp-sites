"use client";

import { useActionState, useState } from "react";
import { createEvent } from "@/app/admin/actions";
import { LIMITS } from "@/lib/model";
import { CodeInput } from "./code-input";

export function NewEventForm() {
  const [state, action, pending] = useActionState(createEvent, {});
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  return (
    <form action={action} className="card stack">
      <div className="field">
        <label htmlFor="title">イベント名</label>
        <input id="title" name="title" required maxLength={LIMITS.title} value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
      </div>
      <CodeInput value={code} onChange={setCode} />
      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
      <div className="save-bar">
        <button type="submit" className="btn" disabled={pending}>{pending ? "作成しています…" : "非公開で作成する"}</button>
        <p className="hint">内容を書いてから公開できます。</p>
      </div>
    </form>
  );
}
