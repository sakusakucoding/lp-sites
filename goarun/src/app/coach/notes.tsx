"use client";

import { useState, useTransition } from "react";
import type { Note } from "@/lib/model";

export type AddNote = (content: string, threadId: string | null) => Promise<{ error: string } | void>;

export function NoteForm({
  add, threadId, initial = "", onDone,
}: { add: AddNote; threadId: string | null; initial?: string; onDone?: () => void }) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError("");
          const r = await add(text, threadId);
          if (r?.error) return setError(r.error);
          setText("");
          onDone?.();
        });
      }}
    >
      <div className="input-row">
        <input value={text} maxLength={200} required placeholder="例：週4回まで、木曜はポイント練" aria-label="コーチノート" onChange={(e) => setText(e.target.value)} />
        <button className="btn small" disabled={busy}>残す</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  );
}

export function Notes({ notes, remove }: { notes: Note[]; remove: (formData: FormData) => Promise<void> }) {
  if (!notes.length) return <p className="sub">まだありません。</p>;
  return (
    <ul>
      {notes.map((n) => (
        <li key={n.id} className="line row">
          <span>{n.content}<span className="sub block">{n.noted_on}</span></span>
          <form action={remove}>
            <input type="hidden" name="id" value={n.id} />
            <button className="link whitespace-nowrap" aria-label={`「${n.content}」を消す`}>消す</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
