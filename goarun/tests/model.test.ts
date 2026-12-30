import { test } from "node:test";
import assert from "node:assert/strict";
import { updatedOne, cleanRun, coachContext, formatDuration, formatPace, jstToday, monthGrid, parseDuration, parseShot, shiftMonth, weekStart } from "../src/lib/model.ts";

test("時間とペース", () => {
  assert.equal(parseDuration("32:10"), 1930);
  assert.equal(parseDuration("1:05:00"), 3900);
  assert.equal(parseDuration("45"), 2700);
  assert.equal(parseDuration("31:02.4"), 1862);
  for (const bad of ["", "abc", "1:99", "0", "1:2:3:4"]) assert.equal(parseDuration(bad), null, bad);
  assert.equal(formatDuration(1930), "32:10");
  assert.equal(formatDuration(3905), "1:05:05");
  assert.equal(formatPace(1800, 5), `6'00"/km`);
  assert.equal(formatPace(1799, 5), `6'00"/km`);
  assert.equal(formatPace(0, 5), "-");
});

test("日付は日本時間、週は月曜始まり", () => {
  assert.equal(jstToday(new Date("2026-12-15T15:00:00Z")), "2026-12-16");
  assert.equal(weekStart("2026-12-16"), "2026-12-14");
  assert.equal(weekStart("2026-12-14"), "2026-12-14");
  assert.equal(weekStart("2026-12-20"), "2026-12-14");
  const grid = monthGrid("2026-12");
  assert.deepEqual(grid[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.equal(grid.flat().filter(Boolean).length, 31);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
});

test("記録の入力を確かめる", () => {
  const ok = { ran_on: "2026-12-16", distance_km: "5.004", duration: "30:00", avg_hr: "", effort: "6", kind: "jog", memo: " 快調 " };
  assert.deepEqual(cleanRun(ok, "2026-12-16"), {
    run: { ran_on: "2026-12-16", started_at: null, distance_km: 5, duration_sec: 1800, avg_hr: null, kind: "jog", effort: 6, memo: "快調" },
  });
  for (const bad of [{ ran_on: "2026-12-17" }, { ran_on: "2026-02-30" }, { distance_km: "0" }, { duration: "" }, { avg_hr: "999" }, { effort: "11" }]) {
    assert.ok("error" in cleanRun({ ...ok, ...bad }, "2026-12-16"), JSON.stringify(bad));
  }
});

test("スクショの返事", () => {
  const d = parseShot('```json\n{"is_run":true,"date":"2026-12-15","start_time":"06:12","distance_km":10.02,"duration":"1:00:30","avg_hr":0}\n```', "2026-12-16");
  assert.deepEqual(d, { ran_on: "2026-12-15", started_at: "06:12", distance_km: "10.02", duration: "1:00:30", avg_hr: "", kind: "jog", effort: "", memo: "" });
  // 先の日付は読み違いとして空にする
  assert.equal(parseShot('{"is_run":true,"date":"2027-01-01"}', "2026-12-16")?.ran_on, "");
  assert.equal(parseShot('{"is_run":false}', "2026-12-16"), null);
});

test("コーチに渡す前提", () => {
  const text = coachContext("2026-12-16", { birth_year: 1986, history: "1年", run_days: [1, 3], best: "" }, [
    { id: "x", ran_on: "2026-12-15", started_at: null, distance_km: 5, duration_sec: 1800, avg_hr: 150, kind: "jog", effort: 4, memo: "膝に違和感", source: "manual" },
  ], []);
  assert.match(text, /40歳前後/);
  assert.match(text, /走れる曜日: 火木/);
  assert.match(text, /2026-12-15\(火\) ジョグ 5km 30:00 6'00"\/km 心拍150 きつさ4\/10 メモ: 膝に違和感/);
  assert.ok(!text.includes("x "));
});

test("更新の成否は、ちょうど1件が更新できたときだけ成功", () => {
  assert.equal(updatedOne([{ id: "a" }]), true);
  for (const bad of [[], null, undefined, [{ id: "a" }, { id: "b" }], {}]) assert.equal(updatedOne(bad), false);
});
