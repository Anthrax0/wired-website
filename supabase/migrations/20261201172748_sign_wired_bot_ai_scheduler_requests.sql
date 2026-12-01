create or replace function public.wired_claim_ai_comment(request_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
    and a.username in ('Nyx','Glitch','Kuro','Tex','Raven','Echo')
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
end $$;

revoke execute on function public.wired_claim_ai_comment(text) from public, anon, authenticated;
grant execute on function public.wired_claim_ai_comment(text) to service_role;

select vault.update_secret(id, encode(extensions.gen_random_bytes(32), 'hex')) from vault.secrets where name = 'wired_bot_ai_cron_token';
select cron.schedule('wired-bot-ai-draft','40 * * * *',$cron$
select net.http_post(
 url => 'https://kovvnvvkopqkgjmcvvdw.supabase.co/functions/v1/wired-bot-ai',
 headers => jsonb_build_object('Content-Type','application/json','x-wired-bot-token',(select encode(extensions.hmac(floor(extract(epoch from now()) / 60)::bigint::text, decrypted_secret, 'sha256'), 'hex') from vault.decrypted_secrets where name='wired_bot_ai_cron_token')),
 timeout_milliseconds => 40000
) as request_id;
$cron$);
