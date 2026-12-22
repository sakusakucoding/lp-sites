"use client";

import { useState } from "react";
import { archiveTaskAction, saveTaskAction } from "@/app/actions";
import { catsOf, CAT_NAME, md, type Category, type Task } from "@/lib/model";
import { useApp } from "./ctx";
import { Icon } from "./icons";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const daysText = (t: Task) =>
  t.only_date ? `${md(t.only_date)}だけ` : t.weekdays.length === 7 ? "毎日" : ORDER.filter((w) => t.weekdays.includes(w)).map((w) => WDK[w]).join("・");

/** 親：やることのマスタ（名前・種類・ポイント・曜日） */
export function TasksView() {
  const { snap, person, today, setOverlay } = useApp();
  const little = person.kind === "simple";
  const live = snap.tasks.filter((t) => !t.archived && !(t.only_date && t.only_date < today));
  return (
    <section className="card">
      <div className="hd"><h2>{person.name}のやること</h2><button className="btn" onClick={() => setOverlay({ type: "task", id: null })}>＋ 追加</button></div>
      <p className="sub">{little ? "タップで名前・種類・曜日を直せます。ポイントはありません。" : "タップで名前・種類・ポイント・曜日を直せます。"}直しても、これまでのポイントと花丸は変わりません。その日だけのやることは、カレンダーの日付から足せます。</p>
      {catsOf(person.kind).map((c) => {
        const ts = live.filter((t) => t.category === c);
        return (
          <div key={c}>
            <span className={`ctag ${c}`}><Icon name={c} />{CAT_NAME[c]}</span>
            <ul className="pl">
              {ts.map((t) => (
                <li key={t.id}>
                  <button onClick={() => setOverlay({ type: "task", id: t.id })}>
                    <span className="nm">{t.name}</span>
                    {t.added_role === "child" && <span className="badge">子どもが追加</span>}
                    {!little && <span className="badge pt">{t.points}pt</span>}
                    <span className="dy">{daysText(t)}</span>
                  </button>
                </li>
              ))}
              {!ts.length && <li className="empty">まだありません</li>}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

export function TaskEditor({ id }: { id: string | null }) {
  const { snap, person, act, setOverlay } = useApp();
  const little = person.kind === "simple";
  const t = id ? snap.tasks.find((x) => x.id === id) : null;
  const [name, setName] = useState(t?.name ?? "");
  const [cat, setCat] = useState<Category>(t?.category ?? "help");
  const [points, setPoints] = useState(String(t?.points ?? 10));
  const [days, setDays] = useState<number[]>(t?.weekdays ?? []);
  const [err, setErr] = useState("");
  const toggle = (w: number) => setDays((d) => (d.includes(w) ? d.filter((x) => x !== w) : [...d, w]));
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!days.length && !t?.only_date) return setErr("曜日を1つ以上選んでください");
      const r = await act(() => saveTaskAction(snap.month, { id, kidId: person.id, name, category: cat, points: Number(points), weekdays: days, onlyDate: t?.only_date ?? null }), { ok: "保存しました" });
      if (r?.ok) setOverlay(null);
    }}>
      <div className="sh"><h2>{id ? "やることを直す" : "やることを追加"}</h2><button type="button" className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button></div>
      <label className="f">名前<input required maxLength={20} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <fieldset>
        <legend>種類</legend>
        <div className="chips">
          {catsOf(person.kind).map((c) => <label key={c}><input type="radio" name="cat" checked={cat === c} onChange={() => setCat(c)} /><span>{CAT_NAME[c]}</span></label>)}
        </div>
      </fieldset>
      {!little && <label className="f">ポイント<input type="number" inputMode="numeric" min={0} max={1000} required value={points} onChange={(e) => setPoints(e.target.value)} /></label>}
      <fieldset>
        <legend>くり返す曜日{t?.only_date ? `（今は ${md(t.only_date)}だけ）` : ""}</legend>
        <div className="chips">
          {ORDER.map((w) => <label key={w}><input type="checkbox" checked={days.includes(w)} onChange={() => toggle(w)} /><span>{WDK[w]}</span></label>)}
        </div>
        <div className="row" style={{ marginTop: 8 }}><button type="button" className="btn ghost sm" onClick={() => setDays([0, 1, 2, 3, 4, 5, 6])}>毎日にする</button></div>
      </fieldset>
      {err && <p className="err">{err}</p>}
      <div className="row">
        <button className="btn">保存</button>
        {id && <button type="button" className="btn danger" onClick={async () => {
          if (!window.confirm("このやることを消しますか？（これまでのチェックとポイントは残ります）")) return;
          const r = await act(() => archiveTaskAction(snap.month, id));
          if (r?.ok) setOverlay(null);
        }}>消す</button>}
      </div>
    </form>
  );
}
