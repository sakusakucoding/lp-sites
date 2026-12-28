"use client";

import { useState } from "react";
import { archiveRewardAction, cancelRequestAction, decideRequestAction, piggyCancelAction, piggyDecideAction, piggyRequestAction, requestRewardAction, saveRewardAction } from "@/app/actions";
import { achieved, addDays, DAY_OFF_BACK, dayOff, EMPTY_PIGGY, isDate, md, weekday, type RedemptionStatus } from "@/lib/model";
import { useApp } from "./ctx";
import { Icon } from "./icons";
import { Piggy } from "./piggy";

const STATUS_KID: Record<RedemptionStatus, string> = { requested: "申請中", approved: "使った", rejected: "今回はなし", cancelled: "取り消し" };
const STATUS: Record<RedemptionStatus, string> = { requested: "申請中", approved: "承認（使用済み）", rejected: "見送り", cancelled: "取り下げ" };
const day = (iso: string) => new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" }).format(new Date(iso));

const WDK = ["日", "月", "火", "水", "木", "金", "土"];
/** 12/30（水） */
const mdw = (d: string) => `${md(d)}（${WDK[weekday(d)]}）`;

/** ポイントと交換メニュー（利用申請ページ） */
export function PointsView() {
  const { person } = useApp();
  return person.kind === "simple" ? <PiggyView /> : <PointsBody />;
}

