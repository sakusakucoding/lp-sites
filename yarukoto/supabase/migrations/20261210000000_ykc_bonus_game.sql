-- 花丸ボーナスゲーム（流れ星ジャンプ30秒）。花丸がついた日ごとに、子どもが1回だけ遊べる。
-- * 遊べるのは、花丸が確定している日の当日から3日前まで。1日1回（始めた時点で1回使う）
-- * ポイントは3秒ごとに1ポイント、最大10ポイント。画面の申告をそのまま信じず、
--   始めてからの経過時間で上限を決める（3秒ごとに1ポイント。通信のずれ分として1ポイントだけ余裕を見る）
-- * 取れたポイントは「確定ポイント」（earned）に足す

create table public.ykc_bonus_plays (
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  date date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  points int not null default 0 check (points between 0 and 10),
  primary key (family_id, date)
);
comment on table public.ykc_bonus_plays is 'やることカレンダー: 花丸ボーナスゲームの結果（花丸の日ごとに1回）。書き込みは ykc_bonus_* 関数だけ';
alter table public.ykc_bonus_plays enable row level security;
revoke insert, update, delete, truncate on public.ykc_bonus_plays from anon, authenticated;
revoke all on public.ykc_bonus_plays from anon;
create policy ykc_bonus_plays_read on public.ykc_bonus_plays for select to authenticated
  using (family_id = (select ykc_private.family_id()));

-- ボーナスのポイントも確定ポイントに入れる
create or replace function ykc_private.points(p_family uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (
    select coalesce(sum(points) filter (where status = 'approved'), 0) as earned,
           coalesce(sum(points) filter (where status = 'applied'), 0) as pending
    from public.ykc_checks where family_id = p_family
  ), b as (
    select coalesce(sum(points), 0) as bonus from public.ykc_bonus_plays where family_id = p_family
  ), r as (
    select coalesce(sum(cost) filter (where status = 'approved'), 0) as spent,
           coalesce(sum(cost) filter (where status = 'requested'), 0) as reserved
    from public.ykc_redemptions where family_id = p_family
  )
  select jsonb_build_object(
    'earned', c.earned + b.bonus, 'bonus', b.bonus, 'pending', c.pending, 'spent', r.spent, 'reserved', r.reserved,
    'balance', c.earned + b.bonus - r.spent, 'available', c.earned + b.bonus - r.spent - r.reserved)
  from c, b, r;
$$;

-- ゲームを始める（ここで1回使う）。子どものアカウントだけ
create or replace function public.ykc_bonus_start(p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if m.role <> 'child' then
    raise exception 'ykc: child only' using errcode = '42501';
  end if;
  if p_date is null or p_date > ykc_private.today() or p_date < ykc_private.today() - 3
     or not exists (select 1 from public.ykc_day_results r where r.family_id = m.family_id and r.date = p_date) then
    raise exception 'ykc: bonus not available' using errcode = '22023';
  end if;
  begin
    insert into public.ykc_bonus_plays(family_id, date) values (m.family_id, p_date);
  exception when unique_violation then
    raise exception 'ykc: bonus already played' using errcode = '22023';
  end;
end;
$$;

-- 結果を送る。取れるポイントは、画面の申告と「経過時間÷3秒（+1）」と10のいちばん小さいもの
create or replace function public.ykc_bonus_finish(p_date date, p_points int)
returns int language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; b public.ykc_bonus_plays; allowed int; got int;
begin
  m := ykc_private.require_member();
  if m.role <> 'child' then
    raise exception 'ykc: child only' using errcode = '42501';
  end if;
  select * into b from public.ykc_bonus_plays where family_id = m.family_id and date = p_date for update;
  if b.date is null or b.finished_at is not null then
    raise exception 'ykc: bonus not available' using errcode = '22023';
  end if;
  allowed := least(10, floor(extract(epoch from (now() - b.started_at)) / 3)::int + 1);
  got := greatest(0, least(coalesce(p_points, 0), allowed));
  update public.ykc_bonus_plays set finished_at = now(), points = got where family_id = m.family_id and date = p_date;
  return got;
end;
$$;

revoke execute on function public.ykc_bonus_start(date), public.ykc_bonus_finish(date, int) from public, anon;
grant execute on function public.ykc_bonus_start(date), public.ykc_bonus_finish(date, int) to authenticated;
