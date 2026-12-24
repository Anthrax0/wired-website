-- Review and test in a non-production database before applying.
-- Private Watch Party rooms are created unlisted in the same transaction as membership.
begin;
create table if not exists private.wired_private_watch_rooms (
 thread_id uuid primary key references public.threads(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table if not exists private.wired_private_watch_requests (
 thread_id uuid not null references private.wired_private_watch_rooms(thread_id) on delete cascade,
 requester_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','approved','declined')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 primary key(thread_id,requester_id)
);
alter table private.wired_private_watch_rooms enable row level security;
alter table private.wired_private_watch_requests enable row level security;
revoke all on private.wired_private_watch_rooms,private.wired_private_watch_requests from public,anon,authenticated;
create or replace function private.wired_create_private_watch_party(p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); room uuid; clean text:=pg_catalog.btrim(coalesce(p_name,''));
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if pg_catalog.length(clean) not between 1 and 80 then raise exception 'Enter a party name up to 80 characters'; end if;
 insert into public.threads(kind,community_id,created_by,room_name,room_listed)
 values('group',null,actor,clean,false) returning id into room;
 insert into public.thread_members(thread_id,user_id,added_by) values(room,actor,actor);
 insert into private.wired_private_watch_rooms(thread_id) values(room);
 return room;
end;$$;
create or replace function private.wired_private_watch_access(p_thread uuid,p_action text,p_requester uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); room public.threads%rowtype; existing text; rows jsonb;
begin
 if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if p_action is null or p_action not in ('inspect','request','list','approve','decline') then raise exception 'Invalid action'; end if;
 select t.* into room from public.threads t join private.wired_private_watch_rooms w on w.thread_id=t.id
 where t.id=p_thread and t.kind='group' and t.community_id is null and t.room_listed is false and not coalesce(t.direct_archived,false)
 for update of t;
 if not found or not public.wired_can_interact_with(room.created_by) or not exists(
  select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=room.created_by and m.hidden_at is null
 ) then return jsonb_build_object('status','unavailable'); end if;
 if p_action in ('list','approve','decline') then
  if actor<>room.created_by then raise exception 'Only the room host can review requests' using errcode='42501'; end if;
  if p_action='list' then
   select coalesce(jsonb_agg(jsonb_build_object('id',r.requester_id,'username',p.username,'created_at',r.created_at) order by r.created_at),'[]'::jsonb)
   into rows from private.wired_private_watch_requests r join public.profiles p on p.id=r.requester_id
   where r.thread_id=p_thread and r.status='pending' and public.wired_can_interact_with(r.requester_id);
   return jsonb_build_object('status','host','requests',rows);
  end if;
  if p_requester is null or p_requester=actor or not public.wired_can_interact_with(p_requester) then raise exception 'Request unavailable' using errcode='42501'; end if;
  if not exists(select 1 from private.wired_private_watch_requests r where r.thread_id=p_thread and r.requester_id=p_requester and r.status='pending') then raise exception 'Request is no longer pending'; end if;
  if p_action='approve' then
   if not exists(select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=p_requester)
     and (select count(*) from public.thread_members m where m.thread_id=p_thread)>=999 then raise exception 'Room is full'; end if;
   insert into public.thread_members(thread_id,user_id,added_by) values(p_thread,p_requester,actor)
   on conflict(thread_id,user_id) do update set hidden_at=null;
  end if;
  update private.wired_private_watch_requests set status=case when p_action='approve' then 'approved' else 'declined' end,reviewed_at=now()
  where thread_id=p_thread and requester_id=p_requester and status='pending';
  return jsonb_build_object('status',case when p_action='approve' then 'approved' else 'declined' end);
 end if;
 if exists(select 1 from public.thread_members m where m.thread_id=p_thread and m.user_id=actor and m.hidden_at is null) then
  return jsonb_build_object('status','member');
 end if;
 select r.status into existing from private.wired_private_watch_requests r where r.thread_id=p_thread and r.requester_id=actor;
 if p_action='inspect' or existing is not null then return jsonb_build_object('status',coalesce(existing,'private')); end if;
 if (select count(*) from private.wired_private_watch_requests r where r.thread_id=p_thread and r.status='pending')>=100 then raise exception 'This room has too many pending requests'; end if;
 if (select count(*) from private.wired_private_watch_requests r where r.requester_id=actor and r.created_at>now()-interval '1 hour')>=10 then raise exception 'Too many requests; try again later'; end if;
 insert into private.wired_private_watch_requests(thread_id,requester_id) values(p_thread,actor) on conflict do nothing;
 return jsonb_build_object('status','pending');
end;$$;
-- Parsed SQL wrappers follow the existing private-schema RPC pattern.
create or replace function public.wired_create_private_watch_party(p_name text)
returns uuid language sql set search_path='' begin atomic select private.wired_create_private_watch_party(p_name); end;
create or replace function public.wired_private_watch_access(p_thread uuid,p_action text,p_requester uuid default null)
returns jsonb language sql set search_path='' begin atomic select private.wired_private_watch_access(p_thread,p_action,p_requester); end;
revoke all on function private.wired_create_private_watch_party(text),private.wired_private_watch_access(uuid,text,uuid),public.wired_create_private_watch_party(text),public.wired_private_watch_access(uuid,text,uuid) from public,anon,authenticated;
grant execute on function private.wired_create_private_watch_party(text),private.wired_private_watch_access(uuid,text,uuid),public.wired_create_private_watch_party(text),public.wired_private_watch_access(uuid,text,uuid) to authenticated;
commit;
