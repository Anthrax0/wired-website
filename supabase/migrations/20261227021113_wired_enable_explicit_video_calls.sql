alter table public.wired_live_calls drop constraint wired_live_calls_camera_free_mode_check;
alter policy call_create on public.wired_live_calls with check (mode in ('voice','video','screen') and caller_id=auth.uid() and private.wired_call_access(thread_id,callee_id));
