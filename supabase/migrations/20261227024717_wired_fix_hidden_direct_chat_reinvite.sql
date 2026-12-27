CREATE OR REPLACE FUNCTION public.wired_request_direct_chat(p_actor uuid, p_peer uuid, p_thread uuid, p_community uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  chat public.threads%rowtype;
  actor_present boolean;
  peer_present boolean;
  initial_request boolean := false;
begin
  if p_actor is null or p_peer is null or p_actor = p_peer then
    raise exception 'Choose another member to invite.';
  end if;
  if private.wired_chat_pair_blocked(p_actor, p_peer) then
    raise exception 'Messaging is unavailable for this connection.';
  end if;

  if p_thread is not null then
    select * into chat from public.threads where id = p_thread for update;
    if not found or chat.direct_archived or (
      chat.kind <> 'dm' and (
        chat.kind <> 'group' or chat.direct_member_low is null
        or least(p_actor, p_peer) <> chat.direct_member_low
        or greatest(p_actor, p_peer) <> chat.direct_member_high
      )
    ) then raise exception 'This private chat has changed. Reopen it and try again.'; end if;
    p_community := chat.community_id;
  end if;

  if p_community is not null and (
    not private.wired_active_community_member(p_community, p_actor)
    or not private.wired_active_community_member(p_community, p_peer)
  ) then raise exception 'Both members must belong to this community.'; end if;

  if p_thread is null then
    loop
      select * into chat from public.threads
      where kind = 'dm' and community_id is not distinct from p_community and not direct_archived
        and direct_member_low = least(p_actor, p_peer)
        and direct_member_high = greatest(p_actor, p_peer)
      for update;
      exit when found;

      insert into public.threads (kind, created_by, community_id, direct_member_low, direct_member_high)
      values ('dm', p_actor, p_community, least(p_actor, p_peer), greatest(p_actor, p_peer))
      on conflict (direct_member_low, direct_member_high, community_id)
        where kind = 'dm' and not direct_archived do nothing
      returning * into chat;
      exit when found;
    end loop;
  end if;

  select exists (select 1 from public.thread_members where thread_id = chat.id and user_id = p_actor),
         exists (select 1 from public.thread_members where thread_id = chat.id and user_id = p_peer)
  into actor_present, peer_present;

  if p_thread is null and actor_present and peer_present then
    update public.thread_members set hidden_at = null where thread_id = chat.id and user_id = p_actor;
    return jsonb_build_object('id', chat.id);
  end if;

  if p_thread is not null and (not actor_present or not exists(select 1 from public.thread_members where thread_id=chat.id and user_id=p_actor and hidden_at is null)) then
    raise exception 'You are no longer a member of this chat.';
  end if;
  if p_thread is not null and peer_present and exists(select 1 from public.thread_members where thread_id=chat.id and user_id=p_peer and hidden_at is null) then
    raise exception 'This member is already in the chat.';
  end if;

  if exists (
    select 1 from public.global_notifications n where n.thread_id = chat.id
      and n.notification_type = 'global_chat_request' and n.request_status = 'pending'
      and (n.recipient_id = p_peer or (
        p_peer in (chat.direct_member_low, chat.direct_member_high)
        and n.recipient_id = p_actor and n.actor_id = p_peer
      ))
  ) then
    return jsonb_build_object('request_sent', true, 'pending', true);
  end if;

  if not actor_present then
    if peer_present then
      raise exception 'Ask the remaining member to invite you back to this chat.';
    end if;
    initial_request := true;
  elsif p_peer not in (chat.direct_member_low, chat.direct_member_high) then
    -- Recipient request settings and block checks are enforced by the notification trigger.
    if (case when p_community is null then 999 else 50 end) <= (
      select count(*) from (
        select user_id from public.thread_members where thread_id = chat.id
        union select recipient_id from public.global_notifications where thread_id = chat.id
          and notification_type = 'global_chat_request' and request_status = 'pending'
        union select chat.direct_member_low
        union select chat.direct_member_high
      ) occupants
    ) then raise exception 'All chat spaces are reserved.'; end if;
  end if;

  insert into public.global_notifications
    (recipient_id, actor_id, thread_id, notification_type, request_status, direct_start, community_id)
  values (p_peer, p_actor, chat.id, 'global_chat_request', 'pending', initial_request, p_community);

  return jsonb_build_object('request_sent', true);
end;
$function$;