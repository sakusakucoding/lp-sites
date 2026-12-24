-- マイグレーションの確認。1つでも違えば止まる
create function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlstate <> want then raise exception 'expected %, got % (%): %', want, sqlstate, sqlerrm, q; end if;
    return;
  end;
  raise exception 'should have failed: %', q;
end;
$$;
create function pg_temp.eq(got anyelement, want anyelement, label text) returns void language plpgsql as $$
begin
  if got is distinct from want then raise exception '%: got %, want %', label, got, want; end if;
end;
$$;

-- 外から（公開キーだけで）は、テーブルも関数も使えない
do $$
declare r text; t text; f text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    for t in select c.oid::regclass::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'evp\_%' and c.relkind in ('r', 'v') loop
      if has_table_privilege(r, t, 'select, insert, update, delete') then raise exception '% can touch %', r, t; end if;
    end loop;
    for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'evp\_%' loop
      if has_function_privilege(r, f, 'execute') then raise exception '% can call %', r, f; end if;
    end loop;
  end loop;
end;
$$;
select pg_temp.eq((select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'evp\_%' and not relrowsecurity), 0::bigint, 'RLS が無効のテーブル');
select pg_temp.eq((select count(*) from storage.buckets where public), 0::bigint, '公開バケット');

set role service_role;

insert into public.evp_events (id, code, title) values
  ('00000000-0000-0000-0000-00000000000a', 'event-a', 'A'),
  ('00000000-0000-0000-0000-00000000000b', 'event-b', 'B');

-- 初期状態は非公開。標準タブが4つ入る
select pg_temp.eq((select published from public.evp_events where code = 'event-a'), false, '初期状態は非公開');
select pg_temp.eq((select string_agg(title, ',' order by sort) from public.evp_pages where event_id = '00000000-0000-0000-0000-00000000000a'),
  '開催概要,参加者,資料・リンク,チャット', '標準タブ');

-- イベントIDの重複と形式
select pg_temp.fails($q$insert into public.evp_events (code, title) values ('event-a', 'X')$q$, '23505');
select pg_temp.fails($q$insert into public.evp_events (code, title) values ('Event_A', 'X')$q$, '23514');
select pg_temp.fails($q$insert into public.evp_events (code, title) values ('abc', 'X')$q$, '23514');
-- 標準タブは1イベントに1つずつ。独自ページはいくつでも
select pg_temp.fails($q$insert into public.evp_pages (event_id, kind, title) values ('00000000-0000-0000-0000-00000000000a', 'chat', 'X')$q$, '23505');
-- リンクは http(s) だけ
select pg_temp.fails($q$insert into public.evp_resources (event_id, title, url) values ('00000000-0000-0000-0000-00000000000a', 'X', 'javascript:alert(1)')$q$, '23514');

-- 参加者
insert into public.evp_participants (id, event_id, owner_hash, nickname) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', repeat('1', 64), 'あ'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', repeat('2', 64), 'い');
select pg_temp.fails($q$insert into public.evp_participants (event_id, owner_hash, nickname) values ('00000000-0000-0000-0000-00000000000a', repeat('1', 64), '二重')$q$, '23505');
select pg_temp.fails(format('insert into public.evp_participants (event_id, owner_hash, nickname, bio) values (%L, repeat(%L, 64), %L, %L)',
  '00000000-0000-0000-0000-00000000000a', '3', 'う', repeat('字', 141)), '23514');
insert into public.evp_participants (event_id, owner_hash, nickname, bio) values ('00000000-0000-0000-0000-00000000000a', repeat('4', 64), 'え', repeat('字', 140));
select pg_temp.fails($q$insert into public.evp_participants (event_id, owner_hash, nickname, icon_kind, icon_no, color_no) values ('00000000-0000-0000-0000-00000000000a', repeat('5', 64), 'お', 'standard', 19, 1)$q$, '23514');
select pg_temp.fails($q$insert into public.evp_participants (event_id, owner_hash, nickname, icon_kind, icon_no, color_no) values ('00000000-0000-0000-0000-00000000000a', repeat('5', 64), 'お', 'standard', 18, 10)$q$, '23514');

