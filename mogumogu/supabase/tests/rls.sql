-- 権限の確認。SQL エディタで丸ごと実行する。最後に必ず例外で取り消すので、データは残らない。
-- 成功なら "MG_RLS_OK" というエラーが出る。
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  meal uuid;
  n int;
  item constant jsonb := '[{"name":"おにぎり","amount":"1個","kcal":180,"p":4,"f":1,"c":39}]';
begin
  insert into auth.users (id, email) values (a, 'mg-test-a@example.invalid'), (b, 'mg-test-b@example.invalid');
  insert into public.mg_members (email) values ('mg-test-a@example.invalid');

  -- 登録された人は保存して読める
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'email', 'mg-test-a@example.invalid', 'role', 'authenticated')::text, true);
  set local role authenticated;
  meal := public.mg_save_meal(current_date, 'lunch', '', '', '', item);
  select count(*) into n from public.mg_meal_items where meal_id = meal;
  if n <> 1 then raise exception 'FAIL: member cannot read own items'; end if;

  -- 登録されていない人は、読めないし保存もできない
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'email', 'mg-test-b@example.invalid', 'role', 'authenticated')::text, true);
  select count(*) into n from public.mg_meals;
  if n <> 0 then raise exception 'FAIL: outsider can read meals'; end if;
  begin
    perform public.mg_save_meal(current_date, 'lunch', '', '', '', item);
    raise exception 'FAIL: outsider can save';
  exception when insufficient_privilege then null;
  end;

  -- 登録された別の人でも、他人の記録は見えないし、料理も足せない
  reset role;
  insert into public.mg_members (email) values ('mg-test-b@example.invalid');
  set local role authenticated;
  select count(*) into n from public.mg_meals;
  if n <> 0 then raise exception 'FAIL: member reads others meals'; end if;
  begin
    insert into public.mg_meal_items (meal_id, name, kcal, p, f, c) values (meal, 'x', 1, 0, 0, 0);
    raise exception 'FAIL: attached item to others meal';
  exception when foreign_key_violation then null;
  end;

  -- ログインしていない人はテーブルに触れない
  reset role;
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
  begin
    select count(*) into n from public.mg_meals;
    raise exception 'FAIL: anon can read';
  exception when insufficient_privilege then null;
  end;

  reset role;
  raise exception 'MG_RLS_OK';
end;
$$;
