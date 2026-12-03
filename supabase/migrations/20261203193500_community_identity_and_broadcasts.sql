alter table public.communities
  add column tagline text check (char_length(tagline) <= 120);

create function wired_profile_moderation.edit_community_identity(
  p_community_id uuid, p_name text, p_tagline text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  next_name text := btrim(p_name);
  next_tagline text := nullif(btrim(p_tagline), '');
  result jsonb;
begin
  if next_name is null or char_length(next_name) not between 1 and 80
    or char_length(next_tagline) > 120 then
    raise exception 'Enter a name of up to 80 characters and a tagline of up to 120 characters.' using errcode = '22023';
  end if;
  update public.communities c
  set name = next_name, tagline = next_tagline
  where c.id = p_community_id and c.owner_id = actor
    and not exists (
      select 1 from public.community_bans b where b.community_id = c.id and b.user_id = actor
        and (b.expires_at is null or b.expires_at > now())
    )
  returning jsonb_build_object('name', c.name, 'tagline', c.tagline) into result;
  if not found then
    raise exception 'Only the community owner can change its name and tagline.' using errcode = '42501';
  end if;
  return result;
exception when unique_violation then
  raise exception 'A community already uses this exact name.' using errcode = '23505';
end;
$$;

create function public.edit_community_identity(p_community_id uuid, p_name text, p_tagline text)
returns jsonb language sql security invoker set search_path = ''
as $$
  select wired_profile_moderation.edit_community_identity(p_community_id, p_name, p_tagline);
$$;

create table wired_profile_moderation.community_post_broadcasts (
  post_id uuid primary key references public.posts(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table wired_profile_moderation.community_post_broadcasts enable row level security;
revoke all on wired_profile_moderation.community_post_broadcasts from public, anon, authenticated;

create table wired_profile_moderation.community_broadcast_cooldowns (
  community_id uuid primary key references public.communities(id) on delete cascade,
  last_sent_at timestamptz not null
);
alter table wired_profile_moderation.community_broadcast_cooldowns enable row level security;
revoke all on wired_profile_moderation.community_broadcast_cooldowns from public, anon, authenticated;

create function wired_profile_moderation.broadcast_community_post(p_community_id uuid, p_post_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  post_author uuid;
  post_title text;
  sent integer;
begin
  perform 1 from public.communities c where c.id = p_community_id and c.owner_id = actor
    and not exists (
      select 1 from public.community_bans b where b.community_id = c.id and b.user_id = actor
        and (b.expires_at is null or b.expires_at > now())
    )
  for share;
  if not found then
    raise exception 'Only the community owner can broadcast a post.' using errcode = '42501';
  end if;

  select p.author_id, p.title into post_author, post_title from public.posts p
  where p.id = p_post_id and p.community_id = p_community_id and not p.removed
    and public.wired_can_interact_with(p.author_id)
  for share;
  if not found then raise exception 'Post unavailable.' using errcode = '22023'; end if;

  insert into wired_profile_moderation.community_post_broadcasts (post_id)
  values (p_post_id) on conflict do nothing;
  if not found then raise exception 'This post has already been broadcast.' using errcode = '23505'; end if;

  insert into wired_profile_moderation.community_broadcast_cooldowns as cooldown (community_id, last_sent_at)
  values (p_community_id, clock_timestamp())
  on conflict (community_id) do update set last_sent_at = clock_timestamp()
  where cooldown.last_sent_at <= clock_timestamp() - interval '6 hours';
  if not found then
    raise exception 'Each community can send one announcement every six hours.'
      using errcode = 'P0001';
  end if;

  insert into public.community_notifications (community_id, recipient_id, actor_id, post_id, notification_type, details)
  select p_community_id, m.user_id, actor, p_post_id, 'community_broadcast', post_title
  from public.community_members m
  where m.community_id = p_community_id and m.user_id <> actor
    and not coalesce(m.banned, false) and (m.banned_until is null or m.banned_until <= now())
    and not exists (
      select 1 from public.community_bans b where b.community_id = m.community_id and b.user_id = m.user_id
        and (b.expires_at is null or b.expires_at > now())
    )
    and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id = m.user_id and b.blocked_id in (actor, post_author))
         or (b.blocked_id = m.user_id and b.blocker_id in (actor, post_author))
    );
  get diagnostics sent = row_count;

  insert into public.moderation_actions (community_id, actor_id, action, details)
  values (p_community_id, actor, 'broadcast_community_post', 'Post ' || p_post_id::text || ' · ' || sent::text || ' recipients');
  return sent;
end;
$$;

create function public.broadcast_community_post(p_community_id uuid, p_post_id uuid)
returns integer language sql security invoker set search_path = ''
as $$
  select wired_profile_moderation.broadcast_community_post(p_community_id, p_post_id);
$$;

revoke all on function wired_profile_moderation.edit_community_identity(uuid, text, text) from public, anon;
revoke all on function public.edit_community_identity(uuid, text, text) from public, anon;
revoke all on function wired_profile_moderation.broadcast_community_post(uuid, uuid) from public, anon;
revoke all on function public.broadcast_community_post(uuid, uuid) from public, anon;
grant execute on function wired_profile_moderation.edit_community_identity(uuid, text, text) to authenticated;
grant execute on function public.edit_community_identity(uuid, text, text) to authenticated;
grant execute on function wired_profile_moderation.broadcast_community_post(uuid, uuid) to authenticated;
grant execute on function public.broadcast_community_post(uuid, uuid) to authenticated;
