import { db } from "@/lib/db";
import { loadFeed } from "@/lib/chat";
import { isUuid, len, LIMITS, text } from "@/lib/model";
import { findEvent, getMe, hasTab } from "@/lib/viewer";

// チャットの読み込み・投稿・削除・♡。画面は数秒おきに GET し、rev が同じなら 204 だけを受け取る。

type Ctx = { params: Promise<{ code: string }> };
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status: number) => json({ error }, status);

async function chatEvent({ params }: Ctx) {
  const event = await findEvent((await params).code);
  return event && hasTab(event, "chat") ? event : null;
}

/** ほかのサイトからの書き込みを受け付けない */
function crossSite(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !origin || new URL(origin).host !== host;
}

export async function GET(req: Request, ctx: Ctx) {
  const event = await chatEvent(ctx);
  if (!event) return fail("gone", 404);
  const q = new URL(req.url).searchParams;
  if (q.get("rev") === String(event.chat_rev)) return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const me = await getMe(event.id);
  return json(await loadFeed(event, me?.id ?? null, Number(q.get("limit"))));
}

const POST_ERRORS: Record<string, [string, number]> = {
  not_registered: ["参加者登録をすると投稿できます。", 403],
  hidden: ["運営の判断で、投稿できない状態になっています。", 403],
  too_fast: ["投稿が続いています。少し間をあけてください。", 429],
};

export async function POST(req: Request, ctx: Ctx) {
  if (crossSite(req)) return fail("forbidden", 403);
  const event = await chatEvent(ctx);
  if (!event) return fail("このイベントのチャットは、いま開かれていません。", 404);
  const input = (await req.json().catch(() => null)) as { id?: unknown; body?: unknown } | null;
  const body = text(input?.body);
  if (!isUuid(input?.id) || !body) return fail("メッセージを入力してください。", 400);
  if (len(body) > LIMITS.message) return fail(`${LIMITS.message}文字以内で入力してください。`, 400);
  const me = await getMe(event.id);
  if (!me) return fail(...POST_ERRORS.not_registered);
  const { data, error } = await db().rpc("evp_post_message", { p_event: event.id, p_participant: me.id, p_id: input.id, p_body: body });
  if (error) {
    console.error("evp_post_message", error.message);
    return fail("送れませんでした。もう一度お試しください。", 500);
  }
  return data === "ok" ? json({ ok: true }) : fail(...(POST_ERRORS[data as string] ?? ["送れませんでした。", 500]));
}

/** ♡を付ける・外す。同じ操作を何度送っても結果は同じ */
export async function PUT(req: Request, ctx: Ctx) {
  if (crossSite(req)) return fail("forbidden", 403);
  const event = await chatEvent(ctx);
  if (!event) return fail("このイベントのチャットは、いま開かれていません。", 404);
  const input = (await req.json().catch(() => null)) as { id?: unknown; heart?: unknown } | null;
  if (!isUuid(input?.id) || typeof input.heart !== "boolean") return fail("forbidden", 400);
  const me = await getMe(event.id);
  if (!me) return fail(...POST_ERRORS.not_registered);
  if (me.hidden) return fail(...POST_ERRORS.hidden);
  const hit = await db().rpc("evp_hit", { p_key: `heart:${me.id}`, p_limit: 60, p_window: 60 });
  if (hit.data === false) return fail(...POST_ERRORS.too_fast);
  // このイベントの、見えている投稿だけ
  const target = await db().from("evp_messages").select("id, author:evp_participants!inner(hidden)")
    .eq("id", input.id).eq("event_id", event.id).eq("hidden", false).eq("author.hidden", false).maybeSingle();
  if (!target.data) return fail("この投稿はもうありません。", 404);
  const row = { event_id: event.id, message_id: input.id, participant_id: me.id };
  const { error } = input.heart
    ? await db().from("evp_reactions").upsert(row, { onConflict: "message_id,participant_id", ignoreDuplicates: true })
    : await db().from("evp_reactions").delete().match(row);
  if (error) {
    console.error("evp_reactions", error.message);
    return fail("送れませんでした。もう一度お試しください。", 500);
  }
  return json({ ok: true });
}

/** 自分の投稿だけを消せる */
export async function DELETE(req: Request, ctx: Ctx) {
  if (crossSite(req)) return fail("forbidden", 403);
  const event = await chatEvent(ctx);
  const input = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const me = event && (await getMe(event.id));
  if (!me || !isUuid(input?.id)) return fail("消せませんでした。", 404);
  const { data } = await db()
    .from("evp_messages")
    .delete()
    .eq("id", input.id)
    .eq("event_id", event.id)
    .eq("participant_id", me.id)
    .select("id");
  return data?.length ? json({ ok: true }) : fail("消せませんでした。", 404);
}
