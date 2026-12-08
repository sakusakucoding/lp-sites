import type { Metadata } from "next";
import { connection } from "next/server";
import { demoSnapshot } from "@/lib/demo";
import { App } from "../ui/app";

export const metadata: Metadata = { title: "デモ", robots: { index: false, follow: false } };

/** 確認用のデモ。見本データで表示し、操作しても保存しない。/demo は子ども、/demo?role=parent は親の画面 */
export default async function Demo({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  await connection(); // 今日の日付で毎回つくる
  const parent = (await searchParams).role === "parent";
  return (
    <>
      <p className="demo-bar">デモ（見本データ）：操作しても保存されません</p>
      <App initial={demoSnapshot(parent ? "parent" : "child")} demo />
    </>
  );
}
