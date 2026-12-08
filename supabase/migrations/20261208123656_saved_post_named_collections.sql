alter table public.community_saved_posts add column if not exists collection_name text not null default '';
alter table public.community_saved_posts add constraint saved_collection_name_valid check (char_length(collection_name)<=60 and collection_name=btrim(collection_name));
grant update (collection_name) on public.community_saved_posts to authenticated;
create policy "Members organize their saved visible posts" on public.community_saved_posts for update to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.posts p where p.id=community_saved_posts.post_id and not p.removed and public.wired_can_interact_with(p.author_id) and wired_private.can_access_saved_community_posts(p.community_id)))
with check (user_id=(select auth.uid()) and exists(select 1 from public.posts p where p.id=community_saved_posts.post_id and not p.removed and public.wired_can_interact_with(p.author_id) and wired_private.can_access_saved_community_posts(p.community_id)));
create or replace function public.my_saved_post_collections()
returns table(collection_name text,post_count bigint) language sql stable security invoker set search_path='' as $$
select s.collection_name,count(*) from public.community_saved_posts s where s.user_id=(select auth.uid()) group by s.collection_name order by s.collection_name;
$$;
revoke all on function public.my_saved_post_collections() from public,anon,authenticated;
grant execute on function public.my_saved_post_collections() to authenticated;;
