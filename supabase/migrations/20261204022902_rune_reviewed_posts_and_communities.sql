alter table public.wired_bot_action_queue
  alter column post_id drop not null,
  add column community_id uuid references public.communities(id) on delete cascade,
  add column draft_title text,
  add constraint wired_bot_draft_target check (
    (post_id is not null and community_id is null and draft_title is null)
    or (post_id is null and community_id is not null and draft_title is not null
        and length(btrim(draft_title)) between 1 and 100 and draft_body is not null and length(btrim(draft_body))>0)
  );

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

CREATE OR REPLACE FUNCTION public.wired_review_rune_draft(p_queue_id uuid, p_approve boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  reviewer uuid := auth.uid();
  draft record;
  published uuid;
begin
  if reviewer is null or not private.has_wired_staff_role(reviewer)
    or not exists (select 1 from public.profiles where id=reviewer and not is_test_bot)
  then raise exception 'A human WIRED owner or administrator must review this draft.'; end if;
  select q.draft_body, q.draft_title, c.id as community, d.action into draft from public.wired_bot_action_queue q
  join public.wired_bot_decisions d on d.id=q.decision_id
  join public.wired_bot_state s on s.bot_id=d.bot_id and s.enabled
  left join public.posts p on p.id=q.post_id and not p.removed
  join public.communities c on c.id=coalesce(q.community_id,p.community_id) and c.allow_test_bots and c.visibility='public'
  where q.id=p_queue_id and q.status='pending' and (
      (d.action='comment' and d.context->>'source'='openai_comment' and c.name in ('Wired','Sample Community'))
      or (d.action='post' and d.context->>'source'='openai_rune_post'
        and exists (select 1 from public.community_members m where m.community_id=c.id and m.user_id=d.bot_id and not m.banned and coalesce(m.banned_until,'-infinity')<=now())
        and not exists (select 1 from public.community_bans b where b.community_id=c.id and b.user_id=d.bot_id and (b.expires_at is null or b.expires_at>now())))
    ) and d.bot_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid
  for update of q;
  if not found then raise exception 'Rune draft is no longer eligible for review.'; end if;
  if p_approve is not true then
    update public.wired_bot_action_queue set status='rejected' where id=p_queue_id;
    return null;
  end if;
  insert into private.wired_rune_draft_reviews(queue_id,reviewer_id,approved_body)
  values(p_queue_id,reviewer,draft.draft_body);
  update public.wired_bot_action_queue set status='approved' where id=p_queue_id;
  if draft.action='post' then
    insert into public.posts(community_id,author_id,title,body,kind)
    values(draft.community,'9abab4e9-5a16-448e-adb6-778dd4986732',draft.draft_title,draft.draft_body,'blog')
    returning id into published;
    update public.wired_bot_action_queue set status='executed' where id=p_queue_id;
  else
    published:=public.wired_publish_bot_comment(p_queue_id);
  end if;
  if published is null then raise exception 'Rune draft is no longer eligible to publish.'; end if;
  return published;
end
$function$;

CREATE OR REPLACE FUNCTION public.wired_pending_rune_drafts()
 RETURNS TABLE(queue_id uuid, post_title text, draft_body text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select q.id, case when d.action='post' then 'New post in '||c.name||': '||q.draft_title else p.title::text end, q.draft_body, q.created_at
  from public.wired_bot_action_queue q
  join public.wired_bot_decisions d on d.id=q.decision_id
  left join public.posts p on p.id=q.post_id and not p.removed
  join public.communities c on c.id=coalesce(q.community_id,p.community_id) and c.allow_test_bots and c.visibility='public'
  where auth.uid() is not null and private.has_wired_staff_role(auth.uid())
    and exists(select 1 from public.profiles h where h.id=auth.uid() and not h.is_test_bot)
    and d.bot_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid and q.status='pending' and (
      (d.action='comment' and d.context->>'source'='openai_comment' and c.name in ('Wired','Sample Community'))
      or (d.action='post' and d.context->>'source'='openai_rune_post')
    )
  order by q.created_at limit 25;
$function$;

create function public.wired_claim_rune_post(request_token text)
returns jsonb language plpgsql security definer set search_path='' as $claim$
declare
  rune constant uuid := '9abab4e9-5a16-448e-adb6-778dd4986732';
  candidate record;
  decision uuid;
  topics text[] := array['Welcome and a WIRED tip','Yokai folklore and a discussion prompt','A casual community event idea','An approachable Yokai care or duel tip'];
begin
  if not public.wired_verify_bot_scheduler_token(request_token) then
    return jsonb_build_object('authorized',false);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('wired_rune_post_claim',0));
  if not exists(select 1 from public.wired_bot_scheduler_control where enabled)
    or exists (select 1 from public.wired_bot_decisions d where d.bot_id=rune and d.context->>'source'='openai_rune_post' and d.created_at>now()-interval '23 hours')
    or exists (select 1 from public.wired_bot_action_queue q join public.wired_bot_decisions d on d.id=q.decision_id
      where d.bot_id=rune and d.context->>'source'='openai_rune_post' and q.status='pending')
  then return jsonb_build_object('authorized',true); end if;
  select c.id,c.name,s.personality into candidate
  from public.community_members m
  join public.communities c on c.id=m.community_id
  join public.wired_bot_state s on s.bot_id=m.user_id and s.enabled
  join public.profiles p on p.id=s.bot_id and p.is_test_bot
  join auth.users u on u.id=p.id
  where m.user_id=rune and not m.banned and coalesce(m.banned_until,'-infinity')<=now()
    and coalesce(u.banned_until,'-infinity')<=now()
    and c.visibility='public' and c.allow_test_bots
    and not exists (select 1 from public.community_bans b where b.community_id=c.id and b.user_id=rune and (b.expires_at is null or b.expires_at>now()))
  order by (select max(d.created_at) from public.wired_bot_decisions d where d.bot_id=rune
     and d.context->>'source'='openai_rune_post' and d.context->>'community_id'=c.id::text) nulls first,
     (c.name='Wired') desc,c.id
  limit 1;
  if not found then return jsonb_build_object('authorized',true); end if;
  insert into public.wired_bot_decisions(bot_id,action,context)
  values(rune,'post',jsonb_build_object('source','openai_rune_post','community_id',candidate.id))
  returning id into decision;
  return jsonb_build_object('authorized',true,'decision_id',decision,'community_id',candidate.id,
    'community',candidate.name,'personality',candidate.personality,'topic',topics[1+floor(random()*4)::int]);
end
$claim$;
revoke all on function public.wired_claim_rune_post(text) from public, anon, authenticated;
grant execute on function public.wired_claim_rune_post(text) to service_role;

create function public.wired_rune_communities()
returns table(community_id uuid, name text, joined boolean)
language sql stable security definer set search_path='' as $list$
  select c.id,c.name::text,m.user_id is not null from public.communities c
  left join public.community_members m on m.community_id=c.id and m.user_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid
  where auth.uid() is not null and private.has_wired_staff_role(auth.uid())
    and exists(select 1 from public.profiles h where h.id=auth.uid() and not h.is_test_bot)
    and c.visibility='public' and c.allow_test_bots
    and (m.user_id is null or (not m.banned and coalesce(m.banned_until,'-infinity')<=now()))
    and not exists (select 1 from public.community_bans b where b.community_id=c.id and b.user_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid and (b.expires_at is null or b.expires_at>now()))
  order by c.name,c.id;
$list$;

create function public.wired_join_rune_community(p_community uuid)
returns void language plpgsql security definer set search_path='' as $join$
declare rune constant uuid := '9abab4e9-5a16-448e-adb6-778dd4986732';
begin
  if auth.uid() is null or not private.has_wired_staff_role(auth.uid())
    or not exists(select 1 from public.profiles h where h.id=auth.uid() and not h.is_test_bot)
  then raise exception 'Only a human WIRED owner or administrator can add Rune.'; end if;
  perform 1 from public.communities c where c.id=p_community and c.visibility='public' and c.allow_test_bots for share;
  if not found or exists(select 1 from public.community_bans b where b.community_id=p_community and b.user_id=rune and (b.expires_at is null or b.expires_at>now()))
    or exists(select 1 from public.community_members m where m.community_id=p_community and m.user_id=rune and (m.banned or coalesce(m.banned_until,'-infinity')>now()))
  then raise exception 'This community is unavailable to Rune.'; end if;
  insert into public.community_members(community_id,user_id,role) values(p_community,rune,'member')
  on conflict do nothing;
  insert into public.inbound_chat_settings(user_id,community_id,permission) values(rune,p_community,'disabled')
  on conflict (user_id,community_id) do update set permission='disabled';
end
$join$;
revoke all on function public.wired_rune_communities() from public, anon, service_role;
revoke all on function public.wired_join_rune_community(uuid) from public, anon, service_role;
grant execute on function public.wired_rune_communities(), public.wired_join_rune_community(uuid) to authenticated;
