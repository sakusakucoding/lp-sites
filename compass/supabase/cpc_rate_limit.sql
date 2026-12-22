-- こどもの好き・特性コンパス：回数制限の記録（Supabase プロジェクト kanko に追加。接頭辞 cpc_）
-- Vercel の関数だけが service_role で呼ぶ。ブラウザ用の公開キー(anon)からは読めも書けもしない。

create table if not exists public.cpc_rate_limit (
  key          text        not null,   -- 呼び出し元のハッシュ（IP＋パスコード。生のIPは保存しない）
  bucket       text        not null,   -- 'gap'（10秒間隔）/ 'report:YYYY-MM-DD'（日次）
  count        int         not null default 0,
  window_start timestamptz not null default now(),
  primary key (key, bucket)
);

alter table public.cpc_rate_limit enable row level security;
revoke all on public.cpc_rate_limit from anon, authenticated;

-- 1回分を数える。許可なら allowed=true。超過なら retry_after に待ち秒数を返す
create or replace function public.cpc_hit(
  p_key text, p_bucket text, p_max int, p_window_sec int
) returns table (allowed boolean, remaining int, retry_after int)
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.cpc_rate_limit%rowtype;
begin
  delete from public.cpc_rate_limit where window_start < now() - interval '3 days';

  insert into public.cpc_rate_limit (key, bucket) values (p_key, p_bucket)
  on conflict (key, bucket) do nothing;

  select * into r from public.cpc_rate_limit
   where key = p_key and bucket = p_bucket for update;

  if r.window_start < now() - make_interval(secs => p_window_sec) then
    r.count := 0;
    r.window_start := now();
  end if;

  if r.count >= p_max then
    return query select false, 0,
      greatest(1, ceil(extract(epoch from (r.window_start + make_interval(secs => p_window_sec) - now())))::int);
    return;
  end if;

  update public.cpc_rate_limit
     set count = r.count + 1, window_start = r.window_start
   where key = p_key and bucket = p_bucket;
  return query select true, p_max - r.count - 1, 0;
end;
$$;

-- Gemini 側の失敗でレポートが作れなかったとき、1回分を戻す
create or replace function public.cpc_refund(p_key text, p_bucket text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.cpc_rate_limit set count = greatest(0, count - 1)
   where key = p_key and bucket = p_bucket;
$$;

revoke all on function public.cpc_hit(text, text, int, int) from public, anon, authenticated;
revoke all on function public.cpc_refund(text, text) from public, anon, authenticated;
grant execute on function public.cpc_hit(text, text, int, int) to service_role;
grant execute on function public.cpc_refund(text, text) to service_role;
