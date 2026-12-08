"use client";

import { addMonths, achieved, appliedCategories, CATS, CAT_KID, CAT_NAME, daysInMonth, dayTasks, doneCategories, gameOK, weekday, addDays, type Snapshot } from "@/lib/model";
import { approveAllAction } from "@/app/actions";
import { useApp } from "./ctx";
import { Hanamaru } from "./hanamaru";
import { Icon } from "./icons";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** 花丸の連続日数（今日がまだなら昨日から数える） */
function streak(snap: Snapshot, today: string) {
  let d = achieved(snap.results, today) ? today : addDays(today, -1);
  let n = 0;
  const set = new Set(snap.results.map((r) => r.date));
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

function Hello({ onOpenInbox }: { onOpenInbox: () => void }) {
  const { snap, kid, today, setOverlay, act } = useApp();
  const ok = achieved(snap.results, today);
  const game = gameOK(snap.results, today);
  const cats = doneCategories(snap.checks, today);
  const wait = appliedCategories(snap.checks, today);
  const left = CATS.filter((c) => !cats.has(c)).length;
  const pending = snap.checks.filter((c) => c.status === "applied");

  if (!kid) {
    return (
      <section className="card hello">
        <p className="big">{ok ? "今日は花丸がつきました" : `今日はあと ${left} 種類で花丸`}</p>
        <div className="row" style={{ marginTop: 4 }}>
          <span className={`pass ${game ? "" : "off"}`}><Icon name="game" />今日は{game ? "ゲームOK" : "ゲームなし"}</span>
          {ok && <span className="pass"><Icon name="game" />明日もゲームOK</span>}
        </div>
        <p className="sub" style={{ color: "inherit" }}>
          {pending.length ? `承認待ちのチェックが ${pending.length} 件（${pending.reduce((a, c) => a + c.points, 0)}pt）あります。` : "承認待ちはありません。"}
        </p>
        <div className="row">
          <button className="btn ghost sm" onClick={() => setOverlay({ type: "day", date: today })}>今日をひらく</button>
          {pending.length > 0 && (
            <>
              <button className="btn sm" onClick={() => act(() => approveAllAction(snap.month, null), { ok: "まとめて承認しました" })}>まとめて承認</button>
              <button className="btn ghost sm" onClick={onOpenInbox}>一覧で見る</button>
            </>
          )}
        </div>
      </section>
    );
  }

  const big = ok ? "今日は花丸！" : left === 3 ? "今日のやることを始めよう" : `あと${left}種類で花丸`;
  return (
    <section className={`card hello ${ok ? "ok" : ""}`}>
      <p className="big">{big}</p>
      <div className="need" aria-label="3つの種類から1つずつ">
        {CATS.map((c) => (
          <span key={c} className={`${c} ${cats.has(c) ? "on" : wait.has(c) ? "wait" : ""}`}><Icon name={cats.has(c) ? "check" : c} />{CAT_KID[c]}{!cats.has(c) && wait.has(c) && <small>OK待ち</small>}</span>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <span className={`pass ${game ? "" : "off"}`}><Icon name="game" />{game ? "今日はゲームOK" : "今日はゲームお休み"}</span>
        {ok && <span className="pass"><Icon name="game" />明日もゲームOK</span>}
      </div>
      <div className="row"><button className="btn ghost" onClick={() => setOverlay({ type: "day", date: today })}>今日を開く</button></div>
    </section>
  );
}

function Cell({ date }: { date: string }) {
  const { snap, today, setOverlay } = useApp();
  const fut = date > today;
  const ok = achieved(snap.results, date);
  const game = date <= addDays(today, 1) && gameOK(snap.results, date);
  const list = dayTasks(snap.tasks, snap.checks, date);
  const cats = new Set([...doneCategories(snap.checks, date), ...appliedCategories(snap.checks, date)]);
  const msg = snap.commentDays.includes(date);
  const pend = snap.checks.some((c) => c.date === date && c.status === "applied");
  const d = Number(date.slice(8));
  const label = `${d}日${ok ? " 花丸" : ""}${game ? " ゲームOK" : ""}${msg ? " チャットあり" : ""}${pend ? " 承認待ちあり" : ""}`;
  return (
    <button className={`c ${date === today ? "now" : ""} ${fut ? "fut" : ""} ${ok ? "ok" : ""}`} aria-label={label} onClick={() => setOverlay({ type: "day", date })}>
      <b>{d}</b>
      {ok ? <Hanamaru /> : !fut && list.length > 0 && cats.size > 0 ? <i className="ring" style={{ "--p": cats.size / 3 } as React.CSSProperties} /> : null}
      {game && <svg className="ic tic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><path d="M15.5 11.5h.01M17.5 13.5h.01" stroke-width="3"/>' }} />}
      {msg && <i className="msg" />}
      {pend && <i className="pend" />}
    </button>
  );
}

export function CalendarView({ onOpenInbox }: { onOpenInbox: () => void }) {
  const { snap, kid, today, setMonth } = useApp();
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
          <h2>{kid ? `${y}年 ${m}月` : `${y}年 ${m}月`}</h2>
          <button className="nav" aria-label="つぎの月" onClick={() => setMonth(addMonths(snap.month, 1))}>›</button>
        </div>
        <div className="grid">
          {ORDER.map((w) => <i key={w} className={`w${w}`}>{WDK[w]}</i>)}
          {Array.from({ length: off }, (_, i) => <span key={`e${i}`} />)}
          {days.map((d) => <Cell key={d} date={d} />)}
        </div>
        <div className="legend">
          <span><Hanamaru />花丸</span>
          <span><i className="sw" style={{ background: "conic-gradient(var(--mint) 240deg,transparent 0)", borderRadius: "50%" }} />途中</span>
          <span><Icon name="game" className="tk-i" />ゲームOK</span>
          <span><i className="sw" style={{ background: "var(--sky)", borderRadius: "50%", width: 12, height: 12 }} />チャット</span>
          <span><i className="sw" style={{ background: "var(--sun)", borderRadius: "50%", width: 12, height: 12 }} />{kid ? "確認待ち" : "承認待ち"}</span>
        </div>
        {snap.month !== today.slice(0, 7) && (
          <div className="row" style={{ marginTop: 10 }}><button className="btn ghost sm" onClick={() => setMonth(today.slice(0, 7))}>{kid ? "今月にもどる" : "今月にもどる"}</button></div>
        )}
      </section>
      <section className="stats">
        <div className="stat"><b>{monthOk}<small>日</small></b><span>{kid ? "今月の花丸" : "この月の花丸"}</span></div>
        <div className="stat"><b>{streak(snap, today)}<small>日</small></b><span>連続</span></div>
        <div className="stat"><b>{snap.points.balance}<small>pt</small></b><span>{kid ? "使えるポイント" : "確定ポイント"}</span></div>
      </section>
      {!kid && (
        <p className="sub h">花丸の条件：{CATS.map((c) => CAT_NAME[c]).join("・")}から1つずつ（計3つ以上）申請済みになったとき。一度ついた花丸と翌日のゲームOKは、あとでタスクが変わっても消えません。</p>
      )}
    </>
  );
}
