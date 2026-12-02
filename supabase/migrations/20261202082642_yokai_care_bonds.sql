create function public.my_yokai_care_bonds()
returns table(pet_id uuid, care_count integer)
language sql stable security invoker set search_path='' as $$
 select p.id,(
  select count(*)::integer from (
   select 1 from public.pet_actions a
   where a.pet_id=p.id and a.user_id=p.owner_id and a.action_type in ('feed','play','rest')
   limit 30
  ) care
 )
 from public.user_pets p
 where p.owner_id=(select auth.uid());
$$;
revoke all on function public.my_yokai_care_bonds() from public,anon,authenticated;
grant execute on function public.my_yokai_care_bonds() to authenticated;
