-- Account restrictions and important notices. Apply with the enforcement and UI changes.
create table wired_private.account_restrictions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id),
  issued_by uuid not null references public.profiles(id),
  kind text not null check (kind in ('strike', 'ban')),
  reason text not null check (char_length(reason) between 1 and 1000),
  issued_at timestamptz not null default now(),
  expires_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid references public.profiles(id),
  check ((kind = 'strike') = (expires_at is not null)),
  check ((lifted_at is null) = (lifted_by is null))
);
alter table wired_private.account_restrictions enable row level security;
revoke all on wired_private.account_restrictions from public, anon, authenticated;
create index account_restrictions_member_active
  on wired_private.account_restrictions (member_id, kind, expires_at)
  where lifted_at is null;

create table wired_private.account_restriction_communities (
  restriction_id uuid not null references wired_private.account_restrictions(id) on delete cascade,
  community_id uuid not null references public.communities(id) on delete cascade,
  primary key (community_id, restriction_id)
);
alter table wired_private.account_restriction_communities enable row level security;
revoke all on wired_private.account_restriction_communities from public, anon, authenticated;

create function public.community_wired_restriction_history(p_community uuid, p_member uuid default null)
returns table (
  id uuid, target_user_id uuid, target_username text, action text, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.member_id, p.username, 'app-wide ' || r.kind, r.issued_at
  from wired_private.account_restriction_communities c
  join wired_private.account_restrictions r on r.id = c.restriction_id
  join public.profiles p on p.id = r.member_id
  where c.community_id = p_community
    and auth.uid() is not null
    and public.can_moderate_community(p_community)
    and (p_member is null or r.member_id = p_member)
  order by r.issued_at desc, r.id desc
  limit 100
$$;
revoke all on function public.community_wired_restriction_history(uuid, uuid) from public, anon;
grant execute on function public.community_wired_restriction_history(uuid, uuid) to authenticated;

create function wired_private.active_account_restriction(p_member uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select r.kind
  from wired_private.account_restrictions r
  where r.member_id = p_member and r.lifted_at is null
    and (r.expires_at is null or r.expires_at > now())
  order by (r.kind = 'ban') desc, r.issued_at desc
  limit 1
$$;
revoke all on function wired_private.active_account_restriction(uuid) from public, anon, authenticated;

create function public.my_wired_account_restriction()
returns text language sql stable security definer set search_path = ''
as $$
  select wired_private.active_account_restriction(auth.uid())
$$;
revoke all on function public.my_wired_account_restriction() from public, anon;
grant execute on function public.my_wired_account_restriction() to authenticated;

create function public.moderate_wired_account(
  p_member uuid, p_action text, p_reason text default null, p_hours integer default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  member_role text;
  restriction_id uuid;
  end_time timestamptz;
  notice_title text;
  notice_body text;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  select role into actor_role from public.wired_admins where user_id = actor;
  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'WIRED staff access required.' using errcode = '42501';
  end if;
  if p_member is null or p_member = actor then
    raise exception 'Choose another WIRED member.';
  end if;
  perform 1 from public.profiles where id = p_member for update;
  if not found then raise exception 'Member not found.'; end if;
  select role into member_role from public.wired_admins where user_id = p_member;
  if member_role = 'owner' or (actor_role = 'admin' and member_role = 'admin') then
    raise exception 'You do not have permission to restrict this staff account.' using errcode = '42501';
  end if;

  if p_action = 'lift' then
    update wired_private.account_restrictions
    set lifted_at = now(), lifted_by = actor
    where member_id = p_member and lifted_at is null
      and (expires_at is null or expires_at > now());
    if not found then raise exception 'This member has no active account restriction.'; end if;
    return null;
  end if;

  if p_action is null or p_action not in ('strike', 'ban') or char_length(reason_text) not between 1 and 1000 then
    raise exception 'Choose strike or ban and enter a reason.';
  end if;
  if p_action = 'strike' then
    if p_hours is null or p_hours not between 1 and 24 then
      raise exception 'Choose a strike duration from 1 to 24 hours.';
    end if;
    if wired_private.active_account_restriction(p_member) is not null then
      raise exception 'This member already has an active account restriction.';
    end if;
    end_time := now() + make_interval(hours => p_hours);
    notice_title := 'WIRED Moderators have issued a strike';
    notice_body := 'Your WIRED account is read-only across the app for ' || p_hours || ' hour(s).';
  else
    if wired_private.active_account_restriction(p_member) = 'ban' then
      raise exception 'This member is already banned from WIRED.';
    end if;
    notice_title := 'WIRED Moderators have issued a ban';
    notice_body := 'Your account is banned across WIRED.';
  end if;

  insert into wired_private.account_restrictions(member_id, issued_by, kind, reason, expires_at)
  values (p_member, actor, p_action, reason_text, end_time)
  returning id into restriction_id;

  -- Preserve the history in each affected community if the member later leaves.
  insert into wired_private.account_restriction_communities(restriction_id, community_id)
  select restriction_id, m.community_id from public.community_members m where m.user_id = p_member;

  insert into public.admin_popup_notices(recipient_id, title, body, notice_kind)
  values (p_member, notice_title, notice_body || E'\n\nReason: ' || reason_text, 'global_moderation');
  return restriction_id;
end;
$$;
revoke all on function public.moderate_wired_account(uuid, text, text, integer) from public, anon;
grant execute on function public.moderate_wired_account(uuid, text, text, integer) to authenticated;

-- Extend the existing REST hook without changing its maintenance checks.
create or replace function public.wired_maintenance_pre_request()
returns void language plpgsql stable security definer set search_path = ''
as $$
declare
  request_method text := coalesce(current_setting('request.method', true), '');
  request_path text := coalesce(current_setting('request.path', true), '');
  restriction text := wired_private.active_account_restriction(auth.uid());
begin
  if restriction is not null and not (
    (request_path = '/admin_popup_notices' and request_method in ('GET', 'HEAD', 'PATCH'))
    or (request_path = '/rpc/my_wired_account_restriction' and request_method in ('GET', 'HEAD', 'POST'))
  ) then
    if restriction = 'ban' then
      raise sqlstate 'PT403' using message = 'WIRED Moderators have issued a ban.';
    elsif request_method not in ('GET', 'HEAD', 'OPTIONS') then
      raise sqlstate 'PT403' using message = 'Your WIRED account is read-only while your strike is active.';
    end if;
  end if;

  if request_method not in ('GET', 'HEAD', 'OPTIONS')
    and not public.wired_maintenance_write_allowed() then
    raise sqlstate 'PT503' using message = 'WIRED is temporarily in maintenance mode. Please try again shortly.';
  end if;
end;
$$;
