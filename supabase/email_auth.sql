-- Apply after guest_auth.sql and shared_roster.sql. No account or ledger backfill.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regprocedure('public.request_group_membership(text)') is null
    or not exists (select from pg_trigger where tgrelid = 'public.group_members'::regclass
      and tgname = 'group_access_row' and tgenabled in ('O','A')) then
    raise exception 'Check the membership function and access-only roster trigger before continuing';
  end if;
  if exists (select from auth.users u left join public.users p on p.id=u.id
    where u.deleted_at is null and (u.is_anonymous or u.email_confirmed_at is null
      or nullif(btrim(u.email),'') is null or p.id is null
      or lower(trim(p.email)) is distinct from lower(trim(u.email))))
    or exists (select from auth.users where deleted_at is null
      group by lower(trim(email)) having count(*) > 1) then
    raise exception 'Review existing accounts before switching to email-only login';
  end if;
end $$;

create schema letssplit_auth;
revoke all on schema letssplit_auth from public, anon, authenticated;
create table letssplit_auth.attempts (
  at_time timestamptz not null default now(),
  checking boolean not null,
  address text not null,
  mailbox text not null,
  network text not null,
  flow text not null,
  signup text
);
alter table letssplit_auth.attempts enable row level security;
revoke all on letssplit_auth.attempts from public, anon, authenticated;

-- 0 permits one attempt, a positive value is a wait in seconds, -1 needs a fresh code.
-- At most 350 sends plus five attempts per send are kept over a rolling day.
create function public.reserve_email_attempt(p_check boolean, p_email text, p_mailbox text,
  p_network text, p_flow text, p_signup text) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  latest letssplit_auth.attempts;
  t timestamptz;
begin
  if p_check is null or exists (select from unnest(array[p_email,p_mailbox,p_network,p_flow]) a
    where a is null or a !~ '^[0-9a-f]{64}$') or p_signup !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid attempt';
  end if;
  perform pg_advisory_xact_lock(76213653966);
  t := clock_timestamp();
  delete from letssplit_auth.attempts where at_time <= t - interval '24 hours';
  select * into latest from letssplit_auth.attempts
    where not checking and mailbox=p_mailbox order by at_time desc limit 1;
  if p_check then
    if latest.flow is distinct from p_flow or latest.address <> p_email
      or latest.at_time <= t - interval '10 minutes' then return -1; end if;
    if (select count(*) from letssplit_auth.attempts where checking and flow=p_flow) >= 5
      then return -1; end if;
    if (select count(*) from letssplit_auth.attempts where checking and network=p_network
      and at_time > t - interval '10 minutes') >= 30 then return 600; end if;
  else
    if latest.at_time > t - interval '60 seconds' then
      return ceil(extract(epoch from latest.at_time + interval '60 seconds' - t))::integer;
    end if;
    if (select count(*) from letssplit_auth.attempts where not checking and network=p_network
      and at_time > t - interval '10 minutes') >= 12 then return 600; end if;
    if (select count(*) from letssplit_auth.attempts where not checking and mailbox=p_mailbox
      and at_time > t - interval '1 hour') >= 4 then return 3600; end if;
    if (select count(*) from letssplit_auth.attempts where not checking and mailbox=p_mailbox) >= 10
      then return 3600; end if;
    if (select count(*) from letssplit_auth.attempts where not checking
      and at_time > t - interval '1 hour') >= 120 then return 3600; end if;
    if (select count(*) from letssplit_auth.attempts where not checking) >= 350 then return 3600; end if;
  end if;
  insert into letssplit_auth.attempts values (t,p_check,p_email,p_mailbox,p_network,p_flow,p_signup);
  return 0;
end $$;
revoke all on function public.reserve_email_attempt(boolean,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_email_attempt(boolean,text,text,text,text,text) to service_role;

-- Only a recent, server-reserved signup for this exact address may create a user.
-- The marker has no role in identity, login, or authorization after this hook.
create function public.letssplit_email_signup(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u jsonb := event->'user';
  email text := lower(btrim(u->>'email'));
begin
  if nullif(email,'') is not null and coalesce(u->>'is_anonymous','false') = 'false'
    and exists (select from letssplit_auth.attempts where not checking
      and signup = u->'user_metadata'->>'signup_request'
      and address = encode(sha256(convert_to(email,'UTF8')),'hex')
      and at_time > now() - interval '90 seconds') then return '{}'::jsonb; end if;
  return '{"error":{"http_code":403,"message":"Request a code through LetsSplit."}}'::jsonb;
end $$;

-- Allow existing sessions to refresh. A new session requires email verification.
create function public.letssplit_email_session(event jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select case when event->>'authentication_method' in ('otp','magiclink','email/signup','token_refresh')
      and nullif(event->'claims'->>'email','') is not null
      and event->'claims'->>'is_anonymous' = 'false'
    then jsonb_build_object('claims',event->'claims')
    else '{"error":{"http_code":403,"message":"Log in with an email code."}}'::jsonb end
$$;
revoke all on function public.letssplit_email_signup(jsonb), public.letssplit_email_session(jsonb)
  from public,anon,authenticated;
grant execute on function public.letssplit_email_signup(jsonb), public.letssplit_email_session(jsonb)
  to supabase_auth_admin;

-- Protect the existing RPC as well as direct inserts and approvals. Ignore ghost ledger rows.
create function letssplit_auth.require_verified_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_ghost is not true and not exists (
    select from auth.users where id=new.user_id and deleted_at is null
      and not is_anonymous and email_confirmed_at is not null and nullif(btrim(email),'') is not null
  ) then raise exception 'Verified email required' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function letssplit_auth.require_verified_member() from public,anon,authenticated;
create trigger verified_group_access before insert or update of user_id,is_ghost,status on public.group_members
  for each row execute function letssplit_auth.require_verified_member();

-- An address displayed for approval cannot be edited as a profile field.
revoke update on public.users from public,anon,authenticated;
revoke update (email,id) on public.users from public,anon,authenticated;
grant update (display_name,avatar_url,upi_id) on public.users to authenticated;
commit;
