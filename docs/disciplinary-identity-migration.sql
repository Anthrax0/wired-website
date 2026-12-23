-- REVIEW CANDIDATE ONLY. Not applied to production. Generate a real migration
-- after staging tests and coordinated frontend rollout; old clients selecting raw actor IDs will fail.
begin;
alter table public.moderation_actions add column if not exists issuer_is_administration boolean not null default false;
alter table public.moderation_warnings add column if not exists issuer_is_administration boolean not null default false;
alter table wired_profile_moderation.community_mutes add column if not exists issuer_is_administration boolean not null default false;
alter table wired_profile_moderation.community_strikes add column if not exists issuer_is_administration boolean not null default false;
alter table wired_profile_moderation.community_lockdowns add column if not exists issuer_is_administration boolean not null default false;

-- Classify historical records using current verified roles; former admins cannot
-- be inferred reliably without historical role records. Preserve raw audit IDs.
update public.moderation_actions a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.actor_id and w.role in ('owner','admin'));
update public.moderation_warnings a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.moderator_id and w.role in ('owner','admin'));
update wired_profile_moderation.community_mutes a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.issued_by and w.role in ('owner','admin'));

update wired_profile_moderation.community_strikes a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.issued_by and w.role in ('owner','admin'));
update wired_profile_moderation.community_lockdowns a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.activated_by and w.role in ('owner','admin'));

create or replace function wired_profile_moderation.stamp_disciplinary_issuer() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=case tg_table_name when 'moderation_actions' then (to_jsonb(new)->>'actor_id')::uuid when 'moderation_warnings' then (to_jsonb(new)->>'moderator_id')::uuid when 'community_lockdowns' then (to_jsonb(new)->>'activated_by')::uuid else (to_jsonb(new)->>'issued_by')::uuid end;
 if tg_op='UPDATE' and tg_table_name in ('moderation_actions','moderation_warnings') then
  -- Keep historical attribution when the original issuer remains unchanged.
  if actor is not distinct from (case tg_table_name when 'moderation_actions' then (to_jsonb(old)->>'actor_id')::uuid when 'moderation_warnings' then (to_jsonb(old)->>'moderator_id')::uuid when 'community_lockdowns' then (to_jsonb(old)->>'activated_by')::uuid else (to_jsonb(old)->>'issued_by')::uuid end) then
   new.issuer_is_administration:=old.issuer_is_administration;return new;
  end if;
 end if;
 new.issuer_is_administration:=exists(select 1 from public.wired_admins w where w.user_id=actor and w.role in ('owner','admin'));
 return new;
end;$$;
revoke all on function wired_profile_moderation.stamp_disciplinary_issuer() from public,anon,authenticated;
drop trigger if exists stamp_disciplinary_issuer on public.moderation_actions;
create trigger stamp_disciplinary_issuer before insert or update on public.moderation_actions for each row execute function wired_profile_moderation.stamp_disciplinary_issuer();
drop trigger if exists stamp_disciplinary_issuer on public.moderation_warnings;
create trigger stamp_disciplinary_issuer before insert or update on public.moderation_warnings for each row execute function wired_profile_moderation.stamp_disciplinary_issuer();
drop trigger if exists stamp_disciplinary_issuer on wired_profile_moderation.community_mutes;
create trigger stamp_disciplinary_issuer before insert or update on wired_profile_moderation.community_mutes for each row execute function wired_profile_moderation.stamp_disciplinary_issuer();

drop trigger if exists stamp_disciplinary_issuer on wired_profile_moderation.community_strikes;
create trigger stamp_disciplinary_issuer before insert or update on wired_profile_moderation.community_strikes for each row execute function wired_profile_moderation.stamp_disciplinary_issuer();
drop trigger if exists stamp_disciplinary_issuer on wired_profile_moderation.community_lockdowns;
create trigger stamp_disciplinary_issuer before insert or update on wired_profile_moderation.community_lockdowns for each row execute function wired_profile_moderation.stamp_disciplinary_issuer();

