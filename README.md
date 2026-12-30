# lp-sites

小さなランディングページ（LP）をまとめたリポジトリです。1フォルダ＝1サイトで、Vercel ではサイトごとにプロジェクトを分け、Root Directory にフォルダ名を指定して公開します。

| フォルダ | サイト | Vercel プロジェクト |
|---|---|---|
| `kanko/` | ニッポン観光ランキング | `kanko`（Root Directory = `kanko`） |
| `zukan/` | 日本の爬虫類・両生類図鑑 | `zukan`（Root Directory = `zukan`） |
| `yarukoto/` | 娘のやることカレンダー（Next.js） | `yarukoto`（Root Directory = `yarukoto`）・[公開ページ](https://yarukoto-satoshisakuma-1286.vercel.app) |
| `compass/` | こどもの好き・特性コンパス（家族用。Gemini API、`noindex`＋合言葉） | `compass`（Root Directory = `compass`。手順は `compass/README.md`） |
| `mogumogu/` | 食事の記録（個人用、Next.js）。未公開 | 手順は `mogumogu/README.md` |
| `goarun/` | ランニングの記録とコーチ相談（個人用、Next.js）。未公開 | 手順は `goarun/README.md` |
| `rakure/` | ラクレ：模擬店のための簡単レジ（静的サイト、データは端末内のみ） | `rakure`（Root Directory = `rakure`。使い方は `rakure/README.md`）・[公開ページ](https://rakure.vercel.app) |
| `event-portal/` | イベント参加者ポータル（Next.js。イベントIDで入る開催概要・参加者・資料・チャット、スマホの名札） | https://event-portal-sigma-eight.vercel.app （管理画面は `/admin`。手順は `event-portal/README.md`） |
| `gokan/` | NPO法人ごかんたいそうのホームページ、リニューアルのテスト版（静的サイト）。未公開 | 手順と要確認リストは `gokan/README.md` |

`kanko`・`zukan`・`yarukoto` は Supabase プロジェクト `kanko` を使っています（公開用キーのみ。`yarukoto` のテーブルは `ykc_` 始まり、詳しくは `yarukoto/README.md`）。`.github/workflows/supabase-keepalive.yml` が無料プランの自動一時停止を防ぐため、3日おきに軽い読み取りをします。

Vercel の無料枠は1日100回までしかデプロイできないため、6つのプロジェクトとも作業ブランチの確認用（プレビュー）デプロイを止めてあります。デプロイされるのは `main` に入れたときだけで、そのたびに全プロジェクト分（6回）を使います。急がない変更はまとめて `main` に入れてください。

新しいLPを足すときは、フォルダを1つ作り、Vercel で新しいプロジェクトを作って Root Directory にそのフォルダを指定します。

もとは `Kanko` と `Zukan` の2つのリポジトリでした（履歴はどちらもこのリポジトリに残っています）。
