create function wired_private.can_access_saved_community_posts(p_community uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
    and public.is_community_member(p_community)
    and private.wired_active_community_member(p_community, auth.uid());
$$;
revoke all on function wired_private.can_access_saved_community_posts(uuid) from public, anon, authenticated;
grant execute on function wired_private.can_access_saved_community_posts(uuid) to authenticated;

alter policy "Members read their saved visible posts" on public.community_saved_posts
 using (user_id = (select auth.uid()) and exists (
  select 1 from public.posts p where p.id=community_saved_posts.post_id
   and not p.removed and public.wired_can_interact_with(p.author_id)
   and wired_private.can_access_saved_community_posts(p.community_id)
 ));

alter policy "Members save visible community posts" on public.community_saved_posts
 with check (user_id = (select auth.uid()) and exists (
  select 1 from public.posts p where p.id=community_saved_posts.post_id
   and not p.removed and public.wired_can_interact_with(p.author_id)
   and wired_private.can_access_saved_community_posts(p.community_id)
 ));
