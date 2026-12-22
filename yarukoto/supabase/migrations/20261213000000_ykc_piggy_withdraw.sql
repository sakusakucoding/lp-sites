-- 貯金箱の払い戻し申請。ポイントの交換申請（ykc_redemptions）と同じ仕組みで、10円単位で金額を指定する。
-- * 入ったお金（累積）= 花丸の日数 × daily_yen。これは記録として残り続ける
-- * 払い戻しの申請 → 親が承認すると、その金額だけ「いまの残高」が減る。申請中の分は申請に使えない
-- * 残高 = 累積 − 承認済みの払い戻し。申請に使える額 = 残高 − 申請中

create table public.ykc_piggy_withdrawals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  kid_id uuid not null references public.ykc_kids(id) on delete cascade,
  amount int not null check (amount > 0 and amount % 10 = 0 and amount <= 1000000),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'cancelled')),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
comment on table public.ykc_piggy_withdrawals is 'やることカレンダー: 貯金箱の払い戻し申請（10円単位）。approved になった時点で残高が減る';
create index ykc_piggy_withdrawals_kid on public.ykc_piggy_withdrawals(kid_id, requested_at desc);
alter table public.ykc_piggy_withdrawals enable row level security;
revoke insert, update, delete, truncate on public.ykc_piggy_withdrawals from anon, authenticated;
revoke all on public.ykc_piggy_withdrawals from anon;
create policy ykc_piggy_withdrawals_read on public.ykc_piggy_withdrawals for select to authenticated
  using (family_id = (select ykc_private.family_id()));

-- 1人の貯金箱の集計
create or replace function ykc_private.piggy_of(p_kid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with k as (select * from public.ykc_kids where id = p_kid),
  e as (select k.daily_yen * (select count(*) from public.ykc_day_results r where r.kid_id = k.id) as earned from k),
  w as (
    select coalesce(sum(amount) filter (where status = 'approved'), 0) as spent,
           coalesce(sum(amount) filter (where status = 'requested'), 0) as reserved
    from public.ykc_piggy_withdrawals where kid_id = p_kid
  )
  select jsonb_build_object('earned', e.earned, 'spent', w.spent, 'reserved', w.reserved,
                            'balance', e.earned - w.spent, 'available', e.earned - w.spent - w.reserved)
  from e, w;
$$;

-- 子どもごとの集計（家族の分）
create or replace function public.ykc_piggy_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  return coalesce((
    select jsonb_object_agg(k.id, ykc_private.piggy_of(k.id)) from public.ykc_kids k where k.family_id = m.family_id
  ), '{}'::jsonb);
end;
$$;

-- 払い戻しの申請（家族のだれでも。ふつうは娘さんか親）。ポイントなしの子どもの貯金箱だけ
create or replace function public.ykc_piggy_request(p_kid uuid, p_amount int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids; wid uuid; avail int;
begin
  m := ykc_private.require_member();
  k := ykc_private.kid_of(m.family_id, p_kid);
  if k.kind <> 'simple' then
    raise exception 'ykc: no piggy bank' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount % 10 <> 0 or p_amount > 1000000 then
    raise exception 'ykc: bad amount' using errcode = '22023';
  end if;
  perform 1 from public.ykc_families where id = m.family_id for update;  -- 同時の申請で残高を超えないように
  avail := (ykc_private.piggy_of(k.id) ->> 'available')::int;
  if avail < p_amount then
    raise exception 'ykc: not enough money' using errcode = '22023';
  end if;
  insert into public.ykc_piggy_withdrawals(family_id, kid_id, amount, requested_by)
    values (m.family_id, k.id, p_amount, (select auth.uid()))
    returning id into wid;
  return wid;
end;
$$;

-- 申請の取り下げ（申請した本人か親。申請中のものだけ）
create or replace function public.ykc_piggy_cancel(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  update public.ykc_piggy_withdrawals
    set status = 'cancelled', decided_by = (select auth.uid()), decided_at = now()
    where id = p_id and family_id = m.family_id and status = 'requested'
      and (requested_by = (select auth.uid()) or ykc_private.is_parent());
end;
$$;

-- 承認・見送り（親）。承認で残高が減る
create or replace function public.ykc_piggy_decide(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; w public.ykc_piggy_withdrawals; bal int;
begin
  m := ykc_private.require_parent();
  perform 1 from public.ykc_families where id = m.family_id for update;
  select * into w from public.ykc_piggy_withdrawals where id = p_id and family_id = m.family_id and status = 'requested';
  if w.id is null then
    raise exception 'ykc: request not found' using errcode = 'P0002';
  end if;
  if p_approve then
    bal := (ykc_private.piggy_of(w.kid_id) ->> 'balance')::int;
    if bal < w.amount then
      raise exception 'ykc: not enough money' using errcode = '22023';
    end if;
  end if;
  update public.ykc_piggy_withdrawals
    set status = case when p_approve then 'approved' else 'rejected' end,
        decided_by = (select auth.uid()), decided_at = now()
    where id = w.id;
end;
$$;

-- 毎日20時の通知にも、払い戻しの申請を数える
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
             ((select count(*) from public.ykc_redemptions r where r.family_id = m.family_id and r.status = 'requested')
              + (select count(*) from public.ykc_piggy_withdrawals w where w.family_id = m.family_id and w.status = 'requested'))::int as requests
    ) f on f.checks + f.requests > 0
  ), '[]'::jsonb);
end;
$$;

revoke execute on function ykc_private.piggy_of(uuid) from public, anon, authenticated;
revoke execute on function public.ykc_piggy_summary(), public.ykc_piggy_request(uuid, int),
  public.ykc_piggy_cancel(uuid), public.ykc_piggy_decide(uuid, boolean) from public, anon;
grant execute on function public.ykc_piggy_summary(), public.ykc_piggy_request(uuid, int),
  public.ykc_piggy_cancel(uuid), public.ykc_piggy_decide(uuid, boolean) to authenticated;
