"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { refreshAction } from "@/app/actions";
import { bonusDate, forKid, isParentMode, jstToday, type Kid, type Snapshot } from "@/lib/model";
import { AppCtx, useApp, type Ctx, type Overlay } from "./ctx";
import { Hanamaru } from "./hanamaru";
import { PiggyDrop } from "./piggy";
import { Icon, type IconName } from "./icons";
import { CalendarView } from "./calendar";
import { DaySheet } from "./day-sheet";
import { DayOffForm, PointsView, RewardEditor } from "./points";
import { TasksView, TaskEditor } from "./tasks";
import { ApprovalsView } from "./approvals";
import { SettingsView } from "./settings";
import { BonusPrompt, BonusScreen } from "./bonus";

type View = "cal" | "inbox" | "tasks" | "pts" | "set";

const KID_KEY = "ykc-kid";

export function App({ initial, demo = false, initialKid = null, initialOverlay = null }: { initial: Snapshot; demo?: boolean; initialKid?: string | null; initialOverlay?: Overlay }) {
  const [all, setSnap] = useState(initial);
  const [kidId, setKidId] = useState<string | null>(initialKid);
  const allRef = useRef(all);
  useEffect(() => {
    allRef.current = all;
  }, [all]);
  // 最後に見ていた子どものページをおぼえておく
  useEffect(() => {
    if (initialKid) return; // 見本の画面で子どもを指定しているとき
    try {
      // 読み込み後に1回だけ（サーバーで描いた画面とずれないように、初期値は使わない）
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKidId(window.localStorage.getItem(KID_KEY));
    } catch {
      // 保存できない設定のときは、いちばん上の子どもから
    }
  }, [initialKid]);
  const kids = all.kids;
  const person: Kid = kids.find((k) => k.id === kidId) ?? kids[0];
  const personRef = useRef(person.id);
  useEffect(() => {
    personRef.current = person.id;
  }, [person.id]);
  const snap = useMemo(() => forKid(all, person.id), [all, person.id]);
  const pickKid = (id: string) => {
    setKidId(id);
    try {
      window.localStorage.setItem(KID_KEY, id);
    } catch {
      // 保存できなくても切り替えはできる
    }
  };
  const [view, setView] = useState<View>("cal");
  const [overlay, setOverlay] = useState<Overlay>(initialOverlay);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false); // 保存はできたが、表示が古いまま
  const [msg, setMsg] = useState<string | null>(null);
  const [bonusLater, setBonusLater] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const monthRef = useRef(all.month);
  useEffect(() => {
    monthRef.current = all.month;
  }, [all.month]);

  const parent = isParentMode(all.me, now);
  const kid = !parent;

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
      if (r.snap) {
        setSnap(r.snap);
        setStale(false);
      } else if (r.ok) setStale(true);
      if (!r.ok) toast(r.error);
      else {
        if (opts?.ok) toast(opts.ok);
        if (r.settled) {
          // 花丸がついた子どもを見つけて、お祝いを出す
          const before = allRef.current.results;
          const won = r.snap?.results.find((x) => !before.some((b) => b.kid_id === x.kid_id && b.date === x.date));
          setOverlay({ type: "cele", kidId: won?.kid_id ?? personRef.current });
        }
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

  // 日本時間の0時をまたいだら、今日を切り替える。
  useEffect(() => {
    if (demo) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (jstToday() !== all.me.today) void act(() => refreshAction(monthRef.current));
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
  }, [act, checkVersion, all.me.today, demo]);

  useEffect(() => {
    document.body.dataset.mode = parent ? "parent" : "kid";
  }, [parent]);
  useEffect(() => {
    document.body.classList.toggle("lock", overlay != null);
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && overlay.type !== "bonus") setOverlay(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay]);

  // 子どものアカウントには、遊べるボーナスがある子ども（弟のぶんも）をお知らせする。いま見ている子どもを先に
  const bonus = kid
    ? [person, ...kids.filter((k) => k.id !== person.id)]
        .map((k) => ({ kid: k, date: bonusDate(all.results.filter((r) => r.kid_id === k.id), all.bonus.filter((b) => b.kid_id === k.id), all.me.today) }))
        .find((b) => b.date != null) ?? null
    : null;
  const pendingChecks = all.checks.filter((c) => c.status === "applied").length;
  const pendingRequests = all.redemptions.filter((r) => r.status === "requested").length + all.piggyReqs.filter((r) => r.status === "requested").length;
  const little = person.kind === "simple";

  const tabs: [View, string, IconName, number?][] = parent
    ? [["cal", "カレンダー", "cal"], ["inbox", "承認", "inbox", pendingChecks + pendingRequests], ["tasks", "やること", "list"], ["pts", little ? "貯金箱" : "ポイント", "coin"], ["set", "せってい", "gear"]]
    : [["cal", "カレンダー", "cal"], ["pts", little ? "貯金箱" : "ポイント", little ? "coin" : "gift"], ["set", "せってい", "gear"]];
  const current = tabs.some((t) => t[0] === view) ? view : "cal";

  const ctx: Ctx = { snap, all, kids, person, setKid: pickKid, parent, kid, today: all.me.today, busy, act, setOverlay, setMonth, toast, checkVersion, demo };

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <header className="top">
          <div className="logo" role="img" aria-label="YARUKOTO（やることカレンダー）"><img className="logo-st" src="/logo-64.png" alt="" /><span className="wordmark">YARUKOTO</span></div>
          <div className="mode"><span className="who">{all.me.display_name}</span></div>
        </header>
        {kids.length > 1 && (
          <div className="kidtabs" role="tablist" aria-label="だれのページか">
            {kids.map((k) => (
              <button key={k.id} role="tab" aria-selected={k.id === person.id} onClick={() => pickKid(k.id)}>{k.name}</button>
            ))}
          </div>
        )}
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
      {overlay?.type === "bonus" && <BonusScreen date={overlay.date} kidId={overlay.kidId} />}
      {overlay && overlay.type !== "bonus" && (
        <div
          className={`ov ${overlay.type === "day" ? "sheet" : "modal"}`}
          onClick={(e) => { if (e.target === e.currentTarget && overlay.type !== "cele") setOverlay(null); }}
        >
          <div className={`panel ${busy ? "busy" : ""}`} role="dialog" aria-modal="true">
            {overlay.type === "day" && <DaySheet date={overlay.date} />}
            {overlay.type === "cele" && <Celebrate kidId={overlay.kidId} />}
            {overlay.type === "task" && <TaskEditor id={overlay.id} />}
            {overlay.type === "dayoff" && <DayOffForm rewardId={overlay.rewardId} />}
            {overlay.type === "reward" && <RewardEditor id={overlay.id} />}
          </div>
        </div>
      )}
      {kid && !overlay && !bonusLater && current === "cal" && bonus?.date && <BonusPrompt kid={bonus.kid} date={bonus.date} onLater={() => setBonusLater(true)} />}
      {stale && overlay?.type !== "bonus" && (
        <div className="stale" role="status">
          <span>{kid ? "ほぞんは できたよ。画面が まだ古いよ" : "保存はできました。画面の表示だけ古いままです"}</span>
          <button className="btn sm" disabled={busy} onClick={() => setMonth(monthRef.current)}>読みなおす</button>
        </div>
      )}
      {msg && <div className="toast" role="status">{msg}</div>}
    </AppCtx.Provider>
  );
}

