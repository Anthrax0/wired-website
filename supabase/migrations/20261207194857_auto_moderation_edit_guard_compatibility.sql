CREATE OR REPLACE FUNCTION wired_profile_moderation.guard_auto_moderation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; scope text; content text; normalized text; config wired_profile_moderation.community_auto_moderation%rowtype; max_count integer;
begin
 if TG_TABLE_NAME='messages' then
  select t.community_id into cid from public.threads t where t.id=new.thread_id and (t.kind='community' or (t.kind='group' and t.room_name is not null));
  scope:='chat'; content:=new.body;
 elsif TG_TABLE_NAME='posts' then
  cid:=new.community_id; scope:='post'; content:=coalesce(new.title,'')||' '||coalesce(new.body,'');
 else
  scope:='comment'; content:=new.body;
  if TG_TABLE_NAME='post_comments' then select p.community_id into cid from public.posts p where p.id=new.post_id; else cid:=new.community_id; end if;
 end if;
 if cid is null or new.author_id is null then return new; end if;
 if TG_OP='UPDATE' then
  if (to_jsonb(old)->>'body') is not distinct from (to_jsonb(new)->>'body') and (to_jsonb(old)->>'title') is not distinct from (to_jsonb(new)->>'title') then return new; end if;
  if TG_TABLE_NAME='messages' and (to_jsonb(new)->>'unsent_at') is not null then return new; end if;
 end if;
 select * into config from wired_profile_moderation.community_auto_moderation where community_id=cid and enabled;
 if not found then return new; end if;
 normalized:=' '||wired_profile_moderation.auto_moderation_normalize(content)||' ';
 if exists(select 1 from unnest(config.prohibited_phrases) phrase where strpos(normalized,' '||phrase||' ')>0) then
 raise insufficient_privilege using message='This content contains a word or phrase blocked by community rules. Edit the text or contact community staff.';
 end if;
 if config.block_links and coalesce(content,'') ~* '(https?://|www[.]|discord[.]gg/)' then raise insufficient_privilege using message='External web links are disabled by this community.'; end if;
 max_count:=case scope when 'chat' then config.chat_per_minute when 'post' then config.posts_per_minute else config.comments_per_minute end;
 if max_count>0 then perform private.wired_consume_rate_window(new.author_id,'automod:'||cid::text||':'||scope,max_count,60,'Community spam protection is active'); end if;
 return new;
end; $function$

