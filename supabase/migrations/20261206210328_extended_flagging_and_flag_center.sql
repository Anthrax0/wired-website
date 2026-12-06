alter table public.member_profile_reports add column target_kind text check(target_kind in ('post_comment','profile_comment','community_profile_comment','chat_room','community'));
alter table public.member_profile_reports add column target_id uuid;
alter table public.member_profile_reports add constraint extended_flag_target_pair check ((target_kind is null)=(target_id is null));
drop index public.member_profile_reports_open_profile_dedup;
create unique index member_profile_reports_open_profile_dedup on public.member_profile_reports(reporter_id,member_id,scope,community_id) nulls not distinct where status='open' and message_id is null and target_kind is null;
create unique index extended_flag_open_dedup on public.member_profile_reports(reporter_id,target_kind,target_id) where status='open' and target_kind is not null;
create or replace function wired_profile_moderation.submit_extended_flag(p_kind text,p_id uuid,p_reason text,p_screenshot text default null)
returns uuid language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid(); subject_id uuid; cid uuid; excerpt text; result uuid; wall_owner uuid;
begin
 if actor is null or char_length(btrim(p_reason)) not between 1 and 1500 then raise exception 'Sign in and choose a report reason.' using errcode='42501';end if;
 case p_kind
 when 'post_comment' then
  select c.author_id,p.community_id,c.body into subject_id,cid,excerpt from public.post_comments c join public.posts p on p.id=c.post_id where c.id=p_id and not p.removed;
 when 'profile_comment' then
  select author_id,profile_id,body into subject_id,wall_owner,excerpt from public.profile_comments where id=p_id;
 when 'community_profile_comment' then
  select author_id,community_id,profile_id,body into subject_id,cid,wall_owner,excerpt from public.community_profile_comments where id=p_id;
 when 'chat_room' then
  select coalesce(t.created_by,c.owner_id),t.community_id,coalesce(t.room_name,t.public_chat_name,'Chat room') into subject_id,cid,excerpt from public.threads t left join public.communities c on c.id=t.community_id where t.id=p_id and t.kind in ('group','community') and public.is_thread_member(t.id);
 when 'community' then
  select owner_id,id,name into subject_id,cid,excerpt from public.communities where id=p_id and (visibility='public' or discoverable or public.is_community_member(id));
 else raise exception 'Unsupported flag type.' using errcode='22023';
 end case;
 if subject_id is null or subject_id=actor then raise exception 'Content unavailable to flag.' using errcode='42501';end if;
 if p_kind not in ('community','chat_room') and (not public.wired_can_interact_with(subject_id) or (wall_owner is not null and not public.wired_can_interact_with(wall_owner))) then raise exception 'Content unavailable to flag.' using errcode='42501';end if;
 if cid is not null and p_kind<>'community' and not private.wired_active_community_member(cid,actor) then raise exception 'Community membership required.' using errcode='42501';end if;
 insert into public.member_profile_reports(reporter_id,member_id,community_id,scope,reason,screenshot_data,target_kind,target_id,message_excerpt)
 values(actor,subject_id,cid,case when cid is null or p_kind in ('community','chat_room') then 'app' else 'community' end,p_reason,p_screenshot,p_kind,p_id,left(coalesce(excerpt,''),4000)) returning id into result;
 return result;
end;
$$;
revoke all on function wired_profile_moderation.submit_extended_flag(text,uuid,text,text) from public,anon;
grant execute on function wired_profile_moderation.submit_extended_flag(text,uuid,text,text) to authenticated;
create function public.wired_submit_extended_flag(p_kind text,p_id uuid,p_reason text,p_screenshot text default null)
returns uuid language sql security invoker set search_path='' as $$select wired_profile_moderation.submit_extended_flag(p_kind,p_id,p_reason,p_screenshot)$$;
revoke all on function public.wired_submit_extended_flag(text,uuid,text,text) from public,anon;
grant execute on function public.wired_submit_extended_flag(text,uuid,text,text) to authenticated;

create or replace function wired_profile_moderation.my_submitted_reports(p_offset integer default 0)
returns table(report_id uuid,report_kind text,category text,report_status text,submitted_at timestamptz)
language sql stable security definer set search_path=''
as $$
 select x.id,x.kind,split_part(x.reason,chr(10)||chr(10),1),case when x.status='resolved' then 'Resolved' else 'Pending review' end,x.created_at
 from (
 select r.id,case r.target_kind when 'post_comment' then 'Post comment' when 'profile_comment' then 'Profile comment' when 'community_profile_comment' then 'Community profile comment' when 'chat_room' then 'Chat room' when 'community' then 'Community' else case when r.message_id is not null then 'Chat message' else 'Member profile' end end as kind,r.reason,r.status,r.created_at from public.member_profile_reports r where r.reporter_id=(select auth.uid())
 union all select r.id,'Community post'::text,r.reason,r.status,r.created_at from public.reports r where r.reporter_id=(select auth.uid()) and r.target_type='post'
 ) x where (select auth.uid()) is not null order by x.created_at desc,x.id desc limit 21 offset greatest(coalesce(p_offset,0),0)
