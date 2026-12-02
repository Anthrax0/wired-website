create table wired_private.hidden_online_status (
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table wired_private.hidden_online_status enable row level security;
revoke all on wired_private.hidden_online_status from public, anon, authenticated;

create function wired_private.my_online_visibility(p_visible boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare viewer uuid := auth.uid();
begin
 if viewer is null then raise exception 'Sign in to change online visibility.'; end if;
 if p_visible is true then
  delete from wired_private.hidden_online_status where user_id = viewer;
 elsif p_visible is false then
  insert into wired_private.hidden_online_status(user_id) values(viewer) on conflict do nothing;
  delete from wired_private.community_presence where user_id = viewer;
  delete from wired_duel.online_presence where user_id = viewer;
 end if;
 return not exists (select 1 from wired_private.hidden_online_status where user_id = viewer);
end;
$$;
revoke all on function wired_private.my_online_visibility(boolean) from public, anon, authenticated;
grant execute on function wired_private.my_online_visibility(boolean) to authenticated;

create function public.my_online_visibility(p_visible boolean default null)
returns boolean language sql security invoker set search_path = '' as $$
 select wired_private.my_online_visibility(p_visible);
$$;
revoke all on function public.my_online_visibility(boolean) from public, anon, authenticated;
grant execute on function public.my_online_visibility(boolean) to authenticated;

CREATE OR REPLACE FUNCTION wired_private.community_activity(p_community_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  viewer uuid := auth.uid();
  seen_at timestamptz := statement_timestamp();
  joined boolean;
  online_count bigint;
  active_count bigint;
begin
  if viewer is null or not exists (
    select 1 from public.communities c
    where c.id = p_community_id
  ) or exists (
    select 1 from public.community_bans b
    where b.community_id = p_community_id and b.user_id = viewer
      and (b.expires_at is null or b.expires_at > seen_at)
  ) or exists (
    select 1 from public.community_members m
    where m.community_id = p_community_id and m.user_id = viewer and m.banned is true
      and (m.banned_until is null or m.banned_until > seen_at)
  ) then
    return null;
  end if;

  select exists (
    select 1 from public.community_members m
    where m.community_id = p_community_id and m.user_id = viewer
  ) or exists (
    select 1 from public.communities c where c.id = p_community_id and c.owner_id = viewer
  ) into joined;

  if joined then
    if not exists (select 1 from wired_private.hidden_online_status h where h.user_id = viewer) then
    insert into wired_private.community_presence as presence (community_id, user_id, last_seen)
    values (p_community_id, viewer, seen_at)
    on conflict (community_id, user_id) do update set last_seen = excluded.last_seen
    where presence.last_seen < excluded.last_seen - interval '15 seconds';
    end if;
  elsif not exists (
    select 1 from public.communities c
    where c.id = p_community_id and c.visibility = 'public' and c.discoverable is true
  ) then
    return null;
  end if;

  select count(*) filter (where p.last_seen >= seen_at - interval '75 seconds'), count(*)
    into online_count, active_count
  from wired_private.community_presence p
  join public.communities c on c.id = p.community_id
  left join public.community_members m on m.community_id = p.community_id and m.user_id = p.user_id
  where p.community_id = p_community_id and p.last_seen >= seen_at - interval '24 hours'
    and not exists (select 1 from wired_private.hidden_online_status h where h.user_id = p.user_id)
    and (m.user_id is not null or c.owner_id = p.user_id)
    and (m.banned is not true or m.banned_until <= seen_at)
    and not exists (
      select 1 from public.community_bans b where b.community_id = p.community_id and b.user_id = p.user_id
        and (b.expires_at is null or b.expires_at > seen_at)
    )
    and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id = viewer and b.blocked_id = p.user_id)
         or (b.blocker_id = p.user_id and b.blocked_id = viewer)
    );

  return jsonb_build_object('online', online_count, 'active_today', active_count);
end
$function$;

CREATE OR REPLACE FUNCTION wired_private.community_member_directory(p_community_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with community as (
    select c.id, c.owner_id
    from public.communities c
    where c.id = p_community_id
      and auth.uid() is not null
      and (c.owner_id = auth.uid() or exists (
        select 1 from public.community_members m
        where m.community_id = c.id and m.user_id = auth.uid()
      ))
  ), members as (
    select m.user_id, m.role::text as role, m.joined_at
    from public.community_members m
    join community c on c.id = m.community_id
    union all
    select c.owner_id, 'owner', null
    from community c
    where c.owner_id is not null and not exists (
      select 1 from public.community_members m
      where m.community_id = c.id and m.user_id = c.owner_id
    )
  ), visible as (
    select m.* from members m
    where not exists (
      select 1 from public.community_members banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and banned.banned is true
        and (banned.banned_until is null or banned.banned_until > statement_timestamp())
    ) and not exists (
      select 1 from public.community_bans banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and (banned.expires_at is null or banned.expires_at > statement_timestamp())
    ) and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
         or (b.blocker_id = m.user_id and b.blocked_id = auth.uid())
    )
  )
  select case when exists (select 1 from visible where user_id = auth.uid()) then
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id,
        'role', case when m.user_id = c.owner_id then 'owner' else m.role end,
        'username', coalesce(nullif(local.nickname, ''), p.username),
        'avatar_url', coalesce(nullif(local.avatar_url, ''), p.avatar_url),
        'online', coalesce(presence.last_seen >= statement_timestamp() - interval '75 seconds', false)
          and not exists (select 1 from wired_private.hidden_online_status h where h.user_id = m.user_id),
        'following', f.following_id is not null
      ) order by m.joined_at desc nulls last, m.user_id)
      from visible m
      cross join community c
      left join public.profiles p on p.id = m.user_id
      left join public.community_profiles local on local.community_id = c.id and local.user_id = m.user_id
      left join wired_private.community_presence presence on presence.community_id = c.id and presence.user_id = m.user_id
      left join public.community_profile_follows f
        on f.community_id = c.id and f.follower_id = auth.uid() and f.following_id = m.user_id
    ), '[]'::jsonb)
  end;
