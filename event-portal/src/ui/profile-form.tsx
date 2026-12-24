"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { deleteProfile, saveProfile } from "@/app/e/[code]/me/actions";
import { COLORS, colorOf, len, LIMITS, type Person } from "@/lib/model";
import { Avatar, StandardIcon } from "./avatar";
import { STANDARD_ICONS } from "./standard-icons";

type Kind = "default" | "standard" | "custom";

export function ProfileForm({ code, from, me, iconBlocked }: { code: string; from: string; me: Person | null; iconBlocked: boolean }) {
  const [state, action, pending] = useActionState(saveProfile.bind(null, code), {});
  const [nickname, setNickname] = useState(me?.nickname ?? "");
  const [bio, setBio] = useState(me?.bio ?? "");
  const [kind, setKind] = useState<Kind>(me?.icon.kind ?? "standard");
  const [no, setNo] = useState(me?.icon.kind === "standard" ? me.icon.no : 0);
  const [color, setColor] = useState(me?.icon.color ?? 0);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [imageError, setImageError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const c = colorOf(color);
  const saved = me?.icon.kind === "custom" ? me.icon : null;
  const bioLeft = LIMITS.bio - len(bio.trim());

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setImageError("");
    try {
      const small = await shrink(file);
      setImage({ file: small, url: URL.createObjectURL(small) });
      setKind("custom");
    } catch {
      setImageError("この画像は読み込めませんでした。別の画像を選んでください。");
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const form = new FormData();
    form.set("nickname", nickname);
    form.set("bio", bio);
    form.set("from", from);
    // 絵柄を選ばないまま保存したら「アイコンなし」として登録する
    form.set("icon_kind", kind === "standard" && !no ? "default" : kind);
    form.set("icon_no", String(no));
    form.set("color_no", String(color || (kind === "standard" && no ? 1 : 0)));
    if (kind === "custom" && image) form.set("icon_file", image.file);
    startTransition(() => action(form));
  }

  const preview = kind === "custom" ? (
    // eslint-disable-next-line @next/next/no-img-element -- 端末内の画像のプレビュー
    image ? <img className="avatar" src={image.url} alt="" /> : saved ? <Avatar code={code} id={me!.id} icon={saved} /> : <StandardIcon no={null} color={color} />
  ) : <StandardIcon no={kind === "standard" && no ? no : null} color={color || (kind === "standard" && no ? 1 : 0)} />;

  return (
    <form className="stack profile" onSubmit={submit}>
      <div className="profile-preview" style={{ "--c": c.main, "--tint": c.tint, "--ink": c.ink } as React.CSSProperties} aria-hidden="true">
        {preview}
        <strong>{nickname.trim() || "ニックネーム"}</strong>
      </div>

      <div className="card stack">
        <div className="field">
          <label htmlFor="nickname">ニックネーム</label>
          <input id="nickname" required maxLength={40} value={nickname} onChange={(e) => setNickname(e.target.value)} autoComplete="nickname" />
          <p className="hint">{LIMITS.nickname}文字まで。名札に大きく表示されます。</p>
        </div>
        <div className="field">
          <label htmlFor="bio">自己紹介<small>任意</small></label>
          <textarea id="bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} aria-describedby="bio-left" />
          <p id="bio-left" className={bioLeft < 0 ? "error" : "hint"}>{bioLeft < 0 ? `${-bioLeft}文字多すぎます` : `あと${bioLeft}文字`}</p>
        </div>
      </div>

      <fieldset className="card stack icon-field">
        <legend>アイコン<small>任意</small></legend>
        {iconBlocked ? <p className="warn">自分の画像は、運営の判断で表示されていません。「絵柄から選ぶ」なら、アイコンが表示されます。</p> : null}
        <div className="seg" role="radiogroup" aria-label="アイコンの種類">
          {([["standard", "絵柄から選ぶ"], ["custom", "自分の画像"], ["default", "なし"]] as const).map(([k, label]) => (
            <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{label}</label>
          ))}
        </div>

        {kind === "standard" ? (
          <div className="icon-grid" role="radiogroup" aria-label="絵柄">
            {STANDARD_ICONS.map((icon, i) => (
              <label key={icon.name}>
                <input type="radio" name="no" checked={no === i + 1} onChange={() => setNo(i + 1)} />
                <StandardIcon no={i + 1} color={color || 1} />
                <span>{icon.name}</span>
              </label>
            ))}
          </div>
        ) : null}

        {kind === "custom" ? (
          <div className="upload">
            <input ref={picker} type="file" accept="image/*" hidden aria-label="アイコンにする画像" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            <button type="button" className="btn-sub" onClick={() => picker.current?.click()}>{image || saved ? "画像を変更する" : "画像を選ぶ"}</button>
            <p className="hint">中央を正方形に切り抜きます。撮影場所などの情報は、保存するときに取り除きます。</p>
            {imageError ? <p role="alert" className="error">{imageError}</p> : null}
          </div>
        ) : null}

        <div className="field">
          <p id="color-label" className="label">色<small>名札の色にもなります</small></p>
          <div className="colors" role="radiogroup" aria-labelledby="color-label">
            {COLORS.map((x) => (
              <label key={x.no} style={{ background: x.main, color: x.ink }}>
                <input type="radio" name="color" checked={color === x.no} onChange={() => setColor(x.no)} aria-label={x.name} />
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
      <button type="submit" className="btn" disabled={pending || !nickname.trim() || len(nickname.trim()) > LIMITS.nickname || bioLeft < 0}>
        {pending ? "保存しています…" : me ? "保存する" : "登録する"}
      </button>
      {me ? <DeleteButton code={code} /> : null}
    </form>
  );
}

function DeleteButton({ code }: { code: string }) {
  const [state, run, pending] = useActionState(() => deleteProfile(code), {});
  return (
    <div className="danger-zone">
      <button type="button" className="btn-text-danger" disabled={pending}
        onClick={() => { if (window.confirm("プロフィールを削除しますか？ チャットの投稿も一緒に消え、元に戻せません。")) startTransition(run); }}>
        プロフィールを削除する
      </button>
      {state.error ? <p role="alert" className="error">{state.error}</p> : null}
    </div>
  );
}

/** 送る前に、中央を切り抜いて 512×512 の JPEG に縮小する（通信量を減らすため。最終的な検査と変換はサーバーが行う） */
async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(512, side);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.9));
  if (!blob) throw new Error("toBlob");
  return new File([blob], "icon.jpg", { type: "image/jpeg" });
}
