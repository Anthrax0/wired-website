create table wired_private.community_welcome_team (
 community_id uuid not null,
 user_id uuid not null,
 appointed_by uuid references public.profiles(id) on delete set null,
 appointed_at timestamptz not null default now(),
 primary key(community_id,user_id),
 foreign key(community_id,user_id) references public.community_members(community_id,user_id) on delete cascade
);
alter table wired_private.community_welcome_team enable row level security;
revoke all on wired_private.community_welcome_team from public,anon,authenticated;
create or replace function wired_private.community_welcome_committee(p_community_id uuid,p_action text,p_target uuid,p_search text,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); staff boolean;
begin
 if actor is null or not wired_private.can_access_saved_community_posts(p_community_id) then raise exception 'Community membership required' using errcode='42501'; end if;
 staff:=public.can_moderate_community(p_community_id);
 if p_action='resign' then
  delete from wired_private.community_welcome_team where community_id=p_community_id and user_id=actor;
 elsif p_action in ('appoint','remove') then
  if not staff then raise exception 'Community staff access required' using errcode='42501'; end if;
  if p_action='appoint' then
   if p_target is null or not private.wired_active_community_member(p_community_id,p_target) or not public.wired_can_interact_with(p_target) or not exists(select 1 from public.profiles where id=p_target and not coalesce(is_test_bot,false)) then raise exception 'Choose an eligible human member'; end if;
   perform pg_advisory_xact_lock(hashtextextended('welcome:'||p_community_id::text,0));
   if (select count(*) from wired_private.community_welcome_team where community_id=p_community_id)>=30 and not exists(select 1 from wired_private.community_welcome_team where community_id=p_community_id and user_id=p_target) then raise exception 'Up to 30 welcome team members allowed'; end if;
   insert into wired_private.community_welcome_team(community_id,user_id,appointed_by) values(p_community_id,p_target,actor) on conflict do nothing;
  else
   delete from wired_private.community_welcome_team where community_id=p_community_id and user_id=p_target;
  end if;
 elsif p_action not in ('list','candidates') or p_action is null then raise exception 'Invalid welcome team action';
 end if;
 if p_action='candidates' then
  if not staff then raise exception 'Community staff access required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) order by lower(r.name),r.id),'[]'::jsonb) from (
    select m.user_id as id,coalesce(nullif(cp.nickname,''),p.username,'WIRED member') as name,
     exists(select 1 from wired_private.community_welcome_team w where w.community_id=m.community_id and w.user_id=m.user_id) as assigned
    from public.community_members m join public.profiles p on p.id=m.user_id left join public.community_profiles cp on cp.community_id=m.community_id and cp.user_id=m.user_id
    where m.community_id=p_community_id and not coalesce(p.is_test_bot,false) and private.wired_active_community_member(m.community_id,m.user_id) and public.wired_can_interact_with(m.user_id)
    and (strpos(lower(coalesce(nullif(cp.nickname,''),p.username,'')),lower(left(coalesce(p_search,''),80)))>0 or coalesce(p_search,'')='')
    order by lower(coalesce(nullif(cp.nickname,''),p.username,'WIRED member')),m.user_id limit 21 offset greatest(0,least(coalesce(p_offset,0),100000))
  ) r);
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',w.user_id,'name',coalesce(nullif(cp.nickname,''),p.username,'WIRED member'),'avatar_url',coalesce(nullif(cp.avatar_url,''),p.avatar_url)) order by w.appointed_at,w.user_id),'[]'::jsonb)
  from wired_private.community_welcome_team w join public.profiles p on p.id=w.user_id left join public.community_profiles cp on cp.community_id=w.community_id and cp.user_id=w.user_id
  where w.community_id=p_community_id and private.wired_active_community_member(w.community_id,w.user_id) and not coalesce(p.is_test_bot,false) and public.wired_can_interact_with(w.user_id));
end; $$;
revoke all on function wired_private.community_welcome_committee(uuid,text,uuid,text,integer) from public,anon,authenticated;
grant execute on function wired_private.community_welcome_committee(uuid,text,uuid,text,integer) to authenticated;
create or replace function public.wired_community_welcome_committee(p_community_id uuid,p_action text default 'list',p_target uuid default null,p_search text default '',p_offset integer default 0)
returns jsonb language sql security invoker set search_path='' as $$ select wired_private.community_welcome_committee(p_community_id,p_action,p_target,p_search,p_offset); $$;
revoke all on function public.wired_community_welcome_committee(uuid,text,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.wired_community_welcome_committee(uuid,text,uuid,text,integer) to authenticated;;
