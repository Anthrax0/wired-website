create or replace function wired_profile_moderation.my_submitted_reports(p_offset integer default 0)
returns table(report_id uuid,report_kind text,category text,report_status text,submitted_at timestamptz)
language sql stable security definer set search_path=''
as $$
 select x.id,x.kind,split_part(x.reason,chr(10)||chr(10),1),case when x.status='resolved' then 'Resolved' else 'Pending review' end,x.created_at
 from (
  select r.id,case when r.message_id is not null then 'Chat message' else 'Member profile' end as kind,r.reason,r.status,r.created_at from public.member_profile_reports r where r.reporter_id=(select auth.uid())
  union all
  select r.id,'Community post'::text,r.reason,r.status,r.created_at from public.reports r where r.reporter_id=(select auth.uid()) and r.target_type='post'
 ) x where (select auth.uid()) is not null
 order by x.created_at desc,x.id desc
 limit 21 offset greatest(coalesce(p_offset,0),0)
$$;