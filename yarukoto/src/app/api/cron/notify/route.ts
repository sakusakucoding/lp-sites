import webpush from "web-push";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "@/lib/supabase/env";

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
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!env || !pub || !priv) return new Response("not configured", { status: 500 });
  webpush.setVapidDetails("https://yarukoto-alpha.vercel.app", pub, priv);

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
    const payload = JSON.stringify({ title: "承認待ちがあります", body: `${parts.join("・")}の申請が届いています`, url: "/" });
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: 60 * 60 * 6 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        await supabase.rpc("ykc_push_drop", { p_secret: secret, p_endpoint: t.endpoint });
        dropped++;
      } else {
        console.error("ykc push send", code, (e as Error).message);
      }
    }
  }
  return Response.json({ sent, dropped });
}
