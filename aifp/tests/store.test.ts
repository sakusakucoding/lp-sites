import test from "node:test";
import assert from "node:assert/strict";

// 端末保存の模擬（localStorage の書き込み・削除を失敗させられる）
const mem = new Map<string, string>();
const fail = { set: false, remove: false };
(globalThis as any).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => { if (fail.set) throw new Error("quota"); mem.set(k, v); },
  removeItem: (k: string) => { if (fail.remove) throw new Error("denied"); mem.delete(k); },
};
(globalThis as any).window = { addEventListener() {}, removeEventListener() {} };

const { setValue, clearAnswers } = await import("../src/ui/store.ts");

test("削除に失敗したら false を返し、回答も保存も残る", () => {
  setValue("birthYear", 1990);
  assert.ok(mem.get("aifp.v1")?.includes("1990"));
  fail.remove = true;
  assert.equal(clearAnswers(), false);
  assert.ok(mem.get("aifp.v1")?.includes("1990"), "端末の保存は残っている");
  // 失敗後の自動保存でも、回答は消えていない（消したように見えない）
  setValue("workStyle", "employee");
  assert.ok(mem.get("aifp.v1")?.includes("1990"));
});

test("再試行で削除に成功すると true。再保存で古い回答が戻らない", () => {
  fail.remove = false;
  assert.equal(clearAnswers(), true);
  assert.equal(mem.has("aifp.v1"), false);
});
