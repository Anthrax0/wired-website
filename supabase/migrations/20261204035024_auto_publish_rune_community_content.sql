create function private.wired_rune_can_publish_in_community(p_bot uuid,p_community uuid)
returns boolean language sql stable set search_path to '' as $$
 select exists(
  select 1 from public.communities c
  join public.community_members m on m.community_id=c.id and m.user_id=p_bot
  join public.wired_bot_state s on s.bot_id=m.user_id and s.enabled
  join auth.users u on u.id=m.user_id
  where c.id=p_community and c.visibility='public' and c.allow_test_bots
    and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
    and coalesce(u.banned_until,'-infinity')<=now()
    and not exists(select 1 from public.community_bans b where b.community_id=c.id and b.user_id=p_bot
      and (b.expires_at is null or b.expires_at>now()))
 );
$$;

create or replace function private.wired_guard_rune_publication()
returns trigger language plpgsql security definer set search_path to '' as $$
declare community uuid;
begin
 case tg_table_name
  when 'posts' then community:=new.community_id;
  when 'post_comments' then select p.community_id into community from public.posts p where p.id=new.post_id;
  when 'messages' then select t.community_id into community from public.threads t where t.id=new.thread_id;
  else null;
 end case;
 if exists(select 1 from public.communities c where c.id=community and c.owner_id=new.author_id)
   or (tg_table_name in ('posts','post_comments') and private.wired_rune_can_publish_in_community(new.author_id,community))
 then return new; end if;
 raise exception 'Rune is not eligible to publish here.';
end;
$$;

create or replace function private.wired_publish_rune_owned_post()
returns trigger language plpgsql security definer set search_path to '' as $$
declare decision record; community uuid; published uuid;
begin
 select d.bot_id,d.action,d.context->>'source' as source into decision
 from public.wired_bot_decisions d
 where d.id=new.decision_id and d.bot_id='9abab4e9-5a16-448e-adb6-778dd4986732';
 if not found then return new; end if;

 if decision.action='post' and decision.source='openai_rune_post' then
  if length(trim(new.draft_title))>0 and length(trim(new.draft_body))>0
    and private.wired_rune_can_publish_in_community(decision.bot_id,new.community_id) then
   insert into public.posts(community_id,author_id,title,body,kind)
   values(new.community_id,decision.bot_id,new.draft_title,new.draft_body,'blog');
   update public.wired_bot_action_queue set status='executed' where id=new.id;
   return new;
  end if;
 elsif decision.action='comment' and decision.source='openai_comment' then
  select p.community_id into community from public.posts p where p.id=new.post_id and not p.removed;
  if private.wired_rune_can_publish_in_community(decision.bot_id,community) then
   update public.wired_bot_action_queue set status='approved' where id=new.id;
   published:=public.wired_publish_bot_comment(new.id);
   if published is not null then return new; end if;
  end if;
 else return new;
 end if;

 update public.wired_bot_action_queue set status='rejected' where id=new.id;
 return new;
end;
$$;

drop trigger wired_publish_rune_owned_post on public.wired_bot_action_queue;
create trigger wired_publish_rune_owned_post
after insert or update of draft_body on public.wired_bot_action_queue
for each row when (new.status='pending' and new.draft_body is not null)
execute function private.wired_publish_rune_owned_post();
