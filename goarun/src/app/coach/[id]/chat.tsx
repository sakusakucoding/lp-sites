"use client";

import { useState, useTransition } from "react";
import type { Message } from "@/lib/model";
import { NoteForm, type AddNote } from "../notes";

type Send = (threadId: string, message: string) => Promise<{ error: string } | void>;

export function Chat({ threadId, messages, send, add }: { threadId: string; messages: Message[]; send: Send; add: AddNote }) {
  const [text, setText] = useState("");
  const [noting, setNoting] = useState("");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError("");
      const r = await send(threadId, text);
      if (r?.error) return setError(r.error);
      setText("");
    });

  return (
    <div className="stack">
      {messages.length === 0 && <p className="sub">目標や体の調子を書いてみてください。直近4週の記録とコーチノートはコーチに渡ります。</p>}
      {messages.map((m) => (
        <div key={m.id} className={m.role === "user" ? "bubble mine" : "bubble"}>
          <p>{m.content}</p>
          {noting === m.id ? (
            <div className="mt-2">
              <NoteForm add={add} threadId={threadId} initial={m.content.replace(/\s+/g, " ").slice(0, 200)} onDone={() => { setNoting(""); setSaved(m.id); }} />
            </div>
          ) : (
            <button type="button" className="link mt-1" onClick={() => setNoting(m.id)}>
              {saved === m.id ? "残しました（もう1つ残す）" : "コーチノートに残す"}
            </button>
          )}
        </div>
      ))}
      {busy && <p className="sub" role="status">コーチが考えています…</p>}
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <textarea rows={3} maxLength={1000} value={text} disabled={busy} aria-label="相談" placeholder="例：今週はあと何をするといい？" onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={busy || !text.trim()}>送る</button>
        {error && <p role="alert" className="error">{error}</p>}
        <p className="sub">相談の文章と記録は AI（Google）へ送ります。氏名やメールは送りません。</p>
      </form>
    </div>
  );
}
