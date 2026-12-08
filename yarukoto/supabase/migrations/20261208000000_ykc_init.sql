-- 娘のやることカレンダー（ykc_）初期スキーマ
-- bva-dashboard / Amufurea と同じ Supabase プロジェクトに同居するので、名前はすべて ykc_ で始める。
-- auth.users はほかのアプリと共有しているので、トリガーなどは付けない。
--
-- 方針
-- * 家族の一覧（ykc_members）にメールアドレスがある人だけが使える。役割は parent / child。
-- * 読むのは RLS（同じ家族の行だけ）。書き込みはすべて public.ykc_* の関数（security definer）を通し、
--   その中で「親か」「今日の分か」などを確かめる。テーブルへの直接の insert/update/delete はできない。
-- * 日付は日本時間の0時で切り替える（猶予なし）。ykc_private.today() が基準。
-- * 花丸（達成）は ykc_day_results に一度入ったら消さない（後でタスクが変わっても、チェックを外しても維持）。
-- * ポイントは親が承認した時点で確定。交換は親が承認した時点で減る。

create extension if not exists pgcrypto with schema extensions;

create schema if not exists ykc_private;
revoke all on schema ykc_private from public, anon;
grant usage on schema ykc_private to authenticated;

create or replace function ykc_private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 家族と家族設定（PIN もここ）
-- ---------------------------------------------------------------------------

create table public.ykc_families (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'わが家' check (char_length(name) between 1 and 30),
  pin_hash text,                                   -- 親画面へ切り替える4桁の番号（crypt でハッシュ化）
  pin_failed_count int not null default 0,
  pin_locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.ykc_families is 'やることカレンダー: 家族と家族設定。pin_hash は親画面へ切り替える4桁PIN（関数からだけ読む）';
create trigger ykc_families_updated_at before update on public.ykc_families
  for each row execute function ykc_private.set_updated_at();

create table public.ykc_members (
  email text primary key check (email = lower(btrim(email)) and email like '%@%'),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  role text not null check (role in ('parent', 'child')),
  display_name text not null check (char_length(display_name) between 1 and 20),
  created_at timestamptz not null default now()
);
comment on table public.ykc_members is 'やることカレンダー: 家族のメンバー（メールアドレスで判定）。role は parent / child';
create index ykc_members_family on public.ykc_members(family_id);

-- PIN で親画面に切り替えたログイン（娘さんのスマホ）。期限つき
create table public.ykc_parent_unlocks (
  user_id uuid primary key,
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  expires_at timestamptz not null
);
comment on table public.ykc_parent_unlocks is 'やることカレンダー: PIN で親画面に切り替え中のログイン（期限つき）';

-- ---------------------------------------------------------------------------
-- 判定用の関数（ykc_private はAPIに出ない）
-- ---------------------------------------------------------------------------

create or replace function ykc_private.today()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Tokyo')::date;
$$;

-- いまログインしている人の家族の行（メール確認済みのアカウントだけ）
create or replace function ykc_private.me()
returns public.ykc_members
language sql stable security definer set search_path = '' as $$
  select m.*
  from auth.users u
  join public.ykc_members m on m.email = lower(u.email)
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null;
$$;

create or replace function ykc_private.family_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select (ykc_private.me()).family_id;
$$;

-- 親のアカウントでログインしているか（PIN の切り替えは含まない。PIN の再設定やメンバー管理に使う）
create or replace function ykc_private.is_parent_account()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((ykc_private.me()).role = 'parent', false);
$$;

-- 親として操作できるか（親のアカウント、または PIN で切り替え中）
create or replace function ykc_private.is_parent()
returns boolean language sql stable security definer set search_path = '' as $$
  select ykc_private.is_parent_account()
    or exists (
      select 1 from public.ykc_parent_unlocks p
      where p.user_id = (select auth.uid())
        and p.family_id = ykc_private.family_id()
        and p.expires_at > now()
    );
$$;

create or replace function ykc_private.require_member()
returns public.ykc_members language plpgsql stable security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.me();
  if m.email is null then
    raise exception 'ykc: not a family member' using errcode = '42501';
  end if;
  return m;
end;
$$;

create or replace function ykc_private.require_parent()
returns public.ykc_members language plpgsql stable security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent() then
    raise exception 'ykc: parent only' using errcode = '42501';
  end if;
  return m;
end;
$$;

-- ---------------------------------------------------------------------------
-- やること（マスタ）・チェック・日の結果
-- ---------------------------------------------------------------------------

create table public.ykc_tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  category text not null check (category in ('help', 'learn', 'try')),
  points int not null default 10 check (points between 0 and 1000),
  weekdays smallint[] not null default '{}',       -- 0=日 … 6=土
  only_date date,                                  -- その日だけのとき
  added_role text not null default 'parent' check (added_role in ('parent', 'child')),
  added_by uuid,
  archived boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  check ((only_date is null) = (cardinality(weekdays) > 0))
);
comment on table public.ykc_tasks is 'やることカレンダー: やることのマスタ（曜日くり返し、またはその日だけ）。消すときは archived';
create index ykc_tasks_family on public.ykc_tasks(family_id);
create trigger ykc_tasks_updated_at before update on public.ykc_tasks
  for each row execute function ykc_private.set_updated_at();

