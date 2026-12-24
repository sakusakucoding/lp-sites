import type { Metadata } from "next";
import Link from "next/link";
import { colorOf } from "@/lib/model";
import { getMe, getTab, listPeople, toPerson } from "@/lib/viewer";
import { Avatar } from "@/ui/avatar";
import { MyCard } from "@/ui/my-card";
import { RichText } from "@/ui/rich-text";

export const metadata: Metadata = { title: "参加者" };

export default async function ParticipantsPage({ params }: { params: Promise<{ code: string }> }) {
  const { event, page } = await getTab((await params).code, "participants");
  const [people, me] = await Promise.all([listPeople(event.id), getMe(event.id)]);
  return (
    <div className="stack">
      <h1 className="sr-only">{page.title}</h1>
      {me ? (
        <section aria-labelledby="mine">
          <h2 id="mine" className="section-title">あなたのカード</h2>
          <MyCard code={event.code} person={toPerson(me)} hidden={me.hidden} />
        </section>
      ) : (
        <section className="card invite">
          <h2>参加者登録（任意）</h2>
          <p>ニックネームとひとこと自己紹介を載せると、チャットに投稿でき、スマホを名札として使えます。登録しなくても、このサイトは見られます。</p>
          <Link href={`/e/${event.code}/me`} className="btn" prefetch={false}>参加者登録</Link>
        </section>
      )}
      <section aria-labelledby="everyone">
        <h2 id="everyone" className="section-title">登録した人<small>{people.length}人</small></h2>
        {people.length === 0 ? <p className="empty">まだ登録した人はいません。</p> : (
          <ul className="people">
            {people.map((p) => (
              <li key={p.id} style={{ "--c": colorOf(p.icon.color).main } as React.CSSProperties}>
                <Avatar code={event.code} id={p.id} icon={p.icon} />
                <div>
                  <h3>{p.nickname}{p.id === me?.id ? <small>あなた</small> : null}</h3>
                  {p.bio ? <RichText text={p.bio} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
