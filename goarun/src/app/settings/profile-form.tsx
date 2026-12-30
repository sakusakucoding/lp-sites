"use client";

import { useState, useTransition } from "react";
import { WEEKDAYS, type Profile } from "@/lib/model";

export function ProfileForm({ profile, save }: { profile: Profile | null; save: (prev: string | null, formData: FormData) => Promise<string | null> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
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
          生まれ年
          <input name="birth_year" type="number" min={1900} max={2100} defaultValue={profile?.birth_year ?? ""} />
        </label>
        <label className="field">
          走歴
          <textarea name="history" rows={2} maxLength={500} placeholder="例：走り始めて1年。10kmまで" defaultValue={profile?.history ?? ""} />
        </label>
        <fieldset className="field">
          <legend>走れる曜日</legend>
          <div className="week gap-0">
            {WEEKDAYS.map((label, i) => (
              <label key={label} className="day">
                {label}
                <input type="checkbox" name="run_days" value={i} defaultChecked={profile?.run_days.includes(i)} />
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field">
          自己ベスト
          <textarea name="best" rows={2} maxLength={300} placeholder="例：5km 28:30、10km 1:01:00" defaultValue={profile?.best ?? ""} />
        </label>
      </section>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="btn" disabled={pending}>{pending ? "保存しています…" : "保存する"}</button>
    </form>
  );
}
