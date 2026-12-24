import { colorOf, type Icon } from "@/lib/model";
import { STANDARD_ICONS } from "./standard-icons";

/** 標準アイコンか、未設定のときの共通アイコン */
export function StandardIcon({ no, color, className = "avatar" }: { no: number | null; color: number | null; className?: string }) {
  const c = colorOf(color);
  return (
    <svg viewBox="0 0 100 100" className={className} style={{ background: c.main }} aria-hidden="true">
      {no ? (
        STANDARD_ICONS[no - 1]?.draw(c)
      ) : (
        <g fill="#fff">
          <circle cx="50" cy="40" r="17" />
          <path d="M16 92q0-30 34-30t34 30v8H16Z" />
        </g>
      )}
    </svg>
  );
}

/** 参加者のアイコン。プロフィール・一覧・チャット・名札のすべてがこれを使う */
export function Avatar({ code, id, icon, className = "avatar" }: { code: string; id: string; icon: Icon; className?: string }) {
  if (icon.kind === "custom") {
    // eslint-disable-next-line @next/next/no-img-element -- 権限を確かめてから返す画像なので、画像最適化は通さない
    return <img className={className} src={`/e/${code}/icon/${id}?v=${icon.v}`} alt="" width={256} height={256} />;
  }
  return <StandardIcon no={icon.kind === "standard" ? icon.no : null} color={icon.color} className={className} />;
}
