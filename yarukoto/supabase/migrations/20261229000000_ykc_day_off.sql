-- 有給申請権：使う日（休む日）を選んで申請する。承認された日は1日まるごと休みで、花丸は付かず、連続記録も途切れない。
-- 触るのは ykc_ のものだけ。これまでの申請記録は、休む日なし（null）のまま残る。

alter table public.ykc_rewards add column day_off boolean not null default false;
comment on column public.ykc_rewards.day_off is '休む日を選んで申請するメニュー（有給）か';

alter table public.ykc_redemptions
  add column kid_id uuid references public.ykc_kids(id) on delete cascade,
  add column day_off_date date;
comment on column public.ykc_redemptions.day_off_date is '有給で休む日（日本時間）。有給でない申請と、日付を選べなかったころの申請は null';
alter table public.ykc_redemptions add constraint ykc_redemptions_day_off_kid check (day_off_date is null or kid_id is not null);
-- 同じ子どもの同じ日に、生きている有給は1つだけ
create unique index ykc_redemptions_day_off on public.ykc_redemptions(kid_id, day_off_date)
  where day_off_date is not null and status in ('requested', 'approved');

update public.ykc_rewards set day_off = true where name like '有給%' and not archived;  -- 名前は画面から変えられる（「有給申請券」など）
update public.ykc_rewards set note = '1日お休み（花丸の連続は途切れない）' where day_off and note = 'お手伝い1回免除';

-- その子どもが、その日に承認済みの有給か
create or replace function ykc_private.is_day_off(p_kid uuid, p_date date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ykc_redemptions r
                 where r.kid_id = p_kid and r.day_off_date = p_date and r.status = 'approved');
$$;

-- 花丸の判定：有給の日は付けない（ほかは 20261212000000 と同じ）
create or replace function ykc_private.settle_kid(p_kid uuid, p_date date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare k public.ykc_kids; req text[]; n int;
begin
  select * into k from public.ykc_kids where id = p_kid;
  if k.id is null then return false; end if;
  if ykc_private.is_day_off(p_kid, p_date) then return false; end if;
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

-- 交換の申請。有給のメニューは、休む日（今日以降）が要る
drop function public.ykc_request_reward(uuid);
create function public.ykc_request_reward(p_reward uuid, p_date date default null, p_kid uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; w public.ykc_rewards; k public.ykc_kids; rid uuid; avail int;
begin
  m := ykc_private.require_member();
  perform 1 from public.ykc_families where id = m.family_id for update;  -- 同時の申請で残高を超えないように
  select * into w from public.ykc_rewards where id = p_reward and family_id = m.family_id and not archived;
  if w.id is null then
    raise exception 'ykc: reward not found' using errcode = 'P0002';
  end if;
  if w.day_off then
    if p_date is null then
      raise exception 'ykc: day off date required' using errcode = '22023';
    end if;
    if p_date < ykc_private.today() then
      raise exception 'ykc: day off in the past' using errcode = '22023';
    end if;
    k := ykc_private.kid_of(m.family_id, p_kid);
    if k.kind <> 'points' then
      raise exception 'ykc: no points for this kid' using errcode = '22023';
    end if;
    if exists (select 1 from public.ykc_day_results r where r.kid_id = k.id and r.date = p_date) then
      raise exception 'ykc: day already achieved' using errcode = '22023';
    end if;
    if exists (select 1 from public.ykc_redemptions r where r.kid_id = k.id and r.day_off_date = p_date
               and r.status in ('requested', 'approved')) then
      raise exception 'ykc: day off already requested' using errcode = '22023';
    end if;
  end if;
  avail := (ykc_private.points(m.family_id) ->> 'available')::int;
  if avail < w.cost then
    raise exception 'ykc: not enough points' using errcode = '22023';
  end if;
  insert into public.ykc_redemptions(family_id, reward_id, reward_name, cost, requested_by, kid_id, day_off_date)
    values (m.family_id, w.id, w.name, w.cost, (select auth.uid()), k.id, case when w.day_off then p_date end)
    returning id into rid;
  return rid;
end;
$$;

-- 申請の承認・見送り（親）。有給の日にもう花丸が付いていたら、ポイントがむだになるので承認しない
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
    if r.day_off_date is not null and exists (
      select 1 from public.ykc_day_results d where d.kid_id = r.kid_id and d.date = r.day_off_date) then
      raise exception 'ykc: day already achieved' using errcode = '22023';
    end if;
  end if;
  update public.ykc_redemptions
    set status = case when p_approve then 'approved' else 'rejected' end,
        decided_by = (select auth.uid()), decided_at = now()
    where id = r.id;
end;
$$;

-- 交換メニューの追加・修正（親）。p_day_off が null なら、いまの設定のまま
drop function public.ykc_upsert_reward(uuid, text, int, text);
create function public.ykc_upsert_reward(p_id uuid, p_name text, p_cost int, p_note text default null, p_day_off boolean default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; rid uuid;
begin
  m := ykc_private.require_parent();
  if p_id is null then
    insert into public.ykc_rewards(family_id, name, cost, note, sort, day_off)
      values (m.family_id, btrim(p_name), p_cost, nullif(btrim(coalesce(p_note, '')), ''),
              coalesce((select max(sort) + 1 from public.ykc_rewards where family_id = m.family_id), 0),
              coalesce(p_day_off, false))
      returning id into rid;
  else
    update public.ykc_rewards
      set name = btrim(p_name), cost = p_cost, note = nullif(btrim(coalesce(p_note, '')), ''),
          day_off = coalesce(p_day_off, day_off)
      where id = p_id and family_id = m.family_id
      returning id into rid;
    if rid is null then
      raise exception 'ykc: reward not found' using errcode = 'P0002';
    end if;
  end if;
  return rid;
end;
$$;

-- 家族を作る（有給を、休む日を選ぶメニューとして入れる。ほかは 20261212000000 と同じ）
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
  insert into public.ykc_rewards(family_id, name, cost, note, sort, day_off) values
    (fid, '翌月のおこづかい（1,000円分）', 1000, null, 0, false),
    (fid, '有給申請権',                     50, '1日お休み（花丸の連続は途切れない）', 1, true),
    (fid, '夕食メニュー決定権',             50, null, 2, false),
    (fid, 'お出かけ先リクエスト権',        100, null, 3, false);
  return fid;
end;
$$;

revoke execute on function ykc_private.is_day_off(uuid, date) from public, anon, authenticated;
revoke execute on function public.ykc_request_reward(uuid, date, uuid),
  public.ykc_upsert_reward(uuid, text, int, text, boolean) from public, anon;
grant execute on function public.ykc_request_reward(uuid, date, uuid),
  public.ykc_upsert_reward(uuid, text, int, text, boolean) to authenticated;
