import Link from "next/link";
import { colorOf, type Person } from "@/lib/model";
import { Avatar } from "./avatar";
import { Glyph } from "./glyphs";
import { NametagButton } from "./nametag";

/** 自分の参加者カード。押すと名札モードになる */
export function MyCard({ code, person, hidden, edit = true }: { code: string; person: Person; hidden: boolean; edit?: boolean }) {
  const c = colorOf(person.icon.color);
  return (
    <div className="my-card" style={{ "--c": c.main, "--ink": c.ink, "--tint": c.tint } as React.CSSProperties}>
      <NametagButton className="my-card-face">
        <span className="slot" aria-hidden="true" />
        <Avatar code={code} id={person.id} icon={person.icon} />
        <span className="my-card-text">
          <strong>{person.nickname}</strong>
          {person.bio ? <span>{person.bio}</span> : null}
        </span>
        <span className="my-card-action"><Glyph name="badge" />押すと名札になります</span>
      </NametagButton>
      {hidden ? <p className="warn">運営の判断で、あなたのプロフィールと投稿はほかの参加者に表示されていません。</p> : null}
      {edit ? <Link href={`/e/${code}/me`} className="my-card-edit" prefetch={false}>プロフィールを編集</Link> : null}
    </div>
  );
}
