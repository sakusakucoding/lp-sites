import type { Metadata } from "next";
import { listResources, photosUnlocked } from "@/lib/resources";
import { FILE_TYPES, formatSize } from "@/lib/model";
import { getTab } from "@/lib/viewer";
import { Glyph } from "@/ui/glyphs";
import { PhotoLock } from "@/ui/photo-lock";
import { RichText } from "@/ui/rich-text";

// 見出しとブラウザのタイトルは、管理画面で付けたタブの名前に合わせる
export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { page } = await getTab((await params).code, "resources");
  return { title: page.title };
}

export default async function ResourcesPage({ params }: { params: Promise<{ code: string }> }) {
  const { event, page } = await getTab((await params).code, "resources");
  const [items, unlocked] = await Promise.all([listResources(event.id, true), photosUnlocked(event)]);
  return (
    <div className="stack">
      <h1 className="sr-only">{page.title}</h1>
      <section aria-labelledby="links">
        <h2 id="links" className="section-title">{page.title}</h2>
        {items.length === 0 ? <p className="empty">資料やリンクは、用意ができしだいここに載ります。</p> : (
          <ul className="links">
            {items.map((r) => (
              <li key={r.id}>
                <a href={r.file ? `/e/${event.code}/f/${r.file.id}` : r.url!} target="_blank" rel="noopener noreferrer">
                  <span className="links-icon"><Glyph name={r.file ? (r.file.mime.startsWith("image/") ? "image" : "file") : "link"} /></span>
                  <span className="links-text">
                    <strong>{r.title}</strong>
                    {r.note ? <span>{r.note}</span> : null}
                    <small>{r.file ? `${FILE_TYPES[r.file.mime] ?? "ファイル"}・${formatSize(r.file.size)}` : new URL(r.url!).hostname}</small>
                  </span>
                  <Glyph name="open" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      {event.photo_url ? (
        <section aria-labelledby="photos" className="card photos">
          <h2 id="photos"><Glyph name="photo" />イベントの写真</h2>
          {event.photo_note ? <RichText text={event.photo_note} className="photo-note" /> : null}
          {/* 合言葉が合うまで、共有先のURLは画面にも通信にも出さない */}
          {unlocked ? (
            <a href={event.photo_url} target="_blank" rel="noopener noreferrer" className="btn">写真の共有ページを開く</a>
          ) : (
            <PhotoLock code={event.code} />
          )}
        </section>
      ) : null}
    </div>
  );
}
