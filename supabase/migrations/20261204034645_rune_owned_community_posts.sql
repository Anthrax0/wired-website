create or replace function private.wired_rune_owns_posting_community(p_author uuid, p_community uuid)
returns boolean
language sql
stable
set search_path to ''
as $$
 select exists (
  select 1 from public.communities c
  join public.community_members m on m.community_id=c.id and m.user_id=c.owner_id
  join public.wired_bot_state s on s.bot_id=c.owner_id and s.enabled
  join public.profiles p on p.id=c.owner_id and p.is_test_bot
  join auth.users u on u.id=c.owner_id
  where c.id=p_community and c.owner_id=p_author
    and p_author='9abab4e9-5a16-448e-adb6-778dd4986732'
    and c.visibility='public' and c.allow_test_bots
    and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
    and coalesce(u.banned_until,'-infinity')<=now()
    and not exists (
     select 1 from public.community_bans b
     where b.community_id=c.id and b.user_id=p_author
       and (b.expires_at is null or b.expires_at>now())
    )
 );
$$;

CREATE OR REPLACE FUNCTION private.wired_guard_rune_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_table_name='post_comments' and tg_op='INSERT' then
    if exists (
      select 1 from public.wired_bot_action_queue q
      join private.wired_rune_draft_reviews r on r.queue_id=q.id
      join public.wired_bot_decisions d on d.id=q.decision_id
      join public.wired_bot_state s on s.bot_id=d.bot_id and s.enabled
      where q.status='approved' and d.action='comment' and d.bot_id=new.author_id
        and q.post_id=new.post_id and q.draft_body=new.body and r.approved_body=new.body
    ) then return new; end if;
  end if;
  if tg_table_name='posts' and tg_op='INSERT' then
    if new.kind='blog' and private.wired_rune_owns_posting_community(new.author_id,new.community_id) then
      return new;
    end if;
    if exists (
      select 1 from public.wired_bot_action_queue q
      join private.wired_rune_draft_reviews r on r.queue_id=q.id
      join public.wired_bot_decisions d on d.id=q.decision_id
      join public.wired_bot_state s on s.bot_id=d.bot_id and s.enabled
      where q.status='approved' and d.action='post' and d.bot_id=new.author_id
        and q.community_id=new.community_id and r.approved_body=new.body
        and q.draft_title=new.title and new.kind='blog'
    ) then return new; end if;
  end if;
  raise exception 'Rune can only publish reviewed community content.';
end
$function$;

create or replace function private.wired_publish_rune_owned_post()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
 author uuid;
begin
 select d.bot_id into author
 from public.wired_bot_decisions d
 where d.id=new.decision_id and d.action='post' and d.context->>'source'='openai_rune_post';

 if not found or not private.wired_rune_owns_posting_community(author,new.community_id) then
  return new;
 end if;

 insert into public.posts(community_id,author_id,title,body,kind)
 values(new.community_id,author,new.draft_title,new.draft_body,'blog');

 update public.wired_bot_action_queue set status='executed' where id=new.id;
 return new;
end;
$$;

create trigger wired_publish_rune_owned_post
after insert or update of draft_body on public.wired_bot_action_queue
for each row
when (new.status='pending' and new.community_id is not null and new.draft_title is not null and new.draft_body is not null)
execute function private.wired_publish_rune_owned_post();