-- Internal helper only, not an authenticated arbitrary-profile RPC.
create or replace function wired_profile_moderation.disciplinary_issuer(p_actor uuid,p_community uuid,p_snapshot boolean)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when coalesce(p_snapshot,false) or exists(select 1 from public.wired_admins w where w.user_id=p_actor and w.role in ('owner','admin')) then jsonb_build_object('issuer',null,'issuer_name','WIRED Administration','issuer_avatar_url',null,'issuer_is_administration',true)
 else jsonb_build_object('issuer',p_actor,'issuer_name',coalesce((select nullif(cp.nickname,'') from public.community_profiles cp where cp.community_id=p_community and cp.user_id=p_actor),(select p.username from public.profiles p where p.id=p_actor),'Unknown staff'),'issuer_avatar_url',coalesce((select nullif(cp.avatar_url,'') from public.community_profiles cp where cp.community_id=p_community and cp.user_id=p_actor),(select p.avatar_url from public.profiles p where p.id=p_actor)),'issuer_is_administration',false) end;
$$;
revoke all on function wired_profile_moderation.disciplinary_issuer(uuid,uuid,boolean) from public,anon,authenticated;

create or replace function wired_profile_moderation.disciplinary_history(p_community uuid,p_target uuid,p_kind text,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or p_community is null or p_kind is null or p_kind not in ('actions','warnings') then raise insufficient_privilege;end if;
 if not coalesce(public.can_moderate_community(p_community),false) and not (p_kind='warnings' and p_target is not null and p_target=caller) then raise insufficient_privilege;end if;
 return (with records as (
  select a.id,a.action,a.details,a.created_at,a.target_user_id as target,a.actor_id as issuer,a.issuer_is_administration from public.moderation_actions a
  where p_kind='actions' and a.community_id=p_community and (p_target is null or a.target_user_id=p_target)
  union all
  select w.id,'issue_warning',w.reason,w.created_at,w.user_id,w.moderator_id,w.issuer_is_administration from public.moderation_warnings w
  where p_kind='warnings' and w.community_id=p_community and (p_target is null or w.user_id=p_target)
 ), selected as (
  select r.id,r.action,r.details,r.details as reason,r.created_at,r.target as target_user_id,r.target as user_id,
   case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then null else r.issuer end as issuer,
   case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then 'WIRED Administration' else coalesce(nullif(ic.nickname,''),i.username,'Unknown staff') end as issuer_name,
   case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then null else coalesce(nullif(ic.avatar_url,''),i.avatar_url) end as issuer_avatar_url,(r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) as issuer_is_administration,
   coalesce(nullif(tc.nickname,''),t.username,'Former member') as member_name,coalesce(nullif(tc.avatar_url,''),t.avatar_url) as member_avatar_url
  from records r left join public.profiles i on i.id=r.issuer left join public.community_profiles ic on ic.community_id=p_community and ic.user_id=r.issuer
  left join public.profiles t on t.id=r.target left join public.community_profiles tc on tc.community_id=p_community and tc.user_id=r.target
  order by r.created_at desc,r.id limit least(greatest(coalesce(p_limit,40),1),100)
 ) select coalesce(jsonb_agg(to_jsonb(selected)),'[]'::jsonb) from selected);
end;$$;
revoke all on function wired_profile_moderation.disciplinary_history(uuid,uuid,text,integer) from public,anon;
grant execute on function wired_profile_moderation.disciplinary_history(uuid,uuid,text,integer) to authenticated;
create or replace function public.wired_disciplinary_history(p_community uuid,p_target uuid,p_kind text,p_limit integer)
returns jsonb language sql stable security invoker set search_path='' as $$select wired_profile_moderation.disciplinary_history(p_community,p_target,p_kind,p_limit)$$;
revoke all on function public.wired_disciplinary_history(uuid,uuid,text,integer) from public,anon;
grant execute on function public.wired_disciplinary_history(uuid,uuid,text,integer) to authenticated;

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
 select w.id,w.community_id,w.user_id as target,w.moderator_id as issuer,'warning'::text as kind,w.reason as details,w.created_at,null::timestamptz as expires_at,w.issuer_is_administration from public.moderation_warnings w
 union all
 select a.id,a.community_id,a.target_user_id,a.actor_id,case a.action when 'issue_strike' then 'strike' when 'ban_member' then 'ban' when 'mute_member' then 'mute' when 'unmute_member' then 'unmute' else 'unban' end,a.details,a.created_at,null::timestamptz,a.issuer_is_administration from public.moderation_actions a where a.action in ('issue_strike','ban_member','unban_member','mute_member','unmute_member')
 union all
 select null::uuid,b.community_id,b.user_id,a.actor_id,'active_ban',coalesce(a.details,'Active community ban'),a.created_at,b.expires_at,coalesce(a.issuer_is_administration,false) from public.community_bans b left join lateral (select x.actor_id,x.details,x.created_at,x.issuer_is_administration from public.moderation_actions x where x.community_id=b.community_id and x.target_user_id=b.user_id and x.action='ban_member' order by x.created_at desc,x.id limit 1) a on true where b.expires_at is null or b.expires_at>now()
  union all
 select null::uuid,m.community_id,m.user_id,m.issued_by,'active_mute',m.scope||': '||m.reason,m.created_at,m.expires_at,m.issuer_is_administration from wired_profile_moderation.community_mutes m where m.expires_at>now()
 ), selected as (
 select r.id,r.community_id,c.name as community_name,r.target,case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then null else r.issuer end as issuer,coalesce(nullif(cp.nickname,''),p.username,'Former member') as member_name,case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then 'WIRED Administration' else coalesce(nullif(ip.nickname,''),i.username,'Unknown staff') end as issuer_name,case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then null else coalesce(nullif(ip.avatar_url,''),i.avatar_url) end as issuer_avatar_url,(r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) as issuer_is_administration,r.kind,r.details,r.created_at,r.expires_at,a.id as appeal_id,a.status as appeal_status,a.decision_reason
 from records r join public.communities c on c.id=r.community_id left join public.profiles p on p.id=r.target left join public.community_profiles cp on cp.community_id=r.community_id and cp.user_id=r.target left join public.profiles i on i.id=r.issuer left join public.community_profiles ip on ip.community_id=r.community_id and ip.user_id=r.issuer
 left join wired_profile_moderation.disciplinary_appeals a on p_self and a.source_id=r.id and a.source_kind=r.kind and a.appellant_id=actor
 where (p_community is null or r.community_id=p_community) and (not p_self or r.target=actor)
 and (p_kind='all' or r.kind=p_kind or (p_kind='ban' and r.kind='unban') or (p_kind='mute' and r.kind='unmute'))
 and (needle='' or strpos(lower(coalesce(cp.nickname,p.username,'')),needle)>0 or strpos(lower(coalesce(p.username,'')),needle)>0 or strpos(lower(coalesce(r.details,'')),needle)>0 or strpos(lower(case when (r.issuer_is_administration or exists(select 1 from public.wired_admins wa where wa.user_id=r.issuer and wa.role in ('owner','admin'))) then 'WIRED Administration' else coalesce(ip.nickname,i.username,'') end),needle)>0 or strpos(lower(c.name),needle)>0)
 order by (r.kind='active_ban') desc,r.created_at desc nulls last,r.id,r.target limit 21 offset greatest(0,coalesce(p_offset,0))
 ) select coalesce(jsonb_agg(to_jsonb(selected)),'[]'::jsonb) from selected);
