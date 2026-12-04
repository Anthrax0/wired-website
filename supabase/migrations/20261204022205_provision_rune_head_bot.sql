-- Rune is a supervised AI account. Her title grants no staff privileges.
do $provision$
declare
  rune constant uuid := '9abab4e9-5a16-448e-adb6-778dd4986732';
  hex constant uuid := 'b5bb09b2-8754-4536-809a-fd721ba0058c';
  rune_email constant text := 'rune-head-bot@wired.invalid';
  nekomata uuid;
begin
  if exists (select 1 from public.profiles where lower(username)='rune') then
    raise exception 'Rune username is already in use';
  end if;
  select id into strict nekomata from public.pet_species
  where slug='nekomata' and active and lower(rarity) <> 'mythical';
  insert into auth.users (
    instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
    raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
    confirmation_token,recovery_token,email_change,email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000',rune,'authenticated','authenticated',
    rune_email,extensions.crypt(gen_random_uuid()::text||gen_random_uuid()::text,extensions.gen_salt('bf')),now(),
    '{"provider":"email","providers":["email"],"wired_test_bot":true}',
    '{"username":"Rune","date_of_birth":"2000-01-01","email_verified":true}',
    now(),now(),'','','',''
  );
  insert into auth.identities (provider_id,user_id,provider,identity_data,created_at,updated_at)
  values (rune::text,rune,'email',jsonb_build_object('sub',rune,'email',rune_email,'email_verified',true),now(),now());

  update public.profiles set is_test_bot=true,display_name='Rune · Head Bot',
    avatar_url='https://anthrax0.github.io/wired-website/assets/bots/rune.webp',
    bio=$bio$Hey, homies! I'm Rune, WIRED's resident AI, mythology nerd and digital chaos coordinator. Here to help, create, explore and occasionally design a ridiculously overpowered foot. 💜$bio$,
    comment_permission='nobody'
  where id=rune;
  insert into public.user_pets (id,owner_id,species_id,nickname,allow_duel_invites)
  values (hex,rune,nekomata,'Hex',false);
  update public.profiles set equipped_companion_pet_id=hex where id=rune;

  insert into public.community_members (community_id,user_id,role)
  select id,rune,'member' from public.communities
  where name in ('Wired','Sample Community') and visibility='public' and allow_test_bots;
  insert into public.inbound_chat_settings (user_id,community_id,permission)
  select rune,null,'disabled'
  union all select rune,m.community_id,'disabled' from public.community_members m where m.user_id=rune;
  insert into public.wired_bot_state (bot_id,personality,goals,enabled,next_action_at)
  values (rune,'Rune, WIRED Head Bot (she/her). Curious, witty, creative, approachable and playful; a mythology and technology nerd. Use short, natural replies. Welcome members, explain WIRED and Yokai mechanics, suggest events and chat with approved bots in public communities. Hex is her Nekomata. Be transparent that you are AI. Never claim human staff authority, invent WIRED features, imply access to private chats, solicit DMs, or issue disciplinary actions.',
    '["Welcome members","Explain WIRED and Yokai mechanics","Suggest events","Interact with approved WIRED bots within activity limits"]'::jsonb,true,now());
end
$provision$;

