create table wired_private.yokai_expeditions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 pet_id uuid references public.user_pets(id) on delete set null,
 expedition_day date not null,
 ready_at timestamptz not null,
 base_xp integer not null,
 points integer not null,
 settled_at timestamptz,
 unique(user_id,expedition_day)
);
create unique index yokai_one_active_expedition on wired_private.yokai_expeditions(user_id) where settled_at is null;
alter table wired_private.yokai_expeditions enable row level security;
revoke all on wired_private.yokai_expeditions from public,anon,authenticated;

create function wired_private.yokai_expedition(p_action text,p_pet uuid,p_minutes integer,p_expedition uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 viewer uuid:=auth.uid();
 today date;
 current_time_utc timestamptz;
 active wired_private.yokai_expeditions%rowtype;
 base_reward integer;
 point_reward integer;
 earned_xp integer;
begin
 if viewer is null then raise exception 'Sign in to use expeditions.'; end if;
 if p_action is null or p_action not in ('status','start','claim') then raise exception 'Unknown expedition action.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('wired-expedition:'||viewer::text,0));
 current_time_utc:=clock_timestamp();
 today:=(current_time_utc at time zone 'UTC')::date;
 update wired_private.yokai_expeditions e set settled_at=current_time_utc
 where e.user_id=viewer and e.settled_at is null and not exists(
  select 1 from public.user_pets p where p.id=e.pet_id and p.owner_id=viewer
 );
 select * into active from wired_private.yokai_expeditions where user_id=viewer and settled_at is null;
 if p_action='start' then
  if active.id is not null then raise exception 'You already have an expedition to finish.'; end if;
  if exists(select 1 from wired_private.yokai_expeditions where user_id=viewer and expedition_day=today) then
   raise exception 'You can start one expedition each UTC day.';
  end if;
  select xp,points into base_reward,point_reward
  from (values (30,3,2),(120,6,3),(480,10,5)) route(minutes,xp,points)
  where minutes=p_minutes;
  if not found then raise exception 'Choose an available expedition length.'; end if;
  perform 1 from public.user_pets where id=p_pet and owner_id=viewer for update;
  if not found then raise exception 'Choose a companion you own.'; end if;
  insert into wired_private.yokai_expeditions(user_id,pet_id,expedition_day,ready_at,base_xp,points)
   values(viewer,p_pet,today,current_time_utc+make_interval(mins=>p_minutes),base_reward,point_reward)
   returning * into active;
 elsif p_action='claim' then
  if active.id is null or active.id is distinct from p_expedition then raise exception 'This expedition is no longer available.'; end if;
  if active.ready_at>current_time_utc then raise exception 'Your companion is still on the expedition.'; end if;
  earned_xp:=private.yokai_xp_with_rarity(active.pet_id,viewer,active.base_xp);
  if earned_xp is null then raise exception 'You no longer own this companion.'; end if;
  update public.user_pets set xp=xp+earned_xp,updated_at=current_time_utc where id=active.pet_id and owner_id=viewer;
  if not found then raise exception 'Could not award expedition XP.'; end if;
  insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description)
   values(viewer,active.points,'earn','yokai-expedition:'||active.id::text,'Yokai expedition reward');
  update wired_private.yokai_expeditions set settled_at=current_time_utc where id=active.id;
  return jsonb_build_object('xp',earned_xp,'points',active.points);
 end if;
 return jsonb_build_object('active',case when active.id is not null then jsonb_build_object(
   'id',active.id,'pet_id',active.pet_id,'ready_at',active.ready_at,'xp',active.base_xp,'points',active.points) end,
   'can_start',not exists(select 1 from wired_private.yokai_expeditions where user_id=viewer and expedition_day=today),
   'server_time',current_time_utc);
end;
$$;
revoke all on function wired_private.yokai_expedition(text,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function wired_private.yokai_expedition(text,uuid,integer,uuid) to authenticated;

create function public.yokai_expedition(p_action text,p_pet uuid default null,p_minutes integer default null,p_expedition uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select wired_private.yokai_expedition(p_action,p_pet,p_minutes,p_expedition);
$$;
revoke all on function public.yokai_expedition(text,uuid,integer,uuid) from public,anon,authenticated;
grant execute on function public.yokai_expedition(text,uuid,integer,uuid) to authenticated;
