-- 権限の確認。SQL エディタで丸ごと実行する。最後に必ず例外で取り消すので、データは残らない。
-- 成功なら "GR_RLS_OK" というエラーが出る。
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  thread uuid;
  n int;
begin
  insert into auth.users (id, email) values (a, 'gr-test-a@example.invalid'), (b, 'gr-test-b@example.invalid');
  insert into public.gr_members (email) values ('gr-test-a@example.invalid');

  -- 登録された人は保存して読める
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'email', 'gr-test-a@example.invalid', 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.gr_runs (ran_on, distance_km, duration_sec) values (current_date, 5, 1800);
  insert into public.gr_threads (title) values ('テスト') returning id into thread;
  insert into public.gr_messages (thread_id, role, content) values (thread, 'user', 'こんにちは');
  insert into public.gr_notes (content, noted_on, thread_id) values ('週4回まで', current_date, thread);
  select count(*) into n from public.gr_runs;
  if n <> 1 then raise exception 'FAIL: member cannot read own run'; end if;

  -- 登録されていない人は、読めないし書けない
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'email', 'gr-test-b@example.invalid', 'role', 'authenticated')::text, true);
  select count(*) into n from public.gr_runs;
  if n <> 0 then raise exception 'FAIL: outsider can read runs'; end if;
  begin
    insert into public.gr_runs (ran_on, distance_km, duration_sec) values (current_date, 5, 1800);
    raise exception 'FAIL: outsider can save';
  exception when insufficient_privilege then null;
  end;

  -- 登録された別の人でも、他人のものは見えないし、相談に書き込めない
  reset role;
  insert into public.gr_members (email) values ('gr-test-b@example.invalid');
  set local role authenticated;
  select (select count(*) from public.gr_runs) + (select count(*) from public.gr_threads)
       + (select count(*) from public.gr_messages) + (select count(*) from public.gr_notes) into n;
  if n <> 0 then raise exception 'FAIL: member reads others data'; end if;
  begin
    insert into public.gr_messages (thread_id, role, content) values (thread, 'user', 'x');
    raise exception 'FAIL: wrote into others thread';
  exception when foreign_key_violation then null;
  end;

  -- 相談を消してもノートは残る
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'email', 'gr-test-a@example.invalid', 'role', 'authenticated')::text, true);
  delete from public.gr_threads where id = thread;
  select count(*) into n from public.gr_notes where thread_id is null;
  if n <> 1 then raise exception 'FAIL: note lost with thread'; end if;

  -- ログインしていない人はテーブルに触れない
  reset role;
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
  begin
    select count(*) into n from public.gr_runs;
    raise exception 'FAIL: anon can read';
  exception when insufficient_privilege then null;
  end;

  reset role;
  raise exception 'GR_RLS_OK';
end;
$$;
