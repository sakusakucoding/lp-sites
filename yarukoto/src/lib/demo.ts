// 見た目を確かめるための見本データ（/demo と、Supabase 未接続の開発サーバーで使う）
import { addDays, jstToday, weekday, type Check, type Comment, type Kid, type Role, type Snapshot, type Task } from "./model";

export function demoSnapshot(role: Role): Snapshot {
  const today = jstToday();
  const all = [0, 1, 2, 3, 4, 5, 6];
  const kids: Kid[] = [
    { id: "k1", name: "ミサキ", kind: "points", daily_yen: 0, sort: 0 },
    { id: "k2", name: "たろう", kind: "simple", daily_yen: 10, sort: 1 },
  ];
  const T = (id: string, name: string, category: Task["category"], points: number, weekdays = all, sort = 0, kid_id = "k1"): Task =>
    ({ id, kid_id, name, category, points, weekdays, only_date: null, added_role: "parent", archived: false, sort });
  const tasks: Task[] = [
    T("t1", "食器洗い", "help", 15, all, 0), T("t2", "洗濯物たたみ", "help", 10, [1, 3, 5], 1), T("t3", "掃除", "help", 10, [6], 2),
    T("t4", "食事の準備", "help", 10, [0, 6], 3), T("t5", "金魚の餌やり", "help", 1, all, 4),
    T("t6", "子ども新聞", "learn", 10, [1, 3, 5], 5), T("t7", "ドリル", "learn", 10, [1, 2, 3, 4, 5], 6),
    T("t8", "ドラム", "try", 10, [2, 6], 7), T("t9", "アトリエ", "try", 10, [4], 8), T("t10", "朗読", "try", 10, [0, 1, 3, 5], 9),
    T("b1", "保育園の準備片付け", "help", 0, all, 0, "k2"), T("b2", "遊んだもののお片付け", "help", 0, all, 1, "k2"),
    T("b3", "ひらがな・カタカナの書き", "try", 0, all, 2, "k2"),
    { id: "t11", kid_id: "k1", name: "玄関そうじ", category: "help", points: 0, weekdays: [], only_date: today, added_role: "child", archived: false, sort: 10 },
  ];
  const checks: Check[] = [];
  const results: Snapshot["results"] = [];
  let littleDays = 0;
  for (let k = 20; k >= 1; k--) {
    const d = addDays(today, -k);
    if (k % 6 === 0) continue;
    const w = weekday(d);
    for (const t of tasks) if (!t.only_date && t.kid_id === "k1" && t.weekdays.includes(w)) checks.push({ task_id: t.id, kid_id: "k1", date: d, category: t.category, points: t.points, status: k <= 1 ? "applied" : "approved", checked_at: d });
    results.push({ kid_id: "k1", date: d, manual: false, achieved_at: d });
    // 弟は、おおよそ1日おきに花丸（昨日は承認待ち。花丸は承認で付くので、昨日の花丸は付いていない）
    if (k % 2 === 0) {
      for (const t of tasks) if (t.kid_id === "k2") checks.push({ task_id: t.id, kid_id: "k2", date: d, category: t.category, points: 0, status: "approved", checked_at: d });
      results.push({ kid_id: "k2", date: d, manual: false, achieved_at: d });
      littleDays++;
    }
  }
  checks.push({ task_id: "b1", kid_id: "k2", date: today, category: "help", points: 0, status: "applied", checked_at: today });
  checks.push({ task_id: "b3", kid_id: "k2", date: today, category: "try", points: 0, status: "approved", checked_at: today });
  checks.push({ task_id: "t1", kid_id: "k1", date: today, category: "help", points: 15, status: "applied", checked_at: today });
  checks.push({ task_id: "t11", kid_id: "k1", date: today, category: "help", points: 0, status: "applied", checked_at: today });
  checks.push({ task_id: "t7", kid_id: "k1", date: today, category: "learn", points: 10, status: "approved", checked_at: today });
  return {
    me: { user_id: "demo", email: "demo@example.com", role, display_name: role === "parent" ? "おとうさん" : "ミサキ", family_id: "f", family_name: "見本の家", has_pin: true, parent_unlocked_until: null, today },
    month: today.slice(0, 7),
    tasks,
    checks,
    results,
    bonus: [],
    commentDays: [today, addDays(today, -2)],
    rewards: [
      { id: "r2", name: "有給申請券", cost: 30, note: "1日お休み（花丸の連続は途切れない）", sort: 1, day_off: true },
      { id: "r3", name: "夕食メニュー決定権", cost: 50, note: null, sort: 2, day_off: false },
      { id: "r4", name: "お出かけ先リクエスト権", cost: 100, note: null, sort: 3, day_off: false },
      { id: "r1", name: "翌月のおこづかい（1,000円分）", cost: 1000, note: null, sort: 0, day_off: false },
    ],
    redemptions: [
      { id: "x1", reward_id: "r3", reward_name: "夕食メニュー決定権", cost: 50, status: "requested", requested_by: "demo", requested_at: new Date().toISOString(), decided_at: null, day_off_date: null },
      { id: "x3", reward_id: "r2", reward_name: "有給申請券", cost: 30, status: "requested", requested_by: "demo", requested_at: new Date().toISOString(), decided_at: null, day_off_date: addDays(today, 2) },
      { id: "x2", reward_id: "r2", reward_name: "有給申請券", cost: 30, status: "approved", requested_by: "demo", requested_at: new Date(Date.now() - 6e8).toISOString(), decided_at: null, day_off_date: addDays(today, -6) },
    ],
    daysOff: [
      { kid_id: "k1", date: addDays(today, -6), status: "approved" },
      { kid_id: "k1", date: addDays(today, 2), status: "requested" },
    ],
    points: { earned: 742, pending: 25, spent: 30, reserved: 80, balance: 712, available: 632 },
    members: [
      { email: "papa@example.com", role: "parent", display_name: "おとうさん" },
      { email: "kid@example.com", role: "child", display_name: "むすめ" },
    ],
    kids,
    piggy: {
      k1: { earned: 0, spent: 0, reserved: 0, balance: 0, available: 0 },
      k2: { earned: littleDays * 10, spent: 30, reserved: 20, balance: littleDays * 10 - 30, available: littleDays * 10 - 50 },
    },
    piggyReqs: [
      { id: "w1", kid_id: "k2", amount: 20, status: "requested", requested_by: "demo", requested_at: new Date().toISOString(), decided_at: null },
      { id: "w2", kid_id: "k2", amount: 30, status: "approved", requested_by: "demo", requested_at: new Date(Date.now() - 6e8).toISOString(), decided_at: null },
    ],
  };
}

/** デモのチャット（見本） */
export function demoComments(date: string, me: string): Comment[] {
  const today = jstToday();
  if (date === today) {
    return [
      { id: "c1", date, author_id: "p", author_name: "おとうさん", author_role: "parent", body: "今日はドラムの日だね。がんばって！", created_at: `${date}T07:30:00+09:00` },
      { id: "c2", date, author_id: me, author_name: "ミサキ", author_role: "child", body: "がんばる！ドリルおわったよ", created_at: `${date}T17:05:00+09:00` },
    ];
  }
  if (date === addDays(today, -2)) {
    return [{ id: "c3", date, author_id: "p", author_name: "おかあさん", author_role: "parent", body: "アトリエがあるので、学ぼうはお休みでOK", created_at: `${date}T08:00:00+09:00` }];
  }
  return [];
}
