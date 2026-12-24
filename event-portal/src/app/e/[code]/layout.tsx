import type { Metadata } from "next";
import Link from "next/link";
import { tabPath } from "@/lib/model";
import { canRegister, findEvent, getEvent, getMe, toPerson } from "@/lib/viewer";
import { Avatar } from "@/ui/avatar";
import { Freshen, Tabs } from "@/ui/event-shell";
import { Glyph } from "@/ui/glyphs";
import { RecordVisit } from "@/ui/history";
import { Nametag } from "@/ui/nametag";

export const dynamic = "force-dynamic"; // いつも最新の内容と公開状態を見る

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await findEvent((await params).code);
  return event ? { title: { default: event.title, template: `%s｜${event.title}` } } : {};
}

export default async function EventLayout({ children, params }: Props & { children: React.ReactNode }) {
  const event = await getEvent((await params).code);
  const row = canRegister(event) ? await getMe(event.id) : null;
  const me = row && toPerson(row);
  const base = `/e/${event.code}`;
  const tabs = event.pages.filter((p) => p.visible).map((p) => ({ path: tabPath(p), title: p.title }));
  return (
    <>
      <header className="ev-head">
        <div className="ev-bar">
          <Link href="/" className="ev-home" aria-label="イベントの選択に戻る"><Glyph name="home" /></Link>
          <p className="ev-title">{event.title}</p>
          {me ? (
            <Link href={`${base}/me`} className="chip" prefetch={false} aria-label={`${me.nickname}さんのプロフィール`}>
              <Avatar code={event.code} id={me.id} icon={me.icon} />
              <span>{me.nickname}</span>
            </Link>
          ) : canRegister(event) ? (
            <Link href={`${base}/me`} className="chip chip-new" prefetch={false}>参加者登録</Link>
          ) : null}
        </div>
        {tabs.length > 0 ? <Tabs base={base} tabs={tabs} label="イベントのページ" /> : null}
      </header>
      {event.published ? <RecordVisit code={event.code} title={event.title} /> : (
        <p className="unpublished">このイベントは非公開です。いまは管理者だけに見えています。</p>
      )}
      <main className="ev-main">{children}</main>
      {me ? <Nametag code={event.code} person={me} /> : null}
      <Freshen />
    </>
  );
}
