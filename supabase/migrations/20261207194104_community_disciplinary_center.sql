create table wired_profile_moderation.disciplinary_appeals (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references public.communities(id) on delete cascade,
 appellant_id uuid not null references public.profiles(id) on delete cascade,
 source_kind text not null check(source_kind in ('warning','strike','ban')),
 source_id uuid not null,
 issuer_id uuid,
 reason text not null check(char_length(reason) between 1 and 1000),
 status text not null default 'pending' check(status in ('pending','upheld','accepted')),
 decision_reason text,
 reviewer_id uuid,
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 unique(source_kind,source_id,appellant_id)
);
alter table wired_profile_moderation.disciplinary_appeals enable row level security;
revoke all on wired_profile_moderation.disciplinary_appeals from public,anon,authenticated;
create function wired_profile_moderation.disciplinary_records(p_community uuid,p_kind text,p_search text,p_offset integer,p_self boolean) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); needle text:=left(lower(btrim(coalesce(p_search,''))),100);
begin
 if actor is null or p_self is null or (not p_self and (p_community is null or not (public.can_moderate_community(p_community) or public.is_wired_staff()))) then raise insufficient_privilege using message='Disciplinary records unavailable.'; end if;
 if p_kind not in ('all','warning','strike','ban','active_ban') then raise invalid_parameter_value using message='Invalid record filter.'; end if;
 return (with records as (
 select w.id,w.community_id,w.user_id as target,w.moderator_id as issuer,'warning'::text as kind,w.reason as details,w.created_at,null::timestamptz as expires_at from public.moderation_warnings w
 union all
 select a.id,a.community_id,a.target_user_id,a.actor_id,case a.action when 'issue_strike' then 'strike' when 'ban_member' then 'ban' else 'unban' end,a.details,a.created_at,null::timestamptz from public.moderation_actions a where a.action in ('issue_strike','ban_member','unban_member')
 union all
 select null::uuid,b.community_id,b.user_id,null::uuid,'active_ban','Active community ban',null::timestamptz,b.expires_at from public.community_bans b where b.expires_at is null or b.expires_at>now()
 ), selected as (
 select r.id,r.community_id,c.name as community_name,r.target,r.issuer,coalesce(nullif(cp.nickname,''),p.username,'Former member') as member_name,coalesce(nullif(ip.nickname,''),i.username,'Unknown staff') as issuer_name,r.kind,r.details,r.created_at,r.expires_at,a.id as appeal_id,a.status as appeal_status,a.decision_reason
 from records r join public.communities c on c.id=r.community_id left join public.profiles p on p.id=r.target left join public.community_profiles cp on cp.community_id=r.community_id and cp.user_id=r.target left join public.profiles i on i.id=r.issuer left join public.community_profiles ip on ip.community_id=r.community_id and ip.user_id=r.issuer
 left join wired_profile_moderation.disciplinary_appeals a on p_self and a.source_id=r.id and a.source_kind=r.kind and a.appellant_id=actor
 where (p_community is null or r.community_id=p_community) and (not p_self or r.target=actor)
 and (p_kind='all' or r.kind=p_kind or (p_kind='ban' and r.kind='unban'))
 and (needle='' or strpos(lower(coalesce(cp.nickname,p.username,'')),needle)>0 or strpos(lower(coalesce(p.username,'')),needle)>0 or strpos(lower(coalesce(r.details,'')),needle)>0 or strpos(lower(coalesce(ip.nickname,i.username,'')),needle)>0 or strpos(lower(c.name),needle)>0)
 order by (r.kind='active_ban') desc,r.created_at desc nulls last,r.id,r.target limit 21 offset greatest(0,coalesce(p_offset,0))
 ) select coalesce(jsonb_agg(to_jsonb(selected)),'[]'::jsonb) from selected);
