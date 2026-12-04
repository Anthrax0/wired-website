create table public.chat_room_appearance (
 thread_id uuid primary key references public.threads(id) on delete cascade,
 cover_path text,
 background_path text,
 description text not null default '' check (char_length(description)<=300)
);
alter table public.chat_room_appearance enable row level security;
revoke all on public.chat_room_appearance from public, anon, authenticated;
grant select on public.chat_room_appearance to authenticated;

create function public.can_view_chat_room_appearance(p_thread_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select exists (
  select 1 from public.threads t
  where t.id=p_thread_id and t.kind in ('group','community')
    and public.is_thread_member(t.id)
    and (t.community_id is null or private.wired_active_community_member(t.community_id,auth.uid()))
 );
$$;
create function public.can_manage_chat_room_appearance(p_thread_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select public.can_view_chat_room_appearance(p_thread_id) and exists (
  select 1 from public.threads t
  where t.id=p_thread_id and not t.direct_archived and (
   (t.kind='group' and t.created_by=auth.uid())
   or (t.kind='community' and exists (
    select 1 from public.community_members m where m.community_id=t.community_id
      and m.user_id=auth.uid() and m.role in ('owner','mod')
   ))
  )
 );
$$;
revoke all on function public.can_view_chat_room_appearance(uuid),public.can_manage_chat_room_appearance(uuid) from public,anon,authenticated;
grant execute on function public.can_view_chat_room_appearance(uuid),public.can_manage_chat_room_appearance(uuid) to authenticated;

create policy "Members read room appearance" on public.chat_room_appearance
 for select to authenticated using (public.can_view_chat_room_appearance(thread_id));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('chat-room-art','chat-room-art',false,10485760,array['image/jpeg','image/png','image/webp','image/gif']);
create policy "Room members read published room art" on storage.objects
 for select to authenticated using (
 bucket_id='chat-room-art' and exists (
  select 1 from public.chat_room_appearance a where
  (a.thread_id::text=(storage.foldername(objects.name))[1]) and
  (objects.name=a.cover_path or objects.name=a.background_path)
 )
);
create policy "Room managers upload room artwork" on storage.objects
 for insert to authenticated with check (
 bucket_id='chat-room-art'
 and (storage.foldername(name))[2]=(select auth.uid())::text
 and case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
  then public.can_manage_chat_room_appearance(((storage.foldername(name))[1])::uuid) else false end
);

create function public.set_chat_room_appearance(
 p_thread_id uuid,p_description text,p_cover_path text,p_background_path text,
 p_change_cover boolean,p_change_background boolean
)
returns void language plpgsql security definer set search_path = '' as $$
declare upload_path text;
begin
 if not public.can_manage_chat_room_appearance(p_thread_id) then
  raise exception 'You cannot change this room’s appearance.' using errcode='42501';
 end if;
 foreach upload_path in array array[
  case when p_change_cover then p_cover_path end,
  case when p_change_background then p_background_path end
 ] loop
  if upload_path is not null and not exists (
   select 1 from storage.objects o
   where o.bucket_id='chat-room-art' and o.name=upload_path and o.owner_id=auth.uid()::text
    and (storage.foldername(o.name))[1]=p_thread_id::text
    and (storage.foldername(o.name))[2]=auth.uid()::text
  ) then raise exception 'Upload the image to this room first.' using errcode='42501'; end if;
 end loop;
 insert into public.chat_room_appearance as a(thread_id,description,cover_path,background_path)
 values (p_thread_id,coalesce(pg_catalog.btrim(p_description),''),case when p_change_cover then p_cover_path end,
   case when p_change_background then p_background_path end)
 on conflict(thread_id) do update set
  description=case when p_description is null then a.description else excluded.description end,
  cover_path=case when p_change_cover then excluded.cover_path else a.cover_path end,
  background_path=case when p_change_background then excluded.background_path else a.background_path end;
end;
$$;
revoke all on function public.set_chat_room_appearance(uuid,text,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.set_chat_room_appearance(uuid,text,text,text,boolean,boolean) to authenticated;
