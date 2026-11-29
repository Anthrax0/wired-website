CREATE OR REPLACE FUNCTION wired_private.community_member_directory_page(p_community_id uuid, p_page integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with community as (
    select c.id, c.owner_id
    from public.communities c
    where c.id = p_community_id
      and auth.uid() is not null
      and (c.owner_id = auth.uid() or exists (
        select 1 from public.community_members m
        where m.community_id = c.id and m.user_id = auth.uid()
      ))
  ), members as (
    select m.user_id, m.role::text as role, m.joined_at
    from public.community_members m
    join community c on c.id = m.community_id
    union all
    select c.owner_id, 'owner', null
    from community c
    where c.owner_id is not null and not exists (
      select 1 from public.community_members m
      where m.community_id = c.id and m.user_id = c.owner_id
    )
  ), visible as (
    select m.* from members m
    where not exists (
      select 1 from public.community_members banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and banned.banned is true
        and (banned.banned_until is null or banned.banned_until > statement_timestamp())
    ) and not exists (
      select 1 from public.community_bans banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and (banned.expires_at is null or banned.expires_at > statement_timestamp())
    ) and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
         or (b.blocker_id = m.user_id and b.blocked_id = auth.uid())
    )
  ), roster as (
    select m.user_id, case when m.user_id = c.owner_id then 'owner' else m.role end as role, m.joined_at
    from visible m cross join community c
    where exists (select 1 from visible viewer where viewer.user_id = auth.uid())
  ), totals as (
    select count(*) as member_count, count(*) filter (where role not in ('owner','mod')) as recent_count
    from roster
  ), bounds as (
    select *, least(greatest(coalesce(p_page, 0), 0), greatest((recent_count - 1) / 30, 0)) as page
    from totals
  ), recent_page as (
    select user_id from roster where role not in ('owner','mod')
    order by joined_at desc nulls last, user_id
    limit 30 offset (select page * 30 from bounds)
  ), online as (
    select presence.user_id from wired_private.community_presence presence
    where presence.community_id = p_community_id
      and presence.last_seen >= statement_timestamp() - interval '75 seconds'
  ), selected as (
    select r.*, rp.user_id is not null as on_page, o.user_id is not null as online
    from roster r
    left join recent_page rp using (user_id)
    left join online o using (user_id)
    where r.role in ('owner','mod') or rp.user_id is not null or o.user_id is not null
  )
  select case when exists (select 1 from visible where user_id = auth.uid()) then
    jsonb_build_object('member_count', b.member_count, 'recent_count', b.recent_count, 'page', b.page, 'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'role', m.role,
        'username', coalesce(nullif(local.nickname, ''), p.username),
        'avatar_url', coalesce(nullif(local.avatar_url, ''), p.avatar_url),
        'online', m.online, 'on_page', m.on_page, 'following', f.following_id is not null
      ) order by m.joined_at desc nulls last, m.user_id)
      from selected m
      left join public.profiles p on p.id = m.user_id
      left join public.community_profiles local on local.community_id = p_community_id and local.user_id = m.user_id
      left join public.community_profile_follows f on f.community_id = p_community_id
        and f.follower_id = auth.uid() and f.following_id = m.user_id
    ), '[]'::jsonb))
  end
  from bounds b;
$function$;

create function public.get_community_member_directory_page(p_community_id uuid, p_page integer)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select wired_private.community_member_directory_page(p_community_id, p_page); $$;

revoke all on function wired_private.community_member_directory_page(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.get_community_member_directory_page(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function wired_private.community_member_directory_page(uuid, integer) to authenticated;
grant execute on function public.get_community_member_directory_page(uuid, integer) to authenticated;
