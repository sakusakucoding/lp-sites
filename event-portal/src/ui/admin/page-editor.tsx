"use client";

import { useState } from "react";
import { deletePage, savePage } from "@/app/admin/actions";
import type { FileRow } from "@/lib/resources";
import { BLOCK_NAMES, LIMITS, type Block } from "@/lib/model";
import { Glyph } from "../glyphs";
import { move, MoveButtons } from "./move";
import { FileChip, Upload } from "./upload";
import { SaveBar, useAction, useDraft } from "./use-save";

const EMPTY: Record<Block["type"], Block> = {
  heading: { type: "heading", text: "" },
  text: { type: "text", text: "" },
  image: { type: "image", fileId: "", alt: "" },
  file: { type: "file", fileId: "", label: "" },
  link: { type: "link", url: "", label: "" },
};

export function PageEditor({ eventId, pageId, initial, files }: { eventId: string; pageId: string; initial: { title: string; visible: boolean; blocks: Block[] }; files: FileRow[] }) {
  const d = useDraft(initial);
  const a = useAction();
  const del = useAction();
  const [known, setKnown] = useState(() => new Map(files.map((f) => [f.id, f])));
  const v = d.value;
  const set = (i: number, p: object) => d.patch({ blocks: v.blocks.map((b, n) => (n === i ? ({ ...b, ...p } as Block) : b)) });

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); a.run(() => savePage(eventId, pageId, v), d.markSaved); }}>
      <section className="card stack">
        <div className="field"><label htmlFor="p-title">ページ名（タブに表示）</label><input id="p-title" required maxLength={LIMITS.pageTitle} value={v.title} onChange={(e) => d.patch({ title: e.target.value })} /></div>
        <label className="check"><input type="checkbox" checked={v.visible} onChange={(e) => d.patch({ visible: e.target.checked })} /><span>参加者に表示する</span></label>
      </section>
      <section className="card stack">
        <h2>内容</h2>
        {v.blocks.length === 0 ? <p className="hint">下のボタンから、見出しや文章を追加してください。</p> : null}
        <ol className="edit-list">
          {v.blocks.map((b, i) => (
            <li key={i}>
              <div className="edit-head">
                <span className="label">{BLOCK_NAMES[b.type]}</span>
                <MoveButtons name={`${i + 1}番目の${BLOCK_NAMES[b.type]}`} index={i} count={v.blocks.length} onMove={(to) => d.patch({ blocks: move(v.blocks, i, to) })} />
                <button type="button" className="icon-btn" aria-label={`${i + 1}番目の${BLOCK_NAMES[b.type]}を削除`} onClick={() => d.patch({ blocks: v.blocks.filter((_, n) => n !== i) })}><Glyph name="trash" /></button>
              </div>
              {b.type === "heading" ? <input aria-label="見出し" maxLength={80} value={b.text} onChange={(e) => set(i, { text: e.target.value })} /> : null}
              {b.type === "text" ? <textarea aria-label="文章" rows={5} maxLength={LIMITS.long} value={b.text} onChange={(e) => set(i, { text: e.target.value })} /> : null}
              {b.type === "image" || b.type === "file" ? (
                <>
                  {known.has(b.fileId) ? <FileChip file={known.get(b.fileId)!} /> : null}
                  <Upload eventId={eventId} images={b.type === "image"} label={b.fileId ? "差し替える" : b.type === "image" ? "画像を選ぶ" : "ファイルを選ぶ"}
                    onDone={(f) => { setKnown((m) => new Map(m).set(f.id, f)); set(i, b.type === "file" && !b.label ? { fileId: f.id, label: f.name.replace(/\.[^.]+$/, "") } : { fileId: f.id }); }} />
                  {b.type === "image" ? <input aria-label="画像の説明" placeholder="画像の説明（読み上げ用・任意）" maxLength={200} value={b.alt} onChange={(e) => set(i, { alt: e.target.value })} />
                    : <input aria-label="表示する名前" placeholder="表示する名前" maxLength={200} value={b.label} onChange={(e) => set(i, { label: e.target.value })} />}
                </>
              ) : null}
              {b.type === "link" ? (
                <>
                  <input aria-label="リンクのURL" type="url" placeholder="https://" value={b.url} onChange={(e) => set(i, { url: e.target.value })} />
                  <input aria-label="リンクの表示名" placeholder="表示する名前" maxLength={200} value={b.label} onChange={(e) => set(i, { label: e.target.value })} />
                </>
              ) : null}
            </li>
          ))}
        </ol>
        <div className="row" role="group" aria-label="部品を追加">
          {(Object.keys(EMPTY) as Block["type"][]).map((t) => (
            <button key={t} type="button" className="btn-sub btn-small" disabled={v.blocks.length >= LIMITS.blocks} onClick={() => d.patch({ blocks: [...v.blocks, EMPTY[t]] })}><Glyph name="plus" />{BLOCK_NAMES[t]}</button>
          ))}
        </div>
      </section>
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
      <div className="danger-zone">
        <button type="button" className="btn-text-danger" disabled={del.pending} onClick={() => { if (window.confirm(`「${initial.title}」のページを削除しますか？ 元に戻せません。`)) del.run(() => deletePage(eventId, pageId)); }}>このページを削除する</button>
        {del.error ? <p role="alert" className="error">{del.error}</p> : null}
      </div>
    </form>
  );
}

