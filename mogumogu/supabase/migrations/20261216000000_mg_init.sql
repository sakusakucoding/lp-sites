-- もぐもぐ（食事の記録）。ほかのアプリと同じプロジェクトを使うので、すべて mg_ 始まり。
-- 使えるのは mg_members にあるメールアドレスの人だけ（登録は SQL エディタで行う）。

create schema if not exists mg_private;
grant usage on schema mg_private to authenticated;

create table public.mg_members (
  email text primary key check (email = lower(email)),
  created_at timestamptz not null default now()
);
alter table public.mg_members enable row level security; -- ポリシーなし＝画面からは読み書きできない
revoke all on public.mg_members from anon, authenticated;

create function mg_private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mg_members m where m.email = lower(auth.jwt() ->> 'email'));
$$;
revoke all on function mg_private.is_member() from public;
grant execute on function mg_private.is_member() to authenticated;

create function public.mg_is_member() returns boolean
language sql stable security invoker set search_path = '' as $$
  select mg_private.is_member();
$$;
revoke all on function public.mg_is_member() from public, anon;
grant execute on function public.mg_is_member() to authenticated;

-- ログイン前に、新しいアカウントを作ってよいアドレスかを確かめる
create function public.mg_can_sign_up(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mg_members m where m.email = lower(trim(p_email)));
$$;
revoke all on function public.mg_can_sign_up(text) from public;
grant execute on function public.mg_can_sign_up(text) to anon, authenticated;

create table public.mg_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex text not null check (sex in ('male', 'female')),
  height_cm numeric(5,1) not null check (height_cm between 100 and 250),
  weight_kg numeric(5,1) not null check (weight_kg between 25 and 300),
  age int not null check (age between 10 and 120),
  activity text not null check (activity in ('low', 'mid', 'high')),
  target_kcal int not null check (target_kcal between 800 and 6000),
  ratio_p int not null check (ratio_p between 0 and 100),
  ratio_f int not null check (ratio_f between 0 and 100),
  ratio_c int not null check (ratio_c between 0 and 100),
  updated_at timestamptz not null default now(),
  check (ratio_p + ratio_f + ratio_c = 100)
);

create table public.mg_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_on date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  input_method text not null default 'text' check (input_method in ('text', 'photo')),
  memo text not null default '' check (char_length(memo) <= 500),
  ai_comment text not null default '' check (char_length(ai_comment) <= 400),
  ai_note text not null default '' check (char_length(ai_note) <= 200),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index mg_meals_user_date on public.mg_meals (user_id, eaten_on);

create table public.mg_meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null,
  user_id uuid not null default auth.uid(),
  position int not null default 0,
  name text not null check (char_length(name) between 1 and 100),
  amount text not null default '' check (char_length(amount) <= 50),
  kcal numeric(7,1) not null check (kcal between 0 and 10000),
  p numeric(6,1) not null check (p between 0 and 1000),
  f numeric(6,1) not null check (f between 0 and 1000),
  c numeric(6,1) not null check (c between 0 and 2000),
  -- 他人の食事には料理を足せない
  foreign key (meal_id, user_id) references public.mg_meals (id, user_id) on delete cascade
);
create index mg_meal_items_meal on public.mg_meal_items (meal_id, user_id);

alter table public.mg_profiles enable row level security;
alter table public.mg_meals enable row level security;
alter table public.mg_meal_items enable row level security;

create policy mg_profiles_own on public.mg_profiles for all to authenticated
  using (user_id = (select auth.uid()) and (select mg_private.is_member()))
  with check (user_id = (select auth.uid()) and (select mg_private.is_member()));
create policy mg_meals_own on public.mg_meals for all to authenticated
  using (user_id = (select auth.uid()) and (select mg_private.is_member()))
  with check (user_id = (select auth.uid()) and (select mg_private.is_member()));
create policy mg_meal_items_own on public.mg_meal_items for all to authenticated
  using (user_id = (select auth.uid()) and (select mg_private.is_member()))
  with check (user_id = (select auth.uid()) and (select mg_private.is_member()));

revoke all on public.mg_profiles, public.mg_meals, public.mg_meal_items from anon, authenticated;
grant select, insert, update, delete on public.mg_profiles, public.mg_meals, public.mg_meal_items to authenticated;

-- 食事と料理を1回でまとめて保存する（途中で失敗したら何も残らない）。権限は呼んだ人のまま
create function public.mg_save_meal(
  p_eaten_on date, p_slot text, p_memo text, p_ai_comment text, p_ai_note text, p_items jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_meal uuid;
begin
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'items must be 1-30';
  end if;
  insert into public.mg_meals (eaten_on, slot, memo, ai_comment, ai_note)
  values (p_eaten_on, p_slot, p_memo, p_ai_comment, p_ai_note)
  returning id into v_meal;
  insert into public.mg_meal_items (meal_id, position, name, amount, kcal, p, f, c)
  select v_meal, (t.ord - 1)::int, t.item ->> 'name', coalesce(t.item ->> 'amount', ''),
         (t.item ->> 'kcal')::numeric, (t.item ->> 'p')::numeric,
         (t.item ->> 'f')::numeric, (t.item ->> 'c')::numeric
  from jsonb_array_elements(p_items) with ordinality as t(item, ord);
  return v_meal;
end;
$$;
revoke all on function public.mg_save_meal(date, text, text, text, text, jsonb) from public, anon;
grant execute on function public.mg_save_meal(date, text, text, text, text, jsonb) to authenticated;
