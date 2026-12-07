alter table public.community_staff_permission_settings drop constraint community_staff_permission_settings_leader_disabled_check;
alter table public.community_staff_permission_settings add constraint community_staff_permission_settings_leader_disabled_check check (leader_disabled <@ array['feature','categories','wiki','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode']::text[] and array_position(leader_disabled,null) is null);
CREATE OR REPLACE FUNCTION public.moderate_remove_community_post(p_community_id uuid, p_post_id uuid, p_report_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid();was_removed boolean;closed_reports integer;was_hidden boolean;protected_case boolean:=false;
begin
 if actor is null then raise exception 'Staff access required.' using errcode='42501';end if;
 if p_report_id is not null then
  select r.app_review_only into protected_case from public.reports r where r.id=p_report_id and r.target_type='post' and r.target_id=p_post_id::text and r.reported_author_id is distinct from actor for update;
  if not found then raise exception 'Report unavailable.' using errcode='42501';end if;
 end if;
 if protected_case then
  if not public.is_wired_staff() then raise exception 'App administrator review required.' using errcode='42501';end if;
 elsif not (public.can_moderate_community(p_community_id) and wired_profile_moderation.staff_content_permission(p_community_id,'content_moderation')) then raise exception 'Only this community’s staff can remove its posts.' using errcode='42501';end if;
 select removed into was_removed from public.posts where id=p_post_id and community_id=p_community_id for update;
 if not found then raise exception 'Post not found in this community.';end if;
 delete from wired_profile_moderation.hidden_community_posts where post_id=p_post_id;was_hidden:=found;
 if not was_removed then update public.posts set removed=true where id=p_post_id and community_id=p_community_id;end if;
 update public.reports r set status='resolved' where r.target_type='post' and r.target_id=p_post_id::text and r.status='open' and (not r.app_review_only or (protected_case and r.reported_author_id is distinct from actor));
 get diagnostics closed_reports=row_count;
 if not protected_case and (not was_removed or was_hidden or closed_reports>0) then
  insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community_id,actor,case when p_report_id is null then 'remove_post' else 'remove_reported_post' end,'Post '||p_post_id::text||' removed'||case when closed_reports>0 then ' · '||closed_reports::text||' open report(s) resolved' else '' end);
 end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.issue_community_strike(p_community_id uuid, p_user_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); reason text := btrim(p_reason);
begin
 if actor is null or (not public.can_moderate_community(p_community_id) or not wired_profile_moderation.staff_content_permission(p_community_id,'strikes')) then
  raise exception 'Only community staff can issue a strike.' using errcode='42501';
 end if;
 if reason is null or length(reason) not between 1 and 500 then
  raise exception 'Enter a strike reason between 1 and 500 characters.';
 end if;
 if not exists(
  select 1 from public.community_members m
  join public.communities c on c.id=m.community_id
  where m.community_id=p_community_id and m.user_id=p_user_id
    and m.role<>'owner' and m.user_id<>actor and m.user_id<>c.owner_id
    and (m.role<>'mod' or c.owner_id=actor)
 ) then
  raise exception 'You cannot issue a strike to this member.' using errcode='42501';
 end if;
 insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details)
 values(p_community_id,actor,p_user_id,'issue_strike',reason);
 insert into public.community_notifications(community_id,recipient_id,actor_id,notification_type,details)
 values(p_community_id,p_user_id,actor,'community_moderation','Strike issued · '||reason);
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_community_member_ban(p_community_id uuid, p_user_id uuid, p_banned boolean, p_banned_until timestamp with time zone, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); reason text := btrim(p_reason); owner_id uuid; target_role text;
begin
 if actor is null or (not public.can_moderate_community(p_community_id) or not wired_profile_moderation.staff_content_permission(p_community_id,'bans')) then
  raise exception 'Only community staff can change a ban.' using errcode='42501';
 end if;
 if p_banned is null or reason is null or length(reason) not between 1 and 500 then
  raise exception 'Enter a reason between 1 and 500 characters.';
 end if;
 if p_banned and p_banned_until is not null and
    (p_banned_until<=now() or p_banned_until>now()+interval '366 days') then
  raise exception 'Choose a future ban end time within one year.';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_community_id::text||':'||p_user_id::text,0));
 select c.owner_id into owner_id from public.communities c where c.id=p_community_id;
 if p_banned then
  select m.role into target_role from public.community_members m
  where m.community_id=p_community_id and m.user_id=p_user_id for update;
 else
  select b.former_role into target_role from public.community_bans b
  where b.community_id=p_community_id and b.user_id=p_user_id;
 end if;
 if target_role is null or target_role='owner' or p_user_id in (actor,owner_id)
  or target_role='mod' and actor<>owner_id then
  raise exception 'You cannot change this member’s ban.' using errcode='42501';
 end if;
 if p_banned then
  insert into public.community_bans(community_id,user_id,former_role,expires_at)
  values(p_community_id,p_user_id,target_role,p_banned_until)
  on conflict (community_id,user_id) do update set former_role=excluded.former_role,expires_at=excluded.expires_at;
  delete from public.community_members where community_id=p_community_id and user_id=p_user_id;
  delete from public.thread_members tm using public.threads t
  where t.id=tm.thread_id and t.community_id=p_community_id and tm.user_id=p_user_id;
  update public.community_join_requests set status='cancelled',reviewed_by=actor,reviewed_at=now()
  where community_id=p_community_id and user_id=p_user_id and status in ('pending','approved');
 else
  delete from public.community_bans where community_id=p_community_id and user_id=p_user_id;
 end if;
 insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details)
 values(p_community_id,actor,p_user_id,case when p_banned then 'ban_member' else 'unban_member' end,
  case when not p_banned then 'Ban lifted' when p_banned_until is null then 'Permanent ban'
       else 'Temporary ban until '||p_banned_until::text end||' · '||reason);
