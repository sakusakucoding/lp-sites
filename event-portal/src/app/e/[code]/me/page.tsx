import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { canRegister, getEvent, getMe, hasTab, toPerson } from "@/lib/viewer";
import { MyCard } from "@/ui/my-card";
import { ProfileForm } from "@/ui/profile-form";

export const metadata: Metadata = { title: "プロフィール" };

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ from?: string }> };

export default async function MePage({ params, searchParams }: Props) {
  const event = await getEvent((await params).code);
  if (!canRegister(event)) notFound();
  const me = await getMe(event.id);
  const person = me && toPerson(me);
  return (
    <div className="stack">
      <h1 className="section-title">{me ? "プロフィールの編集" : "参加者登録"}</h1>
      {/* 参加者タブを使わないイベントでは、ここが名札の入口になる */}
      {me && person && !hasTab(event, "participants") ? <MyCard code={event.code} person={person} hidden={me.hidden} edit={false} /> : null}
      {me ? null : <p className="hint">登録は任意です。このイベントのページを開ける人に公開されるので、見せてもよい内容だけを書いてください。</p>}
      <ProfileForm
        code={event.code}
        from={(await searchParams).from === "chat" ? "chat" : ""}
        me={person}
        iconBlocked={Boolean(me?.icon_hidden)}
      />
    </div>
  );
}
