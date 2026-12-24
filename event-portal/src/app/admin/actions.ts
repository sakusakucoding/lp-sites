"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { db, FILES } from "@/lib/db";
import { dropIcon } from "@/lib/icon";
import {
  FILE_MAX_BYTES, FILE_TYPES, fromLocalInput, httpUrl, InputError, isUuid, len, LIMITS, line, normalizeCode,
  parseBlocks, parseProfile, parseSchedule, text, type Block,
} from "@/lib/model";
import type { FileRow } from "@/lib/resources";

// 管理者の操作。どれも先頭で requireAdmin を通り、触る行は必ず event_id でも絞る。

export type Result = { error?: string };

async function run(work: () => Promise<void>): Promise<Result> {
  await requireAdmin();
  try {
    await work();
  } catch (e) {
    if (e instanceof InputError) return { error: e.message };
    console.error("admin action", e);
    return { error: "保存できませんでした。もう一度お試しください。" };
  }
  refresh();
  return {};
}
function ok(r: { error: { message: string; code?: string } | null }) {
  if (r.error) throw new Error(`db: ${r.error.message}`);
}
const need = (cond: boolean, message: string) => {
  if (!cond) throw new InputError(message);
};
const uuid = (v: unknown): string => {
  need(isUuid(v), "対象が見つかりません。画面を読み込み直してください。");
  return v as string;
};
const limit = (s: string, max: number, name: string) => {
  need(len(s) <= max, `${name}は${max}文字以内で入力してください。`);
  return s;
};
const optionalUrl = (v: unknown, name: string): string | null => {
  if (!line(v)) return null;
  const url = httpUrl(v);
  need(url !== null, `${name}は https:// から始まるURLを入力してください。`);
  return url;
};
const CODE_HELP = "イベントIDは、半角の英小文字・数字・ハイフンで4〜32文字にしてください（ハイフンは先頭と末尾には使えません）。";

// ---- イベント

export async function createEvent(_prev: Result & { code?: string; title?: string }, form: FormData): Promise<Result & { code?: string; title?: string }> {
  await requireAdmin();
  const title = line(form.get("title"));
  const raw = String(form.get("code") ?? "");
  const back = { code: raw, title };
  const code = normalizeCode(raw);
  if (!title || len(title) > LIMITS.title) return { ...back, error: `イベント名は1〜${LIMITS.title}文字で入力してください。` };
  if (!code) return { ...back, error: CODE_HELP };
  const { data, error } = await db().from("evp_events").insert({ code, title }).select("id").single();
  if (error?.code === "23505") return { ...back, error: "このイベントIDは、すでに使われています。別のIDにしてください。" };
  if (error) {
    console.error("createEvent", error.message);
    return { ...back, error: "作成できませんでした。もう一度お試しください。" };
  }
  redirect(`/admin/events/${data.id}`);
}

export async function saveBasics(eventId: string, v: { title: string; code: string }) {
  return run(async () => {
    const id = uuid(eventId);
    const title = limit(line(v.title), LIMITS.title, "イベント名");
    need(title !== "", "イベント名を入力してください。");
    const code = normalizeCode(v.code);
    if (!code) throw new InputError(CODE_HELP);
    const { data: now } = await db().from("evp_events").select("code, published").eq("id", id).single();
    // 公開後に変えると、案内済みのURLが開けなくなる
    need(!now?.published || now.code === code, "公開中はイベントIDを変えられません。いったん非公開にしてください。");
    const r = await db().from("evp_events").update({ title, code }).eq("id", id);
    need(r.error?.code !== "23505", "このイベントIDは、すでに使われています。別のIDにしてください。");
    ok(r);
  });
}

export async function setPublished(eventId: string, published: boolean) {
  return run(async () => ok(await db().from("evp_events").update({ published: published === true }).eq("id", uuid(eventId))));
}

export async function saveOverview(
  eventId: string,
  v: { starts: string; ends: string; venue: string; venueUrl: string; purpose: string; schedule: unknown; notes: string },
) {
  return run(async () => {
    const starts_at = fromLocalInput(v.starts);
    const ends_at = fromLocalInput(v.ends);
    need(!ends_at || Boolean(starts_at), "開始日時を入力してください。");
    need(!starts_at || !ends_at || ends_at >= starts_at, "終了日時は、開始日時より後にしてください。");
    ok(await db().from("evp_events").update({
      starts_at,
      ends_at,
      venue: limit(text(v.venue), LIMITS.venue, "会場"),
      venue_url: optionalUrl(v.venueUrl, "地図のリンク"),
      purpose: limit(text(v.purpose), LIMITS.long, "開催趣旨"),
      schedule: parseSchedule(v.schedule),
      notes: limit(text(v.notes), LIMITS.long, "注意事項"),
    }).eq("id", uuid(eventId)));
  });
}

