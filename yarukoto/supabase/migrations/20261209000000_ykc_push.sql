-- 親のスマホへの通知（Web Push）。毎日20時に、承認待ち（やることの申請・交換の申請）があれば知らせる。
-- * 通知を受け取る端末は ykc_push_subs。親のアカウントだけが登録できる（家族から外すと消える）
-- * 送るのは Vercel の定期実行（/api/cron/notify）。DB の鍵を持たないので、合言葉（CRON_SECRET）の
--   ハッシュを ykc_private.push_config に置き、ykc_push_digest / ykc_push_drop はそれで確かめる

create table public.ykc_push_subs (
  endpoint text primary key check (endpoint like 'https://%'),
  email text not null references public.ykc_members(email) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
comment on table public.ykc_push_subs is 'やることカレンダー: 通知を受け取る親の端末（Web Push の宛先）。関数からだけ読み書きする';
create index ykc_push_subs_email on public.ykc_push_subs(email);
alter table public.ykc_push_subs enable row level security;
revoke all on public.ykc_push_subs from anon, authenticated;

-- 定期実行の合言葉（sha256 の16進）。値はマイグレーションには書かず、本番で別に入れる
create table ykc_private.push_config (
  id int primary key default 1 check (id = 1),
  cron_secret_sha256 text not null
);
revoke all on ykc_private.push_config from public, anon, authenticated;

create or replace function ykc_private.check_cron_secret(p_secret text)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (
    select 1 from ykc_private.push_config c
    where c.cron_secret_sha256 = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'ykc: bad cron secret' using errcode = '42501';
  end if;
end;
$$;

-- この端末で通知を受け取る（親のアカウントだけ）
create or replace function public.ykc_push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent only' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint not like 'https://%' or char_length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'ykc: bad subscription' using errcode = '22023';
  end if;
  insert into public.ykc_push_subs (endpoint, email, p256dh, auth)
  values (p_endpoint, m.email, p_p256dh, p_auth)
  on conflict (endpoint) do update set email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

-- この端末の通知をやめる
create or replace function public.ykc_push_unsubscribe(p_endpoint text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  delete from public.ykc_push_subs where endpoint = p_endpoint and email = m.email;
end;
$$;

-- 通知の宛先と件数（定期実行から）。承認待ちがある家族の、親の端末だけ
create or replace function public.ykc_push_digest(p_secret text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform ykc_private.check_cron_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
                                        'checks', f.checks, 'requests', f.requests))
    from public.ykc_push_subs s
    join public.ykc_members m on m.email = s.email and m.role = 'parent'
    join lateral (
      select (select count(*) from public.ykc_checks c where c.family_id = m.family_id and c.status = 'applied')::int as checks,
             (select count(*) from public.ykc_redemptions r where r.family_id = m.family_id and r.status = 'requested')::int as requests
    ) f on f.checks + f.requests > 0
  ), '[]'::jsonb);
end;
$$;

-- 届かなくなった端末を消す（定期実行から）
create or replace function public.ykc_push_drop(p_secret text, p_endpoint text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform ykc_private.check_cron_secret(p_secret);
  delete from public.ykc_push_subs where endpoint = p_endpoint;
end;
$$;

revoke execute on function ykc_private.check_cron_secret(text) from public, anon, authenticated;
revoke execute on function public.ykc_push_subscribe(text, text, text), public.ykc_push_unsubscribe(text),
  public.ykc_push_digest(text), public.ykc_push_drop(text, text) from public;
grant execute on function public.ykc_push_subscribe(text, text, text), public.ykc_push_unsubscribe(text) to authenticated;
grant execute on function public.ykc_push_digest(text), public.ykc_push_drop(text, text) to anon, authenticated;
