create or replace function public.wired_claim_ai_comment_reply(request_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate record;
  decision uuid;
begin
  if request_token is null or not exists (
    select 1
    from vault.decrypted_secrets
    where name = 'wired_bot_ai_cron_token'
      and exists (
        select 1
        from generate_series(
          floor(extract(epoch from now()) / 60)::bigint - 1,
          floor(extract(epoch from now()) / 60)::bigint
        ) as tick(minute)
        where encode(extensions.hmac(tick.minute::text, decrypted_secret, 'sha256'), 'hex') = request_token
      )
  ) then
    return jsonb_build_object('authorized', false);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wired_ai_comment_claim', 0));

  if not exists (select 1 from public.wired_bot_scheduler_control where enabled)
    or exists (
      select 1
      from public.wired_bot_decisions
      where context->>'source' in ('openai_comment', 'openai_comment_reply')
        and created_at > now() - interval '55 minutes'
    )
  then
    return jsonb_build_object('authorized', true);
  end if;

  select
    bot.id as bot_id,
    bot.username,
    state.personality,
    community.id as community_id,
    post.id as post_id,
    left(post.title, 160) as post_title,
    left(post.body, 800) as post_body,
    bot_comment.id as bot_comment_id,
    left(bot_comment.body, 500) as bot_comment,
    member_reply.id as reply_id,
    left(member_reply.body, 800) as reply_body,
    member.username as reply_author
  into candidate
  from public.wired_bot_state state
  join public.profiles bot on bot.id = state.bot_id and bot.is_test_bot
  join auth.users bot_auth on bot_auth.id = bot.id
  join public.community_members bot_members on bot_members.user_id = bot.id
  join public.communities community on community.id = bot_members.community_id
  join public.posts post on post.community_id = community.id and not post.removed
  join public.post_comments bot_comment on bot_comment.post_id = post.id and bot_comment.author_id = bot.id
  join public.post_comments member_reply on member_reply.parent_comment_id = bot_comment.id
    and member_reply.post_id = post.id and member_reply.author_id <> bot.id
  join public.profiles member on member.id = member_reply.author_id and not member.is_test_bot
  join auth.users member_auth on member_auth.id = member.id
  join public.community_members member_members on member_members.community_id = community.id
    and member_members.user_id = member.id
  where state.enabled
    and community.allow_test_bots
    and community.visibility = 'public'
    and bot_members.banned is false
    and coalesce(bot_members.banned_until, '-infinity'::timestamptz) <= now()
    and member_members.banned is false
    and coalesce(member_members.banned_until, '-infinity'::timestamptz) <= now()
    and coalesce(bot_auth.banned_until, '-infinity'::timestamptz) <= now()
    and coalesce(member_auth.banned_until, '-infinity'::timestamptz) <= now()
    and member_reply.created_at > now() - interval '24 hours'
    and length(trim(member_reply.body)) > 0
    and not exists (
      select 1 from public.community_bans ban
      where ban.community_id = community.id
        and ban.user_id in (bot.id, member.id)
        and (ban.expires_at is null or ban.expires_at > now())
    )
    and not exists (
      select 1 from public.blocks blocked
      where (blocked.blocker_id, blocked.blocked_id) in ((bot.id, member.id), (member.id, bot.id))
    )
    and not exists (
      select 1 from public.wired_user_blocks blocked
      where (blocked.blocker_id, blocked.blocked_id) in ((bot.id, member.id), (member.id, bot.id))
    )
    and not exists (
      select 1
      from public.post_comments prior
      where prior.author_id = bot.id and prior.parent_comment_id = member_reply.id
    )
    and not exists (
      select 1
      from public.post_comments recent
      where recent.author_id = bot.id and recent.created_at > now() - interval '30 minutes'
    )
  order by member_reply.created_at asc, bot.id
  limit 1;

  if not found then
    return jsonb_build_object('authorized', true);
  end if;

  insert into public.wired_bot_decisions(bot_id, action, context)
  values (
    candidate.bot_id,
    'comment',
    jsonb_build_object(
      'source', 'openai_comment_reply',
      'post_id', candidate.post_id,
      'community_id', candidate.community_id,
      'bot_comment_id', candidate.bot_comment_id,
      'reply_id', candidate.reply_id
    )
  )
  returning id into decision;

  return to_jsonb(candidate) || jsonb_build_object('authorized', true, 'decision_id', decision);
end;
$$;

revoke execute on function public.wired_claim_ai_comment_reply(text) from public, anon, authenticated;
grant execute on function public.wired_claim_ai_comment_reply(text) to service_role;

create or replace function public.wired_publish_ai_comment_reply(
  request_token text,
  p_decision_id uuid,
  p_reply text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row record;
begin
  if request_token is null or not exists (
    select 1
    from vault.decrypted_secrets
    where name = 'wired_bot_ai_cron_token'
      and exists (
        select 1
        from generate_series(
          floor(extract(epoch from now()) / 60)::bigint - 1,
          floor(extract(epoch from now()) / 60)::bigint
        ) as tick(minute)
        where encode(extensions.hmac(tick.minute::text, decrypted_secret, 'sha256'), 'hex') = request_token
      )
  ) then
    return false;
  end if;

  if p_reply is null or length(trim(p_reply)) = 0 or length(p_reply) > 650
    or p_reply ~* '(@|https?://|www\.)' then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('wired_ai_comment_claim', 0));

  select
    decision.id as decision_id,
    decision.bot_id,
    (decision.context->>'post_id')::uuid as post_id,
    (decision.context->>'community_id')::uuid as community_id,
    (decision.context->>'reply_id')::uuid as reply_id,
    reply.author_id as member_id
  into source_row
  from public.wired_bot_decisions decision
  join public.wired_bot_state state on state.bot_id = decision.bot_id and state.enabled
  join public.profiles bot on bot.id = decision.bot_id and bot.is_test_bot
  join public.posts post on post.id = (decision.context->>'post_id')::uuid
    and post.community_id = (decision.context->>'community_id')::uuid and not post.removed
  join public.communities community on community.id = post.community_id
    and community.visibility = 'public' and community.allow_test_bots
  join public.community_members bot_members on bot_members.community_id = community.id
    and bot_members.user_id = bot.id and not bot_members.banned
    and coalesce(bot_members.banned_until, '-infinity'::timestamptz) <= now()
  join public.post_comments reply on reply.id = (decision.context->>'reply_id')::uuid
    and reply.post_id = post.id and length(trim(reply.body)) > 0
  join public.post_comments bot_comment on bot_comment.id = reply.parent_comment_id
    and bot_comment.post_id = post.id and bot_comment.author_id = bot.id
  join public.profiles member on member.id = reply.author_id and not member.is_test_bot
  join auth.users bot_auth on bot_auth.id = bot.id
  join auth.users member_auth on member_auth.id = member.id
  join public.community_members member_members on member_members.community_id = community.id
    and member_members.user_id = member.id and not member_members.banned
    and coalesce(member_members.banned_until, '-infinity'::timestamptz) <= now()
  where decision.id = p_decision_id
    and decision.action = 'comment'
    and decision.context->>'source' = 'openai_comment_reply'
    and decision.created_at > now() - interval '20 minutes'
    and exists (select 1 from public.wired_bot_scheduler_control where enabled)
    and coalesce(bot_auth.banned_until, '-infinity'::timestamptz) <= now()
    and coalesce(member_auth.banned_until, '-infinity'::timestamptz) <= now()
    and not exists (
      select 1 from public.community_bans ban
      where ban.community_id = community.id
        and ban.user_id in (bot.id, member.id)
        and (ban.expires_at is null or ban.expires_at > now())
    )
    and not exists (
      select 1 from public.blocks blocked
      where (blocked.blocker_id, blocked.blocked_id) in ((bot.id, member.id), (member.id, bot.id))
    )
    and not exists (
      select 1 from public.wired_user_blocks blocked
      where (blocked.blocker_id, blocked.blocked_id) in ((bot.id, member.id), (member.id, bot.id))
    )
    and not exists (
      select 1 from public.post_comments prior
      where prior.author_id = bot.id and prior.parent_comment_id = reply.id
    )
  for update of decision;

  if not found then
    return false;
  end if;

  insert into public.post_comments(post_id, author_id, parent_comment_id, body)
  values (source_row.post_id, source_row.bot_id, source_row.reply_id, trim(p_reply));

  update public.wired_bot_decisions
  set context = context || jsonb_build_object('published_at', now())
  where id = source_row.decision_id;

  insert into public.wired_bot_memory(bot_id, kind, summary)
  values (
    source_row.bot_id,
    'event',
    left('Replied to a member comment in a post thread: ' || trim(p_reply), 2000)
  );

  return true;
end;
$$;

revoke execute on function public.wired_publish_ai_comment_reply(text, uuid, text) from public, anon, authenticated;
grant execute on function public.wired_publish_ai_comment_reply(text, uuid, text) to service_role;

create or replace function private.wired_guard_rune_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  community uuid;
begin
  case tg_table_name
    when 'posts' then community := new.community_id;
    when 'post_comments' then
      select post.community_id into community from public.posts post where post.id = new.post_id;
    when 'messages' then
      select thread.community_id into community from public.threads thread where thread.id = new.thread_id;
    else null;
  end case;

  if exists (
    select 1 from public.communities c
    where c.id = community and c.owner_id = new.author_id
  )
  or (
    tg_table_name in ('posts', 'post_comments')
    and private.wired_rune_can_publish_in_community(new.author_id, community)
  )
  or (
    tg_table_name = 'post_comments'
    and new.parent_comment_id is not null
    and exists (
      select 1
      from public.wired_bot_decisions decision
      join public.wired_bot_state state on state.bot_id = decision.bot_id and state.enabled
      join public.profiles bot on bot.id = decision.bot_id and bot.is_test_bot
      join public.communities c on c.id = community and c.allow_test_bots and c.visibility = 'public'
      join public.community_members membership on membership.community_id = c.id
        and membership.user_id = bot.id and not membership.banned
        and coalesce(membership.banned_until, '-infinity'::timestamptz) <= now()
      where decision.bot_id = new.author_id
        and decision.action = 'comment'
        and decision.context->>'source' = 'openai_comment_reply'
        and decision.context->>'post_id' = new.post_id::text
        and decision.context->>'reply_id' = new.parent_comment_id::text
        and decision.created_at > now() - interval '20 minutes'
    )
  )
  then
    return new;
  end if;

  raise exception 'AI bot is not eligible to publish here.';
end;
$$;

revoke all on function private.wired_guard_rune_publication() from public, anon, authenticated, service_role;
