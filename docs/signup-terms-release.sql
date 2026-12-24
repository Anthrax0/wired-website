-- RELEASE BLOCKER: Finalize the public Terms and Privacy Policy before applying.
-- Use a Supabase-generated migration file for this reviewed SQL; deploy with the matching frontend.
-- Existing accounts are not backfilled with fabricated acceptance.
begin;

create table wired_private.terms_acceptances (
  user_id uuid not null references auth.users(id) on delete cascade,
  terms_version text not null,
  accepted_at timestamptz not null default clock_timestamp(),
  primary key (user_id, terms_version)
);
alter table wired_private.terms_acceptances enable row level security;
revoke all on table wired_private.terms_acceptances from public, anon, authenticated;

create function wired_private.record_signup_terms_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- This is an explicit signup assertion, not a trusted authorization claim.
  -- The immutable evidence is written by the server at creation time.
  if new.raw_user_meta_data -> 'terms_accepted' is distinct from 'true'::jsonb
     or new.raw_user_meta_data ->> 'terms_version' is distinct from '2026-12-24-v1'
  then
    raise exception 'You must accept the current WIRED Terms of Service to register.' using errcode = '23514';
  end if;
  insert into wired_private.terms_acceptances (user_id, terms_version)
  values (new.id, '2026-12-24-v1');
  return new;
end;
$$;
revoke all on function wired_private.record_signup_terms_acceptance() from public, anon, authenticated;
create trigger on_auth_user_accepted_wired_terms
after insert on auth.users
for each row execute function wired_private.record_signup_terms_acceptance();
commit;
