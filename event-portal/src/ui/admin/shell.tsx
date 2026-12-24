"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setPublished } from "@/app/admin/actions";
import { mayLeave, SAVED, useAction } from "./use-save";

export type AdminTab = { path: string; title: string; view: string | null; off?: boolean };

export function AdminTabs({ base, tabs }: { base: string; tabs: AdminTab[] }) {
  const path = usePathname();
  return (
    <nav className="ad-tabs" aria-label="編集する項目">
      {tabs.map((t) => {
        const href = t.path ? `${base}/${t.path}` : base;
        return (
          <Link key={t.path} href={href} prefetch={false} aria-current={path === href ? "page" : undefined} onNavigate={(e) => { if (!mayLeave()) e.preventDefault(); }}>
            {t.title}{t.off ? <small>非表示</small> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** 参加者から見た画面。保存するたびに読み直す */
export function Preview({ base, code, tabs }: { base: string; code: string; tabs: AdminTab[] }) {
  const path = usePathname();
  const tab = tabs.find((t) => path === (t.path ? `${base}/${t.path}` : base));
  const view = tab?.view ?? "";
  const src = `/e/${code}${view ? `/${view}` : ""}`;
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const f = () => frame.current?.contentWindow?.location.reload();
    window.addEventListener(SAVED, f);
    return () => window.removeEventListener(SAVED, f);
  }, []);
  return (
    <aside className="preview" aria-label="参加者から見た画面">
      <p><strong>参加者から見た画面</strong><a href={src} target="_blank">別のタブで開く</a></p>
      {tab?.off ? <p className="preview-off">このページは非表示なので、参加者には見えません。</p> : <iframe loading="lazy" key={src} ref={frame} src={src} title="参加者から見た画面" />}
    </aside>
  );
}

export function PublishSwitch({ id, published }: { id: string; published: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <div className="publish">
      <span className="state" data-on={published}>{published ? "公開中" : "非公開"}</span>
      <button type="button" className={published ? "btn-sub" : "btn"} disabled={pending}
        onClick={() => {
          if (published && !window.confirm("非公開にすると、参加者はこのイベントを開けなくなります。よろしいですか？")) return;
          run(() => setPublished(id, !published));
        }}>
        {published ? "非公開にする" : "公開する"}
      </button>
      {error ? <p role="alert" className="error">{error}</p> : null}
    </div>
  );
}

export function CopyUrl({ code }: { code: string }) {
  const [state, setState] = useState("");
  return (
    <span className="copy-url">
      <code>/e/{code}</code>
      <button type="button" className="btn-text" onClick={async () => {
        try {
          await navigator.clipboard.writeText(`${window.location.origin}/e/${code}`);
          setState("コピーしました");
        } catch {
          setState("コピーできませんでした");
        }
        setTimeout(() => setState(""), 2500);
      }}>参加者用URLをコピー</button>
      <small role="status">{state}</small>
    </span>
  );
}

/** 参加者の登録や投稿を見る画面を、開いているあいだ新しくしておく */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}
