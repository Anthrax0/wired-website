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
  join public.messages original on original.id = new.reply_to_id and original.thread_id = t.id
  join public.thread_members m on m.thread_id = t.id and m.user_id = original.author_id
  where t.id = new.thread_id and t.kind = 'community' and t.community_id is not null
    and original.unsent_at is null and m.user_id <> new.author_id and m.hidden_at is null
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
      t.kind = 'dm' or exists (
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
      t.kind = 'dm' or exists (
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

-- Public community chat mentions used a separate notification trigger.
-- Post and comment mention notifications use their own triggers.
alter table public.messages disable trigger community_message_mentions_notify;
