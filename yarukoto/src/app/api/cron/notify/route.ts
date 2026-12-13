import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";
import { pushReady, sendPush } from "@/lib/push";

// 毎日20時（日本時間）に Vercel の定期実行から呼ばれ、承認待ちがある家族の親のスマホへ通知する。
// DB の鍵は持たず、CRON_SECRET を合言葉に ykc_push_digest / ykc_push_drop を呼ぶ。
export const dynamic = "force-dynamic";

type Target = { endpoint: string; p256dh: string; auth: string; checks: number; requests: number };

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const env = supabaseEnv();
  if (!env || !pushReady()) return new Response("not configured", { status: 500 });

  const supabase = createClient(env.url, env.key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("ykc_push_digest", { p_secret: secret });
  if (error) {
    console.error("ykc push digest", error.message);
    return new Response("digest failed", { status: 500 });
  }

  let sent = 0;
  let dropped = 0;
  for (const t of (data ?? []) as Target[]) {
    const parts = [t.checks ? `やること ${t.checks}件` : "", t.requests ? `交換 ${t.requests}件` : ""].filter(Boolean);
    const r = await sendPush(t, { title: "承認待ちがあります", body: `${parts.join("・")}の申請が届いています`, url: "/", tag: "ykc-approvals" }, 60 * 60 * 6);
    if (r === "ok") sent++;
    else if (r === "gone") {
      await supabase.rpc("ykc_push_drop", { p_secret: secret, p_endpoint: t.endpoint });
      dropped++;
    }
  }
  return Response.json({ sent, dropped });
}
