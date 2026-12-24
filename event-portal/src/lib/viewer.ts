import "server-only";
import { cache } from "react";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { currentAdmin } from "./admin";
import { db, rows } from "./db";
import { sha256 } from "./secret";
import { normalizeCode, type Block, type Icon, type Person, type PageKind, type ScheduleItem, type Tab } from "./model";

// 参加者側の読み込み。ここを通ったイベントは「公開中」か「管理者がプレビュー中」のどちらか。

export type Page = Tab & { sort: number; blocks: Block[] };
export type EventRow = {
  id: string;
  code: string;
  title: string;
  published: boolean;
  starts_at: string | null;
  ends_at: string | null;
  venue: string;
  venue_url: string | null;
  purpose: string;
  schedule: ScheduleItem[];
  notes: string;
  photo_url: string | null;
  photo_note: string;
  photo_pass: string | null;
  chat_rev: number;
  pages: Page[];
};
export const EVENT_COLUMNS =
  "id, code, title, published, starts_at, ends_at, venue, venue_url, purpose, schedule, notes, photo_url, photo_note, photo_pass, chat_rev, pages:evp_pages(id, kind, title, visible, sort, blocks)";

export const sortPages = (e: EventRow): EventRow => ({ ...e, pages: [...e.pages].sort((a, b) => a.sort - b.sort) });

/** イベントIDから読む。無い・非公開は区別せず null（非公開は管理者だけが見られる） */
export const findEvent = cache(async (rawCode: string): Promise<EventRow | null> => {
  const code = normalizeCode(rawCode);
  if (!code) return null;
  const { data, error } = await db().from("evp_events").select(EVENT_COLUMNS).eq("code", code).maybeSingle();
  if (error) throw new Error(`db: ${error.message}`);
  if (!data) return null;
  const event = sortPages(data as unknown as EventRow);
  if (!event.published && !(await currentAdmin())) return null;
  return event;
});

export async function getEvent(code: string): Promise<EventRow> {
  return (await findEvent(code)) ?? notFound();
}

/** 表示中の標準タブを開く。非表示なら、URL を直接開いても見せない */
export async function getTab(code: string, kind: Exclude<PageKind, "custom">) {
  const event = await getEvent(code);
  const page = event.pages.find((p) => p.kind === kind && p.visible) ?? notFound();
  return { event, page };
}

export const hasTab = (e: EventRow, kind: PageKind) => e.pages.some((p) => p.kind === kind && p.visible);
/** 参加者登録は、参加者一覧かチャットを使うイベントだけで受け付ける */
export const canRegister = (e: EventRow) => hasTab(e, "participants") || hasTab(e, "chat");

// ---- 参加者

export type ParticipantRow = {
  id: string;
  nickname: string;
  bio: string;
  icon_kind: "default" | "standard" | "custom";
  icon_no: number | null;
  color_no: number | null;
  icon_path: string | null;
  icon_hidden: boolean;
  hidden: boolean;
  created_at: string;
};
export const PARTICIPANT_COLUMNS =
  "id, nickname, bio, icon_kind, icon_no, color_no, icon_path, icon_hidden, hidden, created_at";

export function toIcon(p: ParticipantRow): Icon {
  // 管理者が非表示にするのは本人の画像だけ。標準アイコンに替えれば、また表示される
  if (p.icon_hidden && p.icon_kind === "custom") return { kind: "default", color: p.color_no };
  if (p.icon_kind === "standard") return { kind: "standard", no: p.icon_no!, color: p.color_no! };
  // ファイル名はアップロードのたびに変わるので、そのままキャッシュの目印にする
  if (p.icon_kind === "custom") return { kind: "custom", v: p.icon_path!.split("/").pop()!.slice(0, 8), color: p.color_no };
  return { kind: "default", color: p.color_no };
}
/** 画面に渡してよい項目だけにする */
export const toPerson = (p: ParticipantRow): Person => ({ id: p.id, nickname: p.nickname, bio: p.bio, icon: toIcon(p) });

// ---- 本人の端末の識別
// 登録したときに、推測できない印を httpOnly Cookie に入れる（スクリプトからは読めない）。
// DB にはイベントIDと混ぜたハッシュだけを置くので、DB を見ても元の印や、別イベントの同じ人は分からない。

const DEVICE = "evp_device";
export const ownerHash = (eventId: string, token: string) => sha256(`${eventId}:${token}`);

export async function deviceToken(): Promise<string | null> {
  const v = (await cookies()).get(DEVICE)?.value;
  return v && /^[\w-]{43}$/.test(v) ? v : null;
}

/** 印がなければ作る。使うたびに期限を延ばす（サーバーアクションの中からだけ呼べる） */
export async function ensureDeviceToken(): Promise<string> {
  const token = (await deviceToken()) ?? randomBytes(32).toString("base64url");
  (await cookies()).set(DEVICE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 400 * 24 * 3600, // ブラウザが許す上限
  });
  return token;
}

/** このイベントでの自分。未登録なら null */
export const getMe = cache(async (eventId: string): Promise<ParticipantRow | null> => {
  const token = await deviceToken();
  if (!token) return null;
  const { data, error } = await db()
    .from("evp_participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("event_id", eventId)
    .eq("owner_hash", ownerHash(eventId, token))
    .maybeSingle();
  if (error) throw new Error(`db: ${error.message}`);
  return data as ParticipantRow | null;
});

export async function listPeople(eventId: string): Promise<Person[]> {
  const data = rows(
    await db()
      .from("evp_participants")
      .select(PARTICIPANT_COLUMNS)
      .eq("event_id", eventId)
      .eq("hidden", false)
      .order("created_at")
      .limit(1000),
  ) as ParticipantRow[];
  return data.map(toPerson);
}

/** 管理画面用。非表示の状態も渡す。非表示にした画像も、戻すかどうかを判断できるよう管理者には見せる */
export const toAdminPerson = (p: ParticipantRow) => ({
  ...toPerson({ ...p, icon_hidden: false }),
  hidden: p.hidden,
  iconHidden: p.icon_hidden,
  custom: p.icon_kind === "custom",
});
