// 参加者側の受入確認（要件定義書 8章）
const sharp = require("../../node_modules/sharp");
const { APP, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SHOTS, check, section, rest, newCode, person, main } = require("./lib.cjs");

main(async (browser) => {
  const [codeA, codeB, codeC] = ["a", "b", "c"].map(newCode);
  const [a, b] = await rest("POST", "evp_events", [
    { code: codeA, title: "イベントA", published: true },
    { code: codeB, title: "イベントB", published: true },
    { code: codeC, title: "イベントC", published: false },
  ]);
  const me = await person(browser);
  const other = await person(browser);
  const go = (p, path) => p.goto(`${APP}${path}`);

  section("イベントIDとアクセス履歴");
  await go(me, "/");
  await me.fill("#code", "no-such-event");
  await me.click("text=イベントを開く");
  const missing = await me.textContent("#code-error");
  await me.fill("#code", codeC);
  await me.click("text=イベントを開く");
  await me.waitForFunction((c) => document.querySelector("#code")?.value === c && document.querySelector("#code-error"), codeC);
  check("無いIDと非公開のイベントは、同じ返事で開けない", (await me.textContent("#code-error")) === missing);
  await me.fill("#code", ` ${codeA.toUpperCase()} `);
  await me.click("text=イベントを開く");
  await me.waitForURL(`**/e/${codeA}/overview`);
  check("IDを入れるとイベントが開く（大文字や空白も直す）", (await me.textContent(".ev-title")) === "イベントA");
  check("標準タブが4つ並ぶ", (await me.locator(".tabs a").allTextContents()).join() === "開催概要,参加者,資料・リンク,チャット");
  await rest("PATCH", `evp_pages?event_id=eq.${b.id}&kind=eq.resources`, { title: "資料" });
  await go(me, `/e/${codeB}/resources`);
  await me.waitForSelector("h2#links");
  check("タブの名前を変えると、資料ページの見出しとタイトルも変わる", (await me.textContent("h2#links")) === "資料" && (await me.title()).startsWith("資料｜"), await me.title());
  await go(me, `/e/${codeB}`);
  await me.waitForURL("**/overview");
  await go(me, "/");
  check("開いたイベントが履歴に残る（非公開や無効なIDは残らない）", (await me.locator(".history li strong").allTextContents()).join() === "イベントB,イベントA");
  await me.click(`.history a[href="/e/${codeA}"]`);
  await me.waitForURL(`**/e/${codeA}/overview`);
  check("履歴から直接戻れる", true);

  section("参加者登録とアイコン");
  await go(me, `/e/${codeA}/participants`);
  check("未登録でも参加者一覧を見られる", await me.isVisible("text=まだ登録した人はいません"));
  await me.click(".invite .btn");
  await me.fill("#nickname", "はな");
  await me.click('.seg label:has-text("なし")');
  await me.click("button:has-text('登録する')");
  await me.waitForURL("**/participants");
  check("アイコンなしでも登録できる", (await me.textContent(".people h3")).startsWith("はな") && (await me.locator(".people .avatar circle").count()) === 1);
  check("画面上部に自分の名前とアイコンが出る", (await me.textContent(".chip")).includes("はな") && (await me.isVisible(".chip .avatar")));

  await me.click("text=プロフィールを編集");
  await me.waitForURL("**/me");
  await me.click('.seg label:has-text("絵柄から選ぶ")');
  const boxes = await me.locator(".icon-grid label").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; }));
  check("標準アイコン18種類が 3列×6行", boxes.length === 18 && new Set(boxes.map((x) => x[0])).size === 3 && new Set(boxes.map((x) => x[1])).size === 6, JSON.stringify(boxes));
  check("色は9種類", (await me.locator(".colors input").count()) === 9);
  await me.fill("#bio", "字".repeat(141));
  check("自己紹介が141文字だと保存できない", await me.isDisabled("button:has-text('保存する')"));
  await me.fill("#bio", "字".repeat(140));
  await me.click('.icon-grid label:has-text("くじら")');
  await me.click(".colors label:nth-child(3)");
  await me.screenshot({ path: `${SHOTS}/form.png`, fullPage: true });
  await me.click("button:has-text('保存する')");
  await me.waitForURL("**/participants");
  const [row] = await rest("GET", `evp_participants?event_id=eq.${a.id}&select=*`);
  check("標準アイコンは絵柄と色の番号だけを保存する", row.icon_kind === "standard" && row.icon_no === 11 && row.color_no === 3 && row.icon_path === null);

  await go(me, `/e/${codeA}/chat`);
  await me.fill(".composer textarea", "こんにちは <b>x</b> https://example.com/a。");
  await me.click(".composer-send");
  await me.waitForSelector('[data-mine="true"]');
  const art = (sel) => me.locator(sel).first().evaluate((e) => e.innerHTML + e.style.background);
  const inChat = await art('[data-mine="true"] .avatar');
  await go(me, `/e/${codeA}/participants`);
  const same = [await art(".chip .avatar"), await art(".my-card .avatar"), await art(".people .avatar")];
  await me.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error("iPhone と同じく全画面なし")); });
  await me.click(".my-card-face");
  await me.waitForSelector(".nametag");
  same.push(await art(".nametag .avatar"));
  check("同じアイコンが、上部・自分のカード・一覧・チャット・名札に出る", same.every((x) => x === inChat));

  section("名札モード");
  const face = () => me.locator(".nametag-inner").evaluate((e) => {
    const r = e.getBoundingClientRect();
    const n = e.querySelector(".nametag-name");
    const s = n.querySelector("span");
    const q = s.getBoundingClientRect();
    return { w: e.offsetWidth, h: e.offsetHeight, full: Math.abs(r.x) < 1 && Math.abs(r.y) < 1 && Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1,
      font: parseFloat(getComputedStyle(s).fontSize), fits: s.offsetWidth <= n.clientWidth && s.offsetHeight <= n.clientHeight && q.left >= -1 && q.right <= innerWidth + 1 && q.top >= -1 && q.bottom <= innerHeight + 1 };
  });
  let f = await face();
  check("画面が縦のままでも、横向きの配置で画面いっぱいに出る", f.w > f.h && f.full && f.fits, JSON.stringify(f));
  await me.setViewportSize({ width: 844, height: 390 });
  await me.waitForTimeout(150);
  f = await face();
  check("横画面で、画面いっぱいに大きく名前が出る", f.w === 844 && f.full && f.fits && f.font > 150, JSON.stringify(f));
  check("自己紹介やタブは見えない", !(await me.locator(".nametag").textContent()).includes("字") && (await me.evaluate(() => document.elementFromPoint(420, 20)?.closest(".nametag") !== null)));
  await me.screenshot({ path: `${SHOTS}/nametag.png` });
  await me.reload();
  check("読み直しても名札のまま", await me.locator(".nametag").isVisible());
  await me.click(".nametag-close");
  await me.waitForSelector(".nametag", { state: "detached" });
  check("閉じると元の参加者ページに戻る", me.url() === `${APP}/e/${codeA}/participants` && (await me.isVisible(".people")));
  await me.click(".my-card-face");
  await me.waitForSelector(".nametag");
  await me.goBack();
  await me.waitForSelector(".nametag", { state: "detached" });
  check("「戻る」でも閉じられる", me.url().endsWith("/participants"));
  for (const name of ["W".repeat(20), "Christopher Robinson", "寿限無寿限無五劫の擦り切れ海砂利水魚の", "🐳🐳"]) {
    await rest("PATCH", `evp_participants?id=eq.${row.id}`, { nickname: name });
    await me.goto(`${APP}/e/${codeA}/participants#nametag`);
    await me.reload();
    await me.waitForSelector(".nametag");
    f = await face();
    check(`名前がはみ出さない：${name}（${Math.round(f.font)}px）`, f.fits && f.font >= 36, JSON.stringify(f));
  }
  await rest("PATCH", `evp_participants?id=eq.${row.id}`, { nickname: "はな" });
  await me.setViewportSize({ width: 390, height: 780 });

  section("自分の画像");
  // 位置情報つきの写真を用意する
  const photo = async (color) => sharp({ create: { width: 1600, height: 900, channels: 3, background: color } })
    .jpeg().withExif({ IFD0: { Copyright: "SECRET" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "35/1 40/1 0/1" } }).toBuffer();
  const pickImage = async (color) => {
    await go(me, `/e/${codeA}/me`);
    await me.click('.seg label:has-text("自分の画像")');
    await me.setInputFiles('input[type="file"]', { name: "p.jpg", mimeType: "image/jpeg", buffer: await photo(color) });
    await me.waitForSelector(".profile-preview img[src^='blob:']");
    await me.click("button:has-text('保存する')");
    await me.waitForURL("**/participants");
    return `${APP}${await me.locator(".people img.avatar").getAttribute("src")}`;
  };
  const stored = async () => (await (await fetch(`${SUPABASE_URL}/storage/v1/object/list/evp-icons`, { method: "POST", headers: { apikey: SUPABASE_SECRET_KEY, Authorization: `Bearer ${SUPABASE_SECRET_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefix: a.id }) })).json()).length;
  const first = await pickImage("#cc3300");
  const image = Buffer.from(await (await fetch(first)).arrayBuffer());
  const meta = await sharp(image).metadata();
  check("256×256 の WebP に縮小され、50KB 以下", meta.format === "webp" && meta.width === 256 && meta.height === 256 && image.length < 50_000, JSON.stringify([meta.format, meta.width, image.length]));
  check("位置情報などのメタデータが残らない", !meta.exif && !image.includes("SECRET"));
  const second = await pickImage("#0033cc");
  check("画像を変更でき、前の画像は消える", first !== second && (await stored()) === 1);
  await go(me, `/e/${codeA}/chat`);
  check("チャットにも同じ画像が出る", `${APP}${await me.locator('[data-mine="true"] img.avatar').getAttribute("src")}` === second);
  check("別イベントのURLからは画像を開けない", (await fetch(second.replace(codeA, codeB))).status === 404);

  section("チャットと本人確認");
  await go(other, `/e/${codeA}/chat`);
  check("投稿の文章はそのまま文字として出る", (await other.textContent(".chat-body")).includes("<b>x</b>") && (await other.locator(".chat-body b").count()) === 0);
  check("URLだけがリンクになる（句点は含めない）", (await other.getAttribute(".chat-body a", "href")) === "https://example.com/a");
  check("未登録だと投稿欄が出ない", (await other.locator(".composer").count()) === 0 && (await other.isVisible("text=投稿には参加者登録が必要です")));
  const feed = `/e/${codeA}/chat/feed`;
  const call = (p, method, body) => p.evaluate(async ([url, method, body]) => (await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status, [feed, method, body]);
  const uid = () => crypto.randomUUID();
  check("未登録の投稿はサーバーでも断る", (await call(other, "POST", { id: uid(), body: "x" })) === 403);
  await other.click(".chat-gate .btn");
  await other.fill("#nickname", "そら");
  await other.click("button:has-text('登録する')");
  await other.waitForURL("**/chat");
  check("登録するとチャットに戻る", await other.isVisible(".composer"));
  await other.fill(".composer textarea", "そらです");
  await other.click(".composer-send");
  await me.waitForSelector('.chat-msg:has-text("そらです")', { timeout: 9000 });
  check("相手の投稿が、読み直さなくても届く", true);
  check("投稿者・時刻が出る", (await me.locator('.chat-msg:has-text("そらです") strong').textContent()) === "そら" && /^\d{1,2}:\d\d$/.test(await me.locator('.chat-msg:has-text("そらです") time').textContent()));
  await me.screenshot({ path: `${SHOTS}/chat.png` });
  const [mine] = await rest("GET", `evp_messages?participant_id=eq.${row.id}&select=id`);
  const theirs = other.locator('.chat-msg:has-text("そらです")');
  const seen = me.locator('.chat-msg:has-text("そらです") .chat-heart');
  await me.locator('.chat-msg:has-text("そらです") button.chat-heart').click();
  await theirs.locator('.chat-heart:has-text("1")').waitFor({ timeout: 9000 });
  check("♡を付けると、相手の画面にも数が出る", (await seen.getAttribute("aria-pressed")) === "true" && (await theirs.locator(".chat-heart").getAttribute("aria-pressed")) === "false");
  const [target] = await rest("GET", `evp_messages?event_id=eq.${a.id}&body=eq.${encodeURIComponent("そらです")}&select=id`);
  const reactions = () => rest("GET", `evp_reactions?message_id=eq.${target.id}&select=id`);
  check("同じ人が何度送っても1つ", (await call(me, "PUT", { id: target.id, heart: true })) === 200 && (await reactions()).length === 1);
  await seen.click();
  await theirs.locator('.chat-heart:has-text("1")').waitFor({ state: "detached", timeout: 9000 });
  check("もう一度押すと取り消せる", (await reactions()).length === 0);
  const guestEye = await person(browser);
  await go(guestEye, `/e/${codeA}/chat`);
  check("未登録の人は♡を付けられない", (await guestEye.locator("button.chat-heart").count()) === 0 && (await call(guestEye, "PUT", { id: target.id, heart: true })) === 403);
  check("他人の投稿は消せない", (await call(other, "DELETE", { id: mine.id })) === 404 && (await rest("GET", `evp_messages?id=eq.${mine.id}`)).length === 1);
  check("501文字の投稿は断る", (await call(other, "POST", { id: uid(), body: "x".repeat(501) })) === 400);
  const crossed = await fetch(`${APP}${feed}`, { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
  check("ほかのサイトからの書き込みは断る", crossed.status === 403);
  const burst = [];
  for (let i = 0; i < 6; i++) burst.push(await call(other, "POST", { id: uid(), body: `連投${i}` }));
  check("連続投稿を止める", burst.includes(429), burst.join());
  await me.locator('[data-mine="true"] .chat-del').click();
  await me.waitForSelector('[data-mine="true"]', { state: "detached" });
  check("自分の投稿は消せる", (await rest("GET", `evp_messages?id=eq.${mine.id}`)).length === 0);

  section("イベントの分離と直接アクセス");
  await go(me, `/e/${codeB}/participants`);
  check("別のイベントには登録されていない", (await me.isVisible(".invite")) && (await me.locator(".people").count()) === 0 && (await me.isVisible(".chip-new")));
  await go(me, `/e/${codeB}/chat`);
  check("別のイベントのチャットは混ざらない", (await me.locator(".chat-msg").count()) === 0);
  const hashes = await rest("GET", `evp_participants?event_id=eq.${a.id}&select=owner_hash`);
  await go(me, `/e/${codeB}/me`);
  await me.fill("#nickname", "はなB");
  await me.click("button:has-text('登録する')");
  await me.waitForURL("**/participants");
  const [inB] = await rest("GET", `evp_participants?event_id=eq.${b.id}&select=owner_hash`);
  check("同じ人でも、イベントごとに別の印になる", !hashes.some((h) => h.owner_hash === inB.owner_hash));
  const cookie = (await me.context().cookies()).find((c) => c.name === "evp_device");
  check("本人の印はスクリプトから読めない", cookie.httpOnly && cookie.secure && !(await me.evaluate(() => document.cookie)).includes("evp_device"));
  for (const path of ["", "/overview", "/participants", "/chat", "/chat/feed", "/me"]) {
    const res = await fetch(`${APP}/e/${codeC}${path}`);
    check(`非公開イベントは開けない：${path || "/"}`, res.status === 404 && !(await res.text()).includes("イベントC"), String(res.status));
  }
  for (const [name, headers] of [["公開キー", { apikey: SUPABASE_PUBLISHABLE_KEY }]]) {
    const db = await fetch(`${SUPABASE_URL}/rest/v1/evp_events?select=*`, { headers });
    const fn = await fetch(`${SUPABASE_URL}/rest/v1/rpc/evp_unused_files`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ p_event: a.id }) });
    const path = (await rest("GET", `evp_participants?id=eq.${row.id}&select=icon_path`))[0].icon_path;
    const file = await fetch(`${SUPABASE_URL}/storage/v1/object/evp-icons/${path}`, { headers });
    const pub = await fetch(`${SUPABASE_URL}/storage/v1/object/public/evp-icons/${path}`);
    check(`${name}だけでは、DB・関数・画像のどれも読めない`, !db.ok && !fn.ok && !file.ok && !pub.ok, [db, fn, file, pub].map((r) => r.status).join());
  }

  section("画面の幅");
  for (const width of [320, 390, 1280]) {
    await me.setViewportSize({ width, height: 800 });
    const over = [];
    for (const path of ["/", ...["overview", "participants", "resources", "chat", "me"].map((t) => `/e/${codeA}/${t}`)]) {
      await go(me, path);
      if (await me.evaluate(() => document.documentElement.scrollWidth > innerWidth)) over.push(path);
    }
    check(`横にはみ出さない：${width}px`, over.length === 0, over.join());
  }
  await me.setViewportSize({ width: 390, height: 780 });

  section("プロフィールの削除");
  await go(me, `/e/${codeA}/me`);
  await me.click('.seg label:has-text("なし")');
  await me.click("button:has-text('保存する')");
  await me.waitForURL("**/participants");
  check("画像を外せて、保存先からも消える", (await stored()) === 0);
  await me.click("text=プロフィールを編集");
  await me.waitForURL("**/me");
  await me.click("text=プロフィールを削除する");
  await me.waitForURL("**/participants");
  check("自分のプロフィールを削除できる", (await me.isVisible(".invite")) && !(await me.textContent(".people")).includes("はな"));
  check("ほかの人の登録は残る", (await me.textContent(".people")).includes("そら"));

  await rest("DELETE", `evp_events?id=in.(${a.id},${b.id})`);
  await rest("DELETE", `evp_events?code=eq.${codeC}`);
});
