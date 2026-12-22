import type { Metadata } from "next";
import { connection } from "next/server";
import { demoSnapshot } from "@/lib/demo";
import { App } from "../ui/app";

export const metadata: Metadata = { title: "デモ", robots: { index: false, follow: false } };

/** 確認用のデモ。見本データで表示し、操作しても保存しない。/demo は子ども、/demo?role=parent は親の画面。?kid=k2 は弟のページ、?cele=k2 は弟のお祝い画面 */
export default async function Demo({ searchParams }: { searchParams: Promise<{ role?: string; kid?: string; cele?: string }> }) {
  await connection(); // 今日の日付で毎回つくる
  const q = await searchParams;
  const parent = q.role === "parent";
  // ?kid=k2 で弟のページ、?cele=k2（k1）でお祝いの画面を最初から出す
  const initialKid = q.kid === "k1" || q.kid === "k2" ? q.kid : q.cele === "k1" || q.cele === "k2" ? q.cele : null;
  const initialOverlay = q.cele === "k1" || q.cele === "k2" ? ({ type: "cele", kidId: q.cele } as const) : null;
  return (
    <>
      <p className="demo-bar">デモ（見本データ）：操作しても保存されません</p>
      <App initial={demoSnapshot(parent ? "parent" : "child")} demo initialKid={initialKid} initialOverlay={initialOverlay} />
    </>
  );
}
