create table wired_profile_moderation.community_staff_invites (
  community_id uuid not null references public.communities(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  issuer_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  primary key (community_id, recipient_id)
);
create index community_staff_invites_recipient on wired_profile_moderation.community_staff_invites(recipient_id);
create table wired_profile_moderation.community_invite_codes (
  code uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  issuer_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null
);
create index community_invite_codes_community on wired_profile_moderation.community_invite_codes(community_id);
alter table wired_profile_moderation.community_staff_invites enable row level security;
alter table wired_profile_moderation.community_invite_codes enable row level security;
revoke all on wired_profile_moderation.community_staff_invites, wired_profile_moderation.community_invite_codes from public, anon, authenticated;

create function wired_profile_moderation.community_invite_action(
  p_action text, p_community uuid, p_member uuid, p_code uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  community_owner uuid;
  pending wired_profile_moderation.community_staff_invites%rowtype;
  access_code wired_profile_moderation.community_invite_codes%rowtype;
begin
  if actor is null then raise exception 'Sign in to manage invitations.' using errcode='42501'; end if;
  if p_action = 'received' then
    return (select coalesce(jsonb_agg(jsonb_build_object('community', c.id,'name', c.name,'expires',i.expires_at)
           order by i.expires_at), '[]'::jsonb)
    from wired_profile_moderation.community_staff_invites i
    join public.communities c on c.id=i.community_id and c.owner_id=i.issuer_id
    join public.community_members m on m.community_id=c.id and m.user_id=actor and m.role='member' and not coalesce(m.banned,false)
    where i.recipient_id=actor and i.expires_at>now()
      and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=actor and (b.expires_at is null or b.expires_at>now())));
  end if;

  if p_action = 'redeem' then
    select * into access_code from wired_profile_moderation.community_invite_codes
    where code=p_code and expires_at>now() for update;
    if not found then raise exception 'This invite code is invalid or expired.'; end if;
    if exists(select 1 from public.community_bans b where b.community_id=access_code.community_id
      and b.user_id=actor and (b.expires_at is null or b.expires_at>now()))
      or exists(select 1 from public.community_members m where m.community_id=access_code.community_id
      and m.user_id=actor and (coalesce(m.banned,false) or m.banned_until>now())) then
      raise exception 'You cannot join this community.' using errcode='42501';
    end if;
    insert into public.community_members (community_id,user_id,role)
    values(access_code.community_id,actor,'member') on conflict(community_id,user_id) do nothing;
    update public.community_join_requests set status='approved', reviewed_at=now(), reviewed_by=access_code.issuer_id
    where community_id=access_code.community_id and user_id=actor and status='pending';
    return jsonb_build_object('community',access_code.community_id);
  end if;

  select owner_id into community_owner from public.communities where id=p_community for update;
  if not found then raise exception 'Community unavailable.' using errcode='42501'; end if;

  if p_action in ('accept','decline') then
    select * into pending from wired_profile_moderation.community_staff_invites
    where community_id=p_community and recipient_id=actor and issuer_id=community_owner and expires_at>now() for update;
    if not found then raise exception 'This staff invitation is no longer available.'; end if;
    if p_action='accept' then
      update public.community_members set role='mod'
      where community_id=p_community and user_id=actor and role='member' and not coalesce(banned,false)
        and (banned_until is null or banned_until<=now())
        and not exists(select 1 from public.community_bans b where b.community_id=p_community
          and b.user_id=actor and (b.expires_at is null or b.expires_at>now()));
      if not found then raise exception 'An active community membership is required.' using errcode='42501'; end if;
      insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details)
      values(p_community,actor,actor,'accept_moderator_invite','Moderator invitation accepted.');
    end if;
    delete from wired_profile_moderation.community_staff_invites where community_id=p_community and recipient_id=actor;
    return null;
  end if;

  if community_owner is distinct from actor or exists (
    select 1 from public.community_bans b where b.community_id=p_community and b.user_id=actor
      and (b.expires_at is null or b.expires_at>now())
  ) then raise exception 'Community owner access required.' using errcode='42501'; end if;

  case p_action
    when 'staff-list' then
      return (select coalesce(jsonb_agg(jsonb_build_object('member',i.recipient_id,'name',p.username,'expires',i.expires_at)
                order by i.expires_at),'[]'::jsonb)
        from wired_profile_moderation.community_staff_invites i join public.profiles p on p.id=i.recipient_id
        where i.community_id=p_community and i.issuer_id=actor and i.expires_at>now());
    when 'staff-invite' then
      if not exists(select 1 from public.community_members m where m.community_id=p_community and m.user_id=p_member
        and m.role='member' and not coalesce(m.banned,false) and (m.banned_until is null or m.banned_until<=now()))
        or exists(select 1 from public.community_bans b where b.community_id=p_community and b.user_id=p_member
          and (b.expires_at is null or b.expires_at>now()))
      then raise exception 'Choose an active regular member.'; end if;
      insert into wired_profile_moderation.community_staff_invites (community_id,recipient_id,issuer_id,expires_at)
      values(p_community,p_member,actor,now()+interval '7 days')
      on conflict(community_id,recipient_id) do update set issuer_id=excluded.issuer_id, expires_at=excluded.expires_at
      where community_staff_invites.expires_at<=now() or community_staff_invites.issuer_id<>actor;
      if not found then raise exception 'This member already has a pending invitation.'; end if;
      insert into public.community_notifications(community_id,recipient_id,actor_id,notification_type,details)
      values(p_community,p_member,actor,'community_moderation','Moderator invitation · Review it under Staff Invitations in the global menu.');
    when 'staff-cancel' then
      delete from wired_profile_moderation.community_staff_invites where community_id=p_community and recipient_id=p_member;
    when 'code-list' then
      return (select coalesce(jsonb_agg(jsonb_build_object('code',code,'expires',expires_at)
                order by expires_at desc),'[]'::jsonb)
        from wired_profile_moderation.community_invite_codes where community_id=p_community and expires_at>now());
    when 'code-create' then
      delete from wired_profile_moderation.community_invite_codes where community_id=p_community and expires_at<=now();
      if (select count(*) from wired_profile_moderation.community_invite_codes where community_id=p_community)>=20
        then raise exception 'Revoke an active code before creating another.'; end if;
      insert into wired_profile_moderation.community_invite_codes (community_id,issuer_id,expires_at)
        values(p_community,actor,now()+interval '7 days');
    when 'code-revoke' then
      delete from wired_profile_moderation.community_invite_codes where community_id=p_community and code=p_code;
    else raise exception 'Unknown invitation action.' using errcode='22023';
  end case;
  return null;
end;
$$;
revoke all on function wired_profile_moderation.community_invite_action(text,uuid,uuid,uuid) from public, anon;
grant execute on function wired_profile_moderation.community_invite_action(text,uuid,uuid,uuid) to authenticated;

create function public.community_invite_action(
  p_action text, p_community uuid default null, p_member uuid default null, p_code uuid default null
)
returns jsonb
language sql security invoker set search_path = ''
as $$
  select wired_profile_moderation.community_invite_action(p_action,p_community,p_member,p_code);
$$;
revoke all on function public.community_invite_action(text,uuid,uuid,uuid) from public, anon;
grant execute on function public.community_invite_action(text,uuid,uuid,uuid) to authenticated;
