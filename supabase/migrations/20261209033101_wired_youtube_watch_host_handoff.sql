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
  if operation in ('appoint', 'transfer_host') then
    perform 1 from public.thread_members where thread_id = tid and user_id = item and hidden_at is null for share;
    if not found then raise exception 'Choose an active chat member'; end if;
  end if;
  -- Serialize party creation/reclamation for this thread.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wired-watch:' || tid::text, 0));
  select * into party from public.wired_watch_parties where thread_id = tid for update;
  if found and party.current_item is null and party.video_id is null and not party.playing
    and party.updated_at <= statement_timestamp() - interval '15 minutes'
    and not exists (select 1 from public.wired_watch_party_queue q where q.thread_id = tid) then
    if operation <> 'start' then return false; end if;
    if not private.wired_watch_party_access(tid, actor) then
      raise exception 'Watch Party unavailable' using errcode = '42501';
    end if;
    delete from public.wired_watch_parties where thread_id = tid;
    party := null;
  end if;
  if party.thread_id is null then
    if operation <> 'start' or not private.wired_watch_party_access(tid, actor) then
      raise exception 'Watch Party unavailable' using errcode = '42501';
    end if;
    insert into public.wired_watch_parties (thread_id, host_id)
    values (tid, actor) returning * into party;
  end if;
  if not private.wired_watch_party_continues(tid, party.host_id, party.cohosts) then
    raise exception 'Watch Party unavailable' using errcode = '42501';
  end if;
  if operation in ('transfer_host','claim_host') then
    if not private.wired_watch_party_access(tid, actor) then raise exception 'Watch Party unavailable' using errcode = '42501'; end if;
    if operation = 'transfer_host' then
      if party.host_id <> actor or item is null or item = actor or not private.wired_watch_party_access(tid,item) then raise exception 'Choose an eligible chat member as host' using errcode = '42501'; end if;
    else
      if not (actor = any(party.cohosts)) or exists (select 1 from public.thread_members m where m.thread_id=tid and m.user_id=party.host_id and m.hidden_at is null) then raise exception 'Only a co-host can take over after the host leaves the chat' using errcode = '42501'; end if;
      item := actor;
    end if;
    -- Preserve revision and timestamp: host changes must not reset playback.
    update public.wired_watch_parties set host_id=item, cohosts=array_remove(cohosts,item) where thread_id=tid;
    return true;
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
    'host_active', exists(select 1 from public.thread_members hm where hm.thread_id=tid and hm.user_id=p.host_id and hm.hidden_at is null),
    'server_time', statement_timestamp()
  )
  from public.wired_watch_parties p
  where p.thread_id = tid and private.wired_watch_party_continues(tid, p.host_id, p.cohosts)
    and not (p.current_item is null and p.video_id is null and not p.playing
      and p.updated_at <= statement_timestamp() - interval '15 minutes'
      and not exists (select 1 from public.wired_watch_party_queue q where q.thread_id = tid));
$function$;
