"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Feed } from "@/lib/chat";
import { formatDay, formatTime, len, LIMITS } from "@/lib/model";
import { Avatar } from "./avatar";
import { Glyph } from "./glyphs";
import { RichText } from "./rich-text";

const FAST = 4_000; // 見ているあいだの確認の間隔
const SLOW = 12_000; // 2分だれも書いていないとき
const PAGE = 100;

export function Chat({ code, initial, me }: { code: string; initial: Feed; me: { id: string; hidden: boolean } | null }) {
  const url = `/e/${code}/chat/feed`;
  const [feed, setFeed] = useState(initial);
  const [limit, setLimit] = useState(PAGE);
  const [offline, setOffline] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // scrollIntoView は管理画面のプレビュー（iframe）の外側まで動かしてしまうので、このページだけを送る
  const toEnd = (behavior: ScrollBehavior = "instant") => window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  const atEnd = useRef(true);
  const rev = useRef(initial.rev);

  const load = useCallback(async (n: number, force = false) => {
    try {
      const res = await fetch(`${url}?limit=${n}${force ? "" : `&rev=${rev.current}`}`, { cache: "no-store" });
      setOffline(false);
      if (res.status === 204) return false;
      if (res.status === 404) return void window.location.reload(); // チャットが閉じられた・非公開になった
      if (!res.ok) return false;
      const next = (await res.json()) as Feed;
      rev.current = next.rev;
      setFeed(next);
      return true;
    } catch {
      setOffline(true);
      return false;
    }
  }, [url]);

  // 画面が見えているあいだだけ、新しい投稿を確かめる
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let changedAt = Date.now();
    let stopped = false;
    const tick = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      if (await load(limit)) changedAt = Date.now();
      if (!stopped) timer = setTimeout(tick, Date.now() - changedAt < 120_000 ? FAST : SLOW);
    };
    timer = setTimeout(tick, FAST);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load, limit]);

  // いちばん下を見ているときだけ、新しい投稿に合わせて下へ送る
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      atEnd.current = e.isIntersecting;
      if (e.isIntersecting) setUnseen(false);
    }, { rootMargin: "0px 0px 120px 0px" });
    io.observe(end.current!);
    return () => io.disconnect();
  }, []);
  const lastId = feed.messages.at(-1)?.id;
  const shown = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (shown.current === lastId) return;
    const first = shown.current === undefined;
    shown.current = lastId;
    if (first || atEnd.current) toEnd();
    else setUnseen(true);
  }, [lastId]);

  async function older() {
    const n = limit + PAGE;
    const height = document.documentElement.scrollHeight;
    setLimit(n);
    if (await load(n, true)) requestAnimationFrame(() => window.scrollBy(0, document.documentElement.scrollHeight - height));
  }

  async function heart(id: string, on: boolean) {
    // 返事を待たずに表示を変え、そのあとサーバーの内容に合わせ直す
    setFeed((f) => ({ ...f, messages: f.messages.map((m) => (m.id === id ? { ...m, hearted: on, hearts: m.hearts + (on ? 1 : -1) } : m)) }));
    await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, heart: on }) }).catch(() => {});
    await load(limit, true);
  }

  async function remove(id: string) {
    if (!window.confirm("この投稿を削除しますか？")) return;
    await fetch(url, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
    await load(limit);
  }

  return (
    <div className="chat">
      {feed.more ? <button type="button" className="btn-sub chat-older" onClick={older}>前の投稿を見る</button> : null}
      {feed.messages.length === 0 ? <p className="empty">まだ投稿はありません。</p> : null}
      <ol className="chat-list" aria-live="polite" aria-relevant="additions">
        {feed.messages.map((m, i) => {
          const day = formatDay(m.at);
          return (
            <li key={m.id} data-mine={m.mine}>
              {i === 0 || formatDay(feed.messages[i - 1].at) !== day ? <p className="chat-day">{day}</p> : null}
              <div className="chat-msg">
                <Avatar code={code} id={m.author.id} icon={m.author.icon} />
                <div>
                  <p className="chat-meta"><strong>{m.author.nickname}</strong><time dateTime={m.at}>{formatTime(m.at)}</time></p>
                  <RichText text={m.body} className="chat-body" />
                  <div className="chat-actions">
                    {me && !me.hidden ? (
                      <button type="button" className="chat-heart" aria-pressed={m.hearted} aria-label={`ハート ${m.hearts}件`} onClick={() => heart(m.id, !m.hearted)}>
                        <Glyph name="heart" />{m.hearts || null}
                      </button>
                    ) : m.hearts ? (
                      <span className="chat-heart" role="img" aria-label={`ハート ${m.hearts}件`}><Glyph name="heart" />{m.hearts}</span>
                    ) : null}
                    {m.mine ? <button type="button" className="chat-del" onClick={() => remove(m.id)}>削除</button> : null}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="chat-foot">
        {unseen ? <button type="button" className="chat-new" onClick={() => toEnd("smooth")}><Glyph name="down" />新しい投稿</button> : null}
        {offline ? <p className="chat-offline" role="status">つながりません。電波が戻ると、自動で続きを読み込みます。</p> : null}
        {me && !me.hidden ? <Composer url={url} onSent={async () => { atEnd.current = true; await load(limit); }} /> : (
          <p className="chat-gate">
            {me ? "運営の判断で、投稿できない状態になっています。" : <>投稿には参加者登録が必要です。<Link href={`/e/${code}/me?from=chat`} className="btn" prefetch={false}>参加者登録</Link></>}
          </p>
        )}
      </div>
      <div ref={end} className="chat-end" />
    </div>
  );
}

function Composer({ url, onSent }: { url: string; onSent: () => Promise<void> }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // 送り直しても二重に載らないよう、同じ文章のあいだは同じ番号で送る
  const id = useRef<string | null>(null);
  const over = len(body.trim()) - LIMITS.message;

  async function send() {
    if (sending || !body.trim() || over > 0) return;
    setSending(true);
    setError("");
    id.current ??= newId();
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: id.current, body }) });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "送れませんでした。もう一度お試しください。");
        return;
      }
      id.current = null;
      setBody("");
      await onSent();
    } catch {
      setError("送れませんでした。電波を確かめて、もう一度送ってください。");
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {error ? <p role="alert" className="error">{error}</p> : null}
      {over > 0 ? <p role="status" className="error">{over}文字多すぎます。</p> : null}
      <div>
        <div className="grow" data-value={body}>
          <textarea aria-label="メッセージ" placeholder="メッセージ" rows={1} value={body}
            onChange={(e) => { id.current = null; setBody(e.target.value); }}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) void send(); }} />
        </div>
        <button type="submit" className="btn composer-send" aria-label="送信" disabled={sending || !body.trim() || over > 0}><Glyph name="send" /></button>
      </div>
    </form>
  );
}

/** randomUUID は https でしか使えないので、開発中に http で実機から開いたときの代わりも用意する */
function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
