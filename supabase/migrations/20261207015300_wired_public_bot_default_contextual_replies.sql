create or replace function private.wired_public_bot_message_eligible(p_thread uuid,p_author uuid,p_message bigint,p_created timestamptz,p_bot uuid)
returns boolean language sql stable set search_path = '' as $$
 select exists (
  select 1 from public.threads t join public.communities c on c.id=t.community_id
  join public.thread_members tm on tm.thread_id=t.id and tm.user_id=p_author and tm.hidden_at is null
  join public.community_members cm on cm.community_id=c.id and cm.user_id=p_author and not cm.banned and coalesce(cm.banned_until,'-infinity')<=now()
  join auth.users u on u.id=p_author and coalesce(u.banned_until,'-infinity')<=now()
  left join lateral (
   select lower(btrim(cmd.body)) as command,cmd.id
   from public.messages cmd where cmd.thread_id=t.id and cmd.author_id=p_author and cmd.unsent_at is null
    and lower(btrim(cmd.body)) in ('/ai on','/ai off') order by cmd.id desc limit 1
  ) opt on true
  where t.id=p_thread and t.kind='community' and c.visibility='public' and c.allow_test_bots
   and not private.wired_chat_pair_blocked(p_bot,p_author)
   and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_author and coalesce(b.expires_at,'infinity')>now())
   and ((opt.command='/ai on' and p_message>opt.id) or (opt.id is null and p_created >= '2026-12-07 01:54:00+00'::timestamptz))
 );
$$;
revoke all on function private.wired_public_bot_message_eligible(uuid,uuid,bigint,timestamptz,uuid) from public,anon,authenticated;
alter table private.wired_techmythos_conversation add column if not exists reply_source_id bigint;

