alter table public.threads add column room_name text,
 add column room_listed boolean not null default false,
 add constraint named_chat_room_kind check (
  (room_name is null and not room_listed) or
  (kind='group' and room_name is not null and char_length(room_name) between 1 and 80)
 );
create index threads_room_listing_idx on public.threads(community_id,created_at desc,id desc)
 where room_listed;

create function private.can_discover_member_chat_room(p_scope uuid,p_creator uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select auth.uid() is not null and public.wired_can_interact_with(p_creator)
 and (p_scope is null or private.wired_active_community_member(p_scope,auth.uid()));
$$;
revoke all on function private.can_discover_member_chat_room(uuid,uuid) from public,anon,authenticated;

create function public.list_member_chat_rooms(p_scope uuid,p_offset integer default 0)
returns table(id uuid,room_name text,description text,cover_path text)
language sql stable security definer set search_path=''
as $$
 select t.id,t.room_name,a.description,a.cover_path
 from public.threads t left join public.chat_room_appearance a on a.thread_id=t.id
 where t.room_listed and t.community_id is not distinct from p_scope
   and private.can_discover_member_chat_room(t.community_id,t.created_by)
 order by t.created_at desc,t.id desc
 limit 21 offset greatest(0,coalesce(p_offset,0));
$$;

create function public.can_read_listed_room_cover(p_path text)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists (
  select 1 from public.chat_room_appearance a join public.threads t on t.id=a.thread_id
  where t.room_listed and a.cover_path=p_path
    and private.can_discover_member_chat_room(t.community_id,t.created_by)
 );
$$;
create policy "Eligible members read listed room covers" on storage.objects
 for select to authenticated using (bucket_id='chat-room-art' and public.can_read_listed_room_cover(name));

create function public.create_member_chat_room(p_scope uuid,p_name text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare actor uuid := auth.uid(); room uuid; clean_name text := pg_catalog.btrim(coalesce(p_name,''));
begin
 if actor is null or (p_scope is not null and not private.wired_active_community_member(p_scope,actor)) then
  raise exception 'You cannot create a room here.' using errcode='42501';
 end if;
 if pg_catalog.length(clean_name) not between 1 and 80 then raise exception 'Enter a room name up to 80 characters.'; end if;
 insert into public.threads(kind,community_id,created_by,room_name,room_listed)
 values('group',p_scope,actor,clean_name,true) returning id into room;
 insert into public.thread_members(thread_id,user_id,added_by) values(room,actor,actor);
 return room;
end;
$$;

create function public.join_member_chat_room(p_thread_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare actor uuid := auth.uid(); room public.threads%rowtype;
begin
 select * into room from public.threads where id=p_thread_id and room_listed for update;
 if not found or not private.can_discover_member_chat_room(room.community_id,room.created_by) then
  raise exception 'This room is unavailable.' using errcode='42501';
 end if;
 if not exists (select 1 from public.thread_members m where m.thread_id=p_thread_id and m.user_id=actor)
  and (select count(*) from public.thread_members m where m.thread_id=p_thread_id)>=999 then
  raise exception 'This room is full.';
 end if;
 insert into public.thread_members(thread_id,user_id,added_by) values(p_thread_id,actor,actor)
 on conflict(thread_id,user_id) do update set hidden_at=null;
 return p_thread_id;
end;
$$;

create function public.set_member_chat_room_listing(p_thread_id uuid,p_name text,p_listed boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare clean_name text := pg_catalog.btrim(coalesce(p_name,''));
begin
 if pg_catalog.length(clean_name) not between 1 and 80 then raise exception 'Enter a room name up to 80 characters.'; end if;
 update public.threads set room_name=clean_name,room_listed=coalesce(p_listed,false)
 where id=p_thread_id and room_name is not null and created_by=auth.uid()
   and public.can_manage_chat_room_appearance(id);
 if not found then raise exception 'You cannot manage this room.' using errcode='42501'; end if;
end;
$$;
revoke all on function public.list_member_chat_rooms(uuid,integer),public.can_read_listed_room_cover(text),public.create_member_chat_room(uuid,text),public.join_member_chat_room(uuid),public.set_member_chat_room_listing(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.list_member_chat_rooms(uuid,integer),public.can_read_listed_room_cover(text),public.create_member_chat_room(uuid,text),public.join_member_chat_room(uuid),public.set_member_chat_room_listing(uuid,text,boolean) to authenticated;
