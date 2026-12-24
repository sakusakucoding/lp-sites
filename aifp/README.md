# AIFP

質問に答えると、ライフプラン表と「教育費・家の予算・老後に必要な額」を出すアプリ。要件は [REQUIREMENTS.md](REQUIREMENTS.md)。

サーバーを使わない静的サイト（Next.js）。回答は端末の中（localStorage）だけに保存し、外には送らない。未公開。

```
npm install
npm run dev          # http://localhost:3000
npm run build        # out/ に書き出す
npm run lint
npm test             # 自動テスト
npm run typecheck    # 型の確認
node tests/show.ts 共働き子2人   # 架空の家族の結果を表で見る
```

| ファイル | 内容 |
|---|---|
| `src/lib/rates.ts` | 税率・保険料率・統計値と出典。毎年ここを差し替える |
| `src/lib/scenarios.ts` | 楽観・標準・悲観の前提 |
| `src/lib/tax.ts` `social.ts` `takehome.ts` | 税金、社会保険料、手取り |
| `src/lib/pension.ts` `education.ts` `loan.ts` | 年金、教育費、ローン |
| `src/lib/simulate.ts` | 年ごとの表 |
| `src/lib/goals.ts` | 3つの問いへの答え（逆算） |
| `src/lib/answers.ts` | 質問の一覧と、回答を計算に渡す部分 |
| `src/ui/` | 質問・結果・前提・データの画面 |

リポジトリは公開されているので、**自分の年収などの実データはコミットしない**。テストは架空の家族（`tests/families.ts`）を使う。
