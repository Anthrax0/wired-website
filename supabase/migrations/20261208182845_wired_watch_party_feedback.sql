create table private.wired_watch_feedback (
 thread_id uuid not null references public.threads(id) on delete cascade,
 provider text not null check(provider in ('youtube','hyperbeam')),
 member_id uuid not null references public.profiles(id) on delete cascade,
 session_id uuid not null,
 seen_at timestamptz not null,
 vote boolean not null default false,
 reaction text check(reaction in ('❤️','😂','🔥','😱','👏','😢')),
 reaction_id uuid,
 reaction_at timestamptz,
 primary key(thread_id,provider,member_id)
);
alter table private.wired_watch_feedback enable row level security;
revoke all on private.wired_watch_feedback from public,anon,authenticated;
create function private.wired_watch_feedback_action(tid uuid, provider_name text, expected_session uuid, action_name text, emoji text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 active_session uuid;
 ts timestamptz := clock_timestamp();
 feedback private.wired_watch_feedback%rowtype;
 result jsonb;
begin
 if actor is null or action_name not in ('poll','react','vote') or not private.wired_watch_party_access(tid,actor) then return null; end if;
 if provider_name='youtube' then
  select p.current_item into active_session from public.wired_watch_parties p
  where p.thread_id=tid and private.wired_watch_party_continues(tid,p.host_id,p.cohosts);
 elsif provider_name='hyperbeam' and action_name<>'vote' then
  select r.session_id into active_session from private.wired_hyperbeam_rooms r
  where r.thread_id=tid and r.setup_private is false and r.expires_at>ts and r.embed_url is not null
  and private.wired_watch_party_continues(tid,r.host_id,r.cohosts);
 end if;
 if active_session is null or active_session is distinct from expected_session then return null; end if;
 if action_name='react' and (emoji is null or emoji not in ('❤️','😂','🔥','😱','👏','😢')) then return null; end if;
 insert into private.wired_watch_feedback(thread_id,provider,member_id,session_id,seen_at)
 values(tid,provider_name,actor,active_session,ts)
 on conflict(thread_id,provider,member_id) do update set
  seen_at=excluded.seen_at,
  vote=case when wired_watch_feedback.session_id=excluded.session_id and wired_watch_feedback.seen_at>ts-interval '30 seconds' then wired_watch_feedback.vote else false end,
  reaction=case when wired_watch_feedback.session_id=excluded.session_id then wired_watch_feedback.reaction end,
  reaction_id=case when wired_watch_feedback.session_id=excluded.session_id then wired_watch_feedback.reaction_id end,
  reaction_at=case when wired_watch_feedback.session_id=excluded.session_id then wired_watch_feedback.reaction_at end,
  session_id=excluded.session_id
 returning * into feedback;
 if action_name='react' and (feedback.reaction_at is null or feedback.reaction_at<=ts-interval '2 seconds') then
  update private.wired_watch_feedback set reaction=emoji,reaction_id=gen_random_uuid(),reaction_at=ts
   where thread_id=tid and provider=provider_name and member_id=actor and session_id=active_session;
 elsif action_name='vote' and provider_name='youtube' then
  update private.wired_watch_feedback set vote=true
   where thread_id=tid and provider=provider_name and member_id=actor and session_id=active_session;
 end if;
 select jsonb_build_object('session',active_session,
  'votes',count(*) filter(where f.vote),
  'viewers',count(*),
  'voted',coalesce(bool_or(f.vote and f.member_id=actor),false),
  'reactions',coalesce(jsonb_agg(jsonb_build_object('id',f.reaction_id,'emoji',f.reaction) order by f.reaction_at)
    filter(where f.reaction_at>ts-interval '7 seconds'),'[]'::jsonb))
 into result from private.wired_watch_feedback f
 where f.thread_id=tid and f.provider=provider_name and f.session_id=active_session
 and f.seen_at>ts-interval '30 seconds' and private.wired_watch_party_access(tid,f.member_id);
 return result;
end;
$$;
revoke all on function private.wired_watch_feedback_action(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function private.wired_watch_feedback_action(uuid,text,uuid,text,text) to authenticated;
create function public.wired_watch_feedback_action(tid uuid, provider_name text, expected_session uuid, action_name text, emoji text default null)
returns jsonb language sql security invoker set search_path=''
begin atomic select private.wired_watch_feedback_action(tid,provider_name,expected_session,action_name,emoji); end;
revoke all on function public.wired_watch_feedback_action(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wired_watch_feedback_action(uuid,text,uuid,text,text) to authenticated;