end; $$;
revoke all on function wired_profile_moderation.disciplinary_records(uuid,text,text,integer,boolean) from public,anon;
grant execute on function wired_profile_moderation.disciplinary_records(uuid,text,text,integer,boolean) to authenticated;
create function public.wired_disciplinary_records(p_community uuid default null,p_kind text default 'all',p_search text default '',p_offset integer default 0,p_self boolean default false) returns jsonb language sql stable security invoker set search_path='' as $$ select wired_profile_moderation.disciplinary_records(p_community,p_kind,p_search,p_offset,p_self); $$;
revoke all on function public.wired_disciplinary_records(uuid,text,text,integer,boolean) from public,anon;
grant execute on function public.wired_disciplinary_records(uuid,text,text,integer,boolean) to authenticated;
create function wired_profile_moderation.disciplinary_appeal(p_action text,p_kind text,p_record uuid,p_reason text,p_status text,p_offset integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); cid uuid; issuer uuid; target uuid; reason text:=btrim(p_reason);
begin
 if actor is null then raise insufficient_privilege; end if;
 if p_action='submit' then
  if p_kind='warning' then select community_id,moderator_id,user_id into cid,issuer,target from public.moderation_warnings where id=p_record;
  elsif p_kind in ('strike','ban') then select community_id,actor_id,target_user_id into cid,issuer,target from public.moderation_actions where id=p_record and action=case p_kind when 'strike' then 'issue_strike' else 'ban_member' end;
  else raise invalid_parameter_value using message='This record cannot be appealed.'; end if;
  if cid is null or target is distinct from actor then raise insufficient_privilege using message='You may only appeal your own sanctions.'; end if;
  if reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter an appeal reason of 1–1000 characters.'; end if;
  insert into wired_profile_moderation.disciplinary_appeals(community_id,appellant_id,source_kind,source_id,issuer_id,reason) values(cid,actor,p_kind,p_record,issuer,reason);
  return null;
 end if;
 if not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator access required.'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select a.id,a.community_id,c.name as community_name,a.appellant_id,p.username as appellant_name,a.source_kind,a.source_id,a.issuer_id,i.username as issuer_name,a.reason,a.status,a.decision_reason,a.created_at,a.reviewed_at,coalesce(w.reason,m.details) as sanction_reason from wired_profile_moderation.disciplinary_appeals a join public.communities c on c.id=a.community_id left join public.profiles p on p.id=a.appellant_id left join public.profiles i on i.id=a.issuer_id left join public.moderation_warnings w on a.source_kind='warning' and w.id=a.source_id left join public.moderation_actions m on a.source_kind in ('strike','ban') and m.id=a.source_id where (p_status='all' or a.status=p_status) and a.issuer_id is distinct from actor and a.appellant_id<>actor order by a.created_at desc,a.id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action<>'review' or p_status not in ('upheld','accepted') or reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter a decision and reason.'; end if;
 update wired_profile_moderation.disciplinary_appeals set status=p_status,decision_reason=reason,reviewer_id=actor,reviewed_at=now() where id=p_record and status='pending' and issuer_id is distinct from actor and appellant_id<>actor;
 if not found then raise insufficient_privilege using message='This appeal is not available for your review.'; end if;
 return null;
end; $$;
revoke all on function wired_profile_moderation.disciplinary_appeal(text,text,uuid,text,text,integer) from public,anon;
grant execute on function wired_profile_moderation.disciplinary_appeal(text,text,uuid,text,text,integer) to authenticated;
create function public.wired_disciplinary_appeal(p_action text,p_kind text default null,p_record uuid default null,p_reason text default null,p_status text default 'pending',p_offset integer default 0) returns jsonb language sql security invoker set search_path='' as $$ select wired_profile_moderation.disciplinary_appeal(p_action,p_kind,p_record,p_reason,p_status,p_offset); $$;
revoke all on function public.wired_disciplinary_appeal(text,text,uuid,text,text,integer) from public,anon;
grant execute on function public.wired_disciplinary_appeal(text,text,uuid,text,text,integer) to authenticated;
