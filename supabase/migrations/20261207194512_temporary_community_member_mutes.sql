alter table public.community_staff_permission_settings drop constraint community_staff_permission_settings_leader_disabled_check;
alter table public.community_staff_permission_settings add constraint community_staff_permission_settings_leader_disabled_check check (leader_disabled <@ array['feature','categories','wiki','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms','mutes']::text[] and array_position(leader_disabled,null) is null);
alter table wired_profile_moderation.disciplinary_appeals drop constraint disciplinary_appeals_source_kind_check;
alter table wired_profile_moderation.disciplinary_appeals add constraint disciplinary_appeals_source_kind_check check(source_kind in ('warning','strike','ban','mute'));
create table wired_profile_moderation.community_mutes(
 community_id uuid not null references public.communities(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 scope text not null check(scope in ('chat','post','comment')),
 issued_by uuid references public.profiles(id) on delete set null,
 reason text not null check(char_length(reason) between 1 and 500),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 primary key(community_id,user_id,scope)
);
alter table wired_profile_moderation.community_mutes enable row level security;
revoke all on wired_profile_moderation.community_mutes from public,anon,authenticated;
CREATE OR REPLACE FUNCTION wired_profile_moderation.disciplinary_appeal(p_action text, p_kind text, p_record uuid, p_reason text, p_status text, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); cid uuid; issuer uuid; target uuid; reason text:=btrim(p_reason);
begin
 if actor is null then raise insufficient_privilege; end if;
 if p_action='submit' then
  if p_kind='warning' then select community_id,moderator_id,user_id into cid,issuer,target from public.moderation_warnings where id=p_record;
  elsif p_kind in ('strike','ban','mute') then select community_id,actor_id,target_user_id into cid,issuer,target from public.moderation_actions where id=p_record and action=case p_kind when 'strike' then 'issue_strike' when 'mute' then 'mute_member' else 'ban_member' end;
  else raise invalid_parameter_value using message='This record cannot be appealed.'; end if;
  if cid is null or target is distinct from actor then raise insufficient_privilege using message='You may only appeal your own sanctions.'; end if;
  if reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter an appeal reason of 1–1000 characters.'; end if;
  insert into wired_profile_moderation.disciplinary_appeals(community_id,appellant_id,source_kind,source_id,issuer_id,reason) values(cid,actor,p_kind,p_record,issuer,reason);
  return null;
 end if;
 if not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator access required.'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select a.id,a.community_id,c.name as community_name,a.appellant_id,p.username as appellant_name,a.source_kind,a.source_id,a.issuer_id,i.username as issuer_name,a.reason,a.status,a.decision_reason,a.created_at,a.reviewed_at,coalesce(w.reason,m.details) as sanction_reason from wired_profile_moderation.disciplinary_appeals a join public.communities c on c.id=a.community_id left join public.profiles p on p.id=a.appellant_id left join public.profiles i on i.id=a.issuer_id left join public.moderation_warnings w on a.source_kind='warning' and w.id=a.source_id left join public.moderation_actions m on a.source_kind in ('strike','ban','mute') and m.id=a.source_id where (p_status='all' or a.status=p_status) and a.issuer_id is distinct from actor and a.appellant_id<>actor order by a.created_at desc,a.id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action<>'review' or p_status not in ('upheld','accepted') or reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter a decision and reason.'; end if;
 update wired_profile_moderation.disciplinary_appeals set status=p_status,decision_reason=btrim(p_reason),reviewer_id=actor,reviewed_at=now() where id=p_record and status='pending' and issuer_id is distinct from actor and appellant_id<>actor;
 if not found then raise insufficient_privilege using message='This appeal is not available for your review.'; end if;
 return null;
end; $function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.disciplinary_records(p_community uuid, p_kind text, p_search text, p_offset integer, p_self boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); needle text:=left(lower(btrim(coalesce(p_search,''))),100);
begin
 if actor is null or p_self is null or (not p_self and (p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()))) then raise insufficient_privilege using message='Disciplinary records unavailable.'; end if;
 if p_kind not in ('all','warning','strike','ban','active_ban','mute','active_mute') then raise invalid_parameter_value using message='Invalid record filter.'; end if;
 return (with records as (
 select w.id,w.community_id,w.user_id as target,w.moderator_id as issuer,'warning'::text as kind,w.reason as details,w.created_at,null::timestamptz as expires_at from public.moderation_warnings w
 union all
 select a.id,a.community_id,a.target_user_id,a.actor_id,case a.action when 'issue_strike' then 'strike' when 'ban_member' then 'ban' when 'mute_member' then 'mute' when 'unmute_member' then 'unmute' else 'unban' end,a.details,a.created_at,null::timestamptz from public.moderation_actions a where a.action in ('issue_strike','ban_member','unban_member','mute_member','unmute_member')
 union all
 select null::uuid,b.community_id,b.user_id,null::uuid,'active_ban','Active community ban',null::timestamptz,b.expires_at from public.community_bans b where b.expires_at is null or b.expires_at>now()
  union all
 select null::uuid,m.community_id,m.user_id,m.issued_by,'active_mute',m.scope||': '||m.reason,m.created_at,m.expires_at from wired_profile_moderation.community_mutes m where m.expires_at>now()
 ), selected as (
 select r.id,r.community_id,c.name as community_name,r.target,r.issuer,coalesce(nullif(cp.nickname,''),p.username,'Former member') as member_name,coalesce(nullif(ip.nickname,''),i.username,'Unknown staff') as issuer_name,r.kind,r.details,r.created_at,r.expires_at,a.id as appeal_id,a.status as appeal_status,a.decision_reason
 from records r join public.communities c on c.id=r.community_id left join public.profiles p on p.id=r.target left join public.community_profiles cp on cp.community_id=r.community_id and cp.user_id=r.target left join public.profiles i on i.id=r.issuer left join public.community_profiles ip on ip.community_id=r.community_id and ip.user_id=r.issuer
 left join wired_profile_moderation.disciplinary_appeals a on p_self and a.source_id=r.id and a.source_kind=r.kind and a.appellant_id=actor
 where (p_community is null or r.community_id=p_community) and (not p_self or r.target=actor)
 and (p_kind='all' or r.kind=p_kind or (p_kind='ban' and r.kind='unban') or (p_kind='mute' and r.kind='unmute'))
 and (needle='' or strpos(lower(coalesce(cp.nickname,p.username,'')),needle)>0 or strpos(lower(coalesce(p.username,'')),needle)>0 or strpos(lower(coalesce(r.details,'')),needle)>0 or strpos(lower(coalesce(ip.nickname,i.username,'')),needle)>0 or strpos(lower(c.name),needle)>0)
 order by (r.kind='active_ban') desc,r.created_at desc nulls last,r.id,r.target limit 21 offset greatest(0,coalesce(p_offset,0))
 ) select coalesce(jsonb_agg(to_jsonb(selected)),'[]'::jsonb) from selected);