function Celebrate({ kidId }: { kidId: string }) {
  const { setOverlay, kids } = useApp();
  const k = kids.find((x) => x.id === kidId);
  const conf = useMemo(
    () => Array.from({ length: 30 }, (_, i) => ({ x: `${(i * 37) % 100}%`, d: `${(i % 8) * 0.07}s`, c: `var(--${["pink", "sky", "sun", "mint"][i % 4]})` })),
    [],
  );
  const little = k?.kind === "simple";
  return (
    <div className="cele">
      <div className="conf">{conf.map((c, i) => <i key={i} style={{ "--x": c.x, "--d": c.d, "--c": c.c } as React.CSSProperties} />)}</div>
      {little ? <PiggyDrop yen={k?.daily_yen ?? 10} /> : <Hanamaru className="st big" />}
      <h2>{little ? "やったね！" : "達成！"}</h2>
      {little ? <p>がんばったね！貯金箱に{k?.daily_yen ?? 10}円入ったよ</p> : <p>明日はゲームOK！</p>}
      <p className="sub center">カレンダーに花丸がついたよ</p>
      <div className="row" style={{ justifyContent: "center", marginTop: 14 }}>
        <button className="btn" onClick={() => setOverlay(null)}>やったね！</button>
      </div>
    </div>
  );
}
