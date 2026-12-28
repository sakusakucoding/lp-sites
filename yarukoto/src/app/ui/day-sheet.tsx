"use client";

import { useEffect, useRef, useState } from "react";
import {
  addDayTaskAction, approveAction, approveAllAction, checkAction, commentsAction, deleteCommentAction,
  postCommentAction, unapproveAction, uncheckAction,
} from "@/app/actions";
import { achieved, appliedCategories, catsOf, dayOff, CAT_KID, CAT_NAME, dayTasks, doneCategories, gameOK, md, weekday, type Category, type Comment, type Task } from "@/lib/model";
import { useApp } from "./ctx";
import { demoComments } from "@/lib/demo";
import { Hanamaru } from "./hanamaru";
import { Icon } from "./icons";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];

export function DaySheet({ date }: { date: string }) {
  const { snap, person, kid, parent, today, setOverlay, act } = useApp();
  const little = person.kind === "simple"; // ポイントなしの子ども：ポイント・ゲームOK・自由入力はなし
  const cats3 = catsOf(person.kind);
  const [open, setOpen] = useState<Set<Category>>(() => new Set(date === today && dayOff(snap.daysOff, date)?.status !== "approved" ? cats3 : []));
  const fut = date > today;
  const list = dayTasks(snap.tasks, snap.checks, date);
  const checks = new Map(snap.checks.filter((c) => c.date === date).map((c) => [c.task_id, c]));
  const done = doneCategories(snap.checks, date);
  const wait = appliedCategories(snap.checks, date);
  const result = snap.results.find((r) => r.date === date);
  const ok = achieved(snap.results, date);
  const off = ok ? undefined : dayOff(snap.daysOff, date);
  const rest = off?.status === "approved"; // 有給で1日お休み
  const game = !little && gameOK(snap.results, snap.daysOff, date);
  const canCheck = !fut && (parent || date === today);
  const canAdd = parent ? date >= today : date === today && !little;
  // まとめて承認できるのは親のやることだけ（子どもが足した項目は1件ずつポイントを決めて承認）
  const pending = [...checks.values()].filter((c) => c.status === "applied" && list.find((t) => t.id === c.task_id)?.added_role !== "child").length;

  const toggle = (c: Category) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(c)) n.delete(c); else n.add(c);
    return n;
  });

  return (
    <>
      <div className="sh">
        <h2>{md(date)}（{WDK[weekday(date)]}）{date === today ? " 今日" : ""}</h2>
        <button className="x" aria-label="閉じる" onClick={() => setOverlay(null)}>×</button>
      </div>
      {game && date <= today && <p className="pass" style={{ margin: "0 0 8px" }}><Icon name="game" />{kid ? "この日はゲームOK" : "この日はゲームOK"}</p>}
      {off && <p className="done-msg rest">{rest ? (kid ? "この日は有給でお休み！" : "この日は有給でお休みです（花丸は付かず、連続は途切れません）") : (kid ? "この日の有給を申請中だよ" : "この日の有給が申請されています")}</p>}
      {ok ? (
        <p className="done-msg"><Hanamaru />{little ? `この日は花丸！貯金箱に${person.daily_yen}円入ったよ` : kid ? "この日は花丸！" : result?.manual ? "この日は花丸（親が達成にしました）" : "この日は花丸が確定しています"}</p>
      ) : !fut && !rest ? (
        <div className="need" style={{ margin: "0 0 10px" }}>
          {cats3.map((c) => <span key={c} className={`${c} ${done.has(c) ? "on" : wait.has(c) ? "wait" : ""}`}><Icon name={done.has(c) ? "check" : c} />{kid ? CAT_KID[c] : CAT_NAME[c]}{!done.has(c) && wait.has(c) && <small>{kid ? "OK待ち" : "承認待ち"}</small>}</span>)}
        </div>
      ) : null}
      {!ok && !fut && !rest && <p className="sub" style={{ margin: "0 0 8px" }}>{little ? <>ぜんぶできたら花丸がもらえるよ！<br />花丸がもらえると、貯金箱に{person.daily_yen}円入って、ゲームが1回できるよ。</> : <>やることをコンプリートすると花丸がもらえるよ！<br />花丸がもらえると、次の日はゲームOKになるよ。</>}</p>}

      {cats3.map((c) => (
        <CategoryBlock key={c} date={date} cat={c} tasks={list.filter((t) => t.category === c)} checks={checks}
          open={open.has(c)} onToggle={() => toggle(c)} canCheck={canCheck} canAdd={canAdd} />
      ))}

      {kid && !fut && date < today && <p className="hint">チェックできるのは今日の分だけ。つけ忘れは、おうちの人に言ってね。</p>}
      {fut && <p className="hint">{kid ? "まだ先の日だよ" : "先の日は、その日だけのやることを足したり、チャットに書いたりできます。"}</p>}
      {parent && !fut && (
        <div className="row" style={{ marginTop: 12 }}>
          {pending > 0 && <button className="btn sm" onClick={() => act(() => approveAllAction(snap.month, date), { ok: "この日の分を承認しました" })}>この日の {pending} 件を承認</button>}
        </div>
      )}
      <Thread date={date} />
    </>
  );
}

