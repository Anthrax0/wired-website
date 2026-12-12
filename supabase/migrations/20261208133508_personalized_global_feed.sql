create or replace function wired_private.personalized_global_feed(p_mode text,p_before timestamptz,p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sign in to view your feed' using errcode='42501';end if;
 if p_mode is null or p_mode not in ('following','communities','discover') or (p_before is null)<>(p_before_id is null) then raise exception 'Invalid feed selection' using errcode='22023';end if;
 return (select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id desc),'[]'::jsonb) from (
  select p.id,p.community_id,c.name as community_name,p.title,p.kind,p.created_at,
  coalesce(nullif(cp.nickname,''),pr.username,'WIRED member') as author,
  coalesce(nullif(cp.avatar_url,''),pr.avatar_url) as avatar_url,
  membership.joined,
  case when membership.joined then left(coalesce(p.body,''),260) else null end as excerpt
  from public.posts p join public.communities c on c.id=p.community_id join public.profiles pr on pr.id=p.author_id
  left join public.community_profiles cp on cp.community_id=p.community_id and cp.user_id=p.author_id
  cross join lateral (select wired_private.can_access_saved_community_posts(p.community_id) as joined) membership
  where not p.removed and public.wired_can_interact_with(p.author_id)
  and not exists(select 1 from public.blocks b where (b.blocker_id=actor and b.blocked_id=p.author_id) or (b.blocker_id=p.author_id and b.blocked_id=actor))
  and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=actor and (b.expires_at is null or b.expires_at>now()))
  and not exists(select 1 from public.community_members m where m.community_id=c.id and m.user_id=actor and (m.banned or m.banned_until>now()))
  and (p_before is null or (p.created_at,p.id)<(p_before,p_before_id))
  and (case p_mode when 'communities' then membership.joined when 'following' then membership.joined and exists(select 1 from public.profile_follows f where f.follower_id=actor and f.following_id=p.author_id) when 'discover' then c.visibility='public' and c.discoverable is true else false end)
  order by p.created_at desc,p.id desc limit 21
 ) q);
end; $$;
revoke all on function wired_private.personalized_global_feed(text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function wired_private.personalized_global_feed(text,timestamptz,uuid) to authenticated;
create or replace function public.wired_personalized_global_feed(p_mode text default 'communities',p_before timestamptz default null,p_before_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$ select wired_private.personalized_global_feed(p_mode,p_before,p_before_id); $$;
revoke all on function public.wired_personalized_global_feed(text,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.wired_personalized_global_feed(text,timestamptz,uuid) to authenticated;;
