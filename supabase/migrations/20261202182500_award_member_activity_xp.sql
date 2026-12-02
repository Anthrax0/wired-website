create table private.wired_member_xp (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('chat', 'watch')),
  total_xp bigint not null default 0,
  earned_today integer not null default 0,
  last_award timestamptz,
  watch_key text,
  watch_started timestamptz,
  watch_seen timestamptz,
  primary key (user_id, source)
);
alter table private.wired_member_xp enable row level security;
revoke all on private.wired_member_xp from public, anon, authenticated;

create function private.wired_award_chat_xp()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  awarded_at timestamptz := clock_timestamp();
  award_day date := (awarded_at at time zone 'UTC')::date;
begin
  if new.author_id is null or new.unsent_at is not null
     or (coalesce(btrim(new.body), '') = '' and new.image_path is null and new.voice_path is null)
     or coalesce(new.body, '') in ('WIRED Watch Party invitation', 'WIRED shared browser invitation')
     or right(coalesce(new.body, ''), 19) = ' has left the chat.'
     or not exists (
       select 1 from public.thread_members m join public.threads t on t.id = m.thread_id
       where t.id = new.thread_id and m.user_id = new.author_id and m.hidden_at is null
         and not t.direct_archived
         and (t.community_id is null or private.wired_active_community_member(t.community_id, new.author_id))
     ) then
    return new;
  end if;

  insert into private.wired_member_xp as xp (user_id, source, total_xp, earned_today, last_award)
  values (new.author_id, 'chat', 1, 1, awarded_at)
  on conflict (user_id, source) do update
  set total_xp = xp.total_xp + 1,
      earned_today = case when (xp.last_award at time zone 'UTC')::date = award_day
                          then xp.earned_today + 1 else 1 end,
      last_award = awarded_at
  where xp.last_award <= awarded_at - interval '30 seconds'
    and ((xp.last_award at time zone 'UTC')::date <> award_day or xp.earned_today < 60);
  return new;
end;
$$;
revoke all on function private.wired_award_chat_xp() from public, anon, authenticated;
create trigger wired_award_chat_xp after insert on public.messages
for each row execute function private.wired_award_chat_xp();

create function public.wired_watch_activity(tid uuid, provider text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  activity_key text;
  xp private.wired_member_xp%rowtype;
  seen_at timestamptz;
  earned integer;
begin
  if actor is null then return 0; end if;
  if provider = 'youtube' then
    select 'youtube:' || p.thread_id into activity_key
    from public.wired_watch_parties p
    where p.thread_id = tid and p.playing and p.current_item is not null
      and private.wired_watch_party_continues(tid, p.host_id, p.cohosts);
  elsif provider = 'hyperbeam' then
    select 'hyperbeam:' || r.session_id into activity_key
    from private.wired_hyperbeam_rooms r
    where r.thread_id = tid and r.expires_at > clock_timestamp() and r.embed_url is not null
      and private.wired_watch_party_continues(tid, r.host_id, r.cohosts);
  end if;
  if activity_key is null then return 0; end if;

  insert into private.wired_member_xp (user_id, source) values (actor, 'watch')
  on conflict (user_id, source) do nothing;
  select * into xp from private.wired_member_xp
  where user_id = actor and source = 'watch' for update;
  seen_at := clock_timestamp();
  if xp.watch_seen is null or xp.watch_seen < seen_at - interval '50 seconds'
     or xp.watch_key is distinct from activity_key then
    update private.wired_member_xp set watch_key = activity_key, watch_seen = seen_at, watch_started = seen_at
    where user_id = actor and source = 'watch';
    return 0;
  end if;
  if xp.watch_seen > seen_at - interval '15 seconds' then return 0; end if;

  earned := case when (xp.last_award at time zone 'UTC')::date = (seen_at at time zone 'UTC')::date
                 then xp.earned_today else 0 end;
  if xp.watch_started <= seen_at - interval '5 minutes' and earned < 60 then
    update private.wired_member_xp
    set total_xp = total_xp + 5, earned_today = earned + 5, last_award = seen_at,
        watch_seen = seen_at, watch_started = seen_at
    where user_id = actor and source = 'watch';
    return 5;
  end if;
  update private.wired_member_xp set watch_seen = seen_at where user_id = actor and source = 'watch';
  return 0;
end;
$$;

create function public.wired_my_activity_xp()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'chat', coalesce(sum(total_xp) filter (where source = 'chat'), 0),
    'watch', coalesce(sum(total_xp) filter (where source = 'watch'), 0)
  )
  from private.wired_member_xp where user_id = auth.uid();
$$;
revoke all on function public.wired_watch_activity(uuid, text), public.wired_my_activity_xp() from public, anon, authenticated;
grant execute on function public.wired_watch_activity(uuid, text), public.wired_my_activity_xp() to authenticated;