// ---- タブ・独自ページ

export async function saveTabs(eventId: string, tabs: { id: string; visible: boolean }[]) {
  return run(async () => {
    const event = uuid(eventId);
    const ids = tabs.map((t) => uuid(t.id));
    for (const visible of [true, false]) {
      const target = tabs.filter((t) => (t.visible === true) === visible).map((t) => t.id);
      if (target.length) ok(await db().from("evp_pages").update({ visible }).eq("event_id", event).in("id", target));
    }
    ok(await db().rpc("evp_sort_pages", { p_event: event, p_ids: ids }));
  });
}

export async function addPage(eventId: string, _prev: Result, form: FormData): Promise<Result> {
  let pageId = "";
  const r = await run(async () => {
    const event = uuid(eventId);
    const title = limit(line(form.get("title")), LIMITS.pageTitle, "ページ名");
    need(title !== "", "ページ名を入力してください。");
    const { data, error } = await db().from("evp_pages").select("sort").eq("event_id", event).order("sort", { ascending: false });
    ok({ error });
    need((data ?? []).length < 24, "ページは20個まで追加できます。");
    // 書きかけのページが見えないよう、はじめは非表示にしておく
    const made = await db().from("evp_pages").insert({ event_id: event, kind: "custom", title, visible: false, sort: (data?.[0]?.sort ?? 0) + 1 }).select("id").single();
    ok(made);
    pageId = made.data!.id;
  });
  if (r.error) return r;
  redirect(`/admin/events/${eventId}/p/${pageId}`);
}

export async function savePage(eventId: string, pageId: string, v: { title: string; visible: boolean; blocks: Block[] }) {
  return run(async () => {
    const event = uuid(eventId);
    const title = limit(line(v.title), LIMITS.pageTitle, "ページ名");
    need(title !== "", "ページ名を入力してください。");
    const blocks = parseBlocks(v.blocks);
    ok(await db().from("evp_pages").update({ title, visible: v.visible === true, blocks }).eq("id", uuid(pageId)).eq("event_id", event).eq("kind", "custom"));
    await sweepFiles(event);
  });
}

export async function deletePage(eventId: string, pageId: string): Promise<Result> {
  const r = await run(async () => {
    const event = uuid(eventId);
    ok(await db().from("evp_pages").delete().eq("id", uuid(pageId)).eq("event_id", event).eq("kind", "custom"));
    await sweepFiles(event);
  });
  if (r.error) return r;
  redirect(`/admin/events/${eventId}`);
}

// ---- 資料のアップロード。大きなファイルは Vercel を通せないので、1回だけ使える送り先を渡してブラウザから直接送る

export async function startUpload(eventId: string, v: { size: number; type: string }): Promise<{ error?: string; path?: string; url?: string }> {
  let out: { path?: string; url?: string } = {};
  const r = await run(async () => {
    const event = uuid(eventId);
    need(v.type in FILE_TYPES, "使えるのは、PDF・画像（PNG・JPEG・WebP・GIF）・PowerPoint・Word・Excel です。");
    need(v.size > 0 && v.size <= FILE_MAX_BYTES, "ファイルは50MBまでです。大きいものは Google Drive などに置き、リンクとして追加してください。");
    const path = `${event}/${randomUUID()}`;
    const { data, error } = await db().storage.from(FILES).createSignedUploadUrl(path);
    if (error) throw new Error(`storage: ${error.message}`);
    out = { path, url: data.signedUrl };
  });
  return r.error ? r : out;
}

/** 届いたファイルを確かめて登録する。大きさと形式は、画面の申告ではなく保存されたものから読む */
export async function finishUpload(eventId: string, v: { path: string; name: string }): Promise<{ error?: string; file?: FileRow }> {
  let file: FileRow | undefined;
  const r = await run(async () => {
    const event = uuid(eventId);
    const [dir, base] = String(v.path).split("/");
    need(dir === event && isUuid(base), "アップロードをやり直してください。");
    const { data: info, error } = await db().storage.from(FILES).info(`${event}/${base}`);
    if (error || !info) throw new InputError("アップロードが完了していません。もう一度お試しください。");
    const name = Array.from(line(v.name)).slice(-200).join("") || "file";
    const row = await db().from("evp_files")
      .insert({ event_id: event, path: `${event}/${base}`, name, mime: info.contentType ?? "application/octet-stream", size: info.size ?? 0 })
      .select("id, name, mime, size").single();
    ok(row);
    file = row.data as FileRow;
  });
  return r.error ? r : { file };
}

