create table private.wired_theater_rooms (thread_id uuid primary key references public.threads(id) on delete cascade,genre text not null check(genre in ('movies','horror','anime','comedy','tv','music','anything')));
alter table private.wired_theater_rooms enable row level security;
revoke all on private.wired_theater_rooms from public,anon,authenticated;
CREATE OR REPLACE FUNCTION private.wired_create_theater(p_genre text, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare room uuid;
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_genre is null or p_genre not in ('movies','horror','anime','comedy','tv','music','anything') then raise exception 'Invalid theater category'; end if;
 room:=public.create_member_chat_room(null,p_name);
 insert into private.wired_theater_rooms(thread_id,genre) values(room,p_genre);
 return room;
end; $function$;
revoke all on function private.wired_create_theater(text,text) from public,anon,authenticated;
grant execute on function private.wired_create_theater(text,text) to authenticated;
CREATE OR REPLACE FUNCTION private.wired_theater_directory(p_genre text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.live_count desc,x.room_name,x.thread_id),'[]'::jsonb)
 from (
  select t.id as thread_id,t.room_name,
   count(l.provider)::integer as live_count,
   coalesce(jsonb_agg(l.provider) filter(where l.provider is not null),'[]'::jsonb) as providers
  from private.wired_theater_rooms g join public.threads t on t.id=g.thread_id
  left join lateral (
   select 'youtube'::text as provider from public.wired_watch_parties w
   where w.thread_id=t.id and w.current_item is not null and w.video_id is not null
   and public.wired_can_interact_with(w.host_id)
   and exists(select 1 from public.thread_members m where m.thread_id=t.id and m.user_id=w.host_id and m.hidden_at is null)
   and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=w.host_id) or (b.blocker_id=w.host_id and b.blocked_id=auth.uid()))
   and exists(select 1 from private.wired_member_xp xp where xp.source='watch' and xp.watch_key='youtube:'||t.id::text and xp.watch_seen>=statement_timestamp()-interval '50 seconds')
   union all
   select 'hyperbeam' from private.wired_hyperbeam_rooms h
   where h.thread_id=t.id and h.setup_private is false and h.expires_at>statement_timestamp() and h.embed_url is not null
   and public.wired_can_interact_with(h.host_id)
   and exists(select 1 from public.thread_members m where m.thread_id=t.id and m.user_id=h.host_id and m.hidden_at is null)
   and not exists(select 1 from public.blocks b where (b.blocker_id=auth.uid() and b.blocked_id=h.host_id) or (b.blocker_id=h.host_id and b.blocked_id=auth.uid()))
   and exists(select 1 from private.wired_member_xp xp where xp.source='watch' and xp.watch_key='hyperbeam:'||h.session_id::text and xp.watch_seen>=statement_timestamp()-interval '50 seconds')
  ) l on true
  where auth.uid() is not null and g.genre=p_genre and t.kind='group' and t.community_id is null and t.room_listed and t.room_name is not null and not coalesce(t.direct_archived,false)
  and private.can_discover_member_chat_room(null,t.created_by) and not wired_profile_moderation.public_room_restricted(t.id,'hidden')
  group by t.id,t.room_name order by count(l.provider) desc,t.room_name,t.id limit 50
 ) x; $function$;
revoke all on function private.wired_theater_directory(text) from public,anon,authenticated;
grant execute on function private.wired_theater_directory(text) to authenticated;
CREATE OR REPLACE FUNCTION public.wired_create_theater(p_genre text, p_name text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
BEGIN ATOMIC
 SELECT private.wired_create_theater(p_genre, p_name) AS wired_create_theater;
END;
revoke all on function public.wired_create_theater(text,text) from public,anon,authenticated;
grant execute on function public.wired_create_theater(text,text) to authenticated;
CREATE OR REPLACE FUNCTION public.wired_theater_directory(p_genre text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
BEGIN ATOMIC
 SELECT private.wired_theater_directory(p_genre) AS wired_theater_directory;
END;
revoke all on function public.wired_theater_directory(text) from public,anon,authenticated;
grant execute on function public.wired_theater_directory(text) to authenticated;
