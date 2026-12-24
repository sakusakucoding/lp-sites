"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { formatDate } from "@/lib/model";
import { Glyph } from "./glyphs";

// 開いたことのあるイベント。この端末のこのブラウザ（localStorage）だけに残り、サーバーには送らない。

const KEY = "evp_history";
type Visit = { code: string; title: string; at: string };

function parse(raw: string): Visit[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x?.code === "string" && typeof x?.title === "string" && !Number.isNaN(Date.parse(x?.at))) : [];
  } catch {
    return [];
  }
}
function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]"; // プライベートモードなどで使えないとき
  }
}
const listeners = new Set<() => void>();
function write(list: Visit[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
  } catch {}
  listeners.forEach((f) => f());
}
function subscribe(f: () => void) {
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", f);
  };
}

/** イベントページを開いたら履歴の先頭に置く（管理画面のプレビューは数えない） */
export function RecordVisit({ code, title }: { code: string; title: string }) {
  useEffect(() => {
    if (window.self !== window.top) return;
    write([{ code, title, at: new Date().toISOString() }, ...parse(read()).filter((v) => v.code !== code)]);
  }, [code, title]);
  return null;
}

export function History() {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  const list = useMemo(() => parse(raw), [raw]);
  if (list.length === 0) return null;
  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title">前に開いたイベント</h2>
      <ul>
        {list.map((v) => (
          <li key={v.code}>
            <Link href={`/e/${v.code}`} prefetch={false}>
              <strong>{v.title}</strong>
              <span>ID：{v.code}<small>{formatDate(v.at)}に閲覧</small></span>
            </Link>
            <button type="button" className="icon-btn" aria-label={`${v.title}を履歴から消す`} onClick={() => write(list.filter((x) => x.code !== v.code))}>
              <Glyph name="close" />
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">この端末のこのブラウザだけに残る、閲覧の記録です。参加や出席の記録ではありません。</p>
    </section>
  );
}
