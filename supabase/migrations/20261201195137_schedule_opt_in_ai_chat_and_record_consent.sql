create table private.wired_bot_ai_chat_preferences (
 thread_id uuid references public.threads(id) on delete cascade,
 user_id uuid references public.profiles(id) on delete cascade,
 message_id bigint not null,
 enabled boolean not null,
 primary key(thread_id,user_id)
);
revoke all on private.wired_bot_ai_chat_preferences from public,anon,authenticated,service_role;
create function private.wired_record_ai_chat_preference()
returns trigger language plpgsql security definer set search_path=''
as $$
declare command text := lower(btrim(new.body));
begin
 if command not in ('/ai on','/ai off') or command is null or new.unsent_at is not null then return new; end if;
 if exists (
  select 1 from public.threads t join public.profiles bot
   on bot.id=case when t.direct_member_low=new.author_id then t.direct_member_high else t.direct_member_low end
  join public.profiles human on human.id=new.author_id and not human.is_test_bot
  where t.id=new.thread_id and t.kind='dm' and t.community_id is null and not t.direct_archived
   and new.author_id in (t.direct_member_low,t.direct_member_high) and bot.is_test_bot
 ) then
  insert into private.wired_bot_ai_chat_preferences(thread_id,user_id,message_id,enabled)
  values(new.thread_id,new.author_id,new.id,command='/ai on')
  on conflict(thread_id,user_id) do update set message_id=excluded.message_id,enabled=excluded.enabled
  where private.wired_bot_ai_chat_preferences.message_id<excluded.message_id;
 end if;
 return new;
end
$$;
revoke all on function private.wired_record_ai_chat_preference() from public,anon,authenticated;
create trigger wired_record_ai_chat_preference after insert on public.messages
for each row execute function private.wired_record_ai_chat_preference();

create or replace function private.wired_bot_ai_chat_candidates()
returns table(thread_id uuid, bot_id uuid, username text, source_id bigint, personality text, human_id uuid, consent_id bigint, created_at timestamptz)
language sql stable set search_path=''
as $$
    select t.id as thread_id, bot.id as bot_id, bot.username, latest.id as source_id, left(state.personality::text, 800) as personality, human.id as human_id, consent.message_id as consent_id, latest.created_at
    from public.wired_bot_state state
    join public.profiles bot on bot.id = state.bot_id and bot.is_test_bot
    join auth.users bot_user on bot_user.id = bot.id
    join public.thread_members bot_member on bot_member.user_id = bot.id and bot_member.hidden_at is null
    join public.threads t on t.id = bot_member.thread_id and t.kind = 'dm'
      and t.community_id is null and not t.direct_archived
      and bot.id in (t.direct_member_low, t.direct_member_high)
    join public.thread_members human_member on human_member.thread_id = t.id and human_member.hidden_at is null
      and human_member.user_id = case when bot.id = t.direct_member_low then t.direct_member_high else t.direct_member_low end
    join public.profiles human on human.id = human_member.user_id and not human.is_test_bot
    join auth.users human_user on human_user.id = human.id
    cross join lateral (
      select m.id, m.author_id, m.body, m.created_at, m.unsent_at, m.voice_path, m.image_path
      from public.messages m where m.thread_id = t.id
      order by m.created_at desc, m.id desc limit 1 for share of m
    ) latest
    join private.wired_bot_ai_chat_preferences consent on consent.thread_id=t.id and consent.user_id=human.id
    where consent.enabled and latest.id>consent.message_id
      and state.enabled and bot.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo')
      and coalesce(bot_user.banned_until, '-infinity'::timestamptz) <= now()
      and coalesce(human_user.banned_until, '-infinity'::timestamptz) <= now()
      and latest.author_id = human.id and latest.unsent_at is null
      and latest.voice_path is null and latest.image_path is null and nullif(btrim(latest.body), '') is not null
      and latest.created_at > now() - interval '10 minutes'
      and latest.created_at < now() - interval '20 seconds'
      and not private.wired_chat_pair_blocked(bot.id, human.id)
      and not exists (select 1 from private.wired_bot_chat_replies r where r.source_message_id = latest.id)

      and exists (select 1 from public.wired_bot_scheduler_control where enabled)
$$;

