-- 有給の事後申請：休む日は7日前から選べる（画面側の DAY_OFF_BACK と同じ）。ほかは 20261229000000 と同じ。
-- 引数は変えないので、実行できる人の設定（grant）もそのまま残る。

create or replace function public.ykc_request_reward(p_reward uuid, p_date date default null, p_kid uuid default null)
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
    if p_date < ykc_private.today() - 7 then
      raise exception 'ykc: day off too old' using errcode = '22023';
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
