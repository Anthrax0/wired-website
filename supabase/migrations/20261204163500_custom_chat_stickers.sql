insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('chat-stickers','chat-stickers',false,2097152,array['image/jpeg','image/png','image/webp','image/gif']);

create policy "Members read their own custom stickers" on storage.objects
 for select to authenticated using (
  bucket_id='chat-stickers' and (storage.foldername(name))[1]=(select auth.uid())::text
 );
create policy "Members upload their own custom stickers" on storage.objects
 for insert to authenticated with check (
  bucket_id='chat-stickers' and (storage.foldername(name))[1]=(select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
 );
create policy "Members delete their own custom stickers" on storage.objects
 for delete to authenticated using (
  bucket_id='chat-stickers' and (storage.foldername(name))[1]=(select auth.uid())::text
 );

create function public.send_my_chat_sticker(p_thread_id uuid,p_path text)
returns public.messages language plpgsql security definer set search_path = ''
as $$
declare
 sender uuid := auth.uid();
 sent public.messages;
begin
 if sender is null or not public.is_thread_member(p_thread_id) then
  raise exception 'You do not have access to this chat.' using errcode='42501';
 end if;
 if p_path is null or (storage.foldername(p_path))[1] is distinct from p_thread_id::text
    or (storage.foldername(p_path))[2] is distinct from sender::text
    or not exists (
     select 1 from storage.objects
     where bucket_id='chat-images' and name=p_path and owner_id=sender::text
       and (metadata->>'size')::bigint between 1 and 2097152
    ) then
  raise exception 'Upload your sticker before sending it.' using errcode='42501';
 end if;
 insert into public.messages(thread_id,author_id,body,image_path)
 values (p_thread_id,sender,'Custom sticker',p_path)
 on conflict (image_path) where image_path is not null do nothing returning * into sent;
 if sent.id is null then
  select * into sent from public.messages where image_path=p_path and author_id=sender and body='Custom sticker';
 end if;
 return sent;
end;
$$;
revoke all on function public.send_my_chat_sticker(uuid,text) from public,anon,authenticated;
grant execute on function public.send_my_chat_sticker(uuid,text) to authenticated;
