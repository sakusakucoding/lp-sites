import type { Metadata } from "next";
import { formatDate, formatPeriod, formatTime } from "@/lib/model";
import { getTab } from "@/lib/viewer";
import { Glyph } from "@/ui/glyphs";
import { RichText } from "@/ui/rich-text";

export const metadata: Metadata = { title: "開催概要" };

export default async function OverviewPage({ params }: { params: Promise<{ code: string }> }) {
  const { event: e, page } = await getTab((await params).code, "overview");
  const sameDay = e.starts_at && (!e.ends_at || formatDate(e.starts_at) === formatDate(e.ends_at));
  const empty = !e.starts_at && !e.venue && !e.purpose && e.schedule.length === 0 && !e.notes;
  return (
    <article className="stack">
      <h1 className="sr-only">{page.title}</h1>
      <section className="card when">
        <h2>{e.title}</h2>
        {e.starts_at ? (
          sameDay ? (
            <p className="when-date"><strong>{formatDate(e.starts_at)}</strong><span>{formatTime(e.starts_at)}〜{e.ends_at ? formatTime(e.ends_at) : ""}</span></p>
          ) : (
            <p className="when-date"><span>{formatPeriod(e.starts_at, e.ends_at)}</span></p>
          )
        ) : null}
        {e.venue || e.venue_url ? (
          <div className="when-venue">
            <Glyph name="pin" />
            <div>
              {e.venue ? <p>{e.venue}</p> : null}
              {e.venue_url ? <a href={e.venue_url} target="_blank" rel="noopener noreferrer">地図を開く</a> : null}
            </div>
          </div>
        ) : null}
        {empty ? <p className="hint">くわしい内容は、決まりしだいここに載ります。</p> : null}
      </section>
      {e.purpose ? <section className="card"><h2>開催趣旨</h2><RichText text={e.purpose} /></section> : null}
      {e.schedule.length > 0 ? (
        <section className="card">
          <h2>スケジュール</h2>
          <ol className="schedule">
            {e.schedule.map((s, i) => (
              <li key={i}>
                <span className="schedule-time">{s.time}</span>
                <div><strong>{s.title}</strong>{s.note ? <RichText text={s.note} /> : null}</div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      {e.notes ? <section className="card notes"><h2>注意事項</h2><RichText text={e.notes} /></section> : null}
    </article>
  );
}
