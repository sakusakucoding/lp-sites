"use server";

import { redirect } from "next/navigation";
import { findEvent } from "@/lib/viewer";

export type OpenState = { error?: string; code?: string };

export async function openEvent(_prev: OpenState, form: FormData): Promise<OpenState> {
  const code = String(form.get("code") ?? "").slice(0, 100);
  if (!code.trim()) return { error: "イベントIDを入力してください。" };
  const event = await findEvent(code);
  // 「無い」と「非公開」は区別しない（非公開のイベントがあることを知らせない）
  if (!event) return { error: "このIDのイベントは見つかりません。文字を確かめて、もう一度入力してください。", code };
  redirect(`/e/${event.code}`);
}