-- 別イベントの参加者では投稿できない（関数でも、直接でも）
select pg_temp.eq(public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', gen_random_uuid(), 'x'), 'not_registered', '別イベントから投稿');
select pg_temp.fails($q$insert into public.evp_messages (event_id, participant_id, body) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1', 'x')$q$, '23503');

-- 投稿・再送・連続投稿の制限・rev
select pg_temp.eq(public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'x'), 'ok', '投稿');
select pg_temp.eq(public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'x'), 'ok', '再送');
select pg_temp.eq((select count(*) from public.evp_messages), 1::bigint, '再送は増えない');
select pg_temp.eq((select chat_rev from public.evp_events where code = 'event-a'), 1::bigint, '投稿で rev が増える');
select pg_temp.eq((select chat_rev from public.evp_events where code = 'event-b'), 0::bigint, '別イベントの rev は動かない');
-- ♡：1人1つ。別イベントの参加者は付けられない。投稿を消すと一緒に消える
begin;
insert into public.evp_reactions (event_id, message_id, participant_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.eq((select chat_rev from public.evp_events where code = 'event-a'), 2::bigint, '♡で rev が増える');
select pg_temp.fails($q$insert into public.evp_reactions (event_id, message_id, participant_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1')$q$, '23505');
select pg_temp.fails($q$insert into public.evp_reactions (event_id, message_id, participant_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000b1')$q$, '23503');
delete from public.evp_messages where id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.eq((select count(*) from public.evp_reactions), 0::bigint, '投稿と一緒に♡も消える');
rollback;
do $$ begin for i in 1..4 loop perform public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'x'); end loop; end $$;
select pg_temp.eq(public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'x'), 'too_fast', '連続投稿');
update public.evp_participants set hidden = true where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.eq((select chat_rev from public.evp_events where code = 'event-a'), 6::bigint, '参加者の変更でも rev が増える');
select pg_temp.eq(public.evp_post_message('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'x'), 'hidden', '非表示の人は投稿できない');

-- 資料：別イベントのものは貼れない。表示中のタブに載っているものだけ見られる
insert into public.evp_files (id, event_id, path, name, mime, size, created_at) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'a/1', '1.pdf', 'application/pdf', 1, now() - interval '2 hours'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', 'a/2', '2.png', 'image/png', 1, now() - interval '2 hours'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-00000000000a', 'a/3', '3.png', 'image/png', 1, now());
select pg_temp.fails($q$insert into public.evp_resources (event_id, title, file_id) values ('00000000-0000-0000-0000-00000000000b', 'X', '00000000-0000-0000-0000-0000000000c1')$q$, '23503');
create function pg_temp.seen(f text) returns bigint language sql as $$ select count(*) from public.evp_viewable_file('00000000-0000-0000-0000-00000000000a', f::uuid) $$;
select pg_temp.eq(pg_temp.seen('00000000-0000-0000-0000-0000000000c1'), 0::bigint, '載せていない資料');
insert into public.evp_resources (event_id, title, file_id) values ('00000000-0000-0000-0000-00000000000a', 'X', '00000000-0000-0000-0000-0000000000c1');
select pg_temp.eq(pg_temp.seen('00000000-0000-0000-0000-0000000000c1'), 1::bigint, '載せた資料');
select pg_temp.eq((select count(*) from public.evp_viewable_file('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c1')), 0::bigint, '別イベントからは見えない');
update public.evp_resources set visible = false;
select pg_temp.eq(pg_temp.seen('00000000-0000-0000-0000-0000000000c1'), 0::bigint, '非表示にした資料');
insert into public.evp_pages (event_id, kind, title, blocks) values ('00000000-0000-0000-0000-00000000000a', 'custom', '地図', '[{"type":"text","text":"x"},{"type":"image","fileId":"00000000-0000-0000-0000-0000000000c2","alt":"x"}]');
select pg_temp.eq(pg_temp.seen('00000000-0000-0000-0000-0000000000c2'), 1::bigint, '独自ページの画像');
update public.evp_pages set visible = false where kind = 'custom';
select pg_temp.eq(pg_temp.seen('00000000-0000-0000-0000-0000000000c2'), 0::bigint, '非表示のページの画像');
select pg_temp.eq((select count(*) from public.evp_unused_files('00000000-0000-0000-0000-00000000000a')), 0::bigint, '使っている・上げた直後のものは片付けない');
delete from public.evp_resources;
select pg_temp.eq((select string_agg(name, ',') from public.evp_unused_files('00000000-0000-0000-0000-00000000000a')), '1.pdf', '使わなくなった資料');

-- 並べ替えは、そのイベントのタブだけに効く
select public.evp_sort_pages('00000000-0000-0000-0000-00000000000b', (select array_agg(id order by sort desc) from public.evp_pages where event_id = '00000000-0000-0000-0000-00000000000a'));
select pg_temp.eq((select sort from public.evp_pages where event_id = '00000000-0000-0000-0000-00000000000a' and kind = 'overview'), 1, '別イベントのタブは動かない');
select public.evp_sort_pages('00000000-0000-0000-0000-00000000000a', (select array_agg(id order by sort desc) from public.evp_pages where event_id = '00000000-0000-0000-0000-00000000000a' and kind <> 'custom'));
select pg_temp.eq((select string_agg(kind, ',' order by sort) from public.evp_pages where event_id = '00000000-0000-0000-0000-00000000000a' and kind <> 'custom'), 'chat,resources,participants,overview', '並べ替え');

-- 回数の制限
select pg_temp.eq((select array_agg(public.evp_hit('k', 2, 60)) from generate_series(1, 3)), array[true, true, false], '回数の制限');
update public.evp_rate_limits set window_start = now() - interval '61 seconds';
select pg_temp.eq(public.evp_hit('k', 2, 60), true, '時間がたてば戻る');

-- 参加者を消すと投稿も消える。イベントを消すと全部消える
delete from public.evp_participants where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.eq((select count(*) from public.evp_messages), 0::bigint, '投稿も消える');
delete from public.evp_events;
select pg_temp.eq((select count(*) from public.evp_pages), 0::bigint, 'タブも消える');
