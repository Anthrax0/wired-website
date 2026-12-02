create table if not exists wired_private.account_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  seen_at timestamptz not null
);

alter table wired_private.account_presence enable row level security;
revoke all on wired_private.account_presence from public, anon, authenticated;

create or replace function wired_private.account_presence(p_members uuid[], p_heartbeat boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  checked_at timestamptz := statement_timestamp();
begin
  if viewer is null or coalesce(cardinality(p_members), 0) > 100
    or not exists (select 1 from public.profiles where id = viewer) then
    return '{}'::jsonb;
  end if;

  if p_heartbeat and not exists (
    select 1 from wired_private.hidden_online_status where user_id = viewer
  ) then
    insert into wired_private.account_presence as presence (user_id, seen_at)
    values (viewer, checked_at)
    on conflict (user_id) do update set seen_at = excluded.seen_at
    where presence.seen_at < excluded.seen_at - interval '15 seconds';
  end if;

  return coalesce((
    select jsonb_object_agg(
      p.id, hidden.user_id is null and coalesce(a.seen_at >= checked_at - interval '75 seconds', false)
    )
    from public.profiles p
    left join wired_private.account_presence a on a.user_id = p.id
    left join wired_private.hidden_online_status hidden on hidden.user_id = p.id
    where p.id = any(p_members)
      and not exists (
        select 1 from public.wired_user_blocks b
        where (b.blocker_id = viewer and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = viewer)
      )
  ), '{}'::jsonb);
end;
$$;

create or replace function public.wired_account_presence(p_members uuid[], p_heartbeat boolean)
returns jsonb
language sql
set search_path = ''
as $$
  select wired_private.account_presence(p_members, p_heartbeat);
$$;

revoke all on function wired_private.account_presence(uuid[], boolean) from public, anon;
revoke all on function public.wired_account_presence(uuid[], boolean) from public, anon;
grant execute on function wired_private.account_presence(uuid[], boolean) to authenticated;
grant execute on function public.wired_account_presence(uuid[], boolean) to authenticated;
