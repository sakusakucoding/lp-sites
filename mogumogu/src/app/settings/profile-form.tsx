"use client";

import { useState, useTransition } from "react";
import { DEFAULT_RATIO, estimateKcal, type Activity, type Profile, type Sex } from "@/lib/model";

type Values = Record<keyof Profile, string>;

const auto = (x: Values) => {
  const b = { height_cm: Number(x.height_cm), weight_kg: Number(x.weight_kg), age: Number(x.age) };
  if (!x.sex || !b.height_cm || !b.weight_kg || !b.age) return "";
  return String(estimateKcal({ ...b, sex: x.sex as Sex, activity: x.activity as Activity }));
};

export function ProfileForm({
  profile,
  save,
}: {
  profile: Profile | null;
  save: (prev: string | null, formData: FormData) => Promise<string | null>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [v, setV] = useState<Values>(() => {
    const init = profile ?? { sex: "", height_cm: "", weight_kg: "", age: "", activity: "mid", target_kcal: "", ...DEFAULT_RATIO };
    return Object.fromEntries(Object.entries(init).map(([k, x]) => [k, String(x)])) as Values;
  });
  // 目標を手で変えるまでは、体の数字に合わせて自動で入れ直す
  const [manual, setManual] = useState(() => profile !== null && v.target_kcal !== auto(v));
  const set = (key: keyof Profile, value: string) =>
    setV((cur) => {
      const next = { ...cur, [key]: value };
      if (!manual && key !== "target_kcal") next.target_kcal = auto(next);
      return next;
    });
  const input = (key: keyof Profile, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="field">
      {label}
      <input name={key} type="number" required value={v[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );

  return (
    // form の action は送信後に入力欄をリセットするので、onSubmit で送る
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => setError(await save(null, data)));
      }}
    >
      <section className="card stack">
        <label className="field">
          性別（目安の計算に使います）
          <select name="sex" required value={v.sex} onChange={(e) => set("sex", e.target.value)}>
            <option value="" disabled>選んでください</option>
            <option value="female">女性</option>
            <option value="male">男性</option>
          </select>
        </label>
        {input("height_cm", "身長（cm）", { min: 100, max: 250, step: 0.1 })}
        {input("weight_kg", "体重（kg）", { min: 25, max: 300, step: 0.1 })}
        {input("age", "年齢", { min: 10, max: 120 })}
        <label className="field">
          活動量
          <select name="activity" value={v.activity} onChange={(e) => set("activity", e.target.value)}>
            <option value="low">低い（ほとんど座っている）</option>
            <option value="mid">ふつう（歩く・立つことがある）</option>
            <option value="high">高い（よく体を動かす）</option>
          </select>
        </label>
      </section>
      <section className="card stack">
        <h2>1日の目標</h2>
        <label className="field">
          カロリー（kcal）
          <input
            name="target_kcal" type="number" required min={800} max={6000} value={v.target_kcal}
            onChange={(e) => { setManual(true); set("target_kcal", e.target.value); }}
          />
        </label>
        {manual && (
          <button type="button" className="link" onClick={() => { setManual(false); setV((c) => ({ ...c, target_kcal: auto(c) })); }}>
            自動の値にもどす
          </button>
        )}
        <div className="row">
          {input("ratio_p", "P（%）", { min: 0, max: 100 })}
          {input("ratio_f", "F（%）", { min: 0, max: 100 })}
          {input("ratio_c", "C（%）", { min: 0, max: 100 })}
        </div>
      </section>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="btn" disabled={pending}>{pending ? "保存しています…" : "保存する"}</button>
    </form>
  );
}
