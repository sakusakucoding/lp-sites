"use client";

import { useState } from "react";
import { deleteParticipant, saveParticipant, setMessageHidden } from "@/app/admin/actions";
import { formatDay, formatTime, LIMITS, type Icon } from "@/lib/model";
import { Avatar } from "../avatar";
import { RichText } from "../rich-text";
import { SaveBar, useAction, useDraft } from "./use-save";

export type AdminPerson = { id: string; nickname: string; bio: string; icon: Icon; hidden: boolean; iconHidden: boolean; custom: boolean };

export function PersonRow({ eventId, code, person: p }: { eventId: string; code: string; person: AdminPerson }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="wrap" data-hidden={p.hidden}>
      <span className="grow-text">
        <Avatar code={code} id={p.id} icon={p.icon} />
        <span><strong>{p.nickname}</strong>{p.hidden ? <small>非表示</small> : null}{p.iconHidden && p.custom ? <small>画像は非表示</small> : null}<span className="sub">{p.bio}</span></span>
      </span>
      <button type="button" className="btn-text" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "閉じる" : "編集"}</button>
      {open ? <PersonForm eventId={eventId} person={p} onDone={() => setOpen(false)} /> : null}
    </li>
  );
}

function PersonForm({ eventId, person: p, onDone }: { eventId: string; person: AdminPerson; onDone: () => void }) {
  const d = useDraft({ nickname: p.nickname, bio: p.bio, hidden: p.hidden, iconHidden: p.iconHidden, clearIcon: false });
  const a = useAction();
  const v = d.value;
  return (
    <form className="sub-form stack" onSubmit={(e) => { e.preventDefault(); a.run(() => saveParticipant(eventId, p.id, v), () => { d.markSaved(); onDone(); }); }}>
      <div className="field"><label htmlFor={`n-${p.id}`}>ニックネーム</label><input id={`n-${p.id}`} required maxLength={LIMITS.nickname} value={v.nickname} onChange={(e) => d.patch({ nickname: e.target.value })} /></div>
      <div className="field"><label htmlFor={`b-${p.id}`}>自己紹介</label><textarea id={`b-${p.id}`} rows={3} maxLength={LIMITS.bio} value={v.bio} onChange={(e) => d.patch({ bio: e.target.value })} /></div>
      <label className="check"><input type="checkbox" checked={v.hidden} onChange={(e) => d.patch({ hidden: e.target.checked })} /><span>この人を非表示にする<small>一覧とチャットから消え、投稿もできなくなります</small></span></label>
      {p.custom ? <label className="check"><input type="checkbox" checked={v.iconHidden} onChange={(e) => d.patch({ iconHidden: e.target.checked })} /><span>アップロードした画像を非表示にする</span></label> : null}
      {p.icon.kind !== "default" || p.custom ? <label className="check"><input type="checkbox" checked={v.clearIcon} onChange={(e) => d.patch({ clearIcon: e.target.checked })} /><span>アイコンを削除して「なし」に戻す</span></label> : null}
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
      <button type="button" className="btn-text-danger" disabled={a.pending} onClick={() => { if (window.confirm(`${p.nickname}さんの登録と、チャットの投稿をすべて削除しますか？ 元に戻せません。`)) a.run(() => deleteParticipant(eventId, p.id)); }}>この人の登録を削除する</button>
    </form>
  );
}

export type AdminMessage = { id: string; body: string; at: string; hidden: boolean; author: AdminPerson };

export function MessageRow({ eventId, code, message: m }: { eventId: string; code: string; message: AdminMessage }) {
  const a = useAction();
  return (
    <li className="wrap" data-hidden={m.hidden || m.author.hidden}>
      <span className="grow-text top-align">
        <Avatar code={code} id={m.author.id} icon={m.author.icon} />
        <span>
          <strong>{m.author.nickname}</strong><small>{formatDay(m.at)} {formatTime(m.at)}</small>
          {m.hidden ? <small>非表示</small> : m.author.hidden ? <small>投稿者が非表示</small> : null}
          <RichText text={m.body} />
        </span>
      </span>
      <button type="button" className="btn-text" disabled={a.pending} onClick={() => a.run(() => setMessageHidden(eventId, m.id, !m.hidden))}>{m.hidden ? "表示に戻す" : "非表示にする"}</button>
      {a.error ? <p role="alert" className="error">{a.error}</p> : null}
    </li>
  );
}
