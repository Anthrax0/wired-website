-- REVIEW ONLY. No hook configuration or production changes.
-- Depends on the reviewed current-terms RPC and existing maintenance guard.
-- Confirm actual PostgREST paths, roles, exemptions, final terms version,
-- bot provisioning, and pre-consent privacy flows before activation.
begin;
create function public.wired_terms_pre_request_candidate()
returns void language plpgsql stable security invoker set search_path=''
as $$
declare
  request_path text := coalesce(current_setting('request.path',true),'');
  request_method text := coalesce(current_setting('request.method',true),'');
begin
  -- Preserve maintenance behavior, including existing maintenance write restrictions.
  perform public.wired_maintenance_pre_request();
  -- Other roles remain governed by their existing authorization rules.
  -- This candidate is not an anonymous-access or service-role security policy.
  if current_user <> 'authenticated' then return; end if;
  if request_method = 'OPTIONS' then return; end if;
  if (request_method in ('GET','HEAD','POST') and request_path in ('/rpc/wired_current_terms_accepted','rpc/wired_current_terms_accepted'))
     or (request_method = 'POST' and request_path in ('/rpc/wired_accept_current_terms','rpc/wired_accept_current_terms')) then
    return;
  end if;
  if public.wired_current_terms_accepted() is distinct from true then
    raise sqlstate 'PT403' using message='WIRED_TERMS_ACCEPTANCE_REQUIRED';
  end if;
end;
$$;
revoke all on function public.wired_terms_pre_request_candidate() from public, anon, authenticated, service_role;
-- A configured hook may need EXECUTE for all API roles; it does not grant access
-- to protected resources. Actual authenticator role switching must be tested.
grant execute on function public.wired_terms_pre_request_candidate() to anon, authenticated, service_role;
commit;
-- No ALTER ROLE, no NOTIFY pgrst, no activation in this candidate.
