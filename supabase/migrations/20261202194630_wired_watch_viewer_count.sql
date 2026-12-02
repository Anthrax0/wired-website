create or replace function public.wired_watch_viewer_count(tid uuid)
returns integer
language sql
stable security definer set search_path = ''
as $$
  with active_sessions as (
    select 'youtube:' || p.thread_id as activity_key
    from public.wired_watch_parties p
    where p.thread_id = tid and p.current_item is not null
      and private.wired_watch_party_continues(tid, p.host_id, p.cohosts)
    union all
    select 'hyperbeam:' || r.session_id
    from private.wired_hyperbeam_rooms r
    where r.thread_id = tid and r.expires_at > statement_timestamp()
      and r.embed_url is not null and r.setup_private is false
      and private.wired_watch_party_continues(tid, r.host_id, r.cohosts)
  )
  select case when private.wired_watch_party_access(tid, auth.uid())
    and exists (select 1 from active_sessions)
  then (
    select count(distinct xp.user_id)::integer
    from private.wired_member_xp xp
    join active_sessions s on s.activity_key = xp.watch_key
    where xp.source = 'watch'
      and xp.watch_seen >= statement_timestamp() - interval '50 seconds'
      and private.wired_watch_party_access(tid, xp.user_id)
  ) end;
$$;

revoke all on function public.wired_watch_viewer_count(uuid) from public, anon;
grant execute on function public.wired_watch_viewer_count(uuid) to authenticated;
