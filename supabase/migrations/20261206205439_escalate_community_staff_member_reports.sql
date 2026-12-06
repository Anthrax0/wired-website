create or replace function wired_profile_moderation.report_target_is_staff(p_community uuid,p_member uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select p_community is not null and p_member is not null and (
 exists(select 1 from public.communities c where c.id=p_community and c.owner_id=p_member)
 or exists(select 1 from public.community_members m where m.community_id=p_community and m.user_id=p_member and m.role in ('owner','mod'))
 or exists(select 1 from wired_profile_moderation.community_curators c where c.community_id=p_community and c.user_id=p_member))
$$;
revoke all on function wired_profile_moderation.report_target_is_staff(uuid,uuid) from public,anon,authenticated;
create or replace function wired_profile_moderation.route_staff_report()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if wired_profile_moderation.report_target_is_staff(new.community_id,new.member_id) then
  new.scope:='app';
 end if;
 return new;
end;
$$;
revoke all on function wired_profile_moderation.route_staff_report() from public,anon,authenticated;
-- Alphabetical trigger order: capture_flagged_chat_message runs first.
create trigger zz_route_staff_report before insert on public.member_profile_reports
for each row execute function wired_profile_moderation.route_staff_report();

-- Preserve the escalation after a staff member resigns; include existing reports.
update public.member_profile_reports r set scope='app'
where r.scope='community' and wired_profile_moderation.report_target_is_staff(r.community_id,r.member_id);

-- Also escalate historical reports when their subject becomes community staff.
create or replace function wired_profile_moderation.escalate_promoted_staff_reports()
returns trigger language plpgsql security definer set search_path=''
as $$
declare cid uuid; subject_id uuid;
begin
 if tg_table_name='communities' then cid:=new.id;subject_id:=new.owner_id;
 else cid:=new.community_id;subject_id:=new.user_id;end if;
 if wired_profile_moderation.report_target_is_staff(cid,subject_id) then
  update public.member_profile_reports r set scope='app'
  where r.community_id=cid and r.member_id=subject_id and r.scope='community';
 end if;
 return new;
end;
$$;
revoke all on function wired_profile_moderation.escalate_promoted_staff_reports() from public,anon,authenticated;
create trigger escalate_reports_on_owner_change after update of owner_id on public.communities
for each row when(old.owner_id is distinct from new.owner_id) execute function wired_profile_moderation.escalate_promoted_staff_reports();
create trigger escalate_reports_on_leader_change after insert or update of role on public.community_members
for each row execute function wired_profile_moderation.escalate_promoted_staff_reports();
create trigger escalate_reports_on_curator_grant after insert on wired_profile_moderation.community_curators
for each row execute function wired_profile_moderation.escalate_promoted_staff_reports();

-- Keep app-level resolution reasons out of community moderation history.
create or replace function wired_profile_moderation.remove_flagged_chat_message(p_report_id uuid,p_reason text)
returns text language plpgsql security definer set search_path=''
as $$
declare
 actor uuid:=auth.uid();
 report public.member_profile_reports%rowtype;
 removal_reason text:=btrim(p_reason);
 removed_at timestamptz:=statement_timestamp();
begin
 if actor is null then raise exception 'Staff access required.' using errcode='42501';end if;
 select r.* into report from public.member_profile_reports r
 where r.id=p_report_id and r.message_id is not null and r.member_id<>actor
 and wired_profile_moderation.can_review(r.scope,r.community_id) for update;
 if not found then raise exception 'This message report is unavailable.' using errcode='42501';end if;
 if report.status<>'open' then return 'closed';end if;
 if removal_reason is null or char_length(removal_reason) not between 1 and 500 then
 raise exception 'Enter a removal reason between 1 and 500 characters.' using errcode='22023';end if;
 update public.messages m set body='Message unsent',unsent_at=removed_at,image_path=null,voice_path=null
 from public.threads t where t.id=m.thread_id and m.id=report.message_id and m.author_id=report.member_id
 and t.community_id is not distinct from report.community_id and m.unsent_at is null;
 if not found then return 'unavailable';end if;
 update public.member_profile_reports set status='resolved',message_removed_by=actor,message_removed_at=removed_at,message_removal_reason=removal_reason where id=report.id;
 if report.community_id is not null and report.scope='community' then
 insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details)
 values(report.community_id,actor,report.member_id,'remove_chat_message',removal_reason);
 end if;
 return 'removed';
end;
$$;