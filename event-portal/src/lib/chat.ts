import "server-only";
import { db, rows } from "./db";
import type { ChatMessage } from "./model";
import { PARTICIPANT_COLUMNS, toPerson, type EventRow, type ParticipantRow } from "./viewer";

export type Feed = { rev: number; messages: ChatMessage[]; more: boolean };
export const PAGE = 100;
export const PAGE_MAX = 1000;

/** 新しいほうから limit 件。非表示の投稿と、非表示の参加者の投稿は除く */
export async function loadFeed(event: EventRow, meId: string | null, limit = PAGE): Promise<Feed> {
  const n = Math.max(PAGE, Math.min(PAGE_MAX, Math.floor(limit) || PAGE));
  const data = rows(
    await db()
      .from("evp_messages")
      .select(`id, body, created_at, author:evp_participants!inner(${PARTICIPANT_COLUMNS}), reactions:evp_reactions(participant_id, by:evp_participants!inner(hidden))`)
      .eq("event_id", event.id)
      .eq("hidden", false)
      .eq("author.hidden", false)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(Math.min(n + 1, PAGE_MAX)),
  ) as unknown as { id: string; body: string; created_at: string; author: ParticipantRow; reactions: { participant_id: string; by: { hidden: boolean } }[] }[];
  const messages = data.slice(0, n).reverse().map((m) => ({
    id: m.id,
    body: m.body,
    at: m.created_at,
    mine: m.author.id === meId,
    author: { ...toPerson(m.author), bio: "" },
    // 非表示にした参加者の♡は数えない
    hearts: m.reactions.filter((r) => !r.by.hidden).length,
    hearted: m.reactions.some((r) => r.participant_id === meId),
  }));
  // rev は投稿より先に読んだ値。読み込み中に増えた分は、次の確認で必ず拾える
  return { rev: event.chat_rev, messages, more: data.length > n };
}