CREATE OR REPLACE FUNCTION private.wired_bot_chat_reply_tick(p_since timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  candidate record;
  reply text;
  replies integer := 0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('wired_bot_chat_reply_tick', 0))
    or not exists (select 1 from public.wired_bot_scheduler_control where enabled)
  then
    return 0;
  end if;

  for candidate in
    select t.id as thread_id, bot.id as bot_id, bot.username, latest.id as source_id, latest.body
    from public.wired_bot_state state
    join public.profiles bot on bot.id = state.bot_id and bot.is_test_bot
    join auth.users bot_user on bot_user.id = bot.id
    join public.thread_members bot_member on bot_member.user_id = bot.id and bot_member.hidden_at is null
    join public.threads t on t.id = bot_member.thread_id and t.kind = 'dm'
      and t.community_id is null and not t.direct_archived
      and bot.id in (t.direct_member_low, t.direct_member_high)
    join public.thread_members human_member on human_member.thread_id = t.id and human_member.hidden_at is null
      and human_member.user_id = case when bot.id = t.direct_member_low then t.direct_member_high else t.direct_member_low end
    join public.profiles human on human.id = human_member.user_id and not human.is_test_bot
    join auth.users human_user on human_user.id = human.id
    cross join lateral (
      select m.id, m.author_id, m.body, m.created_at, m.unsent_at, m.voice_path, m.image_path
      from public.messages m where m.thread_id = t.id
      order by m.created_at desc, m.id desc limit 1 for share of m
    ) latest
    where state.enabled and bot.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo')
      and coalesce(bot_user.banned_until, '-infinity'::timestamptz) <= now()
      and coalesce(human_user.banned_until, '-infinity'::timestamptz) <= now()
      and not exists (
        select 1 from private.wired_bot_ai_chat_preferences p where p.thread_id=t.id and p.user_id=human.id and p.enabled
      )
      and lower(btrim(latest.body)) not in ('/ai on','/ai off')
      and latest.author_id = human.id and latest.unsent_at is null
      and latest.voice_path is null and latest.image_path is null and nullif(btrim(latest.body), '') is not null
      and latest.created_at > greatest(p_since, now() - interval '10 minutes')
      and latest.created_at < now() - interval '20 seconds'
      and not private.wired_chat_pair_blocked(bot.id, human.id)
      and not exists (select 1 from private.wired_bot_chat_replies r where r.source_message_id = latest.id)
    order by latest.created_at, latest.id
    limit 10
    for share of state, bot, t, bot_member, human_member
  loop
    reply := case
      when lower(btrim(candidate.body)) ~ '^(hi|hey|hello|yo)[!?.[:space:]]*$' then
        case candidate.username
          when 'Tex' then 'Hey, partner. What’s on your mind?'
          when 'Glitch' then 'Signal received. Hey! What’s up?'
          when 'Nyx' then 'Hey. What brings you out tonight?'
          when 'Kuro' then 'Hey. What are you up to?'
          when 'Raven' then 'Hey there. What’s stirring in WIRED?'
          else 'Hey! What’s on your mind?'
        end
      when lower(btrim(candidate.body)) ~ '^(thanks|thank you)[!?.[:space:]]*$' then 'Anytime. See you around WIRED.'
      else 'I got your message. I’m trying out chat replies, so I can only answer simple greetings for now.'
    end;

    begin
      insert into private.wired_bot_chat_replies(source_message_id)
      values (candidate.source_id)
      on conflict do nothing;
      if not found then continue; end if;

      insert into public.messages(thread_id, author_id, body)
      values (candidate.thread_id, candidate.bot_id, '[WIRED test bot] ' || reply);

      replies := replies + 1;
    exception when raise_exception then
      if sqlerrm <> 'Messaging is unavailable for this connection.' then raise; end if;
    end;
  end loop;
  return replies;
end;
$function$;

select cron.schedule('wired-bot-ai-chat-reply','* * * * *',$cron$
select net.http_post(
 url=>'https://kovvnvvkopqkgjmcvvdw.supabase.co/functions/v1/wired-bot-ai?mode=chat-reply',
 headers=>jsonb_build_object('Content-Type','application/json','x-wired-bot-token',(
  select encode(extensions.hmac(floor(extract(epoch from now())/60)::bigint::text,decrypted_secret,'sha256'),'hex')
  from vault.decrypted_secrets where name='wired_bot_ai_cron_token')),
 timeout_milliseconds=>40000
);
$cron$);
