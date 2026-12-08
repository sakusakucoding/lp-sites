"use client";

import { useEffect, useRef, useState } from "react";
import {
  addDayTaskAction, approveAction, approveAllAction, checkAction, commentsAction, deleteCommentAction,
  markAchievedAction, postCommentAction, unapproveAction, uncheckAction,
} from "@/app/actions";
import { achieved, CATS, CAT_KID, CAT_NAME, dayTasks, doneCategories, gameOK, md, weekday, type Category, type Comment, type Task } from "@/lib/model";
import { useApp } from "./ctx";
import { Hanamaru } from "./hanamaru";
import { Icon } from "./icons";

const WDK = ["日", "月", "火", "水", "木", "金", "土"];

export function DaySheet({ date }: { date: string }) {
  const { snap, kid, parent, today, setOverlay, act } = useApp();
  const [open, setOpen] = useState<Set<Category>>(() => new Set(date === today ? CATS : []));
  const fut = date > today;
  const list = dayTasks(snap.tasks, snap.checks, date);
  const checks = new Map(snap.checks.filter((c) => c.date === date).map((c) => [c.task_id, c]));
  const cats = doneCategories(snap.checks, date);
  const result = snap.results.find((r) => r.date === date);
  const ok = achieved(snap.results, date);
  const game = gameOK(snap.results, date);
  const canCheck = !fut && (parent || date === today);
  const canAdd = parent ? date >= today : date === today;
  const pending = [...checks.values()].filter((c) => c.status === "applied").length;

  const toggle = (c: Category) => setOpen((s) => {
    const n = new Set(s);
    if (n.has(c)) n.delete(c); else n.add(c);
    return n;
  });

  return (
    <>
      <div className="sh">
        <h2>{md(date)}（{WDK[weekday(date)]}）{date === today ? (kid ? " きょう" : " 今日") : ""}</h2>
        <button className="x" aria-label="とじる" onClick={() => setOverlay(null)}>×</button>
      </div>
      {game && date <= today && <p className="pass" style={{ margin: "0 0 8px" }}><Icon name="game" />{kid ? "この日は ゲームOK" : "この日はゲームOK"}</p>}
      {ok ? (
        <p className="done-msg"><Hanamaru />{kid ? "この日は はなまる！" : result?.manual ? "この日は花丸（親が達成にしました）" : "この日は花丸が確定しています"}</p>
      ) : !fut ? (
        <div className="need" style={{ margin: "0 0 10px" }}>
          {CATS.map((c) => <span key={c} className={`${c} ${cats.has(c) ? "on" : ""}`}><Icon name={cats.has(c) ? "check" : c} />{kid ? CAT_KID[c] : CAT_NAME[c]}</span>)}
        </div>
      ) : null}
      {kid && !ok && !fut && date === today && <p className="sub" style={{ margin: "0 0 8px" }}>3つの しゅるいから 1つずつ チェックすると はなまる。あしたは ゲームOK！</p>}

      {CATS.map((c) => (
        <CategoryBlock key={c} date={date} cat={c} tasks={list.filter((t) => t.category === c)} checks={checks}
          open={open.has(c)} onToggle={() => toggle(c)} canCheck={canCheck} canAdd={canAdd} />
      ))}

      {kid && !fut && date < today && <p className="hint">チェックできるのは きょうの ぶんだけ。つけわすれは おうちのひとに いってね。</p>}
      {fut && <p className="hint">{kid ? "まだ さきの日だよ" : "先の日は、その日だけのやることを足したり、連絡帳に書いたりできます。"}</p>}
      {parent && !fut && (
        <div className="row" style={{ marginTop: 12 }}>
          {pending > 0 && <button className="btn sm" onClick={() => act(() => approveAllAction(snap.month, date), { ok: "この日の分を承認しました" })}>この日の {pending} 件を承認</button>}
          {!ok && <button className="btn ghost sm" onClick={() => act(() => markAchievedAction(snap.month, date, true), { ok: "花丸にしました" })}>この日を達成（花丸）にする</button>}
          {ok && result?.manual && <button className="btn ghost sm" onClick={() => act(() => markAchievedAction(snap.month, date, false))}>手でつけた花丸を取り消す</button>}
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
        <span className="cnt">{!tasks.length ? (kid ? "この日は なし" : "なし") : done ? `${done} / ${tasks.length}` : `0 / ${tasks.length}`}</span>
        <Icon name="chev" className="chev" />
      </button>
      {open && (
        <div className="cb">
          {tasks.map((t) => <TaskRow key={t.id} date={date} task={t} check={checks.get(t.id)} canCheck={canCheck} />)}
          {!tasks.length && <p className="empty">{kid ? "この日は ないよ" : "この日の予定はありません"}</p>}
          {canAdd && <AddForm date={date} cat={cat} name={name} />}
        </div>
      )}
    </div>
  );
}

function TaskRow({ date, task, check, canCheck }: { date: string; task: Task; check?: { status: string; points: number }; canCheck: boolean }) {
  const { snap, kid, parent, act } = useApp();
  const kidAdded = task.added_role === "child";
  const [pts, setPts] = useState(String(kidAdded && !check?.points ? 5 : check?.points ?? task.points));
  const st = check?.status;
  const onTap = () => {
    if (!canCheck) return;
    if (!st) void act(() => checkAction(snap.month, task.id, date));
    else if (parent || st === "applied") void act(() => uncheckAction(snap.month, task.id, date));
  };
  const tag = st === "applied" ? (kid ? "しんせいちゅう" : "承認待ち") : st === "approved" ? (kid ? `+${check!.points}pt` : `承認済み ${check!.points}pt`) : null;
  return (
    <div className="trow">
      <button className={`task ${st ?? ""}`} disabled={!canCheck || (kid && st === "approved")} aria-pressed={Boolean(st)} onClick={onTap}>
        <span className="box">{st ? <Icon name="check" /> : null}</span>
        <span>{task.name}{kidAdded && <small className="sub" style={{ display: "block", margin: 0 }}>{kid ? "じぶんで ついか" : "子どもが追加"}</small>}</span>
        {tag ? <span className="tag">{tag}</span> : <span className="tag" style={{ opacity: 0.7 }}>{kidAdded && !kid ? "pt未定" : `${task.points}pt`}</span>}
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
  const { snap, kid, act } = useApp();
  const [text, setText] = useState("");
  const [pts, setPts] = useState("10");
  return (
    <form
      className="add"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        const r = await act(() => addDayTaskAction(snap.month, date, text, cat, kid ? null : Number(pts)), { ok: kid ? "ついかしたよ" : "この日に足しました" });
        if (r?.ok) setText("");
      }}
    >
      <input type="text" maxLength={20} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={kid ? "ほかに やったこと" : "この日だけ足すこと"} aria-label={`${name}に たす`} />
      {!kid && <input type="number" inputMode="numeric" min={0} max={1000} value={pts} onChange={(e) => setPts(e.target.value)} aria-label="ポイント" />}
      <button className="btn sm">{kid ? "ついか" : "足す"}</button>
    </form>
  );
}

/** 日ごとのスレッド形式チャット（連絡帳） */
function Thread({ date }: { date: string }) {
  const { snap, kid, parent, toast } = useApp();
  const [list, setList] = useState<Comment[] | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      commentsAction(date)
        .then((l) => { if (alive) setList(l); })
        .catch(() => { /* 電波が悪いときは次の読み込みで */ });
    void load();
    const id = window.setInterval(load, 15_000); // 開いているあいだは、ときどき新しい書き込みを読む
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [date]);

  const send = async () => {
    if (!body.trim() || sending) return;
    setSending(true);
    try {
      const r = await postCommentAction(date, body);
      setList(r.comments);
      if (r.ok) {
        setBody("");
        requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "nearest" }));
      } else if (r.error) toast(r.error);
    } catch {
      toast("おくれませんでした");
    } finally {
      setSending(false);
    }
  };

  const myRole = parent ? "parent" : snap.me.role;
  return (
    <section className="thread" aria-label="この日の れんらくちょう">
      <h3><Icon name="chat" />{kid ? "れんらくちょう" : "この日の連絡帳"}</h3>
      <div className="msgs">
        {list == null ? <p className="empty">よみこみちゅう…</p>
          : !list.length ? <p className="empty">{kid ? "まだ なにも ないよ" : "まだ書き込みはありません。今日の重点や「アトリエがあるので免除」などの連絡をどうぞ。"}</p>
          : list.map((c) => {
            const mine = c.author_id === snap.me.user_id && c.author_role === myRole;
            const time = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }).format(new Date(c.created_at));
            return (
              <div key={c.id} className={`m ${c.author_role} ${mine ? "mine" : ""}`}>
                <span className="who">{c.author_name} ・ {time}</span>
                <div className="bb">{c.body}</div>
                {(mine || parent) && (
                  <button className="del" onClick={async () => {
                    if (!window.confirm(kid ? "けしても いい？" : "この書き込みを消しますか？")) return;
                    const r = await deleteCommentAction(date, c.id);
                    setList(r.comments);
                  }}>{kid ? "けす" : "消す"}</button>
                )}
              </div>
            );
          })}
        <div ref={endRef} />
      </div>
      <form className="post" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea value={body} maxLength={500} rows={1} onChange={(e) => setBody(e.target.value)}
          placeholder={kid ? "かいてみよう" : parent && snap.me.role === "child" ? "おうちのひと として書く" : "メッセージ"} aria-label="書き込む" />
        <button className="btn sm" disabled={sending || !body.trim()}><Icon name="send" />{kid ? "おくる" : "送る"}</button>
      </form>
    </section>
  );
}
