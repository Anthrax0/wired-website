-- REVIEW ONLY: install through a generated Supabase migration after staging tests.
-- Service-only RPC. The edge function must authenticate uid using auth.getUser.
create or replace function public.wired_hyperbeam_handoff(tid uuid, uid uuid, expected_session uuid, recipient uuid, operation text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  room private.wired_hyperbeam_rooms%rowtype;
begin
  if uid is null or expected_session is null or recipient is null or operation is null or operation not in ('transfer_host','claim_host') then
    return jsonb_build_object('state','forbidden');
  end if;
  perform set_config('request.jwt.claim.sub',uid::text,true);
  if not private.wired_watch_party_access(tid,uid) then
    return jsonb_build_object('state','forbidden');
  end if;
  -- Lock the recipient membership before the room, following the YouTube handoff ordering.
  perform 1 from public.thread_members where thread_id=tid and user_id=recipient and hidden_at is null for share;
  if not found then return jsonb_build_object('state','invalid_member'); end if;
  perform pg_advisory_xact_lock(hashtextextended('wired-hyperbeam-room:' || tid,0));
  select * into room from private.wired_hyperbeam_rooms where thread_id=tid for update;
  if not found or room.session_id is distinct from expected_session or room.expires_at <= clock_timestamp()
    or room.embed_url is null or room.setup_private then
    return jsonb_build_object('state','changed');
  end if;
  if not private.wired_watch_party_access(tid,uid) or not private.wired_watch_party_access(tid,recipient)
    or not private.wired_watch_party_continues(tid,room.host_id,room.cohosts)
    or not (recipient = any(room.cohosts)) then
    return jsonb_build_object('state','forbidden');
  end if;
  if operation='transfer_host' then
    if room.host_id is distinct from uid or recipient=uid then return jsonb_build_object('state','forbidden'); end if;
  else
    if recipient is distinct from uid or room.host_id=uid or exists(
      select 1 from public.thread_members where thread_id=tid and user_id=room.host_id and hidden_at is null
    ) then return jsonb_build_object('state','forbidden'); end if;
  end if;
  -- Change ownership only; keep the existing VM, provider token, URL, lifetime and public preview.
  update private.wired_hyperbeam_rooms set host_id=recipient, cohosts=array_remove(cohosts,recipient)
    where thread_id=tid and session_id=expected_session;
  if not found then return jsonb_build_object('state','changed'); end if;
  return jsonb_build_object('state','transferred','host_id',recipient,'session_id',expected_session);
end;
$$;
revoke all on function public.wired_hyperbeam_handoff(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wired_hyperbeam_handoff(uuid,uuid,uuid,uuid,text) to service_role;
