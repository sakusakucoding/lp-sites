"use client";

import { useEffect, useRef, useState } from "react";
import { acceptSession } from "@/app/admin/login/actions";

export function Callback() {
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname); // トークンを履歴に残さない
    const access = hash.get("access_token");
    const refresh = hash.get("refresh_token");
    if (!access || !refresh) return window.location.replace("/admin/login?error=link");
    acceptSession(access, refresh).catch(() => setFailed(true));
  }, []);
  return failed ? <p>ログインできませんでした。<a href="/admin/login">もう一度メールを送る</a></p> : <p>ログインしています…</p>;
}
