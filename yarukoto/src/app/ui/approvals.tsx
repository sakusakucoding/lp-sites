"use client";

import { useState } from "react";
import { approveAction, approveAllAction, decideRequestAction, piggyDecideAction } from "@/app/actions";
import { CAT_NAME, md, weekday, type Check } from "@/lib/model";
import { useApp } from "./ctx";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];

/** 親：承認待ちのチェックと交換申請をまとめて見る */
export function ApprovalsView() {
  const { all: snap, act, setOverlay, setKid } = useApp(); // 承認は子ども全員の分をまとめて見る
  const pending = snap.checks.filter((c) => c.status === "applied").sort((a, b) => b.date.localeCompare(a.date) || a.checked_at.localeCompare(b.checked_at));
  const groups = [...new Set(pending.map((c) => `${c.kid_id}|${c.date}`))];
  // 子どもが足した項目は1件ずつポイントを決めるので、まとめて承認には含めない
  const kidAdded = new Set(snap.tasks.filter((t) => t.added_role === "child").map((t) => t.id));
  const bulk = pending.filter((c) => !kidAdded.has(c.task_id)).length;
  const requests = snap.redemptions.filter((r) => r.status === "requested");
  const piggyReqs = snap.piggyReqs.filter((r) => r.status === "requested");
  return (
    <>
      <section className="card">
        <div className="hd">
          <h2>承認待ちのチェック</h2>
          {bulk > 1 && <button className="btn sm" onClick={() => act(() => approveAllAction(snap.month, null), { ok: "まとめて承認しました" })}>{bulk === pending.length ? "すべて承認" : `${bulk}件をまとめて承認`}</button>}
        </div>
        <p className="sub">子どもたちのチェックは申請済み（仮）です。承認するとポイントが確定します（ポイントなしの子どもは、承認すると花丸の判定に入ります）。当日でも翌日以降でも承認できます。</p>
        {!pending.length && <p className="empty" style={{ marginTop: 12 }}>承認待ちはありません。</p>}
        {groups.map((g) => {
          const [kidId, d] = g.split("|");
          const k = snap.kids.find((x) => x.id === kidId);
          return (
            <div key={g} style={{ marginTop: 14 }}>
              <div className="hd">
                <h3 style={{ margin: 0 }}>{snap.kids.length > 1 && k ? `${k.name} ` : ""}{md(d)}（{WDK[weekday(d)]}）</h3>
                <button className="btn ghost sm" onClick={() => { setKid(kidId); setOverlay({ type: "day", date: d }); }}>この日をひらく</button>
              </div>
              <div className="inbox">
                {pending.filter((c) => c.kid_id === kidId && c.date === d).map((c) => <PendingRow key={c.task_id + c.date} c={c} />)}
              </div>
            </div>
          );
        })}
      </section>
      <section className="card">
        <h2>交換の申請</h2>
        {!requests.length && <p className="empty" style={{ marginTop: 8 }}>申請はありません。</p>}
        <div className="inbox" style={{ marginTop: 10 }}>
          {requests.map((r) => (
            <div key={r.id} className="irow">
              <span className="nm">{r.reward_name}</span><span className="badge pt">{r.cost}pt</span>{r.day_off_date && <span className="badge off">{md(r.day_off_date)}（{WDK[weekday(r.day_off_date)]}）に休む</span>}
              <div className="row">
                <button className="btn sm blue" disabled={snap.points.balance < r.cost} onClick={() => act(() => decideRequestAction(snap.month, r.id, true), { ok: `${r.cost}pt 使いました` })}>承認</button>
                <button className="btn sm ghost" onClick={() => act(() => decideRequestAction(snap.month, r.id, false))}>見送り</button>
              </div>
            </div>
          ))}
        </div>
        <p className="sub">確定ポイント {snap.points.balance}pt。承認するとその分が減ります。</p>
      </section>
      {snap.kids.some((k) => k.kind === "simple") && (
        <section className="card">
          <h2>貯金箱の払い戻し</h2>
          {!piggyReqs.length && <p className="empty" style={{ marginTop: 8 }}>申請はありません。</p>}
          <div className="inbox" style={{ marginTop: 10 }}>
            {piggyReqs.map((r) => {
              const k = snap.kids.find((x) => x.id === r.kid_id);
              const bal = snap.piggy[r.kid_id]?.balance ?? 0;
              return (
                <div key={r.id} className="irow">
                  <span className="nm">{k?.name}の貯金箱</span><span className="badge pt">{r.amount}円</span>
                  <div className="row">
                    <button className="btn sm blue" disabled={bal < r.amount} onClick={() => act(() => piggyDecideAction(snap.month, r.id, true), { ok: `${r.amount}円 払い出しました` })}>承認</button>
                    <button className="btn sm ghost" onClick={() => act(() => piggyDecideAction(snap.month, r.id, false))}>見送り</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}

function PendingRow({ c }: { c: Check }) {
  const { all: snap, act } = useApp();
  const t = snap.tasks.find((x) => x.id === c.task_id);
  const k = snap.kids.find((x) => x.id === c.kid_id);
  const little = k?.kind === "simple";
  const kidAdded = t?.added_role === "child";
  const [pts, setPts] = useState(String(kidAdded && c.points === 0 ? 10 : c.points));
  return (
    <div className={`irow ${c.category}`}>
      <span className="nm">{t?.name ?? "（消したやること）"}{kidAdded && <span className="badge" style={{ marginLeft: 6 }}>子どもが追加</span>}</span>
      <span className="d">{CAT_NAME[c.category]}</span>
      {little ? null : kidAdded ? (
        <input className="ptin" type="number" inputMode="numeric" min={0} max={1000} value={pts} aria-label="ポイント" onChange={(e) => setPts(e.target.value)} />
      ) : (
        <span className="badge pt">{c.points}pt</span>
      )}
      <button className="btn sm blue" onClick={() => act(() => approveAction(snap.month, c.task_id, c.date, kidAdded ? Number(pts) : null))}>承認</button>
    </div>
  );
}
