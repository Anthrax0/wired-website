create table wired_private.community_contests (
 id uuid primary key default gen_random_uuid(), community_id uuid not null references public.communities(id) on delete restrict,
 creator_id uuid not null references public.profiles(id) on delete restrict,
 title text not null check(char_length(title) between 1 and 120), description text not null default '' check(char_length(description)<=3000),
 entries_end timestamptz not null, voting_end timestamptz not null check(voting_end>entries_end),
 prize integer not null default 0 check(prize between 0 and 10000),
 status text not null default 'open' check(status in ('open','closed','cancelled')),
 winner_id uuid references public.profiles(id) on delete restrict, created_at timestamptz not null default now()
);
create table wired_private.community_contest_entries (
 contest_id uuid not null references wired_private.community_contests(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete restrict,
 post_id uuid not null references public.posts(id) on delete cascade, created_at timestamptz not null default now(),
 primary key(contest_id,user_id),unique(contest_id,post_id)
);
create table wired_private.community_contest_votes (
 contest_id uuid not null references wired_private.community_contests(id) on delete cascade,
 voter_id uuid not null references public.profiles(id) on delete cascade,
 entrant_id uuid not null, primary key(contest_id,voter_id),check(voter_id<>entrant_id),
 foreign key(contest_id,entrant_id) references wired_private.community_contest_entries(contest_id,user_id) on delete cascade
);
alter table wired_private.community_contests enable row level security;
alter table wired_private.community_contest_entries enable row level security;
alter table wired_private.community_contest_votes enable row level security;
revoke all on wired_private.community_contests,wired_private.community_contest_entries,wired_private.community_contest_votes from public,anon,authenticated;
create or replace function wired_private.community_contests_action(p_community_id uuid,p_action text,p_contest_id uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); staff boolean; c wired_private.community_contests%rowtype; target uuid; post uuid; win uuid; prize_amount integer; entry_end timestamptz; vote_end timestamptz; balance bigint;
begin
 if actor is null or not wired_private.can_access_saved_community_posts(p_community_id) then raise exception 'Community membership required' using errcode='42501'; end if;
 staff:=public.can_moderate_community(p_community_id);
 if p_action='create' then
  if not staff then raise exception 'Community staff required' using errcode='42501'; end if;
  prize_amount:=coalesce((p_payload->>'prize')::integer,0);
  entry_end:=(p_payload->>'entries_end')::timestamptz;vote_end:=(p_payload->>'voting_end')::timestamptz;
  if entry_end is null or vote_end is null or entry_end<=now() or vote_end<=entry_end or vote_end>now()+interval '90 days' or prize_amount not between 0 and 10000 then raise exception 'Choose valid deadlines within 90 days and a prize between 0 and 10000'; end if;
  perform 1 from public.profiles where id=actor for update;
  select coalesce(sum(amount),0) into balance from public.global_wallet_transactions where user_id=actor;
  if balance<prize_amount then raise exception 'Not enough points to fund this prize'; end if;
  if (select count(*) from wired_private.community_contests where community_id=p_community_id and status='open')>=10 then raise exception 'Up to 10 open contests per community'; end if;
  insert into wired_private.community_contests(community_id,creator_id,title,description,entries_end,voting_end,prize) values(p_community_id,actor,btrim(coalesce(p_payload->>'title','')),btrim(coalesce(p_payload->>'description','')),entry_end,vote_end,prize_amount) returning * into c;
  if prize_amount>0 then insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(actor,-prize_amount,'purchase',c.id::text,'Contest prize escrow'); end if;
 elsif p_action<>'list' then
  select * into c from wired_private.community_contests where id=p_contest_id and community_id=p_community_id for update;
  if not found or c.status<>'open' then raise exception 'Contest unavailable or already finalized'; end if;
  if p_action='enter' then
   if now()>=c.entries_end or actor=c.creator_id or exists(select 1 from public.profiles where id=actor and is_test_bot) then raise exception 'Entry period ended or member ineligible'; end if;
   post:=(p_payload->>'post_id')::uuid;
   if not exists(select 1 from public.posts p where p.id=post and p.community_id=p_community_id and p.author_id=actor and not p.removed) then raise exception 'Choose your own visible community post'; end if;
   if (select count(*) from wired_private.community_contest_entries where contest_id=c.id)>=100 and not exists(select 1 from wired_private.community_contest_entries where contest_id=c.id and user_id=actor) then raise exception 'Contest has reached 100 entries'; end if;
   insert into wired_private.community_contest_entries(contest_id,user_id,post_id) values(c.id,actor,post) on conflict(contest_id,user_id) do update set post_id=excluded.post_id;
  elsif p_action='vote' then
   if now()<c.entries_end or now()>=c.voting_end or actor=c.creator_id or exists(select 1 from public.profiles where id=actor and is_test_bot) then raise exception 'Voting is closed or member ineligible'; end if;
   target:=(p_payload->>'entrant_id')::uuid;
   if actor=target or not public.wired_can_interact_with(target) or not private.wired_active_community_member(p_community_id,target) or not exists(select 1 from wired_private.community_contest_entries e join public.posts p on p.id=e.post_id where e.contest_id=c.id and e.user_id=target and p.community_id=p_community_id and p.author_id=target and not p.removed) then raise exception 'Choose an eligible entry other than your own'; end if;
   insert into wired_private.community_contest_votes(contest_id,voter_id,entrant_id) values(c.id,actor,target) on conflict(contest_id,voter_id) do update set entrant_id=excluded.entrant_id;
  elsif p_action in ('close','cancel') then
   if not staff then raise exception 'Community staff required' using errcode='42501'; end if;
   if p_action='close' then
    if now()<c.voting_end then raise exception 'Voting has not ended'; end if;
    select e.user_id into win from wired_private.community_contest_entries e join public.posts p on p.id=e.post_id and p.author_id=e.user_id and not p.removed and p.community_id=p_community_id
    join wired_private.community_contest_votes v on v.contest_id=e.contest_id and v.entrant_id=e.user_id
    where e.contest_id=c.id and private.wired_active_community_member(p_community_id,e.user_id) and private.wired_active_community_member(p_community_id,v.voter_id)
    and not exists(select 1 from public.profiles pr where pr.id in (e.user_id,v.voter_id) and pr.is_test_bot)
    group by e.user_id,e.created_at order by count(*) desc,e.created_at,e.user_id limit 1;
   end if;
   update wired_private.community_contests set status=case when p_action='cancel' then 'cancelled' else 'closed' end,winner_id=win where id=c.id;
   if c.prize>0 then insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(coalesce(win,c.creator_id),c.prize,'earn',c.id::text,case when win is null then 'Contest prize refund' else 'Contest winner prize' end); end if;
  else raise exception 'Invalid contest action'; end if;
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (
 select c1.id,c1.title,c1.description,c1.creator_id,c1.entries_end,c1.voting_end,c1.prize,c1.status,c1.winner_id,c1.created_at,staff as can_manage,
 (select coalesce(jsonb_agg(jsonb_build_object('user_id',e.user_id,'post_id',e.post_id,'title',p.title,'name',coalesce(cp.nickname,pr.username)) order by e.created_at,e.user_id),'[]'::jsonb)
 from wired_private.community_contest_entries e join public.posts p on p.id=e.post_id and p.author_id=e.user_id and p.community_id=p_community_id and not p.removed
 join public.profiles pr on pr.id=e.user_id left join public.community_profiles cp on cp.user_id=e.user_id and cp.community_id=p_community_id
 where e.contest_id=c1.id and private.wired_active_community_member(p_community_id,e.user_id) and public.wired_can_interact_with(e.user_id)) as entries,
 (select entrant_id from wired_private.community_contest_votes where contest_id=c1.id and voter_id=actor) as my_vote
 from wired_private.community_contests c1 where c1.community_id=p_community_id order by (c1.status='open') desc,c1.created_at desc limit 30) r);
end; $$;
revoke all on function wired_private.community_contests_action(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function wired_private.community_contests_action(uuid,text,uuid,jsonb) to authenticated;
create or replace function public.wired_community_contests(p_community_id uuid,p_action text default 'list',p_contest_id uuid default null,p_payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select wired_private.community_contests_action(p_community_id,p_action,p_contest_id,p_payload); $$;
revoke all on function public.wired_community_contests(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.wired_community_contests(uuid,text,uuid,jsonb) to authenticated;;
