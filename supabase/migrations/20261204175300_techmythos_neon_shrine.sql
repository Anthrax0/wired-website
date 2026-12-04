do $$
declare room uuid; summary text;
begin
 select t.id,t.public_chat_description into strict room,summary
 from public.threads t join public.communities c on c.id=t.community_id
 join public.profiles p on p.id=c.owner_id and p.id=t.created_by
 where c.name='TechMythos' and p.username='Rune' and t.kind='community'
   and t.public_chat_name='TechMythos Lounge' and c.visibility='public'
 for update of t;
 insert into public.chat_room_appearance as a(thread_id,cover_path,description)
 values(room,'bundled/techmythos-neon-shrine',coalesce(summary,''))
 on conflict(thread_id) do update set cover_path=excluded.cover_path where a.cover_path is null;
 if not found then raise exception 'The room already has a cover.'; end if;
 update public.threads set public_chat_name='The Neon Shrine' where id=room;
end
$$;
