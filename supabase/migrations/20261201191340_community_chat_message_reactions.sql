create function private.wired_can_react_in_community(p_community_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and private.wired_active_community_member(p_community_id, auth.uid())
$$;
revoke all on function private.wired_can_react_in_community(uuid) from public, anon, authenticated;
grant execute on function private.wired_can_react_in_community(uuid) to authenticated;

alter policy "Active global chat members read reactions" on public.message_reactions
using (
  public.wired_can_interact_with(user_id) and exists (
    select 1 from public.messages m
    join public.threads t on t.id=m.thread_id
    join public.thread_members tm on tm.thread_id=t.id and tm.user_id=(select auth.uid())
    where m.id=message_reactions.message_id and m.unsent_at is null and tm.hidden_at is null
      and not coalesce(t.direct_archived,false)
      and (
        (t.community_id is null and t.kind in ('dm','group'))
        or (t.community_id is not null and t.kind in ('community','dm','group')
          and private.wired_can_react_in_community(t.community_id))
      )
      and public.wired_can_interact_with(m.author_id)
      and (t.kind <> 'dm' or public.wired_can_interact_with(
        case when t.direct_member_low=(select auth.uid()) then t.direct_member_high else t.direct_member_low end
      ))
  )
);
alter policy "Active global chat members read reactions" on public.message_reactions
  rename to "Active chat members read reactions";

alter policy "Active global chat members add their reactions" on public.message_reactions
with check (
  user_id=(select auth.uid()) and exists (
    select 1 from public.messages m
    join public.threads t on t.id=m.thread_id
    join public.thread_members tm on tm.thread_id=t.id and tm.user_id=(select auth.uid())
    where m.id=message_reactions.message_id and m.unsent_at is null and tm.hidden_at is null
      and not coalesce(t.direct_archived,false)
      and (
        (t.community_id is null and t.kind in ('dm','group'))
        or (t.community_id is not null and t.kind in ('community','dm','group')
          and private.wired_can_react_in_community(t.community_id))
      )
      and public.wired_can_interact_with(m.author_id)
      and (t.kind <> 'dm' or public.wired_can_interact_with(
        case when t.direct_member_low=(select auth.uid()) then t.direct_member_high else t.direct_member_low end
      ))
  )
);
alter policy "Active global chat members add their reactions" on public.message_reactions
  rename to "Active chat members add their reactions";
