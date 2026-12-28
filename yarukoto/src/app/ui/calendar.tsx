"use client";

import { addMonths, achieved, bonusDate, catsOf, EMPTY_PIGGY, jstToday, appliedCategories, CAT_KID, CAT_NAME, daysInMonth, doneCategories, gameOK, weekday, dayOff, streak } from "@/lib/model";
import { approveAllAction } from "@/app/actions";
import { useApp } from "./ctx";
import { Hanamaru } from "./hanamaru";
import { Icon } from "./icons";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** 今日の様子：ゲームの状況と、あと何をがんばればよいかのひとこと */
function Hello({ onOpenInbox }: { onOpenInbox: () => void }) {
  const { snap, person, all, kid, today, setOverlay, act } = useApp();
  const little = person.kind === "simple"; // ポイントなしの子ども（貯金箱）
  const cats = catsOf(person.kind);
  const ok = achieved(snap.results, today);
  const off = dayOff(snap.daysOff, today)?.status === "approved";
  const game = gameOK(snap.results, snap.daysOff, today);
  const done = doneCategories(snap.checks, today);
  const wait = appliedCategories(snap.checks, today);
  const todo = cats.filter((c) => !done.has(c) && !wait.has(c));
  const pending = snap.checks.filter((c) => c.status === "applied");
  const names = (cs: typeof todo) => cs.map((c) => `「${kid ? CAT_KID[c] : CAT_NAME[c]}」`).join("");
  // まとめて承認できるのは親のやることだけ（子どもが足した項目は1件ずつポイントを決める）
  const kidAdded = new Set(snap.tasks.filter((t) => t.added_role === "child").map((t) => t.id));
  const bulk = pending.filter((c) => !kidAdded.has(c.task_id));

  // その日だけの獲得ポイント（承認済み）と、承認待ちの分
  const sum = (st: string) => snap.checks.filter((c) => c.date === today && c.status === st).reduce((n, c) => n + c.points, 0);
  const bonusToday = snap.bonus.filter((b) => b.finished_at && jstToday(new Date(b.finished_at)) === today).reduce((n, b) => n + b.points, 0);
  const earned = sum("approved") + bonusToday;
  // ポイントなしの子どものゲームは、スマホを持たないので、親のスマホからも遊べる
  const bonus = kid || little ? bonusDate(snap.results, snap.bonus, today) : null;
  const piggy = (all.piggy[person.id] ?? EMPTY_PIGGY).balance;
  const waiting = sum("applied");

  const big = ok
    ? little ? `今日は花丸！貯金箱に${person.daily_yen}円入ったよ` : "今日は花丸！よくがんばったね"
    : off ? (kid ? "今日は有給でお休み！ゆっくりしてね" : "今日は有給でお休みです")
    : todo.length === cats.length
      ? "今日のやることを始めよう！"
      : todo.length
        ? `今日はあと${names(todo)}をがんばろう！`
        : kid ? "あとはおうちの人のOKを待とう" : "あとは承認すると花丸です";

  return (
    <section className={`card hello ${ok ? "ok" : ""}`}>
      <p className="big">{big}</p>
      {little ? (
        <div className="row" style={{ marginTop: 6 }}>
          <span className="pass"><Icon name="coin" />貯金箱 {piggy}円</span>
        </div>
      ) : (
        <div className="row" style={{ marginTop: 6 }}>
          <span className={`pass ${game ? "" : "off"}`}><Icon name="game" />{game ? "今日はゲームOK" : "今日はゲームはお休みだよ"}</span>
          <span className={`pass ${earned ? "" : "off"}`}><Icon name="coin" />今日の獲得 {earned}pt</span>
          {waiting > 0 && <span className="pass off">{kid ? "申請中" : "承認待ち"} {waiting}pt</span>}
        </div>
      )}
      <div className="row">
        {bonus && <button className="btn sm bonus-btn" onClick={() => setOverlay({ type: "bonus", date: bonus, kidId: person.id })}><Icon name="game" />ボーナスゲーム</button>}
        <button className="btn ghost sm" onClick={() => setOverlay({ type: "day", date: today })}>今日を開く</button>
        {!kid && pending.length > 0 && (
          <>
            {bulk.length > 0 && <button className="btn sm" onClick={() => act(() => approveAllAction(snap.month, null), { ok: "まとめて承認しました" })}>{bulk.length}件をまとめて承認</button>}
            <button className="btn ghost sm" onClick={onOpenInbox}>承認待ち {pending.length}件</button>
          </>
        )}
      </div>
    </section>
  );
}

