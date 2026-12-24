import type { Block } from "@/lib/model";
import { Glyph } from "./glyphs";
import { RichText } from "./rich-text";

/** 独自ページの中身 */
export function Blocks({ code, blocks }: { code: string; blocks: Block[] }) {
  return blocks.map((b, i) => {
    switch (b.type) {
      case "heading":
        return <h2 key={i}>{b.text}</h2>;
      case "text":
        return <RichText key={i} text={b.text} />;
      case "image":
        // eslint-disable-next-line @next/next/no-img-element -- 権限を確かめてから返す画像なので、画像最適化は通さない
        return <img key={i} src={`/e/${code}/f/${b.fileId}`} alt={b.alt} loading="lazy" />;
      case "file":
        return <a key={i} className="block-link" href={`/e/${code}/f/${b.fileId}`} target="_blank" rel="noopener noreferrer"><Glyph name="file" />{b.label || "資料を開く"}</a>;
      case "link":
        return <a key={i} className="block-link" href={b.url} target="_blank" rel="noopener noreferrer"><Glyph name="link" />{b.label || b.url}</a>;
    }
  });
}
