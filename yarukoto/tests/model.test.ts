import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays, addMonths, daysInMonth, isDate, jstToday, weekday, scheduled, dayTasks, meetsCondition, achieved, gameOK, bonusDate,
  isParentMode, forKid, streak, dayOff, catsOf, type Snapshot, type Task, type Check, type Me,
} from "../src/lib/model.ts";

test("日本時間の0時で日付が変わる（猶予なし）", () => {
  // 2026-12-08 23:59:59 JST = 14:59:59Z
  assert.equal(jstToday(new Date("2026-12-08T14:59:59Z")), "2026-12-08");
  // 2026-12-09 00:00:00 JST = 15:00:00Z
  assert.equal(jstToday(new Date("2026-12-08T15:00:00Z")), "2026-12-09");
  // UTC ではまだ前日でも日本ではもう翌日
  assert.equal(jstToday(new Date("2026-12-31T15:30:00Z")), "2027-01-01");
});

test("日付の計算", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(daysInMonth("2028-02"), 29);
  assert.equal(weekday("2026-12-08"), 2); // 火曜
  assert.ok(isDate("2026-02-28"));
  assert.ok(!isDate("2026-02-30"));
  assert.ok(!isDate("2026-2-3"));
});

const T = (id: string, category: Task["category"], weekdays: number[], only_date: string | null = null, archived = false): Task => ({
  id, kid_id: "k", name: id, category, points: 10, weekdays, only_date, added_role: "parent", archived, sort: 0,
});
const C = (task_id: string, date: string, category: Check["category"], status: Check["status"] = "applied"): Check => ({
  task_id, kid_id: "k", date, category, points: 10, status, checked_at: "",
});

test("予定：曜日・その日だけ・消したもの", () => {
  const tasks = [T("a", "help", [2]), T("b", "learn", [3]), T("c", "try", [], "2026-12-08"), T("d", "help", [2], null, true)];
  assert.deepEqual(scheduled(tasks, "2026-12-08").map((t) => t.id).sort(), ["a", "c"]);
  assert.deepEqual(scheduled(tasks, "2026-12-09").map((t) => t.id), ["b"]);
});

test("曜日を変えても、チェック済みの項目はその日のシートに残る", () => {
  const tasks = [T("a", "help", [3])]; // 火曜から水曜に変えた
  const checks = [C("a", "2026-12-08", "help")];
  assert.deepEqual(dayTasks(tasks, checks, "2026-12-08").map((t) => t.id), ["a"]);
});

test("花丸の条件：3つの種類それぞれ1つ以上が申請済み", () => {
  const d = "2026-12-08";
  assert.ok(!meetsCondition([C("a", d, "help"), C("b", d, "help"), C("c", d, "learn")], d));
  assert.ok(!meetsCondition([C("a", d, "help"), C("c", d, "learn"), C("e", d, "try", "approved")], d));
  assert.ok(meetsCondition([C("a", d, "help", "approved"), C("c", d, "learn", "approved"), C("e", d, "try", "approved")], d));
  assert.ok(!meetsCondition([C("a", d, "help"), C("c", d, "learn"), C("e", "2026-12-07", "try")], d));
});

test("ゲームOK：前の日に花丸が確定している", () => {
  const results = [{ kid_id: "k", date: "2026-12-07", manual: false, achieved_at: "" }];
  assert.ok(gameOK(results, [], "2026-12-08"));
  assert.ok(!gameOK(results, [], "2026-12-07"));
  assert.ok(achieved(results, "2026-12-07"));
});

test("親モード：親のアカウントか、PIN の切り替えが期限内", () => {
  const base: Me = { user_id: "u", email: "k@x", role: "child", display_name: "k", family_id: "f", family_name: "", has_pin: true, parent_unlocked_until: null, today: "2026-12-08" };
  assert.ok(isParentMode({ ...base, role: "parent" }));
  assert.ok(!isParentMode(base));
  const now = Date.parse("2026-12-08T00:00:00Z");
  assert.ok(isParentMode({ ...base, parent_unlocked_until: "2026-12-08T00:10:00Z" }, now));
  assert.ok(!isParentMode({ ...base, parent_unlocked_until: "2026-12-07T23:59:00Z" }, now));
});

