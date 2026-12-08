"use client";

import { useState } from "react";
import { unlockAction } from "@/app/actions";
import { useApp } from "./ctx";

/** 娘さんのスマホから親画面へ切り替えるときの4桁PIN */
export function PinPad({ onDone }: { onDone: () => void }) {
  const { snap, act, setOverlay, busy } = useApp();
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");

  const press = async (k: string) => {
    if (busy) return;
    setErr("");
    if (k === "←") return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length < 4) return;
    const r = await act(() => unlockAction(snap.month, next));
    setPin("");
    if (r?.ok) onDone();
    else if (r && !r.ok) {
      const lu = (r as { lockedUntil?: string }).lockedUntil;
      setErr(lu ? `${r.error}（${new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date(lu))} まで）` : r.error);
    }
  };

  return (
    <>
      <div className="sh"><h2>親の番号</h2><button className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button></div>
      <div className="pin" aria-label={`${pin.length}けた入力`}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < pin.length ? "on" : ""} />)}</div>
      <p className="hint center" role="status">{err || "4けたの番号を入れてください"}</p>
      <div className="keys">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "←"].map((k, i) =>
          k === "" ? <span key={i} /> : <button key={i} className="key" aria-label={k === "←" ? "1文字消す" : k} onClick={() => press(k)}>{k}</button>,
        )}
      </div>
      <p className="sub center">番号を忘れたら：親のスマホでメールログインし、「せってい」の「親の番号」で新しく決めてください。<br />親の画面は30分で子どもの画面にもどります。</p>
    </>
  );
}
