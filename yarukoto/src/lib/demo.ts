// 見た目を確かめるための見本データ（/demo と、Supabase 未接続の開発サーバーで使う）
import { addDays, jstToday, weekday, type Check, type Comment, type Role, type Snapshot, type Task } from "./model";

export function demoSnapshot(role: Role): Snapshot {
  const today = jstToday();
  const all = [0, 1, 2, 3, 4, 5, 6];
  const T = (id: string, name: string, category: Task["category"], points: number, weekdays = all, sort = 0): Task =>
    ({ id, name, category, points, weekdays, only_date: null, added_role: "parent", archived: false, sort });
  const tasks: Task[] = [
    T("t1", "食器洗い", "help", 15, all, 0), T("t2", "洗濯物たたみ", "help", 10, [1, 3, 5], 1), T("t3", "掃除", "help", 10, [6], 2),
    T("t4", "食事の準備", "help", 10, [0, 6], 3), T("t5", "金魚の餌やり", "help", 1, all, 4),
    T("t6", "子ども新聞", "learn", 10, [1, 3, 5], 5), T("t7", "ドリル", "learn", 10, [1, 2, 3, 4, 5], 6),
    T("t8", "ドラム", "try", 10, [2, 6], 7), T("t9", "アトリエ", "try", 10, [4], 8), T("t10", "朗読", "try", 10, [0, 1, 3, 5], 9),
    { id: "t11", name: "玄関そうじ", category: "help", points: 0, weekdays: [], only_date: today, added_role: "child", archived: false, sort: 10 },
  ];
  const checks: Check[] = [];
  const results: Snapshot["results"] = [];
  for (let k = 20; k >= 1; k--) {
    const d = addDays(today, -k);
    if (k % 6 === 0) continue;
    const w = weekday(d);
    for (const t of tasks) if (!t.only_date && t.weekdays.includes(w)) checks.push({ task_id: t.id, date: d, category: t.category, points: t.points, status: k <= 1 ? "applied" : "approved", checked_at: d });
    results.push({ date: d, manual: false, achieved_at: d });
  }
  checks.push({ task_id: "t1", date: today, category: "help", points: 15, status: "applied", checked_at: today });
  checks.push({ task_id: "t11", date: today, category: "help", points: 0, status: "applied", checked_at: today });
  checks.push({ task_id: "t7", date: today, category: "learn", points: 10, status: "approved", checked_at: today });
  return {
    me: { user_id: "demo", email: "demo@example.com", role, display_name: role === "parent" ? "おとうさん" : "ミサキ", family_id: "f", family_name: "見本の家", has_pin: true, parent_unlocked_until: null, today },
    month: today.slice(0, 7),
    tasks,
    checks,
    results,
    bonus: [],
    commentDays: [today, addDays(today, -2)],
    rewards: [
      { id: "r2", name: "有給申請権", cost: 50, note: "お手伝い1回免除", sort: 1 },
      { id: "r3", name: "夕食メニュー決定権", cost: 50, note: null, sort: 2 },
      { id: "r4", name: "お出かけ先リクエスト権", cost: 100, note: null, sort: 3 },
      { id: "r1", name: "翌月のおこづかい（1,000円分）", cost: 1000, note: null, sort: 0 },
    ],
    redemptions: [
      { id: "x1", reward_id: "r3", reward_name: "夕食メニュー決定権", cost: 50, status: "requested", requested_by: "demo", requested_at: new Date().toISOString(), decided_at: null },
      { id: "x2", reward_id: "r2", reward_name: "有給申請権", cost: 50, status: "approved", requested_by: "demo", requested_at: new Date(Date.now() - 6e8).toISOString(), decided_at: null },
    ],
    points: { earned: 742, pending: 25, spent: 50, reserved: 50, balance: 692, available: 642 },
    members: [
      { email: "papa@example.com", role: "parent", display_name: "おとうさん" },
      { email: "kid@example.com", role: "child", display_name: "むすめ" },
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
