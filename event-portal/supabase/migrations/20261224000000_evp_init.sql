-- イベント参加者ポータル（evp_）初期スキーマ
--
-- 方針
-- * テーブルにも画像・資料にも、ブラウザから直接は触れない（RLS を有効にしてポリシーを1つも作らず、権限も外す）。
--   読み書きは必ず Next.js のサーバー（secret キー = service_role）を通り、そこで
--   「公開中のイベントか」「本人の端末か」「許可された管理者か」を確かめる。
-- * データはイベント単位で分ける。別イベントの参加者で投稿する、別イベントの資料を貼る、といった混在は
--   複合外部キー（id, event_id）で DB が拒む。
-- * ほかのアプリと同じ Supabase に置いてもぶつからないよう、名前はすべて evp_ で始める。

-- ---------------------------------------------------------------------------
-- テーブル
-- ---------------------------------------------------------------------------

create table public.evp_events (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{2,30}[a-z0-9]$'),
  title text not null check (char_length(btrim(title)) between 1 and 60),
  published boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  venue text not null default '' check (char_length(venue) <= 200),
  venue_url text check (venue_url ~ '^https?://' and char_length(venue_url) <= 2000),
  purpose text not null default '' check (char_length(purpose) <= 4000),
  schedule jsonb not null default '[]' check (jsonb_typeof(schedule) = 'array'),
  notes text not null default '' check (char_length(notes) <= 4000),
  photo_url text check (photo_url ~ '^https?://' and char_length(photo_url) <= 2000),
  photo_note text not null default '' check (char_length(photo_note) <= 1000),
  photo_pass text check (photo_pass ~ '^[0-9]{4}$'),
  chat_rev bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at >= starts_at)
);
comment on table public.evp_events is 'イベントポータル: イベント。code が参加者の入力するイベントID（小文字の英数字とハイフン）';
comment on column public.evp_events.chat_rev is 'チャットの見え方が変わるたびに増える番号。画面はこれを見て、変わったときだけ読み直す';
comment on column public.evp_events.photo_pass is '写真リンクを出すための4桁の合言葉（会場で案内する）。管理者が見返せるよう平文で持つ';

-- 資料・画像の実体は Storage（非公開バケット evp-files）。ここには参照先だけを持つ
create table public.evp_files (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.evp_events(id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 200),
  mime text not null,
  size bigint not null check (size >= 0),
  created_at timestamptz not null default now(),
  unique (id, event_id)
);
comment on table public.evp_files is 'イベントポータル: 管理者がアップロードした資料・画像の参照先';
create index evp_files_event on public.evp_files(event_id);

-- 画面上部のタブ。標準の4種類はイベント作成時に自動で入り、消せない（表示・非表示と並び順だけ変えられる）
create table public.evp_pages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.evp_events(id) on delete cascade,
  kind text not null check (kind in ('overview', 'participants', 'resources', 'chat', 'custom')),
  title text not null check (char_length(btrim(title)) between 1 and 16),
  visible boolean not null default true,
  sort int not null default 0,
  blocks jsonb not null default '[]' check (jsonb_typeof(blocks) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.evp_pages is 'イベントポータル: タブ。kind = custom が独自ページで、blocks に見出し・文章・画像・リンク・PDF を並べる';
create unique index evp_pages_standard on public.evp_pages(event_id, kind) where kind <> 'custom';
create index evp_pages_event on public.evp_pages(event_id, sort);

create table public.evp_resources (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.evp_events(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  note text not null default '' check (char_length(note) <= 300),
  url text check (url ~ '^https?://' and char_length(url) <= 2000),
  file_id uuid,
  visible boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (file_id, event_id) references public.evp_files(id, event_id),
  check ((url is null) <> (file_id is null))        -- リンクか資料のどちらか一方
);
comment on table public.evp_resources is 'イベントポータル: 資料・リンク集の1件。url（外部リンク）か file_id（アップロードした資料）のどちらか';
create index evp_resources_event on public.evp_resources(event_id, sort);
create index evp_resources_file on public.evp_resources(file_id, event_id);

create table public.evp_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.evp_events(id) on delete cascade,
  owner_hash text not null check (owner_hash ~ '^[0-9a-f]{64}$'),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  bio text not null default '' check (char_length(bio) <= 140),
  icon_kind text not null default 'default' check (icon_kind in ('default', 'standard', 'custom')),
  icon_no smallint check (icon_no between 1 and 18),
  color_no smallint check (color_no between 1 and 9),
  icon_path text,
  icon_hidden boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, owner_hash),
  unique (id, event_id),
  check (icon_kind <> 'standard' or (icon_no is not null and color_no is not null)),
  check ((icon_kind = 'custom') = (icon_path is not null))
);
comment on table public.evp_participants is 'イベントポータル: 参加者。イベントごとに別の行で、ほかのイベントとはつながらない';
comment on column public.evp_participants.owner_hash is '端末の秘密の印とイベントIDを混ぜた sha256。本人の端末かどうかの照合に使う（元の印は保存しない）';

