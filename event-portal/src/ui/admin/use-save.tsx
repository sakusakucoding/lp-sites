"use client";

import { useCallback, useEffect, useId, useState, useTransition } from "react";

// 保存まわりの共通の動き。保存するとプレビューを読み直し、書きかけのまま離れそうなときは確かめる。

export const SAVED = "evp-saved";
const dirtyForms = new Set<string>();
/** 書きかけがあれば確かめる。離れてよければ true */
export const mayLeave = () => dirtyForms.size === 0 || window.confirm("保存していない変更があります。このまま移動しますか？");

export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = useCallback((action: () => Promise<{ error?: string } | void>, done?: () => void) => {
    start(async () => {
      setError("");
      let r: { error?: string } | void;
      try {
        r = await action();
      } catch (e) {
        if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e; // 画面の移動
        r = { error: "通信できませんでした。電波を確かめて、もう一度お試しください。" };
      }
      if (r?.error) return setError(r.error);
      done?.();
      window.dispatchEvent(new Event(SAVED));
    });
  }, []);
  return { pending, error, run };
}

/** 編集中の値と保存済みの値を見比べる */
export function useDraft<T>(initial: T) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const now = JSON.stringify(value);
  const dirty = now !== saved;
  const id = useId();
  useEffect(() => {
    if (!dirty) return;
    dirtyForms.add(id);
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      dirtyForms.delete(id);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty, id]);
  const patch = useCallback((p: Partial<T>) => setValue((v) => ({ ...v, ...p })), []);
  return { value, setValue, patch, dirty, markSaved: () => setSaved(now) };
}

export function SaveBar({ dirty, pending, error, label = "保存する" }: { dirty: boolean; pending: boolean; error: string; label?: string }) {
  const [touched, setTouched] = useState(false);
  if (dirty && !touched) setTouched(true);
  return (
    <div className="save-bar">
      <button type="submit" className="btn" disabled={pending || !dirty}>{pending ? "保存しています…" : label}</button>
      <p role="status" className={error ? "error" : "hint"}>{error || (dirty ? "保存していない変更があります" : touched ? "保存しました" : "")}</p>
    </div>
  );
}
