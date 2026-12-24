"use client";
import { useEffect, useRef, useState } from "react";
import { EVENT_PRESETS, isAnswered, isComplete, parseField, startYearOf, visibleQuestions, type Answers, type EventAnswer, type Field, type Question } from "../lib/answers.ts";
import { NumberField } from "./inputs.tsx";
import { setAnswers, setValue } from "./store.ts";

export function Quiz({ a }: { a: Answers }) {
  const list = visibleQuestions(a);
  const index = Math.min(a.step, list.length - 1);
  const q = list[index];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [q.id]);

  const go = (d: number) => setAnswers((x) => {
    const n = visibleQuestions(x);
    const next = Math.min(x.step, n.length - 1) + d;
    if (next < n.length) return { ...x, step: Math.max(0, next) };
    // 最後まで来たら結果へ。答えの変更で抜けた質問があれば、そこへ戻る
    if (isComplete(x)) return { ...x, done: true };
    return { ...x, step: n.findIndex((k) => !isAnswered(x, k)) };
  });

  return (
    <main className="page">
      <div className="flex flex-col gap-2">
        <div className="row sub">
          <span>{q.section}</span>
          <span className="num">{index + 1} / {list.length}<span className="sub">（回答により質問数が変わります）</span></span>
        </div>
        <div className="progress" role="progressbar" aria-label="進み具合" aria-valuenow={index + 1} aria-valuemin={1} aria-valuemax={list.length}>
          <div style={{ width: `${((index + 1) / list.length) * 100}%` }} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h1 ref={heading} tabIndex={-1} className="h1 outline-none">{q.title}</h1>
        {q.help && <p className="sub">{q.help}</p>}
      </div>
      <Body key={q.id} q={q} a={a} next={() => go(1)} />
      <div className="row">
        {index > 0 ? <button type="button" className="link" onClick={() => go(-1)}>前の質問に戻る</button> : <span />}
        {isComplete(a) && <button type="button" className="link" onClick={() => setAnswers((x) => ({ ...x, done: true }))}>結果を見る</button>}
      </div>
    </main>
  );
}

function Body({ q, a, next }: { q: Question; a: Answers; next: () => void }) {
  if (q.kind === "children") return <Children a={a} next={next} />;
  if (q.kind === "events") return <Events a={a} next={next} />;
  if (q.kind === "year") return <BirthYear q={q} a={a} next={next} />;
  if (q.kind === "fields") return <FieldsPage q={q} a={a} next={next} />;
  return <Choice q={q} a={a} next={next} />;
}

function Memo({ id, a }: { id: string; a: Answers }) {
  return (
    <details>
      <summary className="sub">自由に書く（メモ）</summary>
      <textarea
        className="mt-2 w-full rounded-lg border p-3" style={{ borderColor: "var(--line)", background: "var(--card)" }} rows={3} maxLength={500} aria-label="メモ" defaultValue={a.memo[id] ?? ""}
        onChange={(e) => setAnswers((x) => ({ ...x, memo: { ...x.memo, [id]: e.target.value } }))}
      />
      <p className="sub">メモは計算には使わず、結果の画面に残します。</p>
    </details>
  );
}

function Choice({ q, a, next }: { q: Question; a: Answers; next: () => void }) {
  const options = typeof q.options === "function" ? q.options(a) : (q.options ?? []);
  const src = a.src[q.id];
  const [exact, setExact] = useState(src === "exact" && !!q.exact);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const selected = src === "choice" ? options.find((o) => o.value === a.v[q.id]) : undefined;
  const extra = selected?.extra ?? [];
  const exactOk = exact && src === "exact" && !bad[q.id];
  return (
    <>
      <div className={`options ${options.length > 6 && options.every((o) => o.label.length < 14) ? "dense" : ""}`}>
        {options.map((o) => (
          <button
            key={String(o.value)} type="button" className="option" aria-pressed={selected?.value === o.value}
            onClick={() => {
              setExact(false);
              setBad({});
              setValue(q.id, o.value, "choice");
              if (!o.extra) next();
            }}
          >
            {o.label}
            {o.note && <small>{o.note}</small>}
          </button>
        ))}
        {q.exact && <button type="button" className="option" aria-pressed={exact} onClick={() => setExact(true)}>数字で入れる</button>}
        {q.unknown && (
          <button type="button" className="option" aria-pressed={src === "unknown" && !exact} onClick={() => { setValue(q.id, q.unknown!.value(a), "unknown"); next(); }}>
            わからない<small>{q.unknown.note}</small>
          </button>
        )}
      </div>
      {exact && q.exact && (
        <div className="card">
          <NumberField field={q.exact} value={src === "exact" ? a.v[q.id] : undefined} onValue={(v) => v !== undefined && setValue(q.id, v)} onError={(b) => setBad((x) => ({ ...x, [q.id]: b }))} />
          <button type="button" className="btn" disabled={!exactOk} onClick={next}>次へ</button>
        </div>
      )}
      {!exact && extra.length > 0 && (
        <div className="card" key={String(selected?.value)}>
          <div className="fields">
            {extra.map((f) => <NumberField key={f.id} field={f} value={a.v[f.id]} onValue={(v) => setValue(f.id, v)} onError={(b) => setBad((x) => ({ ...x, [f.id]: b }))} />)}
          </div>
          <button type="button" className="btn" disabled={Object.values(bad).some(Boolean)} onClick={next}>次へ</button>
        </div>
      )}
      <Memo id={q.id} a={a} />
    </>
  );
}

