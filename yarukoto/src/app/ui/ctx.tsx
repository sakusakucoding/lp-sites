"use client";

import { createContext, useContext } from "react";
import type { ActionResult } from "@/app/actions";
import type { Kid, Snapshot } from "@/lib/model";

export type Overlay =
  | { type: "day"; date: string }
  | { type: "cele"; kidId: string }
  | { type: "bonus"; date: string; kidId: string }
  | { type: "task"; id: string | null }
  | { type: "reward"; id: string | null }
  | { type: "dayoff"; rewardId: string }
  | null;

export type Ctx = {
  /** いま見ている子どものページの分だけにした画面データ */
  snap: Snapshot;
  /** 子ども全員の分（承認の一覧など、ページをまたぐ画面で使う） */
  all: Snapshot;
  kids: Kid[];
  /** いま見ている子ども */
  person: Kid;
  /** 見る子どものページを切り替える */
  setKid: (id: string) => void;
  parent: boolean; // 親として操作できるか
  kid: boolean; // 画面のことばを子ども向けにするか（= !parent）
  today: string;
  busy: boolean;
  /** サーバーアクションを呼び、返ってきた最新データで画面を更新する */
  act: (fn: () => Promise<ActionResult>, opts?: { ok?: string }) => Promise<ActionResult | null>;
  setOverlay: (o: Overlay) => void;
  setMonth: (ym: string) => void;
  toast: (s: string) => void;
  /** 新しい版が出ていたら読み込み直す（読み込み直すなら true） */
  checkVersion: () => Promise<boolean>;
  /** 確認用のデモ（見本データ。操作しても保存しない） */
  demo: boolean;
};

export const AppCtx = createContext<Ctx | null>(null);
export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppCtx missing");
  return c;
}