CREATE OR REPLACE FUNCTION public.wired_techmythos_turn(p_lease uuid DEFAULT NULL::uuid, p_text text DEFAULT NULL::text, p_name text DEFAULT NULL::text, p_description text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 state private.wired_techmythos_conversation%rowtype;
 room uuid;
 rune constant uuid := '9abab4e9-5a16-448e-adb6-778dd4986732';
 speaker_name text;
 personality text;
 history jsonb;
 new_thread uuid;
 recent_author uuid;
begin
 if not exists(select 1 from public.wired_bot_scheduler_control where enabled) then return '{}'; end if;
 select id into room from public.communities where name='TechMythos' and owner_id=rune and allow_test_bots and visibility='public';
 if room is null then return '{}'; end if;
 select * into state from private.wired_techmythos_conversation for update;
 if p_lease is not null then
   if state.lease is distinct from p_lease or state.next_at<=now() or length(coalesce(p_text,'')) not between 5 and 450
      or p_text ~* '(@|https?://|www\.)' then return '{}'; end if;
   if not exists(select 1 from public.community_members where community_id=room and user_id=state.speaker
      and not banned and coalesce(banned_until,'-infinity')<=now())
      or exists(select 1 from public.community_bans where community_id=room and user_id=state.speaker and coalesce(expires_at,'infinity')>now())
      or not exists(select 1 from public.wired_bot_state where bot_id=state.speaker and enabled) then return '{}'; end if;
   new_thread:=state.thread_id;
   if new_thread is null then
     if state.turns<>0 or length(coalesce(p_name,'')) not between 3 and 65 or length(coalesce(p_description,'')) not between 5 and 180 then return '{}'; end if;
     perform set_config('request.jwt.claim.sub',rune::text,true);
     new_thread:=public.create_thread('community',room);
     insert into public.thread_members(thread_id,user_id,added_by)
       select new_thread,p.id,rune from public.profiles p join public.community_members m on m.user_id=p.id and m.community_id=room
       join public.wired_bot_state s on s.bot_id=p.id and s.enabled
       where p.is_test_bot and p.username in ('Rune','Nyx','Glitch','Kuro','Tex','Raven','Echo')
       and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
       and not exists(select 1 from public.community_bans b where b.community_id=room and b.user_id=p.id and coalesce(b.expires_at,'infinity')>now())
       on conflict do nothing;
     p_text:=p_name||E'\n'||p_description||E'\n\n'||p_text||E'\n\nAI replies are enabled by default in this public bot room. OpenAI processes eligible recent text. Type /ai off to opt out.';
   elsif not exists(select 1 from public.thread_members where thread_id=new_thread and user_id=state.speaker and hidden_at is null) then
     return '{}';
   end if;
   if exists(select 1 from public.thread_members tm join public.community_members m on m.user_id=tm.user_id
      where tm.thread_id=new_thread and tm.user_id=rune and tm.hidden_at is null and m.community_id=room
      and not m.banned and coalesce(m.banned_until,'-infinity')<=now())
      and not exists(select 1 from public.community_bans b where b.community_id=room and b.user_id=rune and coalesce(b.expires_at,'infinity')>now()) then
     insert into public.global_notifications(recipient_id,actor_id,thread_id,community_id,notification_type,request_status)
       select m.user_id,rune,new_thread,room,'global_chat_request','pending'
       from public.community_members m join public.profiles p on p.id=m.user_id and not p.is_test_bot
       join public.community_profile_follows f on f.community_id=room and f.follower_id=m.user_id and f.following_id=rune
       left join public.inbound_chat_settings i on i.community_id=room and i.user_id=m.user_id
       where m.community_id=room and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
       and coalesce(i.permission,'everyone')<>'disabled' and not private.wired_chat_pair_blocked(rune,m.user_id)
       and not exists(select 1 from public.community_bans b where b.community_id=room and b.user_id=m.user_id and coalesce(b.expires_at,'infinity')>now())
       and not exists(select 1 from public.thread_members tm where tm.thread_id=new_thread and tm.user_id=m.user_id)
       and not exists(select 1 from public.global_notifications n where n.thread_id=new_thread and n.recipient_id=m.user_id and n.notification_type='global_chat_request')
       limit least(20,greatest(0,50
          -(select count(*) from public.thread_members where thread_id=new_thread)
          -(select count(*) from public.global_notifications where thread_id=new_thread and notification_type='global_chat_request' and request_status='pending')));
   end if;
   if exists(select 1 from public.messages where thread_id=new_thread and unsent_at is null and lower(body)=lower('[AI bot] '||p_text)) then return '{}'; end if;
   if state.thread_id is not null and (state.reply_source_id is null or not exists(
     select 1 from public.messages m join public.profiles p on p.id=m.author_id
     where m.id=state.reply_source_id and m.thread_id=new_thread and m.unsent_at is null
       and m.author_id<>state.speaker
       and (p.is_test_bot or (private.wired_public_bot_message_eligible(new_thread,m.author_id,m.id,m.created_at,state.speaker)
          and not exists(select 1 from public.messages r join public.profiles rp on rp.id=r.author_id and rp.is_test_bot where r.thread_id=new_thread and r.reply_to_id=m.id and r.unsent_at is null)))
   )) then return '{}'; end if;
   insert into public.messages(thread_id,author_id,body,reply_to_id) values(new_thread,state.speaker,'[AI bot] '||p_text,state.reply_source_id);
   if state.thread_id is null then
     update public.threads set public_chat_name=p_name, public_chat_description=p_description where id=new_thread;
   end if;
   update private.wired_techmythos_conversation set thread_id=new_thread, name=coalesce(p_name,name),
    description=coalesce(p_description,description), lease=null, reply_source_id=null, turns=turns+1,
    next_at=now()+interval '4 minutes' + random()*interval '4 minutes' where singleton;
   return jsonb_build_object('published',true,'thread_id',new_thread);
 end if;
 if (state.thread_id is null and state.turns>0) or (state.next_at>now() and (state.lease is not null or not exists(
   select 1 from public.messages m join public.profiles p on p.id=m.author_id and not p.is_test_bot
   where m.thread_id=state.thread_id and m.unsent_at is null and m.image_path is null and m.voice_path is null
     and nullif(btrim(m.body),'') is not null and lower(btrim(m.body)) not in ('/ai on','/ai off')
     and m.created_at>now()-interval '15 minutes'
     and private.wired_public_bot_message_eligible(m.thread_id,m.author_id,m.id,m.created_at,rune)
     and not exists(select 1 from public.messages r join public.profiles rp on rp.id=r.author_id and rp.is_test_bot where r.thread_id=m.thread_id and r.reply_to_id=m.id and r.unsent_at is null)
 ))) then return '{}'; end if;
 select author_id into recent_author from public.messages where thread_id=state.thread_id and unsent_at is null order by id desc limit 1;
 select p.id,p.username,s.personality into state.speaker,speaker_name,personality
 from public.profiles p join public.wired_bot_state s on s.bot_id=p.id and s.enabled
 join public.community_members m on m.user_id=p.id and m.community_id=room
 where p.is_test_bot and p.username in ('Rune','Nyx','Glitch','Kuro','Tex','Raven','Echo')
 and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
 and not exists(select 1 from public.community_bans b where b.community_id=room and b.user_id=p.id and coalesce(b.expires_at,'infinity')>now())
 and ((state.thread_id is null and p.id=rune) or
      (state.thread_id is not null and p.id is distinct from recent_author and exists(
       select 1 from public.thread_members where thread_id=state.thread_id and user_id=p.id and hidden_at is null)))
 order by (select max(id) from public.messages where thread_id=state.thread_id and author_id=p.id) nulls first,random() limit 1;
 if state.speaker is null then return '{}'; end if;
 select jsonb_agg(jsonb_build_object('id',h.id::text,'speaker',h.speaker,'text',h.body) order by h.priority,h.id) into history from (
   select m.id,case when p.is_test_bot then p.username else 'member' end as speaker,left(m.body,480) as body,
     case when not p.is_test_bot and m.created_at>now()-interval '15 minutes' and not exists(
       select 1 from public.messages r join public.profiles rp on rp.id=r.author_id and rp.is_test_bot where r.thread_id=m.thread_id and r.reply_to_id=m.id and r.unsent_at is null
     ) then 1 else 0 end as priority
   from public.messages m join public.profiles p on p.id=m.author_id
   where m.thread_id=state.thread_id and m.unsent_at is null and nullif(btrim(m.body),'') is not null and m.image_path is null and m.voice_path is null
   and lower(btrim(m.body)) not in ('/ai on','/ai off')
   and (p.is_test_bot or private.wired_public_bot_message_eligible(m.thread_id,m.author_id,m.id,m.created_at,state.speaker))
   order by priority desc,m.id desc limit 24
 ) h;
 if state.thread_id is not null and (history is null or history->-1->>'speaker'=speaker_name) then return '{}'; end if;
 state.reply_source_id := (history->-1->>'id')::bigint;
 state.lease:=gen_random_uuid();
 update private.wired_techmythos_conversation set speaker=state.speaker,lease=state.lease,reply_source_id=state.reply_source_id,next_at=now()+interval '80 seconds' where singleton;
 return jsonb_build_object('lease',state.lease,'setup',state.thread_id is null,'speaker',speaker_name,
   'personality',personality,'history',coalesce(history,'[]'::jsonb),'fresh_topic',state.turns%5=0);
end;
$function$
;

