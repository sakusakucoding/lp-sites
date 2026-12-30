import { test } from "node:test";
import assert from "node:assert/strict";
import { validEatenOn, cleanItems, defaultSlot, estimateKcal, jstToday, parseEstimate, SAVED_COOKIE, savedDayFrom, savedMessage, sumItems, targetGrams } from "../src/lib/model.ts";

test("目安カロリー", () => {
  // 30歳・160cm・55kg の女性：基礎代謝 1239 × 1.75
  assert.equal(estimateKcal({ sex: "female", height_cm: 160, weight_kg: 55, age: 30, activity: "mid" }), 2170);
  // 40歳・170cm・70kg の男性：基礎代謝 1567.5 × 1.5
  assert.equal(estimateKcal({ sex: "male", height_cm: 170, weight_kg: 70, age: 40, activity: "low" }), 2350);
});

test("目標グラム", () => {
  assert.deepEqual(targetGrams({ target_kcal: 2000, ratio_p: 15, ratio_f: 25, ratio_c: 60 }), { p: 75, f: 56, c: 300 });
});

test("日付と区分は日本時間", () => {
  assert.equal(jstToday(new Date("2026-12-15T15:00:00Z")), "2026-12-16");
  assert.equal(jstToday(new Date("2026-12-15T14:59:00Z")), "2026-12-15");
  assert.equal(defaultSlot(new Date("2026-12-15T23:00:00Z")), "breakfast");
  assert.equal(defaultSlot(new Date("2026-12-16T10:00:00Z")), "dinner");
});

test("料理の一覧をそろえる", () => {
  const items = cleanItems([
    { name: " ごはん ", amount: "1杯", kcal: "234", p: -1, f: "x", c: 55.74 },
    { name: "", kcal: 100 },
    null,
  ]);
  assert.deepEqual(items, [{ name: "ごはん", amount: "1杯", kcal: 234, p: 0, f: 0, c: 55.7 }]);
  assert.deepEqual(sumItems([...items, ...items]), { kcal: 468, p: 0, f: 0, c: 111.4 });
});

test("AI の返事", () => {
  const e = parseEstimate('```json\n{"items":[{"name":"豚汁","amount":"1杯","kcal":180,"p":9,"f":9,"c":14}],"comment":"いいね"}\n```');
  assert.equal(e.items.length, 1);
  assert.equal(e.comment, "いいね");
  assert.equal(e.note, "");
  assert.throws(() => parseEstimate("すみません"));
});

test("食事日：入力開始日を保ち、不正な日付は通さない", () => {
  // 日本時間 23:59 に始めて 0:01 に保存しても、開始時に決めた日付はそのまま
  const start = jstToday(new Date("2026-12-24T14:59:00Z")); // JST 23:59
  const later = jstToday(new Date("2026-12-24T15:01:00Z")); // JST 翌0:01
  assert.equal(start, "2026-12-24");
  assert.equal(later, "2026-12-25");
  assert.equal(validEatenOn(start, later), "2026-12-24");
  assert.equal(validEatenOn("2026-12-25", later), "2026-12-25"); // 翌日を選び直せる
  for (const bad of ["2026-02-30", "2026-13-01", "26-12-24", "2026-12-24T00:00", "", null, 20261224, "2024-12-01", "2027-01-30"]) {
    assert.equal(validEatenOn(bad, later), null, String(bad));
  }
});

test("保存のお知らせ：Cookie に正しい食事日があるときだけ出す", () => {
  const today = "2026-12-25";
  assert.equal(savedDayFrom(`a=1; ${SAVED_COOKIE}=2026-12-20; b=2`, today), "2026-12-20");
  for (const none of ["", "a=1", `${SAVED_COOKIE}=`, `x${SAVED_COOKIE}=2026-12-20`, `${SAVED_COOKIE}=2026-02-30`, `${SAVED_COOKIE}=<b>`]) {
    assert.equal(savedDayFrom(none, today), null, none);
  }
});

test("保存のお知らせ：実際の食事日を示し、今日の集計と区別する", () => {
  assert.equal(savedMessage("2026-12-25", "2026-12-25"), "12月25日の食事として保存しました。");
  // 過去の日を選んだときも、入力中に0時をまたいだときも同じ
  assert.equal(savedMessage("2026-12-24", "2026-12-25"), "12月24日の食事として保存しました。下の集計は今日（12月25日）の分です。");
  // 年が違えば年も出す
  assert.equal(savedMessage("2026-12-31", "2027-01-01"), "2026年12月31日の食事として保存しました。下の集計は今日（1月1日）の分です。");
});
