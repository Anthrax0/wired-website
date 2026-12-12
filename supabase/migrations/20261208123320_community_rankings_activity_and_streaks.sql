create or replace function wired_private.community_rankings(p_community_id uuid,p_mode text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 cutoff timestamptz;
 today date := (statement_timestamp() at time zone 'UTC')::date;
begin
 if actor is null or not exists (
  select 1 from public.community_members m where m.community_id=p_community_id and m.user_id=actor
   and not coalesce(m.banned,false) and (m.banned_until is null or m.banned_until<=now())
 ) or exists (select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor and (b.expires_at is null or b.expires_at>now())) then
  raise exception 'Community membership required' using errcode='42501';
 end if;
 if p_mode is null or p_mode not in ('24h','7d','streak') then raise exception 'Invalid ranking category' using errcode='22023'; end if;
 cutoff := statement_timestamp() - case when p_mode='24h' then interval '24 hours' else interval '7 days' end;
 return (
 with members as (
  select m.user_id,coalesce(nullif(cp.nickname,''),pr.username,'WIRED member') as username
  from public.community_members m join public.profiles pr on pr.id=m.user_id
  left join public.community_profiles cp on cp.community_id=m.community_id and cp.user_id=m.user_id
  where m.community_id=p_community_id and not coalesce(m.banned,false)
   and (m.banned_until is null or m.banned_until<=now())
   and not exists (select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=m.user_id and (b.expires_at is null or b.expires_at>now()))
   and not exists (select 1 from public.wired_user_blocks b where (b.blocker_id=actor and b.blocked_id=m.user_id) or (b.blocked_id=actor and b.blocker_id=m.user_id))
   and not exists (select 1 from public.blocks b where (b.blocker_id=actor and b.blocked_id=m.user_id) or (b.blocked_id=actor and b.blocker_id=m.user_id))
 ), posts_ranked as (
  select p.author_id,p.created_at,row_number() over(partition by p.author_id,(p.created_at at time zone 'UTC')::date order by p.created_at,p.id) as n
  from public.posts p join members m on m.user_id=p.author_id
  where p_mode<>'streak' and p.community_id=p_community_id and p.removed is false and p.created_at>=date_trunc('day',cutoff at time zone 'UTC') at time zone 'UTC'
 ), comments_ranked as (
  select c.author_id,c.created_at,row_number() over(partition by c.author_id,(c.created_at at time zone 'UTC')::date order by c.created_at,c.id) as n
  from public.post_comments c join public.posts p on p.id=c.post_id join members m on m.user_id=c.author_id
  where p_mode<>'streak' and p.community_id=p_community_id and p.removed is false and c.created_at>=date_trunc('day',cutoff at time zone 'UTC') at time zone 'UTC' and (coalesce(btrim(c.body),'')<>'' or c.has_image is true)
 ), activity as (
  select author_id as user_id,count(*)*20 as score from posts_ranked where n<=3 and created_at>=cutoff group by author_id
  union all select author_id,count(*)*3 from comments_ranked where n<=5 and created_at>=cutoff group by author_id
  union all select c.user_id,coalesce(sum(c.points),0)::bigint from public.community_checkins c join members m on m.user_id=c.user_id
   where p_mode<>'streak' and c.community_id=p_community_id and c.created_at>=cutoff group by c.user_id
 ), dates as (
  select distinct c.user_id,c.checkin_date from public.community_checkins c join members m on m.user_id=c.user_id
  where p_mode='streak' and c.community_id=p_community_id and c.checkin_date<=today
 ), islands as (
  select user_id,checkin_date,checkin_date-(row_number() over(partition by user_id order by checkin_date))::int as grp from dates
 ), streaks as (
  select user_id,count(*) as score from islands group by user_id,grp having max(checkin_date)>=today-1
 ), scores as (
  select user_id,sum(score)::bigint as score from activity group by user_id union all select user_id,score from streaks
 ), ranked as (
  select m.user_id,m.username,s.score from scores s join members m using(user_id) where s.score>0 order by s.score desc,m.user_id limit 20
 )
 select coalesce(jsonb_agg(jsonb_build_object('user_id',user_id,'username',username,'score',score) order by score desc,user_id),'[]'::jsonb) from ranked
 );
end; $$;
revoke all on function wired_private.community_rankings(uuid,text) from public,anon,authenticated;
grant execute on function wired_private.community_rankings(uuid,text) to authenticated;
create or replace function public.wired_community_rankings(p_community_id uuid,p_mode text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select wired_private.community_rankings(p_community_id,p_mode);
$$;
revoke all on function public.wired_community_rankings(uuid,text) from public,anon,authenticated;
grant execute on function public.wired_community_rankings(uuid,text) to authenticated;;
