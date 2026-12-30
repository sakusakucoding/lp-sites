"use client";

import { useState, useTransition } from "react";
import { formatPace, KIND_LABEL, KINDS, parseDuration, type RunDraft, type Source } from "@/lib/model";

export type SaveRun = (input: unknown, id: string | null, source: Source) => Promise<{ error: string } | void>;
export type ReadShot = (base64: string) => Promise<{ draft: RunDraft } | { error: string }>;

/** 画像を長辺 1600px の JPEG にして、base64 の本体を返す */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

/** read を渡すと「手入力／スクショ」の切り替えが出る（新しく記録するとき） */
export function RunForm({ initial, id, save, read }: { initial: RunDraft; id: string | null; save: SaveRun; read?: ReadShot }) {
  const [mode, setMode] = useState<"manual" | "screenshot">("manual");
  const [v, setV] = useState(initial);
  const [shot, setShot] = useState(false); // 読み取り結果を確認中
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const sec = parseDuration(v.duration);
  const showForm = mode === "manual" || shot;

  const set = (key: keyof RunDraft, value: string) => setV((c) => ({ ...c, [key]: value }));
  const input = (key: keyof RunDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      {label}
      <input value={v[key]} onChange={(e) => set(key, e.target.value)} {...props} />
    </label>
  );
  const switchTo = (next: "manual" | "screenshot") => {
    setMode(next);
    setShot(false);
    setV(initial);
    setError("");
  };

  const pick = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      setError("");
      setShot(false);
      let base64: string;
      try {
        base64 = await shrink(file);
      } catch {
        return setError("この画像は開けませんでした。スクショ（PNG か JPEG）を選んでください。");
      }
      const r = await read!(base64);
      if ("error" in r) return setError(r.error);
      setV(r.draft);
      setShot(true);
    });
  };

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError("");
          const r = await save(v, id, mode);
          if (r?.error) setError(r.error);
        });
      }}
    >
      {read && (
        <div className="segment" role="group" aria-label="入力のしかた">
          <button type="button" aria-pressed={mode === "manual"} onClick={() => switchTo("manual")}>手入力</button>
          <button type="button" aria-pressed={mode === "screenshot"} onClick={() => switchTo("screenshot")}>スクショ</button>
        </div>
      )}
      {mode === "screenshot" && (
        <section className="card stack">
          <label className="field">
            ランの記録画面のスクショ
            <input type="file" accept="image/*" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <p className="sub">画像は読み取りのために AI（Google）へ送ります。アプリには保存しません。</p>
          {busy && !shot && <p className="sub" role="status">読み取っています…</p>}
        </section>
      )}
      {showForm && (
        <>
          <section className="card stack">
            {shot && <p className="note">読み取り違いがあるかもしれません。確認して直してから保存してください。</p>}
            {input("ran_on", "日付", { type: "date", required: true })}
            <div className="pair">
              {input("distance_km", "距離（km）", { inputMode: "decimal", required: true, placeholder: "5.0" })}
              {input("duration", "時間", { required: true, placeholder: "32:10" })}
            </div>
            <p className="sub">平均ペース {formatPace(sec ?? 0, Number(v.distance_km))}</p>
            <div className="pair">
              <label className="field">
                種類
                <select value={v.kind} onChange={(e) => set("kind", e.target.value)}>
                  {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
              </label>
              <label className="field">
                きつさ
                <select value={v.effort} onChange={(e) => set("effort", e.target.value)}>
                  <option value="">選ばない</option>
                  {Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
              {input("avg_hr", "平均心拍（任意）", { inputMode: "numeric" })}
              {input("started_at", "開始時刻（任意）", { type: "time" })}
            </div>
            <label className="field">
              体調・痛みのメモ
              <textarea rows={2} maxLength={500} value={v.memo} onChange={(e) => set("memo", e.target.value)} />
            </label>
          </section>
          <button className="btn" disabled={busy}>{busy ? "お待ちください…" : "保存する"}</button>
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  );
}
