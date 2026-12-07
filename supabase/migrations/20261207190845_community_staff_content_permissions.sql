create table public.community_staff_permission_settings (
 community_id uuid primary key references public.communities(id) on delete cascade,
 leader_disabled text[] not null default '{}',
 curator_disabled text[] not null default '{}',
 check (leader_disabled <@ array['feature','categories','wiki']::text[] and array_position(leader_disabled,null) is null),
 check (curator_disabled <@ array['feature','categories','wiki','curator_flags']::text[] and array_position(curator_disabled,null) is null)
);
alter table public.community_staff_permission_settings enable row level security;
revoke all on public.community_staff_permission_settings from public,anon,authenticated;
grant select,insert,update on public.community_staff_permission_settings to authenticated;
create policy "Staff permissions readable by members" on public.community_staff_permission_settings for select to authenticated using (public.is_community_member(community_id) or exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create policy "Owner creates staff permissions" on public.community_staff_permission_settings for insert to authenticated with check (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create policy "Owner changes staff permissions" on public.community_staff_permission_settings for update to authenticated using (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid()))) with check (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create function wired_profile_moderation.staff_content_permission(p_community uuid,p_permission text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); disabled text[];
begin
 if actor is null or p_permission is null or p_permission not in ('feature','categories','wiki','curator_flags') then return false; end if;
 if public.is_wired_staff() or exists(select 1 from public.communities where id=p_community and owner_id=actor) then return true; end if;
 if exists(select 1 from public.community_bans where community_id=p_community and user_id=actor and (expires_at is null or expires_at>now())) then return false; end if;
 if exists(select 1 from public.community_members where community_id=p_community and user_id=actor and role in ('owner','mod') and not coalesce(banned,false) and (banned_until is null or banned_until<=now())) then
  select leader_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 elsif public.is_community_curator(p_community) then
  select curator_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 else return false;
 end if;
 return not (p_permission=any(coalesce(disabled,'{}'::text[])));
end; $$;
revoke all on function wired_profile_moderation.staff_content_permission(uuid,text) from public,anon;
grant execute on function wired_profile_moderation.staff_content_permission(uuid,text) to authenticated,service_role;
CREATE OR REPLACE FUNCTION public.can_feature_community_posts(p_community_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select public.is_wired_staff() or ((public.can_moderate_community(p_community_id)
    or case when auth.uid() is not null then public.is_community_curator(p_community_id) else false end) and wired_profile_moderation.staff_content_permission(p_community_id,'feature'));
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.community_wiki_catalog(p_community_id uuid, p_action text, p_post_id uuid, p_category text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  staff boolean := (public.can_moderate_community(p_community_id) or public.is_community_curator(p_community_id)) and wired_profile_moderation.staff_content_permission(p_community_id,'wiki');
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
    perform 1 from wired_profile_moderation.community_categories c
      where c.community_id=p_community_id and c.kind='wiki' and lower(c.name)=lower(category_name)
      for share;
    if not found then raise exception 'Choose a category from the wiki catalog.' using errcode='22023'; end if;
    select c.name into category_name from wired_profile_moderation.community_categories c
      where c.community_id=p_community_id and c.kind='wiki' and lower(c.name)=lower(category_name);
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
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.review_community_post_flags(p_community_id uuid, p_report_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (public.is_community_curator(p_community_id) and wired_profile_moderation.staff_content_permission(p_community_id,'curator_flags')) then raise exception 'Curator access required.' using errcode='42501';end if;
 if p_report_id is null then
  return (select coalesce(jsonb_agg(to_jsonb(item)),'[]'::jsonb) from (
   select r.id,r.reason,p.title from public.reports r join public.posts p on p.id::text=r.target_id
   where r.status='open' and r.target_type='post' and p.community_id=p_community_id and not r.app_review_only
   order by r.created_at desc limit 100
  ) item);
 end if;
 update public.reports r set status='resolved' where r.id=p_report_id and r.status='open' and r.target_type='post' and not r.app_review_only and exists(select 1 from public.posts p where p.id::text=r.target_id and p.community_id=p_community_id);
 if not found then raise exception 'Open post flag unavailable.' using errcode='22023';end if;
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community_id,auth.uid(),'resolve_report','Report '||p_report_id::text||' resolved');
 return null;
end;
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.community_content_categories(p_community_id uuid, p_action text, p_category_id uuid, p_kind text, p_name text, p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  category wired_profile_moderation.community_categories%rowtype;
  proposed text := btrim(p_name);
begin
  if actor is null or not exists (
    select 1 from public.communities c where c.id=p_community_id and (c.owner_id=actor or exists (
      select 1 from public.community_members m where m.community_id=c.id and m.user_id=actor
        and not coalesce(m.banned,false) and (m.banned_until is null or m.banned_until<=now())
    ))
  ) or exists (
    select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor
      and (b.expires_at is null or b.expires_at>now())
  ) then raise exception 'Community membership required.' using errcode='42501'; end if;

  if p_action='list' then
    return jsonb_build_object(
      'categories',(select coalesce(jsonb_agg(to_jsonb(c) order by c.kind,lower(c.name)),'[]')
        from wired_profile_moderation.community_categories c where c.community_id=p_community_id),
      'topics',(select coalesce(jsonb_object_agg(t.post_id,t.category_id),'{}')
        from wired_profile_moderation.community_post_topics t join public.posts p on p.id=t.post_id
        where p.community_id=p_community_id and not p.removed and public.wired_can_interact_with(p.author_id))
    );
  end if;
  if not ((public.can_moderate_community(p_community_id) or public.is_community_curator(p_community_id)) and wired_profile_moderation.staff_content_permission(p_community_id,'categories')) then
    raise exception 'Community staff access required.' using errcode='42501';
  end if;

  if p_action in ('create','rename') and (proposed is null or char_length(proposed) not between 1 and 48) then
    raise exception 'Enter a category name of 1 to 48 characters.' using errcode='22023';
  end if;
  if p_action='create' then
    if p_kind is null or p_kind not in ('wiki','topic') then
      raise exception 'Choose Wiki or Topic.' using errcode='22023';
    end if;
    insert into wired_profile_moderation.community_categories (community_id,kind,name)
    values (p_community_id,p_kind,proposed);
    return null;
  end if;

  if p_action='assign' then
    perform 1 from public.posts p where p.id=p_post_id and p.community_id=p_community_id
      and not p.removed and public.wired_can_interact_with(p.author_id) for update;
    if not found then raise exception 'Post unavailable.' using errcode='22023'; end if;
    if p_category_id is null then
      delete from wired_profile_moderation.community_post_topics where post_id=p_post_id;
      return null;
    end if;
    perform 1 from wired_profile_moderation.community_categories c
      where c.id=p_category_id and c.community_id=p_community_id and c.kind='topic' for share;
    if not found then raise exception 'Topic unavailable.' using errcode='22023'; end if;
    insert into wired_profile_moderation.community_post_topics values (p_post_id,p_category_id)
    on conflict (post_id) do update set category_id=excluded.category_id;
    return null;
  end if;

  select c.* into category from wired_profile_moderation.community_categories c
    where c.id=p_category_id and c.community_id=p_community_id for update;
  if not found then raise exception 'Category unavailable.' using errcode='22023'; end if;
  if p_action='rename' then
    update wired_profile_moderation.community_categories set name=proposed where id=category.id;
    if category.kind='wiki' then
      update wired_profile_moderation.community_wiki_catalog w set category=proposed
      from public.posts p where p.id=w.post_id and p.community_id=p_community_id and w.category=category.name;
    end if;
  elsif p_action='delete' then
    if exists(select 1 from wired_profile_moderation.community_post_topics t where t.category_id=category.id)
      or (category.kind='wiki' and exists (
        select 1 from wired_profile_moderation.community_wiki_catalog w join public.posts p on p.id=w.post_id
        where p.community_id=p_community_id and w.category=category.name
      )) then raise exception 'Remove entries from this category before deleting it.' using errcode='22023'; end if;
    delete from wired_profile_moderation.community_categories where id=category.id;
  else
    raise exception 'Unknown category action.' using errcode='22023';
  end if;
  return null;
exception when unique_violation then
  raise exception 'That category name already exists.' using errcode='23505';
end;
$function$;
