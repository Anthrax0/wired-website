create table private.wired_youtube_search_quota (day date not null, actor uuid not null, requests integer not null default 0, primary key(day,actor));
alter table private.wired_youtube_search_quota enable row level security;
revoke all on private.wired_youtube_search_quota from public,anon,authenticated;
create function public.wired_reserve_youtube_search(p_actor uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare today date := (statement_timestamp() at time zone 'America/Los_Angeles')::date; total bigint; used integer;
begin
 if p_actor is null then return false; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('wired-youtube-search-quota:'||today::text,0));
 delete from private.wired_youtube_search_quota where day<today-2;
 select coalesce(sum(requests),0) into total from private.wired_youtube_search_quota where day=today;
 select coalesce(max(requests),0) into used from private.wired_youtube_search_quota where day=today and actor=p_actor;
 if total>=90 or used>=10 then return false; end if;
 insert into private.wired_youtube_search_quota(day,actor,requests) values(today,p_actor,1) on conflict(day,actor) do update set requests=private.wired_youtube_search_quota.requests+1;
 return true;
end; $$;
revoke all on function public.wired_reserve_youtube_search(uuid) from public,anon,authenticated;
grant execute on function public.wired_reserve_youtube_search(uuid) to service_role;