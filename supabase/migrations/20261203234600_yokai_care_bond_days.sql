create function public.my_yokai_care_bond_days()
returns table(pet_id uuid, care_days integer)
language sql stable security invoker set search_path = ''
as $$
 select p.id, (
  select count(*)::integer
  from (
   select distinct (a.created_at at time zone 'UTC')::date
   from public.pet_actions a
   where a.pet_id = p.id and a.user_id = p.owner_id
     and a.action_type in ('feed', 'play', 'rest')
   limit 30
  ) care
 )
 from public.user_pets p
 where p.owner_id = (select auth.uid());
$$;

revoke all on function public.my_yokai_care_bond_days() from public, anon, authenticated;
grant execute on function public.my_yokai_care_bond_days() to authenticated;
