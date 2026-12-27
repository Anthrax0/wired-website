alter table wired_profile_moderation.chat_media_rooms drop constraint chat_media_rooms_mode_check;
alter table wired_profile_moderation.chat_media_rooms add constraint chat_media_rooms_mode_check check (mode in ('voice','live','panel'));
alter table wired_profile_moderation.chat_media_members add column panel_state text not null default 'viewer' check (panel_state in ('viewer','requested','approved')), add column panel_kind text check (panel_kind in ('audio','video'));
CREATE OR REPLACE FUNCTION wired_profile_moderation.chat_media_room(p_thread uuid, p_action text, p_mode text, p_connection uuid, p_peer uuid, p_kind text, p_payload jsonb, p_cursor bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid := auth.uid();
 room wired_profile_moderation.chat_media_rooms%rowtype;
 connection wired_profile_moderation.chat_media_members%rowtype;
 peer wired_profile_moderation.chat_media_members%rowtype;
begin
 if actor is null or not wired_profile_moderation.chat_media_access(p_thread,actor) then
  raise exception 'Active chat membership required.' using errcode='42501';
 end if;

 -- Serialize room changes with heartbeats and signaling in the same chat.
 perform 1 from public.threads where id=p_thread for update;
 select * into room from wired_profile_moderation.chat_media_rooms where thread_id=p_thread;
 if room.id is not null and (
  room.expires_at<=now() or not wired_profile_moderation.chat_media_access(p_thread,room.host_id)
  or not exists(select 1 from wired_profile_moderation.chat_media_members m
   where m.room_id=room.id and m.user_id=room.host_id and m.seen_at>now()-interval '60 seconds')
 ) then
  delete from wired_profile_moderation.chat_media_rooms where id=room.id;
  room.id:=null;
 end if;
 if p_action='start' then
  if room.id is not null then raise exception 'This chat already has a live room.'; end if;
  if p_mode is null or p_mode not in ('voice','live','panel') then raise exception 'Choose voice or livestream.'; end if;
  insert into wired_profile_moderation.chat_media_rooms(thread_id,host_id,mode)
  values(p_thread,actor,p_mode) returning * into room;
 elsif room.id is null then return null;
 end if;
 if not public.wired_can_interact_with(room.host_id) then
  if p_action='status' then return null; end if;
  raise exception 'This room is unavailable.' using errcode='42501';
 end if;
 if p_action='status' then
  return jsonb_build_object('id',room.id,'mode',room.mode,'host',room.host_id);
 end if;
 if p_action in ('start','join') then
  if p_action='join' and p_mode is distinct from room.mode then raise exception 'This room changed. Reopen it to join.'; end if;
  delete from wired_profile_moderation.chat_media_members m where m.room_id=room.id
   and (m.user_id=actor or (m.user_id<>room.host_id and
    (m.seen_at<=now()-interval '60 seconds' or not wired_profile_moderation.chat_media_access(p_thread,m.user_id))));
  if room.mode='voice' and exists(
   select 1 from wired_profile_moderation.chat_media_members m where m.room_id=room.id
    and not public.wired_can_interact_with(m.user_id)
  ) then raise exception 'This room is unavailable.' using errcode='42501'; end if;
  if (select count(*) from wired_profile_moderation.chat_media_members where room_id=room.id)
     >= (case when room.mode='voice' then 8 else 9 end) then
   raise exception 'This room is full.';
  end if;
  insert into wired_profile_moderation.chat_media_members(room_id,user_id,panel_state) values(room.id,actor,case when room.mode='panel' and actor=room.host_id then 'approved' else 'viewer' end)
  returning * into connection;
  return jsonb_build_object('connection',connection.id,'mode',room.mode,'host',room.host_id,'panel_state',connection.panel_state,'panel_kind',connection.panel_kind);
 end if;
 select * into connection from wired_profile_moderation.chat_media_members m
 where m.id=p_connection and m.room_id=room.id and m.user_id=actor
   and m.seen_at>now()-interval '60 seconds';
 if not found then return null; end if;
 if p_action='leave' then
  if room.host_id=actor then delete from wired_profile_moderation.chat_media_rooms where id=room.id;
  else delete from wired_profile_moderation.chat_media_members where id=connection.id;
  end if;
  return null;
 end if;
 if p_action in ('panel_request','panel_cancel','panel_approve','panel_decline','panel_remove') then
  if room.mode<>'panel' then raise exception 'Guest panels are available only in LIVE panel rooms.' using errcode='42501'; end if;
  if p_action='panel_request' then
   if actor=room.host_id or connection.panel_state='approved' or p_kind is null or p_kind not in ('audio','video') then raise exception 'Invalid guest request.'; end if;
   update wired_profile_moderation.chat_media_members set panel_state='requested',panel_kind=p_kind where id=connection.id;
  elsif p_action='panel_cancel' then
   if actor=room.host_id then raise exception 'The host must end the room.'; end if;
   update wired_profile_moderation.chat_media_members set panel_state='viewer',panel_kind=null where id=connection.id;
  else
   if actor<>room.host_id then raise exception 'Only the host can manage panel guests.' using errcode='42501'; end if;
   select * into peer from wired_profile_moderation.chat_media_members m where m.id=p_peer and m.room_id=room.id and m.user_id<>actor and m.seen_at>now()-interval '60 seconds' and wired_profile_moderation.chat_media_access(p_thread,m.user_id);
   if not found or not public.wired_can_interact_with(peer.user_id) then raise exception 'Guest is no longer available.'; end if;
   if p_action='panel_approve' then
    if peer.panel_state<>'requested' then raise exception 'Request is no longer pending.'; end if;
    update wired_profile_moderation.chat_media_members set panel_state='approved' where id=peer.id;
   else
    update wired_profile_moderation.chat_media_members set panel_state='viewer',panel_kind=null where id=peer.id;
   end if;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='signal' then
  select * into peer from wired_profile_moderation.chat_media_members m
  where m.id=p_peer and m.room_id=room.id and m.id<>connection.id and m.seen_at>now()-interval '60 seconds'
    and wired_profile_moderation.chat_media_access(p_thread,m.user_id);
  if not found or not public.wired_can_interact_with(peer.user_id)
    or (room.mode='live' and actor<>room.host_id and peer.user_id<>room.host_id)
    or (room.mode='panel' and connection.panel_state<>'approved' and peer.panel_state<>'approved') then return null; end if;
  if p_kind is null or p_kind not in ('offer','answer','ice') or jsonb_typeof(p_payload) is distinct from 'object'
    or octet_length(p_payload::text)>32768 then raise exception 'Invalid connection signal.'; end if;
  insert into wired_profile_moderation.chat_media_signals(sender,recipient,kind,payload) values(connection.id,peer.id,p_kind,p_payload);
  return null;
 end if;
 if p_action <> 'poll' or p_action is null then raise exception 'Unknown room action.'; end if;
 update wired_profile_moderation.chat_media_members set seen_at=now() where id=connection.id;
 delete from wired_profile_moderation.chat_media_signals where recipient=connection.id and id<=coalesce(p_cursor,0);
 return jsonb_build_object(
  'panel_state',connection.panel_state,'panel_kind',connection.panel_kind,
  'peers',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'user',m.user_id,'name',p.username,'panel_state',m.panel_state,'panel_kind',case when actor=room.host_id or m.panel_state='approved' then m.panel_kind else null end)),'[]')
   from wired_profile_moderation.chat_media_members m join public.profiles p on p.id=m.user_id
   where m.room_id=room.id and m.id<>connection.id and m.seen_at>now()-interval '60 seconds'
     and wired_profile_moderation.chat_media_access(p_thread,m.user_id) and public.wired_can_interact_with(m.user_id)),
  'signals',(select coalesce(jsonb_agg(to_jsonb(item) order by item.id),'[]') from (
   select s.id,s.sender,s.kind,s.payload from wired_profile_moderation.chat_media_signals s
    join wired_profile_moderation.chat_media_members m on m.id=s.sender
    where s.recipient=connection.id and s.id>coalesce(p_cursor,0)
      and m.seen_at>now()-interval '60 seconds' and wired_profile_moderation.chat_media_access(p_thread,m.user_id)
      and public.wired_can_interact_with(m.user_id)
      and (room.mode<>'panel' or connection.panel_state='approved' or m.panel_state='approved')
    order by s.id limit 100
  ) item)
 );
end;
$function$;
CREATE OR REPLACE FUNCTION private.wired_public_live_directory()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.room_name,x.thread_id),'[]'::jsonb)
 from (
  select t.id as thread_id,t.room_name,r.mode,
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
   and r.mode in ('live','panel') and r.expires_at>statement_timestamp()
   and wired_profile_moderation.chat_media_access(t.id,r.host_id)
   and (r.host_id=auth.uid() or public.wired_can_interact_with(r.host_id))
   and exists(select 1 from wired_profile_moderation.chat_media_members m
    where m.room_id=r.id and m.user_id=r.host_id and m.seen_at>statement_timestamp()-interval '60 seconds')
  order by t.room_name,t.id limit 30
 ) x;
$function$;