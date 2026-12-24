import { redirect } from "next/navigation";
import { tabPath } from "@/lib/model";
import { getEvent } from "@/lib/viewer";

/** 案内に載せる URL。いちばん左のタブを開く */
export default async function EventPage({ params }: { params: Promise<{ code: string }> }) {
  const event = await getEvent((await params).code);
  const first = event.pages.find((p) => p.visible);
  if (first) redirect(`/e/${event.code}/${tabPath(first)}`);
  return <p className="empty">まだ公開されているページがありません。</p>;
}
