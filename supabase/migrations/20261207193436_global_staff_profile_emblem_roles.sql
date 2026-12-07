create function wired_private.profile_staff_emblems(p_members uuid[]) returns jsonb language sql stable security definer set search_path='' as $$
select case when auth.uid() is null or coalesce(cardinality(p_members),0)>100 then '{}'::jsonb else coalesce((select jsonb_object_agg(a.user_id,a.role::text) from public.wired_admins a join public.profiles p on p.id=a.user_id where a.user_id=any(p_members) and a.role::text in ('owner','admin') and public.wired_can_interact_with(a.user_id)),'{}'::jsonb) end;
$$;
revoke all on function wired_private.profile_staff_emblems(uuid[]) from public,anon;
grant execute on function wired_private.profile_staff_emblems(uuid[]) to authenticated;
create function public.wired_profile_staff_emblems(p_members uuid[]) returns jsonb language sql stable security invoker set search_path='' as $$ select wired_private.profile_staff_emblems(p_members); $$;
revoke all on function public.wired_profile_staff_emblems(uuid[]) from public,anon;
grant execute on function public.wired_profile_staff_emblems(uuid[]) to authenticated;
