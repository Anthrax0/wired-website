create or replace function wired_profile_moderation.guard_community_member_authority() returns trigger language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid(); owner uuid;
begin
 -- Existing trusted RPCs validate invitations, ownership transfers, and bans themselves.
 if current_user not in ('authenticated','anon') or actor is null or public.is_wired_staff() then return new; end if;
 select c.owner_id into owner from public.communities c where c.id=new.community_id;
 if actor=owner then
  if TG_OP='UPDATE' and (new.community_id is distinct from old.community_id or new.user_id is distinct from old.user_id or (new.role='owner' and new.user_id is distinct from owner) or (old.user_id=owner and (new.role<>'owner' or coalesce(new.banned,false) or new.banned_until is not null))) then raise insufficient_privilege using message='Use the ownership transfer tool.'; end if;
  if TG_OP='INSERT' and new.role='owner' and new.user_id is distinct from owner then raise insufficient_privilege using message='Use the ownership transfer tool.'; end if;
  return new;
 end if;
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
