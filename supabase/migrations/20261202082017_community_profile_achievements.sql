create function wired_private.community_profile_achievements(p_community uuid,p_member uuid)
returns text[] language sql stable security definer set search_path='' as $$
 select case when auth.uid() is not null
   and private.wired_active_community_member(p_community,auth.uid())
   and private.wired_active_community_member(p_community,p_member)
   and public.wired_can_interact_with(p_member)
 then array_remove(array[
   case when exists(select 1 from public.community_checkins c where c.community_id=p_community and c.user_id=p_member) then 'first_checkin' end,
   case when exists(select 1 from public.posts p where p.community_id=p_community and p.author_id=p_member and not p.removed) then 'first_post' end,
   case when exists(select 1 from public.post_poll_votes v join public.posts p on p.id=v.post_id
     where p.community_id=p_community and v.user_id=p_member and p.kind='poll' and not p.removed
       and public.wired_can_interact_with(p.author_id)) then 'first_poll' end
 ],null)
 else array[]::text[] end;
$$;
revoke all on function wired_private.community_profile_achievements(uuid,uuid) from public,anon,authenticated;
grant execute on function wired_private.community_profile_achievements(uuid,uuid) to authenticated;

create function public.community_profile_achievements(p_community uuid,p_member uuid)
returns text[] language sql stable security invoker set search_path='' as $$
 select wired_private.community_profile_achievements(p_community,p_member);
$$;
revoke all on function public.community_profile_achievements(uuid,uuid) from public,anon,authenticated;
grant execute on function public.community_profile_achievements(uuid,uuid) to authenticated;
