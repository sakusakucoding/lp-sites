# event-portal（イベント参加者ポータル）開発メモ

- 返答・コメント・コミットメッセージは日本語。最初に README.md と REQUIREMENTS.md を読む。
- Next.js 16。書く前に `node_modules/next/dist/docs/` の該当ガイドを読む（AGENTS.md）。
- `db()` は RLS を通り抜ける。使う前に必ず、参加者側は `getEvent` / `getTab` / `getMe`、管理者側は `requireAdmin` / `adminEvent` を通し、行は `event_id` でも絞る。レイアウトでの確認だけに頼らない。
- 画面に渡すのは `toPerson` などで選んだ項目だけ。`photo_url`・`photo_pass`・`owner_hash` をクライアントに渡さない。
- テーブル・関数・バケットの名前は `evp_`（バケットは `evp-`）で始める。スキーマ変更は `supabase/migrations/` にファイルを足す。
- 標準アイコンの番号（1〜18）と色の番号（1〜9）は DB に入っている。並べ替えない。
- 確認：`npm test && npm run test:db && npx tsc --noEmit && npm run lint && npm run build && npm run test:e2e`