end; $function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.guard_community_moderation_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare permission text;
begin
 if auth.uid() is null then return new; end if;
 permission:=case when new.action='issue_warning' then 'warnings' when new.action='issue_strike' then 'strikes' when new.action in ('mute_member','unmute_member') then 'mutes' when new.action in ('ban_member','unban_member') then 'bans' when new.action in ('hide_post','restore_post','remove_post','remove_reported_post') then 'content_moderation' when new.action in ('hide_profile','restore_profile') then 'profile_moderation' else null end;
 if permission is not null and (new.actor_id is distinct from auth.uid() or not wired_profile_moderation.staff_content_permission(new.community_id,permission)) then raise insufficient_privilege using message='This moderation action is disabled for your role.'; end if;
 if permission in ('warnings','strikes','bans','profile_moderation','mutes') and new.target_user_id is not null and not public.is_wired_staff() and (exists(select 1 from public.wired_admins a where a.user_id=new.target_user_id and a.role in ('owner','admin')) or exists(select 1 from public.communities c where c.id=new.community_id and c.owner_id=new.target_user_id) or exists(select 1 from public.community_members m join public.communities c on c.id=m.community_id where m.community_id=new.community_id and m.user_id=new.target_user_id and m.role in ('owner','mod') and c.owner_id is distinct from auth.uid())) then raise insufficient_privilege using message='You cannot sanction this staff member.'; end if;
 return new;
