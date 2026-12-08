"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { lockAction, refreshAction } from "@/app/actions";
import { isParentMode, jstToday, type Snapshot } from "@/lib/model";
import { AppCtx, useApp, type Ctx, type Overlay } from "./ctx";
import { Hanamaru } from "./hanamaru";
import { Icon, type IconName } from "./icons";
import { CalendarView } from "./calendar";
import { DaySheet } from "./day-sheet";
import { PointsView, RewardEditor } from "./points";
import { TasksView, TaskEditor } from "./tasks";
import { ApprovalsView } from "./approvals";
import { SettingsView } from "./settings";
import { PinPad } from "./pin";

type View = "cal" | "inbox" | "tasks" | "pts" | "set";

export function App({ initial, demo = false }: { initial: Snapshot; demo?: boolean }) {
  const [snap, setSnap] = useState(initial);
  const [view, setView] = useState<View>("cal");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const monthRef = useRef(snap.month);
  useEffect(() => {
    monthRef.current = snap.month;
  }, [snap.month]);

  const parent = isParentMode(snap.me, now);
  const kid = !parent;
  const childAccount = snap.me.role === "child";

  const toast = useCallback((s: string) => {
    setMsg(s);
    window.setTimeout(() => setMsg((m) => (m === s ? null : m)), 2600);
  }, []);

  // 新しい版が公開されたら、開いたままの古い画面を読み込み直す（古い画面からの操作はサーバーが受け付けないため）
  const version = useRef<string | null>(null);
  const checkVersion = useCallback(async () => {
    if (demo) return false;
    try {
      const r = await fetch("/api/version", { cache: "no-store" });
      const { v } = (await r.json()) as { v: string };
      if (version.current == null) version.current = v;
      else if (v !== version.current) {
        window.location.reload();
        return true;
      }
    } catch {
      // 電波がないときは何もしない
    }
    return false;
  }, [demo]);
  useEffect(() => {
    void checkVersion();
  }, [checkVersion]);

  const act = useCallback<Ctx["act"]>(async (fn, opts) => {
    if (demo) {
      toast("デモなので保存されません");
      return null;
    }
    setBusy(true);
    try {
      const r = await fn();
      if (r.snap) setSnap(r.snap);
      if (!r.ok) toast(r.error);
      else {
        if (opts?.ok) toast(opts.ok);
        if (r.settled) setOverlay({ type: "cele" });
      }
      return r;
    } catch (e) {
      console.error(e);
      if (await checkVersion()) return null;
      toast("つながりませんでした。電波のよいところで もう一度");
      return null;
    } finally {
      setBusy(false);
    }
  }, [toast, checkVersion, demo]);

  const setMonth = useCallback((ym: string) => void act(() => refreshAction(ym)), [act]);

  // 日本時間の0時をまたいだら、今日を切り替える。PIN の切り替えの期限が来たら子どもの画面にもどす
  useEffect(() => {
    if (demo) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (jstToday() !== snap.me.today) void act(() => refreshAction(monthRef.current));
    }, 20_000);
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      void checkVersion().then((reloading) => {
        if (!reloading) void act(() => refreshAction(monthRef.current));
      });
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [act, checkVersion, snap.me.today, demo]);

  useEffect(() => {
    document.body.dataset.mode = parent ? "parent" : "kid";
  }, [parent]);
  useEffect(() => {
    document.body.classList.toggle("lock", overlay != null);
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay]);

  const pendingChecks = snap.checks.filter((c) => c.status === "applied").length;
  const pendingRequests = snap.redemptions.filter((r) => r.status === "requested").length;

  const tabs: [View, string, IconName, number?][] = parent
    ? [["cal", "カレンダー", "cal"], ["inbox", "承認", "inbox", pendingChecks + pendingRequests], ["tasks", "やること", "list"], ["pts", "ポイント", "coin"], ["set", "せってい", "gear"]]
    : [["cal", "カレンダー", "cal"], ["pts", "ポイント", "gift"]];
  const current = tabs.some((t) => t[0] === view) ? view : "cal";

  const ctx: Ctx = { snap, parent, kid, today: snap.me.today, busy, act, setOverlay, setMonth, toast, checkVersion, demo };

  const toKid = () => {
    setView("cal");
    void act(() => lockAction(monthRef.current));
  };

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <header className="top">
          <div className="logo"><img className="logo-st" src="/logo-64.png" alt="" />やることカレンダー</div>
          {childAccount ? (
            <div className="mode">
              <button aria-pressed={kid} onClick={() => parent && toKid()}>子ども</button>
              <button aria-pressed={parent} onClick={() => kid && setOverlay({ type: "pin" })}>親</button>
            </div>
          ) : (
            <div className="mode"><span className="who">{snap.me.display_name}</span></div>
          )}
        </header>
        <main>
          {current === "cal" && <CalendarView onOpenInbox={() => setView("inbox")} />}
          {current === "inbox" && <ApprovalsView />}
          {current === "tasks" && <TasksView />}
          {current === "pts" && <PointsView />}
          {current === "set" && <SettingsView />}
        </main>
      </div>
      <nav className="tabs" aria-label="画面">
        {tabs.map(([v, label, icon, n]) => (
          <button key={v} aria-current={current === v ? "page" : undefined} onClick={() => { setView(v); window.scrollTo(0, 0); }}>
            <Icon name={icon} />{label}
            {n ? <span className="dot" aria-label={`${n}件`}>{n}</span> : null}
          </button>
        ))}
      </nav>
      {overlay && (
        <div
          className={`ov ${overlay.type === "day" ? "sheet" : "modal"}`}
          onClick={(e) => { if (e.target === e.currentTarget && overlay.type !== "cele") setOverlay(null); }}
        >
          <div className={`panel ${busy ? "busy" : ""}`} role="dialog" aria-modal="true">
            {overlay.type === "day" && <DaySheet date={overlay.date} />}
            {overlay.type === "pin" && <PinPad onDone={() => { setOverlay(null); setView("cal"); }} />}
            {overlay.type === "cele" && <Celebrate />}
            {overlay.type === "task" && <TaskEditor id={overlay.id} />}
            {overlay.type === "reward" && <RewardEditor id={overlay.id} />}
          </div>
        </div>
      )}
      {msg && <div className="toast" role="status">{msg}</div>}
    </AppCtx.Provider>
  );
}

function Celebrate() {
  const { setOverlay } = useApp();
  const conf = useMemo(
    () => Array.from({ length: 30 }, (_, i) => ({ x: `${(i * 37) % 100}%`, d: `${(i % 8) * 0.07}s`, c: `var(--${["pink", "sky", "sun", "mint"][i % 4]})` })),
    [],
  );
  return (
    <div className="cele">
      <div className="conf">{conf.map((c, i) => <i key={i} style={{ "--x": c.x, "--d": c.d, "--c": c.c } as React.CSSProperties} />)}</div>
      <Hanamaru className="st big" />
      <h2>達成！</h2>
      <p>明日はゲームOK！</p>
      <p className="sub center">カレンダーに花丸がついたよ</p>
      <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
        <button className="btn" onClick={() => setOverlay(null)}>やったね！</button>
      </div>
    </div>
  );
}

