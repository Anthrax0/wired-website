create or replace function private.wired_chat_mentions_user(p_body text,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists (
  select 1 from public.profiles recipient
  cross join lateral pg_catalog.regexp_matches(coalesce(p_body,''),'(?:^|[[:space:](])@(?:"([^"]{1,24})"|([[:alnum:]_-]+(?:[.][[:alnum:]_-]+)*))','g') as hits(parts)
  where recipient.id=p_user and (
   recipient.username=coalesce(parts[1],parts[2])
   or (pg_catalog.lower(recipient.username)=pg_catalog.lower(coalesce(parts[1],parts[2]))
    and (select count(*) from public.profiles candidate where pg_catalog.lower(candidate.username)=pg_catalog.lower(coalesce(parts[1],parts[2])))=1)
  )
 );
$$;
revoke all on function private.wired_chat_mentions_user(text,uuid) from public,anon,authenticated;
-- Group and community rooms notify only the author of the quoted message.
create or replace function public.notify_community_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.community_notifications
    (community_id, recipient_id, actor_id, thread_id, notification_type, details)
  select t.community_id, m.user_id, new.author_id, t.id, 'community_chat', left(new.body, 160)
  from public.threads t
  join public.thread_members m on m.thread_id = t.id
  where t.id = new.thread_id and t.kind = 'community' and t.community_id is not null
    and m.user_id <> new.author_id and m.hidden_at is null
    and (private.wired_chat_mentions_user(new.body,m.user_id) or exists (
        select 1 from public.messages original
        where original.id = new.reply_to_id and original.thread_id = t.id
          and original.author_id = m.user_id and original.unsent_at is null
      ))
    and not exists (
      select 1 from wired_private.muted_threads muted
      where muted.thread_id = t.id and muted.user_id = m.user_id
    )
    and private.wired_active_community_member(t.community_id, m.user_id)
    and not private.wired_chat_pair_blocked(new.author_id, m.user_id);
  return new;
end;
$$;

create or replace function private.wired_notify_global_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.global_notifications
    (recipient_id, actor_id, thread_id, notification_type, message_id)
  select m.user_id, new.author_id, t.id, 'global_chat_message', new.id
  from public.threads t
  join public.thread_members m on m.thread_id = t.id
  where t.id = new.thread_id and t.community_id is null and t.kind in ('dm', 'group')
    and m.user_id <> new.author_id and m.hidden_at is null
    and (
      t.kind = 'dm' or private.wired_chat_mentions_user(new.body,m.user_id) or exists (
        select 1 from public.messages original
        where original.id = new.reply_to_id and original.thread_id = t.id
          and original.author_id = m.user_id and original.unsent_at is null
      )
    )
    and not exists (
      select 1 from wired_private.muted_threads muted
      where muted.thread_id = t.id and muted.user_id = m.user_id
    )
    and not private.wired_chat_pair_blocked(new.author_id, m.user_id);
  return new;
end;
$$;

create or replace function private.wired_notify_private_community_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.community_notifications
    (community_id, recipient_id, actor_id, thread_id, notification_type, details)
  select t.community_id, m.user_id, new.author_id, t.id, 'community_chat', left(new.body, 160)
  from public.threads t
  join public.thread_members m on m.thread_id = t.id
  where t.id = new.thread_id and t.kind in ('dm', 'group') and t.community_id is not null
    and m.user_id <> new.author_id and m.hidden_at is null
    and (
      t.kind = 'dm' or private.wired_chat_mentions_user(new.body,m.user_id) or exists (
        select 1 from public.messages original
        where original.id = new.reply_to_id and original.thread_id = t.id
          and original.author_id = m.user_id and original.unsent_at is null
      )
    )
    and not exists (
      select 1 from wired_private.muted_threads muted
      where muted.thread_id = t.id and muted.user_id = m.user_id
    )
    and private.wired_active_community_member(t.community_id, m.user_id)
    and not private.wired_chat_pair_blocked(new.author_id, m.user_id);
  return new;
end;
$$;


