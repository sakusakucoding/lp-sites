"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { colorOf, type Person } from "@/lib/model";
import { Avatar } from "./avatar";
import { Glyph } from "./glyphs";

// デジタル名札。開いているかどうかは URL の #nametag で表す。
// こうすると「戻る」で閉じられ、机に置いたままページが読み直されても名札のまま戻ってくる。

const HASH = "#nametag";
const subscribeHash = (f: () => void) => {
  window.addEventListener("hashchange", f);
  window.addEventListener("popstate", f);
  return () => {
    window.removeEventListener("hashchange", f);
    window.removeEventListener("popstate", f);
  };
};

/** 全画面と横向きの固定。対応していない端末（iPhone など）では何も起きず、表示側の工夫で横向きに見せる */
async function goFullscreen() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch {}
}

/** 自分のカード。押すと名札モードになる */
export function NametagButton({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void goFullscreen(); // 全画面は、押した瞬間にしか頼めない
        window.location.hash = HASH;
      }}
    >
      {children}
    </button>
  );
}

export function Nametag({ code, person }: { code: string; person: Person }) {
  const open = useSyncExternalStore(subscribeHash, () => window.location.hash === HASH, () => false);
  return open ? <Sheet code={code} person={person} /> : null;
}

function close() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  // #nametag を履歴に残さない。直接開いた（読み直した）ときも、同じページの名札なしに戻る
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function Sheet({ code, person }: { code: string; person: Person }) {
  const c = colorOf(person.icon.color);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState(true);
  const awake = useWakeLock();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    document.documentElement.classList.add("no-scroll");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") e.preventDefault(); // 押せるのは「閉じる」だけ
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("no-scroll");
      before?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!tip) return;
    const t = setTimeout(() => setTip(false), 6000);
    return () => clearTimeout(t);
  }, [tip]);

  return (
    <div className="nametag" role="dialog" aria-modal="true" aria-label="名札" onClick={() => setTip(true)}
      style={{ "--c": c.main, "--ink": c.ink, "--tint": c.tint } as React.CSSProperties}>
      <div className="nametag-inner">
        <div className="nametag-icon"><Avatar code={code} id={person.id} icon={person.icon} /></div>
        <FitText text={person.nickname} />
        <button ref={closeRef} type="button" className="nametag-close" onClick={close} aria-label="名札を閉じる"><Glyph name="close" /></button>
        <p className="nametag-tip" data-show={tip}>
          スマホを横向きにして、机に置いてください{awake === false ? "。画面が消えるときは、端末の自動ロックを長めにしてください" : ""}
        </p>
      </div>
    </div>
  );
}

/** 画面の消灯を防ぐ。別のアプリから戻ると解除されているので、取り直す。未対応・拒否なら false */
function useWakeLock() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const take = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (stopped) return void got.release();
        lock = got;
        setOk(true);
      } catch {
        if (!stopped) setOk(false);
      }
    };
    void take();
    document.addEventListener("visibilitychange", take);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", take);
      void lock?.release().catch(() => {});
    };
  }, []);
  return ok;
}

/** 名前を、枠に入るいちばん大きな文字で出す。長い名前は3行まで折り返す */
function FitText({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const span = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const b = box.current!;
    const s = span.current!;
    const fit = () => {
      const w = b.clientWidth;
      const h = b.clientHeight;
      const fits = (size: number, wrap: string) => {
        s.style.fontSize = `${size}px`;
        s.style.overflowWrap = wrap;
        return s.offsetWidth <= w && b.scrollWidth <= w && s.offsetHeight <= Math.min(h, size * 1.15 * 3 + 1);
      };
      const best = (wrap: string) => {
        let lo = 10;
        let hi = Math.max(12, h);
        while (hi - lo > 1) {
          const mid = (lo + hi) / 2;
          if (fits(mid, wrap)) lo = mid;
          else hi = mid;
        }
        return lo;
      };
      // 英単語の途中では切らない。切らないと小さくなりすぎるときだけ、途中での折り返しを許す
      const whole = best("normal");
      const broken = best("anywhere");
      const wrap = broken > whole * 1.6 ? "anywhere" : "normal";
      fits(wrap === "anywhere" ? broken : whole, wrap);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    void document.fonts.ready.then(fit);
    return () => ro.disconnect();
  }, [text]);
  return <div className="nametag-name" ref={box}><span ref={span}>{text}</span></div>;
}
