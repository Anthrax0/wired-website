create or replace function private.wired_bot_role_facts(p_room uuid,p_speaker uuid)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'community',c.name,'community_role',case when c.owner_id=p.id then 'owner' else coalesce(cm.role,'not a member') end,
  'app_role',coalesce((select a.role from public.wired_admins a where a.user_id=p.id limit 1),'none'),
  'community_moderation_authority',c.owner_id=p.id or coalesce(cm.role in ('owner','mod') and not cm.banned and coalesce(cm.banned_until,'-infinity')<=now(),false),
  'chat_ban_workflow',case when p.username='Rune' and c.owner_id=p.id then 'Authorized staff may request and confirm community bans of eligible bot members. A successful action is logged by the server.' else 'No chat ban action is available to this bot.' end
 ) from public.communities c join public.profiles p on p.id=p_speaker and p.is_test_bot
 left join public.community_members cm on cm.community_id=c.id and cm.user_id=p.id
 where c.id=p_room;
$$;
revoke all on function private.wired_bot_role_facts(uuid,uuid) from public,anon,authenticated;
create or replace function private.wired_bot_verified_role_reply(p_room uuid,p_thread uuid,p_source bigint,p_speaker uuid)
returns text language sql stable set search_path='' as $$
 with src as (
  select btrim(m.body) as body
  from public.messages m join public.profiles a on a.id=m.author_id and not a.is_test_bot
  join public.threads t on t.id=m.thread_id and t.community_id=p_room
  where m.thread_id=p_thread and m.id=p_source and m.unsent_at is null
 ), facts as (select private.wired_bot_role_facts(p_room,p_speaker) f)
 select case
  when f->>'community_role'='owner' then
   'I own TechMythos and have community moderation authority. I can process confirmed, authorized bans of eligible bot members. No new action has been taken.'
  when f->>'community_role'='mod' then
   'I am a TechMythos moderator. My account has community moderation authority, but chat does not give me an executable ban command.'
  else 'I am a regular TechMythos member, not a moderator. I cannot apply bans through chat. Rune is the community owner.'
 end from src cross join facts
 where f is not null and
  (body ~* '\m(ban powers|ban authority|moderation powers|moderation authority|moderation permissions|community owner|community leader|community moderator|moderate your chat)\M'
   or body ~* '\m(are you|you are|you aren.t|you.re|you are not)\M[[:space:]]+(the[[:space:]]+|a[[:space:]]+)?(owner|leader|moderator|admin)\M'
   or body ~* '\m(can you ban|do you have permission|what permissions do you have|what is your role)\M')
  and body !~* '^(?:@rune[,:]?[[:space:]]+|/rune[[:space:]]+)(?:ban|confirm-ban)\M';
