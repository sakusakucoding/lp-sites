# yarukoto（娘のやることカレンダー）開発メモ

- 返答・コメント・コミットメッセージは日本語。最初に README.md を読む。
- Next.js 16。書く前に `node_modules/next/dist/docs/` の該当ガイドを読む（AGENTS.md）。
- Supabase は bva-dashboard（`katpxtxaptdqufdltisj`）を **Amufurea などと共用**。
  - このアプリのテーブル・関数は必ず `ykc_` で始める。権限判定の関数は `ykc_private` スキーマ。ほかのテーブルは触らない。
  - Site URL・メール文面・SMTP など Auth の共通設定は変えない。
  - スキーマ変更は `supabase/migrations/` にファイルを足し、`npm run test:db` を通してから適用する。
- 権限は DB 側で守る：テーブルは読み取りだけ RLS で許し、書き込みは `public.ykc_*` 関数の中で判定する。画面の出し分けは表示のためだけ。
- 日付は日本時間（`ykc_private.today()` / `jstToday()`）。花丸（`ykc_day_results`）は一度入ったら消さない。
- 確認：`npm test && npm run test:db && npx tsc --noEmit && npx eslint src && npm run build`
