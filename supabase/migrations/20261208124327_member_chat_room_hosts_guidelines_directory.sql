create table if not exists wired_private.member_room_settings (
 thread_id uuid primary key references public.threads(id) on delete cascade,
 guidelines text not null default '' check(char_length(guidelines)<=2000),
 announcement text not null default '' check(char_length(announcement)<=1000)
);
create table if not exists wired_private.member_room_cohosts (
 thread_id uuid not null references public.threads(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 primary key(thread_id,user_id)
);
alter table wired_private.member_room_settings enable row level security;
alter table wired_private.member_room_cohosts enable row level security;
revoke all on wired_private.member_room_settings,wired_private.member_room_cohosts from public,anon,authenticated;
create or replace function wired_private.member_room_management(p_thread_id uuid,p_action text,p_target uuid,p_guidelines text,p_announcement text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); room public.threads%rowtype; is_host boolean; is_cohost boolean;
begin
 select * into room from public.threads where id=p_thread_id and kind='group' and room_name is not null and not direct_archived for update;
 if not found or actor is null or not public.can_view_chat_room_appearance(p_thread_id) or not exists(select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=actor and m.hidden_at is null) then raise exception 'Chat room unavailable' using errcode='42501'; end if;
 is_host:=room.created_by=actor;
 is_cohost:=exists(select 1 from wired_private.member_room_cohosts c where c.thread_id=p_thread_id and c.user_id=actor);
 if p_action='settings' then
  if not (is_host or is_cohost) then raise exception 'Host or co-host required' using errcode='42501'; end if;
  insert into wired_private.member_room_settings(thread_id,guidelines,announcement) values(p_thread_id,btrim(coalesce(p_guidelines,'')),btrim(coalesce(p_announcement,'')))
  on conflict(thread_id) do update set guidelines=excluded.guidelines,announcement=excluded.announcement;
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
 'members',(select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(cp.nickname,''),p.username),'role',case when m.user_id=room.created_by then 'Host' when c.user_id is not null then 'Co-host' else 'Member' end) order by (m.user_id=room.created_by) desc,(c.user_id is not null) desc,lower(coalesce(nullif(cp.nickname,''),p.username)),m.user_id),'[]'::jsonb)
 from public.thread_members m join public.profiles p on p.id=m.user_id left join public.community_profiles cp on cp.user_id=m.user_id and cp.community_id=room.community_id left join wired_private.member_room_cohosts c on c.thread_id=m.thread_id and c.user_id=m.user_id
 where m.thread_id=p_thread_id and m.hidden_at is null and (room.community_id is null or private.wired_active_community_member(room.community_id,m.user_id)) and public.wired_can_interact_with(m.user_id)));
end; $$;
revoke all on function wired_private.member_room_management(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function wired_private.member_room_management(uuid,text,uuid,text,text) to authenticated;
create or replace function public.wired_member_room_management(p_thread_id uuid,p_action text default 'get',p_target uuid default null,p_guidelines text default null,p_announcement text default null)
returns jsonb language sql security invoker set search_path='' as $$ select wired_private.member_room_management(p_thread_id,p_action,p_target,p_guidelines,p_announcement); $$;
revoke all on function public.wired_member_room_management(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wired_member_room_management(uuid,text,uuid,text,text) to authenticated;
create or replace function wired_private.member_room_directory(p_scope uuid,p_offset integer,p_sort text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (p_scope is not null and not private.wired_active_community_member(p_scope,auth.uid())) then raise exception 'Room directory unavailable' using errcode='42501'; end if;
 if p_sort is null or p_sort not in ('newest','members','activity') then raise exception 'Invalid sort'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by case when p_sort='members' then r.member_count end desc nulls last,case when p_sort='activity' then r.last_activity end desc nulls last,r.created_at desc,r.id desc),'[]'::jsonb)
 from (select t.id,t.room_name,a.description,a.cover_path,t.created_at,
 (select count(*) from public.thread_members m where m.thread_id=t.id and m.hidden_at is null and (t.community_id is null or private.wired_active_community_member(t.community_id,m.user_id))) member_count,
 coalesce((select max(m.created_at) from public.messages m where m.thread_id=t.id and m.unsent_at is null),t.created_at) last_activity
 from public.threads t left join public.chat_room_appearance a on a.thread_id=t.id
 where t.kind='group' and t.room_listed and t.room_name is not null and not t.direct_archived and t.community_id is not distinct from p_scope
 and not wired_profile_moderation.public_room_restricted(t.id,'hidden') and private.can_discover_member_chat_room(t.community_id,t.created_by)
 order by case when p_sort='members' then (select count(*) from public.thread_members m where m.thread_id=t.id and m.hidden_at is null and (t.community_id is null or private.wired_active_community_member(t.community_id,m.user_id))) end desc nulls last,case when p_sort='activity' then coalesce((select max(m.created_at) from public.messages m where m.thread_id=t.id and m.unsent_at is null),t.created_at) end desc nulls last,t.created_at desc,t.id desc limit 21 offset greatest(0,coalesce(p_offset,0))) r);
end; $$;
revoke all on function wired_private.member_room_directory(uuid,integer,text) from public,anon,authenticated;
grant execute on function wired_private.member_room_directory(uuid,integer,text) to authenticated;
create or replace function public.wired_member_room_directory(p_scope uuid,p_offset integer default 0,p_sort text default 'newest')
returns jsonb language sql stable security invoker set search_path='' as $$ select wired_private.member_room_directory(p_scope,p_offset,p_sort); $$;
revoke all on function public.wired_member_room_directory(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.wired_member_room_directory(uuid,integer,text) to authenticated;;
