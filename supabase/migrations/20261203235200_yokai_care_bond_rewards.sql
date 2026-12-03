create table private.yokai_care_bond_remainders (
  pet_id uuid not null references public.user_pets(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  xp_hundredths integer not null default 0 check (xp_hundredths between 0 and 99),
  point_hundredths integer not null default 0 check (point_hundredths between 0 and 99),
  primary key (pet_id, owner_id)
);
revoke all on private.yokai_care_bond_remainders from public, anon, authenticated;

-- Callers already hold the owned companion's row lock.
create function private.yokai_care_bond_rewards(p_pet_id uuid, p_owner_id uuid, p_xp integer, p_points integer)
returns table (xp integer, points integer)
language plpgsql set search_path = ''
as $$
declare
  days integer;
  rate integer;
  xp_credit integer;
  point_credit integer;
begin
  select count(*) into days
  from (
    select distinct (a.created_at at time zone 'UTC')::date
    from public.pet_actions a
    where a.pet_id = p_pet_id and a.user_id = p_owner_id
      and a.action_type in ('feed', 'play', 'rest')
    limit 30
  ) care;
  rate := case when days >= 30 then 6 when days >= 14 then 4 when days >= 3 then 2 else 0 end;
  if rate = 0 then
    return query select p_xp, p_points;
    return;
  end if;

  insert into private.yokai_care_bond_remainders (pet_id, owner_id)
  values (p_pet_id, p_owner_id) on conflict do nothing;

  select r.xp_hundredths + p_xp * rate, r.point_hundredths + p_points * rate
  into xp_credit, point_credit
  from private.yokai_care_bond_remainders r
  where r.pet_id = p_pet_id and r.owner_id = p_owner_id;

  update private.yokai_care_bond_remainders r
  set xp_hundredths = xp_credit % 100, point_hundredths = point_credit % 100
  where r.pet_id = p_pet_id and r.owner_id = p_owner_id;

  return query select p_xp + xp_credit / 100, p_points + point_credit / 100;
end;
$$;
revoke all on function private.yokai_care_bond_rewards(uuid, uuid, integer, integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.invoke_eternal_yokai_skill(p_pet_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_pet public.user_pets%rowtype;v_species public.pet_species%rowtype;v_last timestamptz;v_skill text;v_xp integer:=65;v_points integer:=55;v_roll integer;
begin
 if v_uid is null then raise exception 'Please log in first.';end if;
 select * into v_pet from public.user_pets where id=p_pet_id and owner_id=v_uid for update;
 if not found then raise exception 'You can only invoke skills for yokai you own.';end if;
 select * into v_species from public.pet_species where id=v_pet.species_id and active=true;
 if not found then raise exception 'This yokai is unavailable.';end if;
 if v_pet.level<coalesce(v_species.fourth_evolution_level,90) then raise exception 'Eternal skill unlocks at level 90.';end if;
 select max(created_at) into v_last from public.pet_actions where pet_id=p_pet_id and user_id=v_uid and action_type='eternal_skill';
 if v_last>now()-interval '7 hours' then raise exception 'Eternal skill is recharging.';end if;
 v_skill:=v_species.fourth_evolved_name||' — Veilbreaker';
 v_roll:=floor(random()*100)::integer;
 if v_roll<20 then v_xp:=v_xp+20;end if;
 v_points:=public.yokai_balanced_skill_points(v_species.rarity,4);
 v_xp := private.yokai_xp_with_rarity(p_pet_id, v_uid, v_xp);
 select rewards.xp, rewards.points into v_xp, v_points
  from private.yokai_care_bond_rewards(p_pet_id, v_uid, v_xp, v_points) rewards;
 insert into public.pet_actions(user_id,pet_id,action_type,xp_awarded,points_awarded) values(v_uid,p_pet_id,'eternal_skill',v_xp,v_points);
 update public.user_pets set xp=xp+v_xp,level=floor((xp+v_xp)::numeric/100)::integer+1,happiness=least(100,happiness+30),hunger=least(100,hunger+20),energy=least(100,energy+30),updated_at=now() where id=p_pet_id;
 insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(v_uid,v_points,'earn','yokai-eternal-skill:'||p_pet_id::text||':'||gen_random_uuid()::text,'Eternal yokai skill: '||v_skill);
 return jsonb_build_object('skill',v_skill,'xp',v_xp,'points',v_points,'happiness',30,'energy',30,'fullness',20,'critical',v_roll<20,'cooldown_seconds',25200);
end;$function$;

CREATE OR REPLACE FUNCTION public.invoke_ascendant_yokai_skill(p_pet_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid();v_pet public.user_pets%rowtype;v_species public.pet_species%rowtype;v_last timestamptz;v_skill text;v_xp integer:=42;v_points integer:=32;v_roll integer;
begin
 if v_uid is null then raise exception 'Please log in first.';end if;
 select * into v_pet from public.user_pets where id=p_pet_id and owner_id=v_uid for update;
 if not found then raise exception 'You can only invoke skills for yokai you own.';end if;
 select * into v_species from public.pet_species where id=v_pet.species_id and active=true;
 if not found then raise exception 'This yokai is unavailable.';end if;
 if v_pet.level<45 then raise exception 'Ascendant skill unlocks at level 45.';end if;
 select max(created_at) into v_last from public.pet_actions where pet_id=p_pet_id and user_id=v_uid and action_type='ascendant_skill';
 if v_last>now()-interval '5 hours' then raise exception 'Ascendant skill is recharging.';end if;
 v_skill:=v_species.third_evolved_name||' — Sovereign Eclipse';
 v_roll:=floor(random()*100)::integer;
 if v_roll<20 then v_xp:=v_xp+15;end if;
 v_points:=public.yokai_balanced_skill_points(v_species.rarity,3);
 v_xp := private.yokai_xp_with_rarity(p_pet_id, v_uid, v_xp);
 select rewards.xp, rewards.points into v_xp, v_points
  from private.yokai_care_bond_rewards(p_pet_id, v_uid, v_xp, v_points) rewards;
 insert into public.pet_actions(user_id,pet_id,action_type,xp_awarded,points_awarded) values(v_uid,p_pet_id,'ascendant_skill',v_xp,v_points);
 update public.user_pets set xp=xp+v_xp,level=floor((xp+v_xp)::numeric/100)::integer+1,happiness=least(100,happiness+22),hunger=least(100,hunger+12),energy=least(100,energy+22),updated_at=now() where id=p_pet_id;
 insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(v_uid,v_points,'earn','yokai-ascendant-skill:'||p_pet_id::text||':'||gen_random_uuid()::text,'Ascendant yokai skill: '||v_skill);
 return jsonb_build_object('skill',v_skill,'xp',v_xp,'points',v_points,'happiness',22,'energy',22,'fullness',12,'critical',v_roll<20,'cooldown_seconds',18000);
end;$function$;

CREATE OR REPLACE FUNCTION private.care_for_pet(p_pet_id uuid, p_action text, p_bond_bonus boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_xp integer;
  v_points integer;
  v_rarity text;
  v_level integer;
  v_last_action timestamptz;
begin
  if v_user_id is null then raise exception 'Please log in first.'; end if;
  if p_action not in ('feed','play','rest','groom','bond') then
    raise exception 'That pet activity is not available.';
  end if;

  select p.level,s.rarity into v_level,v_rarity from public.user_pets p join public.pet_species s on s.id=p.species_id
    where p.id = p_pet_id and p.owner_id = v_user_id
    for update of p;
  if not found then raise exception 'You can only care for your own pets.'; end if;

  select max(created_at) into v_last_action
    from public.pet_actions
    where user_id = v_user_id and pet_id = p_pet_id and action_type = p_action;
  if v_last_action is not null and v_last_action > now() - interval '15 minutes' then
    raise exception 'Your pet needs a little breather. Try that activity again in a moment!';
  end if;

  v_xp := 1 + (v_level - 1) / 5;
  v_points:=public.yokai_balanced_care_points(v_rarity,v_level);

  v_xp := private.yokai_xp_with_rarity(p_pet_id, v_user_id, v_xp);
  if p_bond_bonus and p_action in ('feed','play','rest') then
   select rewards.xp, rewards.points into v_xp, v_points
  from private.yokai_care_bond_rewards(p_pet_id, v_user_id, v_xp, v_points) rewards;
  end if;
  insert into public.pet_actions(user_id,pet_id,action_type,xp_awarded,points_awarded)
  values(v_user_id,p_pet_id,p_action,v_xp,v_points);

  update public.user_pets set
    xp = xp + v_xp,
    happiness = case
      when p_action = 'play' then least(100,happiness+12)
      when p_action in ('groom','bond') then least(100,happiness+7)
      when p_action = 'feed' then least(100,happiness+5)
      else least(100,happiness+3) end,
    hunger = case when p_action = 'feed' then least(100,hunger+30)
                  when p_action = 'play' then greatest(0,hunger-5) else hunger end,
    energy = case when p_action = 'play' then greatest(0,energy-10)
                  when p_action = 'rest' then least(100,energy+30) else energy end,
    updated_at = now()
  where id = p_pet_id and owner_id = v_user_id;

  insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description)
  values(
    v_user_id, v_points, 'earn',
    'pet-care:' || p_pet_id::text || ':' || gen_random_uuid()::text,
    'Pet care reward: ' || p_action || ' companion'
  );

  return p_pet_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.invoke_yokai_skill(p_pet_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 v_uid uuid := auth.uid();
 v_pet public.user_pets%rowtype;
 v_name text; v_skill text; v_rarity text;
 v_last timestamptz;
 v_xp integer; v_points integer;
 v_energy integer := 0; v_happiness integer := 0; v_fullness integer := 0;
 v_roll integer;
begin
 if v_uid is null then raise exception 'Please log in first.'; end if;
 select * into v_pet from public.user_pets where id=p_pet_id and owner_id=v_uid for update;
 if not found then raise exception 'You can only invoke a skill for a yokai you own.'; end if;
 select name,ability_name,rarity into v_name,v_skill,v_rarity from public.pet_species where id=v_pet.species_id and active=true;
 if v_name is null then raise exception 'This yokai skill is unavailable.'; end if;
 select max(created_at) into v_last from public.pet_actions where pet_id=p_pet_id and user_id=v_uid and action_type='skill';
 if v_last is not null and v_last>now()-interval '1 hours' then
   raise exception 'Skill recharging. Try again after %.',to_char(v_last+interval '1 hours','HH24:MI UTC');
 end if;
 v_roll:=floor(random()*100)::integer;
 v_xp:=case when v_name in ('Shinigami','Oni','Gashadokuro','Onryō','Yatagarasu') then 22 else 12 end;
 v_points:=case when v_name in ('Kitsune','Zashiki-warashi','Amabie','Bakeneko','Nurarihyon') then 14 else 6 end;
 if v_roll<20 then v_xp:=v_xp+8;end if;
 v_points:=public.yokai_balanced_skill_points(v_rarity,1);
 if v_name in ('Yeti','Yuki-onna','Nurikabe','Komainu','Tengu') then v_energy:=24;
 elsif v_name in ('Jorogumo','Kappa','Kamaitachi','Ushi-oni','Sasquatch') then v_happiness:=18;
 elsif v_name in ('Kodama','Nekomata','Kasa-obake','Rokurokubi','Futakuchi-onna') then v_fullness:=16;
 else v_happiness:=8; end if;
 v_xp := private.yokai_xp_with_rarity(p_pet_id, v_uid, v_xp);
 select rewards.xp, rewards.points into v_xp, v_points
  from private.yokai_care_bond_rewards(p_pet_id, v_uid, v_xp, v_points) rewards;
 insert into public.pet_actions(user_id,pet_id,action_type,xp_awarded,points_awarded)
 values(v_uid,p_pet_id,'skill',v_xp,v_points);
 update public.user_pets set xp=xp+v_xp,level=floor((xp+v_xp)::numeric/100)::integer+1,
 happiness=least(100,happiness+v_happiness),hunger=least(100,hunger+v_fullness),
 energy=least(100,energy+v_energy),updated_at=now()
 where id=p_pet_id;
 insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description)
 values(v_uid,v_points,'earn','yokai-skill:'||p_pet_id::text||':'||gen_random_uuid()::text,'Yokai skill: '||v_skill);
 return jsonb_build_object('skill',v_skill,'xp',v_xp,'points',v_points,'energy',v_energy,'happiness',v_happiness,'fullness',v_fullness,'critical',v_roll<20,'cooldown_seconds',3600);
end;
$function$;

CREATE OR REPLACE FUNCTION public.invoke_evolved_yokai_skill(p_pet_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_uid uuid:=auth.uid(); v_pet public.user_pets%rowtype; v_species public.pet_species%rowtype;
v_last timestamptz; v_skill text; v_xp integer:=24; v_points integer:=18; v_roll integer;
begin
 if v_uid is null then raise exception 'Please log in first.'; end if;
 select * into v_pet from public.user_pets where id=p_pet_id and owner_id=v_uid for update;
 if not found then raise exception 'You can only invoke skills for yokai you own.'; end if;
 select * into v_species from public.pet_species where id=v_pet.species_id and active=true;
 if not found then raise exception 'This yokai is unavailable.'; end if;
 if v_pet.level < coalesce(v_species.evolution_level,5) then raise exception 'This skill unlocks when your yokai evolves.'; end if;
 select max(created_at) into v_last from public.pet_actions where pet_id=p_pet_id and user_id=v_uid and action_type='evolved_skill';
 if v_last is not null and v_last>now()-interval '3 hours' then raise exception 'Awakened skill is recharging.'; end if;
 v_skill:=coalesce(nullif(v_species.evolved_name,''),v_species.name)||' — Awakened Dominion';
 v_roll:=floor(random()*100)::integer;
 if v_roll<20 then v_xp:=v_xp+10;end if;
 v_points:=public.yokai_balanced_skill_points(v_species.rarity,2);
 v_xp := private.yokai_xp_with_rarity(p_pet_id, v_uid, v_xp);
 select rewards.xp, rewards.points into v_xp, v_points
  from private.yokai_care_bond_rewards(p_pet_id, v_uid, v_xp, v_points) rewards;
 insert into public.pet_actions(user_id,pet_id,action_type,xp_awarded,points_awarded) values(v_uid,p_pet_id,'evolved_skill',v_xp,v_points);
 update public.user_pets set xp=xp+v_xp,level=floor((xp+v_xp)::numeric/100)::integer+1,happiness=least(100,happiness+16),energy=least(100,energy+12),updated_at=now() where id=p_pet_id;
 insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description)
 values(v_uid,v_points,'earn','yokai-awakened-skill:'||p_pet_id::text||':'||gen_random_uuid()::text,'Awakened yokai skill: '||v_skill);
 return jsonb_build_object('skill',v_skill,'xp',v_xp,'points',v_points,'happiness',16,'energy',12,'critical',v_roll<20,'cooldown_seconds',10800);
end;$function$;

revoke all on function private.care_for_pet(uuid, text, boolean) from public, anon, authenticated;

create or replace function public.care_for_pet(p_pet_id uuid, p_action text)
returns uuid language sql security definer set search_path = ''
as $$ select private.care_for_pet(p_pet_id, p_action, false); $$;

create function public.care_for_yokai_sheet(p_pet_id uuid, p_action text)
returns uuid language sql security definer set search_path = ''
as $$ select private.care_for_pet(p_pet_id, p_action, true); $$;
revoke all on function public.care_for_yokai_sheet(uuid, text) from public, anon, authenticated;
grant execute on function public.care_for_yokai_sheet(uuid, text) to authenticated;
