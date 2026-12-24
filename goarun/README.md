# GOARUN（ランニングの記録とコーチ相談）

走った記録を残し、AI コーチと相談する個人用アプリ。要件は `REQUIREMENTS.md`、フェーズ1の計画は `PLAN-phase1.md`。
AI の助言は目安で、医療的な指導ではない。

## 使い始めるまで

1. `.env.local` の `GEMINI_API_KEY` に Gemini の API キーを入れる
2. ログインに使うメールアドレスを登録する（Supabase の SQL エディタで1回）
   ```sql
   insert into public.gr_members (email) values ('小文字のメールアドレス');
   ```
3. `npm install` → `npm run dev` → ログイン → 設定で走歴などを入れる（任意）

## 公開するとき（まだしていない）

Vercel で lp-sites から新しいプロジェクトを作り、Root Directory を `goarun` にする。
環境変数は `.env.example` の項目。`lp-sites\goarun` はこの PC ではジャンクションだが、git には普通のファイルとして入る。

## Supabase

ほかのアプリと同じ「private app」プロジェクトを共用し、テーブル・関数はすべて `gr_` 始まり（`supabase/migrations/`、適用済み）。
`gr_members` にあるアドレスの人だけが使え、記録は本人にしか見えない。権限の確認は `supabase/tests/rls.sql`。

## AI

既定のモデルは `gemini-3.5-flash-lite`（`GEMINI_MODEL` で変更）。
送るのは、スクショ読み取りの画像と、相談の文章・直近4週の記録・コーチノート・プロフィール。氏名とメールは送らない。
無料枠は入力が Google の改善に使われることがある。

## 開発

```bash
npm test
npm run typecheck && npm run lint && npm run build
```

画面の見本は開発中だけ `/demo`。