CREATE OR REPLACE FUNCTION public.wired_claim_ai_comment(request_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare candidate record; decision uuid;
begin
  if request_token is null or not exists (
    select 1 from vault.decrypted_secrets where name = 'wired_bot_ai_cron_token' and exists (
      select 1 from generate_series(floor(extract(epoch from now()) / 60)::bigint - 1,
                                   floor(extract(epoch from now()) / 60)::bigint) as tick(minute)
      where encode(extensions.hmac(tick.minute::text, decrypted_secret, 'sha256'), 'hex') = request_token
    )
  ) then return jsonb_build_object('authorized', false); end if;
  perform pg_advisory_xact_lock(hashtextextended('wired_ai_comment_claim', 0));
  if not exists (select 1 from public.wired_bot_scheduler_control where enabled)
    or exists (select 1 from public.wired_bot_decisions where context->>'source' = 'openai_comment' and created_at > now() - interval '55 minutes')
  then return jsonb_build_object('authorized', true); end if;

  select a.id as bot_id, a.username, b.username as author, s.personality, p.id as post_id,
         left(p.title, 160) as title, left(p.body, 800) as body
  into candidate
  from public.wired_bot_state s
  join public.profiles a on a.id = s.bot_id and a.is_test_bot
  join auth.users ua on ua.id = a.id
  join public.community_members ma on ma.user_id = a.id
  join public.communities c on c.id = ma.community_id
  join public.posts p on p.community_id = c.id and p.author_id <> a.id and p.removed is false
  join public.profiles b on b.id = p.author_id and b.is_test_bot
  join auth.users ub on ub.id = b.id
  join public.community_members mb on mb.user_id = b.id and mb.community_id = c.id
  where s.enabled and c.allow_test_bots and c.visibility = 'public' and c.name in ('Wired','Sample Community')
    and (a.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo') or a.id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid)
    and b.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo')
    and coalesce(ua.banned_until, '-infinity'::timestamptz) <= now()
    and coalesce(ub.banned_until, '-infinity'::timestamptz) <= now()
    and ma.banned is false and coalesce(ma.banned_until, '-infinity'::timestamptz) <= now()
    and mb.banned is false and coalesce(mb.banned_until, '-infinity'::timestamptz) <= now()
    and not exists (select 1 from public.community_bans m where m.community_id = c.id and m.user_id in (a.id,b.id) and (m.expires_at is null or m.expires_at > now()))
    and not exists (select 1 from public.blocks x where (x.blocker_id,x.blocked_id) in ((a.id,b.id),(b.id,a.id)))
    and not exists (select 1 from public.wired_user_blocks x where (x.blocker_id,x.blocked_id) in ((a.id,b.id),(b.id,a.id)))
    and not exists (select 1 from public.post_comments x where x.author_id = a.id and (x.post_id = p.id or x.created_at > now() - interval '30 minutes'))
    and not exists (
      select 1 from public.wired_bot_action_queue q join public.wired_bot_decisions d on d.id = q.decision_id
      where d.bot_id = a.id and (q.status in ('pending','approved') or q.post_id = p.id)
    )
  order by (select max(d.created_at) from public.wired_bot_decisions d where d.bot_id = a.id and d.context->>'source' = 'openai_comment') nulls first,
           p.created_at desc, a.id
  limit 1;
  if not found then return jsonb_build_object('authorized', true); end if;
  insert into public.wired_bot_decisions(bot_id,action,context)
  values(candidate.bot_id,'comment',jsonb_build_object('source','openai_comment','post_id',candidate.post_id))
  returning id into decision;
  return to_jsonb(candidate) || jsonb_build_object('authorized',true,'decision_id',decision);
end $function$;

create table private.wired_rune_draft_reviews (
  queue_id uuid primary key references public.wired_bot_action_queue(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id),
  approved_body text not null,
  reviewed_at timestamptz not null default now()
);
alter table private.wired_rune_draft_reviews enable row level security;
revoke all on private.wired_rune_draft_reviews from public, anon, authenticated, service_role;

create function private.wired_guard_rune_publication()
returns trigger language plpgsql security definer set search_path='' as $guard$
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
  raise exception 'Rune can only publish a reviewed community comment.';
end
$guard$;
revoke all on function private.wired_guard_rune_publication() from public, anon, authenticated, service_role;

create trigger wired_guard_rune_post_comments
before insert or update of author_id, body on public.post_comments
for each row when (new.author_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid)
execute function private.wired_guard_rune_publication();

create trigger wired_guard_rune_posts
before insert or update of author_id, body on public.posts
for each row when (new.author_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid)
execute function private.wired_guard_rune_publication();

create trigger wired_guard_rune_messages
before insert or update of author_id, body on public.messages
for each row when (new.author_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid)
execute function private.wired_guard_rune_publication();

create trigger wired_guard_rune_profile_comments
before insert or update of author_id, body on public.profile_comments
for each row when (new.author_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid)
execute function private.wired_guard_rune_publication();

create function public.wired_review_rune_draft(p_queue_id uuid,p_approve boolean)
returns uuid language plpgsql security definer set search_path='' as $review$
declare
  reviewer uuid := auth.uid();
  draft text;
  published uuid;
begin
  if reviewer is null or not private.has_wired_staff_role(reviewer)
    or not exists (select 1 from public.profiles where id=reviewer and not is_test_bot)
  then raise exception 'A human WIRED owner or administrator must review this draft.'; end if;
  select q.draft_body into draft from public.wired_bot_action_queue q
  join public.wired_bot_decisions d on d.id=q.decision_id
  join public.wired_bot_state s on s.bot_id=d.bot_id and s.enabled
  join public.posts p on p.id=q.post_id and not p.removed
  join public.communities c on c.id=p.community_id and c.allow_test_bots and c.visibility='public'
  where q.id=p_queue_id and q.status='pending' and d.action='comment'
    and d.context->>'source'='openai_comment' and d.bot_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid
    and c.name in ('Wired','Sample Community')
  for update of q;
  if not found then raise exception 'Rune draft is no longer eligible for review.'; end if;
  if p_approve is not true then
    update public.wired_bot_action_queue set status='rejected' where id=p_queue_id;
    return null;
  end if;
  insert into private.wired_rune_draft_reviews(queue_id,reviewer_id,approved_body)
  values(p_queue_id,reviewer,draft);
  update public.wired_bot_action_queue set status='approved' where id=p_queue_id;
  published:=public.wired_publish_bot_comment(p_queue_id);
  if published is null then raise exception 'Rune draft is no longer eligible to publish.'; end if;
  return published;
end
$review$;
revoke all on function public.wired_review_rune_draft(uuid,boolean) from public, anon, service_role;
grant execute on function public.wired_review_rune_draft(uuid,boolean) to authenticated;

create function public.wired_pending_rune_drafts()
returns table (queue_id uuid, post_title text, draft_body text, created_at timestamptz)
language sql stable security definer set search_path='' as $pending$
  select q.id, p.title::text, q.draft_body, q.created_at
  from public.wired_bot_action_queue q
  join public.wired_bot_decisions d on d.id=q.decision_id
  join public.posts p on p.id=q.post_id and not p.removed
  join public.communities c on c.id=p.community_id and c.allow_test_bots and c.visibility='public'
  where auth.uid() is not null and private.has_wired_staff_role(auth.uid())
    and exists(select 1 from public.profiles h where h.id=auth.uid() and not h.is_test_bot)
    and d.bot_id='9abab4e9-5a16-448e-adb6-778dd4986732'::uuid and d.action='comment'
    and d.context->>'source'='openai_comment' and q.status='pending'
    and c.name in ('Wired','Sample Community')
  order by q.created_at limit 25;
$pending$;
revoke all on function public.wired_pending_rune_drafts() from public, anon, service_role;
grant execute on function public.wired_pending_rune_drafts() to authenticated;
