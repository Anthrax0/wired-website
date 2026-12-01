create or replace function private.wired_check_inbound_chat_request()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  scope_id uuid;
  recipient_permission text;
begin
  if private.wired_chat_pair_blocked(new.actor_id, new.recipient_id) then
    raise exception 'Messaging is unavailable for this connection.';
  end if;

  select community_id into scope_id from public.threads where id = new.thread_id;
  select permission into recipient_permission
    from public.inbound_chat_settings
    where user_id = new.recipient_id and community_id is not distinct from scope_id;

  if recipient_permission = 'disabled' or (
    recipient_permission = 'following' and not (
      (scope_id is null and exists (
        select 1 from public.profile_follows
        where follower_id = new.recipient_id and following_id = new.actor_id
      )) or (scope_id is not null and exists (
        select 1 from public.community_profile_follows
        where community_id = scope_id and follower_id = new.recipient_id and following_id = new.actor_id
      ))
    )
  ) then
    raise exception 'This member is not accepting chat requests from you.';
  end if;
  return new;
end;
$$;
