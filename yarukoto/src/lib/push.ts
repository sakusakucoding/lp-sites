import webpush from "web-push";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** VAPID の鍵が環境変数にそろっていれば true（そろっていなければ通知は送らない） */
export function pushReady(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails("https://yarukoto-alpha.vercel.app", pub, priv);
  return true;
}

/** 1台に送る。届かなくなった端末（404/410）なら "gone"、そのほかの失敗は "error" */
export async function sendPush(t: PushTarget, payload: PushPayload, ttl: number): Promise<"ok" | "gone" | "error"> {
  try {
    await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, JSON.stringify(payload), { TTL: ttl });
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return "gone";
    console.error("ykc push send", code, (e as Error).message);
    return "error";
  }
}
