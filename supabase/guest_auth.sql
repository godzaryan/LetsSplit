-- Apply once, after inventorying the installed schema and grants (see GUEST_AUTH.md).
-- No account, membership, ledger, object or audit rows are rewritten.
begin;

do $$
begin
  if not (select relrowsecurity from pg_class where oid='storage.objects'::regclass) then
    raise exception 'Row security must be enabled on receipt objects';
  end if;
  if not exists (select 1 from storage.buckets where id = 'receipts' and public is false) then
    raise exception 'A private receipts bucket is required';
  end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('users','groups','group_members','expenses',
      'expense_payers','expense_items','expense_splits','settlements','audit_logs','recurring_expenses',
      'recurring_expense_payers','recurring_expense_splits','scheduled_expense_payments',
      'maids','maid_attendance','maid_bonuses','cylinders','cylinder_usage') and not c.relrowsecurity) then
    raise exception 'Review disabled row security before guest rollout';
  end if;
end $$;

-- Pin the approval and identity predicates even on older installations.
create or replace function public.get_member_id(g_id uuid) returns uuid
language sql security definer stable set search_path = '' as $$
  select id from public.group_members where group_id=g_id and user_id=auth.uid()
    and status='approved' and not is_ghost
$$;
create or replace function public.is_group_member(g_id uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.get_member_id(g_id) is not null
$$;
create or replace function public.get_group_role(g_id uuid) returns text
language sql security definer stable set search_path = '' as $$
  select role from public.group_members where id=public.get_member_id(g_id)
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users(id,email,display_name,avatar_url)
  values (new.id, new.email,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), nullif(new.raw_user_meta_data->>'name',''),
             nullif(split_part(new.email,'@',1),''), 'Guest ' || left(new.id::text, 8)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'));
  return new;
end $$;

-- Keep the private recovery address in Auth. Never use public.users.email for recovery.
drop policy if exists groups_select_by_invite on public.groups;
drop policy if exists groups_select_member on public.groups;
create policy groups_select_member on public.groups for select to authenticated
  using (created_by = auth.uid() or public.is_group_member(id));

drop policy if exists users_select_group_peers on public.users;
create policy users_select_group_peers on public.users for select to authenticated using (
  exists (select 1 from public.group_members peer where peer.user_id = users.id
    and public.is_group_member(peer.group_id))
);

drop policy if exists gm_insert on public.group_members;
create policy gm_insert on public.group_members for insert to authenticated with check (
  (public.get_group_role(group_id) in ('owner','admin') and role = 'member' and is_ghost
    and user_id is null and status = 'approved')
  or (user_id = auth.uid() and not is_ghost and role = 'owner' and status = 'approved'
    and exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()))
);

create function public.request_group_membership(p_invite_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  target uuid;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  select id into target from public.groups
    where invite_code = trim(p_invite_code) and (invite_expires_at is null or invite_expires_at > now());
  if target is null then raise exception 'Invalid or expired invite code'; end if;
  insert into public.group_members(group_id,user_id,role,status,added_by)
    values (target,caller,'member','pending',caller)
    on conflict (group_id,user_id) where user_id is not null do nothing;
  if not found then raise exception 'Membership or pending request already exists'; end if;
end $$;
revoke all on function public.request_group_membership(text) from public, anon;
grant execute on function public.request_group_membership(text) to authenticated;

-- Membership identity, group and role are not editable via the browser approval action.
revoke update on public.group_members from public, anon, authenticated;
grant update (status) on public.group_members to authenticated;

-- Pending requests may read their own membership, never the household or ledger.
do $$
declare t text;
begin
  foreach t in array array['maids','cylinders','cylinder_usage'] loop
    execute format('create policy guest_approved on public.%I as restrictive for all
      using (public.is_group_member(group_id)) with check (public.is_group_member(group_id))', t);
  end loop;
  foreach t in array array['maid_attendance','maid_bonuses'] loop
    execute format('create policy guest_approved on public.%I as restrictive for all
      using (exists (select 1 from public.maids m where m.id = maid_id and public.is_group_member(m.group_id)))
      with check (exists (select 1 from public.maids m where m.id = maid_id and public.is_group_member(m.group_id)))', t);
  end loop;
end $$;

-- The restrictive guard also intersects permissive policies for other buckets.
create policy guest_receipt_boundary on storage.objects as restrictive for all
using (bucket_id <> 'receipts' or exists (select 1 from public.group_members gm
  where gm.group_id::text = split_part(objects.name,'/',1) and gm.user_id = auth.uid()
    and gm.status = 'approved' and not gm.is_ghost))
with check (bucket_id <> 'receipts' or exists (select 1 from public.group_members gm
  where gm.group_id::text = split_part(objects.name,'/',1) and gm.user_id = auth.uid()
    and gm.status = 'approved' and not gm.is_ghost));

-- These definer lookup helpers are callable through PostgREST; scope returned IDs.
create or replace function public.get_expense_group(e_id uuid) returns uuid
language sql security definer stable set search_path = '' as $$
  select group_id from public.expenses where id=e_id and public.is_group_member(group_id)
$$;
create or replace function public.get_recurring_expense_group(re_id uuid) returns uuid
language sql security definer stable set search_path = '' as $$
  select group_id from public.recurring_expenses where id=re_id and public.is_group_member(group_id)
$$;

-- This legacy writer has no app caller and bypasses RLS.
do $$
begin
  if to_regprocedure('public.sync_scheduled_expenses(uuid,date)') is not null then
    revoke execute on function public.sync_scheduled_expenses(uuid,date) from public, anon, authenticated;
  end if;
end $$;
-- Activate both hooks in Auth settings after staging verification.
create function public.guest_signup_only(event jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when event->'user'->'is_anonymous' = 'true'::jsonb then '{}'::jsonb
    else '{"error":{"http_code":403,"message":"Open LetsSplit to create a guest workspace."}}'::jsonb end
$$;
create function public.passwordless_only(event jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select '{"decision":"reject","message":"Use an email recovery code.","should_logout_user":false}'::jsonb
$$;
revoke execute on function public.guest_signup_only(jsonb), public.passwordless_only(jsonb) from public, anon, authenticated;
grant execute on function public.guest_signup_only(jsonb), public.passwordless_only(jsonb) to supabase_auth_admin;
commit;
