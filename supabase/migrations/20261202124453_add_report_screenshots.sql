alter table public.member_profile_reports
 add column screenshot_data text check (
  screenshot_data is null or
  (octet_length(screenshot_data) <= 4194330 and screenshot_data ~ '^data:image/(png;base64,iVBORw0KGgo|jpeg;base64,/9j/|webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ)[A-Za-z0-9+/]*={0,2}$')
 ),
 add column has_screenshot boolean generated always as (screenshot_data is not null) stored;

alter table public.reports
 add column screenshot_data text check (
  screenshot_data is null or
  (octet_length(screenshot_data) <= 4194330 and screenshot_data ~ '^data:image/(png;base64,iVBORw0KGgo|jpeg;base64,/9j/|webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ)[A-Za-z0-9+/]*={0,2}$')
 ),
 add column has_screenshot boolean generated always as (screenshot_data is not null) stored;

grant insert (screenshot_data) on public.member_profile_reports to authenticated;

create policy "Attached post reports require community membership"
on public.reports as restrictive for insert to authenticated
with check (
 screenshot_data is null or (
  target_type = 'post' and exists (
   select 1 from public.posts p
   where p.id::text = reports.target_id and not p.removed
    and p.author_id <> (select auth.uid())
    and public.is_community_member(p.community_id)
    and private.wired_active_community_member(p.community_id, (select auth.uid()))
  )
 )
);

create function wired_profile_moderation.keep_report_screenshot()
returns trigger language plpgsql set search_path = '' as $$
begin
 if new.screenshot_data is distinct from old.screenshot_data then
  raise exception 'Report screenshots cannot be changed after submission.';
 end if;
 return new;
end;
$$;
revoke all on function wired_profile_moderation.keep_report_screenshot() from public, anon, authenticated;

create trigger keep_report_screenshot before update of screenshot_data on public.reports
for each row execute function wired_profile_moderation.keep_report_screenshot();
