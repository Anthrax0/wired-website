create or replace function public.wired_home_search(p_term text, p_scope text default 'all')
returns table (category text, id uuid, community_id uuid, title text, subtitle text, starts_at timestamptz, is_wiki boolean)
language sql stable security invoker set search_path = ''
as $$
  with input as (
    select lower(btrim(left(p_term, 120))) as term, (select auth.uid()) as viewer
  ), available as (
    select c.*, (c.owner_id = i.viewer or public.is_community_member(c.id)) as joined
    from public.communities c cross join input i
    where i.viewer is not null and i.term <> ''
      and not exists (
        select 1 from public.community_bans b
        where b.community_id = c.id and b.user_id = i.viewer
          and (b.expires_at is null or b.expires_at > now())
      )
  ), candidates as (
    select 'communities'::text as category, c.id, null::uuid as community_id, c.name as title,
      c.category as subtitle, null::timestamptz as starts_at, false as is_wiki
    from available c cross join input i
    where p_scope in ('all', 'communities')
      and (c.joined or (c.visibility = 'public' and c.discoverable is not false))
      and (strpos(lower(c.name), i.term) > 0 or strpos(lower(coalesce(c.description, '')), i.term) > 0
        or strpos(lower(coalesce(c.category, '')), i.term) > 0)
    union all
    select 'people', p.id, null, p.username, nullif(p.display_name, p.username), null, false
    from public.profiles p cross join input i
    where p_scope in ('all', 'people') and i.viewer is not null and i.term <> '' and p.id <> i.viewer
      and (strpos(lower(p.username), i.term) > 0 or strpos(lower(coalesce(p.display_name, '')), i.term) > 0)
      and public.wired_can_interact_with(p.id)
    union all
    select 'posts', p.id, c.id, coalesce(nullif(btrim(p.title), ''), left(p.body, 100), 'Post'),
      c.name || case when p.kind = 'wiki' then ' · Wiki' else ' · Post' end, null, p.kind = 'wiki'
    from available c join public.posts p on p.community_id = c.id cross join input i
    where p_scope in ('all', 'posts') and c.joined and not p.removed
      and (strpos(lower(coalesce(p.title, '')), i.term) > 0 or strpos(lower(coalesce(p.body, '')), i.term) > 0)
      and public.wired_can_interact_with(p.author_id)
    union all
    select 'events', e.id, c.id, e.title, c.name, e.starts_at, false
    from available c join public.community_events e on e.community_id = c.id cross join input i
    where p_scope in ('all', 'events') and c.joined
      and (strpos(lower(e.title), i.term) > 0 or strpos(lower(coalesce(e.description, '')), i.term) > 0)
      and public.wired_can_interact_with(e.creator_id)
  ), ranked as (
    select c.*, row_number() over (partition by c.category order by
      (lower(c.title) = i.term or lower(c.subtitle) = i.term) desc nulls last,
      (strpos(lower(c.title), i.term) = 1) desc, lower(c.title), c.id) as rank
    from candidates c cross join input i
  )
  select category, id, community_id, title, subtitle, starts_at, is_wiki from ranked
  where rank <= case when p_scope = 'all' then 8 else 30 end
  order by category, rank;
$$;
revoke all on function public.wired_home_search(text, text) from public, anon;
grant execute on function public.wired_home_search(text, text) to authenticated;
