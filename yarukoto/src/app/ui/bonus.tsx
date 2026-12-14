"use client";

import { useEffect, useRef, useState } from "react";
import { bonusFinishAction, bonusStartAction } from "@/app/actions";
import { md, type Kid } from "@/lib/model";
import { useApp } from "./ctx";
import { Icon } from "./icons";
import { createBonusMeteorGame } from "./bonus-meteor-game.js";

/** 花丸がついた日のボーナスゲーム（流れ星ジャンプ30秒）の、お知らせ。画面の真ん中に出る */
export function BonusPrompt({ kid, date, onLater }: { kid: Kid; date: string; onLater: () => void }) {
  const { today, setOverlay } = useApp();
  const little = kid.kind === "simple"; // ポイントなしの子ども（弟）。ポイントは付かない
  const who = little ? `${kid.name}の` : "";
  return (
    <div className="ov modal" role="presentation">
      <div className="panel bonus-prompt" role="dialog" aria-modal="true" aria-label="花丸ボーナス">
        <Icon name="game" className="bonus-ico" />
        <h2>花丸ボーナス！</h2>
        {little
          ? <p>{who}{date === today ? "今日" : md(date)}の花丸のごほうびだよ。<br />30秒、流れ星をよけて あそぼう！</p>
          : <p>{date === today ? "今日" : md(date)}の花丸のごほうびだよ。<br />30秒、流れ星をよけきると、<b>さいだい10ポイント</b>もらえる！</p>}
        <p className="sub center">あそべるのは 1回だけ。はじめたら やり直せないよ。</p>
        <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
          <button className="btn" onClick={() => setOverlay({ type: "bonus", date, kidId: kid.id })}>あそぶ</button>
          <button className="btn ghost" onClick={onLater}>あとで</button>
        </div>
      </div>
    </div>
  );
}

/** ボーナスゲーム本体（画面いっぱい）。スタートを押した時点で1回使い、結果のポイントを送る */
export function BonusScreen({ date, kidId }: { date: string; kidId: string }) {
  const { snap, kids, demo, act, setOverlay, toast } = useApp();
  const little = kids.find((k) => k.id === kidId)?.kind === "simple";
  const host = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "done">("ready");
  // ゲームの中から、いつも最新の画面の状態を使うため
  const latest = useRef({ act, demo, month: snap.month, toast, setOverlay, little });
  useEffect(() => {
    latest.current = { act, demo, month: snap.month, toast, setOverlay, little };
  });

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let started: Promise<unknown> | null = null;
    const ctl = createBonusMeteorGame({
      duration: 30,
      pointInterval: 3,
      maxPoints: 10,
      allowRetry: false,
      onStart: () => {
        setPhase("playing");
        const c = latest.current;
        if (c.demo) return;
        started = c.act(() => bonusStartAction(c.month, date, kidId)).then((r) => {
          if (!r || !r.ok) {
            // もう遊んでいた・つながらないなどのときは、ゲームを止めてもどる
            ctl.destroy();
            latest.current.setOverlay(null);
          }
          return r;
        });
      },
      onFinish: async (res) => {
        setPhase("done");
        const c = latest.current;
        if (c.demo) {
          c.toast("デモなので保存されません");
          return;
        }
        await started;
        const r = await latest.current.act(() => bonusFinishAction(latest.current.month, date, res.points, kidId));
        if (r?.ok && res.points > 0 && !latest.current.little) latest.current.toast("ボーナスのポイントを ついかしたよ");
      },
    }).mount(el);
    return () => ctl.destroy();
  }, [date, kidId]);

  return (
    <div className="bonus-full">
      <div ref={host} className="bonus-host" />
      {phase !== "playing" && (
        <button className="btn ghost bonus-close" onClick={() => setOverlay(null)}>{phase === "done" ? "とじる" : "やめる"}</button>
      )}
    </div>
  );
}
