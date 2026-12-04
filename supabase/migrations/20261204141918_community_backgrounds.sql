alter table public.communities add column background_path text check (
  background_path is null or split_part(background_path, '/', 1) = id::text
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-backgrounds', 'community-backgrounds', false, 10485760,
  array['image/jpeg','image/png','image/webp','image/gif']);

create function wired_profile_moderation.community_background_access(p_path text, p_manage boolean)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.communities c
    left join public.community_members m on m.community_id = c.id and m.user_id = auth.uid()
    where c.id = case when split_part(p_path, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                      then split_part(p_path, '/', 1)::uuid end
      and coalesce(m.banned, false) = false
      and not exists (
        select 1 from public.community_bans b
        where b.community_id = c.id and b.user_id = auth.uid()
          and (b.expires_at is null or b.expires_at > now())
      )
      and (
        (c.owner_id = auth.uid() or m.role = 'mod' or exists (
          select 1 from public.wired_admins a where a.user_id = auth.uid() and a.role = 'owner'
        ))
        or (not p_manage and c.background_path = p_path and (c.visibility = 'public' or m.user_id is not null))
      )
  );
$$;

revoke all on function wired_profile_moderation.community_background_access(text, boolean) from public, anon;
grant execute on function wired_profile_moderation.community_background_access(text, boolean) to authenticated;

create policy "Read community backgrounds" on storage.objects for select to authenticated
  using (bucket_id = 'community-backgrounds'
    and wired_profile_moderation.community_background_access(name, false));

create policy "Upload community backgrounds" on storage.objects for insert to authenticated
  with check (bucket_id = 'community-backgrounds'
    and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp|gif)$'
    and wired_profile_moderation.community_background_access(name, true));

create function wired_profile_moderation.set_community_background(p_community_id uuid, p_path text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.communities where id = p_community_id for update;
  if not wired_profile_moderation.community_background_access(p_community_id::text, true) then
    raise exception 'Only community owners and moderators can change the background.' using errcode = '42501';
  end if;
  if p_path is not null and (
    split_part(p_path, '/', 1) <> p_community_id::text
    or not exists (
      select 1 from storage.objects where bucket_id = 'community-backgrounds' and name = p_path
    )
  ) then
    raise exception 'Upload an image for this community first.' using errcode = '22023';
  end if;
  update public.communities set background_path = p_path where id = p_community_id;
end;
$$;

create function public.set_community_background(p_community_id uuid, p_path text)
returns void language sql security invoker set search_path = ''
as $$
  select wired_profile_moderation.set_community_background(p_community_id, p_path);
$$;

revoke all on function wired_profile_moderation.set_community_background(uuid, text),
  public.set_community_background(uuid, text) from public, anon;
grant execute on function wired_profile_moderation.set_community_background(uuid, text),
  public.set_community_background(uuid, text) to authenticated;