-- チェック。娘さんが付けると applied（申請済み）、親が承認すると approved（ポイント確定）
create table public.ykc_checks (
  task_id uuid not null references public.ykc_tasks(id) on delete cascade,
  date date not null,
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  category text not null check (category in ('help', 'learn', 'try')),
  points int not null check (points between 0 and 1000),
  status text not null check (status in ('applied', 'approved')),
  checked_by uuid,
  checked_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  primary key (task_id, date)
);
comment on table public.ykc_checks is 'やることカレンダー: チェック。applied=申請済み（仮）、approved=親が承認しポイント確定。category/points はチェック時点の写し';
create index ykc_checks_family_date on public.ykc_checks(family_id, date);
create index ykc_checks_pending on public.ykc_checks(family_id) where status = 'applied';

-- 日の結果（花丸）。一度入ったら消さない（manual のものだけ親が取り消せる）
create table public.ykc_day_results (
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  date date not null,
  achieved_at timestamptz not null default now(),
  manual boolean not null default false,           -- 親が「この日は達成にする」を押した（免除の日など）
  primary key (family_id, date)
);
comment on table public.ykc_day_results is 'やることカレンダー: 花丸（達成）の確定。翌日はゲームOK。後からタスクが変わっても消さない';

-- その日に予定されているやること
create or replace function ykc_private.scheduled(p_family uuid, p_date date)
returns setof public.ykc_tasks language sql stable security definer set search_path = '' as $$
  select t.*
  from public.ykc_tasks t
  where t.family_id = p_family
    and not t.archived
    and (t.only_date = p_date or (t.only_date is null and extract(dow from p_date)::smallint = any (t.weekdays)));
$$;

-- 3つの種類それぞれ1つ以上が申請済み（または承認済み）なら花丸を確定する。確定したら true
create or replace function ykc_private.settle(p_family uuid, p_date date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if exists (select 1 from public.ykc_day_results r where r.family_id = p_family and r.date = p_date) then
    return false;
  end if;
  select count(distinct c.category) into n
  from public.ykc_checks c
  where c.family_id = p_family and c.date = p_date and c.status in ('applied', 'approved');
  if n < 3 then
    return false;
  end if;
  insert into public.ykc_day_results(family_id, date) values (p_family, p_date)
  on conflict do nothing;
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- 日ごとのスレッド（連絡帳）
-- ---------------------------------------------------------------------------

create table public.ykc_daily_comments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  date date not null,
  author_id uuid not null,
  author_name text not null,
  author_role text not null check (author_role in ('parent', 'child')),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
comment on table public.ykc_daily_comments is 'やることカレンダー: 日ごとのスレッド形式チャット（連絡帳）。author_name/author_role は投稿時点の写し';
create index ykc_daily_comments_day on public.ykc_daily_comments(family_id, date, created_at);

-- ---------------------------------------------------------------------------
-- 交換メニューと利用申請
-- ---------------------------------------------------------------------------

create table public.ykc_rewards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  cost int not null check (cost between 1 and 100000),
  note text check (note is null or char_length(note) <= 60),
  archived boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.ykc_rewards is 'やることカレンダー: ポイントの交換メニュー';
create index ykc_rewards_family on public.ykc_rewards(family_id);
create trigger ykc_rewards_updated_at before update on public.ykc_rewards
  for each row execute function ykc_private.set_updated_at();

create table public.ykc_redemptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ykc_families(id) on delete cascade,
  reward_id uuid references public.ykc_rewards(id) on delete set null,
  reward_name text not null,
  cost int not null check (cost > 0),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'cancelled')),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz
);
comment on table public.ykc_redemptions is 'やることカレンダー: ポイントの利用申請。approved になった時点でポイントが減る。名前と必要ptは申請時点の写し';
create index ykc_redemptions_family on public.ykc_redemptions(family_id, requested_at desc);

