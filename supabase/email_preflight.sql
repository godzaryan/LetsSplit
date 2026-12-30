-- Counts and capability flags only. No emails, invite codes, or user IDs in the output.
select
  count(*) as accounts,
  count(*) filter (where a.email_confirmed_at is not null and nullif(trim(a.email),'') is not null
    and not a.is_anonymous) as verified_accounts,
  count(*) filter (where a.is_anonymous) as anonymous_accounts,
  count(*) filter (where p.id is null) as missing_profiles,
  count(*) filter (where lower(trim(p.email)) is distinct from lower(trim(a.email))) as different_profile_emails,
  count(*) - count(distinct lower(trim(a.email))) as missing_or_duplicate_addresses,
  (select count(*) from public.group_members where not is_ghost and status='approved') as approved_memberships,
  (select count(*) from public.groups where invite_code is null or invite_code !~ '^[A-Za-z0-9+_=-]{1,64}$') as incompatible_links,
  (select count(*) from public.groups where invite_expires_at <= now()) as expired_links,
  to_regprocedure('public.request_group_membership(text)') is not null as join_function,
  exists(select from pg_trigger where tgrelid='public.group_members'::regclass and tgname='group_access_row'
    and tgenabled in ('O','A')) as access_only_joins,
  exists(select from pg_trigger where tgrelid='auth.users'::regclass and tgfoid=to_regprocedure('public.handle_new_user()')
    and tgenabled in ('O','A')) as profile_trigger
from auth.users a left join public.users p on p.id=a.id
where a.deleted_at is null;
