"use client";

import { useEffect, useState } from "react";
import { acceptSession } from "@/app/login/actions";

export function Callback() {
  const [message, setMessage] = useState("ログインしています…");
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname); // トークンを履歴に残さない
    const access = hash.get("access_token");
    const refresh = hash.get("refresh_token");
    if (!access || !refresh) {
      window.location.replace("/login?error=link");
      return;
    }
    acceptSession(access, refresh).catch(() => setMessage("ログインできませんでした。"));
  }, []);
  return <>{message}</>;
}
