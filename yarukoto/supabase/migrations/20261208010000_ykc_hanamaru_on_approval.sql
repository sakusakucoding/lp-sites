-- 花丸は「3つの種類それぞれ1つ以上が承認済み」になったときに自動で付ける（申請だけでは付けない）。
-- 子どもが足した「ほかにやったこと」は、親が1件ずつポイントを決めて承認する（まとめて承認からは外す）。

-- 承認済みのものだけで判定する
create or replace function ykc_private.settle(p_family uuid, p_date date)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if exists (select 1 from public.ykc_day_results r where r.family_id = p_family and r.date = p_date) then
    return false;
  end if;
  select count(distinct c.category) into n
  from public.ykc_checks c
  where c.family_id = p_family and c.date = p_date and c.status = 'approved';
  if n < 3 then
    return false;
  end if;
  insert into public.ykc_day_results(family_id, date) values (p_family, p_date)
  on conflict do nothing;
  return found;
end;
$$;

-- 承認したら花丸の判定もする。戻り値: この承認で花丸が確定したら true
drop function public.ykc_approve(uuid, date, int);
create function public.ykc_approve(p_task uuid, p_date date, p_points int default null)
returns boolean language plpgsql security definer set search_path = '' as $$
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
  return ykc_private.settle(m.family_id, p_date);
end;
$$;

-- まとめて承認。子どもが足した項目（ポイント未定）は含めない。承認した件数を返す
create or replace function public.ykc_approve_all(p_date date default null)
returns int language plpgsql security definer set search_path = '' as $$
declare m public.ykc_members; n int; d date;
begin
  m := ykc_private.require_parent();
  update public.ykc_checks c
    set status = 'approved', approved_by = (select auth.uid()), approved_at = now()
    from public.ykc_tasks t
    where t.id = c.task_id and t.added_role = 'parent'
      and c.family_id = m.family_id and c.status = 'applied' and (p_date is null or c.date = p_date);
  get diagnostics n = row_count;
  for d in
    select distinct c.date from public.ykc_checks c
    where c.family_id = m.family_id and c.status = 'approved' and (p_date is null or c.date = p_date)
  loop
    perform ykc_private.settle(m.family_id, d);
  end loop;
  return n;
end;
$$;

revoke execute on function public.ykc_approve(uuid, date, int) from public, anon;
grant execute on function public.ykc_approve(uuid, date, int) to authenticated;