create table public.evp_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null,
  participant_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (participant_id, event_id) references public.evp_participants(id, event_id) on delete cascade
);
comment on table public.evp_messages is 'イベントポータル: チャットの投稿（テキストのみ）。参加者を消すと投稿も消える';
create index evp_messages_event on public.evp_messages(event_id, created_at desc);
create index evp_messages_participant on public.evp_messages(participant_id, created_at desc);

create table public.evp_rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 1
);
comment on table public.evp_rate_limits is 'イベントポータル: 総当たりや連続操作を止めるための回数の記録（IP はハッシュにして入れる）';

-- ---------------------------------------------------------------------------
-- トリガー
-- ---------------------------------------------------------------------------

create function public.evp_set_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
-- chat_rev だけの更新（投稿のたびに起きる）では、イベントの更新日時を動かさない
create trigger evp_events_updated_at before update on public.evp_events
  for each row when (old.chat_rev = new.chat_rev) execute function public.evp_set_updated_at();
create trigger evp_pages_updated_at before update on public.evp_pages
  for each row execute function public.evp_set_updated_at();
create trigger evp_resources_updated_at before update on public.evp_resources
  for each row execute function public.evp_set_updated_at();
create trigger evp_participants_updated_at before update on public.evp_participants
  for each row execute function public.evp_set_updated_at();

create function public.evp_add_standard_pages() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.evp_pages (event_id, kind, title, sort) values
    (new.id, 'overview', '開催概要', 1),
    (new.id, 'participants', '参加者', 2),
    (new.id, 'resources', '資料・リンク', 3),
    (new.id, 'chat', 'チャット', 4);
  return new;
end;
$$;
create trigger evp_events_pages after insert on public.evp_events
  for each row execute function public.evp_add_standard_pages();

create function public.evp_bump_chat() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.evp_events set chat_rev = chat_rev + 1
  where id = case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  return null;
end;
$$;
create trigger evp_messages_bump after insert or update or delete on public.evp_messages
  for each row execute function public.evp_bump_chat();
-- 名前やアイコンの変更・非表示も、チャットの表示に反映させる
create trigger evp_participants_bump after update on public.evp_participants
  for each row execute function public.evp_bump_chat();

-- ---------------------------------------------------------------------------
-- 関数（service_role だけが呼べる）
-- ---------------------------------------------------------------------------

-- 回数の制限。p_window 秒のあいだに p_limit 回までなら true
create function public.evp_hit(p_key text, p_limit int, p_window int) returns boolean
language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.evp_rate_limits as r (key) values (p_key)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window) then now() else r.window_start end
  returning hits into n;
  -- ときどき古い記録を片付ける
  if random() < 0.01 then
    delete from public.evp_rate_limits where window_start < now() - interval '1 day';
  end if;
  return n <= p_limit;
end;
$$;

