create table wired_profile_moderation.chat_media_rooms (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null unique references public.threads(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('voice','live')),
  expires_at timestamptz not null default now()+interval '2 hours'
);
create table wired_profile_moderation.chat_media_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references wired_profile_moderation.chat_media_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  unique(room_id,user_id)
);
create table wired_profile_moderation.chat_media_signals (
  id bigint generated always as identity primary key,
  sender uuid not null references wired_profile_moderation.chat_media_members(id) on delete cascade,
  recipient uuid not null references wired_profile_moderation.chat_media_members(id) on delete cascade,
  kind text not null check (kind in ('offer','answer','ice')),
  payload jsonb not null
);
create index chat_media_signals_inbox on wired_profile_moderation.chat_media_signals(recipient,id);

alter table wired_profile_moderation.chat_media_rooms enable row level security;
alter table wired_profile_moderation.chat_media_members enable row level security;
alter table wired_profile_moderation.chat_media_signals enable row level security;
revoke all on wired_profile_moderation.chat_media_rooms,wired_profile_moderation.chat_media_members,
  wired_profile_moderation.chat_media_signals from public,anon,authenticated;

create function wired_profile_moderation.chat_media_access(p_thread uuid,p_user uuid)
returns boolean language sql stable set search_path=''
as $$
 select exists(
  select 1 from public.threads t join public.thread_members m on m.thread_id=t.id
  where t.id=p_thread and m.user_id=p_user and m.hidden_at is null
   and t.kind in ('group','community') and not coalesce(t.direct_archived,false)
   and (t.community_id is null or private.wired_active_community_member(t.community_id,p_user))
 );
$$;
revoke all on function wired_profile_moderation.chat_media_access(uuid,uuid) from public,anon,authenticated;

create function wired_profile_moderation.chat_media_room(
 p_thread uuid,p_action text,p_mode text,p_connection uuid,p_peer uuid,p_kind text,p_payload jsonb,p_cursor bigint
)
returns jsonb language plpgsql security definer set search_path=''
as $$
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
  if p_mode is null or p_mode not in ('voice','live') then raise exception 'Choose voice or livestream.'; end if;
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
  insert into wired_profile_moderation.chat_media_members(room_id,user_id) values(room.id,actor)
  returning * into connection;
  return jsonb_build_object('connection',connection.id,'mode',room.mode,'host',room.host_id);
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
 if p_action='signal' then
  select * into peer from wired_profile_moderation.chat_media_members m
  where m.id=p_peer and m.room_id=room.id and m.id<>connection.id and m.seen_at>now()-interval '60 seconds'
    and wired_profile_moderation.chat_media_access(p_thread,m.user_id);
  if not found or not public.wired_can_interact_with(peer.user_id)
    or (room.mode='live' and actor<>room.host_id and peer.user_id<>room.host_id) then return null; end if;
  if p_kind is null or p_kind not in ('offer','answer','ice') or jsonb_typeof(p_payload) is distinct from 'object'
    or octet_length(p_payload::text)>32768 then raise exception 'Invalid connection signal.'; end if;
  insert into wired_profile_moderation.chat_media_signals(sender,recipient,kind,payload) values(connection.id,peer.id,p_kind,p_payload);
  return null;
 end if;
 if p_action <> 'poll' or p_action is null then raise exception 'Unknown room action.'; end if;
 update wired_profile_moderation.chat_media_members set seen_at=now() where id=connection.id;
 delete from wired_profile_moderation.chat_media_signals where recipient=connection.id and id<=coalesce(p_cursor,0);
 return jsonb_build_object(
  'peers',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'user',m.user_id,'name',p.username)),'[]')
   from wired_profile_moderation.chat_media_members m join public.profiles p on p.id=m.user_id
   where m.room_id=room.id and m.id<>connection.id and m.seen_at>now()-interval '60 seconds'
     and wired_profile_moderation.chat_media_access(p_thread,m.user_id) and public.wired_can_interact_with(m.user_id)),
  'signals',(select coalesce(jsonb_agg(to_jsonb(item) order by item.id),'[]') from (
   select s.id,s.sender,s.kind,s.payload from wired_profile_moderation.chat_media_signals s
    join wired_profile_moderation.chat_media_members m on m.id=s.sender
    where s.recipient=connection.id and s.id>coalesce(p_cursor,0)
      and m.seen_at>now()-interval '60 seconds' and wired_profile_moderation.chat_media_access(p_thread,m.user_id)
      and public.wired_can_interact_with(m.user_id)
    order by s.id limit 100
  ) item)
 );
end;
$$;

create function public.chat_media_room(
 p_thread uuid,p_action text,p_mode text default null,p_connection uuid default null,
 p_peer uuid default null,p_kind text default null,p_payload jsonb default null,p_cursor bigint default 0
)
returns jsonb language sql security invoker set search_path=''
as $$ select wired_profile_moderation.chat_media_room(p_thread,p_action,p_mode,p_connection,p_peer,p_kind,p_payload,p_cursor); $$;
revoke all on function public.chat_media_room(uuid,text,text,uuid,uuid,text,jsonb,bigint) from public,anon;
revoke all on function wired_profile_moderation.chat_media_room(uuid,text,text,uuid,uuid,text,jsonb,bigint) from public,anon;
grant execute on function public.chat_media_room(uuid,text,text,uuid,uuid,text,jsonb,bigint) to authenticated;
grant execute on function wired_profile_moderation.chat_media_room(uuid,text,text,uuid,uuid,text,jsonb,bigint) to authenticated;
