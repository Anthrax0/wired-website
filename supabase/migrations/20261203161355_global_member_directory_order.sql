create function wired_private.global_member_directory(p_offset integer)
returns table (
  id uuid, username text, bio text, avatar_url text,
  id_verified boolean, is_test_bot boolean, staff_role text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.username, p.bio, p.avatar_url, p.id_verified, p.is_test_bot, staff.role::text
  from public.profiles p
  left join public.wired_admins staff
    on staff.user_id = p.id and staff.role::text in ('owner', 'admin', 'moderator')
  left join wired_private.account_presence presence on presence.user_id = p.id
  left join wired_private.hidden_online_status hidden on hidden.user_id = p.id
  where (select auth.uid()) is not null
    and public.wired_can_interact_with(p.id)
  order by (staff.user_id is not null) desc,
    (hidden.user_id is null and coalesce(
      presence.seen_at >= statement_timestamp() - interval '75 seconds', false
    )) desc,
    p.username asc, p.id asc
  limit 51 offset greatest(p_offset, 0);
$$;

create function public.wired_global_member_directory(p_offset integer default 0)
returns table (
  id uuid, username text, bio text, avatar_url text,
  id_verified boolean, is_test_bot boolean, staff_role text
)
language sql
stable
set search_path = ''
as $$
  select * from wired_private.global_member_directory(p_offset);
$$;

revoke all on function wired_private.global_member_directory(integer) from public, anon;
revoke all on function public.wired_global_member_directory(integer) from public, anon;
grant execute on function wired_private.global_member_directory(integer) to authenticated;
grant execute on function public.wired_global_member_directory(integer) to authenticated;
