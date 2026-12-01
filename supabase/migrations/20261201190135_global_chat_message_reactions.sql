create table public.message_reactions (
  message_id bigint references public.messages(id) on delete cascade,
  user_id uuid default auth.uid() references public.profiles(id) on delete cascade,
  reaction text check (reaction in ('like','love','laugh','wow','support')),
  primary key (message_id,user_id,reaction)
);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from public, anon, authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id,reaction) on public.message_reactions to authenticated;

create policy "Active global chat members read reactions" on public.message_reactions
for select to authenticated using (
  public.wired_can_interact_with(user_id) and exists (
    select 1 from public.messages m
    join public.threads t on t.id=m.thread_id
    join public.thread_members tm on tm.thread_id=t.id and tm.user_id=(select auth.uid())
    where m.id=message_id and m.unsent_at is null and tm.hidden_at is null
      and t.community_id is null and t.kind in ('dm','group') and not coalesce(t.direct_archived,false)
      and public.wired_can_interact_with(m.author_id)
      and (t.kind <> 'dm' or public.wired_can_interact_with(
        case when t.direct_member_low=(select auth.uid()) then t.direct_member_high else t.direct_member_low end
      ))
  )
);
create policy "Active global chat members add their reactions" on public.message_reactions
for insert to authenticated with check (
  user_id=(select auth.uid()) and exists (
    select 1 from public.messages m
    join public.threads t on t.id=m.thread_id
    join public.thread_members tm on tm.thread_id=t.id and tm.user_id=(select auth.uid())
    where m.id=message_id and m.unsent_at is null and tm.hidden_at is null
      and t.community_id is null and t.kind in ('dm','group') and not coalesce(t.direct_archived,false)
      and public.wired_can_interact_with(m.author_id)
      and (t.kind <> 'dm' or public.wired_can_interact_with(
        case when t.direct_member_low=(select auth.uid()) then t.direct_member_high else t.direct_member_low end
      ))
  )
);
create policy "Members remove their reactions" on public.message_reactions
for delete to authenticated using (user_id=(select auth.uid()));

create function public.wired_message_reaction_counts(p_message_ids bigint[])
returns table(message_id bigint,reaction text,total bigint,mine boolean)
language sql stable security invoker set search_path=''
as $$
  select r.message_id,r.reaction,count(*),bool_or(r.user_id=(select auth.uid()))
  from public.message_reactions r
  where r.message_id=any(p_message_ids)
  group by r.message_id,r.reaction
$$;
revoke all on function public.wired_message_reaction_counts(bigint[]) from public, anon, authenticated;
grant execute on function public.wired_message_reaction_counts(bigint[]) to authenticated;