end; $function$;

-- Remove direct access to raw audit actor IDs. Retain existing row policies and
-- non-identity column access. Verify other clients / Edge Functions before applying.
revoke select on public.moderation_actions,public.moderation_warnings from public,anon,authenticated;
revoke select(actor_id) on public.moderation_actions from public,anon,authenticated;
revoke select(moderator_id) on public.moderation_warnings from public,anon,authenticated;
grant select(id,community_id,target_user_id,action,details,created_at) on public.moderation_actions to authenticated;
grant select(id,community_id,user_id,reason,created_at) on public.moderation_warnings to authenticated;
CREATE OR REPLACE FUNCTION wired_profile_moderation.manage_community_lockdown(p_community uuid, p_action text, p_scopes text[], p_minutes integer, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); clean_reason text:=btrim(p_reason); result jsonb;
begin
 if actor is null or p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()) or not wired_profile_moderation.staff_content_permission(p_community,'lockdown') then raise insufficient_privilege using message='Emergency lockdown management is unavailable to your role.'; end if;
 if p_action='status' then
 select (to_jsonb(l)-'community_id'-'activated_by'-'issuer_is_administration') || wired_profile_moderation.disciplinary_issuer(l.activated_by,l.community_id,l.issuer_is_administration) into result from wired_profile_moderation.community_lockdowns l where l.community_id=p_community and l.expires_at>now();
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
 select (to_jsonb(l)-'community_id'-'activated_by'-'issuer_is_administration') || wired_profile_moderation.disciplinary_issuer(l.activated_by,l.community_id,l.issuer_is_administration) into result from wired_profile_moderation.community_lockdowns l where l.community_id=p_community and l.expires_at>now();
 return coalesce(result,'{}'::jsonb);
