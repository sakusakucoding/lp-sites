"use client";

import { saveOverview } from "@/app/admin/actions";
import { LIMITS, type ScheduleItem } from "@/lib/model";
import { Glyph } from "../glyphs";
import { move, MoveButtons } from "./move";
import { SaveBar, useAction, useDraft } from "./use-save";

type Overview = { starts: string; ends: string; venue: string; venueUrl: string; purpose: string; schedule: ScheduleItem[]; notes: string };

export function OverviewForm({ id, initial }: { id: string; initial: Overview }) {
  const d = useDraft(initial);
  const a = useAction();
  const v = d.value;
  const setItem = (i: number, p: Partial<ScheduleItem>) => d.patch({ schedule: v.schedule.map((x, n) => (n === i ? { ...x, ...p } : x)) });
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); a.run(() => saveOverview(id, v), d.markSaved); }}>
      <section className="card stack">
        <h2>日時と会場</h2>
        <div className="cols">
          <div className="field"><label htmlFor="starts">開始</label><input id="starts" type="datetime-local" value={v.starts} onChange={(e) => d.patch({ starts: e.target.value })} /></div>
          <div className="field"><label htmlFor="ends">終了<small>任意</small></label><input id="ends" type="datetime-local" value={v.ends} min={v.starts || undefined} onChange={(e) => d.patch({ ends: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor="venue">会場</label><textarea id="venue" rows={2} maxLength={LIMITS.venue} value={v.venue} onChange={(e) => d.patch({ venue: e.target.value })} /></div>
        <div className="field"><label htmlFor="venue-url">地図のリンク<small>任意</small></label><input id="venue-url" type="url" value={v.venueUrl} onChange={(e) => d.patch({ venueUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" /></div>
      </section>
      <section className="card stack">
        <h2>開催趣旨</h2>
        <textarea aria-label="開催趣旨" rows={5} maxLength={LIMITS.long} value={v.purpose} onChange={(e) => d.patch({ purpose: e.target.value })} />
      </section>
      <section className="card stack">
        <h2>スケジュール</h2>
        <ol className="edit-list">
          {v.schedule.map((s, i) => (
            <li key={i}>
              <div className="edit-head">
                <input aria-label={`${i + 1}件目の時刻`} placeholder="13:00" className="w-time" maxLength={20} value={s.time} onChange={(e) => setItem(i, { time: e.target.value })} />
                <MoveButtons name={s.title || `${i + 1}件目`} index={i} count={v.schedule.length} onMove={(to) => d.patch({ schedule: move(v.schedule, i, to) })} />
                <button type="button" className="icon-btn" aria-label={`${s.title || `${i + 1}件目`}を削除`} onClick={() => d.patch({ schedule: v.schedule.filter((_, n) => n !== i) })}><Glyph name="trash" /></button>
              </div>
              <input aria-label={`${i + 1}件目の内容`} placeholder="内容" maxLength={100} value={s.title} onChange={(e) => setItem(i, { title: e.target.value })} />
              <textarea aria-label={`${i + 1}件目の補足`} placeholder="補足（任意）" rows={1} maxLength={500} value={s.note} onChange={(e) => setItem(i, { note: e.target.value })} />
            </li>
          ))}
        </ol>
        <button type="button" className="btn-sub" disabled={v.schedule.length >= LIMITS.schedule} onClick={() => d.patch({ schedule: [...v.schedule, { time: "", title: "", note: "" }] })}><Glyph name="plus" />予定を追加</button>
      </section>
      <section className="card stack">
        <h2>注意事項</h2>
        <textarea aria-label="注意事項" rows={5} maxLength={LIMITS.long} value={v.notes} onChange={(e) => d.patch({ notes: e.target.value })} />
      </section>
      <SaveBar dirty={d.dirty} pending={a.pending} error={a.error} />
    </form>
  );
}
