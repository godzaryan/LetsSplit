-- Run as a database owner ONLY in a disposable database after guest_auth.sql.
-- Tests insert disposable identities and roll back all rows.
begin;
select set_config('test.owner',gen_random_uuid()::text,true),
       set_config('test.guest',gen_random_uuid()::text,true),
       set_config('test.group',gen_random_uuid()::text,true),
       set_config('test.code',gen_random_uuid()::text,true);

insert into auth.users(id,email,raw_user_meta_data) values
  (current_setting('test.owner')::uuid,'fixture-' || current_setting('test.owner') || '@example.invalid','{}'),
  (current_setting('test.guest')::uuid,null,'{}');
create function pg_temp.check_ok(ok boolean, label text) returns void language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'Failed: %', label; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
select set_config('request.jwt.claims',json_build_object('sub',auth.uid(),'role','authenticated')::text,true);
insert into public.groups(id,name,created_by,invite_code) values
  (current_setting('test.group')::uuid,'Disposable',auth.uid(),current_setting('test.code')) returning id;
insert into public.group_members(group_id,user_id,role) values (current_setting('test.group')::uuid,auth.uid(),'owner');
insert into public.maids(group_id,name) values (current_setting('test.group')::uuid,'Disposable');
insert into public.cylinder_usage(group_id,date,marked_by) values(current_setting('test.group')::uuid,current_date,auth.uid());
insert into storage.objects(bucket_id,name) values ('receipts',current_setting('test.group')||'/receipt.pdf');

select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
select set_config('request.jwt.claims',json_build_object('sub',auth.uid(),'role','authenticated','is_anonymous',true)::text,true);
select pg_temp.check_ok((select display_name like 'Guest %' from public.users where id=auth.uid()),'guest profile');
select pg_temp.check_ok(not exists(select from public.group_members),'guest starts without memberships');
select pg_temp.check_ok(not exists(select from public.groups),'invite must not expose groups');
select public.request_group_membership(current_setting('test.code'));
select pg_temp.check_ok((select count(*)=1 from public.group_members where user_id=auth.uid() and not is_ghost and status='pending'),'pending real membership');
do $$ declare t text; n bigint;
begin
  foreach t in array array['groups','expenses','expense_items','expense_payers','expense_splits','settlements','audit_logs',
    'recurring_expenses','recurring_expense_payers','recurring_expense_splits','scheduled_expense_payments',
    'maids','maid_attendance','maid_bonuses','cylinders','cylinder_usage'] loop
    execute format('select count(*) from public.%I',t) into n;
    perform pg_temp.check_ok(n=0,'pending cannot read '||t);
  end loop;
  begin
    insert into storage.objects(bucket_id,name) values('receipts',current_setting('test.group')||'/pending.pdf');
    raise exception 'pending receipt write allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.request_group_membership(current_setting('test.code'));
    raise exception 'duplicate request allowed';
  exception when raise_exception then
    if sqlerrm <> 'Membership or pending request already exists' then raise; end if;
  end;
end $$;
select pg_temp.check_ok(not exists(select from storage.objects where bucket_id='receipts'),'private receipt');
select pg_temp.check_ok(not exists(select from public.users where id=current_setting('test.owner')::uuid),'peer privacy');
update public.group_members set status='approved' where user_id=auth.uid();
select pg_temp.check_ok(not public.is_group_member(current_setting('test.group')::uuid),'no self approval');

select set_config('request.jwt.claim.sub',current_setting('test.owner'),true);
select set_config('request.jwt.claims',json_build_object('sub',auth.uid(),'role','authenticated')::text,true);
update public.group_members set status='approved' where group_id=current_setting('test.group')::uuid and user_id=current_setting('test.guest')::uuid;
select set_config('request.jwt.claim.sub',current_setting('test.guest'),true);
select set_config('request.jwt.claims',json_build_object('sub',auth.uid(),'role','authenticated','is_anonymous',true)::text,true);
select pg_temp.check_ok(public.get_group_role(current_setting('test.group')::uuid)='member','approval');
select pg_temp.check_ok((select count(*)=1 from public.groups),'group isolation after approval');
select pg_temp.check_ok((select count(*)=1 from storage.objects where bucket_id='receipts'),'receipt access after approval');
select pg_temp.check_ok((select count(*)=1 from public.maids),'household access after approval');
rollback;