end; $function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.my_active_community_strike(p_community_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select (to_jsonb(s) - 'issued_by' - 'user_id' - 'issuer_is_administration') || wired_profile_moderation.disciplinary_issuer(s.issued_by,s.community_id,s.issuer_is_administration) from wired_profile_moderation.community_strikes s where auth.uid() is not null and s.user_id=auth.uid() and s.community_id=p_community_id and s.expires_at>now() $function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.manage_community_mutes(p_community uuid, p_action text, p_user uuid, p_scope text[], p_minutes integer, p_reason text, p_offset integer, p_search text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); clean_reason text:=btrim(p_reason); expires timestamptz; selected_scope text; needle text:=left(lower(btrim(coalesce(p_search,''))),100);
begin
 if actor is null or p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()) or not wired_profile_moderation.staff_content_permission(p_community,'mutes') then raise insufficient_privilege using message='Temporary mute management is unavailable to your role.'; end if;
 if p_action='list' then
 return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select m.user_id,m.scope,m.reason,m.expires_at,wired_profile_moderation.disciplinary_issuer(m.issued_by,m.community_id,m.issuer_is_administration) as issuer_identity,coalesce(nullif(cp.nickname,''),p.username,'Member') as member_name from wired_profile_moderation.community_mutes m join public.profiles p on p.id=m.user_id left join public.community_profiles cp on cp.community_id=m.community_id and cp.user_id=m.user_id where m.community_id=p_community and m.expires_at>now() and (needle='' or strpos(lower(p.username),needle)>0 or strpos(lower(coalesce(cp.nickname,'')),needle)>0) order by m.expires_at,m.user_id,m.scope limit 21 offset greatest(0,coalesce(p_offset,0))) q);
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
end; $function$;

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
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select a.id,a.community_id,c.name as community_name,a.appellant_id,p.username as appellant_name,a.source_kind,a.source_id,wired_profile_moderation.disciplinary_issuer(a.issuer_id,a.community_id,coalesce(w.issuer_is_administration,m.issuer_is_administration,false)) as issuer_identity,a.reason,a.status,a.decision_reason,a.created_at,a.reviewed_at,coalesce(w.reason,m.details) as sanction_reason from wired_profile_moderation.disciplinary_appeals a join public.communities c on c.id=a.community_id left join public.profiles p on p.id=a.appellant_id left join public.profiles i on i.id=a.issuer_id left join public.moderation_warnings w on a.source_kind='warning' and w.id=a.source_id left join public.moderation_actions m on a.source_kind in ('strike','ban','mute') and m.id=a.source_id where (p_status='all' or a.status=p_status) and a.issuer_id is distinct from actor and a.appellant_id<>actor order by a.created_at desc,a.id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action<>'review' or p_status not in ('upheld','accepted') or reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter a decision and reason.'; end if;
 update wired_profile_moderation.disciplinary_appeals set status=p_status,decision_reason=btrim(p_reason),reviewer_id=actor,reviewed_at=now() where id=p_record and status='pending' and issuer_id is distinct from actor and appellant_id<>actor;
 if not found then raise insufficient_privilege using message='This appeal is not available for your review.'; end if;
 return null;
end; $function$;
-- Owner-only oversight. The normal community-facing responses stay masked.
create or replace function wired_profile_moderation.can_view_owner_audit()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.wired_admins a where a.user_id=auth.uid() and a.role='owner')
$$;
revoke all on function wired_profile_moderation.can_view_owner_audit() from public,anon;
grant execute on function wired_profile_moderation.can_view_owner_audit() to authenticated;
create or replace function public.wired_can_view_owner_audit()
returns boolean language sql stable security invoker set search_path='' as $$select wired_profile_moderation.can_view_owner_audit()$$;
revoke all on function public.wired_can_view_owner_audit() from public,anon;
grant execute on function public.wired_can_view_owner_audit() to authenticated;

