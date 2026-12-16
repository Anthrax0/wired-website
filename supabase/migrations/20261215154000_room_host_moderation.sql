-- Room-specific permanent kicks. Keep this table out of the Data API.
create table if not exists wired_private.member_room_bans (
 thread_id uuid not null references public.threads(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 banned_by uuid references public.profiles(id) on delete set null,
 banned_at timestamptz not null default now(),
 primary key(thread_id,user_id)
);
alter table wired_private.member_room_bans enable row level security;
revoke all on wired_private.member_room_bans from public,anon,authenticated;

-- A single database guard covers directory joins, invitation RPCs and service-role
-- membership writes. The transaction lock serializes each membership with kicks.
create or replace function wired_private.prevent_banned_room_reentry()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.threads t where t.id=new.thread_id and t.kind='group' and t.room_name is not null) then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.thread_id::text||':'||new.user_id::text,81642));
 if exists(select 1 from wired_private.member_room_bans b where b.thread_id=new.thread_id and b.user_id=new.user_id) then
  raise exception 'You have been permanently removed from this chat room.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function wired_private.prevent_banned_room_reentry() from public,anon,authenticated;
drop trigger if exists wired_permanent_room_kick_guard on public.thread_members;
create trigger wired_permanent_room_kick_guard before insert or update of thread_id,user_id,hidden_at on public.thread_members for each row execute function wired_private.prevent_banned_room_reentry();

-- Leaving or hiding a membership drops its role grant. Rejoining starts as a member.
create or replace function wired_private.revoke_departed_room_cohost()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or new.hidden_at is not null or (old.thread_id,old.user_id) is distinct from (new.thread_id,new.user_id) then
  delete from wired_private.member_room_cohosts where thread_id=old.thread_id and user_id=old.user_id;
 end if;
 return null;
end $$;
revoke all on function wired_private.revoke_departed_room_cohost() from public,anon,authenticated;
drop trigger if exists wired_revoke_departed_room_cohost on public.thread_members;
create trigger wired_revoke_departed_room_cohost
 after delete or update of thread_id,user_id,hidden_at on public.thread_members
 for each row execute function wired_private.revoke_departed_room_cohost();

