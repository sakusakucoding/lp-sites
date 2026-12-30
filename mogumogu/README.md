# もぐもぐ（食事の記録）

文字で食事を書くと AI がカロリーと PFC を見積もり、直して保存すると1日の合計が分かる個人用アプリ。
要件は `REQUIREMENTS.md`、フェーズ1の計画は `PLAN-phase1.md`。AI の数値は目安で、医療的な指導ではない。

## 使い始めるまで

1. `.env.local` の `GEMINI_API_KEY` に Gemini の API キーを入れる
2. ログインに使うメールアドレスを登録する（Supabase の SQL エディタで1回）
   ```sql
   insert into public.mg_members (email) values ('小文字のメールアドレス');
   ```
3. `npm install` → `npm run dev` → ログイン → 身長・体重などを入れる

## 公開するとき（まだしていない）

Vercel で lp-sites から新しいプロジェクトを作り、Root Directory を `mogumogu` にする。
環境変数は `.env.example` の項目。`lp-sites\mogumogu` はこの PC ではジャンクションだが、git には普通のファイルとして入る。

## Supabase

ほかのアプリと同じ「private app」プロジェクトを共用し、テーブル・関数はすべて `mg_` 始まり（`supabase/migrations/`、適用済み）。
`mg_members` にあるアドレスの人だけが使え、記録は本人にしか見えない。権限の確認は `supabase/tests/rls.sql`。

## AI

既定のモデルは `gemini-3.5-flash-lite`（`GEMINI_MODEL` で変更）。送るのは食事の文章と、その日の合計・目標カロリーだけ。
無料枠は入力が Google の改善に使われることがある。

## 開発

```bash
npm test
npm run typecheck && npm run lint && npm run build
```

画面の見本は開発中だけ `/demo`。
