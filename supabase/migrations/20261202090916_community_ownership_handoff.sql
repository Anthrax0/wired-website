create function wired_profile_moderation.handoff_community_ownership(p_community_id uuid, p_new_owner uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  current_owner uuid;
begin
  if actor is null then
    raise exception 'Community owner access required.' using errcode = '42501';
  end if;

  select c.owner_id into current_owner
  from public.communities c where c.id = p_community_id for update;
  if current_owner is distinct from actor or exists (
    select 1 from public.community_bans b where b.community_id = p_community_id and b.user_id = actor
      and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'Community owner access required.' using errcode = '42501';
  end if;

  if p_new_owner is null or p_new_owner = actor or not exists (
    select 1 from public.community_members m
    where m.community_id = p_community_id and m.user_id = p_new_owner
      and m.role in ('member', 'mod') and not coalesce(m.banned, false)
      and (m.banned_until is null or m.banned_until <= now())
    for update
  ) or exists (
    select 1 from public.community_bans b where b.community_id = p_community_id and b.user_id = p_new_owner
      and (b.expires_at is null or b.expires_at > now())
  ) then
    raise exception 'Choose an active community member.' using errcode = '22023';
  end if;

  update public.community_members
  set role = 'member'
  where community_id = p_community_id and user_id = actor;

  update public.communities set owner_id = p_new_owner where id = p_community_id;
  update public.community_members set role = 'owner'
  where community_id = p_community_id and user_id = p_new_owner;

  insert into public.moderation_actions (community_id,actor_id,target_user_id,action,details)
  values (p_community_id,actor,p_new_owner,'transfer_ownership','Community ownership transferred.');

  insert into public.community_notifications (community_id,recipient_id,actor_id,notification_type,details)
  values (p_community_id,p_new_owner,actor,'community_moderation','You are now the community owner.');
end;
$$;

revoke all on function wired_profile_moderation.handoff_community_ownership(uuid,uuid) from public, anon;
grant execute on function wired_profile_moderation.handoff_community_ownership(uuid,uuid) to authenticated;

create function public.handoff_community_ownership(p_community_id uuid, p_new_owner uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select wired_profile_moderation.handoff_community_ownership(p_community_id, p_new_owner);
$$;

revoke all on function public.handoff_community_ownership(uuid,uuid) from public, anon;
grant execute on function public.handoff_community_ownership(uuid,uuid) to authenticated;
