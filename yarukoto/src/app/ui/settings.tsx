"use client";

import { useEffect, useState } from "react";
import { addKidAction, pushSubscribeAction, pushUnsubscribeAction, removeMemberAction, renameKidAction, saveMemberAction, signOutAction } from "@/app/actions";
import { useApp } from "./ctx";

export function SettingsView() {
  const { snap } = useApp();
  const account = snap.me.role === "parent"; // 親のアカウント（メールログイン）
  return (
    <>
      <NotifyCard parent={account} />
      <KidsCard account={account} />
      <section className="card">
        <h2>家族</h2>
        <p className="sub">{snap.me.family_name}。ここにあるアドレスだけがログインできます。娘さんのアカウントも、ここに入れたアドレスでログインします。</p>
        <ul className="hist">
          {snap.members.map((m) => (
            <li key={m.email}>
              <span>{m.display_name}（{m.role === "parent" ? "親" : "子ども"}）<br /><small className="sub">{m.email}</small></span>
              {account && m.email !== snap.me.email && <RemoveMember email={m.email} name={m.display_name} />}
            </li>
          ))}
        </ul>
        {account && <AddMember />}
      </section>
      <section className="card">
        <h2>このスマホ</h2>
        <p className="sub">{snap.me.display_name}（{snap.me.email}）でログインしています。娘さんのスマホは、ログアウトせずにそのまま使ってください。</p>
        <form action={signOutAction} onSubmit={(e) => { if (!window.confirm("このスマホからログアウトしますか？")) e.preventDefault(); }} style={{ marginTop: 10 }}>
          <button className="btn ghost">ログアウト</button>
        </form>
      </section>
    </>
  );
}

/** 子どものページ（上のタブで切り替わる）。名前の変更と、ポイントなしの子ども（弟など）の追加 */
function KidsCard({ account }: { account: boolean }) {
  const { snap, all, act } = useApp();
  const [name, setName] = useState("");
  return (
    <section className="card">
      <h2>子どものページ</h2>
      <p className="sub">画面の上のタブで、子どもごとのページを切り替えます。{account ? "名前はここで変えられます。" : ""}</p>
      <ul className="hist">
        {all.kids.map((k) => (
          <li key={k.id}>
            <span>{k.name}<br /><small className="sub">{k.kind === "simple" ? `ポイントなし（花丸の日に貯金箱へ${k.daily_yen}円）` : "ポイント制"}</small></span>
            {account && (
              <button className="btn sm ghost" onClick={() => {
                const n = window.prompt("新しい名前（20文字まで）", k.name);
                if (n && n.trim() && n.trim() !== k.name) void act(() => renameKidAction(snap.month, k.id, n), { ok: "名前を変えました" });
              }}>名前を変える</button>
            )}
          </li>
        ))}
      </ul>
      {account && (
        <form style={{ marginTop: 12 }} onSubmit={async (e) => {
          e.preventDefault();
          if (!window.confirm(`「${name.trim()}」のページを足しますか？（ポイントなし。家のお手伝い2つと、やってみよう1つが入ります）`)) return;
          const r = await act(() => addKidAction(snap.month, name, "simple"), { ok: "ページを足しました" });
          if (r?.ok) setName("");
        }}>
          <h3>ポイントなしの子どもを足す</h3>
          <label className="f">名前<input required maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="例：おとうと" /></label>
          <button className="btn sm">足す</button>
        </form>
      )}
    </section>
  );
}

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function b64url(s: string) {
  const b = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

type NotifyState = "loading" | "unsupported" | "ios-home" | "denied" | "off" | "on";

/** 通知（チャットの新着、親は毎日20時の承認待ち）を、このスマホで受け取るか */
function NotifyCard({ parent }: { parent: boolean }) {
  const { demo, toast } = useApp();
  const [state, setState] = useState<NotifyState>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const set = (s: NotifyState) => { if (alive) setState(s); };
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window) || !VAPID) {
        return set(ios && !standalone ? "ios-home" : "unsupported");
      }
      if (Notification.permission === "denied") return set("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      if (sub && !demo) {
        // 登録をサーバーに送り直しておく（鍵が新しくなっていても受け取れるように）
        const j = sub.toJSON();
        void pushSubscribeAction({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
      }
      set(sub ? "on" : "off");
    })().catch(() => set("unsupported"));
    return () => { alive = false; };
  }, [demo]);

  const turnOn = async () => {
    if (demo) return toast("デモなので保存されません");
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription())
        ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64url(VAPID) }));
      const j = sub.toJSON();
      const r = await pushSubscribeAction({ endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? "", auth: j.keys?.auth ?? "" });
      if (!r.ok) { toast(r.error ?? "うまくいきませんでした"); return; }
      setState("on");
      toast("通知をオンにしました");
    } catch (e) {
      console.error(e);
      toast("通知をオンにできませんでした");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (demo) return toast("デモなので保存されません");
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await pushUnsubscribeAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      toast("通知をオフにしました");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <h2>通知</h2>
      <p className="sub">チャットに新しい書き込みがあると、このスマホへお知らせします。{parent && "承認待ち（やることの申請・交換の申請）があるときは、毎日20時ごろにもお知らせします。"}</p>
      {state === "on" && <button className="btn sm ghost" disabled={busy} onClick={turnOff}>このスマホの通知をオフにする</button>}
      {state === "off" && <button className="btn sm" disabled={busy} onClick={turnOn}>このスマホで通知を受け取る</button>}
      {state === "ios-home" && <p className="sub">iPhone では、ホーム画面に追加したアプリから開くと通知をオンにできます（Safari の共有ボタン →「ホーム画面に追加」）。</p>}
      {state === "denied" && <p className="sub">通知がブロックされています。スマホの設定で、このアプリ（またはブラウザ）の通知を許可してください。</p>}
      {state === "unsupported" && <p className="sub">このブラウザでは通知を受け取れません。</p>}
    </section>
  );
}

function AddMember() {
  const { snap, act } = useApp();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"child" | "parent">("child");
  return (
    <form style={{ marginTop: 12 }} onSubmit={async (e) => {
      e.preventDefault();
      const r = await act(() => saveMemberAction(snap.month, email, role, name), { ok: "家族に入れました" });
      if (r?.ok) { setEmail(""); setName(""); }
    }}>
      <h3>家族を足す</h3>
      <label className="f">メールアドレス<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="f">呼び名<input required maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="例：おかあさん" /></label>
      <fieldset>
        <legend>役割</legend>
        <div className="chips">
          <label><input type="radio" checked={role === "child"} onChange={() => setRole("child")} /><span>子ども</span></label>
          <label><input type="radio" checked={role === "parent"} onChange={() => setRole("parent")} /><span>親</span></label>
        </div>
      </fieldset>
      <button className="btn sm">足す</button>
    </form>
  );
}

function RemoveMember({ email, name }: { email: string; name: string }) {
  const { snap, act } = useApp();
  return (
    <button className="btn sm ghost" onClick={() => {
      if (window.confirm(`${name} を家族から外しますか？`)) void act(() => removeMemberAction(snap.month, email));
    }}>外す</button>
  );
}
