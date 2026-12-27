create or replace function private.wired_public_live_directory()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.room_name,x.thread_id),'[]'::jsonb)
 from (
  select t.id as thread_id,t.room_name,
   (select count(distinct m.user_id)::integer from wired_profile_moderation.chat_media_members m
    where m.room_id=r.id and m.user_id<>r.host_id and m.seen_at>statement_timestamp()-interval '60 seconds'
     and wired_profile_moderation.chat_media_access(t.id,m.user_id)) as viewer_count
  from public.threads t
  join wired_profile_moderation.chat_media_rooms r on r.thread_id=t.id
  where auth.uid() is not null and t.kind='group' and t.community_id is null
   and t.room_listed and t.room_name is not null and not coalesce(t.direct_archived,false)
   and private.can_discover_member_chat_room(null,t.created_by)
   and not wired_profile_moderation.public_room_restricted(t.id,'hidden')
   and not wired_profile_moderation.public_room_restricted(t.id,'paused')
   and r.mode='live' and r.expires_at>statement_timestamp()
   and wired_profile_moderation.chat_media_access(t.id,r.host_id)
   and (r.host_id=auth.uid() or public.wired_can_interact_with(r.host_id))
   and exists(select 1 from wired_profile_moderation.chat_media_members m
    where m.room_id=r.id and m.user_id=r.host_id and m.seen_at>statement_timestamp()-interval '60 seconds')
  order by t.room_name,t.id limit 30
 ) x;
$$;
revoke all on function private.wired_public_live_directory() from public,anon,authenticated;
grant execute on function private.wired_public_live_directory() to authenticated;
create or replace function public.wired_public_live_directory() returns jsonb language sql stable security invoker set search_path='' begin atomic select private.wired_public_live_directory(); end;
revoke all on function public.wired_public_live_directory() from public,anon,authenticated;
grant execute on function public.wired_public_live_directory() to authenticated;