function Cell({ date }: { date: string }) {
  const { snap, today, setOverlay } = useApp();
  const fut = date > today;
  const ok = achieved(snap.results, date);
  const off = dayOff(snap.daysOff, date);
  const msg = snap.commentDays.includes(date);
  const d = Number(date.slice(8));
  const label = `${d}日${ok ? " 花丸" : ""}${off ? (off.status === "approved" ? " 有給" : " 有給を申請中") : ""}${msg ? " チャットあり" : ""}`;
  return (
    <button className={`c ${date === today ? "now" : ""} ${fut ? "fut" : ""} ${ok ? "ok" : ""} ${off && !ok ? "lv" : ""}`} aria-label={label} onClick={() => setOverlay({ type: "day", date })}>
      <b>{d}</b>
      {ok && <Hanamaru />}
      {off && !ok && <span className={`leave ${off.status}`}>{off.status === "approved" ? "有給" : "申請中"}</span>}
      {msg && <i className="msg" />}
    </button>
  );
}

export function CalendarView({ onOpenInbox }: { onOpenInbox: () => void }) {
  const { snap, person, all, kid, today, setMonth } = useApp();
  const little = person.kind === "simple";
  const [y, m] = snap.month.split("-").map(Number);
  const first = `${snap.month}-01`;
  const off = (weekday(first) + 6) % 7;
  const days = Array.from({ length: daysInMonth(snap.month) }, (_, i) => `${snap.month}-${String(i + 1).padStart(2, "0")}`);
  const monthOk = snap.results.filter((r) => r.date.startsWith(snap.month)).length;
  return (
    <>
      <Hello onOpenInbox={onOpenInbox} />
      <section className="card">
        <div className="mh">
          <button className="nav" aria-label="まえの月" onClick={() => setMonth(addMonths(snap.month, -1))}>‹</button>
          <h2>{`${y}年 ${m}月`}</h2>
          <button className="nav" aria-label="つぎの月" onClick={() => setMonth(addMonths(snap.month, 1))}>›</button>
        </div>
        <div className="grid">
          {ORDER.map((w) => <i key={w} className={`w${w}`}>{WDK[w]}</i>)}
          {Array.from({ length: off }, (_, i) => <span key={`e${i}`} />)}
          {days.map((d) => <Cell key={d} date={d} />)}
        </div>
        <div className="legend">
          <span><Hanamaru />花丸</span>
          {!little && <span><i className="leave approved">有給</i>お休み</span>}
          <span><i className="sw" style={{ background: "var(--sky)", borderRadius: "50%", width: 12, height: 12 }} />チャット</span>
        </div>
        {snap.month !== today.slice(0, 7) && (
          <div className="row" style={{ marginTop: 10 }}><button className="btn ghost sm" onClick={() => setMonth(today.slice(0, 7))}>今月にもどる</button></div>
        )}
      </section>
      <section className="stats">
        <div className="stat"><b>{monthOk}<small>日</small></b><span>{kid ? "今月の花丸" : "この月の花丸"}</span></div>
        <div className="stat"><b>{streak(snap.results, snap.daysOff, today)}<small>日</small></b><span>連続</span></div>
        {little
          ? <div className="stat"><b>{(all.piggy[person.id] ?? EMPTY_PIGGY).balance}<small>円</small></b><span>貯金箱</span></div>
          : <div className="stat"><b>{snap.points.balance}<small>pt</small></b><span>{kid ? "使えるポイント" : "確定ポイント"}</span></div>}
      </section>
    </>
  );
}