function CategoryBlock({ date, cat, tasks, checks, open, onToggle, canCheck, canAdd }: {
  date: string; cat: Category; tasks: Task[]; checks: Map<string, { status: string; points: number }>;
  open: boolean; onToggle: () => void; canCheck: boolean; canAdd: boolean;
}) {
  const { kid } = useApp();
  const done = tasks.filter((t) => checks.has(t.id)).length;
  const name = kid ? CAT_KID[cat] : CAT_NAME[cat];
  return (
    <div className={`cat ${cat} ${open ? "open" : ""}`}>
      <button className="cbtn" aria-expanded={open} onClick={onToggle}>
        <Icon name={cat} />{name}
        <span className="cnt">{!tasks.length ? (kid ? "この日はなし" : "なし") : done ? `${done} / ${tasks.length}` : `0 / ${tasks.length}`}</span>
        <Icon name="chev" className="chev" />
      </button>
      {open && (
        <div className="cb">
          {tasks.map((t) => <TaskRow key={t.id} date={date} task={t} check={checks.get(t.id)} canCheck={canCheck} />)}
          {!tasks.length && <p className="empty">{kid ? "この日はないよ" : "この日の予定はありません"}</p>}
          {canAdd && <AddForm date={date} cat={cat} name={name} />}
        </div>
      )}
    </div>
  );
}

function TaskRow({ date, task, check, canCheck }: { date: string; task: Task; check?: { status: string; points: number }; canCheck: boolean }) {
  const { snap, person, kid, parent, act } = useApp();
  const kidAdded = task.added_role === "child";
  const [pts, setPts] = useState(String(kidAdded && !check?.points ? 10 : check?.points ?? task.points));
  const st = check?.status;
  const onTap = () => {
    if (!canCheck) return;
    if (!st) void act(() => checkAction(snap.month, task.id, date));
    else if (parent || st === "applied") void act(() => uncheckAction(snap.month, task.id, date));
  };
  const little = person.kind === "simple";
  const tag = st === "applied" ? (kid ? "申請中" : "承認待ち") : st === "approved" ? (little ? "OK" : kid ? `+${check!.points}pt` : `承認済み ${check!.points}pt`) : null;
  return (
    <div className="trow">
      <button className={`task ${st ?? ""}`} disabled={!canCheck || (kid && st === "approved")} aria-pressed={Boolean(st)} onClick={onTap}>
        <span className="box">{st ? <Icon name="check" /> : null}</span>
        <span>{task.name}{kidAdded && <small className="sub" style={{ display: "block", margin: 0 }}>{kid ? "自分で追加" : "子どもが追加"}</small>}</span>
        {tag ? <span className="tag">{tag}</span> : (little ? null : <span className="tag" style={{ opacity: 0.7 }}>{kidAdded && !kid ? "pt未定" : `${task.points}pt`}</span>)}
      </button>
      {parent && st === "applied" && (
        <span className="row" style={{ flexWrap: "nowrap" }}>
          {kidAdded && <input className="ptin" type="number" inputMode="numeric" min={0} max={1000} value={pts} aria-label="ポイント" onChange={(e) => setPts(e.target.value)} />}
          <button className="btn sm blue" onClick={() => act(() => approveAction(snap.month, task.id, date, kidAdded ? Number(pts) : null))}>承認</button>
        </span>
      )}
      {parent && st === "approved" && (
        <button className="btn sm ghost" onClick={() => act(() => unapproveAction(snap.month, task.id, date))}>もどす</button>
      )}
    </div>
  );
}

