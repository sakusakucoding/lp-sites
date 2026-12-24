// 受入確認の共通部分。ローカルの Supabase（supabase start）と、run.sh が立てるサーバーを使う。
const { chromium } = require("playwright");
const { randomUUID } = require("node:crypto");
const { mkdirSync } = require("node:fs");

const { APP, SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, MAIL } = process.env;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(SUPABASE_URL ?? "")) throw new Error("ローカルの Supabase 以外では実行しません");
const SHOTS = `${__dirname}/shots`;
mkdirSync(SHOTS, { recursive: true });

let failed = 0;
function check(label, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "  ok " : "  NG "} ${label}${ok ? "" : `  ${detail}`}`);
}
const section = (s) => console.log(`\n${s}`);

/** secret キーで DB を直接読み書きする（準備と、結果の裏取りだけに使う） */
async function rest(method, path, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: SUPABASE_SECRET_KEY, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}
const newCode = (name) => `${name}-${randomUUID().slice(0, 8)}`;

async function person(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, locale: "ja-JP", timezoneId: "Asia/Tokyo", ...options });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  page.on("pageerror", (e) => check("画面のエラーがない", false, e.message));
  page.on("console", (m) => {
    // 404 などの応答は、わざと開いて確かめているので除く
    if (m.type() === "error" && !m.text().includes("Failed to load resource")) check("コンソールのエラーがない", false, m.text());
  });
  page.on("dialog", (d) => d.accept());
  return page;
}

async function main(work) {
  const browser = await chromium.launch();
  try {
    await work(browser);
  } catch (e) {
    check("途中で止まらない", false, e.stack?.slice(0, 900));
  }
  await browser.close();
  console.log(failed ? `\n${failed}件 失敗` : "\nすべて成功");
  process.exit(failed ? 1 : 0);
}

module.exports = { APP, MAIL, SUPABASE_URL, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, SHOTS, check, section, rest, newCode, person, main };
