import { splitLinks } from "@/lib/model";

/** 改行をそのまま見せ、URL だけをリンクにする（HTML としては解釈しない） */
export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={`rich ${className ?? ""}`}>
      {splitLinks(text).map((s, i) =>
        s.url ? (
          <a key={i} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.text}</a>
        ) : (
          s.text
        ),
      )}
    </p>
  );
}
