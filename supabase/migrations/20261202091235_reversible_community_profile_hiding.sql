create table wired_profile_moderation.hidden_community_profiles (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (community_id, user_id)
);
alter table wired_profile_moderation.hidden_community_profiles enable row level security;
revoke all on wired_profile_moderation.hidden_community_profiles from public, anon, authenticated;

create function wired_profile_moderation.community_profile_is_hidden(p_community_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (auth.uid() = p_user_id or public.is_community_member(p_community_id)
      or public.can_moderate_community(p_community_id)
      or exists (select 1 from public.communities c where c.id = p_community_id and c.visibility = 'public'))
    and exists (
      select 1 from wired_profile_moderation.hidden_community_profiles h
      join public.communities c on c.id = h.community_id
      where h.community_id = p_community_id and h.user_id = p_user_id
        and c.owner_id is distinct from p_user_id
    );
$$;

revoke all on function wired_profile_moderation.community_profile_is_hidden(uuid,uuid) from public, anon;
grant execute on function wired_profile_moderation.community_profile_is_hidden(uuid,uuid) to authenticated;

create function public.community_profile_is_hidden(p_community_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.community_profile_is_hidden(p_community_id,p_user_id);
$$;

revoke all on function public.community_profile_is_hidden(uuid,uuid) from public, anon;
grant execute on function public.community_profile_is_hidden(uuid,uuid) to authenticated;

create policy hide_moderated_community_profile on public.community_profiles
as restrictive for select to authenticated
using (
  user_id = (select auth.uid())
  or public.can_moderate_community(community_id)
  or not wired_profile_moderation.community_profile_is_hidden(community_id,user_id)
);

create function wired_profile_moderation.set_community_profile_hidden(
  p_community_id uuid, p_user_id uuid, p_hidden boolean, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  reason_text text := btrim(p_reason);
begin
  if actor is null or not public.can_moderate_community(p_community_id)
    or p_user_id = actor
    or exists (
      select 1 from public.community_bans b where b.community_id = p_community_id and b.user_id = actor
        and (b.expires_at is null or b.expires_at > now())
    )
    or not exists (
      select 1 from public.community_members m join public.communities c on c.id = m.community_id
      where m.community_id = p_community_id and m.user_id = p_user_id
        and m.role <> 'owner' and m.user_id is distinct from c.owner_id
        and (m.role <> 'mod' or c.owner_id = actor)
      for update of m
    ) then
    raise exception 'You cannot moderate this community profile.' using errcode = '42501';
  end if;
  if p_hidden is null or reason_text is null or char_length(reason_text) not between 1 and 500 then
    raise exception 'Enter a moderation reason between 1 and 500 characters.' using errcode = '22023';
  end if;

  if p_hidden then
    insert into wired_profile_moderation.hidden_community_profiles (community_id,user_id)
    values (p_community_id,p_user_id) on conflict do nothing;
  else
    delete from wired_profile_moderation.hidden_community_profiles
    where community_id = p_community_id and user_id = p_user_id;
  end if;
  if found then
    insert into public.moderation_actions (community_id,actor_id,target_user_id,action,details)
    values (p_community_id,actor,p_user_id,
      case when p_hidden then 'hide_profile' else 'restore_profile' end,reason_text);
  end if;
end;
$$;

revoke all on function wired_profile_moderation.set_community_profile_hidden(uuid,uuid,boolean,text) from public, anon;
grant execute on function wired_profile_moderation.set_community_profile_hidden(uuid,uuid,boolean,text) to authenticated;

create function public.set_community_profile_hidden(
  p_community_id uuid, p_user_id uuid, p_hidden boolean, p_reason text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.set_community_profile_hidden(p_community_id,p_user_id,p_hidden,p_reason);
$$;

revoke all on function public.set_community_profile_hidden(uuid,uuid,boolean,text) from public, anon;
grant execute on function public.set_community_profile_hidden(uuid,uuid,boolean,text) to authenticated;
