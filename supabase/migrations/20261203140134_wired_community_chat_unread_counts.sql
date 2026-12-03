create table public.wired_community_chat_reads (
 user_id uuid not null references auth.users(id) on delete cascade,
 thread_id uuid not null references public.threads(id) on delete cascade,
 last_message_id bigint not null,
 primary key (user_id, thread_id)
);
alter table public.wired_community_chat_reads enable row level security;
revoke all on public.wired_community_chat_reads from public, anon, authenticated;
grant select, insert, update on public.wired_community_chat_reads to authenticated;
create policy own_community_chat_reads on public.wired_community_chat_reads
 for all to authenticated using (user_id = (select auth.uid()))
 with check (user_id = (select auth.uid()) and exists (
  select 1 from public.thread_members tm join public.threads t on t.id = tm.thread_id
  where tm.thread_id = wired_community_chat_reads.thread_id and tm.user_id = (select auth.uid())
   and tm.hidden_at is null and t.community_id is not null
 ));

create function public.wired_community_chat_unread_counts()
returns table (thread_id uuid, community_id uuid, unread_count bigint)
language sql stable security invoker set search_path = ''
as $$
 select t.id, t.community_id, count(*)
 from public.thread_members tm
 join public.threads t on t.id = tm.thread_id
 left join public.wired_community_chat_reads r on r.thread_id = t.id and r.user_id = tm.user_id
 join public.messages m on m.thread_id = t.id and m.id > coalesce(r.last_message_id, 0)
 where tm.user_id = (select auth.uid()) and tm.hidden_at is null and t.community_id is not null
   and m.author_id <> tm.user_id and m.unsent_at is null
 group by t.id, t.community_id
$$;
revoke execute on function public.wired_community_chat_unread_counts() from public, anon;
grant execute on function public.wired_community_chat_unread_counts() to authenticated;

create function public.wired_mark_community_chat_read(p_thread_id uuid, p_message_id bigint)
returns void
language sql security invoker set search_path = ''
as $$
 insert into public.wired_community_chat_reads (user_id, thread_id, last_message_id)
 select (select auth.uid()), m.thread_id, m.id
 from public.messages m
 where m.thread_id = p_thread_id and m.id = p_message_id
 on conflict (user_id, thread_id) do update
 set last_message_id = greatest(wired_community_chat_reads.last_message_id, excluded.last_message_id)
$$;
revoke execute on function public.wired_mark_community_chat_read(uuid,bigint) from public, anon;
grant execute on function public.wired_mark_community_chat_read(uuid,bigint) to authenticated;
