create table public.featured_communities (
  community_id uuid primary key references public.communities(id) on delete cascade,
  position integer not null unique check (position > 0)
);

alter table public.featured_communities enable row level security;
revoke all on public.featured_communities from public, anon, authenticated;
grant select on public.featured_communities to authenticated;

create policy "Read the featured community list"
on public.featured_communities for select to authenticated
using (
  (select public.is_wired_staff())
  or exists (
    select 1 from public.communities c
    where c.id = community_id and c.visibility = 'public' and c.discoverable is not false
  )
);

-- Keep the existing home selection and order at the time of the migration.
insert into public.featured_communities (community_id, position)
select id, row_number() over (order by (lower(btrim(name)) = 'wired') desc, created_at desc, id)
from public.communities
where visibility = 'public' and discoverable is not false
order by (lower(btrim(name)) = 'wired') desc, created_at desc, id
limit 4;

create schema wired_featured_private;
grant usage on schema wired_featured_private to authenticated;

create function wired_featured_private.save_featured_communities(p_expected uuid[], p_communities uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  current_list uuid[];
begin
  if auth.uid() is null or not public.is_wired_staff() then
    raise exception 'Only WIRED owners and administrators can manage featured communities.' using errcode = '42501';
  end if;

  lock table public.featured_communities in share row exclusive mode;
  select coalesce(array_agg(community_id order by position), '{}'::uuid[])
    into current_list from public.featured_communities;
  if current_list is distinct from p_expected then
    raise exception 'The featured list changed. Reopen the manager to get the latest list.' using errcode = '40001';
  end if;

  if p_communities is null or cardinality(p_communities) <> (
    select count(distinct id) from unnest(p_communities) as requested(id)
  ) then
    raise exception 'Each featured community must be selected once.' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_communities) as requested(id)
    where not (requested.id = any(current_list))
      and not exists (
        select 1 from public.communities c
        where c.id = requested.id and c.visibility = 'public' and c.discoverable is not false
      )
  ) then
    raise exception 'Only public, discoverable communities can be added.' using errcode = '22023';
  end if;

  delete from public.featured_communities;
  insert into public.featured_communities (community_id, position)
  select id, position from unnest(p_communities) with ordinality as requested(id, position);
end;
$$;

revoke all on function wired_featured_private.save_featured_communities(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function wired_featured_private.save_featured_communities(uuid[], uuid[]) to authenticated;

create function public.save_featured_communities(p_expected uuid[], p_communities uuid[])
returns void
language sql security invoker set search_path = ''
as $$
  select wired_featured_private.save_featured_communities(p_expected, p_communities);
$$;

revoke all on function public.save_featured_communities(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.save_featured_communities(uuid[], uuid[]) to authenticated;
