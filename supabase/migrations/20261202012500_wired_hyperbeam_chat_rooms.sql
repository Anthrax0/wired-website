create table private.wired_hyperbeam_rooms (
  thread_id uuid primary key references public.threads(id) on delete cascade,
  host_id uuid not null,
  claim uuid not null,
  expires_at timestamptz not null,
  session_id uuid,
  embed_url text
);
create table private.wired_hyperbeam_limits (
  user_id uuid primary key,
  next_start timestamptz not null
);
create function public.wired_hyperbeam_room(
  tid uuid, uid uuid, action text, lease uuid default null,
  provider_id uuid default null, provider_url text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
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
      set session_id = provider_id, embed_url = provider_url,
          expires_at = current_time_at + interval '19 minutes 30 seconds'
      where thread_id = tid returning * into room;
    update private.wired_hyperbeam_limits set next_start = room.expires_at where user_id = uid;
  end if;
  if room.expires_at > current_time_at then
    if not private.wired_watch_party_access(tid, room.host_id) then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if room.embed_url is null then return jsonb_build_object('state', 'starting'); end if;
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'expires_at', room.expires_at);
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
      expires_at = excluded.expires_at, session_id = null, embed_url = null
    returning * into room;
  return jsonb_build_object('state', 'claimed', 'lease', room.claim);
end;
$$;
revoke all on function public.wired_hyperbeam_room(uuid, uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.wired_hyperbeam_room(uuid, uuid, text, uuid, uuid, text) to service_role;
