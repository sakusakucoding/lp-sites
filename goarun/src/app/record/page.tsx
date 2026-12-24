import Link from "next/link";
import { requireMember } from "@/lib/data";
import { emptyDraft, jstToday } from "@/lib/model";
import { readScreenshot, saveRun } from "../actions";
import { RunForm } from "./run-form";

export const metadata = { title: "記録" };
// AI の返事を待てるようにする
export const maxDuration = 60;

export default async function RecordPage() {
  await requireMember();
  return (
    <main className="page">
      <header className="row">
        <h1 className="title">記録</h1>
        <Link className="link" href="/">もどる</Link>
      </header>
      <RunForm initial={emptyDraft(jstToday())} id={null} save={saveRun} read={readScreenshot} />
    </main>
  );
}