const finish = (id: string, src: "exact" | "unknown", next: () => void) => {
  setAnswers((x) => ({ ...x, v: { ...x.v, [`${id}.done`]: true }, src: { ...x.src, [id]: src } }));
  next();
};

function FieldsPage({ q, a, next }: { q: Question; a: Answers; next: () => void }) {
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const missing = (f: Field) => f.empty === undefined && !f.optional && a.v[f.id] === undefined;
  const blocked = Object.values(bad).some(Boolean) || q.fields!.some(missing);
  return (
    <>
      <div className="card">
        <div className="fields">
          {q.fields!.map((f) => <NumberField key={f.id} field={f} value={a.v[f.id]} onValue={(v) => setValue(f.id, v)} onError={(b) => setBad((x) => ({ ...x, [f.id]: b }))} />)}
        </div>
        <button type="button" className="btn" disabled={blocked} onClick={() => finish(q.id, "exact", next)}>次へ</button>
      </div>
      {q.unknown && <button type="button" className="option" onClick={() => finish(q.id, "unknown", next)}>わからない<small>{q.unknown.note}</small></button>}
      <Memo id={q.id} a={a} />
    </>
  );
}

function YearSelect({ value, from, to, onChange, label, suffix }: { value: number | undefined; from: number; to: number; onChange: (y: number) => void; label: string; suffix: (y: number) => string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ""} onChange={(e) => e.target.value && onChange(Number(e.target.value))}>
        <option value="">選んでください</option>
        {Array.from({ length: to - from + 1 }, (_, i) => to - i).map((y) => <option key={y} value={y}>{y}年{suffix(y)}</option>)}
      </select>
    </label>
  );
}

function BirthYear({ q, a, next }: { q: Question; a: Answers; next: () => void }) {
  const y = new Date().getFullYear();
  const f: Field = { id: q.id, label: "生まれた年（西暦）", unit: "年", scale: 1, min: y - 90, max: y - 18 };
  const [bad, setBad] = useState(false);
  const v = a.v[q.id];
  return (
    <>
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (!bad && v !== undefined) next(); }}>
        <NumberField field={f} value={v} onValue={(n) => setValue(q.id, n)} onError={setBad} />
        {typeof v === "number" && !bad && <p className="sub num">今年 {y - v}歳になる年です</p>}
        <button type="submit" className="btn" disabled={bad || v === undefined}>次へ</button>
      </form>
    </>
  );
}

function Children({ a, next }: { a: Answers; next: () => void }) {
  const y = new Date().getFullYear();
  const update = (i: number, c: Partial<Answers["children"][number]>) => setAnswers((x) => ({ ...x, children: x.children.map((k, n) => (n === i ? { ...k, ...c } : k)) }));
  const add = () => setAnswers((x) => ({ ...x, children: [...x.children, { birthYear: y }] }));
  if (a.children.length === 0)
    return (
      <div className="options">
        <button type="button" className="option" aria-pressed={a.v["children.done"] === true} onClick={() => finish("children", "exact", next)}>いない・予定もない</button>
        <button type="button" className="option" onClick={add}>いる・予定がある</button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      {a.children.map((c, i) => (
        <div className="card" key={i}>
          <div className="row"><h2 className="h2">第{i + 1}子</h2><button type="button" className="link" aria-label={`第${i + 1}子を消す`} onClick={() => setAnswers((x) => ({ ...x, children: x.children.filter((_, n) => n !== i) }))}>消す</button></div>
          <YearSelect label="生まれた年・生まれる年" value={c.birthYear} from={y - 25} to={y + 15} onChange={(birthYear) => update(i, { birthYear })} suffix={(b) => (b > y ? "（予定）" : `（今年${y - b}歳）`)} />
          <label className="check"><input type="checkbox" checked={c.early ?? false} onChange={(e) => update(i, { early: e.target.checked })} />早生まれ（1月1日〜4月1日）</label>
        </div>
      ))}
      {a.children.length < 8 && <button type="button" className="btn quiet" onClick={add}>もう1人追加する</button>}
      <button type="button" className="btn" onClick={() => finish("children", "exact", next)}>次へ</button>
    </div>
  );
}

