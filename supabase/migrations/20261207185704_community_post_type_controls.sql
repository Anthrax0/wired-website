create table public.community_post_type_settings (
 community_id uuid primary key references public.communities(id) on delete cascade,
 disabled_types text[] not null default '{}',
 constraint community_post_type_settings_valid check (disabled_types <@ array['blog','image','quiz','question','poll','wiki','story']::text[] and array_position(disabled_types,null) is null)
);
alter table public.community_post_type_settings enable row level security;
grant select,insert,update on public.community_post_type_settings to authenticated;
create policy "Members read post type settings" on public.community_post_type_settings for select to authenticated using (public.is_community_member(community_id) or exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create policy "Owners insert post type settings" on public.community_post_type_settings for insert to authenticated with check (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create policy "Owners update post type settings" on public.community_post_type_settings for update to authenticated using (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid()))) with check (exists(select 1 from public.communities c where c.id=community_id and c.owner_id=(select auth.uid())));
create function private.wired_enforce_community_post_types() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' then
  if new.kind is not distinct from old.kind and new.community_id is not distinct from old.community_id then return new; end if;
 end if;
 if exists(select 1 from public.community_post_type_settings s where s.community_id=new.community_id and new.kind=any(s.disabled_types)) then
  raise exception 'This post type is disabled in this community.' using errcode='23514';
 end if;
 return new;
end; $$;
revoke all on function private.wired_enforce_community_post_types() from public,anon,authenticated;
create trigger wired_enforce_community_post_types before insert or update of kind,community_id on public.posts for each row execute function private.wired_enforce_community_post_types();
