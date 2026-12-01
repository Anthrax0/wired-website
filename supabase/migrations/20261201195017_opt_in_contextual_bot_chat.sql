create table private.wired_bot_ai_chat_claims (
 source_id bigint primary key references public.messages(id) on delete cascade,
 claimed_at timestamptz not null default now()
);
revoke all on private.wired_bot_ai_chat_claims from public, anon, authenticated, service_role;

create function private.wired_bot_ai_chat_candidates()
returns table(thread_id uuid, bot_id uuid, username text, source_id bigint, personality text, human_id uuid, consent_id bigint, created_at timestamptz)
language sql stable set search_path=''
as $$
    select t.id as thread_id, bot.id as bot_id, bot.username, latest.id as source_id, left(state.personality::text, 800) as personality, human.id as human_id, consent.id as consent_id, latest.created_at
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
    cross join lateral (
      select m.id, lower(btrim(m.body)) as command
      from public.messages m
      where m.thread_id=t.id and m.author_id=human.id
        and lower(btrim(m.body)) in ('/ai on','/ai off')
      order by m.id desc limit 1
    ) consent
    where consent.command='/ai on' and latest.id>consent.id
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
revoke all on function private.wired_bot_ai_chat_candidates() from public, anon, authenticated, service_role;

create function public.wired_claim_ai_chat_reply(request_token text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare c record; history jsonb;
begin
 if not public.wired_verify_bot_scheduler_token(request_token) then return '{"authorized":false}'::jsonb; end if;
 perform pg_advisory_xact_lock(hashtextextended('wired_ai_chat_claim',0));
 select q.* into c from private.wired_bot_ai_chat_candidates() q
 where not exists (select 1 from private.wired_bot_ai_chat_claims x where x.source_id=q.source_id and x.claimed_at>now()-interval '2 minutes')
 order by q.created_at,q.source_id limit 1;
 if not found then return '{"authorized":true}'::jsonb; end if;
 insert into private.wired_bot_ai_chat_claims(source_id) values(c.source_id)
 on conflict(source_id) do update set claimed_at=now();
 select jsonb_agg(jsonb_build_object('speaker',x.speaker,'text',x.text) order by x.id) into history
 from (
  select m.id, case when m.author_id=c.bot_id then 'bot' else 'member' end as speaker, left(m.body,600) as text
  from public.messages m where m.thread_id=c.thread_id and m.id>c.consent_id and m.id<=c.source_id
    and m.author_id in (c.bot_id,c.human_id) and m.unsent_at is null
    and m.voice_path is null and m.image_path is null and nullif(btrim(m.body),'') is not null
  order by m.id desc limit 6
 ) x;
 return jsonb_build_object('authorized',true,'source_id',c.source_id::text,'character',c.username,'personality',c.personality,'history',history);
end
$$;

create function public.wired_publish_ai_chat_reply(request_token text,p_source_id bigint,p_reply text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare c record;
begin
 if not public.wired_verify_bot_scheduler_token(request_token) then return false; end if;
 if p_reply is null or char_length(btrim(p_reply)) not between 1 and 450 then return false; end if;
 select q.* into c from private.wired_bot_ai_chat_candidates() q where q.source_id=p_source_id;
 if not found or not exists(select 1 from private.wired_bot_ai_chat_claims where source_id=p_source_id and claimed_at>now()-interval '2 minutes') then return false; end if;
 insert into private.wired_bot_chat_replies(source_message_id) values(p_source_id) on conflict do nothing;
 if not found then return false; end if;
 insert into public.messages(thread_id,author_id,body,reply_to_id)
 values(c.thread_id,c.bot_id,'[WIRED AI test bot] '||btrim(p_reply),p_source_id);
 delete from private.wired_bot_ai_chat_claims where source_id=p_source_id;
 return true;
end
$$;
revoke all on function public.wired_claim_ai_chat_reply(text),public.wired_publish_ai_chat_reply(text,bigint,text) from public,anon,authenticated;
grant execute on function public.wired_claim_ai_chat_reply(text),public.wired_publish_ai_chat_reply(text,bigint,text) to service_role;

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
        select 1 from (
          select lower(btrim(m.body)) as command from public.messages m
          where m.thread_id=t.id and m.author_id=human.id and lower(btrim(m.body)) in ('/ai on','/ai off')
          order by m.id desc limit 1
        ) preference where preference.command='/ai on'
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
