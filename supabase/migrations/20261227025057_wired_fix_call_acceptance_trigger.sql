create or replace function private.wired_call_transition() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or actor not in (old.caller_id,old.callee_id) then raise exception 'Call unavailable' using errcode='42501'; end if;
 if (new.id,new.thread_id,new.caller_id,new.callee_id,new.mode,new.created_at,new.expires_at) is distinct from (old.id,old.thread_id,old.caller_id,old.callee_id,old.mode,old.created_at,old.expires_at) then raise exception 'Only the call status may change' using errcode='42501'; end if;
 if new.status='accepted' then
  if old.status<>'ringing' or old.expires_at<=now() or actor<>old.callee_id or not private.wired_call_access(old.thread_id,old.caller_id) then raise exception 'Call cannot be accepted'; end if;
 elsif new.status='declined' then
  if old.status<>'ringing' or actor<>old.callee_id then raise exception 'Call cannot be declined'; end if;
 elsif new.status='ended' then
  if old.status not in ('ringing','accepted') then raise exception 'Call already closed'; end if;
 else raise exception 'Invalid call transition';
 end if;
 return new;
end;
$$;
revoke all on function private.wired_call_transition() from public,anon,authenticated;