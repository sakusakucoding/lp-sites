"use client";
import { useSyncExternalStore } from "react";
import { emptyAnswers, parseSaved, type Answers } from "../lib/answers.ts";

const KEY = "aifp.v1";
let current: Answers | undefined;
let saveFailed = false;
let deleteFailed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

function load(): Answers {
  if (current) return current;
  try {
    const t = localStorage.getItem(KEY);
    current = t ? parseSaved(t) : emptyAnswers();
  } catch {
    current = emptyAnswers();
  }
  return current;
}

export function setAnswers(next: Answers | ((a: Answers) => Answers)) {
  current = typeof next === "function" ? next(load()) : next;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  emit();
}
/** 端末の保存を消せたときだけ回答を初期化して true。消せなかったときは回答をそのまま残して false */
export function clearAnswers(): boolean {
  try {
    localStorage.removeItem(KEY);
  } catch {
    deleteFailed = true;
    emit();
    return false;
  }
  current = emptyAnswers();
  saveFailed = false;
  deleteFailed = false;
  emit();
  return true;
}
const subscribe = (f: () => void) => {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    current = undefined; // 別のタブで変わった
    f();
  };
  listeners.add(f);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", other);
  };
};
/** 読み込み前（サーバーでの描画時）は undefined */
export const useAnswers = () => useSyncExternalStore(subscribe, load, () => undefined);
export const useDeleteFailed = () => useSyncExternalStore(subscribe, () => deleteFailed, () => false);
export const useSaveFailed = () => useSyncExternalStore(subscribe, () => saveFailed, () => false);

export const setValue = (id: string, value: Answers["v"][string] | undefined, src: Answers["src"][string] = "exact") =>
  setAnswers((a) => {
    const v = { ...a.v };
    const s = { ...a.src };
    if (value === undefined) {
      delete v[id];
      delete s[id];
    } else {
      v[id] = value;
      s[id] = src;
    }
    return { ...a, v, src: s };
  });
