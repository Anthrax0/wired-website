alter table public.post_comments
  add column has_image boolean not null default false,
  drop constraint post_comments_body_check,
  add constraint post_comments_body_check check (char_length(body) <= 4000 and (char_length(btrim(body)) > 0 or has_image)),
  add constraint post_comments_id_post_key unique (id, post_id),
  drop constraint post_comments_parent_comment_id_fkey,
  add constraint post_comments_parent_same_post_fkey foreign key (parent_comment_id, post_id)
    references public.post_comments (id, post_id) on delete cascade;

create policy "Replies must reference a visible comment" on public.post_comments
  as restrictive for insert to authenticated
  with check (parent_comment_id is null or exists (
    select 1 from public.post_comments parent where parent.id = post_comments.parent_comment_id
  ));

create policy "Post authors delete comments on their posts" on public.post_comments
  for delete to authenticated using (exists (
    select 1 from public.posts p where p.id = post_comments.post_id
      and p.author_id = (select auth.uid()) and not p.removed
      and public.is_community_member(p.community_id)
  ));

create policy "Members upload their own post comment images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'profile-comment-media'
    and (storage.foldername(name))[1] = 'post'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and cardinality(storage.foldername(name)) = 2
    and storage.filename(name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  );

create policy "Members read visible post comment images" on storage.objects
  for select to authenticated using (
    bucket_id = 'profile-comment-media'
    and (storage.foldername(name))[1] = 'post'
    and exists (
      select 1 from public.post_comments c
      where c.id = case when storage.filename(objects.name) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then storage.filename(objects.name)::uuid end
        and c.has_image and objects.name = 'post/' || c.author_id || '/' || c.id
    )
  );
