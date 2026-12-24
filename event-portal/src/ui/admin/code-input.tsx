"use client";

import { normalizeCode } from "@/lib/model";

/** 見まちがえやすい文字（0とo、1とlとi）を除いた、推測されにくいID */
function randomCode(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const pick = Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => chars[n % chars.length]).join("");
  return `${pick.slice(0, 4)}-${pick.slice(4)}`;
}

export function CodeInput({ value, onChange, locked }: { value: string; onChange: (v: string) => void; locked?: boolean }) {
  const bad = value !== "" && !normalizeCode(value);
  return (
    <div className="field">
      <label htmlFor="code">イベントID</label>
      <div className="row">
        <input id="code" name="code" required value={value} readOnly={locked} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60} aria-describedby="code-hint" />
        {locked ? null : <button type="button" className="btn-sub" onClick={() => onChange(randomCode())}>自動で作る</button>}
      </div>
      <p id="code-hint" className={bad ? "error" : "hint"}>
        {locked ? "公開中は変えられません。変えると、案内済みのURLが開けなくなるためです。"
          : "半角の英小文字・数字・ハイフンで4〜32文字。IDを知っている人はだれでも見られるので、推測されにくいものにしてください。"}
      </p>
    </div>
  );
}