-- ---------------------------------------------------------------------------
-- RLS: 同じ家族の行だけ読める。書き込みは関数経由のみ
-- ---------------------------------------------------------------------------

alter table public.ykc_families enable row level security;
alter table public.ykc_members enable row level security;
alter table public.ykc_parent_unlocks enable row level security;
alter table public.ykc_tasks enable row level security;
alter table public.ykc_checks enable row level security;
alter table public.ykc_day_results enable row level security;
alter table public.ykc_daily_comments enable row level security;
alter table public.ykc_rewards enable row level security;
alter table public.ykc_redemptions enable row level security;

revoke insert, update, delete, truncate on
  public.ykc_families, public.ykc_members, public.ykc_parent_unlocks, public.ykc_tasks, public.ykc_checks,
  public.ykc_day_results, public.ykc_daily_comments, public.ykc_rewards, public.ykc_redemptions
  from anon, authenticated;
revoke all on public.ykc_families, public.ykc_parent_unlocks from anon, authenticated;

create policy ykc_members_read on public.ykc_members for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_tasks_read on public.ykc_tasks for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_checks_read on public.ykc_checks for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_day_results_read on public.ykc_day_results for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_daily_comments_read on public.ykc_daily_comments for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_rewards_read on public.ykc_rewards for select to authenticated
  using (family_id = (select ykc_private.family_id()));
create policy ykc_redemptions_read on public.ykc_redemptions for select to authenticated
  using (family_id = (select ykc_private.family_id()));

-- ---------------------------------------------------------------------------
-- 公開する関数（RPC）
-- ---------------------------------------------------------------------------

-- ログイン画面から。家族の一覧にあるアドレスだけ新しくアカウントを作れる
create or replace function public.ykc_can_sign_up(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ykc_members m where m.email = lower(btrim(p_email)));
$$;

-- 今見ている人
create or replace function public.ykc_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  m public.ykc_members;
  f public.ykc_families;
  u public.ykc_parent_unlocks;
begin
  m := ykc_private.me();
  if m.email is null then
    return null;
  end if;
  select * into f from public.ykc_families where id = m.family_id;
  select * into u from public.ykc_parent_unlocks
    where user_id = (select auth.uid()) and family_id = m.family_id and expires_at > now();
  return jsonb_build_object(
    'user_id', (select auth.uid()),
    'email', m.email,
    'role', m.role,
    'display_name', m.display_name,
    'family_id', f.id,
    'family_name', f.name,
    'has_pin', f.pin_hash is not null,
    'parent_unlocked_until', u.expires_at,
    'today', ykc_private.today()
  );
end;
$$;

