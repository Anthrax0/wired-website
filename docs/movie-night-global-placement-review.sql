-- Apply before deploying the matching frontend. Existing Watch Parties retain their
-- current Home placement; new events are community-only unless staff opt in.
begin;
alter table public.community_events add column if not exists show_on_global_home boolean;
update public.community_events set show_on_global_home=(category='watch-party') where show_on_global_home is null;
alter table public.community_events alter column show_on_global_home set default false;
alter table public.community_events alter column show_on_global_home set not null;
alter table public.community_events add constraint community_events_home_watch_only check (not show_on_global_home or category='watch-party');
create index if not exists community_events_global_movie_nights_idx
on public.community_events (community_id,starts_at) where show_on_global_home and category='watch-party' and cancelled_at is null;
-- Existing RLS remains in force. This changes discovery placement, not membership,
-- room visibility, RSVP permissions or the invitation/approval requirement.
commit;
