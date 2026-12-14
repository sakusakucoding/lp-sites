"use client";

import { useState } from "react";
import { archiveRewardAction, cancelRequestAction, decideRequestAction, requestRewardAction, saveRewardAction } from "@/app/actions";
import { md, weekday, type RedemptionStatus } from "@/lib/model";
import { useApp } from "./ctx";
import { Icon } from "./icons";
import { Piggy } from "./piggy";

const STATUS_KID: Record<RedemptionStatus, string> = { requested: "申請中", approved: "使った", rejected: "今回はなし", cancelled: "取り消し" };
const STATUS: Record<RedemptionStatus, string> = { requested: "申請中", approved: "承認（使用済み）", rejected: "見送り", cancelled: "取り下げ" };
const day = (iso: string) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" }).format(new Date(iso));

/** ポイントと交換メニュー（利用申請ページ） */
export function PointsView() {
  const { person } = useApp();
  return person.kind === "simple" ? <PiggyView /> : <PointsBody />;
}

/** ポイントなしの子ども：貯金箱。花丸の日ごとに入ったお金 */
function PiggyView() {
  const { snap, all, person, kid } = useApp();
  const WDK = ["日", "月", "火", "水", "木", "金", "土"];
  const yen = all.piggy[person.id] ?? 0;
  const recent = [...snap.results].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  return (
    <>
      <section className="card piggy-view">
        <Piggy />
        <p className="yen">{yen}<small>円</small></p>
        <p className="sub center">{kid ? "花丸の日に 貯金箱へ入ったお金だよ" : `${person.name}の貯金箱。花丸の日ごとに ${person.daily_yen}円ずつたまります（親が「達成にする」日もふくむ）`}</p>
      </section>
      <section className="card">
        <h2>{kid ? "これまで" : "入った日"}</h2>
        <ul className="hist">
          {recent.map((r) => (
            <li key={r.date}><span>{md(r.date)}（{WDK[weekday(r.date)]}）</span><span className="pill st-approved">+{person.daily_yen}円</span></li>
          ))}
          {!recent.length && <li className="empty">{kid ? "花丸をもらうと、ここに出るよ" : "まだありません"}</li>}
        </ul>
      </section>
    </>
  );
}

function PointsBody() {
  const { snap, kid, parent, act, setOverlay } = useApp();
  const p = snap.points;
  const requests = snap.redemptions.filter((r) => r.status === "requested");
  return (
    <>
      <section className="card">
        <div className="wallet">
          <Icon name="coin" className="coin" />
          <div>
            <b>{p.available}<small>pt</small></b>
            <p className="sub" style={{ margin: 0 }}>{kid ? "今使えるポイント" : "今申請に使えるポイント"}</p>
          </div>
        </div>
        {!kid && (
          <p className="sub">
            {`承認済み ${p.earned}pt${p.bonus ? `（ボーナスゲーム ${p.bonus}pt をふくむ）` : ""} − 交換済み ${p.spent}pt = 確定 ${p.balance}pt。${p.reserved ? `交換申請中 ${p.reserved}pt を除いて、使えるのは ${p.available}pt。` : ""}${p.pending ? `ほかに承認待ち ${p.pending}pt。` : ""}`}
          </p>
        )}
      </section>

      {parent && requests.length > 0 && (
        <section className="card">
          <h2>交換の申請</h2>
          <div className="inbox" style={{ marginTop: 10 }}>
            {requests.map((r) => (
              <div key={r.id} className="irow">
                <span className="nm">{r.reward_name}</span><span className="badge pt">{r.cost}pt</span><span className="d">{day(r.requested_at)}</span>
                <div className="row">
                  <button className="btn sm blue" onClick={() => act(() => decideRequestAction(snap.month, r.id, true), { ok: `${r.cost}pt 使いました` })}>承認</button>
                  <button className="btn sm ghost" onClick={() => act(() => decideRequestAction(snap.month, r.id, false))}>見送り</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="hd">
          <h2>{kid ? "交換メニュー" : "交換メニュー"}</h2>
          {parent && <button className="btn sm" onClick={() => setOverlay({ type: "reward", id: null })}>＋ 追加</button>}
        </div>
        {kid && <p className="sub" style={{ marginBottom: 10 }}>選んで「申請」すると、おうちの人がOKしたときにポイントを使うよ。</p>}
        {snap.rewards.map((w) => {
          const can = p.available >= w.cost;
          return (
            <div key={w.id} className="rw">
              <div>
                <span className="nm">{w.name}</span>
                <span className="cost">{w.cost}pt{w.note ? `・${w.note}` : ""}</span>
              </div>
              {parent ? (
                <button className="btn sm ghost" onClick={() => setOverlay({ type: "reward", id: w.id })}>直す</button>
              ) : (
                <button className="btn sm" disabled={!can} onClick={() => {
                  if (window.confirm(`「${w.name}」を${w.cost}ptで申請する？`)) void act(() => requestRewardAction(snap.month, w.id), { ok: "申請したよ！" });
                }}>{can ? "申請" : `あと${w.cost - p.available}pt`}</button>
              )}
            </div>
          );
        })}
        {!snap.rewards.length && <p className="empty">メニューがありません</p>}
      </section>

      <section className="card">
        <h2>{kid ? "これまで" : "申請の記録"}</h2>
        <ul className="hist">
          {snap.redemptions.map((r) => (
            <li key={r.id}>
              <span>{day(r.requested_at)} {r.reward_name}（{r.cost}pt）</span>
              <span className="row">
                <span className={`pill st-${r.status}`}>{kid ? STATUS_KID[r.status] : STATUS[r.status]}</span>
                {kid && r.status === "requested" && r.requested_by === snap.me.user_id && (
                  <button className="btn sm ghost" onClick={() => act(() => cancelRequestAction(snap.month, r.id))}>取り消す</button>
                )}
              </span>
            </li>
          ))}
          {!snap.redemptions.length && <li className="empty">{kid ? "まだないよ" : "まだありません"}</li>}
        </ul>
      </section>
    </>
  );
}

export function RewardEditor({ id }: { id: string | null }) {
  const { snap, act, setOverlay } = useApp();
  const w = id ? snap.rewards.find((r) => r.id === id) : null;
  const [name, setName] = useState(w?.name ?? "");
  const [cost, setCost] = useState(String(w?.cost ?? 50));
  const [note, setNote] = useState(w?.note ?? "");
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const r = await act(() => saveRewardAction(snap.month, { id, name, cost: Number(cost), note }), { ok: "保存しました" });
      if (r?.ok) setOverlay(null);
    }}>
      <div className="sh"><h2>{id ? "交換メニューを直す" : "交換メニューを追加"}</h2><button type="button" className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button></div>
      <label className="f">名前<input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="f">必要なポイント<input required type="number" inputMode="numeric" min={1} max={100000} value={cost} onChange={(e) => setCost(e.target.value)} /></label>
      <label className="f">ひとこと（任意）<input maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} placeholder="例：お手伝い1回免除" /></label>
      <p className="sub">すでに出ている申請は、申請したときの名前とポイントのままです。</p>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn">保存</button>
        {id && <button type="button" className="btn danger" onClick={async () => {
          if (!window.confirm("このメニューを消しますか？（これまでの記録は残ります）")) return;
          const r = await act(() => archiveRewardAction(snap.month, id));
          if (r?.ok) setOverlay(null);
        }}>消す</button>}
      </div>
    </form>
  );
}
