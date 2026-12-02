create function wired_profile_moderation.community_staff_statistics(p_community_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  since timestamptz := statement_timestamp() - interval '7 days';
  result jsonb;
begin
  if actor is null or p_community_id is null
     or not public.can_moderate_community(p_community_id)
     or not exists (select 1 from public.communities c where c.id = p_community_id)
     or exists (
       select 1 from public.community_bans b
       where b.community_id = p_community_id and b.user_id = actor
         and (b.expires_at is null or b.expires_at > statement_timestamp())
     ) then
    raise exception 'Community staff access required.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'members', count(*),
    'recentJoins', count(*) filter (where m.joined_at >= since)
  ) into result
  from public.community_members m
  where m.community_id = p_community_id
    and not coalesce(m.banned, false)
    and not exists (
      select 1 from public.community_bans b
      where b.community_id = p_community_id and b.user_id = m.user_id
        and (b.expires_at is null or b.expires_at > statement_timestamp())
    );

  return result || (select jsonb_build_object(
    'recentPosts', count(*),
    'recentAuthors', count(distinct p.author_id)
  ) from public.posts p
  where p.community_id = p_community_id and not p.removed and p.created_at >= since);
end;
$$;

revoke all on function wired_profile_moderation.community_staff_statistics(uuid) from public, anon;
grant execute on function wired_profile_moderation.community_staff_statistics(uuid) to authenticated;

create function public.community_staff_statistics(p_community_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.community_staff_statistics(p_community_id);
$$;

revoke all on function public.community_staff_statistics(uuid) from public, anon;
grant execute on function public.community_staff_statistics(uuid) to authenticated;
