CREATE OR REPLACE FUNCTION private.wired_guard_rune_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    and (to_jsonb(new)->>'parent_comment_id') is not null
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
        and decision.context->>'post_id' = (to_jsonb(new)->>'post_id')
        and decision.context->>'reply_id' = (to_jsonb(new)->>'parent_comment_id')::text
        and decision.created_at > now() - interval '20 minutes'
    )
  )
  then
    return new;
  end if;

  raise exception 'AI bot is not eligible to publish here.';
end;
$function$
