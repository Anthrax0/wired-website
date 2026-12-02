create table private.wired_rate_windows (
 actor_id uuid not null references public.profiles(id) on delete cascade,
 bucket text not null,
 attempts timestamptz[] not null default '{}',
 primary key (actor_id, bucket)
);

create table private.wired_community_slow_modes (
 community_id uuid primary key references public.communities(id) on delete cascade,
 interval_seconds integer not null check (interval_seconds in (5, 10, 30)),
 expires_at timestamptz not null
);

revoke all on private.wired_rate_windows, private.wired_community_slow_modes
 from public, anon, authenticated, service_role;

create function private.wired_consume_rate_window(p_actor uuid, p_bucket text, p_limit integer, p_seconds integer, p_label text)
returns void language plpgsql set search_path = '' as $$
declare
 v_attempts timestamptz[];
 v_now timestamptz;
 v_wait integer;
begin
 insert into private.wired_rate_windows(actor_id, bucket)
 values (p_actor, p_bucket) on conflict do nothing;
 select attempts into v_attempts from private.wired_rate_windows
 where actor_id=p_actor and bucket=p_bucket for update;
 v_now := clock_timestamp();
 v_attempts := array(select sent_at from unnest(v_attempts) as t(sent_at)
  where sent_at > v_now - make_interval(secs => p_seconds) order by sent_at);
 if cardinality(v_attempts) >= p_limit then
  v_wait := greatest(1, ceil(extract(epoch from v_attempts[1] + make_interval(secs => p_seconds) - v_now))::integer);
  raise sqlstate 'PT429' using message = format('%s. Try again in %s seconds.', p_label, v_wait);
 end if;
 update private.wired_rate_windows set attempts=array_append(v_attempts,v_now)
 where actor_id=p_actor and bucket=p_bucket;
end;
$$;

create function private.wired_enforce_member_rate_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_slow integer;
begin
 case tg_table_name
  when 'posts' then
   perform private.wired_consume_rate_window(new.author_id,'post',4,60,'You are posting too quickly');
  when 'messages' then
   perform private.wired_consume_rate_window(new.author_id,'message',12,10,'You are sending messages too quickly');
   select s.interval_seconds into v_slow from public.threads t
    join private.wired_community_slow_modes s on s.community_id=t.community_id
    where t.id=new.thread_id and s.expires_at>clock_timestamp();
   if found then
    perform private.wired_consume_rate_window(new.author_id,'slow:'||new.thread_id,1,v_slow,'Community slow mode is on');
   end if;
  when 'global_notifications' then
   perform private.wired_consume_rate_window(new.actor_id,'chat_invite',20,60,'You are sending chat invitations too quickly');
 end case;
 return new;
end;
$$;

create trigger wired_limit_post_bursts after insert on public.posts
for each row when (new.author_id is not null) execute function private.wired_enforce_member_rate_limits();
create trigger wired_limit_message_bursts after insert on public.messages
for each row when (new.author_id is not null) execute function private.wired_enforce_member_rate_limits();
create trigger wired_limit_chat_invitation_bursts after insert on public.global_notifications
for each row when (new.notification_type='global_chat_request' and new.request_status='pending' and new.actor_id is not null)
execute function private.wired_enforce_member_rate_limits();

create function public.community_slow_mode_status(p_community uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.can_moderate_community(p_community) then
  raise insufficient_privilege using message='You cannot manage slow mode in this community.';
 end if;
 return coalesce((select jsonb_build_object('interval_seconds',interval_seconds,'expires_at',expires_at)
  from private.wired_community_slow_modes where community_id=p_community and expires_at>now()),
  jsonb_build_object('interval_seconds',0));
end;
$$;

create function public.set_community_slow_mode(p_community uuid,p_interval_seconds integer,p_minutes integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.can_moderate_community(p_community) then
  raise insufficient_privilege using message='You cannot manage slow mode in this community.';
 end if;
 if p_interval_seconds=0 then
  delete from private.wired_community_slow_modes where community_id=p_community;
 elsif p_interval_seconds in (5,10,30) and p_minutes in (15,30,60) then
  insert into private.wired_community_slow_modes(community_id,interval_seconds,expires_at)
  values (p_community,p_interval_seconds,clock_timestamp()+make_interval(mins => p_minutes))
  on conflict (community_id) do update set interval_seconds=excluded.interval_seconds,expires_at=excluded.expires_at;
 else
  raise invalid_parameter_value using message='Choose a supported slow mode interval and duration.';
 end if;
 return public.community_slow_mode_status(p_community);
end;
$$;

create function public.chat_slow_mode_status(p_thread uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
 select coalesce((
  select jsonb_build_object(
   'interval_seconds',s.interval_seconds,
   'active_seconds',greatest(0,ceil(extract(epoch from s.expires_at-now()))),
   'remaining_seconds',case when w.attempts[1] is null then 0 else greatest(0,ceil(extract(epoch from
    least(s.expires_at,w.attempts[1]+make_interval(secs => s.interval_seconds))-now()))) end
  )
  from public.threads t
  join private.wired_community_slow_modes s on s.community_id=t.community_id and s.expires_at>now()
  left join private.wired_rate_windows w on w.actor_id=(select auth.uid()) and w.bucket='slow:'||t.id
  where t.id=p_thread and public.is_thread_member(t.id)
   and private.wired_active_community_member(t.community_id,(select auth.uid()))
 ), jsonb_build_object('interval_seconds',0,'active_seconds',0,'remaining_seconds',0));
$$;

revoke all on function private.wired_consume_rate_window(uuid,text,integer,integer,text),
 private.wired_enforce_member_rate_limits() from public, anon, authenticated, service_role;
revoke all on function public.community_slow_mode_status(uuid), public.set_community_slow_mode(uuid,integer,integer),
 public.chat_slow_mode_status(uuid) from public, anon, authenticated, service_role;
grant execute on function public.community_slow_mode_status(uuid), public.set_community_slow_mode(uuid,integer,integer),
 public.chat_slow_mode_status(uuid) to authenticated;
