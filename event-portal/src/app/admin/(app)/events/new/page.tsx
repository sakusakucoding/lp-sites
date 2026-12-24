import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { NewEventForm } from "@/ui/admin/new-event";

export const metadata: Metadata = { title: "新しいイベント" };

export default async function NewEventPage() {
  await requireAdmin();
  return (
    <main className="ad-main narrow stack">
      <h1 className="section-title">新しいイベント</h1>
      <NewEventForm />
    </main>
  );
}
