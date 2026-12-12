CREATE OR REPLACE FUNCTION private.wired_public_watch_directory()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.room_name,x.thread_id,x.provider),'[]'::jsonb)
 from (
  select t.id as thread_id,t.room_name,p.provider
  from public.threads t
  cross join lateral (
   select 'youtube'::text as provider,w.host_id,'youtube:'||t.id::text as watch_key
   from public.wired_watch_parties w where w.thread_id=t.id and w.current_item is not null and w.video_id is not null
   union all
   select 'hyperbeam',h.host_id,'hyperbeam:'||h.session_id::text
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