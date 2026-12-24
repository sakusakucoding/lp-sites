"use client";

import Link from "next/link";
import { useActionState } from "react";
import { addPage, saveBasics, saveTabs } from "@/app/admin/actions";
import { LIMITS, type Tab } from "@/lib/model";
import { Glyph } from "../glyphs";
import { CodeInput } from "./code-input";
import { move, MoveButtons } from "./move";
import { SaveBar, useAction, useDraft } from "./use-save";

export function BasicsForm({ id, title, code, published }: { id: string; title: string; code: string; published: boolean }) {
  const d = useDraft({ title, code });
  const a = useAction();
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); a.run(() => saveBasics(id, d.value), d.markSaved); }}>
      <h2>イベント名とID</h2>
      <div className="field">
        <label htmlFor="title">イベント名</label>
        <input id="title" required maxLength={LIMITS.title} value={d.value.title} onChange={(e) => d.patch({ title: e.target.value })} />
      </div>
      <CodeInput value={d.value.code} onChange={(v) => d.patch({ code: v })} locked={published} />
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
    </form>
  );
}

export function TabsForm({ id, tabs }: { id: string; tabs: Tab[] }) {
  const d = useDraft(tabs);
  const a = useAction();
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); a.run(() => saveTabs(id, d.value.map((t) => ({ id: t.id, visible: t.visible }))), d.markSaved); }}>
      <h2>タブの表示と並び順</h2>
      <ul className="rows">
        {d.value.map((t, i) => (
          <li key={t.id}>
            <label className="check">
              <input type="checkbox" checked={t.visible} onChange={(e) => d.setValue(d.value.map((x) => (x.id === t.id ? { ...x, visible: e.target.checked } : x)))} />
              <span>{t.title}{t.kind === "custom" ? <small>独自ページ</small> : null}</span>
            </label>
            {t.kind === "custom" ? <Link href={`/admin/events/${id}/p/${t.id}`} prefetch={false}>編集</Link> : null}
            <MoveButtons name={t.title} index={i} count={d.value.length} onMove={(to) => d.setValue(move(d.value, i, to))} />
          </li>
        ))}
      </ul>
      <p className="hint">チェックを外したタブは、参加者がURLを直接開いても見えません。</p>
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
    </form>
  );
}

export function AddPageForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(addPage.bind(null, id), {});
  return (
    <form action={action} className="card stack">
      <h2>独自ページを追加<small>試作</small></h2>
      <div className="field">
        <label htmlFor="page-title">ページ名（タブに表示）</label>
        <div className="row">
          <input id="page-title" name="title" required maxLength={LIMITS.pageTitle} autoComplete="off" />
          <button type="submit" className="btn-sub" disabled={pending}><Glyph name="plus" />追加する</button>
        </div>
      </div>
      <p className="hint">見出し・文章・画像・リンク・PDFを並べたページを作れます。</p>
      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
    </form>
  );
}
