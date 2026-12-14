-- 子どもを2人以上にする（弟のページ）。1つの家族の中に「子ども」の一覧（ykc_kids）を持ち、
-- やること・チェック・花丸・ボーナスゲームを子どもごとに分ける。
-- * kind = 'points'（ポイント制。学ぼう・やってみよう・家のお手伝いの3種類）
--   kind = 'simple'（ポイントなし。家のお手伝い・やってみようの2種類。花丸の日は daily_yen 円が貯金箱に入る）
-- * これまでの記録は、家族のいちばん最初の子ども（ポイント制）のものとして残る
-- * 古い画面のままでも動くよう、子どもを指定する引数は最後に付けて、省くと「最初の子ども」になる

create table public.ykc_kids (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  kind text not null default 'points' check (kind in ('points', 'simple')),
  daily_yen int not null default 0 check (daily_yen between 0 and 10000),  -- 花丸の日に貯金箱へ入る金額
  sort int not null default 0,
  created_at timestamptz not null default now()
);
comment on table public.ykc_kids is 'やることカレンダー: 家族の子ども（ページの単位）。kind=points はポイント制、simple はポイントなし（貯金箱）';
create index ykc_kids_family on public.ykc_kids(family_id);
alter table public.ykc_kids enable row level security;
revoke insert, update, delete, truncate on public.ykc_kids from anon, authenticated;
revoke all on public.ykc_kids from anon;
create policy ykc_kids_read on public.ykc_kids for select to authenticated
  using (family_id = (select ykc_private.family_id()));

-- いまの家族ごとに、これまでの子どもを1人作る
insert into public.ykc_kids(family_id, name, kind, sort)
select f.id,
       coalesce((select m.display_name from public.ykc_members m where m.family_id = f.id and m.role = 'child' order by m.created_at limit 1), 'こども'),
       'points', 0
from public.ykc_families f;

-- やること・チェック・花丸・ボーナスに、子どもを持たせる
alter table public.ykc_tasks add column kid_id uuid references public.ykc_kids(id) on delete cascade;
update public.ykc_tasks t set kid_id = (select k.id from public.ykc_kids k where k.family_id = t.family_id order by k.sort, k.created_at, k.id limit 1);
alter table public.ykc_tasks alter column kid_id set not null;
create index ykc_tasks_kid on public.ykc_tasks(kid_id);

alter table public.ykc_checks add column kid_id uuid references public.ykc_kids(id) on delete cascade;
update public.ykc_checks c set kid_id = t.kid_id from public.ykc_tasks t where t.id = c.task_id;
alter table public.ykc_checks alter column kid_id set not null;
create index ykc_checks_kid_date on public.ykc_checks(kid_id, date);

alter table public.ykc_day_results add column kid_id uuid references public.ykc_kids(id) on delete cascade;
update public.ykc_day_results r set kid_id = (select k.id from public.ykc_kids k where k.family_id = r.family_id order by k.sort, k.created_at, k.id limit 1);
alter table public.ykc_day_results alter column kid_id set not null;
alter table public.ykc_day_results drop constraint ykc_day_results_pkey;
alter table public.ykc_day_results add primary key (kid_id, date);

alter table public.ykc_bonus_plays add column kid_id uuid references public.ykc_kids(id) on delete cascade;
update public.ykc_bonus_plays r set kid_id = (select k.id from public.ykc_kids k where k.family_id = r.family_id order by k.sort, k.created_at, k.id limit 1);
alter table public.ykc_bonus_plays alter column kid_id set not null;
alter table public.ykc_bonus_plays drop constraint ykc_bonus_plays_pkey;
alter table public.ykc_bonus_plays add primary key (kid_id, date);

-- ---------------------------------------------------------------------------
-- 判定用の関数
-- ---------------------------------------------------------------------------

-- 子どもを決める。指定がなければ家族の最初の子ども。ほかの家族の子どもは選べない
create or replace function ykc_private.kid_of(p_family uuid, p_kid uuid)
returns public.ykc_kids language plpgsql stable security definer set search_path = '' as $$
declare k public.ykc_kids;
begin
  if p_kid is null then
    select * into k from public.ykc_kids where family_id = p_family order by sort, created_at, id limit 1;
  else
    select * into k from public.ykc_kids where id = p_kid and family_id = p_family;
  end if;
  if k.id is null then
    raise exception 'ykc: kid not found' using errcode = 'P0002';
  end if;
  return k;