end;
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.community_post_visibility(p_community_id uuid, p_action text, p_post_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  post_removed boolean;
  reason_text text := btrim(p_reason);
begin
  if actor is null or p_community_id is null
    or not public.can_moderate_community(p_community_id)
    or not wired_profile_moderation.staff_content_permission(p_community_id,'content_moderation')
    or exists (
      select 1 from public.community_bans b where b.community_id = p_community_id and b.user_id = actor
        and (b.expires_at is null or b.expires_at > now())
    ) then
    raise exception 'Community staff access required.' using errcode = '42501';
  end if;

  if p_action = 'list' then
    return (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title)
                       order by h.hidden_at desc, p.id), '[]'::jsonb)
      from wired_profile_moderation.hidden_community_posts h
      join public.posts p on p.id = h.post_id
      where p.community_id = p_community_id and p.removed
    );
  end if;
  if p_action is null or p_action not in ('hide', 'restore')
    or reason_text is null or char_length(reason_text) not between 1 and 500 then
    raise exception 'Enter a moderation reason between 1 and 500 characters.' using errcode = '22023';
  end if;

  select p.removed into post_removed from public.posts p
  where p.id = p_post_id and p.community_id = p_community_id for update;
  if not found then raise exception 'Post not found in this community.'; end if;

  if p_action = 'hide' then
    if post_removed then raise exception 'This post is already hidden or removed.'; end if;
    insert into wired_profile_moderation.hidden_community_posts (post_id) values (p_post_id);
    update public.posts set removed = true where id = p_post_id;
  else
    delete from wired_profile_moderation.hidden_community_posts where post_id = p_post_id;
    if not found or not post_removed then raise exception 'This post is no longer available to restore.'; end if;
    update public.posts set removed = false where id = p_post_id;
  end if;

  insert into public.moderation_actions (community_id, actor_id, action, details)
  values (p_community_id, actor, p_action || '_post', 'Post ' || p_post_id::text || ' · ' || reason_text);
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.set_community_profile_hidden(p_community_id uuid, p_user_id uuid, p_hidden boolean, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  reason_text text := btrim(p_reason);
begin
  if actor is null or (not public.can_moderate_community(p_community_id) or not wired_profile_moderation.staff_content_permission(p_community_id,'profile_moderation'))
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
$function$;

CREATE OR REPLACE FUNCTION public.set_community_slow_mode(p_community uuid, p_interval_seconds integer, p_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or (not public.can_moderate_community(p_community) or not wired_profile_moderation.staff_content_permission(p_community,'slow_mode')) then
  raise insufficient_privilege using message='You cannot manage slow mode in this community.';
 end if;
 if p_interval_seconds=0 then
  delete from private.wired_community_slow_modes where community_id=p_community;
 elsif p_interval_seconds in (5,10,30) and p_minutes in (15,30,60) then
  insert into private.wired_community_slow_modes(community_id,interval_seconds,expires_at)
  values (p_community,p_interval_seconds,clock_timestamp()+make_interval(mins => p_minutes))
  on conflict (community_id) do update set interval_seconds=excluded.interval_seconds,expires_at=excluded.expires_at;
 else
  raise invalid_parameter_value using message='Choose a supported slow mode interval and duration.';
 end if;
 return public.community_slow_mode_status(p_community);
end;
$function$;

CREATE OR REPLACE FUNCTION wired_profile_moderation.staff_content_permission(p_community uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); disabled text[];
begin
 if actor is null or p_permission is null or p_permission not in ('feature','categories','wiki','curator_flags','warnings','strikes','bans','content_moderation','profile_moderation','slow_mode') then return false; end if;
 if public.is_wired_staff() or exists(select 1 from public.communities where id=p_community and owner_id=actor) then return true; end if;
 if exists(select 1 from public.community_bans where community_id=p_community and user_id=actor and (expires_at is null or expires_at>now())) then return false; end if;
 if exists(select 1 from public.community_members where community_id=p_community and user_id=actor and role in ('owner','mod') and not coalesce(banned,false) and (banned_until is null or banned_until<=now())) then
  select leader_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 elsif public.is_community_curator(p_community) and p_permission in ('feature','categories','wiki','curator_flags') then
  select curator_disabled into disabled from public.community_staff_permission_settings where community_id=p_community;
 else return false;
 end if;
 return not (p_permission=any(coalesce(disabled,'{}'::text[])));
end; $function$;
create function wired_profile_moderation.guard_community_warning() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then return new; end if;
 if new.moderator_id is distinct from actor or not public.can_moderate_community(new.community_id) or not wired_profile_moderation.staff_content_permission(new.community_id,'warnings') then raise insufficient_privilege using message='You cannot issue community warnings.'; end if;
 if new.user_id=actor or exists(select 1 from public.communities c where c.id=new.community_id and c.owner_id=new.user_id) or not exists(select 1 from public.community_members m join public.communities c on c.id=m.community_id where m.community_id=new.community_id and m.user_id=new.user_id and m.role<>'owner' and (m.role<>'mod' or c.owner_id=actor or public.is_wired_staff())) then raise insufficient_privilege using message='You cannot warn this member.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_community_warning() from public,anon,authenticated;
create trigger wired_guard_community_warning before insert on public.moderation_warnings for each row execute function wired_profile_moderation.guard_community_warning();

create function wired_profile_moderation.guard_direct_post_moderation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or new.removed is not distinct from old.removed or old.author_id=auth.uid() then return new; end if;
 if not wired_profile_moderation.staff_content_permission(old.community_id,'content_moderation') then raise insufficient_privilege using message='Community content moderation is disabled for your role.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_direct_post_moderation() from public,anon,authenticated;
create trigger wired_guard_direct_post_moderation before update of removed on public.posts for each row execute function wired_profile_moderation.guard_direct_post_moderation();

create function wired_profile_moderation.guard_community_member_authority() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner uuid;
begin
 if actor is null or public.is_wired_staff() then return new; end if;
 select c.owner_id into owner from public.communities c where c.id=new.community_id;
 if actor=owner then return new; end if;
 if TG_OP='INSERT' then
  if new.role<>'member' or coalesce(new.banned,false) or new.banned_until is not null then raise insufficient_privilege using message='Only community owners may appoint staff.'; end if;
 else
  if new.community_id is distinct from old.community_id or new.user_id is distinct from old.user_id or new.role is distinct from old.role then raise insufficient_privilege using message='Only community owners may change staff roles.'; end if;
  if new.banned is distinct from old.banned or new.banned_until is distinct from old.banned_until then
   if old.user_id=owner or old.role<>'member' or not wired_profile_moderation.staff_content_permission(old.community_id,'bans') then raise insufficient_privilege using message='You cannot change this membership ban.'; end if;
  end if;
 end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_community_member_authority() from public,anon,authenticated;
create trigger wired_guard_community_member_authority before insert or update on public.community_members for each row execute function wired_profile_moderation.guard_community_member_authority();

create function wired_profile_moderation.guard_community_moderation_log() returns trigger language plpgsql security definer set search_path='' as $$
declare permission text;
begin
 if auth.uid() is null then return new; end if;
 permission:=case when new.action='issue_warning' then 'warnings' when new.action='issue_strike' then 'strikes' when new.action in ('ban_member','unban_member') then 'bans' when new.action in ('hide_post','restore_post','remove_post','remove_reported_post') then 'content_moderation' when new.action in ('hide_profile','restore_profile') then 'profile_moderation' else null end;
 if permission is not null and (new.actor_id is distinct from auth.uid() or not wired_profile_moderation.staff_content_permission(new.community_id,permission)) then raise insufficient_privilege using message='This moderation action is disabled for your role.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_community_moderation_log() from public,anon,authenticated;
create trigger wired_guard_community_moderation_log before insert on public.moderation_actions for each row execute function wired_profile_moderation.guard_community_moderation_log();

