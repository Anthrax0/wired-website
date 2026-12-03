CREATE OR REPLACE FUNCTION private.wired_award_chat_xp()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  awarded_at timestamptz := clock_timestamp();
  award_day date := (awarded_at at time zone 'UTC')::date;
begin
  if new.author_id is null or new.unsent_at is not null
     or (coalesce(btrim(new.body), '') = '' and new.image_path is null and new.voice_path is null)
     or coalesce(new.body, '') in ('WIRED Watch Party invitation', 'WIRED shared browser invitation')
     or right(coalesce(new.body, ''), 19) = ' has left the chat.'
     or not exists (
       select 1 from public.thread_members m join public.threads t on t.id = m.thread_id
       where t.id = new.thread_id and m.user_id = new.author_id and m.hidden_at is null
         and not t.direct_archived
         and (t.community_id is null or private.wired_active_community_member(t.community_id, new.author_id))
     ) then
    return new;
  end if;

  insert into private.wired_member_xp as xp (user_id, source, total_xp, earned_today, last_award)
  values (new.author_id, 'chat', 1, 1, awarded_at)
  on conflict (user_id, source) do update
  set total_xp = xp.total_xp + 1,
      earned_today = case when (xp.last_award at time zone 'UTC')::date = award_day
                          then xp.earned_today + 1 else 1 end,
      last_award = awarded_at
  where xp.last_award <= awarded_at - interval '1 minute'
    and ((xp.last_award at time zone 'UTC')::date <> award_day or xp.earned_today < 30);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.wired_watch_activity(tid uuid, provider text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  activity_key text;
  xp private.wired_member_xp%rowtype;
  seen_at timestamptz;
  earned integer;
begin
  if actor is null then return 0; end if;
  if provider = 'youtube' then
    select 'youtube:' || p.thread_id into activity_key
    from public.wired_watch_parties p
    where p.thread_id = tid and p.playing and p.current_item is not null
      and private.wired_watch_party_continues(tid, p.host_id, p.cohosts);
  elsif provider = 'hyperbeam' then
    select 'hyperbeam:' || r.session_id into activity_key
    from private.wired_hyperbeam_rooms r
    where r.thread_id = tid and r.expires_at > clock_timestamp() and r.embed_url is not null
      and private.wired_watch_party_continues(tid, r.host_id, r.cohosts);
  end if;
  if activity_key is null then return 0; end if;

  insert into private.wired_member_xp (user_id, source) values (actor, 'watch')
  on conflict (user_id, source) do nothing;
  select * into xp from private.wired_member_xp
  where user_id = actor and source = 'watch' for update;
  seen_at := clock_timestamp();
  if xp.watch_seen is null or xp.watch_seen < seen_at - interval '50 seconds'
     or xp.watch_key is distinct from activity_key then
    update private.wired_member_xp set watch_key = activity_key, watch_seen = seen_at, watch_started = seen_at
    where user_id = actor and source = 'watch';
    return 0;
  end if;
  if xp.watch_seen > seen_at - interval '15 seconds' then return 0; end if;

  earned := case when (xp.last_award at time zone 'UTC')::date = (seen_at at time zone 'UTC')::date
                 then xp.earned_today else 0 end;
  if xp.watch_started <= seen_at - interval '10 minutes' and earned <= 25 then
    update private.wired_member_xp
    set total_xp = total_xp + 5, earned_today = earned + 5, last_award = seen_at,
        watch_seen = seen_at, watch_started = seen_at
    where user_id = actor and source = 'watch';
    return 5;
  end if;
  update private.wired_member_xp set watch_seen = seen_at where user_id = actor and source = 'watch';
  return 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.wired_community_activity_totals(p_community_id uuid, p_member_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(user_id uuid, username text, avatar_url text, points bigint, checkins bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with activity as (
  select c.user_id, coalesce(sum(c.points),0)::bigint as points, count(*) as checkins
  from public.community_checkins c
  where c.community_id = p_community_id and (p_member_id is null or c.user_id = p_member_id)
  group by c.user_id
  union all
  select ranked.author_id, count(*) * 20, 0::bigint
  from (
   select p.author_id, p.created_at, row_number() over (
    partition by p.author_id, (p.created_at at time zone 'UTC')::date
    order by p.created_at, p.id
   ) as daily_position
   from public.posts p
   where p.community_id = p_community_id and p.removed is false and p.author_id is not null
     and (p_member_id is null or p.author_id = p_member_id)
  ) ranked
  where ranked.created_at < timestamptz '2026-12-03 14:56:32.752366+00' or ranked.daily_position <= 3
  group by ranked.author_id
  union all
  select ranked.author_id, count(*) * 3, 0::bigint
  from (
   select c.author_id, row_number() over (
    partition by c.author_id, (c.created_at at time zone 'UTC')::date
    order by c.created_at, c.id
   ) as daily_position
   from public.post_comments c
   join public.posts p on p.id = c.post_id
   where p.community_id = p_community_id and p.removed is false and c.author_id is not null
     and c.created_at >= timestamptz '2026-12-03 14:56:32.752366+00'
     and (coalesce(btrim(c.body),'') <> '' or c.has_image is true)
     and (p_member_id is null or c.author_id = p_member_id)
  ) ranked
  where ranked.daily_position <= 5
  group by ranked.author_id
 )
 select a.user_id, coalesce(pr.username::text,'WIRED member'), pr.avatar_url::text,
        sum(a.points)::bigint, sum(a.checkins)::bigint
 from activity a
 left join public.profiles pr on pr.id = a.user_id
 group by a.user_id, pr.username, pr.avatar_url
 order by sum(a.points) desc, sum(a.checkins) desc, a.user_id
 limit 20
$function$;
