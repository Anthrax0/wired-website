# Universal message search — database candidate

Related: #154. This is a review candidate, **not an applied migration**. The live schema and existing SELECT policies were inspected. The SELECT was accepted by PostgreSQL EXPLAIN without retrieving any message contents. Do not deploy until the authenticated test matrix below passes and the query plan is tested on representative data.

```sql
create function public.wired_search_my_messages(p_keyword text, p_before bigint default null)
returns table(id bigint, thread_id uuid, community_id uuid, username text, thread_title text, created_at timestamptz, preview text)
language sql stable security invoker set search_path = ''
as $$
with input as (
 select (select auth.uid()) as viewer, lower(btrim(p_keyword)) as term, p_before as before_id
)
select m.id, m.thread_id, t.community_id, coalesce(p.username,'Member') as username,
 coalesce(nullif(t.room_name,''),nullif(t.public_chat_name,''),case when t.direct_member_low=i.viewer then peer.username when t.direct_member_high=i.viewer then peer.username end,'Conversation') as thread_title,
 m.created_at, substring(m.body from greatest(strpos(lower(m.body),i.term)-42,1) for 150) as preview
from input i
join public.thread_members tm on tm.user_id=i.viewer and tm.hidden_at is null
join public.threads t on t.id=tm.thread_id
join public.messages m on m.thread_id=t.id
left join public.profiles p on p.id=m.author_id
left join public.profiles peer on peer.id=case when t.direct_member_low=i.viewer then t.direct_member_high when t.direct_member_high=i.viewer then t.direct_member_low end
where i.viewer is not null and char_length(i.term) between 2 and 100
and public.is_thread_member(t.id)
and (t.community_id is null or (public.is_community_member(t.community_id) and not exists(select 1 from public.community_bans b where b.community_id=t.community_id and b.user_id=i.viewer and (b.expires_at is null or b.expires_at>now()))))
and (t.direct_member_low is null or public.wired_can_interact_with(t.direct_member_low))
and (t.direct_member_high is null or public.wired_can_interact_with(t.direct_member_high))
and m.unsent_at is null and public.wired_can_interact_with(m.author_id)
and (i.before_id is null or m.id<i.before_id)
and strpos(lower(m.body),i.term)>0
order by m.id desc limit 26
$$;
revoke all on function public.wired_search_my_messages(text,bigint) from public,anon,authenticated;
grant execute on function public.wired_search_my_messages(text,bigint) to authenticated;
```

## Verification gate

- In isolated test data, verify two authenticated accounts see only their own current, visible threads; test an unauthenticated request and a third nonmember.
- Verify a hidden thread, a departed or banned community member, a blocked author, a blocked direct peer, and an unsent message never appear. Verify restrictions remain effective after an earlier search and before opening a result.
- Check community owner membership behavior, group conversations, direct archives, display names and thread labels against actual route semantics.
- Check empty, one-character, maximum length, wildcard-as-literal, case-insensitive queries and 26-row sentinel pagination (display 25; next cursor is last displayed id).
- EXPLAIN under authenticated role and representative volume; check existing message thread index, membership lookup, query latency and whether a text index is warranted. The initial EXPLAIN is not a performance benchmark.
- Generate the actual migration with Supabase CLI in a staging checkout. Do not grant new table privileges or change RLS.
- UI: Messages category only after backend available; use existing dialog, debounce and stale-request guard, escaped snippet, timestamp, conversation label, load more; on click refresh membership and route through openInboxThread, then jumpToChatReply on the verified current log. Recheck access and fail gracefully on deletion or revocation. Test on iPhone and desktop, and preserve in-thread search.