$$;
revoke all on function private.wired_bot_verified_role_reply(uuid,uuid,bigint,uuid) from public,anon,authenticated;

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
 request_actor uuid;
 request_body text;
 command_parts text[];
 command_target uuid;
 command_reason text;
 previous_actor text;
 confirmed boolean;
 verified_ban_reply text;
 verified_role_reply text;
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
   if state.thread_id is not null and (state.reply_source_id is null or not exists(
     select 1 from public.messages m join public.profiles p on p.id=m.author_id
     where m.id=state.reply_source_id and m.thread_id=new_thread and m.unsent_at is null
       and m.author_id<>state.speaker
       and (p.is_test_bot or (private.wired_public_bot_message_eligible(new_thread,m.author_id,m.id,m.created_at,state.speaker)
          and not exists(select 1 from public.messages r join public.profiles rp on rp.id=r.author_id and rp.is_test_bot where r.thread_id=new_thread and r.reply_to_id=m.id and r.unsent_at is null)))
   )) then return '{}'; end if;
   verified_ban_reply:=private.wired_bot_verified_ban_reply(room,new_thread,state.reply_source_id);
   verified_role_reply:=private.wired_bot_verified_role_reply(room,new_thread,state.reply_source_id,state.speaker);
   -- Verify current moderation status immediately before publishing, rather than trust AI output.
   if verified_ban_reply is not null then
     p_text:=verified_ban_reply;
   elsif verified_role_reply is not null then
     p_text:=verified_role_reply;
   elsif p_text='Role status check.' then
     p_text:='My role could not be verified for this message. Please check the community staff list.';
   elsif p_text='Moderation status check.' then
     p_text:='Moderation status changed. Please check the current community moderation records.';
   -- Parse actual verified source, never model output, for administrative commands.
   elsif state.speaker=rune and state.reply_source_id is not null then
     select m.author_id,btrim(m.body) into request_actor,request_body
     from public.messages m join public.profiles p on p.id=m.author_id and not p.is_test_bot
     where m.id=state.reply_source_id and m.thread_id=new_thread and m.unsent_at is null;
     if request_body ~* '^(?:@rune[,:]?[[:space:]]+|/rune[[:space:]]+)(?:ban|confirm-ban)\M' then
       confirmed := request_body ~* '^/rune[[:space:]]+confirm-ban\M';
       if confirmed then
         command_parts := regexp_match(request_body,'^/rune[[:space:]]+confirm-ban[[:space:]]+([a-z0-9_]+)[[:space:]]+permanent:[[:space:]]*(.+)$','i');
       else
         command_parts := regexp_match(request_body,'^(?:@rune[,:]?[[:space:]]+|/rune[[:space:]]+)ban[[:space:]]+([a-z0-9_]+)[.!?]?$','i');
       end if;
       previous_actor := current_setting('request.jwt.claim.sub',true);
       perform set_config('request.jwt.claim.sub',request_actor::text,true);
       if not public.can_moderate_community(room) then
         p_text := 'Only authorized TechMythos staff can request a ban. I have not banned anyone.';
       elsif command_parts is null then
         p_text := 'Please specify the bot and reason. To confirm a permanent TechMythos ban, use /rune confirm-ban NAME permanent: REASON.';
       else
         select p.id into command_target
         from public.profiles p join public.community_members cm on cm.user_id=p.id and cm.community_id=room
         where lower(p.username)=lower(command_parts[1]) and p.is_test_bot and cm.role<>'owner' and not cm.banned;
         if command_target is null then
           p_text := 'I cannot find an eligible bot member with that name in TechMythos. No ban was applied.';
         elsif not confirmed then
           p_text := 'I can ban that bot from TechMythos. To confirm a permanent ban, send /rune confirm-ban '||lower(command_parts[1])||' permanent: REASON.';
         elsif length(btrim(coalesce(command_parts[2],''))) not between 1 and 500 then
           p_text := 'A ban requires a reason of 1 to 500 characters. No ban was applied.';
         elsif not exists(select 1 from public.messages m where m.id=state.reply_source_id and m.created_at>now()-interval '3 minutes') then
           p_text := 'That confirmation has expired. No ban was applied; please send a new confirmation.';
         else
           command_reason := btrim(command_parts[2]);
           begin
             perform public.set_community_member_ban(room,command_target,true,null,command_reason);
             p_text := 'Done. '||lower(command_parts[1])||' is permanently banned from TechMythos. The action has been logged.';
           exception when others then
             p_text := 'The moderation action failed. No ban was applied.';
           end;
         end if;
       end if;
       perform set_config('request.jwt.claim.sub',coalesce(previous_actor,''),true);
     end if;
   end if;
   if verified_ban_reply is null and state.reply_source_id is not null
      and exists(select 1 from public.messages m join public.profiles p on p.id=m.author_id and p.is_test_bot where m.id=state.reply_source_id)
      and exists(select 1 from public.messages where thread_id=new_thread and unsent_at is null and lower(body)=lower('[AI bot] '||p_text)) then return '{}'; end if;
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
 left join lateral (
   select msg.id,msg.body,quoted.author_id as addressed_bot
   from public.messages msg join public.profiles human on human.id=msg.author_id and not human.is_test_bot
   left join public.messages quoted on quoted.id=msg.reply_to_id and quoted.thread_id=msg.thread_id
   where msg.thread_id=state.thread_id and msg.unsent_at is null and msg.image_path is null and msg.voice_path is null
     and nullif(btrim(msg.body),'') is not null and lower(btrim(msg.body)) not in ('/ai on','/ai off')
     and msg.created_at>now()-interval '15 minutes'
     and private.wired_public_bot_message_eligible(msg.thread_id,msg.author_id,msg.id,msg.created_at,p.id)
     and not exists(select 1 from public.messages r join public.profiles rp on rp.id=r.author_id and rp.is_test_bot where r.thread_id=msg.thread_id and r.reply_to_id=msg.id and r.unsent_at is null)
   order by msg.id desc limit 1
 ) pending on true
 where p.is_test_bot and p.username in ('Rune','Nyx','Glitch','Kuro','Tex','Raven','Echo')
 and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
 and not exists(select 1 from public.community_bans b where b.community_id=room and b.user_id=p.id and coalesce(b.expires_at,'infinity')>now())
 and ((state.thread_id is null and p.id=rune) or
      (state.thread_id is not null and (pending.id is not null or p.id is distinct from recent_author) and exists(
       select 1 from public.thread_members where thread_id=state.thread_id and user_id=p.id and hidden_at is null)))
 order by pending.id desc nulls last,
   case when pending.body ~* ('^(@|/)'||p.username||'\M') then 0
        when pending.addressed_bot=p.id then 1
        when pending.body ~* ('\m'||p.username||'\M') then 2
        else 3 end,
   (select max(id) from public.messages where thread_id=state.thread_id and author_id=p.id) nulls first,random() limit 1;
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
   'personality',personality,'history',coalesce(history,'[]'::jsonb),'fresh_topic',state.turns%5=0,
   'verified_moderation_reply',private.wired_bot_verified_ban_reply(room,state.thread_id,state.reply_source_id),
   'verified_role_reply',private.wired_bot_verified_role_reply(room,state.thread_id,state.reply_source_id,state.speaker),
   'verified_role_facts',private.wired_bot_role_facts(room,state.speaker));
end;
$function$
;

