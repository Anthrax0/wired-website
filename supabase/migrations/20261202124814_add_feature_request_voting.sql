create table public.feature_request_ballots (
 request_id uuid primary key references public.feature_requests(id) on delete cascade,
 public_title text not null check (char_length(btrim(public_title)) between 3 and 140),
 published boolean not null default true,
 created_at timestamptz not null default now()
);

create table public.feature_request_votes (
 request_id uuid not null references public.feature_request_ballots(request_id) on delete cascade,
 voter_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 primary key (request_id, voter_id)
);

alter table public.feature_request_ballots enable row level security;
alter table public.feature_request_votes enable row level security;
revoke all on public.feature_request_ballots, public.feature_request_votes from public, anon, authenticated;
grant select on public.feature_request_ballots, public.feature_request_votes to authenticated;
grant insert (request_id, public_title, published), update (public_title, published) on public.feature_request_ballots to authenticated;
grant insert (request_id), delete on public.feature_request_votes to authenticated;

create policy "Members read published ballots"
on public.feature_request_ballots for select to authenticated
using (published or (select public.is_wired_staff()));

create policy "Staff create ballots"
on public.feature_request_ballots for insert to authenticated
with check ((select public.is_wired_staff()));

create policy "Staff update ballots"
on public.feature_request_ballots for update to authenticated
using ((select public.is_wired_staff()))
with check ((select public.is_wired_staff()));

create policy "Members read their own votes"
on public.feature_request_votes for select to authenticated
using (voter_id = (select auth.uid()));

create policy "Members vote on published ballots"
on public.feature_request_votes for insert to authenticated
with check (
 voter_id = (select auth.uid()) and exists (
  select 1 from public.feature_request_ballots b
  where b.request_id = feature_request_votes.request_id and b.published
 )
);

create policy "Members remove their own votes"
on public.feature_request_votes for delete to authenticated
using (voter_id = (select auth.uid()));

create function public.list_feature_request_ballots(p_most_voted boolean, p_offset integer default 0)
returns table (request_id uuid, public_title text, vote_count bigint, voted boolean)
language sql stable security definer set search_path = '' as $$
 select b.request_id, b.public_title, count(v.voter_id),
  coalesce(bool_or(v.voter_id = (select auth.uid())), false)
 from public.feature_request_ballots b
 left join public.feature_request_votes v on v.request_id = b.request_id
 where b.published and (select auth.uid()) is not null
 group by b.request_id
 order by case when p_most_voted then count(v.voter_id) end desc,
  b.created_at desc, b.request_id desc
 limit 31 offset greatest(p_offset, 0);
$$;
revoke all on function public.list_feature_request_ballots(boolean, integer) from public, anon, authenticated;
grant execute on function public.list_feature_request_ballots(boolean, integer) to authenticated;
