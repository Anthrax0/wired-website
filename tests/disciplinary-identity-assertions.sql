-- Execute only after fixture and candidate migration.
grant execute on function wired_profile_moderation.disciplinary_records(uuid,text,text,integer,boolean) to authenticated;
grant execute on function wired_profile_moderation.my_active_community_strike(uuid) to authenticated;
-- Insert after migration to verify role stamping, even if a caller supplies false.
insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details,issuer_is_administration) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000003','mute_member','Fixture mute',false);
insert into wired_profile_moderation.community_strikes(community_id,user_id,issued_by,reason,expires_at) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','Fixture active strike',now()+interval '1 day');
-- A former administrator must stay masked in historical records.
delete from public.wired_admins where user_id='00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$
declare rows jsonb; row jsonb;
begin
 rows:=public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001',null,'actions',100);
 if jsonb_array_length(rows)<>3 then raise exception 'wrong history count';end if;
 if rows::text ~ 'Private Admin|Private Owner|private-admin.png|private-owner.png|00000000-0000-0000-0000-000000000001"|00000000-0000-0000-0000-000000000005"' then raise exception 'administrator identity leaked';end if;
 select value into row from jsonb_array_elements(rows) where value->>'action'='ban_member';
 if row->>'issuer_name' is distinct from 'Community Leader' or row->>'issuer_avatar_url' is distinct from 'leader.png' or row->>'issuer' is distinct from '00000000-0000-0000-0000-000000000002' then raise exception 'community staff identity missing';end if;
 if (select count(*) from jsonb_array_elements(rows) where value->>'issuer_name'='WIRED Administration' and value->>'issuer' is null and value->>'issuer_avatar_url' is null)<>2 then raise exception 'admin masking incomplete';end if;
 if has_column_privilege(current_user,'public.moderation_actions','actor_id','SELECT') or has_column_privilege(current_user,'public.moderation_warnings','moderator_id','SELECT') then raise exception 'raw identity readable';end if;
 if has_function_privilege(current_user,'wired_profile_moderation.disciplinary_issuer(uuid,uuid,boolean)','EXECUTE') then raise exception 'private helper exposed';end if;
 rows:=wired_profile_moderation.disciplinary_records('10000000-0000-0000-0000-000000000001','all','Private Admin',0,false);
 if jsonb_array_length(rows)<>0 then raise exception 'private issuer search leak';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare rows jsonb;
begin
 rows:=public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001',auth.uid(),'warnings',20);
 if jsonb_array_length(rows)<>1 or rows->0->>'issuer_name' is distinct from 'WIRED Administration' then raise exception 'own warning attribution wrong';end if;
 rows:=wired_profile_moderation.my_active_community_strike('10000000-0000-0000-0000-000000000001');
 if rows->>'issuer_name' is distinct from 'WIRED Administration' or rows->>'issuer' is not null or rows ? 'issued_by' then raise exception 'strike identity leaked';end if;
 begin perform public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001',null,'actions',40);raise exception 'member allowed staff history';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$begin
 begin perform public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001',null,'warnings',40);raise exception 'outsider allowed staff history';exception when insufficient_privilege then null;end;
 begin perform public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','warnings',40);raise exception 'outsider allowed another member warning history';exception when insufficient_privilege then null;end;
 begin perform public.wired_disciplinary_history('10000000-0000-0000-0000-000000000001',null,null,40);raise exception 'null history kind accepted';exception when insufficient_privilege then null;end;
 begin perform public.wired_disciplinary_history(null,null,'warnings',40);raise exception 'null community accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'Disciplinary identity fixture passed' as result;

-- Owner audit is distinct from normal masked history.
insert into public.profiles values ('00000000-0000-0000-0000-000000000006','Current Admin','current-admin.png');
insert into public.wired_admins values ('00000000-0000-0000-0000-000000000006','admin');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
update public.reports set status='resolved' where id='20000000-0000-0000-0000-000000000001';
set role authenticated;
do $$begin
 if public.wired_can_view_owner_audit() then raise exception 'admin incorrectly authorized for owner audit';end if;
 begin perform public.wired_owner_moderation_audit('',0);raise exception 'admin retrieved owner audit';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$begin
 begin perform public.wired_owner_moderation_audit('',0);raise exception 'community staff retrieved owner audit';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$begin
 begin perform public.wired_owner_moderation_audit('',0);raise exception 'member retrieved owner audit';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $$
declare rows jsonb;
begin
 if not public.wired_can_view_owner_audit() then raise exception 'owner denied audit';end if;
 rows:=public.wired_owner_moderation_audit('',0);
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'issuer_name'='Private Admin' and x->>'issuer_avatar_url'='private-admin.png' and x->>'action'='issue_strike') then raise exception 'historical admin identity missing';end if;
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'issuer_name'='Private Owner' and x->>'action'='mute_member') then raise exception 'owner action missing';end if;
 if not exists(select 1 from jsonb_array_elements(rows) x where x->>'issuer_name'='Current Admin' and x->>'action'='flag_resolved') then raise exception 'flag resolution attribution missing';end if;
 if exists(select 1 from jsonb_array_elements(rows) x where x->>'issuer_name'='Community Leader') then raise exception 'non-app staff action incorrectly included';end if;
end $$;
reset role;
select 'Owner-only audit assertions passed' as result;
