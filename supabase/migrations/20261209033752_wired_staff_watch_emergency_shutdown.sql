CREATE OR REPLACE FUNCTION public.wired_staff_watch_shutdown(p_actor uuid, p_report uuid, p_phase text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.member_profile_reports%rowtype; affected integer; note text;
begin
 if p_actor is null or not exists(select 1 from public.wired_admins a where a.user_id=p_actor and a.role in ('owner','admin')) then raise exception 'Administrator access required' using errcode='42501'; end if;
 select * into r from public.member_profile_reports where id=p_report and scope='app' and status='open' and target_kind in ('watch_youtube','watch_hyperbeam') and member_id<>p_actor for update;
 if not found then return jsonb_build_object('state','unavailable'); end if;
 if r.target_kind='watch_youtube' and p_phase='prepare' then
  delete from public.wired_watch_parties where current_item=r.target_id;
  get diagnostics affected=row_count;
  if affected=0 then return jsonb_build_object('state','changed'); end if;
 elsif r.target_kind='watch_hyperbeam' and p_phase='prepare' then
  if not exists(select 1 from private.wired_hyperbeam_rooms where session_id=r.target_id and not setup_private) then return jsonb_build_object('state','changed'); end if;
  return jsonb_build_object('state','provider','session_id',r.target_id);
 elsif r.target_kind='watch_hyperbeam' and p_phase='finish' then
  delete from private.wired_hyperbeam_rooms where session_id=r.target_id and not setup_private;
 else return jsonb_build_object('state','unavailable'); end if;
 note:=concat(chr(10), 'Emergency shutdown confirmed by administrator ',p_actor,' at ',statement_timestamp(),'. Report remains open for investigation.');
 update public.member_profile_reports set message_excerpt=left(coalesce(message_excerpt,''),3500)||note where id=p_report;
 return jsonb_build_object('state','stopped');
end;
$function$;
revoke all on function public.wired_staff_watch_shutdown(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wired_staff_watch_shutdown(uuid,uuid,text) to service_role;
