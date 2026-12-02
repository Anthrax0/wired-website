create or replace function wired_private.ranked_yokai_duels(p_action text,p_pet uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 now_at timestamptz;
 usage_date date;
 companion uuid;
 selected_rarity text;
 rival record;
 fighter jsonb;
 opposing jsonb;
 match_id uuid;
begin
 if actor is null then raise exception 'Sign in to enter ranked duels.'; end if;
 if p_action='leaderboard' then
  return coalesce((
   select jsonb_agg(row_to_json(board) order by board.score desc,board.wins desc,board.username)
   from (
    select p.username, sum(case when d.winner=t.member then 3 when d.winner is null then 1 else 0 end) score,
     count(*) filter (where d.winner=t.member) wins, count(*) matches
    from wired_duel.yokai_duels d
    cross join lateral (values(d.challenger),(d.opponent)) t(member)
    join public.profiles p on p.id=t.member
    where d.ranked_started_at>=date_trunc('month',statement_timestamp() at time zone 'UTC') at time zone 'UTC'
      and d.status='finished' and d.reason in ('Knockout','Round limit')
      and jsonb_path_exists(d.history,'$[*] ? (@.a != null)')
      and jsonb_path_exists(d.history,'$[*] ? (@.b != null)')
      and public.wired_can_interact_with(t.member)
    group by t.member,p.username order by score desc,wins desc,p.username limit 25
   ) board
  ),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('queue','poll','leave') then raise exception 'Unknown ranked duel action.'; end if;
 perform pg_advisory_xact_lock(hashtext('wired-ranked-yokai-matchmaking'));
 now_at:=clock_timestamp();
 usage_date:=(now_at at time zone 'UTC')::date;
 if p_action='leave' then
  delete from wired_duel.ranked_queue where member_id=actor;
  return jsonb_build_object('queued',false);
 end if;
 select d.id into match_id from wired_duel.yokai_duels d
  where actor in (d.challenger,d.opponent) and d.status='active' and d.ranked_started_at is not null
   and not private.yokai_pound_blocked(d.challenger,d.opponent)
  order by d.ranked_started_at desc limit 1;
 if match_id is not null then return jsonb_build_object('match',match_id); end if;

 if p_action='queue' then
  if exists(select 1 from public.profiles where id=actor and is_test_bot) then raise exception 'Ranked duels are for member accounts.'; end if;
  select p.id into companion from public.user_pets p join public.pet_species s on s.id=p.species_id
   where p.id=p_pet and p.owner_id=actor and s.active;
  if companion is null then raise exception 'Choose a companion you own.'; end if;
  insert into wired_duel.ranked_queue(member_id,pet_id,queued_at,seen_at) values(actor,companion,now_at,now_at)
  on conflict(member_id) do update set pet_id=excluded.pet_id, queued_at=excluded.queued_at,seen_at=excluded.seen_at;
 else
  update wired_duel.ranked_queue set seen_at=now_at where member_id=actor and seen_at>now_at-interval '25 seconds' returning pet_id into companion;
  if companion is null then return jsonb_build_object('queued',false); end if;
 end if;
 if not private.has_wired_staff_role(actor) and exists(select 1 from wired_duel.daily_duel_usage u
   where u.member_id=actor and u.utc_day=usage_date and not u.is_bot and u.used>=5)
 then raise exception 'Daily member duel limit reached. Duels reset at midnight UTC.'; end if;

 select lower(s.rarity),wired_duel.species_fighter(s.id,15,p.nickname) into selected_rarity,fighter
 from public.user_pets p join public.pet_species s on s.id=p.species_id
 where p.id=companion and p.owner_id=actor and s.active for share of p;
 if fighter is null then
  delete from wired_duel.ranked_queue where member_id=actor;
  return jsonb_build_object('queued',false);
 end if;
 select q.member_id,q.pet_id,wired_duel.species_fighter(s.id,15,p.nickname) as fighter into rival
 from wired_duel.ranked_queue q
 join public.user_pets p on p.id=q.pet_id and p.owner_id=q.member_id
 join public.pet_species s on s.id=p.species_id and s.active
 join public.profiles profile on profile.id=q.member_id and profile.is_test_bot is not true
 where q.member_id<>actor and q.seen_at>now_at-interval '25 seconds' and lower(s.rarity)=selected_rarity
  and not private.yokai_pound_blocked(actor,q.member_id)
  and not exists(select 1 from wired_duel.yokai_duels d where q.member_id in (d.challenger,d.opponent) and d.status='active' and d.ranked_started_at is not null)
  and not exists(select 1 from wired_duel.yokai_duels d where (d.challenger,d.opponent) in ((actor,q.member_id),(q.member_id,actor))
    and (d.status='active' or (d.status='pending' and d.deadline>now_at) or d.ranked_started_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC'))
  and (private.has_wired_staff_role(q.member_id) or not exists(select 1 from wired_duel.daily_duel_usage u
   where u.member_id=q.member_id and u.utc_day=usage_date and not u.is_bot and u.used>=5))
 order by q.queued_at,q.member_id limit 1 for share of p;
 if rival.member_id is null then return jsonb_build_object('queued',true); end if;
 opposing:=rival.fighter;
 begin
  perform wired_duel.consume_daily_duel(least(actor,rival.member_id),usage_date,false);
  perform wired_duel.consume_daily_duel(greatest(actor,rival.member_id),usage_date,false);
  insert into wired_duel.yokai_duels(challenger,opponent,challenger_pet,opponent_pet,challenger_fighter,opponent_fighter,challenger_hp,opponent_hp,status,deadline,ranked_started_at)
   values(actor,rival.member_id,companion,rival.pet_id,fighter,opposing,(fighter->>'hp')::integer,(opposing->>'hp')::integer,'active',clock_timestamp()+interval '45 seconds',now_at)
   returning id into match_id;
 exception when unique_violation then
  return jsonb_build_object('queued',true);
 end;
 delete from wired_duel.ranked_queue where member_id in (actor,rival.member_id);
 return jsonb_build_object('match',match_id);
end;
$$;
