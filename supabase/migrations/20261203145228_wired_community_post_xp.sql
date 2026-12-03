create function public.wired_community_activity_totals(p_community_id uuid, p_member_id uuid default null)
returns table (user_id uuid, username text, avatar_url text, points bigint, checkins bigint)
language sql stable security invoker set search_path = ''
as $$
 with activity as (
  select c.user_id, coalesce(sum(c.points),0)::bigint as points, count(*) as checkins
  from public.community_checkins c
  where c.community_id = p_community_id and (p_member_id is null or c.user_id = p_member_id)
  group by c.user_id
  union all
  select p.author_id, count(*), 0::bigint
  from public.posts p
  where p.community_id = p_community_id and p.removed is false and p.author_id is not null
    and (p_member_id is null or p.author_id = p_member_id)
  group by p.author_id
 )
 select a.user_id, coalesce(pr.username::text,'WIRED member'), pr.avatar_url::text,
        sum(a.points)::bigint, sum(a.checkins)::bigint
 from activity a
 left join public.profiles pr on pr.id = a.user_id
 group by a.user_id, pr.username, pr.avatar_url
 order by sum(a.points) desc, sum(a.checkins) desc, a.user_id
 limit 20
$$;
revoke execute on function public.wired_community_activity_totals(uuid,uuid) from public, anon, authenticated;
grant execute on function public.wired_community_activity_totals(uuid,uuid) to service_role;
