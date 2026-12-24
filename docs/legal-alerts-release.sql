-- REVIEW ONLY. Apply after legal-intake-release.sql and legal-staff-queue-release.sql.
begin;
-- Notifications are committed atomically with the request. No external email
-- operation occurs in the submission transaction.
create table wired_legal_private.alert_outbox (
 request_id uuid primary key references wired_legal_private.requests(id) on delete cascade,
 priority boolean not null,
 created_at timestamptz not null default clock_timestamp(),
 next_attempt_at timestamptz not null default clock_timestamp(),
 attempts integer not null default 0 check(attempts>=0),
 lease_id uuid,
 lease_until timestamptz,
 accepted_by_mail_provider_at timestamptz,
 check ((lease_id is null)=(lease_until is null))
);
alter table wired_legal_private.alert_outbox enable row level security;
revoke all on wired_legal_private.alert_outbox from public,anon,authenticated;
create index on wired_legal_private.alert_outbox(priority desc,next_attempt_at,created_at)
 where accepted_by_mail_provider_at is null;
create function wired_legal_private.enqueue_alert()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into wired_legal_private.alert_outbox(request_id,priority)
 values(new.id,new.category in ('intimate','abuse','security'));
 return new;
end; $$;
revoke all on function wired_legal_private.enqueue_alert() from public,anon,authenticated;
create trigger wired_legal_alert_after_insert after insert on wired_legal_private.requests
 for each row execute function wired_legal_private.enqueue_alert();
-- Backfill real outstanding reports, not fabricated records.
insert into wired_legal_private.alert_outbox(request_id,priority,created_at)
select id,category in ('intimate','abuse','security'),received_at
from wired_legal_private.requests where status in ('new','reviewing') on conflict do nothing;

-- Only a trusted server worker can lease jobs. It gets identifiers for
-- internal acknowledgement and a priority bit, never report contents or emails.
create function public.wired_legal_alert_claim()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare batch jsonb;
begin
 with chosen as (
 select a.request_id from wired_legal_private.alert_outbox a
 where a.accepted_by_mail_provider_at is null and a.next_attempt_at<=clock_timestamp()
 and (a.lease_until is null or a.lease_until<=clock_timestamp())
 order by a.priority desc,a.created_at,a.request_id limit 20 for update skip locked
 ), leased as (
 update wired_legal_private.alert_outbox a set lease_id=gen_random_uuid(),
 lease_until=clock_timestamp()+interval '5 minutes',attempts=a.attempts+1
 from chosen c where a.request_id=c.request_id
 returning a.request_id,a.lease_id,a.priority,a.attempts
 )
 select coalesce(jsonb_agg(to_jsonb(l)),'[]'::jsonb) into batch from leased l;
 return batch;
end; $$;
create function public.wired_legal_alert_finish(p_id uuid,p_lease uuid,p_accepted boolean)
returns boolean language plpgsql security definer set search_path=''
as $$
begin
 if p_accepted is null then raise exception 'Invalid acknowledgement' using errcode='22023';end if;
 update wired_legal_private.alert_outbox a
 set accepted_by_mail_provider_at=case when p_accepted then clock_timestamp() else null end,
 lease_id=null,lease_until=null,
 next_attempt_at=clock_timestamp()+make_interval(mins=>least(60,1 << least(a.attempts,5)))
 where a.request_id=p_id and a.lease_id=p_lease and a.accepted_by_mail_provider_at is null
 and a.lease_until>clock_timestamp();
 return found;
end; $$;
revoke all on function public.wired_legal_alert_claim(),public.wired_legal_alert_finish(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.wired_legal_alert_claim(),public.wired_legal_alert_finish(uuid,uuid,boolean) to service_role;

-- Staff-only unread/unresolved counts, using the same MFA and live role
-- checks as the detailed queue. Count only, no reporter data.
create function wired_legal_private.staff_counts()
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 perform wired_legal_private.require_human_admin();
 return (select jsonb_build_object('unresolved',count(*) filter(where status in ('new','reviewing')),
 'new',count(*) filter(where status='new'),
 'priority',count(*) filter(where status in ('new','reviewing') and category in ('intimate','abuse','security')))
 from wired_legal_private.requests);
end; $$;
revoke all on function wired_legal_private.staff_counts() from public,anon,authenticated;
grant execute on function wired_legal_private.staff_counts() to authenticated;
create function public.wired_legal_staff_counts()
returns jsonb language sql security invoker set search_path='' as $$ select wired_legal_private.staff_counts(); $$;
revoke all on function public.wired_legal_staff_counts() from public,anon,authenticated;
grant execute on function public.wired_legal_staff_counts() to authenticated;
commit;
