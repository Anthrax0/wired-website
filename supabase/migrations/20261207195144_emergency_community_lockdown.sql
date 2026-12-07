alter table public.community_staff_permission_settings drop constraint community_staff_permission_settings_leader_disabled_check;
alter table public.community_staff_permission_settings add constraint community_staff_permission_settings_leader_disabled_check check (leader_disabled <@ array['feature','categories','wiki','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms','mutes','lockdown']::text[] and array_position(leader_disabled,null) is null);
CREATE OR REPLACE FUNCTION wired_profile_moderation.staff_content_permission(p_community uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); disabled text[];
begin
 if actor is null or p_permission is null or p_permission not in ('feature','categories','wiki','curator_flags','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms','mutes','lockdown') then return false; end if;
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
create table wired_profile_moderation.community_lockdowns(
 community_id uuid primary key references public.communities(id) on delete cascade,
 scopes text[] not null check(cardinality(scopes) between 1 and 4 and scopes <@ array['join','chat','post','comment']::text[] and array_position(scopes,null) is null),
 reason text not null check(char_length(reason) between 1 and 500),
 activated_by uuid references public.profiles(id) on delete set null,
 activated_at timestamptz not null default now(),
 expires_at timestamptz not null
);
alter table wired_profile_moderation.community_lockdowns enable row level security;
revoke all on wired_profile_moderation.community_lockdowns from public,anon,authenticated;
create function wired_profile_moderation.manage_community_lockdown(p_community uuid,p_action text,p_scopes text[],p_minutes integer,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); clean_reason text:=btrim(p_reason); result jsonb;
begin
 if actor is null or p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()) or not wired_profile_moderation.staff_content_permission(p_community,'lockdown') then raise insufficient_privilege using message='Emergency lockdown management is unavailable to your role.'; end if;
 if p_action='status' then
 select to_jsonb(l)-'community_id' into result from wired_profile_moderation.community_lockdowns l where l.community_id=p_community and l.expires_at>now();
 return coalesce(result,'{}'::jsonb);
 end if;
 if p_action is null or p_action not in ('activate','lift') or clean_reason is null or char_length(clean_reason) not between 1 and 500 then raise invalid_parameter_value using message='Select an action and enter a reason.'; end if;
 if p_action='activate' then
 if p_scopes is null or cardinality(p_scopes) not between 1 and 4 or not p_scopes <@ array['join','chat','post','comment']::text[] or array_position(p_scopes,null) is not null or p_minutes is null or p_minutes not between 5 and 1440 then raise invalid_parameter_value using message='Select restrictions and a duration between 5 minutes and 24 hours.'; end if;
 insert into wired_profile_moderation.community_lockdowns(community_id,scopes,reason,activated_by,expires_at) values(p_community,p_scopes,clean_reason,actor,now()+make_interval(mins=>p_minutes))
 on conflict(community_id) do update set scopes=excluded.scopes,reason=excluded.reason,activated_by=excluded.activated_by,activated_at=now(),expires_at=excluded.expires_at;
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community,actor,'lockdown_activated','Emergency lockdown ('||array_to_string(p_scopes,', ')||') for '||p_minutes||' minutes: '||clean_reason);
 else
 delete from wired_profile_moderation.community_lockdowns where community_id=p_community and expires_at>now();
 if not found then raise invalid_parameter_value using message='There is no active lockdown.'; end if;
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community,actor,'lockdown_lifted',clean_reason);
 end if;
 select to_jsonb(l)-'community_id' into result from wired_profile_moderation.community_lockdowns l where l.community_id=p_community and l.expires_at>now();
 return coalesce(result,'{}'::jsonb);
end; $$;
revoke all on function wired_profile_moderation.manage_community_lockdown(uuid,text,text[],integer,text) from public,anon;
grant execute on function wired_profile_moderation.manage_community_lockdown(uuid,text,text[],integer,text) to authenticated;
create function public.wired_community_lockdown(p_community uuid,p_action text default 'status',p_scopes text[] default null,p_minutes integer default null,p_reason text default null) returns jsonb language sql security invoker set search_path='' as $$ select wired_profile_moderation.manage_community_lockdown(p_community,p_action,p_scopes,p_minutes,p_reason); $$;
revoke all on function public.wired_community_lockdown(uuid,text,text[],integer,text) from public,anon;
grant execute on function public.wired_community_lockdown(uuid,text,text[],integer,text) to authenticated;
create function wired_profile_moderation.guard_community_lockdown() returns trigger language plpgsql security definer set search_path='' as $$
declare cid uuid; restriction text; expiry timestamptz;
begin
 if TG_TABLE_NAME='community_members' then
 cid:=new.community_id; restriction:='join';
 if TG_OP='UPDATE' then if new.community_id=old.community_id and new.user_id=old.user_id then return new; end if; end if;
 if exists(select 1 from public.community_members m where m.community_id=cid and m.user_id=new.user_id) then return new; end if;
 elsif TG_TABLE_NAME='community_join_requests' then
 cid:=new.community_id; restriction:='join';
 if new.status not in ('pending','approved') then return new; end if;
 if TG_OP='UPDATE' then if new.status=old.status and new.community_id=old.community_id and new.user_id=old.user_id then return new; end if; end if;
 elsif TG_TABLE_NAME='messages' then
 select t.community_id into cid from public.threads t where t.id=new.thread_id and (t.kind='community' or (t.kind='group' and t.room_name is not null)); restriction:='chat';
 elsif TG_TABLE_NAME='posts' then cid:=new.community_id; restriction:='post';
 elsif TG_TABLE_NAME='post_comments' then select p.community_id into cid from public.posts p where p.id=new.post_id; restriction:='comment';
 elsif TG_TABLE_NAME='community_profile_comments' then cid:=new.community_id; restriction:='comment';
 end if;
 if cid is null then return new; end if;
 select l.expires_at into expiry from wired_profile_moderation.community_lockdowns l where l.community_id=cid and restriction=any(l.scopes) and l.expires_at>now();
 if found then raise insufficient_privilege using message='Emergency community lockdown: '||restriction||' activity is temporarily paused until '||to_char(expiry at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_community_lockdown() from public,anon,authenticated;
create trigger wired_guard_lockdown_members before insert or update of community_id,user_id on public.community_members for each row execute function wired_profile_moderation.guard_community_lockdown();
create trigger wired_guard_lockdown_requests before insert or update of status,community_id,user_id on public.community_join_requests for each row execute function wired_profile_moderation.guard_community_lockdown();
create trigger wired_guard_lockdown_messages before insert on public.messages for each row execute function wired_profile_moderation.guard_community_lockdown();
create trigger wired_guard_lockdown_posts before insert on public.posts for each row execute function wired_profile_moderation.guard_community_lockdown();
create trigger wired_guard_lockdown_post_comments before insert on public.post_comments for each row execute function wired_profile_moderation.guard_community_lockdown();
create trigger wired_guard_lockdown_profile_comments before insert on public.community_profile_comments for each row execute function wired_profile_moderation.guard_community_lockdown();
