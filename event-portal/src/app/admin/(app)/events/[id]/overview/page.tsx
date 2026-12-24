import { adminEvent } from "@/lib/admin-data";
import { toLocalInput } from "@/lib/model";
import { OverviewForm } from "@/ui/admin/overview";

export default async function OverviewAdmin({ params }: { params: Promise<{ id: string }> }) {
  const e = await adminEvent((await params).id);
  return (
    <OverviewForm id={e.id} initial={{
      starts: toLocalInput(e.starts_at), ends: toLocalInput(e.ends_at), venue: e.venue, venueUrl: e.venue_url ?? "",
      purpose: e.purpose, schedule: e.schedule, notes: e.notes,
    }} />
  );
}
