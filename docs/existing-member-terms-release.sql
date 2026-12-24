-- REVIEW CANDIDATE ONLY. Run after reviewed signup-terms-release.sql.
-- Replace version with final immutable published version before release.
-- This records explicit acceptance for signed-in accounts; it is NOT an
-- enforcement policy for existing API routes, realtime, storage, or clients.
begin;
create function public.wired_current_terms_accepted()
returns boolean language plpgsql stable security definer set search_path=''
as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'Sign in required' using errcode='42501';
 end if;
 return exists(select 1 from wired_private.terms_acceptances
   where user_id=auth.uid() and terms_version='2026-12-24-v1');
end; $$;
revoke all on function public.wired_current_terms_accepted() from public, anon, authenticated;
grant execute on function public.wired_current_terms_accepted() to authenticated;
create function public.wired_accept_current_terms(p_version text,p_accept boolean)
returns timestamptz language plpgsql security definer set search_path=''
as $$
declare recorded_at timestamptz;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'Sign in required' using errcode='42501';
 end if;
 if p_accept is distinct from true or p_version is distinct from '2026-12-24-v1' then
   raise exception 'Explicit acceptance of current terms required' using errcode='22023';
 end if;
 insert into wired_private.terms_acceptances(user_id,terms_version)
 values(auth.uid(),p_version) on conflict(user_id,terms_version) do nothing;
 select accepted_at into recorded_at from wired_private.terms_acceptances
 where user_id=auth.uid() and terms_version=p_version;
 return recorded_at;
end; $$;
revoke all on function public.wired_accept_current_terms(text,boolean) from public, anon, authenticated;
grant execute on function public.wired_accept_current_terms(text,boolean) to authenticated;
commit;
