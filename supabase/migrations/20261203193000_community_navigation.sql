create table wired_profile_moderation.community_navigation (
  community_id uuid primary key references public.communities(id) on delete cascade,
  modules text[] not null
);

alter table wired_profile_moderation.community_navigation enable row level security;
revoke all on wired_profile_moderation.community_navigation from public, anon, authenticated;

create function wired_profile_moderation.community_navigation(
  p_community_id uuid, p_modules text[]
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  allowed constant text[] := array['featured', 'activities', 'wiki', 'events', 'members', 'online', 'guidelines'];
  result text[];
begin
  if actor is null or exists (
    select 1 from public.community_bans b
    where b.community_id = p_community_id and b.user_id = actor
      and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'Community access required.' using errcode = '42501';
  end if;

  if p_modules is null then
    if not exists (
      select 1 from public.communities c where c.id = p_community_id
        and (c.owner_id = actor or exists (
          select 1 from public.community_members m
          where m.community_id = c.id and m.user_id = actor and not coalesce(m.banned, false)
        ))
    ) then
      return null;
    end if;

    select n.modules into result
    from wired_profile_moderation.community_navigation n where n.community_id = p_community_id;
    return result;
  end if;

  perform 1 from public.communities c
  where c.id = p_community_id and c.owner_id = actor
  for update;
  if not found then
    raise exception 'Only the community owner can change navigation.' using errcode = '42501';
  end if;

  if coalesce(array_ndims(p_modules), 1) <> 1
     or cardinality(p_modules) > cardinality(allowed)
     or not (p_modules <@ allowed)
     or cardinality(p_modules) <> (select count(distinct section) from unnest(p_modules) as entry(section)) then
    raise exception 'Choose a valid set of community sections.' using errcode = '22023';
  end if;

  insert into wired_profile_moderation.community_navigation (community_id, modules)
  values (p_community_id, p_modules)
  on conflict (community_id) do update set modules = excluded.modules;
  return p_modules;
end;
$$;

revoke all on function wired_profile_moderation.community_navigation(uuid, text[]) from public, anon;
grant execute on function wired_profile_moderation.community_navigation(uuid, text[]) to authenticated;

create function public.community_navigation(p_community_id uuid, p_modules text[] default null)
returns text[]
language sql
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.community_navigation(p_community_id, p_modules);
$$;

revoke all on function public.community_navigation(uuid, text[]) from public, anon;
grant execute on function public.community_navigation(uuid, text[]) to authenticated;
