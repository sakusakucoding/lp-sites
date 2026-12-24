import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data";
import { defaultSlot, jstToday, SLOTS, type Slot } from "@/lib/model";
import { estimate, saveMeal } from "../actions";
import { RecordForm } from "./record-form";

export const metadata = { title: "記録" };
// AI の返事を待てるようにする
export const maxDuration = 45;

export default async function RecordPage({ searchParams }: { searchParams: Promise<{ slot?: string }> }) {
  const { member } = await getViewer();
  if (!member) redirect("/");
  const { slot } = await searchParams;
  const initial = SLOTS.includes(slot as Slot) ? (slot as Slot) : defaultSlot();
  // 入力を始めた時点の日付（日本時間）。0時をまたいでも、この日の記録になる
  const today = jstToday();
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">記録</h1>
        <Link className="link" href="/">もどる</Link>
      </header>
      <RecordForm initialSlot={initial} initialDate={today} estimate={estimate} save={saveMeal} />
    </main>
  );
}
