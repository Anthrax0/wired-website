alter table public.member_profile_reports
  add column message_id bigint,
  add column message_excerpt text;

grant insert (message_id), select (message_id, message_excerpt)
  on public.member_profile_reports to authenticated;

create unique index member_profile_reports_open_profile_dedup
  on public.member_profile_reports (reporter_id, member_id, scope, community_id)
  nulls not distinct where status = 'open' and message_id is null;
drop index public.member_profile_reports_open_dedup;

create unique index member_profile_reports_open_message_dedup
  on public.member_profile_reports (reporter_id, message_id)
  where status = 'open' and message_id is not null;

create function wired_profile_moderation.capture_flagged_chat_message()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  select m.author_id, t.community_id,
         left(coalesce(nullif(m.body, ''), case
           when m.image_path is not null then '[Image attachment]'
           when m.voice_path is not null then '[Voice clip]'
           else '[Message]'
         end), 4000)
    into new.member_id, new.community_id, new.message_excerpt
    from public.messages m
    join public.threads t on t.id = m.thread_id
    where m.id = new.message_id
      and m.unsent_at is null
      and m.author_id <> auth.uid()
      and public.is_thread_member(m.thread_id)
      and (t.community_id is null
        or wired_profile_moderation.can_submit_in(t.community_id, auth.uid()));
  if not found then
    raise exception 'This message is unavailable to flag.' using errcode = '42501';
  end if;
  new.scope := case when new.community_id is null then 'app' else 'community' end;
  return new;
end;
$$;

revoke execute on function wired_profile_moderation.capture_flagged_chat_message() from public, anon, authenticated;

create trigger capture_flagged_chat_message
before insert on public.member_profile_reports
for each row when (new.message_id is not null)
execute function wired_profile_moderation.capture_flagged_chat_message();

create policy submit_chat_message_reports on public.member_profile_reports
for insert to authenticated with check (
  message_id is not null
  and reporter_id = (select auth.uid())
  and (community_id is null
    or wired_profile_moderation.can_submit_in(community_id, (select auth.uid())))
);
