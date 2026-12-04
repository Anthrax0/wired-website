CREATE OR REPLACE FUNCTION private.wired_guard_rune_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owned_community uuid;
begin
  case tg_table_name
    when 'posts' then owned_community := new.community_id;
    when 'post_comments' then
      select p.community_id into owned_community from public.posts p where p.id=new.post_id;
    when 'messages' then
      select t.community_id into owned_community from public.threads t where t.id=new.thread_id;
    else null;
  end case;

  if owned_community is not null and exists (
    select 1 from public.communities c
    where c.id=owned_community and c.owner_id=new.author_id
  ) then
    return new;
  end if;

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
$function$
