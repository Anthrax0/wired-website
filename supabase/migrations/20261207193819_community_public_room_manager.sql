alter table public.community_staff_permission_settings drop constraint community_staff_permission_settings_leader_disabled_check;
alter table public.community_staff_permission_settings add constraint community_staff_permission_settings_leader_disabled_check check (leader_disabled <@ array['feature','categories','wiki','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms']::text[] and array_position(leader_disabled,null) is null);
create table wired_profile_moderation.public_room_restrictions(
 thread_id uuid primary key references public.threads(id) on delete cascade,
 hidden boolean not null default false,
 paused boolean not null default false
);
alter table wired_profile_moderation.public_room_restrictions enable row level security;
revoke all on wired_profile_moderation.public_room_restrictions from public,anon,authenticated;
create function wired_profile_moderation.public_room_restricted(p_thread uuid,p_type text) returns boolean language sql stable security definer set search_path='' as $$
select coalesce((select case p_type when 'hidden' then hidden when 'paused' then paused else false end from wired_profile_moderation.public_room_restrictions where thread_id=p_thread),false);
$$;
revoke all on function wired_profile_moderation.public_room_restricted(uuid,text) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.list_member_chat_rooms(p_scope uuid, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, room_name text, description text, cover_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select t.id,t.room_name,a.description,a.cover_path
 from public.threads t left join public.chat_room_appearance a on a.thread_id=t.id
 where t.room_listed and t.community_id is not distinct from p_scope
   and not wired_profile_moderation.public_room_restricted(t.id,'hidden')
   and private.can_discover_member_chat_room(t.community_id,t.created_by)
 order by t.created_at desc,t.id desc
 limit 21 offset greatest(0,coalesce(p_offset,0));
$function$;

CREATE OR REPLACE FUNCTION public.join_member_chat_room(p_thread_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); room public.threads%rowtype;
begin
 select * into room from public.threads where id=p_thread_id and room_listed for update;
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

CREATE OR REPLACE FUNCTION wired_profile_moderation.staff_content_permission(p_community uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); disabled text[];
begin
 if actor is null or p_permission is null or p_permission not in ('feature','categories','wiki','curator_flags','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms') then return false; end if;
 if public.is_wired_staff() or exists(select 1 from public.communities where id=p_community and owner_id=actor) then return true; end if;
 if exists(select 1 from public.community_bans where community_id=p_community and user_id=actor and (expires_at is null or expires_at>now())) then return false; end if;
 if exists(select 1 from public.community_members where community_id=p_community and user_id=actor and role in ('owner','mod') and not coalesce(banned,false) and (banned_until is null or banned_until<=now())) then
  select leader_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 elsif public.is_community_curator(p_community) and p_permission in ('feature','categories','wiki','curator_flags') then
  select curator_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 else return false;
 end if;
 return not (p_permission=any(coalesce(disabled,'{}'::text[])));
end; $function$;
create function wired_profile_moderation.manage_public_rooms(p_community uuid,p_action text,p_thread uuid,p_reason text,p_offset integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); room public.threads%rowtype; reason text:=btrim(p_reason);
begin
 if actor is null or p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()) or not wired_profile_moderation.staff_content_permission(p_community,'chat_rooms') then raise insufficient_privilege using message='Public chatroom management is not available to your role.'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select t.id,coalesce(t.room_name,t.public_chat_name,'Public chat') as name,t.kind,t.room_listed,coalesce(r.hidden,false) as hidden,coalesce(r.paused,false) as paused,(select count(*) from public.thread_members m where m.thread_id=t.id) as members from public.threads t left join wired_profile_moderation.public_room_restrictions r on r.thread_id=t.id where t.community_id=p_community and (t.kind='community' or (t.kind='group' and t.room_name is not null)) and not t.direct_archived order by (t.kind='community') desc,t.created_at desc,t.id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action not in ('hide','restore','pause','resume') or reason is null or length(reason) not between 1 and 500 then raise invalid_parameter_value using message='Choose an action and enter a reason.'; end if;
 select * into room from public.threads where id=p_thread and community_id=p_community and (kind='community' or (kind='group' and room_name is not null)) and not direct_archived for update;
 if not found or (room.kind='community' and p_action in ('hide','restore')) then raise invalid_parameter_value using message='Public room unavailable for this action.'; end if;
 insert into wired_profile_moderation.public_room_restrictions(thread_id) values(p_thread) on conflict do nothing;
 update wired_profile_moderation.public_room_restrictions set hidden=case p_action when 'hide' then true when 'restore' then false else hidden end,paused=case p_action when 'pause' then true when 'resume' then false else paused end where thread_id=p_thread;
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community,actor,'public_room_'||p_action,'Room '||p_thread::text||' · '||reason);
 return null;
end; $$;
revoke all on function wired_profile_moderation.manage_public_rooms(uuid,text,uuid,text,integer) from public,anon;
grant execute on function wired_profile_moderation.manage_public_rooms(uuid,text,uuid,text,integer) to authenticated;
create function public.manage_community_public_rooms(p_community uuid,p_action text default 'list',p_thread uuid default null,p_reason text default null,p_offset integer default 0) returns jsonb language sql security invoker set search_path='' as $$ select wired_profile_moderation.manage_public_rooms(p_community,p_action,p_thread,p_reason,p_offset); $$;
revoke all on function public.manage_community_public_rooms(uuid,text,uuid,text,integer) from public,anon;
grant execute on function public.manage_community_public_rooms(uuid,text,uuid,text,integer) to authenticated;
create function wired_profile_moderation.guard_paused_public_room() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if wired_profile_moderation.public_room_restricted(new.thread_id,'paused') then raise insufficient_privilege using message='Messages are temporarily paused in this public chatroom by community staff.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_paused_public_room() from public,anon,authenticated;
create trigger wired_guard_paused_public_room before insert on public.messages for each row execute function wired_profile_moderation.guard_paused_public_room();