test("花丸ボーナス：いちばん新しい遊べる日を返す。遊んだ日・3日より前は出ない", () => {
  const r = (date: string) => ({ kid_id: "k", date, manual: false, achieved_at: "" });
  const results = [r("2026-12-05"), r("2026-12-07"), r("2026-12-08")];
  assert.equal(bonusDate(results, [], "2026-12-08"), "2026-12-08");
  assert.equal(bonusDate(results, [{ kid_id: "k", date: "2026-12-08", points: 3, finished_at: "x" }], "2026-12-08"), "2026-12-07");
  assert.equal(bonusDate([r("2026-12-04")], [], "2026-12-08"), null); // 4日前は遊べない
  assert.equal(bonusDate([r("2026-12-05")], [], "2026-12-08"), "2026-12-05"); // 3日前までOK
  assert.equal(bonusDate([], [], "2026-12-08"), null);
});

test("子どもごとのページ：やること・チェック・花丸・ボーナスをその子の分だけにする", () => {
  const snap = {
    tasks: [{ ...T("a", "help", [1]), kid_id: "k1" }, { ...T("b", "help", [1]), kid_id: "k2" }],
    checks: [{ ...C("a", "2026-12-08", "help"), kid_id: "k1" }, { ...C("b", "2026-12-08", "help"), kid_id: "k2" }],
    results: [{ kid_id: "k2", date: "2026-12-08", manual: false, achieved_at: "" }],
    bonus: [{ kid_id: "k1", date: "2026-12-08", points: 3, finished_at: "x" }],
    daysOff: [{ kid_id: "k1", date: "2026-12-09", status: "approved" }],
  } as unknown as Snapshot;
  const k2 = forKid(snap, "k2");
  assert.deepEqual(k2.tasks.map((t) => t.id), ["b"]);
  assert.deepEqual(k2.checks.map((c) => c.task_id), ["b"]);
  assert.equal(k2.results.length, 1);
  assert.equal(k2.bonus.length, 0);
  assert.equal(k2.daysOff.length, 0);
  assert.equal(forKid(snap, "k1").results.length, 0);
});

test("ポイントなしの子どもは、家のお手伝いとやってみようの2種類", () => {
  assert.deepEqual(catsOf("simple"), ["help", "try"]);
  assert.deepEqual(catsOf("points"), ["help", "learn", "try"]);
});

test("有給の日は、連続日数を増やさず途切れさせもしない", () => {
  const R = (date: string) => ({ kid_id: "k", date, manual: false, achieved_at: date });
  const off = (date: string, status: "requested" | "approved") => ({ kid_id: "k", date, status });
  const results = ["2026-12-05", "2026-12-06", "2026-12-08"].map(R);
  assert.equal(streak(results, [], "2026-12-09"), 1);
  assert.equal(streak(results, [off("2026-12-07", "approved")], "2026-12-09"), 3);
  // 申請中のうちは休みではない
  assert.equal(streak(results, [off("2026-12-07", "requested")], "2026-12-09"), 1);
  // 今日が有給でも、昨日までの連続はそのまま
  assert.equal(streak(results, [off("2026-12-09", "approved")], "2026-12-09"), 1);
  // 花丸が1日もなければ0
  assert.equal(streak([], [off("2026-12-08", "approved")], "2026-12-09"), 0);
  assert.equal(dayOff([off("2026-12-07", "requested")], "2026-12-07")?.status, "requested");
  assert.equal(dayOff([], "2026-12-07"), undefined);
});

test("ゲームOK：承認済みの有給の翌日もOK。申請中はまだ", () => {
  const off = (status: "requested" | "approved") => [{ kid_id: "k", date: "2026-12-07", status }];
  assert.ok(gameOK([], off("approved"), "2026-12-08"));
  assert.ok(!gameOK([], off("requested"), "2026-12-08"));
  assert.ok(!gameOK([], off("approved"), "2026-12-07"));
});
