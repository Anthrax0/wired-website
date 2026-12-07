create table wired_profile_moderation.community_auto_moderation(
 community_id uuid primary key references public.communities(id) on delete cascade,
 enabled boolean not null default false,
 prohibited_phrases text[] not null default '{}',
 block_links boolean not null default false,
 chat_per_minute integer not null default 0 check(chat_per_minute between 0 and 60),
 posts_per_minute integer not null default 0 check(posts_per_minute between 0 and 20),
 comments_per_minute integer not null default 0 check(comments_per_minute between 0 and 60),
 updated_at timestamptz not null default now()
);
alter table wired_profile_moderation.community_auto_moderation enable row level security;
revoke all on wired_profile_moderation.community_auto_moderation from public,anon,authenticated;
create function wired_profile_moderation.auto_moderation_normalize(p_text text) returns text language sql immutable set search_path='' as $$
select btrim(regexp_replace(lower(coalesce(p_text,'')), '[^[:alnum:]]+', ' ', 'g'));
$$;
revoke all on function wired_profile_moderation.auto_moderation_normalize(text) from public,anon,authenticated;
create function wired_profile_moderation.manage_auto_moderation(p_community uuid,p_settings jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); phrases text[]; result jsonb;
begin
 if actor is null or p_community is null or not (public.is_wired_staff() or exists(select 1 from public.communities c where c.id=p_community and c.owner_id=actor)) then raise insufficient_privilege using message='Only the community owner or WIRED administrators may configure automatic moderation.'; end if;
 if p_settings is not null then
 if jsonb_typeof(p_settings) is distinct from 'object' or jsonb_typeof(p_settings->'prohibited_phrases') is distinct from 'array' or jsonb_array_length(p_settings->'prohibited_phrases')>100 then raise invalid_parameter_value using message='Enter up to 100 prohibited words or phrases.'; end if;
 if exists(select 1 from jsonb_array_elements(p_settings->'prohibited_phrases') x where jsonb_typeof(x)<>'string' or char_length(x#>>'{}')>80 or wired_profile_moderation.auto_moderation_normalize(x#>>'{}')='') then raise invalid_parameter_value using message='Each phrase must contain letters or numbers and be at most 80 characters.'; end if;
 select coalesce(array_agg(distinct wired_profile_moderation.auto_moderation_normalize(x)),array[]::text[]) into phrases from jsonb_array_elements_text(p_settings->'prohibited_phrases') x;
 insert into wired_profile_moderation.community_auto_moderation(community_id,enabled,prohibited_phrases,block_links,chat_per_minute,posts_per_minute,comments_per_minute)
 values(p_community,coalesce((p_settings->>'enabled')::boolean,false),phrases,coalesce((p_settings->>'block_links')::boolean,false),coalesce((p_settings->>'chat_per_minute')::int,0),coalesce((p_settings->>'posts_per_minute')::int,0),coalesce((p_settings->>'comments_per_minute')::int,0))
 on conflict(community_id) do update set enabled=excluded.enabled,prohibited_phrases=excluded.prohibited_phrases,block_links=excluded.block_links,chat_per_minute=excluded.chat_per_minute,posts_per_minute=excluded.posts_per_minute,comments_per_minute=excluded.comments_per_minute,updated_at=now();
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community,actor,'auto_moderation_settings','Automatic moderation settings updated; enabled: '||coalesce(p_settings->>'enabled','false'));
 end if;
 select to_jsonb(s)-'community_id' into result from wired_profile_moderation.community_auto_moderation s where s.community_id=p_community;
 return coalesce(result,'{"enabled":false,"prohibited_phrases":[],"block_links":false,"chat_per_minute":0,"posts_per_minute":0,"comments_per_minute":0}'::jsonb);
end; $$;
revoke all on function wired_profile_moderation.manage_auto_moderation(uuid,jsonb) from public,anon;
grant execute on function wired_profile_moderation.manage_auto_moderation(uuid,jsonb) to authenticated;
create function public.wired_community_auto_moderation(p_community uuid,p_settings jsonb default null) returns jsonb language sql security invoker set search_path='' as $$ select wired_profile_moderation.manage_auto_moderation(p_community,p_settings); $$;
revoke all on function public.wired_community_auto_moderation(uuid,jsonb) from public,anon;
grant execute on function public.wired_community_auto_moderation(uuid,jsonb) to authenticated;
create function wired_profile_moderation.guard_auto_moderation() returns trigger language plpgsql security definer set search_path='' as $$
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
  if TG_TABLE_NAME='messages' and new.unsent_at is not null then return new; end if;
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
end; $$;
revoke all on function wired_profile_moderation.guard_auto_moderation() from public,anon,authenticated;
create trigger wired_guard_auto_moderation_message before insert or update of body on public.messages for each row execute function wired_profile_moderation.guard_auto_moderation();
create trigger wired_guard_auto_moderation_post before insert or update of body,title on public.posts for each row execute function wired_profile_moderation.guard_auto_moderation();
create trigger wired_guard_auto_moderation_comment before insert or update of body on public.post_comments for each row execute function wired_profile_moderation.guard_auto_moderation();
create trigger wired_guard_auto_moderation_profile_comment before insert or update of body on public.community_profile_comments for each row execute function wired_profile_moderation.guard_auto_moderation();