$function$;

CREATE OR REPLACE FUNCTION wired_private.community_member_directory_page(p_community_id uuid, p_page integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with community as (
    select c.id, c.owner_id
    from public.communities c
    where c.id = p_community_id
      and auth.uid() is not null
      and (c.owner_id = auth.uid() or exists (
        select 1 from public.community_members m
        where m.community_id = c.id and m.user_id = auth.uid()
      ))
  ), members as (
    select m.user_id, m.role::text as role, m.joined_at
    from public.community_members m
    join community c on c.id = m.community_id
    union all
    select c.owner_id, 'owner', null
    from community c
    where c.owner_id is not null and not exists (
      select 1 from public.community_members m
      where m.community_id = c.id and m.user_id = c.owner_id
    )
  ), visible as (
    select m.* from members m
    where not exists (
      select 1 from public.community_members banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and banned.banned is true
        and (banned.banned_until is null or banned.banned_until > statement_timestamp())
    ) and not exists (
      select 1 from public.community_bans banned
      where banned.community_id = p_community_id and banned.user_id = m.user_id
        and (banned.expires_at is null or banned.expires_at > statement_timestamp())
    ) and not exists (
      select 1 from public.wired_user_blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
         or (b.blocker_id = m.user_id and b.blocked_id = auth.uid())
    )
  ), roster as (
    select m.user_id, case when m.user_id = c.owner_id then 'owner' else m.role end as role, m.joined_at
    from visible m cross join community c
    where exists (select 1 from visible viewer where viewer.user_id = auth.uid())
  ), totals as (
    select count(*) as member_count, count(*) filter (where role not in ('owner','mod')) as recent_count
    from roster
  ), bounds as (
    select *, least(greatest(coalesce(p_page, 0), 0), greatest((recent_count - 1) / 30, 0)) as page
    from totals
  ), recent_page as (
    select user_id from roster where role not in ('owner','mod')
    order by joined_at desc nulls last, user_id
    limit 30 offset (select page * 30 from bounds)
  ), online as (
    select presence.user_id from wired_private.community_presence presence
    where presence.community_id = p_community_id
      and presence.last_seen >= statement_timestamp() - interval '75 seconds'
      and not exists (select 1 from wired_private.hidden_online_status h where h.user_id = presence.user_id)
  ), selected as (
    select r.*, rp.user_id is not null as on_page, o.user_id is not null as online
    from roster r
    left join recent_page rp using (user_id)
    left join online o using (user_id)
    where r.role in ('owner','mod') or rp.user_id is not null or o.user_id is not null
  )
  select case when exists (select 1 from visible where user_id = auth.uid()) then
    jsonb_build_object('member_count', b.member_count, 'recent_count', b.recent_count, 'page', b.page, 'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'role', m.role,
        'username', coalesce(nullif(local.nickname, ''), p.username),
        'avatar_url', coalesce(nullif(local.avatar_url, ''), p.avatar_url),
        'online', m.online, 'on_page', m.on_page, 'following', f.following_id is not null
      ) order by m.joined_at desc nulls last, m.user_id)
      from selected m
      left join public.profiles p on p.id = m.user_id
      left join public.community_profiles local on local.community_id = p_community_id and local.user_id = m.user_id
      left join public.community_profile_follows f on f.community_id = p_community_id
        and f.follower_id = auth.uid() and f.following_id = m.user_id
    ), '[]'::jsonb))
  end
  from bounds b;
