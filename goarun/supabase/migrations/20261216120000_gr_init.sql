-- GOARUN（ランニングの記録とコーチ相談）。ほかのアプリと同じプロジェクトを使うので、すべて gr_ 始まり。
-- 使えるのは gr_members にあるメールアドレスの人だけ（登録は SQL エディタで行う）。

create schema if not exists gr_private;
grant usage on schema gr_private to authenticated;

create table public.gr_members (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.gr_members enable row level security; -- ポリシーなし＝画面からは読み書きできない
revoke all on public.gr_members from anon, authenticated;

create function gr_private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gr_members m where m.email = lower(auth.jwt() ->> 'email'));
$$;
revoke all on function gr_private.is_member() from public;
grant execute on function gr_private.is_member() to authenticated;

create function public.gr_is_member() returns boolean
language sql stable security invoker set search_path = '' as $$
  select gr_private.is_member();
$$;
revoke all on function public.gr_is_member() from public, anon;
grant execute on function public.gr_is_member() to authenticated;

-- ログイン前に、新しいアカウントを作ってよいアドレスかを確かめる
create function public.gr_can_sign_up(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gr_members m where m.email = lower(trim(p_email)));
$$;
revoke all on function public.gr_can_sign_up(text) from public;
grant execute on function public.gr_can_sign_up(text) to anon, authenticated;

create table public.gr_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  birth_year int check (birth_year between 1900 and 2100),
  history text not null default '' check (char_length(history) <= 500),
  run_days int[] not null default '{}' check (run_days <@ array[0,1,2,3,4,5,6]), -- 0=月
  best text not null default '' check (char_length(best) <= 300),
  updated_at timestamptz not null default now()
);

create table public.gr_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ran_on date not null,
  started_at time,
  distance_km numeric(6,2) not null check (distance_km > 0 and distance_km <= 500),
  duration_sec int not null check (duration_sec between 1 and 604800),
  avg_hr int check (avg_hr between 30 and 250),
  kind text not null default 'jog' check (kind in ('jog', 'long', 'workout', 'race', 'other')),
  effort int check (effort between 1 and 10),
  memo text not null default '' check (char_length(memo) <= 500),
  source text not null default 'manual' check (source in ('manual', 'screenshot', 'fit', 'garmin')),
  created_at timestamptz not null default now()
);
create index gr_runs_user_date on public.gr_runs (user_id, ran_on);

create table public.gr_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index gr_threads_user on public.gr_threads (user_id, created_at);

create table public.gr_messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity, -- 並び順（同じ時刻に2件入るため）
  thread_id uuid not null,
  user_id uuid not null default auth.uid(),
  role text not null check (role in ('user', 'coach')),
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now(),
  -- 他人の相談には書き込めない
  foreign key (thread_id, user_id) references public.gr_threads (id, user_id) on delete cascade
);
create index gr_messages_thread on public.gr_messages (thread_id, user_id, seq);

create table public.gr_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 200),
  noted_on date not null,
  thread_id uuid,
  created_at timestamptz not null default now(),
  -- 相談を消してもノートは残す
  foreign key (thread_id, user_id) references public.gr_threads (id, user_id) on delete set null (thread_id)
);
create index gr_notes_user on public.gr_notes (user_id, created_at);
create index gr_notes_thread on public.gr_notes (thread_id, user_id);

alter table public.gr_profiles enable row level security;
alter table public.gr_runs enable row level security;
alter table public.gr_threads enable row level security;
alter table public.gr_messages enable row level security;
alter table public.gr_notes enable row level security;

create policy gr_profiles_own on public.gr_profiles for all to authenticated
  using (user_id = (select auth.uid()) and (select gr_private.is_member()))
  with check (user_id = (select auth.uid()) and (select gr_private.is_member()));
create policy gr_runs_own on public.gr_runs for all to authenticated
  using (user_id = (select auth.uid()) and (select gr_private.is_member()))
  with check (user_id = (select auth.uid()) and (select gr_private.is_member()));
create policy gr_threads_own on public.gr_threads for all to authenticated
  using (user_id = (select auth.uid()) and (select gr_private.is_member()))
  with check (user_id = (select auth.uid()) and (select gr_private.is_member()));
create policy gr_messages_own on public.gr_messages for all to authenticated
  using (user_id = (select auth.uid()) and (select gr_private.is_member()))
  with check (user_id = (select auth.uid()) and (select gr_private.is_member()));
create policy gr_notes_own on public.gr_notes for all to authenticated
  using (user_id = (select auth.uid()) and (select gr_private.is_member()))
  with check (user_id = (select auth.uid()) and (select gr_private.is_member()));

revoke all on public.gr_profiles, public.gr_runs, public.gr_threads, public.gr_messages, public.gr_notes from anon, authenticated;
grant select, insert, update, delete on public.gr_profiles, public.gr_runs, public.gr_threads, public.gr_messages, public.gr_notes to authenticated;
