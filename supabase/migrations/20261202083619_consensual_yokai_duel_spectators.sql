alter table wired_duel.yokai_duels
 add column challenger_spectators boolean not null default false,
 add column opponent_spectators boolean not null default false;
create index yokai_live_spectator_duels on wired_duel.yokai_duels(updated_at desc)
 where status='active' and challenger_spectators and opponent_spectators;

create function wired_private.yokai_spectators(p_action text,p_duel uuid,p_allowed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid();
begin
 if viewer is null then raise exception 'Sign in to watch duels.'; end if;
 if p_action='consent' then
  if p_allowed is null then raise exception 'Choose whether to allow spectators.'; end if;
  update wired_duel.yokai_duels d set
   challenger_spectators=case when d.challenger=viewer then p_allowed else d.challenger_spectators end,
   opponent_spectators=case when d.opponent=viewer then p_allowed else d.opponent_spectators end
  where d.id=p_duel and d.status='active' and d.opponent is not null and viewer in (d.challenger,d.opponent)
   and (not p_allowed or not private.yokai_pound_blocked(d.challenger,d.opponent));
  if not found then raise exception 'This duel is unavailable.'; end if;
  return to_jsonb(p_allowed);
 elsif p_action in ('list','watch') then
  return coalesce((
   select jsonb_agg(item order by updated_at desc) from (
    select d.updated_at,jsonb_build_object('id',d.id,'challenger_name',a.username,'opponent_name',b.username,'ranked',d.ranked_started_at is not null)
     || case when p_action='watch' then jsonb_build_object(
       'turn',d.turn,'challenger_hp',d.challenger_hp,'opponent_hp',d.opponent_hp,
       'challenger_fighter',d.challenger_fighter,'opponent_fighter',d.opponent_fighter,
       'last_round',d.history->-1
      ) else '{}'::jsonb end as item
    from wired_duel.yokai_duels d
    join public.profiles a on a.id=d.challenger join public.profiles b on b.id=d.opponent
    where d.status='active' and d.challenger_spectators and d.opponent_spectators
     and viewer not in (d.challenger,d.opponent)
     and public.wired_can_interact_with(d.challenger) and public.wired_can_interact_with(d.opponent)
     and not private.yokai_pound_blocked(d.challenger,d.opponent)
     and (p_action='list' or d.id=p_duel)
    order by d.updated_at desc limit 25
   ) matches
  ),'[]'::jsonb);
 end if;
 raise exception 'Unknown spectator action.';
end;
$$;
revoke all on function wired_private.yokai_spectators(text,uuid,boolean) from public,anon,authenticated;
grant execute on function wired_private.yokai_spectators(text,uuid,boolean) to authenticated;

create function public.yokai_spectators(p_action text,p_duel uuid default null,p_allowed boolean default null)
returns jsonb language sql security invoker set search_path='' as $$
 select wired_private.yokai_spectators(p_action,p_duel,p_allowed);
$$;
revoke all on function public.yokai_spectators(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.yokai_spectators(text,uuid,boolean) to authenticated;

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
          d.opponent is null as is_bot, d.requested_species, d.requested_level, d.ranked_started_at is not null as ranked,
          case when d.challenger=actor then d.challenger_spectators else d.opponent_spectators end as my_spectator_consent,
          d.challenger_spectators and d.opponent_spectators as spectators_allowed,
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
$function$
;
