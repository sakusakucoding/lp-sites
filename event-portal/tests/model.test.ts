import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COLORS, formatPeriod, fromLocalInput, httpUrl, InputError, len, normalizeCode, parseBlocks, parseProfile,
  parseSchedule, splitLinks, tabPath, text, toLocalInput,
} from "../src/lib/model.ts";

test("イベントIDは、全角・大文字・空白を直してから形を確かめる", () => {
  assert.equal(normalizeCode(" ＡＢＣ－２０２７ "), "abc-2027");
  assert.equal(normalizeCode("abcd‐ef"), "abcd-ef");
  for (const bad of ["", "abc", "-abcd", "abcd-", "あいうえ", "ab_cd", "a".repeat(33), "ab/../cd", null]) assert.equal(normalizeCode(bad), null, String(bad));
  assert.equal(normalizeCode("a".repeat(32))?.length, 32);
});

test("リンクは http(s) だけを通す", () => {
  assert.equal(httpUrl(" https://example.com/a?b=1 "), "https://example.com/a?b=1");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//example.com", "example.com", "https://", "", undefined]) assert.equal(httpUrl(bad), null, String(bad));
});

test("自己紹介は140文字まで。絵文字も1文字と数える", () => {
  assert.equal(parseProfile({ nickname: " は な ", bio: "🐳".repeat(140) }).nickname, "は な");
  assert.throws(() => parseProfile({ nickname: "a", bio: "🐳".repeat(141) }), InputError);
  assert.throws(() => parseProfile({ nickname: "　", bio: "" }), InputError);
  assert.throws(() => parseProfile({ nickname: "あ".repeat(21), bio: "" }), InputError);
  assert.equal(len("🐳a"), 2);
});

test("見た目をごまかす制御文字を取り除く", () => {
  assert.equal(parseProfile({ nickname: "運営\u202e\u200f", bio: "" }).nickname, "運営");
  assert.equal(text("a\r\nb\u0000\n\n\n\n\nc"), "a\nb\n\n\nc");
});

test("文章の中のURLだけをリンクにし、句読点や閉じかっこは含めない", () => {
  assert.deepEqual(splitLinks("見て https://example.com/a。次"), [{ text: "見て " }, { text: "https://example.com/a", url: "https://example.com/a" }, { text: "。次" }]);
  assert.equal(splitLinks("（https://example.com/x）")[1].text, "https://example.com/x");
  assert.equal(splitLinks("(https://example.com/x).")[1].text, "https://example.com/x");
  assert.deepEqual(splitLinks("javascript:alert(1)"), [{ text: "javascript:alert(1)" }]);
});

test("開催日時は日本時間で扱う", () => {
  const start = fromLocalInput("2027-01-24T00:30");
  assert.equal(start, "2027-01-23T15:30:00.000Z");
  assert.equal(toLocalInput(start), "2027-01-24T00:30");
  assert.equal(formatPeriod(start, fromLocalInput("2027-01-24T17:00")), "2027年1月24日(日) 0:30〜17:00");
  assert.equal(formatPeriod(start, fromLocalInput("2027-01-25T17:00")), "2027年1月24日(日) 0:30〜2027年1月25日(月) 17:00");
  assert.equal(formatPeriod(start, null), "2027年1月24日(日) 0:30〜");
  assert.throws(() => fromLocalInput("2027-13-40T99:99"), InputError);
});

test("独自ページは、空の部品を捨て、危ないリンクと知らない部品を通さない", () => {
  const id = "3f0f6a7e-1111-4111-8111-111111111111";
  assert.deepEqual(
    parseBlocks([{ type: "heading", text: " 見出し " }, { type: "text", text: "" }, { type: "image", fileId: "x" }, { type: "image", fileId: id, alt: "図", extra: 1 }, { type: "html", text: "<script>" }, { type: "link", url: "", label: "" }, null]),
    [{ type: "heading", text: "見出し" }, { type: "image", fileId: id, alt: "図" }],
  );
  assert.throws(() => parseBlocks([{ type: "link", url: "javascript:alert(1)", label: "x" }]), InputError);
  assert.throws(() => parseBlocks(Array.from({ length: 61 }, () => ({ type: "heading", text: "x" }))), InputError);
});

test("スケジュールは空の行を捨てる", () => {
  assert.deepEqual(parseSchedule([{ time: "", title: "", note: "" }, { time: "13:00", title: "受付" }]), [{ time: "13:00", title: "受付", note: "" }]);
  assert.throws(() => parseSchedule([{ time: "x".repeat(21), title: "" }]), InputError);
});

test("名札の文字と、アイコンの細部が読める明るさの差になっている", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  assert.equal(COLORS.length, 9);
  for (const c of COLORS) {
    assert.ok(contrast(c.ink, "#ffffff") >= 10, `${c.name}: 名札の文字`);
    assert.ok(contrast(c.ink, c.main) >= 3, `${c.name}: 細部 ${contrast(c.ink, c.main).toFixed(1)}`);
  }
});

test("タブのURL", () => {
  assert.equal(tabPath({ id: "x", kind: "chat" }), "chat");
  assert.equal(tabPath({ id: "x", kind: "custom" }), "p/x");
});
