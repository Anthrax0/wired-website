create table wired_profile_moderation.report_escalations (
 report_source text not null check(report_source in ('member_profile_reports','reports')),
 report_id uuid not null,
 community_id uuid not null,
 escalated_by uuid not null,
 explanation text not null check(char_length(btrim(explanation)) between 1 and 1500),
 escalated_at timestamptz not null default now(),
 primary key(report_source,report_id)
);
alter table wired_profile_moderation.report_escalations enable row level security;
revoke all on wired_profile_moderation.report_escalations from public,anon,authenticated;

create function wired_profile_moderation.escalate_report(p_source text,p_report uuid,p_community uuid,p_explanation text)
returns void language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid(); explanation_text text:=btrim(p_explanation); subject_id uuid;
begin
 if actor is null or p_community is null or explanation_text is null or char_length(explanation_text) not between 1 and 1500 then
  raise exception 'An escalation explanation is required (1–1500 characters).' using errcode='22023';
 end if;
 if not (wired_profile_moderation.can_review('community',p_community) or public.is_community_curator(p_community)) then
  raise exception 'Community staff access required.' using errcode='42501';
 end if;
 if p_source='member_profile_reports' then
  if not wired_profile_moderation.can_review('community',p_community) then raise exception 'This report is unavailable.' using errcode='42501';end if;
  select r.member_id into subject_id from public.member_profile_reports r
  where r.id=p_report and r.community_id=p_community and r.scope='community' and r.status='open' and r.member_id<>actor for update;
  if not found then raise exception 'This open report is unavailable.' using errcode='42501';end if;
  update public.member_profile_reports set scope='app' where id=p_report;
 elsif p_source='reports' then
  select r.reported_author_id into subject_id from public.reports r
  where r.id=p_report and r.reported_community_id=p_community and r.target_type='post' and not r.app_review_only and r.status='open'
   and r.reported_author_id is not null and r.reported_author_id<>actor for update;
  if not found then raise exception 'This open report is unavailable.' using errcode='42501';end if;
  update public.reports set app_review_only=true where id=p_report;
 else
  raise exception 'Unsupported report source.' using errcode='22023';
 end if;
 insert into wired_profile_moderation.report_escalations(report_source,report_id,community_id,escalated_by,explanation)
 values(p_source,p_report,p_community,actor,explanation_text);
end;
$$;
revoke all on function wired_profile_moderation.escalate_report(text,uuid,uuid,text) from public,anon;
grant execute on function wired_profile_moderation.escalate_report(text,uuid,uuid,text) to authenticated;
create function public.wired_escalate_report(p_source text,p_report uuid,p_community uuid,p_explanation text)
returns void language sql security invoker set search_path='' as $$select wired_profile_moderation.escalate_report(p_source,p_report,p_community,p_explanation)$$;
revoke all on function public.wired_escalate_report(text,uuid,uuid,text) from public,anon;
grant execute on function public.wired_escalate_report(text,uuid,uuid,text) to authenticated;

create function wired_profile_moderation.report_escalation_details(p_source text,p_report uuid)
returns table(explanation text,escalated_at timestamptz)
language sql stable security definer set search_path=''
as $$
 select e.explanation,e.escalated_at from wired_profile_moderation.report_escalations e
 where auth.uid() is not null and public.is_wired_staff() and e.report_source=p_source and e.report_id=p_report
 and ((e.report_source='member_profile_reports' and exists(select 1 from public.member_profile_reports r where r.id=e.report_id and r.scope='app' and r.member_id<>auth.uid()))
 or (e.report_source='reports' and exists(select 1 from public.reports r where r.id=e.report_id and r.app_review_only and r.reported_author_id is distinct from auth.uid())))
$$;
revoke all on function wired_profile_moderation.report_escalation_details(text,uuid) from public,anon;
grant execute on function wired_profile_moderation.report_escalation_details(text,uuid) to authenticated;
create function public.wired_report_escalation_details(p_source text,p_report uuid)
returns table(explanation text,escalated_at timestamptz)
language sql stable security invoker set search_path='' as $$select * from wired_profile_moderation.report_escalation_details(p_source,p_report)$$;
revoke all on function public.wired_report_escalation_details(text,uuid) from public,anon;
grant execute on function public.wired_report_escalation_details(text,uuid) to authenticated;
