create or replace function wired_profile_moderation.community_analytics(p_community_id uuid,p_days integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); today date:=(statement_timestamp() at time zone 'UTC')::date; start_day date; start_at timestamptz;
begin
 if actor is null or p_community_id is null or not public.can_moderate_community(p_community_id) or not exists(select 1 from public.communities where id=p_community_id) or exists(select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor and (b.expires_at is null or b.expires_at>now())) then raise exception 'Community staff access required' using errcode='42501'; end if;
 if p_days is null or p_days not in (7,30,90) then raise exception 'Invalid analytics period' using errcode='22023'; end if;
 start_day:=today-p_days+1;start_at:=start_day::timestamp at time zone 'UTC';
 return (
 with members as materialized (
  select m.user_id,m.joined_at,coalesce(p.is_test_bot,false) as bot
  from public.community_members m join public.profiles p on p.id=m.user_id
  where m.community_id=p_community_id and not coalesce(m.banned,false) and (m.banned_until is null or m.banned_until<=now())
   and not exists(select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=m.user_id and (b.expires_at is null or b.expires_at>now()))
 ), activity as materialized (
  select p.author_id as uid,p.created_at as ts,'posts'::text as kind from public.posts p where p.community_id=p_community_id and not p.removed and p.created_at>=start_at
  union all select c.author_id,c.created_at,'comments' from public.post_comments c join public.posts p on p.id=c.post_id where p.community_id=p_community_id and not p.removed and c.created_at>=start_at
  union all select c.user_id,c.created_at,'checkins' from public.community_checkins c where c.community_id=p_community_id and c.created_at>=start_at
  union all select m.author_id,m.created_at,'chat' from public.messages m join public.threads t on t.id=m.thread_id where t.community_id=p_community_id and t.kind='community' and not t.direct_archived and not wired_profile_moderation.public_room_restricted(t.id,'hidden') and m.unsent_at is null and m.created_at>=start_at
 ), activity_daily as (
  select (a.ts at time zone 'UTC')::date as day,count(*) filter(where a.kind='posts') as posts,count(*) filter(where a.kind='comments') as comments,count(*) filter(where a.kind='checkins') as checkins,count(*) filter(where a.kind='chat') as chat,count(distinct a.uid) filter(where m.user_id is not null and not m.bot) as active_humans,count(*) filter(where pr.is_test_bot) as bot_actions
  from activity a left join members m on m.user_id=a.uid left join public.profiles pr on pr.id=a.uid group by 1
 ), joins_daily as (
  select (joined_at at time zone 'UTC')::date as day,count(*) as joins from members where joined_at>=start_at group by 1
 ), moderation as (
  select (created_at at time zone 'UTC')::date as day,count(*) as actions from public.moderation_actions where community_id=p_community_id and created_at>=start_at group by 1
 ), days as (
  select start_day+i as day from generate_series(0,p_days-1) i
 ), series as (
  select d.day,coalesce(j.joins,0) as joins,coalesce(a.posts,0) as posts,coalesce(a.comments,0) as comments,coalesce(a.checkins,0) as checkins,coalesce(a.chat,0) as chat,coalesce(a.active_humans,0) as active_humans,coalesce(a.bot_actions,0) as bot_actions,coalesce(m.actions,0) as moderation
  from days d left join activity_daily a using(day) left join joins_daily j using(day) left join moderation m using(day)
 )
 select jsonb_build_object(
 'members',(select count(*) from members),
 'human_members',(select count(*) from members where not bot),
 'bot_members',(select count(*) from members where bot),
 'active_humans',(select count(distinct a.uid) from activity a join members m on m.user_id=a.uid where not m.bot),
 'joins',(select sum(joins) from series),'posts',(select sum(posts) from series),'comments',(select sum(comments) from series),'checkins',(select sum(checkins) from series),'chat',(select sum(chat) from series),'bot_actions',(select sum(bot_actions) from series),'moderation',(select sum(moderation) from series),
 'open_reports',(select count(*) from public.reports r where r.reported_community_id=p_community_id and r.status='open' and r.app_review_only is false and r.target_type='post'),
 'series',(select jsonb_agg(to_jsonb(s) order by day) from series)
 ));
end; $$;
revoke all on function wired_profile_moderation.community_analytics(uuid,integer) from public,anon,authenticated;
grant execute on function wired_profile_moderation.community_analytics(uuid,integer) to authenticated;
create or replace function public.wired_community_analytics(p_community_id uuid,p_days integer default 7)
returns jsonb language sql stable security invoker set search_path='' as $$ select wired_profile_moderation.community_analytics(p_community_id,p_days); $$;
revoke all on function public.wired_community_analytics(uuid,integer) from public,anon,authenticated;
grant execute on function public.wired_community_analytics(uuid,integer) to authenticated;;