function Events({ a, next }: { a: Answers; next: () => void }) {
  const start = startYearOf(new Date());
  const birth = typeof a.v.birth === "number" ? a.v.birth : 1985;
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const update = (key: string, e: Partial<EventAnswer>) => setAnswers((x) => ({ ...x, events: x.events.map((k) => (k.key === key ? { ...k, ...e } : k)) }));
  const remove = (key: string) => {
    setBad((b) => Object.fromEntries(Object.entries(b).filter(([k]) => !k.startsWith(`${key}:`))));
    setAnswers((x) => ({ ...x, events: x.events.filter((k) => k.key !== key) }));
  };
  const customs = a.events.filter((e) => e.key.startsWith("custom"));
  const rows = [...EVENT_PRESETS.map((p) => ({ key: p.key, name: p.name, on: a.events.find((e) => e.key === p.key), make: (): EventAnswer => ({ key: p.key, name: p.name, amount: p.amount, year: start + p.after, every: p.every, until: p.every ? Math.max(birth + 75, start + p.after) : undefined }) })), ...customs.map((e) => ({ key: e.key, name: e.name, on: e, make: () => e }))];
  const amount = (key: string): Field => ({ id: `${key}-amount`, label: "金額（1回）", unit: "万円", scale: 10_000, min: 0, max: 100_000 });
  return (
    <div className="flex flex-col gap-3">
      {rows.map(({ key, name, on, make }) => (
        <div className="card" key={key}>
          <label className="check text-base"><input type="checkbox" checked={!!on} onChange={(e) => (e.target.checked ? setAnswers((x) => ({ ...x, events: [...x.events, make()] })) : remove(key))} />{key.startsWith("custom") ? "そのほか" : name}</label>
          {on && (
            <div className="fields">
              {key.startsWith("custom") && <label className="field"><span>内容</span><input value={on.name} maxLength={20} onChange={(e) => update(key, { name: e.target.value })} /></label>}
              <NumberField field={amount(key)} value={on.amount} onValue={(v) => v !== undefined && update(key, { amount: v })} onError={(b) => setBad((x) => ({ ...x, [`${key}:amount`]: b }))} />
              <label className="field"><span>{on.every ? "最初の年" : "いつ"}</span>
                <select value={on.year} onChange={(e) => update(key, { year: Number(e.target.value), until: on.until ? Math.max(on.until, Number(e.target.value)) : undefined })}>{Array.from({ length: 60 }, (_, i) => start + i).map((y) => <option key={y} value={y}>{y}年（{y - birth}歳）</option>)}</select>
              </label>
              <label className="field"><span>くり返し</span>
                <select value={on.every ?? 0} onChange={(e) => { const n = Number(e.target.value); update(key, n ? { every: n, until: on.until ?? Math.max(birth + 75, on.year) } : { every: undefined, until: undefined }); }}>
                  <option value={0}>1回だけ</option>{[1, 2, 3, 5, 7, 8, 10, 15].map((n) => <option key={n} value={n}>{n === 1 ? "毎年" : `${n}年ごと`}</option>)}
                </select>
              </label>
              {on.every && <label className="field"><span>いつまで</span>
                <select value={on.until} onChange={(e) => update(key, { until: Number(e.target.value) })}>{Array.from({ length: 70 }, (_, i) => on.year + i).map((y) => <option key={y} value={y}>{y}年（{y - birth}歳）</option>)}</select>
              </label>}
            </div>
          )}
        </div>
      ))}
      <button type="button" className="btn quiet" onClick={() => setAnswers((x) => ({ ...x, events: [...x.events, { key: `custom${Date.now()}`, name: "そのほかの予定", amount: 1_000_000, year: start + 3 }] }))}>ほかの予定を追加する</button>
      <button type="button" className="btn" disabled={Object.values(bad).some(Boolean) || a.events.some((e) => parseField(amount(e.key), String(e.amount / 10_000)).error)} onClick={() => finish("events", "exact", next)}>{a.events.length ? "結果を見る" : "予定なしで結果を見る"}</button>
      <Memo id="events" a={a} />
    </div>
  );
}
