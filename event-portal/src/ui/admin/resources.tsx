"use client";

import { useState } from "react";
import { deleteResource, savePhotos, saveResource, sortResources } from "@/app/admin/actions";
import type { FileRow, ResourceRow } from "@/lib/resources";
import { LIMITS } from "@/lib/model";
import { Glyph } from "../glyphs";
import { move, MoveButtons } from "./move";
import { FileChip, Upload } from "./upload";
import { SaveBar, useAction, useDraft } from "./use-save";

export function ResourceList({ id, items }: { id: string; items: ResourceRow[] }) {
  const a = useAction();
  const [open, setOpen] = useState<string | null>(null); // 編集中の行。"link" と "file" は新しく追加するとき
  const ids = items.map((r) => r.id);
  return (
    <section className="card stack">
      <h2>資料・リンク</h2>
      {items.length === 0 ? <p className="hint">まだありません。下のボタンから追加してください。</p> : (
        <ul className="rows">
          {items.map((r, i) => (
            <li key={r.id} className="wrap">
              <span className="grow-text"><Glyph name={r.file ? "file" : "link"} /><span>{r.title}{r.visible ? null : <small>非表示</small>}</span></span>
              <button type="button" className="btn-text" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "閉じる" : "編集"}</button>
              <MoveButtons name={r.title} index={i} count={items.length} onMove={(to) => a.run(() => sortResources(id, move(ids, i, to)))} />
              {open === r.id ? (
                <ResourceForm id={id} item={r} kind={r.file ? "file" : "link"} onDone={() => setOpen(null)}
                  onDelete={() => { if (window.confirm(`「${r.title}」を削除しますか？`)) a.run(() => deleteResource(id, r.id), () => setOpen(null)); }} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {a.error ? <p role="alert" className="error">{a.error}</p> : null}
      {open === "link" || open === "file" ? <ResourceForm key={open} id={id} item={null} kind={open} onDone={() => setOpen(null)} /> : (
        <div className="row">
          <button type="button" className="btn-sub" onClick={() => setOpen("link")}><Glyph name="plus" />リンクを追加</button>
          <button type="button" className="btn-sub" onClick={() => setOpen("file")}><Glyph name="plus" />資料を追加</button>
        </div>
      )}
    </section>
  );
}

function ResourceForm({ id, item, kind, onDone, onDelete }: { id: string; item: ResourceRow | null; kind: "link" | "file"; onDone: () => void; onDelete?: () => void }) {
  const d = useDraft({ title: item?.title ?? "", note: item?.note ?? "", url: item?.url ?? "", file: item?.file ?? (null as FileRow | null), visible: item?.visible ?? true });
  const a = useAction();
  const v = d.value;
  return (
    <form className="sub-form stack" onSubmit={(e) => {
      e.preventDefault();
      a.run(() => saveResource(id, { id: item?.id ?? null, title: v.title, note: v.note, url: kind === "link" ? v.url : null, fileId: kind === "file" ? (v.file?.id ?? null) : null, visible: v.visible }), () => { d.markSaved(); onDone(); });
    }}>
      {kind === "file" ? (
        <div className="field">
          <span className="label">ファイル</span>
          {v.file ? <FileChip file={v.file} /> : null}
          <Upload eventId={id} label={v.file ? "差し替える" : "ファイルを選ぶ"} onDone={(file) => d.patch({ file, title: v.title || file.name.replace(/\.[^.]+$/, "").slice(0, LIMITS.resourceTitle) })} />
          <p className="hint">PDF・画像・PowerPoint・Word・Excel、50MBまで。スマホで開きやすいPDFがおすすめです。</p>
        </div>
      ) : (
        <div className="field"><label htmlFor="r-url">URL</label><input id="r-url" type="url" required value={v.url} onChange={(e) => d.patch({ url: e.target.value })} placeholder="https://" /></div>
      )}
      <div className="field"><label htmlFor="r-title">タイトル</label><input id="r-title" required maxLength={LIMITS.resourceTitle} value={v.title} onChange={(e) => d.patch({ title: e.target.value })} /></div>
      <div className="field"><label htmlFor="r-note">説明<small>任意</small></label><input id="r-note" maxLength={LIMITS.resourceNote} value={v.note} onChange={(e) => d.patch({ note: e.target.value })} /></div>
      <label className="check"><input type="checkbox" checked={v.visible} onChange={(e) => d.patch({ visible: e.target.checked })} /><span>参加者に表示する</span></label>
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} label={item ? "保存する" : "追加する"} />
      <div className="row">
        <button type="button" className="btn-text" onClick={onDone}>やめる</button>
        {onDelete ? <button type="button" className="btn-text-danger" onClick={onDelete}>削除する</button> : null}
      </div>
    </form>
  );
}

export function PhotosForm({ id, url, note, pass }: { id: string; url: string; note: string; pass: string }) {
  const d = useDraft({ url, note, pass });
  const a = useAction();
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); a.run(() => savePhotos(id, d.value), d.markSaved); }}>
      <h2>イベントの写真</h2>
      <div className="field"><label htmlFor="ph-url">写真の共有リンク<small>Google Drive など</small></label><input id="ph-url" type="url" value={d.value.url} onChange={(e) => d.patch({ url: e.target.value })} placeholder="https://drive.google.com/…" /></div>
      <div className="field"><label htmlFor="ph-note">注意書き</label><textarea id="ph-note" rows={3} maxLength={LIMITS.photoNote} value={d.value.note} onChange={(e) => d.patch({ note: e.target.value })} placeholder="例：ダウンロードした写真の無断転載はご遠慮ください。" /></div>
      <div className="field">
        <label htmlFor="ph-pass">合言葉<small>数字4桁・任意</small></label>
        <input id="ph-pass" className="w-pass" inputMode="numeric" maxLength={4} value={d.value.pass} onChange={(e) => d.patch({ pass: e.target.value })} autoComplete="off" />
        <p className="hint">入れておくと、会場で合言葉を聞いた人だけに共有リンクが表示されます。ただし、リンクを開いた人がURLを転送すれば、ほかの人も見られます。共有先でも「閲覧者のみ」にし、公開期間が終わったら共有を止めてください。</p>
      </div>
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
    </form>
  );
}
