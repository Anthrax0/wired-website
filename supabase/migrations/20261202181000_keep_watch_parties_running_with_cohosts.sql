create or replace function private.wired_watch_party_continues(tid uuid, host uuid, cohosts uuid[])
returns boolean
language sql stable security definer
set search_path to ''
as $$
  select case when exists (
    select 1 from public.thread_members m
    where m.thread_id = tid and m.user_id = host and m.hidden_at is null
  ) then private.wired_watch_party_access(tid, host)
  else exists (
    select 1 from unnest(cohosts) as cohost(id)
    where private.wired_watch_party_access(tid, cohost.id)
  ) and not exists (
    select 1 from public.blocks b
    where (b.blocker_id = host and b.blocked_id = auth.uid())
       or (b.blocked_id = host and b.blocker_id = auth.uid())
  ) and not exists (
    select 1 from public.wired_user_blocks b
    where (b.blocker_id = host and b.blocked_id = auth.uid())
       or (b.blocked_id = host and b.blocker_id = auth.uid())
  ) end;
$$;
revoke all on function private.wired_watch_party_continues(uuid, uuid, uuid[]) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.wired_watch_command(tid uuid, operation text, expected uuid, item uuid, media text, label text, at_seconds double precision, should_play boolean, direction integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  party public.wired_watch_parties%rowtype;
  selected public.wired_watch_party_queue%rowtype;
  neighbor record;
  operator boolean;
  ordering bigint;
begin
  if actor is null then
    raise exception 'Sign in to use Watch Party' using errcode = '42501';
  end if;
  -- Lock the target membership before the party so a concurrent departure can revoke the grant.
  if operation = 'appoint' then
    perform 1 from public.thread_members where thread_id = tid and user_id = item and hidden_at is null for share;
    if not found then raise exception 'Choose an active chat member'; end if;
  end if;
  select * into party from public.wired_watch_parties where thread_id = tid for update;
  if not found then
    if operation <> 'start' or not private.wired_watch_party_access(tid, actor) then
      raise exception 'Watch Party unavailable' using errcode = '42501';
    end if;
    insert into public.wired_watch_parties (thread_id, host_id)
    values (tid, actor) returning * into party;
  end if;
  if not private.wired_watch_party_continues(tid, party.host_id, party.cohosts) then
    raise exception 'Watch Party unavailable' using errcode = '42501';
  end if;
  operator := party.host_id = actor or actor = any(party.cohosts);
  if operation in ('appoint', 'revoke', 'end') and party.host_id <> actor then
    raise exception 'Only the original host can do that' using errcode = '42501';
  elsif operation not in ('add', 'appoint', 'revoke', 'end') and not operator then
    raise exception 'Host or co-host access required' using errcode = '42501';
  end if;

  if operation in ('playback', 'advance', 'select', 'remove', 'reorder', 'replace') and expected is distinct from party.revision then
    return false;
  end if;
  if operation = 'start' and party.current_item is not null then return false; end if;
  if operation in ('start', 'add', 'replace') then
    if media is null or media !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Invalid YouTube video'; end if;
    select coalesce(max(sort_order), 0) + 1 into ordering
    from public.wired_watch_party_queue where thread_id = tid;
    insert into public.wired_watch_party_queue (thread_id, added_by, video_id, title, sort_order)
    values (tid, actor, media, nullif(left(trim(label), 300), ''), ordering) returning * into selected;
    if operation = 'add' then return true; end if;
  elsif operation in ('select', 'remove', 'reorder') then
    select * into selected from public.wired_watch_party_queue where thread_id = tid and id = item;
    if not found then return false; end if;
  end if;

  case operation
    when 'end' then
      delete from public.wired_watch_parties where thread_id = tid;
      return true;
    when 'appoint' then
      if item = actor or not private.wired_watch_party_access(tid, item) then
        raise exception 'Choose an eligible chat member' using errcode = '42501';
      end if;
      update public.wired_watch_parties set cohosts = array_append(cohosts, item)
      where thread_id = tid and not (item = any(cohosts));
      return true;
    when 'revoke' then
      update public.wired_watch_parties set cohosts = array_remove(cohosts, item) where thread_id = tid;
      return true;
    when 'playback' then
      if party.current_item is null or at_seconds is null or should_play is null then return false; end if;
      update public.wired_watch_parties set playing = should_play,
        position_seconds = greatest(0, least(86400, at_seconds)), revision = gen_random_uuid()
      where thread_id = tid;
      return true;
    when 'reorder' then
      if item = party.current_item or direction is null or direction not in (-1, 1) then return false; end if;
      select q.id, q.sort_order into neighbor from public.wired_watch_party_queue q
      where q.thread_id = tid and q.id is distinct from party.current_item and
        ((direction = -1 and (q.sort_order, q.id) < (selected.sort_order, selected.id))
         or (direction = 1 and (q.sort_order, q.id) > (selected.sort_order, selected.id)))
      order by case when direction = -1 then q.sort_order end desc,
        case when direction = -1 then q.id end desc, q.sort_order, q.id limit 1;
      if not found then return false; end if;
      -- Existing installations can have tied sort orders. Renumber before swapping.
      with ranked as (
        select id, row_number() over (order by sort_order, id) position
        from public.wired_watch_party_queue where thread_id = tid
      )
      update public.wired_watch_party_queue q set sort_order = case
        when q.id = item then (select position from ranked where id = neighbor.id)
        when q.id = neighbor.id then (select position from ranked where id = item)
        else ranked.position end
      from ranked where q.id = ranked.id;
      return true;
    when 'remove' then
      if item is distinct from party.current_item then
        delete from public.wired_watch_party_queue where id = item;
        return true;
      end if;
    when 'advance' then
      if party.current_item is null then return false; end if;
    when 'replace' then
      delete from public.wired_watch_party_queue where id = party.current_item;
    when 'select' then
      if item is distinct from party.current_item then
        update public.wired_watch_party_queue set sort_order = (
          select min(q.sort_order) - 1 from public.wired_watch_party_queue q where q.thread_id = tid
        ) where id = item;
      end if;
    when 'start' then
      null;
    else
      raise exception 'Invalid Watch Party operation';
  end case;

  if operation in ('remove', 'advance') then
    delete from public.wired_watch_party_queue where id = party.current_item;
    select * into selected from public.wired_watch_party_queue
    where thread_id = tid order by sort_order, id limit 1;
  end if;
  update public.wired_watch_parties set current_item = selected.id, video_id = selected.video_id,
    position_seconds = 0, playing = selected.id is not null and operation <> 'start',
    revision = gen_random_uuid()
  where thread_id = tid;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION private.wired_watch_snapshot(tid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select to_jsonb(p) || jsonb_build_object(
    'queue', coalesce((
      select jsonb_agg(to_jsonb(q) order by (q.id = p.current_item) desc, q.sort_order, q.id)
      from public.wired_watch_party_queue q where q.thread_id = tid
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', u.username) order by u.username, m.user_id)
      from public.thread_members m join public.profiles u on u.id = m.user_id
      where m.thread_id = tid and
        (m.user_id = p.host_id or (p.host_id = auth.uid() or m.user_id = any(p.cohosts))
         and private.wired_watch_party_access(tid, m.user_id))
    ), '[]'::jsonb),
    'server_time', statement_timestamp()
  )
  from public.wired_watch_parties p
  where p.thread_id = tid and private.wired_watch_party_continues(tid, p.host_id, p.cohosts);
$function$;

CREATE OR REPLACE FUNCTION public.wired_hyperbeam_room(tid uuid, uid uuid, action text, lease uuid DEFAULT NULL::uuid, provider_id uuid DEFAULT NULL::uuid, provider_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  room private.wired_hyperbeam_rooms;
  members jsonb;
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
  if action in ('appoint', 'revoke') then
    if room.host_id is distinct from uid or room.session_id is distinct from provider_id
       or room.expires_at <= current_time_at or room.embed_url is null then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if lease is null or lease = uid or (action = 'appoint' and not private.wired_watch_party_access(tid, lease)) then
      return jsonb_build_object('state', 'invalid_member');
    end if;
    update private.wired_hyperbeam_rooms
      set cohosts = case when action = 'appoint' then array_append(array_remove(room.cohosts, lease), lease)
                        else array_remove(room.cohosts, lease) end
      where thread_id = tid returning * into room;
  end if;
  if action = 'navigate' then
    if room.expires_at <= current_time_at or room.embed_url is null
       or not private.wired_watch_party_continues(tid, room.host_id, room.cohosts)
       or (room.host_id is distinct from uid and not (uid = any(room.cohosts))) then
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
    if not private.wired_watch_party_continues(tid, room.host_id, room.cohosts) then
      return jsonb_build_object('state', 'forbidden');
    end if;
    if room.embed_url is null then return jsonb_build_object('state', 'starting'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name',
        coalesce(nullif(p.display_name,''), nullif(p.username,''), 'Chat member'),
        'role', case when m.user_id = room.host_id then 'host' when m.user_id = any(room.cohosts) then 'cohost' else 'member' end)
        order by (m.user_id = room.host_id) desc, coalesce(nullif(p.display_name,''), p.username), m.user_id), '[]'::jsonb)
      into members
      from public.thread_members m left join public.profiles p on p.id = m.user_id
      where m.thread_id = tid and private.wired_watch_party_access(tid, m.user_id)
        and (uid = room.host_id or m.user_id = room.host_id or m.user_id = any(room.cohosts));
    return jsonb_build_object('state', 'ready', 'url', room.embed_url, 'session_id', room.session_id,
      'expires_at', case when isfinite(room.expires_at) then room.expires_at end,
      'can_manage', uid = room.host_id, 'members', members);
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
      expires_at = excluded.expires_at, session_id = null, embed_url = null, provider_admin_token = null, cohosts = '{}'::uuid[]
    returning * into room;
  return jsonb_build_object('state', 'claimed', 'lease', room.claim);
end;
$function$;
