begin;
set local lock_timeout = '5s';

alter table public.group_members
  add column roster_state text not null default 'active'
    check (roster_state in ('active','archived','access')),
  add column roster_upi text;
-- Existing accounting rows retain their IDs. Future joins are access-only.
create function public.set_join_roster_state() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.roster_state := 'access';
  return new;
end $$;
create trigger group_access_row before insert on public.group_members
for each row when (not new.is_ghost) execute function public.set_join_roster_state();

create policy roster_preserve_history on public.group_members
  as restrictive for delete to authenticated using (status = 'pending');

create function public.save_roster_member(
  p_group uuid, p_member uuid, p_name text, p_upi text, p_archive boolean
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_member(p_group) then
    raise exception 'Approved group membership required';
  end if;
  if p_archive then
    update public.group_members set roster_state = 'archived'
    where id = p_member and group_id = p_group and status = 'approved'
      and roster_state = 'active';
  else
    if nullif(trim(p_name),'') is null or length(trim(p_name)) > 100
      or length(trim(p_upi)) > 254 then
      raise exception 'Enter a name up to 100 characters and a UPI ID up to 254 characters';
    end if;
    if p_member is null then
      insert into public.group_members(group_id,is_ghost,ghost_name,role,status,roster_state,roster_upi)
      values(p_group,true,trim(p_name),'member','approved','active',trim(p_upi));
    else
      update public.group_members set ghost_name = trim(p_name), roster_upi = trim(p_upi)
      where id = p_member and group_id = p_group and status = 'approved'
        and roster_state = 'active';
    end if;
  end if;
  if not found then raise exception 'Member unavailable'; end if;
end $$;
revoke all on function public.save_roster_member(uuid,uuid,text,text,boolean) from public,anon;
grant execute on function public.save_roster_member(uuid,uuid,text,text,boolean) to authenticated;
-- Intersect existing writer permissions with the accounting row's group.
do $$
declare
  t text;
  parent_group text;
begin
  foreach t in array array['expense_payers','expense_splits',
                            'recurring_expense_payers','recurring_expense_splits'] loop
    parent_group := case when t like 'recurring%'
      then 'public.get_recurring_expense_group(recurring_expense_id)'
      else 'public.get_expense_group(expense_id)' end;
    execute format('create policy roster_member_group on public.%I
      as restrictive for all to authenticated using (true) with check (
        exists (select 1 from public.group_members m where m.id = %I.member_id
          and m.group_id = %s and m.status = ''approved'' and m.roster_state <> ''access'')
      )', t, t, parent_group);
  end loop;
end $$;
create policy roster_settlement_group on public.settlements as restrictive
  for insert to authenticated with check (
    exists (select 1 from public.group_members m where m.id = settlements.from_member
      and m.group_id = settlements.group_id and m.status = 'approved' and m.roster_state <> 'access')
    and exists (select 1 from public.group_members m where m.id = settlements.to_member
      and m.group_id = settlements.group_id and m.status = 'approved' and m.roster_state <> 'access')
  );
notify pgrst,'reload schema';
commit;