CREATE OR REPLACE FUNCTION public.can_manage_chat_room_appearance(p_thread_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select public.can_view_chat_room_appearance(p_thread_id) and exists (
  select 1 from public.threads t
  where t.id=p_thread_id and not t.direct_archived and (
   (t.kind='group' and (t.created_by=auth.uid() or (t.room_name is not null and exists(select 1 from wired_private.member_room_cohosts c join public.thread_members m on m.thread_id=c.thread_id and m.user_id=c.user_id where c.thread_id=t.id and c.user_id=auth.uid() and m.hidden_at is null))))
   or (t.kind='community' and exists (
    select 1 from public.community_members m where m.community_id=t.community_id
      and m.user_id=auth.uid() and m.role in ('owner','mod')
   ))
  )
 );
$function$;
CREATE OR REPLACE FUNCTION wired_private.member_room_management(p_thread_id uuid, p_action text, p_target uuid, p_guidelines text, p_announcement text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); room public.threads%rowtype; is_host boolean; is_cohost boolean;
begin
 select * into room from public.threads where id=p_thread_id and kind='group' and room_name is not null and not direct_archived for no key update;
 if not found or actor is null or not public.can_view_chat_room_appearance(p_thread_id) or not exists(select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=actor and m.hidden_at is null) then raise exception 'Chat room unavailable' using errcode='42501'; end if;
 is_host:=room.created_by=actor;
 is_cohost:=exists(select 1 from wired_private.member_room_cohosts c where c.thread_id=p_thread_id and c.user_id=actor);
 if p_action='settings' then
  if not (is_host or is_cohost) then raise exception 'Host or co-host required' using errcode='42501'; end if;
  insert into wired_private.member_room_settings(thread_id,guidelines,announcement) values(p_thread_id,btrim(coalesce(p_guidelines,'')),btrim(coalesce(p_announcement,'')))
  on conflict(thread_id) do update set guidelines=excluded.guidelines,announcement=excluded.announcement;
 elsif p_action in ('kick','kick_permanent') then
  if not (is_host or is_cohost) then raise exception 'Host or co-host required' using errcode='42501'; end if;
  if p_target is null or p_target=actor or p_target=room.created_by then raise exception 'You cannot remove yourself or the host' using errcode='42501'; end if;
  if not is_host and exists(select 1 from wired_private.member_room_cohosts c where c.thread_id=p_thread_id and c.user_id=p_target) then raise exception 'Only the host can remove another co-host' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_thread_id::text||':'||p_target::text, 81642));
  if not exists(select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=p_target) then raise exception 'Member is no longer in this room'; end if;
  if p_action='kick_permanent' then
   insert into wired_private.member_room_bans(thread_id,user_id,banned_by) values(p_thread_id,p_target,actor) on conflict(thread_id,user_id) do nothing;
  end if;
  delete from wired_private.member_room_cohosts where thread_id=p_thread_id and user_id=p_target;
  delete from public.thread_members where thread_id=p_thread_id and user_id=p_target;
 elsif p_action='unban' then
  if not is_host then raise exception 'Only the host can restore room access' using errcode='42501'; end if;
  if p_target is null then raise exception 'Choose a banned member'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_thread_id::text||':'||p_target::text, 81642));
  delete from wired_private.member_room_bans where thread_id=p_thread_id and user_id=p_target;
 elsif p_action in ('appoint','remove','transfer') then
  if not is_host then raise exception 'Only the host can change room roles' using errcode='42501'; end if;
  if p_target is null or p_target=actor then raise exception 'Choose another member'; end if;
  if p_action='remove' then
   delete from wired_private.member_room_cohosts where thread_id=p_thread_id and user_id=p_target;
  else
   if not exists(select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=p_target and m.hidden_at is null) or (room.community_id is not null and not private.wired_active_community_member(room.community_id,p_target)) or not public.wired_can_interact_with(p_target) then raise exception 'Choose an active eligible room member'; end if;
   if p_action='appoint' then
    if (select count(*) from wired_private.member_room_cohosts where thread_id=p_thread_id)>=10 and not exists(select 1 from wired_private.member_room_cohosts where thread_id=p_thread_id and user_id=p_target) then raise exception 'Up to 10 co-hosts allowed'; end if;
    insert into wired_private.member_room_cohosts(thread_id,user_id) values(p_thread_id,p_target) on conflict do nothing;
   else
    update public.threads set created_by=p_target where id=p_thread_id;
    delete from wired_private.member_room_cohosts where thread_id=p_thread_id and user_id in (p_target,actor);
    room.created_by:=p_target;is_host:=false;is_cohost:=false;
   end if;
  end if;
 elsif p_action is distinct from 'get' then raise exception 'Invalid room action'; end if;
 return jsonb_build_object('host_id',room.created_by,'is_host',is_host,'is_cohost',is_cohost,
 'guidelines',coalesce((select guidelines from wired_private.member_room_settings where thread_id=p_thread_id),''),
 'announcement',coalesce((select announcement from wired_private.member_room_settings where thread_id=p_thread_id),''),
 'banned_members',case when is_host then (select coalesce(jsonb_agg(jsonb_build_object('id',b.user_id,'name',p.username) order by p.username),'[]'::jsonb) from wired_private.member_room_bans b join public.profiles p on p.id=b.user_id where b.thread_id=p_thread_id) else '[]'::jsonb end,
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(cp.nickname,''),p.username),'role',case when m.user_id=room.created_by then 'Host' when c.user_id is not null then 'Co-host' else 'Member' end) order by (m.user_id=room.created_by) desc,(c.user_id is not null) desc,lower(coalesce(nullif(cp.nickname,''),p.username)),m.user_id),'[]'::jsonb)
 from public.thread_members m join public.profiles p on p.id=m.user_id left join public.community_profiles cp on cp.user_id=m.user_id and cp.community_id=room.community_id left join wired_private.member_room_cohosts c on c.thread_id=m.thread_id and c.user_id=m.user_id
 where m.thread_id=p_thread_id and m.hidden_at is null and (room.community_id is null or private.wired_active_community_member(room.community_id,m.user_id)) and public.wired_can_interact_with(m.user_id)));
