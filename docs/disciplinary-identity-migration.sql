-- REVIEW CANDIDATE ONLY. Not applied to production. Generate a real migration
-- after staging tests and coordinated frontend rollout; old clients selecting raw actor IDs will fail.
begin;
alter table public.moderation_actions add column if not exists issuer_is_administration boolean not null default false;
alter table public.moderation_warnings add column if not exists issuer_is_administration boolean not null default false;
alter table wired_profile_moderation.community_mutes add column if not exists issuer_is_administration boolean not null default false;

-- Classify historical records using current verified roles; former admins cannot
-- be inferred reliably without historical role records. Preserve raw audit IDs.
update public.moderation_actions a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.actor_id and w.role in ('owner','admin'));
update public.moderation_warnings a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.moderator_id and w.role in ('owner','admin'));
update wired_profile_moderation.community_mutes a set issuer_is_administration=true where exists(select 1 from public.wired_admins w where w.user_id=a.issued_by and w.role in ('owner','admin'));

create or replace function wired_profile_moderation.stamp_disciplinary_issuer() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=case tg_table_name when 'moderation_actions' then (to_jsonb(new)->>'actor_id')::uuid when 'moderation_warnings' then (to_jsonb(new)->>'moderator_id')::uuid else (to_jsonb(new)->>'issued_by')::uuid end;
 if tg_op='UPDATE' then
  -- Keep historical attribution when the original issuer remains unchanged.
  if actor is not distinct from (case tg_table_name when 'moderation_actions' then (to_jsonb(old)->>'actor_id')::uuid when 'moderation_warnings' then (to_jsonb(old)->>'moderator_id')::uuid else (to_jsonb(old)->>'issued_by')::uuid end) then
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

create or replace function wired_profile_moderation.disciplinary_history(p_community uuid,p_target uuid,p_kind text,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare caller uuid:=auth.uid();
begin
 if caller is null or p_community is null or p_kind not in ('actions','warnings') then raise insufficient_privilege;end if;
 if not public.can_moderate_community(p_community) and not (p_kind='warnings' and p_target=caller) then raise insufficient_privilege;end if;
 return (with records as (
  select a.id,a.action,a.details,a.created_at,a.target_user_id as target,a.actor_id as issuer,a.issuer_is_administration from public.moderation_actions a
  where p_kind='actions' and a.community_id=p_community and (p_target is null or a.target_user_id=p_target)
  union all
  select w.id,'issue_warning',w.reason,w.created_at,w.user_id,w.moderator_id,w.issuer_is_administration from public.moderation_warnings w
  where p_kind='warnings' and w.community_id=p_community and (p_target is null or w.user_id=p_target)
 ), selected as (
  select r.id,r.action,r.details,r.details as reason,r.created_at,r.target as target_user_id,r.target as user_id,
   case when r.issuer_is_administration then null else r.issuer end as issuer,
   case when r.issuer_is_administration then 'WIRED Administration' else coalesce(nullif(ic.nickname,''),i.username,'Unknown staff') end as issuer_name,
   case when r.issuer_is_administration then null else coalesce(nullif(ic.avatar_url,''),i.avatar_url) end as issuer_avatar_url,r.issuer_is_administration,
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
 select null::uuid,b.community_id,b.user_id,null::uuid,'active_ban','Active community ban',null::timestamptz,b.expires_at,false from public.community_bans b where b.expires_at is null or b.expires_at>now()
  union all
 select null::uuid,m.community_id,m.user_id,m.issued_by,'active_mute',m.scope||': '||m.reason,m.created_at,m.expires_at,m.issuer_is_administration from wired_profile_moderation.community_mutes m where m.expires_at>now()
 ), selected as (
 select r.id,r.community_id,c.name as community_name,r.target,case when r.issuer_is_administration then null else r.issuer end as issuer,coalesce(nullif(cp.nickname,''),p.username,'Former member') as member_name,case when r.issuer_is_administration then 'WIRED Administration' else coalesce(nullif(ip.nickname,''),i.username,'Unknown staff') end as issuer_name,case when r.issuer_is_administration then null else coalesce(nullif(ip.avatar_url,''),i.avatar_url) end as issuer_avatar_url,r.issuer_is_administration,r.kind,r.details,r.created_at,r.expires_at,a.id as appeal_id,a.status as appeal_status,a.decision_reason
 from records r join public.communities c on c.id=r.community_id left join public.profiles p on p.id=r.target left join public.community_profiles cp on cp.community_id=r.community_id and cp.user_id=r.target left join public.profiles i on i.id=r.issuer left join public.community_profiles ip on ip.community_id=r.community_id and ip.user_id=r.issuer
 left join wired_profile_moderation.disciplinary_appeals a on p_self and a.source_id=r.id and a.source_kind=r.kind and a.appellant_id=actor
 where (p_community is null or r.community_id=p_community) and (not p_self or r.target=actor)
 and (p_kind='all' or r.kind=p_kind or (p_kind='ban' and r.kind='unban') or (p_kind='mute' and r.kind='unmute'))
 and (needle='' or strpos(lower(coalesce(cp.nickname,p.username,'')),needle)>0 or strpos(lower(coalesce(p.username,'')),needle)>0 or strpos(lower(coalesce(r.details,'')),needle)>0 or strpos(lower(case when r.issuer_is_administration then 'WIRED Administration' else coalesce(ip.nickname,i.username,'') end),needle)>0 or strpos(lower(c.name),needle)>0)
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
commit;