/** どこにも載っていない資料を片付ける。失敗しても、次の保存のときにまた試す */
async function sweepFiles(eventId: string) {
  const { data } = await db().rpc("evp_unused_files", { p_event: eventId });
  const files = (data ?? []) as { id: string; path: string }[];
  if (!files.length) return;
  const { error } = await db().storage.from(FILES).remove(files.map((f) => f.path));
  if (error) return console.error("sweepFiles", error.message);
  await db().from("evp_files").delete().eq("event_id", eventId).in("id", files.map((f) => f.id));
}

// ---- 資料・リンク

export async function saveResource(
  eventId: string,
  v: { id: string | null; title: string; note: string; url: string | null; fileId: string | null; visible: boolean },
) {
  return run(async () => {
    const event = uuid(eventId);
    const title = limit(line(v.title), LIMITS.resourceTitle, "タイトル");
    need(title !== "", "タイトルを入力してください。");
    const url = v.fileId ? null : optionalUrl(v.url, "リンク");
    need(Boolean(v.fileId || url), "リンクのURLを入力するか、ファイルを選んでください。");
    const row = { title, note: limit(line(v.note), LIMITS.resourceNote, "説明"), url, file_id: v.fileId ? uuid(v.fileId) : null, visible: v.visible === true };
    if (v.id) {
      ok(await db().from("evp_resources").update(row).eq("id", uuid(v.id)).eq("event_id", event));
    } else {
      const { data } = await db().from("evp_resources").select("sort").eq("event_id", event).order("sort", { ascending: false }).limit(1);
      ok(await db().from("evp_resources").insert({ event_id: event, ...row, sort: (data?.[0]?.sort ?? 0) + 1 }));
    }
    await sweepFiles(event);
  });
}

export async function deleteResource(eventId: string, id: string) {
  return run(async () => {
    const event = uuid(eventId);
    ok(await db().from("evp_resources").delete().eq("id", uuid(id)).eq("event_id", event));
    await sweepFiles(event);
  });
}

export async function sortResources(eventId: string, ids: string[]) {
  return run(async () => ok(await db().rpc("evp_sort_resources", { p_event: uuid(eventId), p_ids: ids.map(uuid) })));
}

export async function savePhotos(eventId: string, v: { url: string; note: string; pass: string }) {
  return run(async () => {
    const pass = String(v.pass).normalize("NFKC").trim();
    need(pass === "" || /^[0-9]{4}$/.test(pass), "合言葉は数字4桁で入力してください。");
    ok(await db().from("evp_events").update({
      photo_url: optionalUrl(v.url, "写真の共有リンク"),
      photo_note: limit(text(v.note), LIMITS.photoNote, "写真の注意書き"),
      photo_pass: pass || null,
    }).eq("id", uuid(eventId)));
  });
}

// ---- 参加者・チャット

export async function saveParticipant(
  eventId: string,
  id: string,
  v: { nickname: string; bio: string; hidden: boolean; iconHidden: boolean; clearIcon: boolean },
) {
  return run(async () => {
    const event = uuid(eventId);
    const { data: now } = await db().from("evp_participants").select("icon_path").eq("id", uuid(id)).eq("event_id", event).maybeSingle();
    if (!now) throw new InputError("この参加者は、もう登録を削除しています。");
    ok(await db().from("evp_participants").update({
      ...parseProfile(v),
      hidden: v.hidden === true,
      icon_hidden: v.iconHidden === true,
      ...(v.clearIcon === true ? { icon_kind: "default", icon_no: null, icon_path: null } : {}),
    }).eq("id", id).eq("event_id", event));
    if (v.clearIcon === true) await dropIcon(now.icon_path);
  });
}

export async function deleteParticipant(eventId: string, id: string) {
  return run(async () => {
    const r = await db().from("evp_participants").delete().eq("id", uuid(id)).eq("event_id", uuid(eventId)).select("icon_path");
    ok(r);
    await dropIcon(r.data?.[0]?.icon_path);
  });
}

export async function setMessageHidden(eventId: string, id: string, hidden: boolean) {
  return run(async () => ok(await db().from("evp_messages").update({ hidden: hidden === true }).eq("id", uuid(id)).eq("event_id", uuid(eventId))));
}
