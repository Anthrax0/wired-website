-- Account restrictions and important notices. Apply with the enforcement and UI changes.
create table wired_private.account_restrictions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id),
  issued_by uuid not null references public.profiles(id),
  kind text not null check (kind in ('strike', 'ban')),
  reason text not null check (char_length(reason) between 1 and 1000),
  notice_id uuid references public.admin_popup_notices(id) on delete set null,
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
  new_notice_id uuid;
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
    notice_body := 'Read-only until ' ||
      to_char(end_time at time zone 'UTC', 'FMMonth FMDD, YYYY "at" HH24:MI "UTC"') || '.';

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
  values (p_member, notice_title, notice_body || E'\n\nReason: ' || reason_text,
    case when p_action = 'strike' then 'global_moderation_strike' else 'global_moderation_ban' end)
  returning id into new_notice_id;
  update wired_private.account_restrictions set notice_id = new_notice_id where id = restriction_id;
  return restriction_id;
end;
$$;
revoke all on function public.moderate_wired_account(uuid, text, text, integer) from public, anon;
grant execute on function public.moderate_wired_account(uuid, text, text, integer) to authenticated;

create function wired_private.wired_actor_may_decide_appeal(p_member uuid)
returns boolean language sql stable set search_path = ''
as $$
  select p_member <> auth.uid() and exists (
    select 1 from public.wired_admins staff
    where staff.user_id = auth.uid() and staff.role in ('owner', 'admin')
      and not exists (
        select 1 from public.wired_admins target
        where target.user_id = p_member
          and (target.role = 'owner' or (target.role = 'admin' and staff.role = 'admin'))
      )
  )
$$;
revoke all on function wired_private.wired_actor_may_decide_appeal(uuid) from public, anon, authenticated;

create table wired_private.account_restriction_appeals (
  restriction_id uuid primary key references wired_private.account_restrictions(id) on delete cascade,
  explanation text not null check (char_length(explanation) between 1 and 2000),
  submitted_at timestamptz not null default now(),
  decision text check (decision in ('approved', 'denied')),
  decision_reason text check (char_length(decision_reason) between 1 and 1000),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id),
  check ((decision is null) = (decided_at is null)),
  check ((decision is null) = (decided_by is null)),
  check ((decision is null) = (decision_reason is null))
);
alter table wired_private.account_restriction_appeals enable row level security;
revoke all on wired_private.account_restriction_appeals from public, anon, authenticated;

create function public.my_wired_account_actions()
returns table (
  id uuid, notice_id uuid, kind text, issued_at timestamptz, reason text,
  appeal_status text, decision_reason text
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.notice_id, r.kind, r.issued_at, r.reason,
    case when a.restriction_id is not null then coalesce(a.decision, 'pending') end,
    a.decision_reason
  from wired_private.account_restrictions r
  left join wired_private.account_restriction_appeals a on a.restriction_id = r.id
  where r.member_id = auth.uid()
  order by r.issued_at desc, r.id desc
$$;
revoke all on function public.my_wired_account_actions() from public, anon;
grant execute on function public.my_wired_account_actions() to authenticated;

create function public.appeal_wired_account_action(p_action uuid, p_explanation text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  explanation_text text := btrim(coalesce(p_explanation, ''));
begin
  if auth.uid() is null or not exists (
    select 1 from wired_private.account_restrictions r
    where r.id = p_action and r.member_id = auth.uid()
  ) then
    raise exception 'This WIRED action is unavailable.' using errcode = '42501';
  end if;
  if char_length(explanation_text) not between 1 and 2000 then
    raise exception 'Enter an appeal of up to 2,000 characters.';
  end if;
  insert into wired_private.account_restriction_appeals(restriction_id, explanation)
  values (p_action, explanation_text) on conflict do nothing;
end;
$$;
revoke all on function public.appeal_wired_account_action(uuid, text) from public, anon;
grant execute on function public.appeal_wired_account_action(uuid, text) to authenticated;

create function public.wired_pending_account_appeals()
returns table (
  id uuid, member_id uuid, username text, kind text, reason text, explanation text, submitted_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.member_id, p.username, r.kind, r.reason, a.explanation, a.submitted_at
  from wired_private.account_restriction_appeals a
  join wired_private.account_restrictions r on r.id = a.restriction_id
  join public.profiles p on p.id = r.member_id
  where a.decision is null and public.is_wired_staff()
    and (wired_private.wired_actor_may_decide_appeal(r.member_id))
  order by a.submitted_at, r.id
$$;
revoke all on function public.wired_pending_account_appeals() from public, anon;
grant execute on function public.wired_pending_account_appeals() to authenticated;

create function public.decide_wired_account_appeal(p_action uuid, p_approve boolean, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
  outcome text;
  reason_text text := btrim(coalesce(p_reason, ''));
begin
  select member_id into target from wired_private.account_restrictions where id = p_action;
  if target is null or not wired_private.wired_actor_may_decide_appeal(target) then
    raise exception 'WIRED staff access required.' using errcode = '42501';
  end if;
  if p_approve is null or char_length(reason_text) not between 1 and 1000 then
    raise exception 'Choose a decision and enter a reason.';
  end if;

  perform 1 from public.profiles where id = target for update;
  outcome := case when p_approve then 'approved' else 'denied' end;
  update wired_private.account_restriction_appeals
  set decision = outcome, decision_reason = reason_text, decided_at = now(), decided_by = auth.uid()
  where restriction_id = p_action and decision is null;
  if not found then raise exception 'This appeal is no longer pending.'; end if;

  if p_approve then
    update wired_private.account_restrictions
    set lifted_at = now(), lifted_by = auth.uid()
    where id = p_action and lifted_at is null;
  end if;
  insert into public.admin_popup_notices(recipient_id, title, body, notice_kind)
  values (target, 'WIRED Moderators have ' || outcome || ' your appeal', reason_text, 'global_moderation');
end;
$$;
revoke all on function public.decide_wired_account_appeal(uuid, boolean, text) from public, anon;
grant execute on function public.decide_wired_account_appeal(uuid, boolean, text) to authenticated;

-- Members may remove only their own acknowledged important notifications.
grant delete on public.admin_popup_notices to authenticated;
create policy own_read_notice_delete on public.admin_popup_notices
  for delete to authenticated
  using (recipient_id = (select auth.uid()) and acknowledged_at is not null);
create policy unread_notice_delete_guard on public.admin_popup_notices
  as restrictive for delete to authenticated
  using (acknowledged_at is not null);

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
    (request_path = '/admin_popup_notices' and request_method in ('GET', 'HEAD', 'PATCH', 'DELETE'))
    or (request_path in ('/rpc/my_wired_account_restriction', '/rpc/my_wired_account_actions')
      and request_method in ('GET', 'HEAD', 'POST'))
    or (request_path = '/rpc/appeal_wired_account_action' and request_method = 'POST')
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
