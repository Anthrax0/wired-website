CREATE OR REPLACE FUNCTION wired_featured_private.save_featured_communities(p_expected uuid[], p_communities uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  delete from public.featured_communities
  where community_id = any(current_list);
  insert into public.featured_communities (community_id, position)
  select id, position from unnest(p_communities) with ordinality as requested(id, position);
end;
$function$;
