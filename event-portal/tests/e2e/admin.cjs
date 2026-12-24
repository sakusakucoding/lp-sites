// 管理者側の受入確認（要件定義書 8章）
const sharp = require("../../node_modules/sharp");
const { APP, MAIL, SHOTS, check, section, rest, newCode, passwordSession, person, main } = require("./lib.cjs");

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");
const inbox = async () => (await (await fetch(`${MAIL}/api/v1/messages`)).json()).messages;

main(async (browser) => {
  const ad = await person(browser, { viewport: { width: 1280, height: 860 }, hasTouch: false });
  const guest = await person(browser);
  const code = newCode("admin");
  const saved = async (work) => {
    // 保存すると、サーバーアクションの応答が返ってくる
    await Promise.all([ad.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/admin/")), work()]);
    await ad.waitForTimeout(150);
  };

  // 同じ Supabase をほかのアプリと使うと、管理者のアドレスにパスワードが付くことがある。
  // 先に確かめる（パスワードを付けると、そのアドレスのログインがいったんすべて切れる）
  section("パスワードで入ったログイン");
  const other = await passwordSession("admin@example.com");
  const thief = await person(browser);
  await thief.context().addCookies(other.cookies);
  await thief.goto(`${APP}/admin`);
  check("管理者のアドレスでも、管理画面に入れない（Cookie を入れる）", thief.url() === `${APP}/admin/login`, thief.url());
  await thief.context().clearCookies();
  await thief.goto(`${APP}/admin/auth/callback#access_token=${other.session.access_token}&refresh_token=${other.session.refresh_token}`);
  await thief.waitForURL((u) => u.pathname !== "/admin/auth/callback");
  check("管理者のアドレスでも、管理画面に入れない（ログインの戻り先を使う）", thief.url() === `${APP}/admin/login?error=link`, thief.url());

  section("管理者ログイン");
  await ad.goto(`${APP}/admin`);
  check("未ログインではログイン画面に回される", ad.url() === `${APP}/admin/login`);
  await ad.fill("#email", "stranger@example.com");
  await ad.click("button[type=submit]");
  await ad.waitForSelector("#token");
  await ad.waitForTimeout(500);
  check("許可リストにないアドレスには送らず、返事は同じ", !(await inbox()).some((m) => m.To[0].Address === "stranger@example.com"));
  await ad.goto(`${APP}/admin/login`);
  await ad.fill("#email", "admin@example.com");
  await ad.click("button[type=submit]");
  await ad.waitForSelector("#token");
  let mail;
  for (let i = 0; i < 40 && !mail; i++) {
    await ad.waitForTimeout(150);
    mail = (await inbox()).find((m) => m.To[0].Address === "admin@example.com");
  }
  const { HTML } = await (await fetch(`${MAIL}/api/v1/message/${mail.ID}`)).json();
  await ad.goto(HTML.match(/href="([^"]+verify[^"]+)"/)[1].replace(/&amp;/g, "&"));
  await ad.waitForURL(`${APP}/admin`);
  check("メールのリンクでログインできる", await ad.isVisible("text=イベント一覧"));

  section("イベントの作成と公開");
  const create = async (title, id) => {
    await ad.goto(`${APP}/admin/events/new`);
    await ad.fill("#title", title);
    await ad.fill("#code", id);
    await ad.click('form.card button[type="submit"]'); // ヘッダーのログアウトも submit なので絞る
  };
  await create("管理テスト", code);
  await ad.waitForURL(/\/admin\/events\/[0-9a-f-]{36}$/);
  const base = ad.url();
  const eventId = base.split("/").pop();
  await create("重複", code.toUpperCase());
  await ad.waitForSelector(".error");
  check("同じIDは登録できない（大文字でも）", (await ad.textContent(".error")).includes("すでに使われています"));
  await ad.goto(base);
  const url = `${APP}/e/${code}`;
  const status = async (path = "") => (await guest.request.get(url + path)).status();
  check("作成直後は非公開で、参加者には見えない", (await status()) === 404);
  const frame = ad.frameLocator(".preview iframe");
  await frame.locator(".unpublished").waitFor();
  check("管理者は、公開前でもプレビューで見られる", (await frame.locator(".ev-title").textContent()) === "管理テスト");
  await saved(() => ad.click(".publish .btn"));
  await guest.goto(APP);
  await guest.fill("#code", code);
  await guest.click("text=イベントを開く");
  await guest.waitForURL("**/overview");
  check("公開すると、指定したIDで開ける", (await guest.textContent(".ev-title")) === "管理テスト");
  check("公開中はIDを変えられない", await ad.locator("#code").evaluate((e) => e.readOnly));

  section("開催概要の編集");
  await ad.goto(`${base}/overview`);
  await ad.fill("#starts", "2027-01-24T13:00");
  await ad.fill("#ends", "2027-01-24T12:00");
  check("終了が開始より前だと、ブラウザが送信を止める", !(await ad.locator("#ends").evaluate((e) => e.checkValidity())));
  await ad.locator("#ends").evaluate((e) => { e.form.noValidate = true; }); // サーバー側の確認も見る
  await saved(() => ad.click(".save-bar button"));
  check("終了が開始より前なら保存しない", (await ad.textContent(".save-bar .error")).includes("終了日時"));
  await ad.fill("#ends", "2027-01-24T17:00");
  await ad.fill("#venue", "会議室B");
  await ad.fill('[aria-label="開催趣旨"]', "趣旨の文章");
  await ad.click("text=予定を追加");
  await ad.fill('[aria-label="1件目の時刻"]', "13:00");
  await ad.fill('[aria-label="1件目の内容"]', "受付");
  await ad.fill('[aria-label="注意事項"]', "禁煙です");
  await saved(() => ad.click(".save-bar button"));
  await frame.locator("text=会議室B").waitFor();
  check("保存すると、プレビューも新しくなる", true);
  await ad.screenshot({ path: `${SHOTS}/admin.png` });
  await guest.reload();
  const text = await guest.textContent("main");
  check("同じURLに最新の内容が出る", ["2027年1月24日", "13:00〜17:00", "会議室B", "趣旨の文章", "受付", "禁煙です"].every((s) => text.includes(s)), text);

  section("資料・リンク");
  await ad.goto(`${base}/resources`);
  await ad.click("text=リンクを追加");
  await ad.fill("#r-url", "https://example.com/vote");
  await ad.fill("#r-title", "投票");
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  await ad.click("text=資料を追加");
  await ad.setInputFiles(".uploader input", { name: "当日のスライド.pdf", mimeType: "application/pdf", buffer: PDF });
  await ad.waitForSelector(".file-chip");
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  await guest.goto(`${url}/resources`);
  check("リンクと資料が並ぶ", (await guest.locator(".links strong").allTextContents()).join() === "投票,当日のスライド");
  const file = await guest.locator(".links li:nth-child(2) a").getAttribute("href");
  const got = await guest.request.get(APP + file);
  check("資料を端末で開ける", got.ok() && got.headers()["content-type"].includes("pdf") && (await got.body()).equals(PDF), String(got.status()));
  await ad.click('.rows li:nth-child(1) >> text=編集');
  await ad.fill("#r-url", "https://example.com/vote2");
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  await guest.reload();
  check("リンクを変えると、同じURLのまま新しい行き先になる", (await guest.getAttribute(".links a", "href")) === "https://example.com/vote2");
  await ad.click('.rows li:nth-child(2) >> text=編集');
  await ad.uncheck('.sub-form input[type="checkbox"]');
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  check("非表示にした資料は、URLを知っていても開けない", (await guest.request.get(APP + file)).status() === 404);

  section("写真の合言葉");
  const secret = "https://drive.google.com/drive/folders/SECRETFOLDER";
  await ad.fill("#ph-url", secret);
  await ad.fill("#ph-note", "無断転載はご遠慮ください");
  await ad.fill("#ph-pass", "4649");
  await saved(() => ad.click('.card:has(#ph-url) .save-bar button'));
  check("合言葉の前は、共有先のURLを送らない", !(await (await guest.request.get(`${url}/resources`)).text()).includes("SECRETFOLDER"));
  await guest.goto(`${url}/resources`);
  check("注意書きが出る", await guest.isVisible("text=無断転載はご遠慮ください"));
  await guest.fill("#pass", "0000");
  await guest.click("text=写真を見る");
  await guest.waitForSelector("#pass-error");
  await guest.fill("#pass", "４６４９");
  await guest.click("text=写真を見る");
  await guest.waitForSelector(".photos a.btn");
  check("合言葉が合うと開ける（全角でも）", (await guest.getAttribute(".photos a.btn", "href")) === secret);
  await ad.fill("#ph-pass", "1234");
  await saved(() => ad.click('.card:has(#ph-url) .save-bar button'));
  await guest.reload();
  check("合言葉を変えると、もう一度必要になる", await guest.isVisible("#pass"));

  section("独自ページとタブ");
  await ad.goto(base);
  await ad.fill("#page-title", "会場案内");
  await ad.click("text=追加する");
  await ad.waitForURL("**/p/**");
  const pagePath = `/p/${ad.url().split("/p/")[1]}`;
  check("書きかけの独自ページは見えない", (await status(pagePath)) === 404);
  const add = (t) => ad.click(`[aria-label="部品を追加"] >> text=${t}`);
  await add("見出し");
  await ad.fill('[aria-label="見出し"]', "地図");
  await add("文章");
  await ad.fill('[aria-label="文章"]', "北口から5分");
  await add("画像");
  await ad.setInputFiles(".uploader input", { name: "map.png", mimeType: "image/png", buffer: await sharp({ create: { width: 40, height: 30, channels: 3, background: "#3366cc" } }).png().toBuffer() });
  await ad.waitForSelector(".file-chip");
  await add("リンク");
  await ad.fill('[aria-label="リンクのURL"]', "https://example.com/map");
  await ad.fill('[aria-label="リンクの表示名"]', "地図アプリ");
  await ad.check('.card input[type="checkbox"]');
  await saved(() => ad.click(".save-bar button"));
  await guest.goto(url + pagePath);
  await guest.waitForFunction(() => document.querySelector(".custom img")?.naturalWidth === 40);
  check("独自ページに、見出し・文章・画像・リンクが出る", (await guest.textContent(".custom")).includes("地図北口から5分地図アプリ"));
  await ad.goto(base);
  await ad.uncheck('.rows li:has-text("チャット") input');
  await ad.click('[aria-label="会場案内を上へ"]');
  await saved(() => ad.click('.card:has-text("タブの表示と並び順") .save-bar button'));
  await guest.goto(url);
  check("タブの表示と並び順を変えられる", (await guest.locator(".tabs a").allTextContents()).join() === "開催概要,参加者,資料・リンク,会場案内", (await guest.locator(".tabs a").allTextContents()).join());
  check("非表示のタブは、URLを直接開いても見えない", (await status("/chat")) === 404 && (await status("/chat/feed")) === 404);
  await ad.check('.rows li:has-text("チャット") input');
  await saved(() => ad.click('.card:has-text("タブの表示と並び順") .save-bar button'));

  section("参加者とチャットの管理");
  await guest.goto(`${url}/me?from=chat`);
  await guest.fill("#nickname", "ゲスト");
  await guest.click('.seg label:has-text("自分の画像")');
  await guest.setInputFiles('input[type="file"]', { name: "p.png", mimeType: "image/png", buffer: await sharp({ create: { width: 300, height: 300, channels: 3, background: "#cc33aa" } }).png().toBuffer() });
  await guest.waitForSelector(".profile-preview img[src^='blob:']");
  await guest.click("button:has-text('登録する')");
  await guest.waitForURL("**/chat");
  for (const t of ["よい投稿", "困る投稿"]) {
    await guest.fill(".composer textarea", t);
    await guest.click(".composer-send");
    await guest.waitForSelector(`.chat-body:has-text("${t}")`);
  }
  await ad.goto(`${base}/chat`);
  await saved(() => ad.click('.rows li:has-text("困る投稿") >> text=非表示にする'));
  await guest.waitForSelector('.chat-body:has-text("困る投稿")', { state: "detached", timeout: 9000 });
  check("不適切な投稿を非表示にすると、開いている画面からも消える", await guest.isVisible('.chat-body:has-text("よい投稿")'));

  await guest.goto(`${url}/participants`);
  const icon = APP + (await guest.getAttribute(".people img.avatar", "src"));
  await ad.goto(`${base}/participants`);
  await ad.click(".rows li >> text=編集");
  await ad.fill(".sub-form input:not([type=checkbox])", "ゲストさん");
  await ad.check('.check:has-text("画像を非表示") input');
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  await guest.reload();
  check("プロフィールを直し、画像だけを非表示にできる", (await guest.textContent(".people h3")).startsWith("ゲストさん") && (await guest.locator(".people img").count()) === 0 && (await guest.request.get(icon)).status() === 404);
  await ad.click(".rows li >> text=編集");
  await ad.check('.check:has-text("この人を非表示") input');
  await saved(() => ad.click('.sub-form button[type="submit"]'));
  const visitor = await person(browser);
  await visitor.goto(`${url}/participants`);
  const listed = await visitor.locator(".people li").count();
  await visitor.goto(`${url}/chat`);
  check("参加者を非表示にすると、一覧とチャットから消える", listed === 0 && (await visitor.locator(".chat-msg").count()) === 0);
  await guest.goto(`${url}/chat`);
  check("非表示にされた人は投稿できない", (await guest.locator(".composer").count()) === 0);
  await ad.click(".rows li >> text=編集");
  await saved(() => ad.click("text=この人の登録を削除する"));
  check("参加者を削除できる", (await rest("GET", `evp_participants?event_id=eq.${eventId}`)).length === 0);

  section("管理者以外の操作");
  await ad.goto(base);
  const [request] = await Promise.all([
    ad.waitForRequest((r) => r.method() === "POST" && r.url() === base),
    ad.click("text=非公開にする"),
  ]);
  await ad.waitForSelector('.state[data-on="false"]');
  check("非公開にすると、参加者は開けなくなる", (await status("/overview")) === 404 && (await guest.request.get(APP + file)).status() === 404);
  // 管理者の「非公開にする」の通信を写し取り、内容を変えて送り直す。Cookie があれば効き、なければ効かないことを見る
  const { cookie, ...headers } = await request.allHeaders();
  const replay = async (value, extra) => {
    const plain = Object.fromEntries(Object.entries({ ...headers, ...extra }).filter(([k]) => !k.startsWith(":") && k !== "content-length"));
    await fetch(base, { method: "POST", headers: plain, body: request.postData().replace("false", value), redirect: "manual" });
    return (await rest("GET", `evp_events?id=eq.${eventId}&select=published`))[0].published;
  };
  check("（対照）管理者の Cookie があれば、写した通信は効く", (await replay("true", { cookie })) === true);
  check("ログインしていない人の操作は、同じ通信をまねても効かない", (await replay("false", {})) === true);
  for (const path of ["/admin", base.replace(APP, ""), `${base.replace(APP, "")}/chat`]) {
    const res = await fetch(APP + path, { redirect: "manual" });
    const body = await res.text();
    check(`ログインしていないと管理画面は見えない：${path.replace(eventId, "…")}`, !body.includes("管理テスト") && (res.headers.get("location") ?? body).includes("/admin/login"));
  }
  await ad.goto(`${APP}/admin`);
  await ad.click("text=ログアウト");
  await ad.waitForURL("**/admin/login");
  await ad.goto(base);
  check("ログアウトできる", ad.url() === `${APP}/admin/login`);
  await rest("DELETE", `evp_events?id=eq.${eventId}`);
});
