create function private.wired_chat_live_status(tids uuid[])
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('thread_id',t.id,'youtube',exists(
 select 1 from public.wired_watch_parties p where p.thread_id=t.id and p.current_item is not null and p.video_id is not null and private.wired_watch_party_continues(t.id,p.host_id,p.cohosts)),
 'hyperbeam',exists(select 1 from private.wired_hyperbeam_rooms r where r.thread_id=t.id and r.setup_private is false and r.expires_at>now() and r.embed_url is not null and private.wired_watch_party_continues(t.id,r.host_id,r.cohosts)),
 'room',(select r.mode from wired_profile_moderation.chat_media_rooms r where r.thread_id=t.id and r.expires_at>now()
 and wired_profile_moderation.chat_media_access(t.id,auth.uid()) and wired_profile_moderation.chat_media_access(t.id,r.host_id)
 and public.wired_can_interact_with(r.host_id)
 and exists(select 1 from wired_profile_moderation.chat_media_members m where m.room_id=r.id and m.user_id=r.host_id and m.seen_at>now()-interval '60 seconds')
 and (r.mode<>'voice' or not exists(select 1 from wired_profile_moderation.chat_media_members m where m.room_id=r.id and m.seen_at>now()-interval '60 seconds' and wired_profile_moderation.chat_media_access(t.id,m.user_id) and not public.wired_can_interact_with(m.user_id)))
 limit 1))), '[]'::jsonb)
 from public.threads t where auth.uid() is not null and t.id=any(tids[1:100]) and private.wired_watch_party_access(t.id,auth.uid());
$$;
revoke all on function private.wired_chat_live_status(uuid[]) from public,anon,authenticated;
grant execute on function private.wired_chat_live_status(uuid[]) to authenticated;
create function public.wired_chat_live_status(tids uuid[]) returns jsonb language sql stable security invoker set search_path='' begin atomic select private.wired_chat_live_status(tids); end;
revoke all on function public.wired_chat_live_status(uuid[]) from public,anon,authenticated;
grant execute on function public.wired_chat_live_status(uuid[]) to authenticated;