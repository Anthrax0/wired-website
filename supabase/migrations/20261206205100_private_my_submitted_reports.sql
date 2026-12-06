-- Applied to WIRED hosted Supabase as private_my_submitted_reports.
create or replace function wired_profile_moderation.my_submitted_reports(p_offset integer default 0)
returns table(report_id uuid, report_kind text, category text, report_status text, submitted_at timestamptz)
language sql stable security definer set search_path = ''
as $$
 select r.id, case when r.message_id is not null then 'Chat message' else 'Member profile' end,
 split_part(r.reason, E'\n\n', 1),
 case when r.status = 'resolved' then 'Resolved' else 'Pending review' end,
 r.created_at
 from public.member_profile_reports r
 where (select auth.uid()) is not null and r.reporter_id = (select auth.uid())
 order by r.created_at desc, r.id desc
 limit 21 offset greatest(coalesce(p_offset,0),0)
$$;
revoke all on function wired_profile_moderation.my_submitted_reports(integer) from public, anon;
grant execute on function wired_profile_moderation.my_submitted_reports(integer) to authenticated;
create or replace function public.wired_my_submitted_reports(p_offset integer default 0)
returns table(report_id uuid, report_kind text, category text, report_status text, submitted_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from wired_profile_moderation.my_submitted_reports(p_offset) $$;
revoke all on function public.wired_my_submitted_reports(integer) from public, anon;
grant execute on function public.wired_my_submitted_reports(integer) to authenticated;