-- Preserve attribution for future app-staff flag resolutions. No report evidence
-- is copied into the log; the owner can review the original case in Flag Center.
create table if not exists wired_profile_moderation.owner_flag_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 actor_role text not null check(actor_role in ('owner','admin')),
 community_id uuid,
 target_user_id uuid,
 report_id uuid not null,
 source text not null check(source in ('reports','member_profile_reports')),
 action text not null,
 created_at timestamptz not null default now()
);
alter table wired_profile_moderation.owner_flag_audit enable row level security;
revoke all on wired_profile_moderation.owner_flag_audit from public,anon,authenticated;
create or replace function wired_profile_moderation.capture_owner_flag_audit()
returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); actor_role text; item jsonb:=to_jsonb(new);
begin
 if actor is null or old.status is not distinct from new.status then return new;end if;
 select role into actor_role from public.wired_admins where user_id=actor and role in ('owner','admin');
 if actor_role is null then return new;end if;
 insert into wired_profile_moderation.owner_flag_audit(actor_id,actor_role,community_id,target_user_id,report_id,source,action)
 values(actor,actor_role,coalesce(item->>'community_id',item->>'reported_community_id')::uuid,coalesce(item->>'member_id',item->>'reported_author_id')::uuid,new.id,tg_table_name,'flag_'||new.status);
 return new;
end;$$;
revoke all on function wired_profile_moderation.capture_owner_flag_audit() from public,anon,authenticated;
drop trigger if exists capture_owner_flag_audit on public.member_profile_reports;
create trigger capture_owner_flag_audit after update of status on public.member_profile_reports for each row execute function wired_profile_moderation.capture_owner_flag_audit();
drop trigger if exists capture_owner_flag_audit on public.reports;
create trigger capture_owner_flag_audit after update of status on public.reports for each row execute function wired_profile_moderation.capture_owner_flag_audit();

-- Role snapshots for appeal decisions and flagged-message removal, whose
-- historical rows predate the owner-only audit view.
alter table wired_profile_moderation.disciplinary_appeals add column if not exists reviewer_is_administration boolean not null default false;
alter table public.member_profile_reports add column if not exists remover_is_administration boolean not null default false;
update wired_profile_moderation.disciplinary_appeals r set reviewer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=r.reviewer_id and w.role in ('owner','admin'));
update public.member_profile_reports r set remover_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=r.message_removed_by and w.role in ('owner','admin'));
create or replace function wired_profile_moderation.stamp_owner_audit_actor()
returns trigger language plpgsql security definer set search_path='' as $$
declare key text; actor uuid; stamp boolean;
begin
 key:=case tg_table_name when 'disciplinary_appeals' then 'reviewer_id' else 'message_removed_by' end;
 actor:=(to_jsonb(new)->>key)::uuid;
 if tg_op='UPDATE' then
  if actor is not distinct from (to_jsonb(old)->>key)::uuid then
   if tg_table_name='disciplinary_appeals' then new.reviewer_is_administration:=old.reviewer_is_administration;
   else new.remover_is_administration:=old.remover_is_administration;end if;
   return new;
  end if;
 end if;
 stamp:=exists(select 1 from public.wired_admins w where w.user_id=actor and w.role in ('owner','admin'));
 if tg_table_name='disciplinary_appeals' then new.reviewer_is_administration:=stamp;
 else new.remover_is_administration:=stamp;end if;
 return new;
end;$$;
revoke all on function wired_profile_moderation.stamp_owner_audit_actor() from public,anon,authenticated;
drop trigger if exists stamp_owner_audit_actor on wired_profile_moderation.disciplinary_appeals;
create trigger stamp_owner_audit_actor before insert or update on wired_profile_moderation.disciplinary_appeals for each row execute function wired_profile_moderation.stamp_owner_audit_actor();
drop trigger if exists stamp_owner_audit_actor on public.member_profile_reports;
create trigger stamp_owner_audit_actor before insert or update on public.member_profile_reports for each row execute function wired_profile_moderation.stamp_owner_audit_actor();

