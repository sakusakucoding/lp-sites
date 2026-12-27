// チャットの一覧の取得と♡の同期。画面（ui/chat.tsx）とテストで同じものを使う。
import type { Feed } from "./chat";

type Options = {
  url: string;
  rev: number;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  show: (update: (feed: Feed) => Feed) => void;
  setOffline: (v: boolean) => void;
  /** ♡を押したあとの読み直しに失敗していて、表示が正しいか分からない */
  setUnsynced: (v: boolean) => void;
  /** チャットが閉じられた・非公開になった */
  gone: () => void;
};

const withHeart = (feed: Feed, id: string, on: boolean): Feed => ({
  ...feed,
  messages: feed.messages.map((m) => (m.id === id && m.hearted !== on ? { ...m, hearted: on, hearts: m.hearts + (on ? 1 : -1) } : m)),
});

const isFeed = (v: unknown): v is Feed => {
  const f = v as Partial<Feed> | null;
  return typeof f?.rev === "number" && Array.isArray(f.messages);
};

export function createChatSync(o: Options) {
  let rev = o.rev;
  let limit = 0; // いちばん広く読んだ件数。♡のあとの読み直しで、前の投稿を消さない
  let seq = 0; // GET を始めた順番
  let applied = 0; // 表示に使った最新の GET
  let barrier = 0; // これ以前に始めた GET は、♡の結果を含まないかもしれない
  let dirty = false; // 表示がサーバーと違うかもしれない。新しい一覧を受け取るまで rev を付けない
  const pending = new Set<{ id: string; on: boolean }>(); // 返事を待っている♡

  /** 一覧を読む。表示を更新したら true */
  async function load(n: number, force = false): Promise<boolean> {
    limit = Math.max(limit, n);
    const no = ++seq;
    const stale = () => no <= barrier || no < applied;
    const failed = (offline: boolean) => {
      if (stale()) return false;
      o.setOffline(offline);
      if (dirty && pending.size === 0) o.setUnsynced(true);
      return false;
    };
    try {
      const res = await o.fetch(`${o.url}?limit=${n}${force || dirty ? "" : `&rev=${rev}`}`, { cache: "no-store" });
      if (res.status === 404) {
        o.gone();
        return false;
      }
      if (!res.ok || (res.status === 204 && dirty)) return failed(false);
      if (res.status === 204) {
        if (!stale()) o.setOffline(false);
        return false;
      }
      const next: unknown = await res.json();
      if (!isFeed(next)) return failed(false);
      if (stale()) return false;
      applied = no;
      rev = next.rev;
      o.setOffline(false);
      // 返事を待っている♡は、押したあとの見た目のままにする
      const feed = [...pending].reduce((f, p) => withHeart(f, p.id, p.on), next);
      o.show(() => feed);
      if (pending.size === 0) {
        dirty = false;
        o.setUnsynced(false);
      }
      return true;
    } catch {
      return failed(true);
    }
  }

  /** 返事を待たずに表示を変え、そのあとサーバーの内容に合わせ直す。
   *  返事がなくても書き込まれた可能性があるので、送り直しも巻き戻しもしない */
  async function heart(id: string, on: boolean, n: number): Promise<void> {
    const mine = { id, on };
    pending.add(mine);
    dirty = true;
    o.show((f) => withHeart(f, id, on));
    await o.fetch(o.url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, heart: on }) }).catch(() => {});
    pending.delete(mine);
    barrier = seq;
    await load(Math.max(limit, n), true);
  }

  return { load, heart };
}