end; $function$;
CREATE OR REPLACE FUNCTION public.join_member_chat_room(p_thread_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); room public.threads%rowtype;
begin
 select * into room from public.threads where id=p_thread_id and room_listed for no key update;
 if not found or not private.can_discover_member_chat_room(room.community_id,room.created_by) or wired_profile_moderation.public_room_restricted(room.id,'hidden') then
  raise exception 'This room is unavailable.' using errcode='42501';
 end if;
 if not exists (select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=actor)
  and (select count(*) from public.thread_members m where m.thread_id=p_thread_id)>=999 then
  raise exception 'This room is full.';
 end if;
 insert into public.thread_members(thread_id,user_id,added_by) values(p_thread_id,actor,actor)
 on conflict(thread_id,user_id) do update set hidden_at=null;
 return p_thread_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.list_member_chat_rooms(p_scope uuid, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, room_name text, description text, cover_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select t.id,t.room_name,a.description,a.cover_path
 from public.threads t left join public.chat_room_appearance a on a.thread_id=t.id
 where t.room_listed and t.community_id is not distinct from p_scope
   and not exists(select 1 from wired_private.member_room_bans b where b.thread_id=t.id and b.user_id=auth.uid())
   and not wired_profile_moderation.public_room_restricted(t.id,'hidden')
   and private.can_discover_member_chat_room(t.community_id,t.created_by)
 order by t.created_at desc,t.id desc
 limit 21 offset greatest(0,coalesce(p_offset,0));
$function$;

-- Named member-created rooms use the room role as the authoritative shared-media co-host grant.
create or replace function private.wired_named_room(tid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.threads t where t.id=tid and t.kind='group' and t.room_name is not null and not t.direct_archived);
$$;
create or replace function private.wired_named_room_manager(tid uuid, uid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.threads t
 join public.thread_members m on m.thread_id=t.id and m.user_id=uid and m.hidden_at is null
 where t.id=tid and t.kind='group' and t.room_name is not null and not t.direct_archived
 and (t.community_id is null or private.wired_active_community_member(t.community_id,uid))
 and (t.created_by=uid or exists(select 1 from wired_private.member_room_cohosts c where c.thread_id=t.id and c.user_id=uid)));
$$;
create or replace function private.wired_effective_room_cohosts(tid uuid, session_host uuid, legacy uuid[])
returns uuid[] language sql stable security definer set search_path='' as $$
 select case when private.wired_named_room(tid) then
  array(select m.user_id from public.thread_members m where m.thread_id=tid and m.user_id is distinct from session_host
  and private.wired_named_room_manager(tid,m.user_id) and private.wired_watch_party_access(tid,m.user_id) order by m.user_id)
 else coalesce(legacy,'{}'::uuid[]) end;
$$;
create or replace function private.wired_can_control_shared_room(tid uuid, actor uuid, session_host uuid, legacy uuid[])
returns boolean language sql stable security definer set search_path='' as $$
 select case when private.wired_named_room(tid) then private.wired_named_room_manager(tid,actor)
 else coalesce(actor=session_host or actor=any(legacy),false) end;
$$;
revoke all on function private.wired_can_control_shared_room(uuid,uuid,uuid,uuid[]) from public,anon,authenticated;
revoke all on function private.wired_named_room(uuid),private.wired_named_room_manager(uuid,uuid),private.wired_effective_room_cohosts(uuid,uuid,uuid[]) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wired_watch_command(tid uuid, operation text, expected uuid, item uuid, media text, label text, at_seconds double precision, should_play boolean, direction integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  party public.wired_watch_parties%rowtype;
  selected public.wired_watch_party_queue%rowtype;
  neighbor record;
  operator boolean;
  ordering bigint;
begin
  if actor is null or not private.wired_watch_party_access(tid,actor) then
    raise exception 'Sign in to use Watch Party' using errcode = '42501';
  end if;
  -- Lock the target membership before the party so a concurrent departure can revoke the grant.
  if operation in ('appoint', 'transfer_host') then
    perform 1 from public.thread_members where thread_id = tid and user_id = item and hidden_at is null for share;
    if not found then raise exception 'Choose an active chat member'; end if;
  end if;
  -- Serialize party creation/reclamation for this thread.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wired-watch:' || tid::text, 0));
  select * into party from public.wired_watch_parties where thread_id = tid for update;
  if found and party.current_item is null and party.video_id is null and not party.playing
    and party.updated_at <= statement_timestamp() - interval '15 minutes'
    and not exists (select 1 from public.wired_watch_party_queue q where q.thread_id = tid) then
    if operation <> 'start' then return false; end if;
    if not private.wired_watch_party_access(tid, actor) then
      raise exception 'Watch Party unavailable' using errcode = '42501';
    end if;
    delete from public.wired_watch_parties where thread_id = tid;
    party := null;
  end if;
  if party.thread_id is null then
    if operation <> 'start' or not private.wired_watch_party_access(tid, actor) then
      raise exception 'Watch Party unavailable' using errcode = '42501';
    end if;
    if private.wired_named_room(tid) and not private.wired_named_room_manager(tid,actor) then
      raise exception 'Room host or co-host required to start Watch Party' using errcode='42501';
    end if;
    insert into public.wired_watch_parties (thread_id, host_id)
    values (tid, actor) returning * into party;
  end if;
  party.cohosts := private.wired_effective_room_cohosts(tid,party.host_id,party.cohosts);
  if private.wired_named_room(tid) and operation in ('appoint','revoke') then
    raise exception 'Manage co-hosts in Chat Room Management' using errcode='42501';
  end if;
  if private.wired_named_room(tid) and operation='transfer_host' and not private.wired_named_room_manager(tid,item) then
    raise exception 'Choose the room host or a co-host' using errcode='42501';
  end if;
  if not private.wired_watch_party_continues(tid, party.host_id, party.cohosts) then
    raise exception 'Watch Party unavailable' using errcode = '42501';
  end if;
  if operation in ('transfer_host','claim_host') then
    if not private.wired_watch_party_access(tid, actor) then raise exception 'Watch Party unavailable' using errcode = '42501'; end if;
    if operation = 'transfer_host' then
      if party.host_id <> actor or not private.wired_can_control_shared_room(tid,actor,party.host_id,party.cohosts) or item is null or item = actor or not private.wired_watch_party_access(tid,item) then raise exception 'Choose an eligible chat member as host' using errcode = '42501'; end if;
    else
      if not (actor = any(party.cohosts)) or (private.wired_can_control_shared_room(tid,party.host_id,party.host_id,party.cohosts) and exists (select 1 from public.thread_members m where m.thread_id=tid and m.user_id=party.host_id and m.hidden_at is null)) then raise exception 'Only a co-host can take over when the host is unavailable' using errcode = '42501'; end if;
      item := actor;
    end if;
    -- Preserve revision and timestamp: host changes must not reset playback.
    update public.wired_watch_parties set host_id=item, cohosts=array_remove(cohosts,item) where thread_id=tid;
    return true;
  end if;
  operator := private.wired_can_control_shared_room(tid,actor,party.host_id,party.cohosts);
  if (operation in ('appoint', 'revoke') and party.host_id <> actor) or (operation='end' and (not operator or (not private.wired_named_room(tid) and party.host_id<>actor))) then
    raise exception 'Only the original host can do that' using errcode = '42501';
  elsif operation not in ('add', 'appoint', 'revoke', 'end') and not operator then
    raise exception 'Host or co-host access required' using errcode = '42501';
  end if;

  if operation in ('playback', 'advance', 'select', 'remove', 'reorder', 'replace') and expected is distinct from party.revision then
    return false;
  end if;
  if operation = 'start' and party.current_item is not null then return false; end if;
  if operation in ('start', 'add', 'replace') then
    if media is null or media !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Invalid YouTube video'; end if;
    select coalesce(max(sort_order), 0) + 1 into ordering
    from public.wired_watch_party_queue where thread_id = tid;
    insert into public.wired_watch_party_queue (thread_id, added_by, video_id, title, sort_order)
    values (tid, actor, media, nullif(left(trim(label), 300), ''), ordering) returning * into selected;
    if operation = 'add' then return true; end if;
  elsif operation in ('select', 'remove', 'reorder') then
    select * into selected from public.wired_watch_party_queue where thread_id = tid and id = item;
    if not found then return false; end if;
  end if;

  case operation
    when 'end' then
      delete from public.wired_watch_parties where thread_id = tid;
      return true;
    when 'appoint' then
      if item = actor or not private.wired_watch_party_access(tid, item) then
        raise exception 'Choose an eligible chat member' using errcode = '42501';
      end if;
      update public.wired_watch_parties set cohosts = array_append(cohosts, item)
      where thread_id = tid and not (item = any(cohosts));
      return true;
    when 'revoke' then
      update public.wired_watch_parties set cohosts = array_remove(cohosts, item) where thread_id = tid;
      return true;
    when 'playback' then
      if party.current_item is null or at_seconds is null or should_play is null then return false; end if;
      update public.wired_watch_parties set playing = should_play,
        position_seconds = greatest(0, least(86400, at_seconds)), revision = gen_random_uuid()
      where thread_id = tid;
      return true;
    when 'reorder' then
      if item = party.current_item or direction is null or direction not in (-1, 1) then return false; end if;
      select q.id, q.sort_order into neighbor from public.wired_watch_party_queue q
      where q.thread_id = tid and q.id is distinct from party.current_item and
        ((direction = -1 and (q.sort_order, q.id) < (selected.sort_order, selected.id))
         or (direction = 1 and (q.sort_order, q.id) > (selected.sort_order, selected.id)))
      order by case when direction = -1 then q.sort_order end desc,
        case when direction = -1 then q.id end desc, q.sort_order, q.id limit 1;
      if not found then return false; end if;
      -- Existing installations can have tied sort orders. Renumber before swapping.
      with ranked as (
        select id, row_number() over (order by sort_order, id) position
        from public.wired_watch_party_queue where thread_id = tid
      )
      update public.wired_watch_party_queue q set sort_order = case
        when q.id = item then (select position from ranked where id = neighbor.id)
        when q.id = neighbor.id then (select position from ranked where id = item)
        else ranked.position end
      from ranked where q.id = ranked.id;
      return true;
    when 'remove' then
      if item is distinct from party.current_item then
        delete from public.wired_watch_party_queue where id = item;
        return true;
      end if;
    when 'advance' then
      if party.current_item is null then return false; end if;
    when 'replace' then
      delete from public.wired_watch_party_queue where id = party.current_item;
    when 'select' then
      if item is distinct from party.current_item then
        update public.wired_watch_party_queue set sort_order = (
          select min(q.sort_order) - 1 from public.wired_watch_party_queue q where q.thread_id = tid
        ) where id = item;
      end if;
    when 'start' then
      null;
    else
      raise exception 'Invalid Watch Party operation';
  end case;

  if operation in ('remove', 'advance') then
    delete from public.wired_watch_party_queue where id = party.current_item;
    select * into selected from public.wired_watch_party_queue
    where thread_id = tid order by sort_order, id limit 1;
  end if;
  update public.wired_watch_parties set current_item = selected.id, video_id = selected.video_id,
    position_seconds = 0, playing = selected.id is not null and operation <> 'start',
    revision = gen_random_uuid()
  where thread_id = tid;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION private.wired_watch_snapshot(tid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select to_jsonb(p) || jsonb_build_object(
    'cohosts',private.wired_effective_room_cohosts(tid,p.host_id,p.cohosts),
    'role_managed',private.wired_named_room(tid),
    'can_control',private.wired_can_control_shared_room(tid,auth.uid(),p.host_id,p.cohosts),
    'queue', coalesce((
      select jsonb_agg(to_jsonb(q) || jsonb_build_object(
        'votes', (select count(*) from private.wired_watch_queue_votes v where v.queue_id=q.id and private.wired_watch_party_access(tid,v.member_id)),
        'voted', exists(select 1 from private.wired_watch_queue_votes v where v.queue_id=q.id and v.member_id=auth.uid())
      ) order by (q.id = p.current_item) desc, q.sort_order, q.id)
      from public.wired_watch_party_queue q where q.thread_id = tid
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', u.username) order by u.username, m.user_id)
      from public.thread_members m join public.profiles u on u.id = m.user_id
      where m.thread_id = tid and
        (m.user_id = p.host_id or (p.host_id = auth.uid() or m.user_id = any(private.wired_effective_room_cohosts(tid,p.host_id,p.cohosts)))
         and private.wired_watch_party_access(tid, m.user_id))
    ), '[]'::jsonb),
    'host_active', private.wired_can_control_shared_room(tid,p.host_id,p.host_id,p.cohosts) and exists(select 1 from public.thread_members hm where hm.thread_id=tid and hm.user_id=p.host_id and hm.hidden_at is null),
    'server_time', statement_timestamp()
  )
  from public.wired_watch_parties p
  where p.thread_id = tid and private.wired_watch_party_access(tid,auth.uid()) and private.wired_watch_party_continues(tid,p.host_id,private.wired_effective_room_cohosts(tid,p.host_id,p.cohosts))
    and not (p.current_item is null and p.video_id is null and not p.playing
      and p.updated_at <= statement_timestamp() - interval '15 minutes'
      and not exists (select 1 from public.wired_watch_party_queue q where q.thread_id = tid));
$function$;

CREATE OR REPLACE FUNCTION public.wired_hyperbeam_room(tid uuid, uid uuid, action text, lease uuid DEFAULT NULL::uuid, provider_id uuid DEFAULT NULL::uuid, provider_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  room private.wired_hyperbeam_rooms;
  members jsonb;
  current_time_at timestamptz := clock_timestamp();
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  if not private.wired_watch_party_access(tid, uid) then
    return jsonb_build_object('state', 'forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wired-hyperbeam-room:' || tid, 0));
  select * into room from private.wired_hyperbeam_rooms where thread_id = tid;
  if room.setup_private and room.expires_at > current_time_at and room.host_id is distinct from uid
     and action <> 'discard_ended' then
    return jsonb_build_object('state', 'private');
  end if;
  if action = 'share' then
    if room.host_id is distinct from uid or room.session_id is distinct from provider_id
       or not private.wired_can_control_shared_room(tid,uid,room.host_id,room.cohosts)
       or room.expires_at <= current_time_at or room.embed_url is null then
      return jsonb_build_object('state', 'forbidden');
    end if;
    update private.wired_hyperbeam_rooms set setup_private = false
      where thread_id = tid returning * into room;
  end if;
  if action = 'discard_ended' then
    if room.session_id = provider_id then
      delete from private.wired_hyperbeam_rooms where thread_id = tid and session_id = provider_id;
    end if;
    return jsonb_build_object('state', 'checked');
  end if;
  if action in ('appoint','revoke') and private.wired_named_room(tid) then
    return jsonb_build_object('state','forbidden');
  end if;
  if not room.setup_private then room.cohosts := private.wired_effective_room_cohosts(tid,room.host_id,room.cohosts); end if;
  if action in ('appoint', 'revoke') then
    if room.host_id is distinct from uid or room.session_id is distinct from provider_id
       or room.expires_at <= current_time_at or room.embed_url is null or room.setup_private then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if lease is null or lease = uid or (action = 'appoint' and not private.wired_watch_party_access(tid, lease)) then
      return jsonb_build_object('state', 'invalid_member');
    end if;
    update private.wired_hyperbeam_rooms
      set cohosts = case when action = 'appoint' then array_append(array_remove(room.cohosts, lease), lease)
                        else array_remove(room.cohosts, lease) end
      where thread_id = tid returning * into room;
  end if;
  if action in ('navigate', 'navigate_private') then
    if room.setup_private is distinct from (action = 'navigate_private') or room.expires_at <= current_time_at or room.embed_url is null
       or not private.wired_watch_party_continues(tid, room.host_id, room.cohosts)
       or not (case when room.setup_private then room.host_id=uid
         else private.wired_can_control_shared_room(tid,uid,room.host_id,room.cohosts) end) then
      return jsonb_build_object('state', 'unavailable');
    end if;
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'admin_token', room.provider_admin_token);
  end if;
  if action in ('publish', 'release') then
    if room.host_id is distinct from uid or room.claim is distinct from lease
       or room.expires_at <= current_time_at or room.session_id is not null then
      return jsonb_build_object('state', 'expired');
    end if;
    if action = 'release' then
      delete from private.wired_hyperbeam_rooms where thread_id = tid;
      return jsonb_build_object('state', 'empty');
    end if;
    update private.wired_hyperbeam_rooms
      set session_id = provider_id,
          embed_url = case when left(provider_url, 1) = '{' then provider_url::jsonb->>'url' else provider_url end,
          provider_admin_token = case when left(provider_url, 1) = '{' then provider_url::jsonb->>'admin_token' end,
          expires_at = case when left(provider_url, 1) = '{'
            and (provider_url::jsonb->>'no_deadline') = 'true' then 'infinity'::timestamptz
            else current_time_at + interval '19 minutes 30 seconds' end
      where thread_id = tid returning * into room;
    if isfinite(room.expires_at) then
      update private.wired_hyperbeam_limits set next_start = room.expires_at where user_id = uid;
    end if;
  end if;
  if room.expires_at > current_time_at then
    if not room.setup_private then room.cohosts := private.wired_effective_room_cohosts(tid,room.host_id,room.cohosts); end if;
    if not private.wired_watch_party_continues(tid, room.host_id, room.cohosts) then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if room.embed_url is null then return jsonb_build_object('state', 'starting'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name',
        coalesce(nullif(p.display_name,''), nullif(p.username,''), 'Chat member'),
        'role', case when m.user_id = room.host_id then 'host' when m.user_id = any(room.cohosts) then 'cohost' else 'member' end)
        order by (m.user_id = room.host_id) desc, coalesce(nullif(p.display_name,''), p.username), m.user_id), '[]'::jsonb)
      into members
      from public.thread_members m left join public.profiles p on p.id = m.user_id
      where m.thread_id = tid and private.wired_watch_party_access(tid, m.user_id)
        and (uid = room.host_id or m.user_id = room.host_id or m.user_id = any(room.cohosts));
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'session_id', room.session_id,
      'expires_at', case when isfinite(room.expires_at) then room.expires_at end,
      'can_manage', uid = room.host_id,
      'can_control', case when room.setup_private then uid=room.host_id
        else private.wired_can_control_shared_room(tid,uid,room.host_id,room.cohosts) end,
      'can_share', uid=room.host_id and private.wired_can_control_shared_room(tid,uid,room.host_id,room.cohosts),
      'role_managed',private.wired_named_room(tid), 'setup_private', room.setup_private, 'members', members);
  end if;
  if action <> 'start' then return jsonb_build_object('state', 'empty'); end if;
  insert into private.wired_hyperbeam_limits (user_id, next_start)
    values (uid, current_time_at + interval '45 seconds')
    on conflict (user_id) do update set next_start = excluded.next_start
      where wired_hyperbeam_limits.next_start <= current_time_at;
  if not found then return jsonb_build_object('state', 'limited'); end if;
  insert into private.wired_hyperbeam_rooms (thread_id, host_id, claim, expires_at)
    values (tid, uid, gen_random_uuid(), current_time_at + interval '40 seconds')
    on conflict (thread_id) do update set host_id = excluded.host_id, claim = excluded.claim,
      expires_at = excluded.expires_at, session_id = null, embed_url = null, provider_admin_token = null, cohosts = '{}'::uuid[], setup_private = true
    returning * into room;
  return jsonb_build_object('state', 'claimed', 'lease', room.claim);