end; $function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.staff_content_permission(p_community uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); disabled text[];
begin
 if actor is null or p_permission is null or p_permission not in ('feature','categories','wiki','curator_flags','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode','chat_rooms','mutes') then return false; end if;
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
create function wired_profile_moderation.manage_community_mutes(p_community uuid,p_action text,p_user uuid,p_scope text[],p_minutes integer,p_reason text,p_offset integer,p_search text) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); clean_reason text:=btrim(p_reason); expires timestamptz; selected_scope text; needle text:=left(lower(btrim(coalesce(p_search,''))),100);
begin
 if actor is null or p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()) or not wired_profile_moderation.staff_content_permission(p_community,'mutes') then raise insufficient_privilege using message='Temporary mute management is unavailable to your role.'; end if;
 if p_action='list' then
 return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select m.user_id,m.scope,m.reason,m.expires_at,coalesce(nullif(cp.nickname,''),p.username,'Member') as member_name from wired_profile_moderation.community_mutes m join public.profiles p on p.id=m.user_id left join public.community_profiles cp on cp.community_id=m.community_id and cp.user_id=m.user_id where m.community_id=p_community and m.expires_at>now() and (needle='' or strpos(lower(p.username),needle)>0 or strpos(lower(coalesce(cp.nickname,'')),needle)>0) order by m.expires_at,m.user_id,m.scope limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action='members' then
 return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select cm.user_id,coalesce(nullif(cp.nickname,''),p.username,'Member') as member_name,p.username from public.community_members cm join public.profiles p on p.id=cm.user_id left join public.community_profiles cp on cp.community_id=cm.community_id and cp.user_id=cm.user_id where cm.community_id=p_community and not coalesce(cm.banned,false) and (cm.banned_until is null or cm.banned_until<=now()) and cm.user_id<>actor and cm.role not in ('owner','mod') and not exists(select 1 from public.wired_admins a where a.user_id=cm.user_id and a.role in ('owner','admin')) and (needle='' or strpos(lower(p.username),needle)>0 or strpos(lower(coalesce(cp.nickname,'')),needle)>0) order by p.username,cm.user_id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action not in ('mute','lift') or p_user is null or p_scope is null or cardinality(p_scope) not between 1 and 3 or not p_scope <@ array['chat','post','comment']::text[] or array_position(p_scope,null) is not null or clean_reason is null or char_length(clean_reason) not between 1 and 500 then raise invalid_parameter_value using message='Select restrictions and enter a reason.'; end if;
 if p_user=actor or exists(select 1 from public.wired_admins a where a.user_id=p_user and a.role in ('owner','admin')) or exists(select 1 from public.communities c where c.id=p_community and c.owner_id=p_user) or exists(select 1 from public.community_members cm where cm.community_id=p_community and cm.user_id=p_user and cm.role in ('owner','mod')) then raise insufficient_privilege using message='Staff members cannot be muted using this tool.'; end if;
 if p_action='mute' then
 if p_minutes is null or p_minutes not between 1 and 43200 then raise invalid_parameter_value using message='Duration must be 1 minute to 30 days.'; end if;
 if not exists(select 1 from public.community_members cm where cm.community_id=p_community and cm.user_id=p_user and not coalesce(cm.banned,false) and (cm.banned_until is null or cm.banned_until<=now())) then raise invalid_parameter_value using message='Select an active member.'; end if;
 expires:=now()+make_interval(mins=>p_minutes);
 foreach selected_scope in array p_scope loop
 insert into wired_profile_moderation.community_mutes(community_id,user_id,scope,issued_by,reason,expires_at) values(p_community,p_user,selected_scope,actor,clean_reason,expires) on conflict(community_id,user_id,scope) do update set issued_by=excluded.issued_by,reason=excluded.reason,expires_at=excluded.expires_at,created_at=now();
 end loop;
 insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details) values(p_community,actor,p_user,'mute_member','Temporary mute ('||array_to_string(p_scope,', ')||') for '||p_minutes||' minutes: '||clean_reason);
 else
 delete from wired_profile_moderation.community_mutes where community_id=p_community and user_id=p_user and scope=any(p_scope) and expires_at>now();
 if not found then raise invalid_parameter_value using message='No active restriction found.'; end if;
 insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details) values(p_community,actor,p_user,'unmute_member','Mute lifted ('||array_to_string(p_scope,', ')||'): '||clean_reason);
 end if;
 return null;
end; $$;
revoke all on function wired_profile_moderation.manage_community_mutes(uuid,text,uuid,text[],integer,text,integer,text) from public,anon;
grant execute on function wired_profile_moderation.manage_community_mutes(uuid,text,uuid,text[],integer,text,integer,text) to authenticated;
create function public.wired_community_mutes(p_community uuid,p_action text default 'list',p_user uuid default null,p_scope text[] default null,p_minutes integer default null,p_reason text default null,p_offset integer default 0,p_search text default '') returns jsonb language sql security invoker set search_path='' as $$ select wired_profile_moderation.manage_community_mutes(p_community,p_action,p_user,p_scope,p_minutes,p_reason,p_offset,p_search); $$;
revoke all on function public.wired_community_mutes(uuid,text,uuid,text[],integer,text,integer,text) from public,anon;
grant execute on function public.wired_community_mutes(uuid,text,uuid,text[],integer,text,integer,text) to authenticated;
create function wired_profile_moderation.guard_community_mute() returns trigger language plpgsql security definer set search_path='' as $$
declare cid uuid; restriction text; expiry timestamptz;
begin
 if TG_TABLE_NAME='messages' then
 select t.community_id into cid from public.threads t where t.id=new.thread_id and (t.kind='community' or (t.kind='group' and t.room_name is not null));
 restriction:='chat';
 elsif TG_TABLE_NAME='posts' then cid:=new.community_id; restriction:='post';
 elsif TG_TABLE_NAME='post_comments' then select p.community_id into cid from public.posts p where p.id=new.post_id; restriction:='comment';
 elsif TG_TABLE_NAME='community_profile_comments' then cid:=new.community_id; restriction:='comment';
 end if;
 if cid is null then return new; end if;
 select m.expires_at into expiry from wired_profile_moderation.community_mutes m where m.community_id=cid and m.user_id=new.author_id and m.scope=restriction and m.expires_at>now();
 if found then raise insufficient_privilege using message='Your community '||restriction||' restriction expires at '||to_char(expiry at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC. You can appeal from My Disciplinary Records.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_community_mute() from public,anon,authenticated;
create trigger wired_guard_chat_mute before insert on public.messages for each row execute function wired_profile_moderation.guard_community_mute();
create trigger wired_guard_post_mute before insert on public.posts for each row execute function wired_profile_moderation.guard_community_mute();
create trigger wired_guard_post_comment_mute before insert on public.post_comments for each row execute function wired_profile_moderation.guard_community_mute();
create trigger wired_guard_profile_comment_mute before insert on public.community_profile_comments for each row execute function wired_profile_moderation.guard_community_mute();