end;
$$;

-- 子どもの種類ごとの、花丸に必要なやることの種類
create or replace function ykc_private.kid_cats(p_kind text)
returns text[] language sql immutable set search_path = '' as $$
  select case when p_kind = 'simple' then array['help', 'try'] else array['help', 'learn', 'try'] end;
$$;

-- 必要な種類がそれぞれ1つ以上承認済みなら花丸を確定する。確定したら true
drop function ykc_private.settle(uuid, date);
create or replace function ykc_private.settle_kid(p_kid uuid, p_date date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare k public.ykc_kids; req text[]; n int;
begin
  select * into k from public.ykc_kids where id = p_kid;
  if k.id is null then return false; end if;
  if exists (select 1 from public.ykc_day_results r where r.kid_id = p_kid and r.date = p_date) then
    return false;
  end if;
  req := ykc_private.kid_cats(k.kind);
  select count(distinct c.category) into n
  from public.ykc_checks c
  where c.kid_id = p_kid and c.date = p_date and c.status = 'approved' and c.category = any (req);
  if n < cardinality(req) then
    return false;
  end if;
  insert into public.ykc_day_results(family_id, kid_id, date) values (k.family_id, p_kid, p_date)
  on conflict do nothing;
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- チェック・承認
-- ---------------------------------------------------------------------------

create or replace function public.ykc_check(p_task uuid, p_date date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  m public.ykc_members;
  t public.ykc_tasks;
  parent boolean;
begin
  m := ykc_private.require_member();
  parent := ykc_private.is_parent();
  if p_date > ykc_private.today() then
    raise exception 'ykc: future date' using errcode = '22023';
  end if;
  if not parent and p_date <> ykc_private.today() then
    raise exception 'ykc: child can check only today' using errcode = '42501';
  end if;
  select * into t from ykc_private.scheduled(m.family_id, p_date) s where s.id = p_task;
  if t.id is null then
    raise exception 'ykc: task is not scheduled on that day' using errcode = '22023';
  end if;
  insert into public.ykc_checks(task_id, date, family_id, kid_id, category, points, status, checked_by, approved_by, approved_at)
    values (t.id, p_date, m.family_id, t.kid_id, t.category, t.points,
            case when parent then 'approved' else 'applied' end,
            (select auth.uid()),
            case when parent then (select auth.uid()) end,
            case when parent then now() end)
    on conflict (task_id, date) do nothing;
  return ykc_private.settle_kid(t.kid_id, p_date);
end;
$$;

create or replace function public.ykc_approve(p_task uuid, p_date date, p_points int default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; kid uuid;
begin
  m := ykc_private.require_parent();
  if p_points is not null and (p_points < 0 or p_points > 1000) then
    raise exception 'ykc: points out of range' using errcode = '22023';
  end if;
  select t.kid_id into kid from public.ykc_tasks t where t.id = p_task and t.family_id = m.family_id;
  if kid is null then return false; end if;
  update public.ykc_checks
    set status = 'approved', approved_by = (select auth.uid()), approved_at = now(),
        points = coalesce(p_points, points)
    where task_id = p_task and date = p_date and family_id = m.family_id and status = 'applied';
  return ykc_private.settle_kid(kid, p_date);
end;
$$;

create or replace function public.ykc_approve_all(p_date date default null)
returns int language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; n int; r record;
begin
  m := ykc_private.require_parent();
  update public.ykc_checks c
    set status = 'approved', approved_by = (select auth.uid()), approved_at = now()
    from public.ykc_tasks t
    where t.id = c.task_id and t.added_role = 'parent'
      and c.family_id = m.family_id and c.status = 'applied' and (p_date is null or c.date = p_date);
  get diagnostics n = row_count;
  for r in
    select distinct c.kid_id, c.date from public.ykc_checks c
    where c.family_id = m.family_id and c.status = 'approved' and (p_date is null or c.date = p_date)
  loop
    perform ykc_private.settle_kid(r.kid_id, r.date);
  end loop;
  return n;
end;
$$;

-- 「ほかにやったこと」を足す。子どもは今日の分だけ（そのまま申請済み）。ポイントなしの子どもは、親だけが足せる
drop function public.ykc_add_day_task(date, text, text, int);
create function public.ykc_add_day_task(p_date date, p_name text, p_category text, p_points int default null, p_kid uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.ykc_members;
  k public.ykc_kids;
  parent boolean;
  tid uuid;
begin
  m := ykc_private.require_member();
  parent := ykc_private.is_parent();
  k := ykc_private.kid_of(m.family_id, p_kid);
  if not (p_category = any (ykc_private.kid_cats(k.kind))) then
    raise exception 'ykc: bad category' using errcode = '22023';
  end if;
  if k.kind = 'simple' and not parent then
    raise exception 'ykc: parent only' using errcode = '42501';
  end if;
  if not parent and p_date <> ykc_private.today() then
    raise exception 'ykc: child can add only today' using errcode = '42501';
  end if;
  if parent and p_date < ykc_private.today() then
    raise exception 'ykc: past date' using errcode = '22023';
  end if;
  insert into public.ykc_tasks(family_id, kid_id, name, category, points, weekdays, only_date, added_role, added_by)
    values (m.family_id, k.id, btrim(p_name), p_category,
            case when parent and k.kind = 'points' then coalesce(p_points, 10) else 0 end,
            '{}', p_date, case when parent then 'parent' else 'child' end, (select auth.uid()))
    returning id into tid;
  if not parent then
    insert into public.ykc_checks(task_id, date, family_id, kid_id, category, points, status, checked_by)
      values (tid, p_date, m.family_id, k.id, p_category, 0, 'applied', (select auth.uid()));
  end if;
  return jsonb_build_object('id', tid, 'settled', false);
end;
$$;

-- やることの追加・修正（親）。p_id が null なら追加。ポイントなしの子どもは、ポイントはいつも0
drop function public.ykc_upsert_task(uuid, text, text, int, smallint[], date);
create function public.ykc_upsert_task(
  p_id uuid, p_name text, p_category text, p_points int, p_weekdays smallint[], p_only_date date default null, p_kid uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids; tid uuid;
begin
  m := ykc_private.require_parent();
  if p_id is null then
    k := ykc_private.kid_of(m.family_id, p_kid);
  else
    select kk.* into k from public.ykc_kids kk join public.ykc_tasks t on t.kid_id = kk.id
      where t.id = p_id and t.family_id = m.family_id;
    if k.id is null then
      raise exception 'ykc: task not found' using errcode = 'P0002';
    end if;
  end if;
  if not (p_category = any (ykc_private.kid_cats(k.kind))) then
    raise exception 'ykc: bad category' using errcode = '22023';
  end if;
  if k.kind = 'simple' then p_points := 0; end if;
  if p_id is null then
    insert into public.ykc_tasks(family_id, kid_id, name, category, points, weekdays, only_date, added_by, sort)
      values (m.family_id, k.id, btrim(p_name), p_category, p_points, coalesce(p_weekdays, '{}'),
              case when cardinality(coalesce(p_weekdays, '{}')) > 0 then null else p_only_date end,
              (select auth.uid()),
              coalesce((select max(sort) + 1 from public.ykc_tasks where kid_id = k.id), 0))
      returning id into tid;
  else
    update public.ykc_tasks
      set name = btrim(p_name), category = p_category, points = p_points,
          weekdays = coalesce(p_weekdays, '{}'),
          only_date = case when cardinality(coalesce(p_weekdays, '{}')) > 0 then null else coalesce(p_only_date, only_date) end
      where id = p_id and family_id = m.family_id
      returning id into tid;
  end if;
  return tid;
end;
$$;

-- 「この日は達成にする」（親）
drop function public.ykc_mark_achieved(date);
create function public.ykc_mark_achieved(p_date date, p_kid uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids;
begin
  m := ykc_private.require_parent();
  k := ykc_private.kid_of(m.family_id, p_kid);
  if p_date > ykc_private.today() then
    raise exception 'ykc: future date' using errcode = '22023';
  end if;
  insert into public.ykc_day_results(family_id, kid_id, date, manual) values (m.family_id, k.id, p_date, true)
    on conflict do nothing;
end;
$$;

drop function public.ykc_unmark_achieved(date);
create function public.ykc_unmark_achieved(p_date date, p_kid uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids;
begin
  m := ykc_private.require_parent();
  k := ykc_private.kid_of(m.family_id, p_kid);
  delete from public.ykc_day_results where kid_id = k.id and date = p_date and manual;
end;
$$;

-- ---------------------------------------------------------------------------
-- 花丸ボーナスゲーム: 子どもごと・花丸の日ごとに1回。ポイント制の子どもは子どものアカウントだけ。
-- ポイントなしの子ども（スマホを持っていない）は、だれのスマホからでも遊べて、ポイントは付かない
-- ---------------------------------------------------------------------------

drop function public.ykc_bonus_start(date);
create function public.ykc_bonus_start(p_date date, p_kid uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids;
begin
  m := ykc_private.require_member();
  k := ykc_private.kid_of(m.family_id, p_kid);
  if k.kind = 'points' and m.role <> 'child' then
    raise exception 'ykc: child only' using errcode = '42501';
  end if;
  if p_date is null or p_date > ykc_private.today() or p_date < ykc_private.today() - 3
     or not exists (select 1 from public.ykc_day_results r where r.kid_id = k.id and r.date = p_date) then
    raise exception 'ykc: bonus not available' using errcode = '22023';
  end if;
  begin
    insert into public.ykc_bonus_plays(family_id, kid_id, date) values (m.family_id, k.id, p_date);
  exception when unique_violation then
    raise exception 'ykc: bonus already played' using errcode = '22023';
  end;
end;
$$;

drop function public.ykc_bonus_finish(date, int);
create function public.ykc_bonus_finish(p_date date, p_points int, p_kid uuid default null)
returns int language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; k public.ykc_kids; b public.ykc_bonus_plays; allowed int; got int;
begin
  m := ykc_private.require_member();
  k := ykc_private.kid_of(m.family_id, p_kid);
  if k.kind = 'points' and m.role <> 'child' then
    raise exception 'ykc: child only' using errcode = '42501';
  end if;
  select * into b from public.ykc_bonus_plays where kid_id = k.id and date = p_date for update;
  if b.date is null or b.finished_at is not null then
    raise exception 'ykc: bonus not available' using errcode = '22023';
  end if;
  allowed := least(10, floor(extract(epoch from (now() - b.started_at)) / 3)::int + 1);
  got := case when k.kind = 'simple' then 0 else greatest(0, least(coalesce(p_points, 0), allowed)) end;
  update public.ykc_bonus_plays set finished_at = now(), points = got where kid_id = k.id and date = p_date;
  return got;
end;
$$;

-- ---------------------------------------------------------------------------
-- 子どもの追加・名前の変更（親のアカウントだけ）と、貯金箱
-- ---------------------------------------------------------------------------

-- 子どもを足す。simple なら、最初のやること（家のお手伝い2つ・やってみよう1つ）を毎日で入れる
create or replace function ykc_private.add_kid(p_family uuid, p_name text, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare kid uuid; all7 smallint[] := '{0,1,2,3,4,5,6}';
begin
  insert into public.ykc_kids(family_id, name, kind, daily_yen, sort)
    values (p_family, btrim(p_name), p_kind, case when p_kind = 'simple' then 10 else 0 end,
            coalesce((select max(sort) + 1 from public.ykc_kids where family_id = p_family), 0))
    returning id into kid;
  if p_kind = 'simple' then
    insert into public.ykc_tasks(family_id, kid_id, name, category, points, weekdays, sort) values
      (p_family, kid, '保育園の準備片付け',       'help', 0, all7, 0),
      (p_family, kid, '遊んだもののお片付け',     'help', 0, all7, 1),
      (p_family, kid, 'ひらがな・カタカナの書き', 'try',  0, all7, 2);
  end if;
  return kid;
end;
$$;

create or replace function public.ykc_add_kid(p_name text, p_kind text default 'simple')
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent account only' using errcode = '42501';
  end if;
  if p_kind not in ('points', 'simple') then
    raise exception 'ykc: bad kind' using errcode = '22023';
  end if;
  return ykc_private.add_kid(m.family_id, p_name, p_kind);
end;
$$;

create or replace function public.ykc_rename_kid(p_id uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent account only' using errcode = '42501';
  end if;
  update public.ykc_kids set name = btrim(p_name) where id = p_id and family_id = m.family_id;
end;
$$;

-- 貯金箱の金額（子どもごと）。花丸の日数 × 1日の金額
create or replace function public.ykc_piggy()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  return coalesce((
    select jsonb_object_agg(k.id, k.daily_yen * (select count(*) from public.ykc_day_results r where r.kid_id = k.id))
    from public.ykc_kids k where k.family_id = m.family_id
  ), '{}'::jsonb);
end;
$$;

-- 家族を作る（SQL からだけ）。最初の子どもも作る
create or replace function ykc_private.create_family(p_name text, p_parent_email text, p_parent_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fid uuid; kid uuid; all7 smallint[] := '{0,1,2,3,4,5,6}';
begin
  insert into public.ykc_families(name) values (p_name) returning id into fid;
  insert into public.ykc_members(email, family_id, role, display_name)
    values (lower(btrim(p_parent_email)), fid, 'parent', p_parent_name);
  insert into public.ykc_kids(family_id, name, kind, sort) values (fid, 'こども', 'points', 0) returning id into kid;
  insert into public.ykc_tasks(family_id, kid_id, name, category, points, weekdays, sort) values
    (fid, kid, '食器洗い',       'help',  15, all7, 0),
    (fid, kid, '洗濯物たたみ',   'help',  10, all7, 1),
    (fid, kid, '掃除',           'help',  10, all7, 2),
    (fid, kid, '食事の準備',     'help',  10, all7, 3),
    (fid, kid, '金魚の餌やり',   'help',   1, all7, 4),
    (fid, kid, '子ども新聞',     'learn', 10, all7, 5),
    (fid, kid, 'ドリル',         'learn', 10, all7, 6),
    (fid, kid, 'ドラム',         'try',   10, all7, 7),
    (fid, kid, 'アトリエ',       'try',   10, all7, 8),
    (fid, kid, '朗読',           'try',   10, all7, 9);
  insert into public.ykc_rewards(family_id, name, cost, note, sort) values
    (fid, '翌月のおこづかい（1,000円分）', 1000, null, 0),
    (fid, '有給申請権',                     50, 'お手伝い1回免除', 1),
    (fid, '夕食メニュー決定権',             50, null, 2),
    (fid, 'お出かけ先リクエスト権',        100, null, 3);
  return fid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 関数の実行権限（作り直したもの・新しいもの）
-- ---------------------------------------------------------------------------

revoke execute on function ykc_private.kid_of(uuid, uuid), ykc_private.kid_cats(text),
  ykc_private.settle_kid(uuid, date), ykc_private.add_kid(uuid, text, text) from public, anon, authenticated;

revoke execute on function
  public.ykc_add_day_task(date, text, text, int, uuid),
  public.ykc_upsert_task(uuid, text, text, int, smallint[], date, uuid),
  public.ykc_mark_achieved(date, uuid), public.ykc_unmark_achieved(date, uuid),
  public.ykc_bonus_start(date, uuid), public.ykc_bonus_finish(date, int, uuid),
  public.ykc_add_kid(text, text), public.ykc_rename_kid(uuid, text), public.ykc_piggy()
  from public, anon;
grant execute on function
  public.ykc_add_day_task(date, text, text, int, uuid),
  public.ykc_upsert_task(uuid, text, text, int, smallint[], date, uuid),
  public.ykc_mark_achieved(date, uuid), public.ykc_unmark_achieved(date, uuid),
  public.ykc_bonus_start(date, uuid), public.ykc_bonus_finish(date, int, uuid),
  public.ykc_add_kid(text, text), public.ykc_rename_kid(uuid, text), public.ykc_piggy()
  to authenticated;
