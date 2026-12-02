CREATE OR REPLACE FUNCTION public.wired_hyperbeam_room(tid uuid, uid uuid, action text, lease uuid DEFAULT NULL::uuid, provider_id uuid DEFAULT NULL::uuid, provider_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  room private.wired_hyperbeam_rooms;
  current_time_at timestamptz := clock_timestamp();
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  if not private.wired_watch_party_access(tid, uid) then
    return jsonb_build_object('state', 'forbidden');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wired-hyperbeam-room:' || tid, 0));
  select * into room from private.wired_hyperbeam_rooms where thread_id = tid;
  if action = 'discard_ended' then
    if room.session_id = provider_id then
      delete from private.wired_hyperbeam_rooms where thread_id = tid and session_id = provider_id;
    end if;
    return jsonb_build_object('state', 'checked');
  end if;
  if action = 'navigate' then
    if room.host_id is distinct from uid or room.expires_at <= current_time_at or room.embed_url is null then
      return jsonb_build_object('state', 'unavailable');
    end if;
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'admin_token', room.provider_admin_token);
  end if;
  if action in ('publish', 'release') then
    if room.host_id is distinct from uid or room.claim is distinct from lease
       or room.expires_at <= current_time_at or room.session_id is not null then
      return jsonb_build_object('state', 'expired');
    end if;
    if action = 'release' then
      delete from private.wired_hyperbeam_rooms where thread_id = tid;
      return jsonb_build_object('state', 'empty');
    end if;
    update private.wired_hyperbeam_rooms
      set session_id = provider_id,
          embed_url = case when left(provider_url, 1) = '{' then provider_url::jsonb->>'url' else provider_url end,
          provider_admin_token = case when left(provider_url, 1) = '{' then provider_url::jsonb->>'admin_token' end,
          expires_at = case when left(provider_url, 1) = '{'
            and (provider_url::jsonb->>'no_deadline') = 'true' then 'infinity'::timestamptz
            else current_time_at + interval '19 minutes 30 seconds' end
      where thread_id = tid returning * into room;
    if isfinite(room.expires_at) then
      update private.wired_hyperbeam_limits set next_start = room.expires_at where user_id = uid;
    end if;
  end if;
  if room.expires_at > current_time_at then
    if not private.wired_watch_party_access(tid, room.host_id) then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if room.embed_url is null then return jsonb_build_object('state', 'starting'); end if;
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'session_id', room.session_id, 'expires_at', case when isfinite(room.expires_at) then room.expires_at end);
  end if;
  if action <> 'start' then return jsonb_build_object('state', 'empty'); end if;
  insert into private.wired_hyperbeam_limits (user_id, next_start)
    values (uid, current_time_at + interval '45 seconds')
    on conflict (user_id) do update set next_start = excluded.next_start
      where wired_hyperbeam_limits.next_start <= current_time_at;
  if not found then return jsonb_build_object('state', 'limited'); end if;
  insert into private.wired_hyperbeam_rooms (thread_id, host_id, claim, expires_at)
    values (tid, uid, gen_random_uuid(), current_time_at + interval '40 seconds')
    on conflict (thread_id) do update set host_id = excluded.host_id, claim = excluded.claim,
      expires_at = excluded.expires_at, session_id = null, embed_url = null, provider_admin_token = null
    returning * into room;
  return jsonb_build_object('state', 'claimed', 'lease', room.claim);
end;
$function$
;