function AddForm({ date, cat, name }: { date: string; cat: Category; name: string }) {
  const { snap, person, kid, act } = useApp();
  const little = person.kind === "simple";
  const [text, setText] = useState("");
  const [pts, setPts] = useState("10");
  return (
    <form
      className="add"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        const r = await act(() => addDayTaskAction(snap.month, date, text, cat, kid || little ? null : Number(pts), person.id), { ok: kid ? "追加したよ" : "この日に足しました" });
        if (r?.ok) setText("");
      }}
    >
      <input type="text" maxLength={20} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={kid ? "ほかにやったこと" : "この日だけ足すこと"} aria-label={`${name}に足す`} />
      {!kid && !little && <input type="number" inputMode="numeric" min={0} max={1000} value={pts} onChange={(e) => setPts(e.target.value)} aria-label="ポイント" />}
      <button className="btn sm">{kid ? "追加" : "足す"}</button>
    </form>
  );
}

/** 日ごとのチャット */
function Thread({ date }: { date: string }) {
  const { snap, kid, parent, toast, checkVersion, demo } = useApp();
  const [list, setList] = useState<Comment[] | null>(() => (demo ? demoComments(date, snap.me.user_id) : null));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (demo) return;
    let alive = true;
    const load = () =>
      commentsAction(date)
        .then((l) => { if (alive) setList(l); })
        .catch(() => { void checkVersion(); /* 古い画面なら読み込み直す。電波が悪いときは次の読み込みで */ });
    void load();
    const id = window.setInterval(load, 15_000); // 開いているあいだは、ときどき新しい書き込みを読む
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [date, checkVersion, demo]);

  const send = async () => {
    if (!body.trim() || sending) return;
    if (demo) {
      const role = parent ? "parent" : snap.me.role;
      setList((l) => [...(l ?? []), { id: String(Date.now()), date, author_id: snap.me.user_id, author_name: parent ? snap.me.display_name : "ミサキ", author_role: role, body: body.trim(), created_at: new Date().toISOString() }]);
      setBody("");
      return;
    }
    setSending(true);
    try {
      const r = await postCommentAction(date, body);
      if (r.comments) setList(r.comments);
      if (r.ok) {
        setBody("");
        if (!r.comments) toast(kid ? "送れたよ。すこし待つと出てくるよ" : "送れました。表示は少し遅れます");
        requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "nearest" }));
      } else if (r.error) toast(r.error);
    } catch {
      if (await checkVersion()) return;
      toast("送れませんでした");
    } finally {
      setSending(false);
    }
  };

  const myRole = parent ? "parent" : snap.me.role;
  return (
    <section className="thread" aria-label="この日の チャット">
      <h3><Icon name="chat" />{kid ? "チャット" : "この日のチャット"}</h3>
      <div className="msgs">
        {list == null ? <p className="empty">読み込み中…</p>
          : !list.length ? <p className="empty">{kid ? "まだ何もないよ" : "まだ書き込みはありません。今日の重点や「アトリエがあるので免除」などの連絡をどうぞ。"}</p>
          : list.map((c) => {
            const mine = c.author_id === snap.me.user_id && c.author_role === myRole;
            const time = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date(c.created_at));
            return (
              <div key={c.id} className={`m ${c.author_role} ${mine ? "mine" : ""}`}>
                <span className="who">{c.author_name} ・ {time}</span>
                <div className="bb">{c.body}</div>
                {(mine || parent) && (
                  <button className="del" onClick={async () => {
                    if (!window.confirm(kid ? "消してもいい？" : "この書き込みを消しますか？")) return;
                    const r = await deleteCommentAction(date, c.id);
                    if (r.comments) setList(r.comments);
                    else if (r.ok) setList((l) => l?.filter((x) => x.id !== c.id) ?? null);
                  }}>消す</button>
                )}
              </div>
            );
          })}
        <div ref={endRef} />
      </div>
      <form className="post" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea value={body} maxLength={500} rows={1} onChange={(e) => setBody(e.target.value)}
          placeholder={kid ? "書いてみよう" : parent && snap.me.role === "child" ? "おうちの人として書く" : "メッセージ"} aria-label="書き込む" />
        <button className="btn sm" disabled={sending || !body.trim()}><Icon name="send" />送る</button>
      </form>
    </section>
  );
}
