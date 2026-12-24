import { notFound } from "next/navigation";
import { addDays, emptyDraft, jstToday, type Run } from "@/lib/model";
import { Calendar, RunList, WeekSummary } from "../ui/runs";
import { Nav } from "../ui/nav";
import { DemoForms } from "./demo-forms";

// 画面の確認用。開発中だけ開ける。何も保存しない
export default function DemoPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const today = jstToday();
  const run = (id: string, back: number, km: number, sec: number, kind: Run["kind"], memo = ""): Run => ({
    id, ran_on: addDays(today, -back), started_at: null, distance_km: km, duration_sec: sec, avg_hr: 148, kind, effort: 5, memo, source: "manual",
  });
  const runs = [run("1", 0, 5.02, 1900, "jog", "足が軽かった"), run("2", 2, 12, 4560, "long"), run("3", 6, 8, 2700, "workout")];
  return (
    <main className="page">
      <h1 className="title">GOARUN（見本）</h1>
      <WeekSummary today={today} runs={runs} />
      <Calendar month={today.slice(0, 7)} today={today} runs={runs} />
      <section className="card"><RunList runs={runs} /></section>
      <DemoForms draft={emptyDraft(today)} />
      <Nav current="/" />
    </main>
  );
}
