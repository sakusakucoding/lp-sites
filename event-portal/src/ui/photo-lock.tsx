"use client";

import { useActionState } from "react";
import { unlockPhotos } from "@/app/e/[code]/resources/actions";
import { Glyph } from "./glyphs";

export function PhotoLock({ code }: { code: string }) {
  const [state, action, pending] = useActionState(unlockPhotos.bind(null, code), {});
  return (
    <form action={action} className="photo-lock">
      <label htmlFor="pass"><Glyph name="lock" />会場で案内した4桁の合言葉</label>
      <div>
        <input id="pass" name="pass" inputMode="numeric" autoComplete="off" required maxLength={8} aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "pass-error" : undefined} />
        <button type="submit" className="btn" disabled={pending}>{pending ? "確認中…" : "写真を見る"}</button>
      </div>
      {state.error ? <p id="pass-error" role="alert" className="error">{state.error}</p> : null}
    </form>
  );
}
