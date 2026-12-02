create or replace function wired_profile_moderation.remove_flagged_chat_message(p_report_id uuid, p_reason text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  report public.member_profile_reports%rowtype;
  removal_reason text := btrim(p_reason);
  removed_at timestamptz := statement_timestamp();
begin
  if actor is null then
    raise exception 'Staff access required.' using errcode = '42501';
  end if;

  select r.* into report
  from public.member_profile_reports r
  where r.id = p_report_id and r.message_id is not null
    and r.member_id <> actor
    and wired_profile_moderation.can_review(r.scope, r.community_id)
  for update;
  if not found then
    raise exception 'This message report is unavailable.' using errcode = '42501';
  end if;
  if report.status <> 'open' then
    return 'closed';
  end if;
  if removal_reason is null or char_length(removal_reason) not between 1 and 500 then
    raise exception 'Enter a removal reason between 1 and 500 characters.' using errcode = '22023';
  end if;

  update public.messages m
  set body = 'Message unsent', unsent_at = removed_at, image_path = null, voice_path = null
  from public.threads t
  where t.id = m.thread_id and m.id = report.message_id and m.author_id = report.member_id
    and t.community_id is not distinct from report.community_id and m.unsent_at is null;
  if not found then
    return 'unavailable';
  end if;

  update public.member_profile_reports
  set status = 'resolved', message_removed_by = actor, message_removed_at = removed_at,
      message_removal_reason = removal_reason
  where id = report.id;

  if report.community_id is not null then
    insert into public.moderation_actions (community_id, actor_id, target_user_id, action, details)
    values (report.community_id, actor, report.member_id, 'remove_chat_message', removal_reason);
  end if;
  return 'removed';
end;
$$;
