create or replace function private.wired_test_bot_yokai_tick()
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  original_subject text := current_setting('request.jwt.claim.sub', true);
  companion record;
  activity text;
  battle wired_duel.yokai_duels;
  finished_duel uuid;
  completed_care integer := 0;
  completed_duels integer := 0;
  failures jsonb := '[]'::jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('wired_test_bot_yokai_tick', 0))
    or not exists (select 1 from public.wired_bot_scheduler_control where enabled)
  then
    return jsonb_build_object('status', 'skipped');
  end if;

  for companion in
    select u.id as pet_id, u.species_id, a.id as bot_id, a.username
    from public.wired_bot_state s
    join public.profiles a on a.id = s.bot_id
    join auth.users au on au.id = a.id
    join public.user_pets u on u.owner_id = a.id
    join public.pet_species species on species.id = u.species_id and species.active
    where s.enabled and a.is_test_bot and not coalesce(u.is_test_subject, false)
      and a.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo')
      and coalesce(au.banned_until, '-infinity'::timestamptz) <= now()
    order by a.id, u.id
    for share of a, s
  loop
    perform set_config('request.jwt.claim.sub', companion.bot_id::text, true);

    -- The Train button uses the existing play activity.
    foreach activity in array array['feed','play','rest'] loop
      begin
        if not exists (
          select 1 from public.pet_actions h
          where h.user_id = companion.bot_id and h.pet_id = companion.pet_id
            and h.action_type = activity and h.created_at > now() - interval '29 minutes'
        ) then
          perform public.care_for_pet(companion.pet_id, activity);
          completed_care := completed_care + 1;
        end if;
      exception when others then
        failures := failures || jsonb_build_array(jsonb_build_object(
          'bot', companion.username, 'action', activity, 'error', sqlerrm));
      end;
    end loop;

    begin
      if exists (
        select 1 from wired_duel.daily_duel_usage d
        where d.member_id = companion.bot_id and d.is_bot and d.used > 0
          and d.utc_day = (clock_timestamp() at time zone 'UTC')::date
      ) or exists (
        select 1 from wired_duel.yokai_duels d
        where d.challenger = companion.bot_id and d.opponent is null and d.status = 'active'
      ) then
        continue;
      end if;

      perform wired_duel.yokai_duel_action('start_bot', null, companion.pet_id, companion.species_id, null, null);
      finished_duel := null;
      for round_number in 1..50 loop
        select d.* into battle from wired_duel.yokai_duels d
        where d.challenger = companion.bot_id and d.challenger_pet = companion.pet_id
          and d.opponent is null and d.status = 'active';
        exit when not found;
        finished_duel := battle.id;
        perform wired_duel.yokai_duel_action('move', battle.id, null, null, battle.turn,
          case when battle.challenger_ready[1] <= battle.turn then 2 else 1 end);
      end loop;

      if finished_duel is null or not exists (
        select 1 from wired_duel.yokai_duels d where d.id = finished_duel and d.status = 'finished'
      ) then
        raise exception 'Scheduled arena duel did not finish';
      end if;
      completed_duels := completed_duels + 1;
    exception when others then
      failures := failures || jsonb_build_array(jsonb_build_object(
        'bot', companion.username, 'action', 'arena_duel', 'error', sqlerrm));
    end;
  end loop;

  perform set_config('request.jwt.claim.sub', coalesce(original_subject, ''), true);
  if failures <> '[]'::jsonb then
    raise warning 'WIRED test-bot yōkai activity errors: %', failures;
  end if;
  return jsonb_build_object('care_actions', completed_care, 'duels_finished', completed_duels, 'errors', failures);
end;
$$;

revoke all on function private.wired_test_bot_yokai_tick() from public, anon, authenticated, service_role;

select cron.schedule('wired-test-bot-yokai', '*/30 * * * *',
  'select private.wired_test_bot_yokai_tick()');
