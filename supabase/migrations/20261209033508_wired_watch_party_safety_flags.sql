alter table public.member_profile_reports drop constraint member_profile_reports_target_kind_check;
alter table public.member_profile_reports add constraint member_profile_reports_target_kind_check check(target_kind in ('post_comment','profile_comment','community_profile_comment','chat_room','community','watch_youtube','watch_hyperbeam'));
CREATE OR REPLACE FUNCTION wired_profile_moderation.submit_extended_flag(p_kind text, p_id uuid, p_reason text, p_screenshot text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 when 'watch_youtube' then
  select p.host_id,t.community_id,concat('YouTube Watch Party; chat ',t.id,'; video ',p.video_id,'; queue item ',p.current_item,'; reported ',statement_timestamp()) into subject_id,cid,excerpt from public.wired_watch_parties p join public.threads t on t.id=p.thread_id where p.current_item=p_id and private.wired_watch_party_continues(t.id,p.host_id,p.cohosts) and private.wired_watch_party_access(t.id,actor);
 when 'watch_hyperbeam' then
  select p.host_id,t.community_id,concat('Shared browser Watch Party; chat ',t.id,'; session ',p.session_id,'; reported ',statement_timestamp()) into subject_id,cid,excerpt from private.wired_hyperbeam_rooms p join public.threads t on t.id=p.thread_id where p.session_id=p_id and p.expires_at>statement_timestamp() and not p.setup_private and private.wired_watch_party_continues(t.id,p.host_id,p.cohosts) and private.wired_watch_party_access(t.id,actor);
 when 'community' then
  select owner_id,id,name into subject_id,cid,excerpt from public.communities where id=p_id and (visibility='public' or discoverable or public.is_community_member(id));
 else raise exception 'Unsupported flag type.' using errcode='22023';
 end case;
 if p_kind in ('watch_youtube','watch_hyperbeam') then p_screenshot:=null; end if;
 if subject_id is null or subject_id=actor then raise exception 'Content unavailable to flag.' using errcode='42501';end if;
 if p_kind not in ('community','chat_room','watch_youtube','watch_hyperbeam') and (not public.wired_can_interact_with(subject_id) or (wall_owner is not null and not public.wired_can_interact_with(wall_owner))) then raise exception 'Content unavailable to flag.' using errcode='42501';end if;
 if cid is not null and p_kind<>'community' and not private.wired_active_community_member(cid,actor) then raise exception 'Community membership required.' using errcode='42501';end if;
 insert into public.member_profile_reports(reporter_id,member_id,community_id,scope,reason,screenshot_data,target_kind,target_id,message_excerpt)
 values(actor,subject_id,cid,case when cid is null or p_kind in ('community','chat_room','watch_youtube','watch_hyperbeam') then 'app' else 'community' end,p_reason,p_screenshot,p_kind,p_id,left(coalesce(excerpt,''),4000)) returning id into result;
 return result;
end;
$function$;
CREATE OR REPLACE FUNCTION wired_profile_moderation.my_submitted_reports(p_offset integer DEFAULT 0)
 RETURNS TABLE(report_id uuid, report_kind text, category text, report_status text, submitted_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select x.id,x.kind,split_part(x.reason,chr(10)||chr(10),1),case when x.status='resolved' then 'Resolved' else 'Pending review' end,x.created_at
 from (
 select r.id,case r.target_kind when 'post_comment' then 'Post comment' when 'profile_comment' then 'Profile comment' when 'community_profile_comment' then 'Community profile comment' when 'watch_youtube' then 'YouTube Watch Party' when 'watch_hyperbeam' then 'Shared browser Watch Party' when 'chat_room' then 'Chat room' when 'community' then 'Community' else case when r.message_id is not null then 'Chat message' else 'Member profile' end end as kind,r.reason,r.status,r.created_at from public.member_profile_reports r where r.reporter_id=(select auth.uid())
 union all select r.id,'Community post'::text,r.reason,r.status,r.created_at from public.reports r where r.reporter_id=(select auth.uid()) and r.target_type='post'
 ) x where (select auth.uid()) is not null order by x.created_at desc,x.id desc limit 21 offset greatest(coalesce(p_offset,0),0)
$function$;
