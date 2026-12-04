create function public.community_shared_folder_albums(p_community_id uuid)
returns table(key text, name text)
language sql stable security invoker set search_path = ''
as $$
 select distinct on (p.metadata->>'shared_folder_album_key')
  p.metadata->>'shared_folder_album_key', p.metadata->>'shared_folder_album'
 from public.posts p
 where p.community_id=p_community_id and p.kind='image' and not p.removed
   and public.is_community_member(p_community_id)
   and pg_catalog.length(p.metadata->>'shared_folder_album_key') between 1 and 120
   and pg_catalog.length(p.metadata->>'shared_folder_album') between 1 and 60
 order by p.metadata->>'shared_folder_album_key', p.created_at, p.id;
$$;
revoke all on function public.community_shared_folder_albums(uuid) from public,anon,authenticated;
grant execute on function public.community_shared_folder_albums(uuid) to authenticated;
