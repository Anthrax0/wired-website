-- Review and test before enabling in production. Uses the existing staff feature permission.
begin;
create table if not exists wired_private.community_featured_members (
 community_id uuid not null,
 user_id uuid not null,
 featured_at timestamptz not null default now(),
 primary key (community_id,user_id),
 foreign key (community_id,user_id) references public.community_members(community_id,user_id) on delete cascade
);
alter table wired_private.community_featured_members enable row level security;
revoke all on wired_private.community_featured_members from public,anon,authenticated;
create or replace function wired_private.featured_community_members(p_community_id uuid,p_action text,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner_id uuid; rows jsonb; can_feature boolean;
begin
 if actor is null or p_action is null or p_action not in ('list','status','feature','unfeature') then
  raise insufficient_privilege using message='Community access required.';
 end if;
 select c.owner_id into owner_id from public.communities c where c.id=p_community_id;
 if not found or exists(select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor and (b.expires_at is null or b.expires_at>now())) then
  raise insufficient_privilege using message='Community access required.';
 end if;
 if actor<>owner_id and not private.wired_active_community_member(p_community_id,actor) and not public.is_wired_staff() then
  raise insufficient_privilege using message='Community access required.';
 end if;
 can_feature:=coalesce(public.can_feature_community_posts(p_community_id),false);
 if p_action='list' then
  select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'role',m.role::text,
   'username',coalesce(nullif(l.nickname,''),p.username),'avatar_url',coalesce(nullif(l.avatar_url,''),p.avatar_url),
   'featured_at',f.featured_at,'on_page',false,'online',exists(select 1 from wired_private.community_presence x
     where x.community_id=p_community_id and x.user_id=m.user_id and x.last_seen>=statement_timestamp()-interval '75 seconds'
     and not exists(select 1 from wired_private.hidden_online_status h where h.user_id=m.user_id)),
   'following',follow.following_id is not null,'is_test_bot',coalesce(p.is_test_bot,false))
   order by f.featured_at desc,m.user_id),'[]'::jsonb) into rows
  from wired_private.community_featured_members f
  join public.community_members m on m.community_id=f.community_id and m.user_id=f.user_id
  join public.profiles p on p.id=m.user_id
  left join public.community_profiles l on l.community_id=f.community_id and l.user_id=f.user_id
  left join public.community_profile_follows follow on follow.community_id=f.community_id and follow.follower_id=actor and follow.following_id=f.user_id
  where f.community_id=p_community_id and private.wired_active_community_member(p_community_id,m.user_id)
    and public.wired_can_interact_with(m.user_id)
    and not wired_profile_moderation.community_profile_is_hidden(p_community_id,m.user_id);
  return jsonb_build_object('rows',rows);
 end if;
 if not can_feature or p_user_id is null or p_user_id=actor then
  raise insufficient_privilege using message='Community featuring permission required.';
 end if;
 if p_action='unfeature' then
  delete from wired_private.community_featured_members where community_id=p_community_id and user_id=p_user_id;
  return jsonb_build_object('featured',false);
 end if;
 if not private.wired_active_community_member(p_community_id,p_user_id)
    or not public.wired_can_interact_with(p_user_id)
    or wired_profile_moderation.community_profile_is_hidden(p_community_id,p_user_id) then
  raise insufficient_privilege using message='Choose an active, visible community member.';
 end if;
 if p_action='feature' then
  insert into wired_private.community_featured_members(community_id,user_id) values(p_community_id,p_user_id) on conflict do nothing;
 end if;
 return jsonb_build_object('featured',exists(select 1 from wired_private.community_featured_members where community_id=p_community_id and user_id=p_user_id));
end;$$;
create or replace function public.wired_featured_community_members(p_community_id uuid,p_action text,p_user_id uuid default null)
returns jsonb language sql set search_path='' begin atomic
 select wired_private.featured_community_members(p_community_id,p_action,p_user_id);
end;
revoke all on function wired_private.featured_community_members(uuid,text,uuid),public.wired_featured_community_members(uuid,text,uuid) from public,anon,authenticated;
grant execute on function wired_private.featured_community_members(uuid,text,uuid),public.wired_featured_community_members(uuid,text,uuid) to authenticated;
commit;