/** ポイントなしの子ども：貯金箱。いまの残高を出しつつ、入った累積と払い戻しの記録を残す。払い戻しは10円単位で申請→親が承認 */
function PiggyView() {
  const { snap, all, person, kid, parent, act } = useApp();
  const p = all.piggy[person.id] ?? EMPTY_PIGGY;
  const reqs = all.piggyReqs.filter((r) => r.kid_id === person.id);
  const waiting = reqs.filter((r) => r.status === "requested");
  const recent = [...snap.results].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);
  const [amount, setAmount] = useState("10");
  const n = Number(amount);
  const valid = Number.isInteger(n) && n > 0 && n % 10 === 0 && n <= p.available;
  return (
    <>
      <section className="card piggy-view">
        <Piggy />
        <p className="yen">{p.balance}<small>円</small></p>
        <p className="sub center">{kid ? "いま貯金箱に入っているお金だよ" : `${person.name}の貯金箱の残高`}</p>
        <p className="sub center" style={{ marginTop: 6 }}>
          これまでに入った合計 {p.earned}円 ／ 払い出した合計 {p.spent}円{p.reserved ? ` ／ 申請中 ${p.reserved}円` : ""}
        </p>
      </section>

      {parent && waiting.length > 0 && (
        <section className="card">
          <h2>払い戻しの申請</h2>
          <div className="inbox" style={{ marginTop: 10 }}>
            {waiting.map((r) => (
              <div key={r.id} className="irow">
                <span className="nm">{person.name}の貯金箱</span><span className="badge pt">{r.amount}円</span><span className="d">{day(r.requested_at)}</span>
                <div className="row">
                  <button className="btn sm blue" disabled={p.balance < r.amount} onClick={() => act(() => piggyDecideAction(snap.month, r.id, true), { ok: `${r.amount}円 払い出しました` })}>承認</button>
                  <button className="btn sm ghost" onClick={() => act(() => piggyDecideAction(snap.month, r.id, false))}>見送り</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2>{kid ? "お金を出す" : "払い戻しを申請する"}</h2>
        <p className="sub" style={{ marginBottom: 10 }}>{kid ? "出したい金額（10円ずつ）を入れて申請すると、おうちの人がOKしたときに貯金箱から出るよ。" : "10円単位で金額を指定します。承認すると残高が減ります。"}</p>
        <form className="add" onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          const r = await act(() => piggyRequestAction(snap.month, person.id, n), { ok: kid ? "申請したよ！" : "申請しました" });
          if (r?.ok) setAmount("10");
        }}>
          <input type="number" inputMode="numeric" min={10} step={10} max={Math.max(10, p.available)} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="払い戻す金額（円）" />
          <button className="btn sm" disabled={!valid}>{p.available < 10 ? "出せるお金がないよ" : "申請"}</button>
        </form>
        <p className="sub" style={{ marginTop: 8 }}>申請できるのは あと {p.available}円までです（申請中の分をのぞく）。</p>
      </section>

      <section className="card">
        <h2>{kid ? "お金を出した記録" : "払い戻しの記録"}</h2>
        <ul className="hist">
          {reqs.map((r) => (
            <li key={r.id}>
              <span>{day(r.requested_at)} {r.amount}円</span>
              <span className="row">
                <span className={`pill st-${r.status}`}>{kid ? STATUS_KID[r.status] : STATUS[r.status]}</span>
                {r.status === "requested" && (parent || r.requested_by === snap.me.user_id) && (
                  <button className="btn sm ghost" onClick={() => act(() => piggyCancelAction(snap.month, r.id))}>取り消す</button>
                )}
              </span>
            </li>
          ))}
          {!reqs.length && <li className="empty">{kid ? "まだないよ" : "まだありません"}</li>}
        </ul>
      </section>

      <section className="card">
        <h2>{kid ? "貯金箱に入った日" : "入った日"}</h2>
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
                <span className="nm">{r.reward_name}</span><span className="badge pt">{r.cost}pt</span>{r.day_off_date ? <span className="badge off">{mdw(r.day_off_date)} に休む</span> : <span className="d">{day(r.requested_at)}</span>}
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
                  if (w.day_off) setOverlay({ type: "dayoff", rewardId: w.id });
                  else if (window.confirm(`「${w.name}」を${w.cost}ptで申請する？`)) void act(() => requestRewardAction(snap.month, w.id), { ok: "申請したよ！" });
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
              <span>{day(r.requested_at)} {r.reward_name}（{r.cost}pt）{r.day_off_date && <b className="offd">休む日 {mdw(r.day_off_date)}</b>}</span>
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

/** 有給の申請：休む日を選ぶ */
export function DayOffForm({ rewardId }: { rewardId: string }) {
  const { snap, person, today, act, setOverlay } = useApp();
  const w = snap.rewards.find((r) => r.id === rewardId);
  const [date, setDate] = useState("");
  if (!w) return null;
  const ok = isDate(date);
  const min = addDays(today, -DAY_OFF_BACK);
  const taken = ok ? dayOff(snap.daysOff, date) : undefined;
  const error = !ok ? null
    : date < min ? `${DAY_OFF_BACK}日前までの日を選んでね`
      : achieved(snap.results, date) ? "その日はもう花丸だよ。ほかの日を選んでね"
        : taken ? (taken.status === "approved" ? "その日はもうお休みだよ" : "その日はもう申請しているよ")
          : null;
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!ok || error) return;
      const r = await act(() => requestRewardAction(snap.month, w.id, { date, kidId: person.id }), { ok: "申請したよ！" });
      if (r?.ok) setOverlay(null);
    }}>
      <div className="sh"><h2>いつ お休みする？</h2><button type="button" className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button></div>
      <label className="f">休む日<input required type="date" min={min} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {error ? <p className="err" role="alert">{error}</p>
        : <p className="sub">{ok ? `${mdw(date)}を1日お休みにするよ。` : `休んだあとからでも、${DAY_OFF_BACK}日前まで申請できるよ。`}おうちの人がOKすると、{w.cost}pt使ってお休みになるよ。お休みの日は花丸はつかないけど、連続記録は途切れないし、次の日はゲームOKだよ。</p>}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={!ok || error != null}>{w.cost}ptで申請する</button>
      </div>
    </form>
  );
}

export function RewardEditor({ id }: { id: string | null }) {
  const { snap, act, setOverlay } = useApp();
  const w = id ? snap.rewards.find((r) => r.id === id) : null;
  const [name, setName] = useState(w?.name ?? "");
  const [cost, setCost] = useState(String(w?.cost ?? 50));
  const [note, setNote] = useState(w?.note ?? "");
  const [off, setOff] = useState(w?.day_off ?? false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const r = await act(() => saveRewardAction(snap.month, { id, name, cost: Number(cost), note, dayOff: off }), { ok: "保存しました" });
      if (r?.ok) setOverlay(null);
    }}>
      <div className="sh"><h2>{id ? "交換メニューを直す" : "交換メニューを追加"}</h2><button type="button" className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button></div>
      <label className="f">名前<input required maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="f">必要なポイント<input required type="number" inputMode="numeric" min={1} max={100000} value={cost} onChange={(e) => setCost(e.target.value)} /></label>
      <label className="f">ひとこと（任意）<input maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} placeholder="例：好きなメニューをリクエスト" /></label>
      <label className="ck"><input type="checkbox" checked={off} onChange={(e) => setOff(e.target.checked)} />休む日を選んで申請する（有給）</label>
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
