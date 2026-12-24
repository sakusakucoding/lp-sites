import type { Metadata } from "next";
import { loadFeed } from "@/lib/chat";
import { getMe, getTab } from "@/lib/viewer";
import { Chat } from "@/ui/chat";

export const metadata: Metadata = { title: "チャット" };

export default async function ChatPage({ params }: { params: Promise<{ code: string }> }) {
  const { event, page } = await getTab((await params).code, "chat");
  const me = await getMe(event.id);
  return (
    <>
      <h1 className="sr-only">{page.title}</h1>
      <Chat code={event.code} initial={await loadFeed(event, me?.id ?? null)} me={me ? { id: me.id, hidden: me.hidden } : null} />
    </>
  );
}
