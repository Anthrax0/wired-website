-- REVIEW ONLY; requires docs/legal-intake-release.sql in an isolated environment.
begin;
create table wired_legal_private.staff_audit (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 request_id uuid,
 action text not null check(action in ('list','view','status')),
 old_status text,
 new_status text,
 occurred_at timestamptz not null default clock_timestamp()
);
alter table wired_legal_private.staff_audit enable row level security;
revoke all on wired_legal_private.staff_audit from public, anon, authenticated;

-- Authenticated users can reach explicitly granted helper functions, not tables.
-- Keep wired_legal_private outside the exposed Data API schemas.
grant usage on schema wired_legal_private to authenticated;

create function wired_legal_private.require_human_admin()
returns uuid language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or coalesce(auth.jwt()->>'aal','')<>'aal2'
 or not exists(select 1 from auth.sessions s where s.user_id=actor and s.id::text=auth.jwt()->>'session_id')
 or not exists(select 1 from auth.users u where u.id=actor and coalesce(u.banned_until,'-infinity'::timestamptz)<=now())
 or not exists(select 1 from public.wired_admins a join public.profiles p on p.id=a.user_id
   where a.user_id=actor and a.role::text in ('owner','admin') and p.is_test_bot is not true)
 then raise exception 'Human WIRED administrator with verified MFA session required' using errcode='42501'; end if;
 return actor;
end; $$;
revoke all on function wired_legal_private.require_human_admin() from public,anon,authenticated;

create function wired_legal_private.staff_list(p_status text,p_offset integer)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare actor uuid:=wired_legal_private.require_human_admin(); result jsonb;
begin
 if p_status is null or p_status not in ('open','new','reviewing','resolved','all') or p_offset is null or p_offset<0 or p_offset>10000
 then raise exception 'Invalid filter' using errcode='22023'; end if;
 insert into wired_legal_private.staff_audit(actor_id,action) values(actor,'list');
 select coalesce(jsonb_agg(to_jsonb(q) order by q.priority,q.received_at,q.id),'[]'::jsonb) into result from (
 select r.id,r.received_at,r.category,r.status,case when r.category='intimate' then 0 else 1 end as priority
 from wired_legal_private.requests r where p_status='all' or (p_status='open' and r.status in ('new','reviewing')) or r.status=p_status
 order by case when r.category='intimate' then 0 else 1 end,r.received_at,r.id limit 25 offset p_offset
 ) q;
 return result;
end; $$;
create function wired_legal_private.staff_view(p_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare actor uuid:=wired_legal_private.require_human_admin(); result jsonb;
begin
 select to_jsonb(r) into result from wired_legal_private.requests r where r.id=p_id;
 if result is null then raise exception 'Request unavailable' using errcode='P0002';end if;
 insert into wired_legal_private.staff_audit(actor_id,request_id,action) values(actor,p_id,'view');
 return result;
end; $$;
create function wired_legal_private.staff_status(p_id uuid,p_expected text,p_next text)
returns text language plpgsql security definer set search_path=''
as $$
declare actor uuid:=wired_legal_private.require_human_admin(); prior text;
begin
 select r.status into prior from wired_legal_private.requests r where r.id=p_id for update;
 if prior is null or prior is distinct from p_expected then raise exception 'Request changed or unavailable; reload' using errcode='22023';end if;
 if not coalesce((prior='new' and p_next='reviewing') or (prior='reviewing' and p_next='resolved') or (prior='resolved' and p_next='reviewing'),false)
 then raise exception 'Invalid status transition' using errcode='22023';end if;
 update wired_legal_private.requests set status=p_next,resolved_at=case when p_next='resolved' then clock_timestamp() else null end where id=p_id;
 insert into wired_legal_private.staff_audit(actor_id,request_id,action,old_status,new_status) values(actor,p_id,'status',prior,p_next);
 return p_next;
end; $$;
revoke all on function wired_legal_private.staff_list(text,integer),wired_legal_private.staff_view(uuid),wired_legal_private.staff_status(uuid,text,text) from public,anon,authenticated;
grant execute on function wired_legal_private.staff_list(text,integer),wired_legal_private.staff_view(uuid),wired_legal_private.staff_status(uuid,text,text) to authenticated;
-- Public RPC wrappers are security invoker, not definer. Every call checks the
-- database staff role, human profile, account status, session, and MFA.
create function public.wired_legal_staff_list(p_status text,p_offset integer)
returns jsonb language sql security invoker set search_path='' as $$ select wired_legal_private.staff_list(p_status,p_offset); $$;
create function public.wired_legal_staff_view(p_id uuid)
returns jsonb language sql security invoker set search_path='' as $$ select wired_legal_private.staff_view(p_id); $$;
create function public.wired_legal_staff_status(p_id uuid,p_expected text,p_next text)
returns text language sql security invoker set search_path='' as $$ select wired_legal_private.staff_status(p_id,p_expected,p_next); $$;
revoke all on function public.wired_legal_staff_list(text,integer),public.wired_legal_staff_view(uuid),public.wired_legal_staff_status(uuid,text,text) from public,anon,authenticated;
grant execute on function public.wired_legal_staff_list(text,integer),public.wired_legal_staff_view(uuid),public.wired_legal_staff_status(uuid,text,text) to authenticated;
commit;
