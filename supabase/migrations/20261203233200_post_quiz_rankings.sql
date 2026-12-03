create function public.get_post_quiz_rankings(p_post_id uuid)
returns table(place bigint, username text, score integer, total integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  room uuid;
  creator uuid;
begin
  select p.community_id, p.author_id into room, creator
  from public.posts p
  join public.community_members m on m.community_id = p.community_id and m.user_id = viewer
  where p.id = p_post_id and p.kind = 'quiz' and not p.removed
    and pg_catalog.jsonb_typeof(p.metadata -> 'questions') = 'array'
    and (not m.banned or m.banned_until <= now())
    and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id, b.blocked_id) in ((viewer, p.author_id), (p.author_id, viewer))
    );
  if not found then
    raise exception 'Quiz rankings are unavailable.' using errcode = '42501';
  end if;

  return query
    with first_attempts as (
      select distinct on (a.user_id) a.user_id, a.score, a.total, a.completed_at
      from wired_private.post_quiz_attempts a
      where a.post_id = p_post_id and a.total > 0 and a.user_id <> creator
      order by a.user_id, a.completed_at, a.id
    )
    select rank() over (order by a.score::numeric / a.total desc),
           p.username::text, a.score, a.total
    from first_attempts a
    join public.profiles p on p.id = a.user_id
    join public.community_members m on m.community_id = room and m.user_id = a.user_id
    where (not m.banned or m.banned_until <= now())
      and not exists (
        select 1 from public.wired_user_blocks b
        where (b.blocker_id, b.blocked_id) in ((viewer, a.user_id), (a.user_id, viewer))
      )
    order by a.score::numeric / a.total desc, a.completed_at, a.user_id
    limit 50;
end;
$$;

revoke all on function public.get_post_quiz_rankings(uuid) from public, anon;
grant execute on function public.get_post_quiz_rankings(uuid) to authenticated;
