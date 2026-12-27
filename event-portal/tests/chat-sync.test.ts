import assert from "node:assert/strict";
import { test } from "node:test";
import type { Feed } from "../src/lib/chat.ts";
import { createChatSync } from "../src/lib/chat-sync.ts";

const feed = (rev: number, hearted: boolean, hearts = hearted ? 1 : 0): Feed => ({
  rev,
  more: false,
  messages: [{ id: "m1", body: "こんにちは", at: "2027-01-24T00:00:00Z", mine: false, author: { id: "p1", nickname: "はな", bio: "", icon: { kind: "default", color: null } }, hearts, hearted }],
});

/** fetch を手で返事する疑似サーバー。calls[i] に、始めた順の通信が入る */
function setup() {
  const calls: { method: string; url: string; body: unknown; ok: (v: Feed) => void; status: (n: number) => void; lost: () => void }[] = [];
  const view = { feed: feed(1, false), offline: false, unsynced: false, gone: 0 };
  const sync = createChatSync({
    url: "/feed",
    rev: 1,
    fetch: (url, init) => new Promise((resolve, reject) => {
      calls.push({
        method: init.method ?? "GET",
        url,
        body: init.body ? JSON.parse(String(init.body)) : null,
        ok: (v) => resolve(Response.json(v)),
        status: (n) => resolve(new Response(null, { status: n })),
        lost: () => reject(new TypeError("Failed to fetch")),
      });
    }),
    show: (update) => { view.feed = update(view.feed); },
    setOffline: (v) => { view.offline = v; },
    setUnsynced: (v) => { view.unsynced = v; },
    gone: () => { view.gone++; },
  });
  return { calls, view, sync };
}
const flush = () => new Promise((r) => setImmediate(r));
const hearted = (v: { feed: Feed }) => [v.feed.messages[0].hearted, v.feed.messages[0].hearts];

/** ♡の PUT と、直後の GET の両方が失敗した状態にする */
async function bothFail(s: ReturnType<typeof setup>) {
  const done = s.sync.heart("m1", true, 100);
  s.calls[0].lost();
  await flush();
  s.calls[1].lost();
  await done;
}

test("PUTとGETの両方が失敗したら、新しい一覧を受け取るまで rev を付けずに読む", async () => {
  const s = setup();
  await bothFail(s);
  assert.deepEqual(hearted(s.view), [true, 1], "巻き戻さない");
  assert.equal(s.view.unsynced, true);

  for (const fail of [500, 204, 0]) {
    const p = s.sync.load(100);
    const call = s.calls.at(-1)!;
    assert.equal(call.url, "/feed?limit=100");
    if (fail) call.status(fail);
    else call.lost();
    assert.equal(await p, false);
    assert.equal(s.view.unsynced, true, String(fail));
  }

  const p = s.sync.load(100);
  s.calls.at(-1)!.ok(feed(1, false)); // 書き込まれていなかった。rev は同じまま
  assert.equal(await p, true);
  assert.deepEqual(hearted(s.view), [false, 0]);
  assert.deepEqual([s.view.unsynced, s.view.offline], [false, false]);

  const next = s.sync.load(100);
  assert.equal(s.calls.at(-1)!.url, "/feed?limit=100&rev=1", "通常の確認に戻る");
  s.calls.at(-1)!.status(204);
  assert.equal(await next, false);
  assert.equal(s.calls.filter((c) => c.method === "PUT").length, 1, "PUT は送り直さない");
});

test("返事だけが失われて書き込まれていたら、♡は付いたままになる", async () => {
  const s = setup();
  await bothFail(s);
  assert.deepEqual(s.calls[0].body, { id: "m1", heart: true });
  const p = s.sync.load(100);
  s.calls.at(-1)!.ok(feed(2, true));
  await p;
  assert.deepEqual(hearted(s.view), [true, 1]);
  assert.equal(s.view.unsynced, false);
});

test("PUTもGETもHTTPエラーのときも、再同期が必要なままにする", async () => {
  const s = setup();
  const done = s.sync.heart("m1", true, 100);
  s.calls[0].status(500);
  await flush();
  s.calls[1].status(503);
  await done;
  assert.deepEqual([s.view.unsynced, s.view.offline], [true, false]);
  void s.sync.load(100);
  assert.equal(s.calls.at(-1)!.url, "/feed?limit=100");
});

test("一覧の形をしていない200では、再同期を終えない", async () => {
  const s = setup();
  await bothFail(s);
  const p = s.sync.load(100);
  s.calls.at(-1)!.ok({} as Feed);
  assert.equal(await p, false);
  assert.equal(s.view.unsynced, true);
  assert.deepEqual(hearted(s.view), [true, 1]);
});

test("♡より前に始めた確認が遅れて届いても、表示を戻さず、再同期も終えない", async () => {
  const s = setup();
  const old = s.sync.load(100);
  const done = s.sync.heart("m1", true, 100);
  s.calls[1].lost();
  await flush();
  s.calls[2].lost();
  await done;
  s.calls[0].ok(feed(1, false));
  assert.equal(await old, false);
  assert.deepEqual(hearted(s.view), [true, 1]);
  assert.equal(s.view.unsynced, true);
  void s.sync.load(100);
  assert.equal(s.calls.at(-1)!.url, "/feed?limit=100");
});

test("PUTの返事を待つあいだに届いた一覧は、♡の見た目を保って表示する", async () => {
  const s = setup();
  const old = s.sync.load(100);
  const done = s.sync.heart("m1", true, 100);
  s.calls[0].ok(feed(5, false, 3));
  assert.equal(await old, true);
  assert.deepEqual(hearted(s.view), [true, 4]);
  s.calls[1].status(200);
  await flush();
  assert.equal(s.calls[2].url, "/feed?limit=100");
  s.calls[2].ok(feed(6, true, 4));
  await done;
  assert.deepEqual(hearted(s.view), [true, 4]);
  void s.sync.load(100);
  assert.equal(s.calls.at(-1)!.url, "/feed?limit=100&rev=6");
});

test("追い越された古い一覧と失敗は、新しい一覧の表示を変えない", async () => {
  const s = setup();
  const a = s.sync.load(100);
  const b = s.sync.load(100);
  const c = s.sync.load(100);
  s.calls[2].ok(feed(3, true));
  assert.equal(await c, true);
  s.calls[0].ok(feed(2, false));
  s.calls[1].lost();
  assert.deepEqual(await Promise.all([a, b]), [false, false]);
  assert.deepEqual(hearted(s.view), [true, 1]);
  assert.equal(s.view.offline, false);
});

test("前の投稿を広げている途中で♡を押しても、広げた件数で読み直す", async () => {
  const s = setup();
  void s.sync.load(200, true);
  void s.sync.heart("m1", true, 100);
  s.calls[1].status(200);
  await flush();
  assert.equal(s.calls[2].url, "/feed?limit=200");
});

test("一覧の404は、再同期中でもチャットが閉じられたとして扱う", async () => {
  const s = setup();
  await bothFail(s);
  const p = s.sync.load(100);
  s.calls.at(-1)!.status(404);
  await p;
  assert.equal(s.view.gone, 1);
});
