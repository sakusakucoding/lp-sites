import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireAdmin } from "./admin";
import { db } from "./db";
import { isUuid } from "./model";
import { EVENT_COLUMNS, sortPages, type EventRow } from "./viewer";

/** 管理画面のイベント。管理者かどうかも、ここで必ず確かめる */
export const adminEvent = cache(async (id: string): Promise<EventRow> => {
  await requireAdmin();
  if (!isUuid(id)) notFound();
  const { data, error } = await db().from("evp_events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`db: ${error.message}`);
  if (!data) notFound();
  return sortPages(data as unknown as EventRow);
});
