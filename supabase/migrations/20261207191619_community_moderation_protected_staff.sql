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
 if exists(select 1 from public.wired_admins a where a.user_id=p_user_id and a.role in ('owner','admin')) and not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator review required.'; end if;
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

CREATE OR REPLACE FUNCTION wired_profile_moderation.guard_community_moderation_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare permission text;
begin
 if auth.uid() is null then return new; end if;
 permission:=case when new.action='issue_warning' then 'warnings' when new.action='issue_strike' then 'strikes' when new.action in ('ban_member','unban_member') then 'bans' when new.action in ('hide_post','restore_post','remove_post','remove_reported_post') then 'content_moderation' when new.action in ('hide_profile','restore_profile') then 'profile_moderation' else null end;
 if permission is not null and (new.actor_id is distinct from auth.uid() or not wired_profile_moderation.staff_content_permission(new.community_id,permission)) then raise insufficient_privilege using message='This moderation action is disabled for your role.'; end if;
 if permission in ('warnings','strikes','bans','profile_moderation') and new.target_user_id is not null and not public.is_wired_staff() and (exists(select 1 from public.wired_admins a where a.user_id=new.target_user_id and a.role in ('owner','admin')) or exists(select 1 from public.communities c where c.id=new.community_id and c.owner_id=new.target_user_id) or exists(select 1 from public.community_members m join public.communities c on c.id=m.community_id where m.community_id=new.community_id and m.user_id=new.target_user_id and m.role in ('owner','mod') and c.owner_id is distinct from auth.uid())) then raise insufficient_privilege using message='You cannot sanction this staff member.'; end if;
 return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.issue_community_strike(p_community_id uuid, p_user_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := auth.uid(); reason text := btrim(p_reason);
begin
 if exists(select 1 from public.wired_admins a where a.user_id=p_user_id and a.role in ('owner','admin')) and not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator review required.'; end if;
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
 if exists(select 1 from public.wired_admins a where a.user_id=p_user_id and a.role in ('owner','admin')) and not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator review required.'; end if;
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

CREATE OR REPLACE FUNCTION wired_profile_moderation.guard_community_warning()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid();
begin
 if actor is null then return new; end if;
 if new.moderator_id is distinct from actor or not public.can_moderate_community(new.community_id) or not wired_profile_moderation.staff_content_permission(new.community_id,'warnings') then raise insufficient_privilege using message='You cannot issue community warnings.'; end if;
 if (exists(select 1 from public.wired_admins a where a.user_id=new.user_id and a.role in ('owner','admin')) and not public.is_wired_staff()) or new.user_id=actor or exists(select 1 from public.communities c where c.id=new.community_id and c.owner_id=new.user_id) or not exists(select 1 from public.community_members m join public.communities c on c.id=m.community_id where m.community_id=new.community_id and m.user_id=new.user_id and m.role<>'owner' and (m.role<>'mod' or c.owner_id=actor or public.is_wired_staff())) then raise insufficient_privilege using message='You cannot warn this member.'; end if;
 return new;
end; $function$;
create function wired_profile_moderation.guard_direct_post_identity() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if current_user in ('authenticated','anon') and (new.author_id is distinct from old.author_id or new.community_id is distinct from old.community_id) then raise insufficient_privilege using message='Post author and community cannot be changed.'; end if;
 return new;
end; $$;
revoke all on function wired_profile_moderation.guard_direct_post_identity() from public,anon,authenticated;
create trigger wired_guard_direct_post_identity before update of author_id,community_id on public.posts for each row execute function wired_profile_moderation.guard_direct_post_identity();