end;
$function$;

CREATE OR REPLACE FUNCTION private.wired_set_public_watch_title(p_thread uuid, p_session uuid, p_title text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or p_session is null or length(coalesce(p_title,''))>120 then raise exception 'Invalid watch title'; end if;
 update private.wired_hyperbeam_rooms h set public_media_title=nullif(btrim(p_title),''),public_title_session=p_session
 where h.thread_id=p_thread and h.session_id=p_session and h.setup_private is false and h.expires_at>statement_timestamp()
 and private.wired_can_control_shared_room(p_thread,auth.uid(),h.host_id,h.cohosts)
 and private.wired_watch_party_access(p_thread,auth.uid())
 and exists(select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=auth.uid() and m.hidden_at is null)
 and exists(select 1 from public.threads t where t.id=p_thread and t.kind='group' and t.community_id is null and t.room_listed and not coalesce(t.direct_archived,false) and not wired_profile_moderation.public_room_restricted(t.id,'hidden'));
 if not found then raise exception 'Only a current public party host or co-host can set its title' using errcode='42501'; end if;
end; $function$;

CREATE OR REPLACE FUNCTION private.wired_set_public_watch_preview(p_thread uuid, p_session uuid, p_image text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or p_session is null or (p_image is not null and (length(p_image)>48000 or p_image !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]*={0,2}$')) then raise exception 'Invalid watch preview'; end if;
 update private.wired_hyperbeam_rooms h set public_preview_image=p_image,public_preview_session=p_session
 where h.thread_id=p_thread and h.session_id=p_session and h.setup_private is false and h.expires_at>statement_timestamp()
 and private.wired_can_control_shared_room(p_thread,auth.uid(),h.host_id,h.cohosts)
 and private.wired_watch_party_access(p_thread,auth.uid())
 and exists(select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=auth.uid() and m.hidden_at is null)
 and exists(select 1 from public.threads t where t.id=p_thread and t.kind='group' and t.community_id is null and t.room_listed and not coalesce(t.direct_archived,false) and not wired_profile_moderation.public_room_restricted(t.id,'hidden'));
 if not found then raise exception 'Only a current public party host or co-host can publish its preview' using errcode='42501'; end if;
end; $function$;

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
  or (room.mode='live' and not private.wired_can_control_shared_room(p_thread,room.host_id,room.host_id,'{}'::uuid[]))
  or not exists(select 1 from wired_profile_moderation.chat_media_members m
   where m.room_id=room.id and m.user_id=room.host_id and m.seen_at>now()-interval '60 seconds')
 ) then
  delete from wired_profile_moderation.chat_media_rooms where id=room.id;
  room.id:=null;
 end if;
 if p_action='start' then
  if private.wired_named_room(p_thread) and not private.wired_named_room_manager(p_thread,actor) then
   raise exception 'Room host or co-host required to start a live room.' using errcode='42501';
  end if;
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
 if p_action='end' then
  if not private.wired_can_control_shared_room(p_thread,actor,room.host_id,'{}'::uuid[]) then raise exception 'Room host or co-host required' using errcode='42501'; end if;
  delete from wired_profile_moderation.chat_media_rooms where id=room.id;
  return null;
 end if;
 if p_action='status' then
  return jsonb_build_object('id',room.id,'mode',room.mode,'host',room.host_id,'can_moderate',private.wired_can_control_shared_room(p_thread,actor,room.host_id,'{}'::uuid[]));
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
  return jsonb_build_object('connection',connection.id,'mode',room.mode,'host',room.host_id,'can_moderate',private.wired_can_control_shared_room(p_thread,actor,room.host_id,'{}'::uuid[]));
 end if;
 select * into connection from wired_profile_moderation.chat_media_members m
 where m.id=p_connection and m.room_id=room.id and m.user_id=actor
   and m.seen_at>now()-interval '60 seconds';
 if not found then return null; end if;
 if p_action='leave' then
  if room.host_id=actor then
   if room.mode='voice' and private.wired_named_room(p_thread)
      and not private.wired_named_room_manager(p_thread,actor) then
    -- Voice is a peer mesh. A demoted session starter can leave without ending it for other members.
    update wired_profile_moderation.chat_media_rooms r set host_id=next_member.user_id
    from (
     select m.user_id from wired_profile_moderation.chat_media_members m
     where m.room_id=room.id and m.user_id<>actor and m.seen_at>now()-interval '60 seconds'
       and wired_profile_moderation.chat_media_access(p_thread,m.user_id)
     order by private.wired_named_room_manager(p_thread,m.user_id) desc,m.seen_at desc,m.user_id
     limit 1
    ) next_member where r.id=room.id;
    if found then
     delete from wired_profile_moderation.chat_media_members where id=connection.id;
     return null;
    end if;
   end if;
   delete from wired_profile_moderation.chat_media_rooms where id=room.id;
  else
   delete from wired_profile_moderation.chat_media_members where id=connection.id;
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
  'can_moderate',private.wired_can_control_shared_room(p_thread,actor,room.host_id,'{}'::uuid[]),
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
$function$;
