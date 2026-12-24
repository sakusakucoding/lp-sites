# イベント参加者ポータル（event-portal）

参加者がイベントIDを入れると、開催概要・参加者・資料・チャットを1か所で見られるサイト。スマホはそのまま名札になる。
要件は [`REQUIREMENTS.md`](REQUIREMENTS.md)（ファイナル版）。これはその初期版のデモ。

- Next.js 16（App Router）＋ Supabase（DB・Storage・管理者のメール認証）＋ Vercel
- 参加者：`/`（ID入力と履歴）→ `/e/<イベントID>`　管理者：`/admin`

## 公開するまで

1. **Supabase のプロジェクトを用意する**。家族用のアプリとは分けることを強くすすめる（このアプリのサーバーは secret キーを使い、同じプロジェクトのすべてのデータを読み書きできるため）
2. `supabase/migrations/` を適用する（`evp_` で始まるテーブル・関数と、非公開のバケット2つができる）。`supabase/seed.sql` は見本なので本番には入れない
3. **Vercel** で新しいプロジェクトを作り、Root Directory を `event-portal` にして、環境変数を入れる

   | 変数 | 中身 |
   |---|---|
   | `SUPABASE_URL` | プロジェクトの URL（ビルド時にも使う） |
   | `SUPABASE_PUBLISHABLE_KEY` | 公開用キー（管理者のログインに使う） |
   | `SUPABASE_SECRET_KEY` | secret キー。**サーバーだけで使う。`NEXT_PUBLIC_` を付けない** |
   | `ADMIN_EMAILS` | 管理画面に入れるメールアドレス（カンマ区切り） |

4. Supabase の Authentication → URL Configuration で、Site URL をサイトのURLにし、Redirect URLs に `https://<サイト>/admin/auth/callback` を足す
5. `/admin` からログインし、イベントを作って公開する

Supabase の標準のメール送信は、1時間に送れる数がごく少なく、宛先もプロジェクトのメンバーに限られる。管理者がメンバー本人ならそのままで足りる。

## 運用で気をつけること

- **イベントIDは鍵ではない**。知っている人はだれでも見られる。推測されにくいID（「自動で作る」）を使い、見られて困る内容は載せない
- **写真の合言葉が守るのは、共有リンクを知るまで**。開いた人がURLを転送すれば、ほかの人も見られる。Google Drive 側で「閲覧者」にし、公開期間が終わったら共有を止める
- **登録は、同じ端末の同じブラウザでだけ編集できる**。LINE の中で開いた画面と Safari / Chrome は別のブラウザとして扱われるので、案内には「Safari や Chrome で開いてください」と添える（LINE で送るURLは、末尾に `?openExternalBrowser=1` を付けると標準のブラウザで開く）
- iPhone の Safari は、7日ほど開かなかったサイトの履歴（localStorage）を消すことがある。イベントIDを入れ直せば開ける。参加者登録（Cookie）は残る
- 名札モードの全画面・横向き固定は Android の Chrome などだけ。iPhone では、画面が縦のままでも横に置けば正しく読める向きに表示する。省電力モードでは画面が消えることがある
- 無料プランの Supabase は、1週間使わないと止まる。公開したら `.github/workflows/supabase-keepalive.yml` に足す

## 決めたこと

| 項目 | 内容 |
|---|---|
| 本人の識別 | 登録したときに、推測できない印を httpOnly Cookie に入れる。DB にはイベントIDと混ぜたハッシュだけを置く。Supabase の匿名ログインは、同じIPからの回数に上限があり（初期値は1時間30回）、会場の共用Wi-Fiで登録が詰まるので使わない |
| DB・画像・資料 | ブラウザから直接は読めない（RLS を有効にしてポリシーなし、権限も外す）。サーバーが「公開中か・本人か・管理者か」を確かめてから返す。資料は10分だけ有効なURLへ転送する |
| イベントの分離 | 別イベントの参加者での投稿などは、複合外部キーで DB が拒む |
| チャットの更新 | 見ているあいだ4秒おき（2分動きがなければ12秒おき）に確かめる。変わっていなければ中身は送らない。画面を閉じている・裏にあるときは止まる |
| チャットの制限 | 1人あたり10秒に5件・5分に40件、1件500文字 |
| プロフィールの削除 | チャットの投稿も一緒に消える |
| 参加者の非表示 | 一覧とチャットから消え、投稿もできなくなる。画像だけの非表示もできる |
| 自分の画像 | 端末で縮小して送り、サーバーで 256×256 の WebP に作り直す（撮影場所などの情報はここで消える） |
| イベントID | 半角の英小文字・数字・ハイフンで4〜32文字。大文字・全角で入れても直す。公開中は変えられない |
| 独自ページ | 見出し・文章・画像・PDFなどの資料・リンクを並べる（デモ）。作成直後は非表示 |

写真の合言葉は、まちがいを接続元ごとに15分30回で止める。会場では全員が同じ接続元になるので、正しい入力は数えない。

## 開発

Docker が必要。

```bash
npm install
npx supabase start            # DB・認証・Storage をローカルに立てる（見本データ入り。イベントIDは sample）
cp .env.example .env.local    # npx supabase status の値を入れる。ADMIN_EMAILS は好きなアドレスでよい
npm run dev                   # 管理者のログインメールは http://127.0.0.1:54324 に届く
```

```bash
npm test             # 入力の検証・日時・リンクなどの単体テスト
npm run test:db      # マイグレーションを使い捨ての Postgres に入れて、権限・分離・制限を確かめる
npm run build && npm run test:e2e   # 要件8章の受入確認を、本物のブラウザとローカルの Supabase で通す
npx tsc --noEmit && npm run lint
```

## 構成

- `supabase/migrations/` … テーブル・制約・関数・バケット
- `src/lib/model.ts` … 型・上限・入力の検証（画面とサーバーで共通。DB の check と同じ値にする）
- `src/lib/viewer.ts` … 参加者側の読み込みと本人の識別　`src/lib/admin.ts` … 管理者の確認
- `src/app/e/[code]/` … 参加者側の画面　`src/app/admin/` … 管理画面と操作（`actions.ts`）
- `src/ui/` … 部品。`standard-icons.tsx` が標準アイコン18種、`nametag.tsx` が名札モード
