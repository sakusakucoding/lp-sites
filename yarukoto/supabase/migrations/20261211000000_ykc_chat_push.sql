-- チャット（連絡帳）の新着通知。書き込みがあったら、書いた人以外の家族の端末へ Web Push を送る。
-- * これまで通知の宛先は親だけだったが、娘さんの端末も登録できるようにする
--   （毎日20時の承認待ち通知は、これまでどおり親の端末にだけ送る: ykc_push_digest は role = 'parent' で絞っている）
-- * 送るのは Vercel のサーバー（書き込みの直後）。DB の鍵は持たないので、定期実行と同じ合言葉（CRON_SECRET）で
--   ykc_push_comment を呼ぶ。宛先と本文は DB の書き込み内容から作る（呼び出し側は書き込みの id を渡すだけ）

create or replace function public.ykc_push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if p_endpoint is null or p_endpoint not like 'https://%' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'ykc: bad subscription' using errcode = '22023';
  end if;
  insert into public.ykc_push_subs (endpoint, email, p256dh, auth)
  values (p_endpoint, m.email, p_p256dh, p_auth)
  on conflict (endpoint) do update set email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- 書き込みの通知（宛先と文面）。書いた人の端末は除く
create or replace function public.ykc_push_comment(p_secret text, p_comment_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.ykc_daily_comments; author_email text;
begin
  perform ykc_private.check_cron_secret(p_secret);
  select * into c from public.ykc_daily_comments where id = p_comment_id;
  if c.id is null then return null; end if;
  select lower(u.email) into author_email from auth.users u where u.id = c.author_id;
  return jsonb_build_object(
    'title', c.author_name || ' からチャット',
    'body', case when char_length(c.body) > 80 then left(c.body, 80) || '…' else c.body end,
    'date', c.date,
    'targets', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.ykc_push_subs s
      join public.ykc_members m on m.email = s.email and m.family_id = c.family_id
      where s.email is distinct from author_email
    ), '[]'::jsonb));
end;
$$;

revoke execute on function public.ykc_push_comment(text, uuid) from public;
grant execute on function public.ykc_push_comment(text, uuid) to anon, authenticated;
