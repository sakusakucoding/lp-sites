# こどもの好き・特性コンパス（v3）

親が子どもの様子を音声でAIに話し、深掘り質問に答えると、興味6領域と行動特性3軸の「今の傾向」レポートができる家族用アプリです。一般公開はしません（`noindex`＋合言葉）。結果は決めつけではなく、関わり方・環境選びのヒントとして使います。

- 画面: `public/index.html`（ビルド不要、Tailwind CDN、localStorage）
- 共通ロジック: `public/prompts.js`（プロンプト・点数の整形。画面とAPIの両方が使う）
- API: `api/chat.js`（Vercel関数。Gemini APIを呼ぶ。`interview` と `report`）
- 回数制限: `api/_lib/limit.js` ＋ `supabase/cpc_rate_limit.sql`

## 回数制限（無料枠を使い切らないため）
- AIへの呼び出しは **10秒に1回**、レポート生成は **1日3回**（日本時間）。呼び出し元（IP＋合言葉のハッシュ）ごと。
- Geminiが失敗してレポートが作れなかったときは、1回に数えません。
- 同じ対話ログで「レポートを作る」を押すと、保存済みを表示し、回数も使いません。
- Geminiの上限(429)や混雑のときは「現在アクセスが集中しています。少し時間をおいて再度お試しください」と表示します。

## 子どもの情報
- 無料枠のキーでは、入力がGoogleの改善に使われることがあります。そのため名前は画面の表示だけに使い、AIには「この子」として送ります（サーバー経由もブラウザ直接も同じ）。住所や園・学校の名前は話さないでください。
- ニックネームは端末の中（localStorage）にだけ保存します。

## 手元で動かす
```
cd compass
npx vercel dev
```
`.env.example` を見て、環境変数を `vercel dev` に渡します（`.env.local` に書く。コミットしない）。`SUPABASE_*` が無いときは、回数制限がサーバーのメモリ版になります（確認用）。

`npm test` は、Geminiを呼ばずにAPIと回数制限を確かめます。

## デプロイ
1. Supabase プロジェクト `kanko` に `supabase/cpc_rate_limit.sql` を適用する。
2. Vercel で新しいプロジェクトを作り、Root Directory を `compass` にする。
3. Environment Variables に `.env.example` の項目を設定する（`SUPABASE_SERVICE_ROLE_KEY` はサーバー側だけ）。
4. 画面の「設定」で、ニックネームと合言葉を入れる。

## 要確認
- 2択質問カードの8問は、元の文言が手元に無かったため仮に作った8問です（`public/index.html` の `CARDS`）。
- 「完璧主義・慎重」は、画面では「じっくり慎重」にやわらげています（`public/prompts.js` の `TRAITS`）。
- 「言葉・ごっこ」は、対話トピック `words` として追加しています。
