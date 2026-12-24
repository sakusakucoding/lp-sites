"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { dropIcon, storeIcon } from "@/lib/icon";
import { InputError, isInt, parseProfile } from "@/lib/model";
import { hit, ipKey } from "@/lib/secret";
import { canRegister, ensureDeviceToken, getEvent, getMe, hasTab, ownerHash, type EventRow } from "@/lib/viewer";

export type SaveState = { error?: string };

const back = (event: EventRow, from: unknown) =>
  `/e/${event.code}/${from === "chat" && hasTab(event, "chat") ? "chat" : hasTab(event, "participants") ? "participants" : "me"}`;

/** 登録と編集。どの参加者を直すかは画面から受け取らず、Cookie の印から決める */
export async function saveProfile(code: string, _prev: SaveState, form: FormData): Promise<SaveState> {
  const event = await getEvent(code);
  if (!canRegister(event)) notFound();
  const me = await getMe(event.id);
  let uploaded: string | null = null;
  try {
    const profile = parseProfile({ nickname: form.get("nickname"), bio: form.get("bio") });
    const kind = form.get("icon_kind");
    const color = Number(form.get("color_no"));
    const no = Number(form.get("icon_no"));
    const file = form.get("icon_file");
    const icon = { icon_kind: "default", icon_no: null as number | null, color_no: isInt(color, 1, 9) ? color : null, icon_path: null as string | null };
    if (kind === "standard") {
      if (!isInt(no, 1, 18) || !icon.color_no) throw new InputError("アイコンの絵柄と色を選んでください。");
      Object.assign(icon, { icon_kind: "standard", icon_no: no });
    } else if (kind === "custom") {
      const isNew = file instanceof File && file.size > 0;
      if (!isNew && !me?.icon_path) throw new InputError("アイコンにする画像を選んでください。");
      // 同じ会場の人は同じ接続元になるので、上限は人数分の余裕を持たせる
      if (isNew && !(await hit(`icon:${event.id}:${await ipKey()}`, 400, 3600))) throw new InputError("画像の登録が集中しています。少し時間をおいてお試しください。");
      if (isNew) uploaded = await storeIcon(event.id, file);
      Object.assign(icon, { icon_kind: "custom", icon_path: uploaded ?? me!.icon_path });
    }

    if (!me && !(await hit(`reg:${event.id}:${await ipKey()}`, 400, 3600))) throw new InputError("登録が集中しています。少し時間をおいてお試しください。");
    const owner = ownerHash(event.id, await ensureDeviceToken());
    // 二重に送られても1人として扱う
    const { error } = await db()
      .from("evp_participants")
      .upsert({ event_id: event.id, owner_hash: owner, ...profile, ...icon }, { onConflict: "event_id,owner_hash" });
    if (error) throw new Error(`db: ${error.message}`);
    if (me?.icon_path && me.icon_path !== icon.icon_path) await dropIcon(me.icon_path);
  } catch (e) {
    await dropIcon(uploaded);
    if (e instanceof InputError) return { error: e.message };
    console.error("saveProfile", e);
    return { error: "保存できませんでした。もう一度お試しください。" };
  }
  revalidatePath(`/e/${event.code}`, "layout");
  redirect(back(event, form.get("from")));
}

export async function deleteProfile(code: string): Promise<SaveState> {
  const event = await getEvent(code);
  const me = await getMe(event.id);
  if (me) {
    const { error } = await db().from("evp_participants").delete().eq("id", me.id).eq("event_id", event.id);
    if (error) return { error: "削除できませんでした。もう一度お試しください。" };
    await dropIcon(me.icon_path);
  }
  revalidatePath(`/e/${event.code}`, "layout");
  redirect(back(event, null));
}
