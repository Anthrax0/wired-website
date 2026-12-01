create function public.wired_search_thread_messages(
 p_thread_id uuid, p_keyword text, p_before bigint default null
)
returns table(id bigint, username text, created_at timestamptz, preview text)
language sql stable security invoker set search_path=''
as $$
 select m.id, coalesce(p.username,'Member'), m.created_at,
   substring(m.body from greatest(strpos(lower(m.body),lower(btrim(p_keyword)))-42,1) for 150)
 from public.messages m
 left join public.profiles p on p.id=m.author_id
 where m.thread_id=p_thread_id and public.is_thread_member(p_thread_id)
   and m.unsent_at is null and public.wired_can_interact_with(m.author_id)
   and char_length(btrim(p_keyword)) between 1 and 100
   and (p_before is null or m.id<p_before)
   and strpos(lower(m.body),lower(btrim(p_keyword)))>0
 order by m.id desc
 limit 26
$$;
revoke all on function public.wired_search_thread_messages(uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.wired_search_thread_messages(uuid,text,bigint) to authenticated;
