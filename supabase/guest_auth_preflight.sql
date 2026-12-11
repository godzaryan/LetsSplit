-- Read-only inventory. Review privately against the actual target before rollout.
begin read only;
select n.nspname as schema, c.relname, c.relkind, c.relrowsecurity, c.reloptions
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','storage') and c.relkind in ('r','p','v','m')
order by 1,2;
select schemaname,tablename,policyname,roles,permissive,cmd,qual,with_check
from pg_policies where schemaname in ('public','storage') order by 1,2,3;
select n.nspname, p.oid::regprocedure as function, p.prosecdef, p.proconfig,
       has_function_privilege('anon',p.oid,'execute') as anon_execute,
       has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' order by 2;
select event_object_schema,event_object_table,trigger_name,event_manipulation,action_statement
from information_schema.triggers where event_object_schema in ('auth','public') order by 1,2,3;
select grantee,table_schema,table_name,privilege_type from information_schema.table_privileges
where grantee in ('PUBLIC','anon','authenticated') and table_schema in ('public','storage') order by 1,2,3,4;
select grantee,table_name,column_name,privilege_type from information_schema.column_privileges
where table_schema='public' and table_name='group_members' and privilege_type='UPDATE';
select id,public from storage.buckets where id='receipts';
select count(*) as unrecognized_membership_statuses
from public.group_members where status is null or status not in ('approved','pending','rejected');
select count(*) as legacy_receipt_references_needing_review
from public.expenses e
where receipt_url is not null
  and receipt_url not like e.group_id::text || '/' || e.id::text || '\_%' escape '\'
  and position('/object/sign/receipts/' || e.group_id::text || '/' || e.id::text || '_' in receipt_url)=0;
select count(*) as receipt_objects, count(*) filter (where not exists(
  select 1 from public.groups g where g.id::text=split_part(o.name,'/',1)
)) as objects_outside_known_group_prefix from storage.objects o where o.bucket_id='receipts';
select count(*) as profiles_missing from auth.users u where not exists(select 1 from public.users p where p.id=u.id);
rollback;