-- This separate owner-only API never unmasks the ordinary moderation history.
create or replace function wired_profile_moderation.owner_moderation_audit(p_search text,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare needle text:=left(lower(btrim(coalesce(p_search,''))),100);
begin
 if not wired_profile_moderation.can_view_owner_audit() then raise insufficient_privilege using message='WIRED app owner access required.';end if;
 return (with records as (
  select a.id::text as record_id,'moderation_actions'::text as source,a.community_id,a.actor_id,a.target_user_id,a.action,a.details,a.created_at,a.issuer_is_administration as app_actor
  from public.moderation_actions a
  union all
  select w.id::text,'moderation_warnings',w.community_id,w.moderator_id,w.user_id,'issue_warning',w.reason,w.created_at,w.issuer_is_administration
  from public.moderation_warnings w
  where not exists(select 1 from public.moderation_actions a where a.community_id=w.community_id and a.actor_id=w.moderator_id and a.target_user_id=w.user_id and a.action='issue_warning' and a.details is not distinct from w.reason and abs(extract(epoch from a.created_at-w.created_at))<=5)
  union all
  select a.id::text,'disciplinary_appeals',a.community_id,a.reviewer_id,a.appellant_id,'appeal_'||a.status,a.decision_reason,a.reviewed_at,a.reviewer_is_administration
  from wired_profile_moderation.disciplinary_appeals a where a.reviewed_at is not null
  union all
  select r.id::text,'member_profile_reports',r.community_id,r.message_removed_by,r.member_id,'remove_flagged_message',r.message_removal_reason,r.message_removed_at,r.remover_is_administration
  from public.member_profile_reports r where r.message_removed_at is not null
  union all
  select r.id::text,'owner_flag_audit',r.community_id,r.actor_id,r.target_user_id,r.action,'Report '||r.report_id::text||' ('||r.source||')',r.created_at,true
  from wired_profile_moderation.owner_flag_audit r
 ), selected as (
  select r.record_id,r.source,r.community_id,coalesce(c.name,'Global WIRED') as community_name,r.actor_id as issuer,
   coalesce(i.username,'Former staff member') as issuer_name,i.avatar_url as issuer_avatar_url,
   coalesce(w.role,'former staff') as issuer_current_role,false as issuer_is_administration,
   r.target_user_id,coalesce(nullif(cp.nickname,''),t.username,'Former member') as member_name,
   r.action,r.details,r.created_at
  from records r
  left join public.wired_admins w on w.user_id=r.actor_id and w.role in ('owner','admin')
  left join public.profiles i on i.id=r.actor_id
  left join public.profiles t on t.id=r.target_user_id
  left join public.communities c on c.id=r.community_id
  left join public.community_profiles cp on cp.community_id=r.community_id and cp.user_id=r.target_user_id
  where r.actor_id is not null and (r.app_actor or w.user_id is not null)
  and (needle='' or strpos(lower(coalesce(i.username,'')),needle)>0 or strpos(lower(coalesce(t.username,'')),needle)>0 or strpos(lower(coalesce(cp.nickname,'')),needle)>0 or strpos(lower(coalesce(c.name,'Global WIRED')),needle)>0 or strpos(lower(coalesce(r.action,'')),needle)>0 or strpos(lower(coalesce(r.details,'')),needle)>0)
  order by r.created_at desc nulls last,r.source,r.record_id limit 21 offset greatest(0,coalesce(p_offset,0))
 ) select coalesce(jsonb_agg(to_jsonb(selected)),'[]'::jsonb) from selected);
end;$$;
revoke all on function wired_profile_moderation.owner_moderation_audit(text,integer) from public,anon;
grant execute on function wired_profile_moderation.owner_moderation_audit(text,integer) to authenticated;
create or replace function public.wired_owner_moderation_audit(p_search text,p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$select wired_profile_moderation.owner_moderation_audit(p_search,p_offset)$$;
revoke all on function public.wired_owner_moderation_audit(text,integer) from public,anon;
grant execute on function public.wired_owner_moderation_audit(text,integer) to authenticated;

commit;
