create table wired_profile_moderation.community_curators (
  community_id uuid not null,
  user_id uuid not null,
  primary key (community_id, user_id),
  foreign key (community_id, user_id) references public.community_members(community_id,user_id) on delete cascade
);
alter table wired_profile_moderation.community_curators enable row level security;
revoke all on wired_profile_moderation.community_curators from public, anon, authenticated;

create function wired_profile_moderation.is_community_curator(p_community_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from wired_profile_moderation.community_curators r
    join public.community_members m using (community_id,user_id)
    where r.community_id=p_community_id and r.user_id=auth.uid() and m.role='member'
      and not coalesce(m.banned,false) and (m.banned_until is null or m.banned_until<=now())
      and not exists (
        select 1 from public.community_bans b where b.community_id=r.community_id and b.user_id=r.user_id
          and (b.expires_at is null or b.expires_at>now())
      )
  );
$$;

create function public.is_community_curator(p_community_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$ select wired_profile_moderation.is_community_curator(p_community_id); $$;

create or replace function public.can_feature_community_posts(p_community_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select public.is_wired_staff() or public.can_moderate_community(p_community_id)
    or case when auth.uid() is not null then public.is_community_curator(p_community_id) else false end;
$$;

create function wired_profile_moderation.manage_community_curators(
  p_community_id uuid, p_user_id uuid, p_enabled boolean
)
returns uuid[] language plpgsql security definer set search_path = ''
as $$
declare actor uuid := auth.uid();
begin
  perform 1 from public.communities c where c.id=p_community_id and c.owner_id=actor for share;
  if not found or exists (
    select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor
      and (b.expires_at is null or b.expires_at>now())
  ) then raise exception 'Only the community owner can manage Curators.' using errcode='42501'; end if;

  if p_user_id is not null then
    if p_enabled is true then
      perform 1 from public.community_members m where m.community_id=p_community_id
        and m.user_id=p_user_id and m.role='member' and not coalesce(m.banned,false)
        and (m.banned_until is null or m.banned_until<=now()) for share;
      if not found then raise exception 'Choose an active community member.' using errcode='22023'; end if;
      insert into wired_profile_moderation.community_curators values (p_community_id,p_user_id)
      on conflict do nothing;
    elsif p_enabled is false then
      delete from wired_profile_moderation.community_curators
      where community_id=p_community_id and user_id=p_user_id;
    else
      raise exception 'Choose whether to grant or remove the role.' using errcode='22023';
    end if;
    if found then
      insert into public.moderation_actions (community_id,actor_id,target_user_id,action)
      values (p_community_id,actor,p_user_id,case when p_enabled then 'grant_curator' else 'remove_curator' end);
    end if;
  end if;

  return array(select r.user_id from wired_profile_moderation.community_curators r where r.community_id=p_community_id);
end;
$$;

create function public.manage_community_curators(
  p_community_id uuid, p_user_id uuid default null, p_enabled boolean default null
)
returns uuid[] language sql security invoker set search_path = ''
as $$ select wired_profile_moderation.manage_community_curators(p_community_id,p_user_id,p_enabled); $$;

create function wired_profile_moderation.review_community_post_flags(p_community_id uuid,p_report_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_community_curator(p_community_id) then
    raise exception 'Curator access required.' using errcode='42501';
  end if;
  if p_report_id is null then
    return (select coalesce(jsonb_agg(to_jsonb(item)),'[]'::jsonb) from (
      select r.id,r.reason,p.title from public.reports r join public.posts p on p.id::text=r.target_id
      where r.status='open' and r.target_type='post' and p.community_id=p_community_id
      order by r.created_at desc limit 100
    ) item);
  end if;
  update public.reports r set status='resolved'
  where r.id=p_report_id and r.status='open' and r.target_type='post' and exists (
    select 1 from public.posts p where p.id::text=r.target_id and p.community_id=p_community_id
  );
  if not found then raise exception 'Open post flag unavailable.' using errcode='22023'; end if;
  insert into public.moderation_actions (community_id,actor_id,action,details)
  values (p_community_id,auth.uid(),'resolve_report','Report '||p_report_id::text||' resolved');
  return null;
end;
$$;

create function public.review_community_post_flags(p_community_id uuid,p_report_id uuid default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select wired_profile_moderation.review_community_post_flags(p_community_id,p_report_id); $$;

revoke all on function public.is_community_curator(uuid) from public, anon;
grant execute on function public.is_community_curator(uuid) to authenticated;
revoke all on function wired_profile_moderation.is_community_curator(uuid) from public, anon;
grant execute on function wired_profile_moderation.is_community_curator(uuid) to authenticated;
revoke all on function public.manage_community_curators(uuid,uuid,boolean) from public, anon;
grant execute on function public.manage_community_curators(uuid,uuid,boolean) to authenticated;
revoke all on function wired_profile_moderation.manage_community_curators(uuid,uuid,boolean) from public, anon;
grant execute on function wired_profile_moderation.manage_community_curators(uuid,uuid,boolean) to authenticated;
revoke all on function public.review_community_post_flags(uuid,uuid) from public, anon;
grant execute on function public.review_community_post_flags(uuid,uuid) to authenticated;
revoke all on function wired_profile_moderation.review_community_post_flags(uuid,uuid) from public, anon;
grant execute on function wired_profile_moderation.review_community_post_flags(uuid,uuid) to authenticated;

create or replace function wired_profile_moderation.community_wiki_catalog(
  p_community_id uuid, p_action text, p_post_id uuid, p_category text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  staff boolean := public.can_moderate_community(p_community_id) or public.is_community_curator(p_community_id);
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