-- 投稿。連続投稿を止める。同じ id の送り直し（電波が悪いときの再送）は1件として扱う
create function public.evp_post_message(p_event uuid, p_participant uuid, p_id uuid, p_body text) returns text
language plpgsql set search_path = '' as $$
declare me public.evp_participants; recent int;
begin
  -- 同じ人の同時投稿が制限をすり抜けないよう、参加者の行をつかんでから数える
  select * into me from public.evp_participants where id = p_participant and event_id = p_event for update;
  if me.id is null then return 'not_registered'; end if;
  if me.hidden then return 'hidden'; end if;
  if exists (select 1 from public.evp_messages where id = p_id and participant_id = p_participant) then return 'ok'; end if;
  select count(*) into recent from public.evp_messages
    where participant_id = p_participant and created_at > now() - interval '10 seconds';
  if recent >= 5 then return 'too_fast'; end if;
  select count(*) into recent from public.evp_messages
    where participant_id = p_participant and created_at > now() - interval '5 minutes';
  if recent >= 40 then return 'too_fast'; end if;
  insert into public.evp_messages (id, event_id, participant_id, body) values (p_id, p_event, p_participant, p_body);
  return 'ok';
end;
$$;

create function public.evp_sort_pages(p_event uuid, p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.evp_pages p set sort = o.n
  from unnest(p_ids) with ordinality as o(id, n)
  where p.id = o.id and p.event_id = p_event;
$$;

create function public.evp_sort_resources(p_event uuid, p_ids uuid[]) returns void
language sql set search_path = '' as $$
  update public.evp_resources r set sort = o.n
  from unnest(p_ids) with ordinality as o(id, n)
  where r.id = o.id and r.event_id = p_event;
$$;

-- 参加者に見せてよい資料・画像か。表示中のタブに載っているものだけを返す
create function public.evp_viewable_file(p_event uuid, p_file uuid) returns setof public.evp_files
language sql stable set search_path = '' as $$
  select f.* from public.evp_files f
  where f.id = p_file and f.event_id = p_event
    and (
      exists (
        select 1 from public.evp_resources r
        join public.evp_pages p on p.event_id = r.event_id and p.kind = 'resources' and p.visible
        where r.file_id = f.id and r.event_id = p_event and r.visible
      )
      or exists (
        select 1 from public.evp_pages p
        where p.event_id = p_event and p.kind = 'custom' and p.visible
          and p.blocks @> jsonb_build_array(jsonb_build_object('fileId', f.id))
      )
    );
$$;

-- どこにも載っていない資料・画像（片付けの対象）。アップロード直後のものは編集中かもしれないので除く
create function public.evp_unused_files(p_event uuid) returns setof public.evp_files
language sql stable set search_path = '' as $$
  select f.* from public.evp_files f
  where f.event_id = p_event and f.created_at < now() - interval '1 hour'
    and not exists (select 1 from public.evp_resources r where r.file_id = f.id)
    and not exists (
      select 1 from public.evp_pages p
      where p.event_id = p_event and p.blocks @> jsonb_build_array(jsonb_build_object('fileId', f.id))
    );
$$;

create view public.evp_event_summaries with (security_invoker = true) as
  select e.id, e.code, e.title, e.published, e.starts_at, e.ends_at, e.venue, e.created_at,
    (select count(*) from public.evp_participants p where p.event_id = e.id) as participants,
    (select count(*) from public.evp_messages m where m.event_id = e.id) as messages
  from public.evp_events e;
comment on view public.evp_event_summaries is 'イベントポータル: 管理画面のイベント一覧';

-- ---------------------------------------------------------------------------
-- 権限：service_role だけ。新しい Supabase では自動で付かないので明示する
-- ---------------------------------------------------------------------------

do $$
declare t text; f regprocedure;
begin
  foreach t in array array['evp_events', 'evp_files', 'evp_pages', 'evp_resources', 'evp_participants', 'evp_messages', 'evp_rate_limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  revoke all on public.evp_event_summaries from public, anon, authenticated;
  grant select on public.evp_event_summaries to service_role;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'evp\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage：どちらも非公開。ポリシーは作らない（サーバーだけが読み書きする）
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('evp-files', 'evp-files', false, 52428800, array[
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]),
  ('evp-icons', 'evp-icons', false, 204800, array['image/webp'])
on conflict (id) do nothing;
