"use client";

import { useState } from "react";
import { removeMemberAction, saveMemberAction, setPinAction, signOutAction } from "@/app/actions";
import { useApp } from "./ctx";

export function SettingsView() {
  const { snap } = useApp();
  const account = snap.me.role === "parent"; // 親のアカウント（メールログイン）。PIN で切り替え中の子どものスマホは false
  return (
    <>
      {account ? <PinCard /> : (
        <section className="card">
          <h2>親の番号（PIN）</h2>
          <p className="sub">このスマホは娘さんのアカウントで、いまは番号で親の画面に切り替えています。番号の変更と家族の登録は、親のスマホからメールでログインして行ってください。</p>
        </section>
      )}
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

function PinCard() {
  const { snap, act } = useApp();
  const [pin, setPin] = useState("");
  return (
    <section className="card">
      <h2>親の番号（PIN）</h2>
      <p className="sub">娘さんのスマホから親の画面に切り替えるときの4桁の番号です。{snap.me.has_pin ? "忘れたときも、ここで新しい番号にできます（今の番号は聞きません）。" : "まだ決まっていません。"}5回まちがえると15分入れなくなります。</p>
      <form className="add" style={{ marginTop: 8 }} onSubmit={async (e) => {
        e.preventDefault();
        const r = await act(() => setPinAction(snap.month, pin), { ok: "番号を保存しました" });
        if (r?.ok) setPin("");
      }}>
        <input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="新しい番号（4けた）" aria-label="新しい番号" />
        <button className="btn sm" disabled={pin.length !== 4}>{snap.me.has_pin ? "番号を変える" : "番号を決める"}</button>
      </form>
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
