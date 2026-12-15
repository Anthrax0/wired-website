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
