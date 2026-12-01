create function public.can_feature_community_posts(p_community_id uuid)
returns boolean language sql stable set search_path = '' as $$
  select public.is_wired_staff() or public.can_moderate_community(p_community_id);
$$;

revoke execute on function public.can_feature_community_posts(uuid) from public, anon;
grant execute on function public.can_feature_community_posts(uuid) to authenticated;

create policy "Eligible staff read posts to manage featuring" on public.posts
  for select to authenticated using (not removed and public.can_feature_community_posts(community_id));

alter policy "Community staff feature posts" on public.community_featured_posts with check (
  exists (select 1 from public.posts p where p.id = post_id and not p.removed
    and public.can_feature_community_posts(p.community_id))
);

alter policy "Community staff unfeature posts" on public.community_featured_posts using (
  exists (select 1 from public.posts p where p.id = post_id and not p.removed
    and public.can_feature_community_posts(p.community_id))
);

alter policy "Members read featured posts" on public.community_featured_posts using (
  exists (select 1 from public.posts p where p.id = post_id and not p.removed
    and (public.is_community_member(p.community_id) or public.can_feature_community_posts(p.community_id)))
);