$$;

create function wired_profile_moderation.flag_center(p_community uuid,p_status text,p_category text,p_days integer,p_offset integer)
returns table(report_id uuid,source text,kind text,subject_id uuid,community_id uuid,target_id text,reason text,excerpt text,has_screenshot boolean,created_at timestamptz,report_status text)
language sql stable security definer set search_path=''
as $$
 select x.id,x.src,x.kind,x.subject_id,x.cid,x.target_id,x.reason,x.excerpt,x.has_screenshot,x.created_at,x.status
 from (
 select r.id,'member_profile_reports'::text as src,coalesce(r.target_kind,case when r.message_id is not null then 'chat_message' else 'member_profile' end) as kind,r.member_id as subject_id,r.community_id as cid,coalesce(r.target_id::text,r.message_id::text,r.member_id::text) as target_id,r.reason,r.message_excerpt as excerpt,r.has_screenshot,r.created_at,r.status
 from public.member_profile_reports r
 where r.member_id<>auth.uid() and ((p_community is null and r.scope='app') or (r.scope='community' and r.community_id=p_community)) and wired_profile_moderation.can_review(r.scope,r.community_id)
 union all
 select r.id,'reports','community_post',r.reported_author_id,r.reported_community_id,r.target_id,r.reason,left(coalesce(p.title,''),300),r.has_screenshot,r.created_at,r.status
 from public.reports r left join public.posts p on p.id::text=r.target_id
 where r.target_type='post' and r.reported_author_id is distinct from auth.uid() and ((p_community is null and r.app_review_only and public.is_wired_staff()) or (p_community=r.reported_community_id and not r.app_review_only and wired_profile_moderation.can_review('community',p_community)))
 ) x where auth.uid() is not null and x.status=p_status
 and (coalesce(p_category,'')='' or split_part(x.reason,chr(10)||chr(10),1)=p_category)
 and (coalesce(p_days,0)<=0 or x.created_at>=now()-make_interval(days=>least(p_days,365)))
 order by x.created_at desc,x.id desc limit 21 offset greatest(coalesce(p_offset,0),0)
$$;
revoke all on function wired_profile_moderation.flag_center(uuid,text,text,integer,integer) from public,anon;
grant execute on function wired_profile_moderation.flag_center(uuid,text,text,integer,integer) to authenticated;
create function public.wired_flag_center(p_community uuid,p_status text,p_category text,p_days integer,p_offset integer)
returns table(report_id uuid,source text,kind text,subject_id uuid,community_id uuid,target_id text,reason text,excerpt text,has_screenshot boolean,created_at timestamptz,report_status text)
language sql stable security invoker set search_path='' as $$select * from wired_profile_moderation.flag_center(p_community,p_status,p_category,p_days,p_offset)$$;
revoke all on function public.wired_flag_center(uuid,text,text,integer,integer) from public,anon;
grant execute on function public.wired_flag_center(uuid,text,text,integer,integer) to authenticated;

alter table public.global_notifications drop constraint global_notifications_notification_type_check;
alter table public.global_notifications add constraint global_notifications_notification_type_check check(notification_type in ('profile_comment','new_follower','global_chat_request','global_chat_leave','global_chat_message','global_relationship','global_gift','global_duel','global_yokai_adoption','report_resolved'));
create function wired_profile_moderation.notify_report_resolved() returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if old.status='open' and new.status='resolved' and auth.uid() is not null and auth.uid()<>new.reporter_id then
 insert into public.global_notifications(recipient_id,actor_id,notification_type,details)
 values(new.reporter_id,auth.uid(),'report_resolved','Your report has been reviewed and resolved.');
 end if;
 return new;
end;
$$;
revoke all on function wired_profile_moderation.notify_report_resolved() from public,anon,authenticated;
create trigger notify_member_flag_resolved after update of status on public.member_profile_reports for each row execute function wired_profile_moderation.notify_report_resolved();
create trigger notify_post_flag_resolved after update of status on public.reports for each row execute function wired_profile_moderation.notify_report_resolved();