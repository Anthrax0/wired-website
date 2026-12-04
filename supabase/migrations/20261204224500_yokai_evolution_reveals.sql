create table public.yokai_evolution_reveals (
  pet_id uuid not null references public.user_pets(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  skill_index smallint not null check (skill_index between 1 and 3),
  unlock_level integer not null,
  created_at timestamptz not null default now(),
  seen boolean not null default false,
  primary key (pet_id, skill_index)
);

create index yokai_evolution_reveals_pending_idx
  on public.yokai_evolution_reveals (owner_id, created_at, skill_index)
  where not seen;

alter table public.yokai_evolution_reveals enable row level security;
revoke all on public.yokai_evolution_reveals from public, anon, authenticated;
grant select, update (seen) on public.yokai_evolution_reveals to authenticated;

create policy "Owners can read their evolution reveals"
  on public.yokai_evolution_reveals for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "Owners can acknowledge their evolution reveals"
  on public.yokai_evolution_reveals for update to authenticated
  using (owner_id = (select auth.uid()) and not seen)
  with check (owner_id = (select auth.uid()) and seen);

create function private.record_yokai_evolution_reveals() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.yokai_evolution_reveals (pet_id, owner_id, skill_index, unlock_level)
  select new.id, new.owner_id, stage.skill_index, stage.unlock_level
  from public.pet_species as species
  cross join lateral (values
    (1, coalesce(species.evolution_level, 15)),
    (2, coalesce(species.third_evolution_level, 45)),
    (3, coalesce(species.fourth_evolution_level, 90))
  ) as stage(skill_index, unlock_level)
  where species.id = new.species_id
    and stage.unlock_level > old.level
    and stage.unlock_level <= new.level
  on conflict (pet_id, skill_index) do nothing;
  return new;
end;
$$;

revoke all on function private.record_yokai_evolution_reveals() from public, anon, authenticated;

-- XP updates can change level in a BEFORE trigger, even when level is absent from SET.
create trigger record_yokai_evolution_reveals
after update on public.user_pets
for each row when (new.level > old.level and new.owner_id is not null)
execute function private.record_yokai_evolution_reveals();
