-- Run with psql ONLY against a disposable copy of the pre-migration database.
-- The migration commits. All fixtures belong in this disposable copy.
\set ON_ERROR_STOP on
select gen_random_uuid() as legacy_id, gen_random_uuid() as creator_id \gset
insert into auth.users(id,email,raw_user_meta_data) values
  (:'legacy_id', :'legacy_id' || '@example.invalid','{}'),
  (:'creator_id', :'creator_id' || '@example.invalid','{}');

create temporary table expected_memberships as
select gen_random_uuid() as member_id, gen_random_uuid() as group_id, role, status
from (values ('owner','approved'),('admin','approved'),('member','approved'),('member','pending')) s(role,status);
insert into public.groups(id,name,created_by,invite_expires_at)
select group_id,'Legacy ' || role || ' ' || status,
       case when role='owner' then :'legacy_id'::uuid else :'creator_id'::uuid end, now()-interval '1 day'
from expected_memberships;
insert into public.group_members(id,group_id,user_id,role,status)
select member_id,group_id,:'legacy_id',role,status from expected_memberships;
insert into public.expenses(group_id,description,total_amount,created_by)
select group_id,'Existing ledger',11.25,member_id from expected_memberships where status='approved';

\ir ../supabase/guest_auth.sql
grant select on expected_memberships to authenticated;
set role authenticated;
select set_config('request.jwt.claim.sub', :'legacy_id',false),
       set_config('request.jwt.claims',json_build_object('sub',:'legacy_id','role','authenticated')::text,false);
do $$
begin
  if (select count(*) from public.groups) <> 3
     or (select count(*) from public.expenses where description='Existing ledger') <> 3
     or (select count(*) from expected_memberships e join public.group_members m
           on (m.id,m.group_id,m.role,m.status)=(e.member_id,e.group_id,e.role,e.status)
           where m.user_id=auth.uid()) <> 4
     or exists(select from expected_memberships e where e.status='approved'
           and (public.get_member_id(e.group_id),public.get_group_role(e.group_id))
               is distinct from (e.member_id,e.role)) then
    raise exception 'Legacy membership, original role, or ledger access changed';
  end if;
end $$;
reset role;