$function$;

CREATE OR REPLACE FUNCTION wired_duel.yokai_duel_action(p_action text, p_id uuid, p_pet uuid, p_target uuid, p_turn integer, p_move integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  duel wired_duel.yokai_duels;
  fighter jsonb;
  bot_fighter jsonb;
  usage_day date;
  sender boolean;
  matched_member uuid;
begin
  if actor is null then raise exception 'Sign in to battle.'; end if;

  update wired_duel.yokai_duels d set
    status = 'finished', updated_at = clock_timestamp(), reason = 'Invitation expired'
  where actor in (d.challenger, d.opponent) and d.status = 'pending'
    and d.deadline <= clock_timestamp();

  if p_action = 'list' then
    for duel in
      select d.* from wired_duel.yokai_duels d
      where actor in (d.challenger, d.opponent) and d.status = 'active'
        and d.deadline <= clock_timestamp()
        and (d.opponent is null or not private.yokai_pound_blocked(d.challenger, d.opponent))
      order by d.id for update skip locked
    loop
      perform wired_duel.resolve_yokai_duel_round(duel);
    end loop;
  end if;

  if p_action = 'start_bot' then
    fighter := wired_duel.yokai_duel_fighter(p_pet, actor);
    if fighter is null then raise exception 'Choose a companion you own.'; end if;
    select wired_duel.species_fighter(s.id, (fighter->>'level')::integer, null)
      into bot_fighter from public.pet_species s where s.id = p_target and s.active;
    if bot_fighter is null then raise exception 'Choose an available bot opponent.'; end if;
    perform wired_duel.consume_daily_duel(actor, (clock_timestamp() at time zone 'UTC')::date, true);
    insert into wired_duel.yokai_duels
      (challenger, challenger_pet, challenger_fighter, challenger_hp, opponent_fighter, opponent_hp, status, deadline)
    values (actor, p_pet, fighter, (fighter->>'hp')::integer, bot_fighter,
      (bot_fighter->>'hp')::integer, 'active', clock_timestamp() + interval '45 seconds')
    on conflict do nothing;
    if not found then raise exception 'Finish your active bot duel first.'; end if;
    return '{}'::jsonb;
  end if;

  if p_action in ('invite', 'invite_pet') then
    if p_action = 'invite' then raise exception 'Choose a specific companion to challenge.'; end if;
    if p_action = 'invite_pet' and p_id is null then raise exception 'Choose the companion to challenge.'; end if;
    if p_target is null or p_target = actor
      or not exists (select 1 from public.profiles where id = p_target)
      or private.yokai_pound_blocked(actor, p_target) then
      raise exception 'This member is unavailable for a duel.';
    end if;
    fighter := wired_duel.yokai_duel_fighter(p_pet, actor);
    if fighter is null then raise exception 'Choose a companion you own.'; end if;
    if p_action = 'invite_pet' then
      perform 1 from public.user_pets where id=p_id and owner_id=p_target and allow_duel_invites for share;
      if not found then raise exception 'This companion is not accepting duel invitations.'; end if;
      bot_fighter := wired_duel.yokai_duel_fighter(p_id, p_target);
      if bot_fighter is null then raise exception 'The challenged companion is unavailable.'; end if;
    end if;
    insert into wired_duel.yokai_duels (challenger, opponent, challenger_pet, challenger_fighter, challenger_hp, opponent_pet, opponent_fighter)
    values (actor, p_target, p_pet, fighter, (fighter->>'hp')::integer, case when p_action = 'invite_pet' then p_id end, bot_fighter)
    on conflict do nothing;
    if not found then raise exception 'You already have an open duel with this member.'; end if;
    return '{}'::jsonb;
  end if;

  if p_action = 'match_online' then
    if p_turn is null or p_turn not between 1 and 99 or not exists (
      select 1 from public.pet_species where id = p_target and active
    ) then raise exception 'Choose an available species and a level from 1 to 99.'; end if;
    fighter := wired_duel.yokai_duel_fighter(p_pet, actor);
    if fighter is null then raise exception 'Choose a companion you own.'; end if;
    perform pg_advisory_xact_lock(hashtextextended('wired-online-duel:' || actor::text, 0));
    if exists (select 1 from wired_duel.yokai_duels x where x.challenger = actor
      and x.requested_species is not null and x.status = 'pending') then
      raise exception 'You already have an online challenge pending.';
    end if;
    insert into wired_duel.yokai_duels
      (challenger, opponent, challenger_pet, challenger_fighter, challenger_hp, requested_species, requested_level)
    select actor, p.user_id, p_pet, fighter, (fighter->>'hp')::integer, p_target, p_turn
    from wired_duel.online_presence p
    where p.user_id <> actor and p.seen_at > clock_timestamp() - interval '45 seconds'
      and not exists (select 1 from wired_private.hidden_online_status h where h.user_id = p.user_id)
      and not private.yokai_pound_blocked(actor, p.user_id)
      and exists (select 1 from public.user_pets u where u.owner_id = p.user_id
        and u.species_id = p_target and u.level = p_turn and u.allow_duel_invites)
      and not exists (select 1 from wired_duel.yokai_duels x
        where (x.challenger, x.opponent) in ((actor, p.user_id), (p.user_id, actor))
          and (x.status in ('pending', 'active') or (x.requested_species is not null
            and x.reason = 'Invitation declined' and x.updated_at > clock_timestamp() - interval '5 minutes')))
    order by random()
    limit 1
    on conflict do nothing
    returning opponent into matched_member;
    if matched_member is null then raise exception 'No online member is available with a matching Yokai.'; end if;
    return jsonb_build_object('member', (select username from public.profiles where id = matched_member));
  end if;

  if p_action = 'list' then
    if not exists (select 1 from wired_private.hidden_online_status h where h.user_id = actor) then
    insert into wired_duel.online_presence as presence (user_id, seen_at)
      values (actor, clock_timestamp())
      on conflict (user_id) do update set seen_at = excluded.seen_at
      where presence.seen_at < excluded.seen_at - interval '10 seconds';
    end if;
    return coalesce((
      select jsonb_agg(to_jsonb(row_data)) from (
        select d.id, d.challenger, d.opponent, d.challenger_fighter, coalesce(d.opponent_fighter, case when d.opponent = actor and d.status = 'pending' and d.requested_species is not null then (select wired_duel.yokai_duel_fighter(u.id,actor) from public.user_pets u where u.owner_id=actor and u.species_id=d.requested_species and u.level=d.requested_level and u.allow_duel_invites order by u.id limit 1) end) as opponent_fighter, d.opponent_pet as challenged_pet_id,
          d.challenger_hp, d.opponent_hp, d.status, d.turn, d.deadline, d.winner, d.reason, d.history,
          case when d.status = 'finished' then
            case when d.reason in ('Invitation expired', 'Turn timed out') then d.deadline else d.updated_at end
          end as finished_at,
          case when d.challenger = actor then d.challenger_ready else d.opponent_ready end ready,
          case when d.challenger = actor then d.challenger_move else d.opponent_move end my_move,
          case when d.challenger = actor then d.opponent_move is not null else d.challenger_move is not null end opponent_locked,
          case when d.winner is not null and d.winner <> actor then d.loser_reward_xp when d.opponent is null and d.winner is null and d.reason = 'Knockout' and d.challenger_hp = 0 and d.opponent_hp > 0 then d.loser_reward_xp when d.winner is null and d.opponent = actor then d.opponent_draw_xp else d.reward_xp end as reward_xp,
          case when d.winner is not null and d.winner <> actor then d.loser_reward_points when d.opponent is null and d.winner is null and d.reason = 'Knockout' and d.challenger_hp = 0 and d.opponent_hp > 0 then d.loser_reward_points when d.winner is null and d.opponent = actor then d.opponent_draw_points else d.reward_points end as reward_points,
          d.opponent is null as is_bot, d.requested_species, d.requested_level,
          case when d.opponent = actor and d.status = 'pending' and d.requested_species is not null then (
            select u.id from public.user_pets u where u.owner_id = actor
              and u.species_id = d.requested_species and u.level = d.requested_level and u.allow_duel_invites order by u.id limit 1
          ) end as matching_pet_id,
          cp.username challenger_name, coalesce(op.username, 'Bot: ' || (d.opponent_fighter->>'name')) opponent_name
        from wired_duel.yokai_duels d
        join public.profiles cp on cp.id = d.challenger
        left join public.profiles op on op.id = d.opponent
        where actor in (d.challenger, d.opponent)
          and (d.opponent is null or not private.yokai_pound_blocked(d.challenger, d.opponent))
        order by (d.status = 'active') desc, (d.status = 'pending') desc, d.updated_at desc, d.id
        limit 20
      ) row_data
    ), '[]'::jsonb);
  end if;

  select * into duel from wired_duel.yokai_duels d where d.id = p_id
    and actor in (d.challenger, d.opponent) for update;
  if not found or (duel.opponent is not null and private.yokai_pound_blocked(duel.challenger, duel.opponent)) then
    raise exception 'Duel unavailable.';
  end if;
  if duel.status = 'finished' then return '{}'::jsonb; end if;
  if duel.deadline <= clock_timestamp() then
    if duel.status = 'pending' then
      update wired_duel.yokai_duels set status = 'finished', reason = 'Invitation expired',
        updated_at = clock_timestamp() where id = duel.id;
      return '{}'::jsonb;
    elsif p_action = 'move' then
      perform wired_duel.resolve_yokai_duel_round(duel);
      return '{}'::jsonb;
    end if;
  end if;
  sender := actor = duel.challenger;

  if p_action = 'accept' and duel.status = 'pending' and not sender then
    if duel.opponent_pet is not null then
      if p_pet is not null and p_pet <> duel.opponent_pet then raise exception 'Accept using the challenged companion.'; end if;
      p_pet := duel.opponent_pet;
    end if;
    perform 1 from public.user_pets where id in (duel.challenger_pet, p_pet) order by id for share;
    if not exists (select 1 from public.user_pets where id=p_pet and owner_id=actor and allow_duel_invites) then raise exception 'This companion is not accepting duel invitations.'; end if;
    fighter := wired_duel.yokai_duel_fighter(p_pet, actor);
    if fighter is null then raise exception 'Choose a companion you own.'; end if;
    if duel.requested_species is not null and not exists (
      select 1 from public.user_pets u where u.id = p_pet and u.owner_id = actor
        and u.species_id = duel.requested_species and u.level = duel.requested_level
    ) then raise exception 'Choose a Yokai that matches the requested species and level.'; end if;
    duel.challenger_fighter := wired_duel.yokai_duel_fighter(duel.challenger_pet, duel.challenger);
    if duel.challenger_fighter is null then
      update wired_duel.yokai_duels set status = 'finished', reason = 'Challenger companion unavailable',
        updated_at = clock_timestamp() where id = duel.id;
      return '{}'::jsonb;
    end if;
    usage_day := (clock_timestamp() at time zone 'UTC')::date;
    perform wired_duel.consume_daily_duel(least(duel.challenger, duel.opponent), usage_day, false);
    perform wired_duel.consume_daily_duel(greatest(duel.challenger, duel.opponent), usage_day, false);
    update wired_duel.yokai_duels set status = 'active', opponent_pet = p_pet,
      challenger_fighter = duel.challenger_fighter, challenger_hp = (duel.challenger_fighter->>'hp')::integer,
      opponent_fighter = fighter, opponent_hp = (fighter->>'hp')::integer,
      deadline = clock_timestamp() + interval '45 seconds', updated_at = clock_timestamp() where id = duel.id;
  elsif p_action = 'leave' then
    update wired_duel.yokai_duels set status = 'finished', updated_at = clock_timestamp(),
      reason = case when duel.status = 'active' then 'Forfeit'
                    when sender then 'Invitation canceled' else 'Invitation declined' end,
      winner = case when duel.status = 'active' then
        case when sender then duel.opponent else duel.challenger end end where id = duel.id;
  elsif p_action = 'move' and duel.status = 'active' then
    if p_turn is distinct from duel.turn then return '{}'::jsonb; end if;
    fighter := case when sender then duel.challenger_fighter else duel.opponent_fighter end;
    if p_move is null or p_move < 0 or p_move > (fighter->>'tier')::integer + 1 then
      raise exception 'This move is unavailable.';
    end if;
    if p_move = 0 and (duel.history->-1->>case when sender then 'a' else 'b' end)::integer = 0 then
      raise exception 'Guard cannot be used two rounds in a row.';
    end if;
    if sender then
      if duel.challenger_move is not null then return '{}'::jsonb; end if;
      if p_move >= 2 and duel.challenger_ready[p_move - 1] > duel.turn then raise exception 'Skill recharging.'; end if;
      duel.challenger_move := p_move;
    else
      if duel.opponent_move is not null then return '{}'::jsonb; end if;
      if p_move >= 2 and duel.opponent_ready[p_move - 1] > duel.turn then raise exception 'Skill recharging.'; end if;
      duel.opponent_move := p_move;
    end if;
    if duel.opponent is not null and (duel.challenger_move is null or duel.opponent_move is null) then
      update wired_duel.yokai_duels
      set challenger_move = duel.challenger_move, opponent_move = duel.opponent_move,
          updated_at = clock_timestamp() where id = duel.id;
      return '{}'::jsonb;
    end if;
    perform wired_duel.resolve_yokai_duel_round(duel);
  else
    raise exception 'This action is unavailable.';
  end if;
  return '{}'::jsonb;
end
$function$;
