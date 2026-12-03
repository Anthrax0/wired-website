create table wired_profile_moderation.community_wiki_catalog (
  post_id uuid primary key references public.posts(id) on delete cascade,
  category text not null check (char_length(category) between 1 and 48),
  status text not null check (status in ('pending', 'approved'))
);

alter table wired_profile_moderation.community_wiki_catalog enable row level security;
revoke all on wired_profile_moderation.community_wiki_catalog from public, anon, authenticated;

create function wired_profile_moderation.community_wiki_catalog(
  p_community_id uuid, p_action text, p_post_id uuid, p_category text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  staff boolean := public.can_moderate_community(p_community_id);
  author uuid;
  category_name text := btrim(p_category);
begin
  if actor is null or not exists (
    select 1 from public.communities c where c.id = p_community_id
      and (c.owner_id = actor or exists (
        select 1 from public.community_members m
        where m.community_id = c.id and m.user_id = actor and not coalesce(m.banned, false)
      ))
  ) or exists (
    select 1 from public.community_bans b where b.community_id = p_community_id
      and b.user_id = actor and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'Community membership required.' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return (
      select coalesce(jsonb_agg(to_jsonb(w) order by w.category, p.title), '[]'::jsonb)
      from wired_profile_moderation.community_wiki_catalog w
      join public.posts p on p.id = w.post_id
      where p.community_id = p_community_id and p.kind = 'wiki' and not p.removed
        and public.wired_can_interact_with(p.author_id)
        and (w.status = 'approved' or staff or p.author_id = actor)
    );
  end if;

  select p.author_id into author from public.posts p
  where p.id = p_post_id and p.community_id = p_community_id and p.kind = 'wiki' and not p.removed
    and public.wired_can_interact_with(p.author_id)
  for update;
  if not found then raise exception 'Wiki entry unavailable.' using errcode = '22023'; end if;

  if p_action = 'submit' then
    if author is distinct from actor then
      raise exception 'Only the author can submit this wiki.' using errcode = '42501';
    end if;
    if category_name is null or char_length(category_name) not between 1 and 48 then
      raise exception 'Enter a category between 1 and 48 characters.' using errcode = '22023';
    end if;
    insert into wired_profile_moderation.community_wiki_catalog (post_id, category, status)
    values (p_post_id, category_name, 'pending')
    on conflict (post_id) do nothing;
    return null;
  end if;

  if staff is not true then
    raise exception 'Community staff access required.' using errcode = '42501';
  end if;
  if p_action = 'approve' then
    update wired_profile_moderation.community_wiki_catalog
    set status = 'approved' where post_id = p_post_id and status = 'pending';
  elsif p_action in ('decline', 'remove') then
    delete from wired_profile_moderation.community_wiki_catalog where post_id = p_post_id
      and status = case when p_action = 'decline' then 'pending' else 'approved' end;
  else
    raise exception 'Invalid wiki catalog action.' using errcode = '22023';
  end if;

  if not found then raise exception 'The submission already changed. Reopen the catalog to refresh.'; end if;
  insert into public.moderation_actions (community_id, actor_id, action, details)
  values (p_community_id, actor, 'wiki_' || p_action, 'Wiki ' || p_post_id::text);
  return null;
end;
$$;

revoke all on function wired_profile_moderation.community_wiki_catalog(uuid, text, uuid, text) from public, anon;
grant execute on function wired_profile_moderation.community_wiki_catalog(uuid, text, uuid, text) to authenticated;

create function public.community_wiki_catalog(
  p_community_id uuid, p_action text, p_post_id uuid default null, p_category text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.community_wiki_catalog(p_community_id, p_action, p_post_id, p_category);
$$;

revoke all on function public.community_wiki_catalog(uuid, text, uuid, text) from public, anon;
grant execute on function public.community_wiki_catalog(uuid, text, uuid, text) to authenticated;
