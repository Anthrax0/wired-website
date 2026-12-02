create table wired_profile_moderation.hidden_community_posts (
  post_id uuid primary key references public.posts(id) on delete cascade,
  hidden_at timestamptz not null default now()
);
alter table wired_profile_moderation.hidden_community_posts enable row level security;
revoke all on wired_profile_moderation.hidden_community_posts from public, anon, authenticated;

create function wired_profile_moderation.community_post_visibility(
  p_community_id uuid, p_action text, p_post_id uuid, p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  post_removed boolean;
  reason_text text := btrim(p_reason);
begin
  if actor is null or p_community_id is null
    or not public.can_moderate_community(p_community_id)
    or exists (
      select 1 from public.community_bans b where b.community_id = p_community_id and b.user_id = actor
        and (b.expires_at is null or b.expires_at > now())
    ) then
    raise exception 'Community staff access required.' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title)
                       order by h.hidden_at desc, p.id), '[]'::jsonb)
      from wired_profile_moderation.hidden_community_posts h
      join public.posts p on p.id = h.post_id
      where p.community_id = p_community_id and p.removed
    );
  end if;
  if p_action is null or p_action not in ('hide', 'restore')
    or reason_text is null or char_length(reason_text) not between 1 and 500 then
    raise exception 'Enter a moderation reason between 1 and 500 characters.' using errcode = '22023';
  end if;

  select p.removed into post_removed from public.posts p
  where p.id = p_post_id and p.community_id = p_community_id for update;
  if not found then raise exception 'Post not found in this community.'; end if;

  if p_action = 'hide' then
    if post_removed then raise exception 'This post is already hidden or removed.'; end if;
    insert into wired_profile_moderation.hidden_community_posts (post_id) values (p_post_id);
    update public.posts set removed = true where id = p_post_id;
  else
    delete from wired_profile_moderation.hidden_community_posts where post_id = p_post_id;
    if not found or not post_removed then raise exception 'This post is no longer available to restore.'; end if;
    update public.posts set removed = false where id = p_post_id;
  end if;

  insert into public.moderation_actions (community_id, actor_id, action, details)
  values (p_community_id, actor, p_action || '_post', 'Post ' || p_post_id::text || ' · ' || reason_text);
  return null;
end;
$$;

revoke all on function wired_profile_moderation.community_post_visibility(uuid,text,uuid,text) from public, anon;
grant execute on function wired_profile_moderation.community_post_visibility(uuid,text,uuid,text) to authenticated;

create function public.community_post_visibility(
  p_community_id uuid, p_action text, p_post_id uuid default null, p_reason text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.community_post_visibility(p_community_id,p_action,p_post_id,p_reason);
$$;

revoke all on function public.community_post_visibility(uuid,text,uuid,text) from public, anon;
grant execute on function public.community_post_visibility(uuid,text,uuid,text) to authenticated;

CREATE OR REPLACE FUNCTION public.moderate_remove_community_post(p_community_id uuid, p_post_id uuid, p_report_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  was_removed boolean;
  closed_reports integer;
  was_hidden boolean;
begin
  if actor is null or not public.can_moderate_community(p_community_id) then
    raise exception 'Only this community’s staff can remove its posts.' using errcode='42501';
  end if;

  select removed into was_removed
  from public.posts where id=p_post_id and community_id=p_community_id
  for update;
  if not found then raise exception 'Post not found in this community.'; end if;

  if p_report_id is not null and not exists (
    select 1 from public.reports where id=p_report_id and target_type='post' and target_id=p_post_id::text
  ) then
    raise exception 'Report does not match this post.';
  end if;


  delete from wired_profile_moderation.hidden_community_posts where post_id=p_post_id;
  was_hidden := found;
  if not was_removed then
    update public.posts set removed=true where id=p_post_id and community_id=p_community_id;
  end if;
  update public.reports set status='resolved'
  where target_type='post' and target_id=p_post_id::text and status='open';
  get diagnostics closed_reports = row_count;

  if not was_removed or was_hidden or closed_reports>0 then
    insert into public.moderation_actions(community_id,actor_id,action,details)
    values (p_community_id,actor,
      case when p_report_id is null then 'remove_post' else 'remove_reported_post' end,
      'Post '||p_post_id::text||' removed'||
        case when closed_reports>0 then ' · '||closed_reports::text||' open report(s) resolved' else '' end);
  end if;
end;
$function$;
