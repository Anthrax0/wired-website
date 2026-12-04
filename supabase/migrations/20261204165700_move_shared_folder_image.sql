create function public.move_shared_folder_image(p_post_id uuid,p_community_id uuid,p_album text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
 actor uuid := auth.uid();
 album text := pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_album,''),'[[:space:]]+',' ','g'));
 album_key text;
begin
 if actor is null or not coalesce(public.is_community_member(p_community_id),false) then
  raise exception 'Join this community to organize your images.' using errcode='42501';
 end if;
 if pg_catalog.length(album)>60 then
  raise exception 'Album names can be up to 60 characters.' using errcode='22023';
 end if;
 album_key := pg_catalog.lower(album);
 update public.posts p
 set metadata=case when album='' then p.metadata-'shared_folder_album'-'shared_folder_album_key'
                   else p.metadata||pg_catalog.jsonb_build_object('shared_folder_album',album,'shared_folder_album_key',album_key) end
 where p.id=p_post_id and p.community_id=p_community_id and p.author_id=actor and p.kind='image' and not p.removed
 and case when pg_catalog.jsonb_typeof(p.metadata->'media_urls')='array'
          then pg_catalog.jsonb_array_length(p.metadata->'media_urls')=1 and (p.metadata->'media_urls'->>0) ~* '^https://'
          else (p.metadata->>'media_url') ~* '^https://' end;
 if not found then
  raise exception 'This image is unavailable to move.' using errcode='42501';
 end if;
 return album_key;
end;
$$;
revoke all on function public.move_shared_folder_image(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.move_shared_folder_image(uuid,uuid,text) to authenticated;
