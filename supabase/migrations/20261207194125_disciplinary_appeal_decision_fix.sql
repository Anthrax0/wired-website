CREATE OR REPLACE FUNCTION wired_profile_moderation.disciplinary_appeal(p_action text, p_kind text, p_record uuid, p_reason text, p_status text, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); cid uuid; issuer uuid; target uuid; reason text:=btrim(p_reason);
begin
 if actor is null then raise insufficient_privilege; end if;
 if p_action='submit' then
  if p_kind='warning' then select community_id,moderator_id,user_id into cid,issuer,target from public.moderation_warnings where id=p_record;
  elsif p_kind in ('strike','ban') then select community_id,actor_id,target_user_id into cid,issuer,target from public.moderation_actions where id=p_record and action=case p_kind when 'strike' then 'issue_strike' else 'ban_member' end;
  else raise invalid_parameter_value using message='This record cannot be appealed.'; end if;
  if cid is null or target is distinct from actor then raise insufficient_privilege using message='You may only appeal your own sanctions.'; end if;
  if reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter an appeal reason of 1–1000 characters.'; end if;
  insert into wired_profile_moderation.disciplinary_appeals(community_id,appellant_id,source_kind,source_id,issuer_id,reason) values(cid,actor,p_kind,p_record,issuer,reason);
  return null;
 end if;
 if not public.is_wired_staff() then raise insufficient_privilege using message='WIRED administrator access required.'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (select a.id,a.community_id,c.name as community_name,a.appellant_id,p.username as appellant_name,a.source_kind,a.source_id,a.issuer_id,i.username as issuer_name,a.reason,a.status,a.decision_reason,a.created_at,a.reviewed_at,coalesce(w.reason,m.details) as sanction_reason from wired_profile_moderation.disciplinary_appeals a join public.communities c on c.id=a.community_id left join public.profiles p on p.id=a.appellant_id left join public.profiles i on i.id=a.issuer_id left join public.moderation_warnings w on a.source_kind='warning' and w.id=a.source_id left join public.moderation_actions m on a.source_kind in ('strike','ban') and m.id=a.source_id where (p_status='all' or a.status=p_status) and a.issuer_id is distinct from actor and a.appellant_id<>actor order by a.created_at desc,a.id limit 21 offset greatest(0,coalesce(p_offset,0))) q);
 end if;
 if p_action<>'review' or p_status not in ('upheld','accepted') or reason is null or char_length(reason) not between 1 and 1000 then raise invalid_parameter_value using message='Enter a decision and reason.'; end if;
 update wired_profile_moderation.disciplinary_appeals set status=p_status,decision_reason=btrim(p_reason),reviewer_id=actor,reviewed_at=now() where id=p_record and status='pending' and issuer_id is distinct from actor and appellant_id<>actor;
 if not found then raise insufficient_privilege using message='This appeal is not available for your review.'; end if;
 return null;
end; $function$

