# lp-sites

小さなランディングページ（LP）をまとめたリポジトリです。1フォルダ＝1サイトで、Vercel ではサイトごとにプロジェクトを分け、Root Directory にフォルダ名を指定して公開します。

| フォルダ | サイト | Vercel プロジェクト |
|---|---|---|
| `kanko/` | ニッポン観光ランキング | `kanko`（Root Directory = `kanko`） |
| `zukan/` | 日本の爬虫類・両生類図鑑 | `zukan`（Root Directory = `zukan`） |
| `yarukoto/` | 娘のやることカレンダー（Next.js） | `yarukoto`（Root Directory = `yarukoto`、作成前） |

`kanko` と `zukan` は Supabase プロジェクト `kanko` を使っています（公開用キーのみ）。`yarukoto` は別で、bva-dashboard の Supabase を `ykc_` 始まりのテーブルで共用しています（詳しくは `yarukoto/README.md`）。`.github/workflows/supabase-keepalive.yml` が無料プランの自動一時停止を防ぐため、3日おきに軽い読み取りをします。

新しいLPを足すときは、フォルダを1つ作り、Vercel で新しいプロジェクトを作って Root Directory にそのフォルダを指定します。

もとは `Kanko` と `Zukan` の2つのリポジトリでした（履歴はどちらもこのリポジトリに残っています）。
