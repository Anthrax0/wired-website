create table private.wired_watch_queue_votes (
 queue_id uuid not null references public.wired_watch_party_queue(id) on delete cascade,
 member_id uuid not null references auth.users(id) on delete cascade,
 primary key(queue_id,member_id)
);
alter table private.wired_watch_queue_votes enable row level security;
revoke all on private.wired_watch_queue_votes from public,anon,authenticated;
create function private.wired_watch_queue_vote(tid uuid, queue_item uuid, desired boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); party public.wired_watch_parties%rowtype;
begin
 if actor is null or desired is null then return false; end if;
 select p.* into party from public.wired_watch_parties p where p.thread_id=tid for update;
 if not found or not private.wired_watch_party_continues(tid,party.host_id,party.cohosts)
 or not private.wired_watch_party_access(tid,actor) then return false; end if;
 if queue_item is not distinct from party.current_item or not exists (
  select 1 from public.wired_watch_party_queue q where q.id=queue_item and q.thread_id=tid
 ) then return false; end if;
 if desired then
  insert into private.wired_watch_queue_votes(queue_id,member_id) values(queue_item,actor) on conflict do nothing;
 else
  delete from private.wired_watch_queue_votes v where v.queue_id=queue_item and v.member_id=actor;
 end if;
 return true;
end;
$$;
revoke all on function private.wired_watch_queue_vote(uuid,uuid,boolean) from public,anon;
grant execute on function private.wired_watch_queue_vote(uuid,uuid,boolean) to authenticated;
create function public.wired_watch_queue_vote(tid uuid, queue_item uuid, desired boolean)
returns boolean language sql security invoker set search_path='' begin atomic
 select private.wired_watch_queue_vote(tid,queue_item,desired);
end;
revoke all on function public.wired_watch_queue_vote(uuid,uuid,boolean) from public,anon;
grant execute on function public.wired_watch_queue_vote(uuid,uuid,boolean) to authenticated;
CREATE OR REPLACE FUNCTION private.wired_watch_snapshot(tid uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select to_jsonb(p) || jsonb_build_object(
    'queue', coalesce((
      select jsonb_agg(to_jsonb(q) || jsonb_build_object(
        'votes', (select count(*) from private.wired_watch_queue_votes v where v.queue_id=q.id and private.wired_watch_party_access(tid,v.member_id)),
        'voted', exists(select 1 from private.wired_watch_queue_votes v where v.queue_id=q.id and v.member_id=auth.uid())
      ) order by (q.id = p.current_item) desc, q.sort_order, q.id)
      from public.wired_watch_party_queue q where q.thread_id = tid
    ), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', u.username) order by u.username, m.user_id)
      from public.thread_members m join public.profiles u on u.id = m.user_id
      where m.thread_id = tid and
        (m.user_id = p.host_id or (p.host_id = auth.uid() or m.user_id = any(p.cohosts))
         and private.wired_watch_party_access(tid, m.user_id))
    ), '[]'::jsonb),
    'host_active', exists(select 1 from public.thread_members hm where hm.thread_id=tid and hm.user_id=p.host_id and hm.hidden_at is null),
    'server_time', statement_timestamp()
  )
  from public.wired_watch_parties p
  where p.thread_id = tid and private.wired_watch_party_continues(tid, p.host_id, p.cohosts)
    and not (p.current_item is null and p.video_id is null and not p.playing
      and p.updated_at <= statement_timestamp() - interval '15 minutes'
      and not exists (select 1 from public.wired_watch_party_queue q where q.thread_id = tid));
$function$
;
