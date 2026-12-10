alter table private.wired_hyperbeam_rooms add column if not exists public_preview_image text, add column if not exists public_preview_session uuid;
create or replace function private.wired_set_public_watch_preview(p_thread uuid,p_session uuid,p_image text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_session is null or (p_image is not null and (length(p_image)>48000 or p_image !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$')) then raise exception 'Invalid watch preview'; end if;
 update private.wired_hyperbeam_rooms h set public_preview_image=p_image,public_preview_session=p_session
 where h.thread_id=p_thread and h.session_id=p_session and h.setup_private is false and h.expires_at>statement_timestamp()
 and (h.host_id=auth.uid() or auth.uid()=any(h.cohosts))
 and exists(select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=auth.uid() and m.hidden_at is null)
 and exists(select 1 from public.threads t where t.id=p_thread and t.kind='group' and t.community_id is null and t.room_listed and not coalesce(t.direct_archived,false) and not wired_profile_moderation.public_room_restricted(t.id,'hidden'));
 if not found then raise exception 'Only a current public party host or co-host can publish its preview' using errcode='42501'; end if;
end; $$;
revoke all on function private.wired_set_public_watch_preview(uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.wired_set_public_watch_preview(uuid,uuid,text) to authenticated;
create or replace function public.wired_set_public_watch_preview(p_thread uuid,p_session uuid,p_image text) returns void language sql security invoker set search_path='' begin atomic select private.wired_set_public_watch_preview(p_thread,p_session,p_image); end;
revoke all on function public.wired_set_public_watch_preview(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wired_set_public_watch_preview(uuid,uuid,text) to authenticated;
CREATE OR REPLACE FUNCTION private.wired_public_watch_directory()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.room_name,x.thread_id,x.provider),'[]'::jsonb)
 from (
  select t.id as thread_id,t.room_name,p.provider,p.media_title,p.video_id,p.playing,p.preview_image,
  (select count(distinct xp.user_id)::integer from private.wired_member_xp xp join public.thread_members m on m.thread_id=t.id and m.user_id=xp.user_id and m.hidden_at is null where xp.source='watch' and xp.watch_key=p.watch_key and xp.watch_seen>=statement_timestamp()-interval '50 seconds') as viewer_count
  from public.threads t
  cross join lateral (
   select 'youtube'::text as provider,w.host_id,'youtube:'||t.id::text as watch_key,
   left(q.title,200) as media_title,w.video_id,w.playing,null::text as preview_image
   from public.wired_watch_parties w left join public.wired_watch_party_queue q on q.id=w.current_item and q.thread_id=w.thread_id where w.thread_id=t.id and w.current_item is not null and w.video_id is not null
   union all
   select 'hyperbeam',h.host_id,'hyperbeam:'||h.session_id::text,case when h.public_title_session=h.session_id then h.public_media_title end,null::text,null::boolean,case when h.public_preview_session=h.session_id then h.public_preview_image end
   from private.wired_hyperbeam_rooms h where h.thread_id=t.id and h.setup_private is false and h.expires_at>statement_timestamp() and h.embed_url is not null
  ) p
  where auth.uid() is not null and t.kind='group' and t.community_id is null and t.room_listed and t.room_name is not null and not coalesce(t.direct_archived,false)
  and private.can_discover_member_chat_room(null,t.created_by)
  and not wired_profile_moderation.public_room_restricted(t.id,'hidden')
  and (p.host_id=auth.uid() or public.wired_can_interact_with(p.host_id))
  and exists(select 1 from public.thread_members m where m.thread_id=t.id and m.user_id=p.host_id and m.hidden_at is null)
  and exists(select 1 from private.wired_member_xp xp join public.thread_members m on m.thread_id=t.id and m.user_id=xp.user_id and m.hidden_at is null where xp.source='watch' and xp.watch_key=p.watch_key and xp.watch_seen>=statement_timestamp()-interval '50 seconds')
  order by t.room_name,t.id,p.provider limit 30
 ) x;
$function$;
revoke all on function private.wired_public_watch_directory() from public,anon,authenticated;
grant execute on function private.wired_public_watch_directory() to authenticated;
CREATE OR REPLACE FUNCTION public.wired_public_watch_directory()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
BEGIN ATOMIC
 SELECT private.wired_public_watch_directory() AS wired_public_watch_directory;
END;
revoke all on function public.wired_public_watch_directory() from public,anon,authenticated;
grant execute on function public.wired_public_watch_directory() to authenticated;