-- PIN で親画面へ（娘さんのスマホから）。5回まちがえると15分ロック
create or replace function public.ykc_unlock_parent(p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.ykc_members;
  f public.ykc_families;
  v_until timestamptz;
begin
  m := ykc_private.require_member();
  select * into f from public.ykc_families where id = m.family_id for update;
  if f.pin_hash is null then
    return jsonb_build_object('ok', false, 'reason', 'no_pin');
  end if;
  if f.pin_locked_until is not null and f.pin_locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', f.pin_locked_until);
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or extensions.crypt(p_pin, f.pin_hash) <> f.pin_hash then
    update public.ykc_families
      set pin_failed_count = case when pin_failed_count + 1 >= 5 then 0 else pin_failed_count + 1 end,
          pin_locked_until = case when pin_failed_count + 1 >= 5 then now() + interval '15 minutes' else null end
      where id = f.id
      returning pin_locked_until into v_until;
    if v_until is not null then
      return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', v_until);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'wrong');
  end if;
  update public.ykc_families set pin_failed_count = 0, pin_locked_until = null where id = f.id;
  insert into public.ykc_parent_unlocks(user_id, family_id, expires_at)
    values ((select auth.uid()), f.id, now() + interval '30 minutes')
    on conflict (user_id) do update set family_id = excluded.family_id, expires_at = excluded.expires_at;
  return jsonb_build_object('ok', true, 'until', now() + interval '30 minutes');
end;
$$;

create or replace function public.ykc_lock_parent()
returns void language sql security definer set search_path = '' as $$
  delete from public.ykc_parent_unlocks where user_id = (select auth.uid());
$$;

-- PIN の設定・再設定。親のアカウント（メールでログイン）からだけ。今の PIN は聞かない（忘れたとき用）
create or replace function public.ykc_set_pin(p_pin text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent account only' using errcode = '42501';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'ykc: pin must be 4 digits' using errcode = '22023';
  end if;
  update public.ykc_families
    set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')), pin_failed_count = 0, pin_locked_until = null
    where id = m.family_id;
  -- 切り替え中の画面は、いったん子どもの画面にもどす
  delete from public.ykc_parent_unlocks where family_id = m.family_id;
end;
$$;

-- 家族のメンバー（親のアカウントからだけ）
create or replace function public.ykc_upsert_member(p_email text, p_role text, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; e text := lower(btrim(p_email));
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent account only' using errcode = '42501';
  end if;
  if exists (select 1 from public.ykc_members x where x.email = e and x.family_id <> m.family_id) then
    raise exception 'ykc: email belongs to another family' using errcode = '23505';
  end if;
  if e = m.email and p_role <> 'parent' then
    raise exception 'ykc: cannot demote yourself' using errcode = '22023';
  end if;
  insert into public.ykc_members(email, family_id, role, display_name)
    values (e, m.family_id, p_role, btrim(p_name))
    on conflict (email) do update set role = excluded.role, display_name = excluded.display_name;
end;
$$;

create or replace function public.ykc_remove_member(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if not ykc_private.is_parent_account() then
    raise exception 'ykc: parent account only' using errcode = '42501';
  end if;
  if lower(btrim(p_email)) = m.email then
    raise exception 'ykc: cannot remove yourself' using errcode = '22023';
  end if;
  delete from public.ykc_members where email = lower(btrim(p_email)) and family_id = m.family_id;
end;
$$;

-- チェックを付ける。子どもは今日の分だけ（申請済みになる）。親は過去の日も付けられ、そのまま承認済みになる。
-- 戻り値: この操作で花丸が確定したら true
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
  insert into public.ykc_checks(task_id, date, family_id, category, points, status, checked_by, approved_by, approved_at)
    values (t.id, p_date, m.family_id, t.category, t.points,
            case when parent then 'approved' else 'applied' end,
            (select auth.uid()),
            case when parent then (select auth.uid()) end,
            case when parent then now() end)
    on conflict (task_id, date) do nothing;
  return ykc_private.settle(m.family_id, p_date);
end;
$$;

-- チェックを外す。子どもは今日の申請済みのものだけ。花丸はそのまま
create or replace function public.ykc_uncheck(p_task uuid, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  if ykc_private.is_parent() then
    delete from public.ykc_checks where task_id = p_task and date = p_date and family_id = m.family_id;
  else
    if p_date <> ykc_private.today() then
      raise exception 'ykc: child can uncheck only today' using errcode = '42501';
    end if;
    delete from public.ykc_checks
      where task_id = p_task and date = p_date and family_id = m.family_id and status = 'applied';
  end if;
end;
$$;

-- 承認（親）。p_points を渡すとポイントを直してから確定する（子どもが自分で足した項目など）
create or replace function public.ykc_approve(p_task uuid, p_date date, p_points int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  if p_points is not null and (p_points < 0 or p_points > 1000) then
    raise exception 'ykc: points out of range' using errcode = '22023';
  end if;
  update public.ykc_checks
    set status = 'approved', approved_by = (select auth.uid()), approved_at = now(),
        points = coalesce(p_points, points)
    where task_id = p_task and date = p_date and family_id = m.family_id and status = 'applied';
end;
$$;

-- まとめて承認（親）。p_date が null なら申請済みのものすべて。承認した件数を返す
create or replace function public.ykc_approve_all(p_date date default null)
returns int language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; n int;
begin
  m := ykc_private.require_parent();
  update public.ykc_checks
    set status = 'approved', approved_by = (select auth.uid()), approved_at = now()
    where family_id = m.family_id and status = 'applied' and (p_date is null or date = p_date);
  get diagnostics n = row_count;
  return n;
end;
$$;

-- 承認を取り消して申請済みにもどす（親）
create or replace function public.ykc_unapprove(p_task uuid, p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  update public.ykc_checks
    set status = 'applied', approved_by = null, approved_at = null
    where task_id = p_task and date = p_date and family_id = m.family_id and status = 'approved';
end;
$$;

-- 子どもが「ほかにやったこと」を今日に足す（足したらそのまま申請済み）。ポイントは親が承認するときに決める
-- 親が呼ぶと、その日だけのやることを足す（チェックは付けない）
create or replace function public.ykc_add_day_task(p_date date, p_name text, p_category text, p_points int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.ykc_members;
  parent boolean;
  tid uuid;
  settled boolean := false;
begin
  m := ykc_private.require_member();
  parent := ykc_private.is_parent();
  if not parent and p_date <> ykc_private.today() then
    raise exception 'ykc: child can add only today' using errcode = '42501';
  end if;
  if parent and p_date < ykc_private.today() then
    raise exception 'ykc: past date' using errcode = '22023';
  end if;
  insert into public.ykc_tasks(family_id, name, category, points, weekdays, only_date, added_role, added_by)
    values (m.family_id, btrim(p_name), p_category,
            case when parent then coalesce(p_points, 10) else 0 end,
            '{}', p_date, case when parent then 'parent' else 'child' end, (select auth.uid()))
    returning id into tid;
  if not parent then
    insert into public.ykc_checks(task_id, date, family_id, category, points, status, checked_by)
      values (tid, p_date, m.family_id, p_category, 0, 'applied', (select auth.uid()));
    settled := ykc_private.settle(m.family_id, p_date);
  end if;
  return jsonb_build_object('id', tid, 'settled', settled);
end;
$$;

-- やることの追加・修正（親）。p_id が null なら追加
create or replace function public.ykc_upsert_task(
  p_id uuid, p_name text, p_category text, p_points int, p_weekdays smallint[], p_only_date date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; tid uuid;
begin
  m := ykc_private.require_parent();
  if p_id is null then
    insert into public.ykc_tasks(family_id, name, category, points, weekdays, only_date, added_by,
                                 sort)
      values (m.family_id, btrim(p_name), p_category, p_points, coalesce(p_weekdays, '{}'),
              case when cardinality(coalesce(p_weekdays, '{}')) > 0 then null else p_only_date end,
              (select auth.uid()),
              coalesce((select max(sort) + 1 from public.ykc_tasks where family_id = m.family_id), 0))
      returning id into tid;
  else
    update public.ykc_tasks
      set name = btrim(p_name), category = p_category, points = p_points,
          weekdays = coalesce(p_weekdays, '{}'),
          only_date = case when cardinality(coalesce(p_weekdays, '{}')) > 0 then null else coalesce(p_only_date, only_date) end
      where id = p_id and family_id = m.family_id
      returning id into tid;
    if tid is null then
      raise exception 'ykc: task not found' using errcode = 'P0002';
    end if;
  end if;
  return tid;
end;
$$;

-- やることを消す（親）。記録は残したいので archived にする
create or replace function public.ykc_archive_task(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  update public.ykc_tasks set archived = true where id = p_id and family_id = m.family_id;
end;
$$;

-- 「この日は達成にする」（親。免除の日やおやすみの日に）。すでに花丸なら何もしない
create or replace function public.ykc_mark_achieved(p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  if p_date > ykc_private.today() then
    raise exception 'ykc: future date' using errcode = '22023';
  end if;
  insert into public.ykc_day_results(family_id, date, manual) values (m.family_id, p_date, true)
    on conflict do nothing;
end;
$$;

-- 親が手で付けた花丸だけ取り消せる（条件を満たして付いた花丸は消さない）
create or replace function public.ykc_unmark_achieved(p_date date)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  delete from public.ykc_day_results where family_id = m.family_id and date = p_date and manual;
end;
$$;

-- 連絡帳に書く。PIN で親画面に切り替え中なら「おうちのひと」として書く
create or replace function public.ykc_post_comment(p_date date, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; cid uuid; as_parent boolean;
begin
  m := ykc_private.require_member();
  as_parent := m.role = 'child' and ykc_private.is_parent();
  insert into public.ykc_daily_comments(family_id, date, author_id, author_name, author_role, body)
    values (m.family_id, p_date, (select auth.uid()),
            case when as_parent then 'おうちのひと' else m.display_name end,
            case when as_parent then 'parent' else m.role end,
            btrim(p_body))
    returning id into cid;
  return cid;
end;
$$;

-- 自分の書き込みを消す（親は家族の書き込みならどれでも）
create or replace function public.ykc_delete_comment(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  delete from public.ykc_daily_comments
    where id = p_id and family_id = m.family_id
      -- PIN 切り替え中に書いた「おうちのひと」の書き込みは、子どもの画面からは消せない
      and ((author_id = (select auth.uid()) and author_role = m.role) or ykc_private.is_parent());
end;
$$;

-- ポイントの集計
--   earned    : 承認済みのポイントの合計
--   pending   : 申請済み（まだ承認されていない）のポイント
--   spent     : 承認された交換の合計
--   reserved  : 申請中の交換の合計（申請中は使えない）
--   available : earned - spent - reserved（新しく申請できるポイント）
create or replace function ykc_private.points(p_family uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with c as (
    select coalesce(sum(points) filter (where status = 'approved'), 0) as earned,
           coalesce(sum(points) filter (where status = 'applied'), 0) as pending
    from public.ykc_checks where family_id = p_family
  ), r as (
    select coalesce(sum(cost) filter (where status = 'approved'), 0) as spent,
           coalesce(sum(cost) filter (where status = 'requested'), 0) as reserved
    from public.ykc_redemptions where family_id = p_family
  )
  select jsonb_build_object(
    'earned', c.earned, 'pending', c.pending, 'spent', r.spent, 'reserved', r.reserved,
    'balance', c.earned - r.spent, 'available', c.earned - r.spent - r.reserved)
  from c, r;
$$;

create or replace function public.ykc_points()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  return ykc_private.points(m.family_id);
end;
$$;

-- 交換の利用申請（だれでも。ふつうは娘さん）
create or replace function public.ykc_request_reward(p_reward uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; w public.ykc_rewards; rid uuid; avail int;
begin
  m := ykc_private.require_member();
  perform 1 from public.ykc_families where id = m.family_id for update;  -- 同時の申請で残高を超えないように
  select * into w from public.ykc_rewards where id = p_reward and family_id = m.family_id and not archived;
  if w.id is null then
    raise exception 'ykc: reward not found' using errcode = 'P0002';
  end if;
  avail := (ykc_private.points(m.family_id) ->> 'available')::int;
  if avail < w.cost then
    raise exception 'ykc: not enough points' using errcode = '22023';
  end if;
  insert into public.ykc_redemptions(family_id, reward_id, reward_name, cost, requested_by)
    values (m.family_id, w.id, w.name, w.cost, (select auth.uid()))
    returning id into rid;
  return rid;
end;
$$;

-- 申請の取り下げ（申請した本人か親。申請中のものだけ）
create or replace function public.ykc_cancel_request(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_member();
  update public.ykc_redemptions
    set status = 'cancelled', decided_by = (select auth.uid()), decided_at = now()
    where id = p_id and family_id = m.family_id and status = 'requested'
      and (requested_by = (select auth.uid()) or ykc_private.is_parent());
end;
$$;

-- 申請の承認・見送り（親）。承認でポイントが減る
create or replace function public.ykc_decide_request(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; r public.ykc_redemptions; bal int;
begin
  m := ykc_private.require_parent();
  perform 1 from public.ykc_families where id = m.family_id for update;
  select * into r from public.ykc_redemptions where id = p_id and family_id = m.family_id and status = 'requested';
  if r.id is null then
    raise exception 'ykc: request not found' using errcode = 'P0002';
  end if;
  if p_approve then
    bal := (ykc_private.points(m.family_id) ->> 'balance')::int;
    if bal < r.cost then
      raise exception 'ykc: not enough points' using errcode = '22023';
    end if;
  end if;
  update public.ykc_redemptions
    set status = case when p_approve then 'approved' else 'rejected' end,
        decided_by = (select auth.uid()), decided_at = now()
    where id = r.id;
end;
$$;

-- 交換メニューの追加・修正・削除（親）
create or replace function public.ykc_upsert_reward(p_id uuid, p_name text, p_cost int, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; rid uuid;
begin
  m := ykc_private.require_parent();
  if p_id is null then
    insert into public.ykc_rewards(family_id, name, cost, note, sort)
      values (m.family_id, btrim(p_name), p_cost, nullif(btrim(coalesce(p_note, '')), ''),
              coalesce((select max(sort) + 1 from public.ykc_rewards where family_id = m.family_id), 0))
      returning id into rid;
  else
    update public.ykc_rewards
      set name = btrim(p_name), cost = p_cost, note = nullif(btrim(coalesce(p_note, '')), '')
      where id = p_id and family_id = m.family_id
      returning id into rid;
    if rid is null then
      raise exception 'ykc: reward not found' using errcode = 'P0002';
    end if;
  end if;
  return rid;
end;
$$;

create or replace function public.ykc_archive_reward(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members;
begin
  m := ykc_private.require_parent();
  update public.ykc_rewards set archived = true where id = p_id and family_id = m.family_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 家族を作る（SQL からだけ。最初の親1人と、初期のやること・交換メニューを入れる）
-- ---------------------------------------------------------------------------

create or replace function ykc_private.create_family(p_name text, p_parent_email text, p_parent_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare fid uuid; all7 smallint[] := '{0,1,2,3,4,5,6}';
begin
  insert into public.ykc_families(name) values (p_name) returning id into fid;
  insert into public.ykc_members(email, family_id, role, display_name)
    values (lower(btrim(p_parent_email)), fid, 'parent', p_parent_name);
  -- 初期のやること（曜日はあとで画面から直す。最初は毎日にしておく）
  insert into public.ykc_tasks(family_id, name, category, points, weekdays, sort) values
    (fid, '食器洗い',       'help',  15, all7, 0),
    (fid, '洗濯物たたみ',   'help',  10, all7, 1),
    (fid, '掃除',           'help',  10, all7, 2),
    (fid, '食事の準備',     'help',  10, all7, 3),
    (fid, '金魚の餌やり',   'help',   1, all7, 4),
    (fid, '子ども新聞',     'learn', 10, all7, 5),
    (fid, 'ドリル',         'learn', 10, all7, 6),
    (fid, 'ドラム',         'try',   10, all7, 7),
    (fid, 'アトリエ',       'try',   10, all7, 8),
    (fid, '朗読',           'try',   10, all7, 9);
  insert into public.ykc_rewards(family_id, name, cost, note, sort) values
    (fid, '翌月のおこづかい（1,000円分）', 1000, null, 0),
    (fid, '有給申請権',                     50, 'お手伝い1回免除', 1),
    (fid, '夕食メニュー決定権',             50, null, 2),
    (fid, 'お出かけ先リクエスト権',        100, null, 3);
  return fid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 関数の実行権限
-- ---------------------------------------------------------------------------

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'ykc\_%'
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end;
$$;
grant execute on function public.ykc_can_sign_up(text) to anon;

-- ykc_private は RLS の判定に使うものだけ実行できる（スキーマ自体も API には出ない）
revoke execute on all functions in schema ykc_private from public, anon, authenticated;
grant execute on function ykc_private.me(), ykc_private.family_id(), ykc_private.is_parent_account(),
  ykc_private.is_parent(), ykc_private.today() to authenticated;
