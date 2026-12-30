-- Read only. This checks database permissions, not dashboard hook activation or email delivery.
select
  (select count(*) from auth.users where deleted_at is null) as accounts,
  (select count(*) from public.users) as profiles,
  (select count(*) from public.group_members where not is_ghost and status='approved') as approved_memberships,
  (select count(*) from public.expenses) as expenses,
  exists (select from pg_trigger where tgrelid='public.group_members'::regclass
    and tgname='verified_group_access' and tgenabled in ('O','A')) as join_guard,
  exists (select from pg_trigger where tgrelid='public.group_members'::regclass
    and tgname='group_access_row' and tgenabled in ('O','A')) as roster_guard,
  has_function_privilege('service_role','public.reserve_email_attempt(boolean,text,text,text,text,text)','EXECUTE') as quota_server,
  has_function_privilege('supabase_auth_admin','public.letssplit_email_signup(jsonb)','EXECUTE')
    and has_function_privilege('supabase_auth_admin','public.letssplit_email_session(jsonb)','EXECUTE') as hooks_ready,
  not exists (select from unnest(array['anon','authenticated']) as r
    where has_function_privilege(r,'public.reserve_email_attempt(boolean,text,text,text,text,text)','EXECUTE')
      or has_function_privilege(r,'public.letssplit_email_signup(jsonb)','EXECUTE')
      or has_function_privilege(r,'public.letssplit_email_session(jsonb)','EXECUTE')
      or has_column_privilege(r,'public.users','email','UPDATE')
      or has_schema_privilege(r,'letssplit_auth','USAGE')) as private_access_locked,
  has_column_privilege('authenticated','public.users','display_name','UPDATE')
    and has_column_privilege('authenticated','public.users','avatar_url','UPDATE')
    and has_column_privilege('authenticated','public.users','upi_id','UPDATE') as profiles_editable,
  has_function_privilege('authenticated','public.request_group_membership(text)','EXECUTE')
    and not has_function_privilege('anon','public.request_group_membership(text)','EXECUTE') as signed_in_join_only;
