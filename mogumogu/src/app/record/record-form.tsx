"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { cleanItems, SLOT_LABEL, SLOTS, sumItems, type Item, type Slot } from "@/lib/model";
import type { EstimateResult } from "../actions";

type Draft = Record<keyof Item, string> & { key: number };

export function RecordForm({
  initialSlot,
  initialDate,
  estimate,
  save,
}: {
  initialSlot: Slot;
  initialDate: string;
  estimate: (text: string, eatenOn: string) => Promise<EstimateResult>;
  save: (input: { slot: Slot; memo: string; comment: string; note: string; items: unknown; eatenOn: string }) => Promise<{ error: string } | void>;
}) {
  const [slot, setSlot] = useState(initialSlot);
  const [eatenOn, setEatenOn] = useState(initialDate);
  const [estimatedFor, setEstimatedFor] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Draft[]>([]);
  const [ai, setAi] = useState({ comment: "", note: "" });
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const seq = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState(0); // 見積もりが成功するたびに増やす（数値の編集では増えない）
  useEffect(() => {
    if (shown === 0) return;
    heading.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    heading.current?.focus({ preventScroll: true });
  }, [shown]);
  const total = sumItems(cleanItems(rows));

  const toDraft = (i?: Item): Draft => ({
    key: ++seq.current,
    name: i?.name ?? "",
    amount: i?.amount ?? "",
    kcal: i ? String(i.kcal) : "",
    p: String(i?.p ?? 0),
    f: String(i?.f ?? 0),
    c: String(i?.c ?? 0),
  });

  const run = () =>
    start(async () => {
      setError("");
      const r = await estimate(text, eatenOn);
      if (!r.ok) return setError(r.error);
      setEstimatedFor(eatenOn);
      setShown((n) => n + 1);
      setRows(r.estimate.items.map(toDraft));
      setAi({ comment: r.estimate.comment, note: r.estimate.note });
    });

  const saving = useRef(false); // 連打で二重に保存しない。失敗したときだけ戻す
  const submit = () => {
    if (saving.current) return;
    saving.current = true;
    start(async () => {
      setError("");
      const r = await save({ slot, memo: text, ...ai, items: rows, eatenOn });
      if (r?.error) {
        saving.current = false;
        setError(r.error);
      }
    });
  };

  const edit = (key: number, field: keyof Item, value: string) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  return (
    <div className="stack">
      <div className="segment" role="group" aria-label="区分">
        {SLOTS.map((s) => (
          <button key={s} type="button" aria-pressed={s === slot} onClick={() => setSlot(s)}>
            {SLOT_LABEL[s]}
          </button>
        ))}
      </div>
      <label className="field">
        記録する日
        <input type="date" value={eatenOn} onChange={(e) => e.target.value && setEatenOn(e.target.value)} />
      </label>
      {estimatedFor && estimatedFor !== eatenOn && (
        <p role="status" className="sub">日付を変えました。見積もりは {estimatedFor} の食事を基にしています。必要なら「AIで見積もる」をやり直してください。</p>
      )}
      <section className="card stack">
        <label className="field">
          食べたもの
          <textarea rows={3} maxLength={500} value={text} placeholder="例：鮭おにぎり2個、豚汁" onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="button" className="btn" onClick={run} disabled={busy || !text.trim()}>
          {busy ? "お待ちください…" : "AIで見積もる"}
        </button>
        <button type="button" className="link" onClick={() => setRows((all) => [...all, toDraft()])}>
          手で料理を足す
        </button>
      </section>
      {error && <p role="alert" className="error">{error}</p>}
      {rows.length > 0 && (
        <section className="card stack">
          <h2 ref={heading} tabIndex={-1}>確認して直す</h2>
          {rows.map((r) => (
            <div key={r.key} className="item">
              <input aria-label="料理名" placeholder="料理名" value={r.name} onChange={(e) => edit(r.key, "name", e.target.value)} />
              <div className="row">
                <input aria-label="量" placeholder="量" value={r.amount} onChange={(e) => edit(r.key, "amount", e.target.value)} />
                <input aria-label="kcal" placeholder="0" inputMode="decimal" className="num" value={r.kcal} onChange={(e) => edit(r.key, "kcal", e.target.value)} />
                <span>kcal</span>
              </div>
              <details>
                <summary className="sub">たんぱく質・脂質・炭水化物（g）</summary>
                <div className="row">
                  {(["p", "f", "c"] as const).map((k) => (
                    <label key={k} className="field">
                      {k.toUpperCase()}
                      <input inputMode="decimal" value={r[k]} onChange={(e) => edit(r.key, k, e.target.value)} />
                    </label>
                  ))}
                </div>
              </details>
              <button type="button" className="link self-end" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                この料理を外す
              </button>
            </div>
          ))}
          <p className="big"><strong>{total.kcal.toLocaleString()}</strong> kcal</p>
          {ai.comment && <p className="comment">{ai.comment}</p>}
          <button type="button" className="btn" onClick={submit} disabled={busy}>
            保存する
          </button>
        </section>
      )}
    </div>
  );
}
