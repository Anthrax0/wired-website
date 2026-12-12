CREATE OR REPLACE FUNCTION wired_private.my_profile_preferences(p_status text, p_show_links boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare viewer uuid:=auth.uid(); pref wired_private.profile_preferences%rowtype; visible boolean;
begin
 if viewer is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_status is not null and p_status not in ('online','away','busy','invisible') then raise exception 'Invalid availability'; end if;
 if p_status is not null or p_show_links is not null then
  insert into wired_private.profile_preferences as existing(user_id,availability,show_linked_communities) values(viewer,case when p_status in ('away','busy') then p_status else 'online' end,coalesce(p_show_links,true))
  on conflict(user_id) do update set availability=case when p_status is null then existing.availability else excluded.availability end,show_linked_communities=coalesce(p_show_links,existing.show_linked_communities);
  if p_status is not null then perform wired_private.my_online_visibility(p_status<>'invisible'); end if;
 end if;
 select * into pref from wired_private.profile_preferences where user_id=viewer;
 visible:=wired_private.my_online_visibility(null);
 return jsonb_build_object('status',case when not visible then 'invisible' else coalesce(pref.availability,'online') end,'show_links',coalesce(pref.show_linked_communities,true));
end; $function$;
