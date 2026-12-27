"use client";

import { useEffect, useState } from "react";
import { SAVED_COOKIE, savedDayFrom, savedMessage } from "@/lib/model";

/** 保存の直後に一度だけ出すお知らせ。読んだらすぐ Cookie を消すので、再読み込みでは出ない */
export function SaveNotice({ today }: { today: string }) {
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    const saved = savedDayFrom(document.cookie);
    document.cookie = `${SAVED_COOKIE}=; path=/; max-age=0`;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Cookie は画面側で一度だけ読んで消すため、表示後に反映する
    if (saved) setDay(saved);
  }, []);
  return day && <p role="status" className="card">{savedMessage(day, today)}</p>;
}
