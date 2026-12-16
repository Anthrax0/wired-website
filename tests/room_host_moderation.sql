-- Run after the room moderation migration in an isolated database.
begin;
do $test$
declare
 host uuid := '10000000-0000-4000-8000-000000000001';
 cohost uuid := '10000000-0000-4000-8000-000000000002';
 member uuid := '10000000-0000-4000-8000-000000000003';
 room uuid := '20000000-0000-4000-8000-000000000001';
 legacy uuid := '20000000-0000-4000-8000-000000000002';
 browser uuid := '30000000-0000-4000-8000-000000000001';
 voice uuid;
 result jsonb;
begin
 insert into public.profiles(id,username) values(host,'room-test-host'),(cohost,'room-test-cohost'),(member,'room-test-member');
 insert into public.threads(id,kind,room_name,created_by,room_listed,direct_archived)
 values(room,'group','Moderation test',host,true,false),(legacy,'group',null,host,false,false);
 insert into public.thread_members(thread_id,user_id,added_by)
 values(room,host,host),(room,cohost,host),(room,member,host),(legacy,member,host);
 perform set_config('request.jwt.claim.sub',host::text,true);
 perform wired_private.member_room_management(room,'appoint',cohost,null,null);

 perform set_config('request.jwt.claim.sub',member::text,true);
 assert not public.can_manage_chat_room_appearance(room), 'Regular member received artwork controls';
 begin
  perform private.wired_watch_command(room,'start',null,null,'abcde123456','test',0,false,0);
  raise exception 'Regular member started shared Watch Party';
 exception when insufficient_privilege then null;
 end;
 begin
  perform wired_profile_moderation.chat_media_room(room,'start','voice',null,null,null,null,0);
  raise exception 'Regular member started shared voice';
 exception when insufficient_privilege then null;
 end;
 assert (private.wired_can_control_shared_room(legacy,member,member,'{}')) is true, 'Legacy session host lost control';
 insert into private.wired_hyperbeam_rooms(thread_id,host_id,session_id,expires_at,setup_private,embed_url,cohosts)
 values(room,member,browser,now()+interval '1 hour',true,'https://example.test','{}');
 assert (public.wired_hyperbeam_room(room,member,'navigate_private')->>'state')='ready',
  'Regular member lost private browser setup';
 assert (public.wired_hyperbeam_room(room,member,'share',null,browser)->>'state')='forbidden',
  'Regular member published a shared browser';
 assert (public.wired_hyperbeam_room(room,cohost,'join')->>'state')='private', 'Co-host could access another member’s private setup';
 delete from private.wired_hyperbeam_rooms where thread_id=room;

 perform set_config('request.jwt.claim.sub',cohost::text,true);
 assert public.can_manage_chat_room_appearance(room), 'Co-host was denied artwork controls';
 perform private.wired_watch_command(room,'start',null,null,'abcde123456','test',0,false,0);
 assert (private.wired_watch_snapshot(room)->>'can_control')::boolean, 'Co-host was denied Watch Party controls';
 result:=wired_profile_moderation.chat_media_room(room,'start','voice',null,null,null,null,0);
 voice:=(result->>'connection')::uuid;
 assert (result->>'can_moderate')::boolean, 'Co-host was denied group voice moderation';
 insert into private.wired_hyperbeam_rooms(thread_id,host_id,session_id,expires_at,setup_private,embed_url,cohosts)
 values(room,cohost,browser,now()+interval '1 hour',false,'https://example.test','{}');
 assert (public.wired_hyperbeam_room(room,cohost,'navigate')->>'state')='ready', 'Co-host was denied Hyperbeam control';
 perform private.wired_set_public_watch_title(room,browser,'Co-host title');

 perform set_config('request.jwt.claim.sub',host::text,true);
 assert (private.wired_watch_snapshot(room)->>'can_control')::boolean, 'Room host was denied inherited Watch Party control';
 assert (wired_profile_moderation.chat_media_room(room,'status',null,null,null,null,null,0)->>'can_moderate')::boolean, 'Room host was denied inherited voice moderation';
 perform wired_profile_moderation.chat_media_room(room,'join','voice',null,null,null,null,0);
 perform wired_private.member_room_management(room,'remove',cohost,null,null);

 perform set_config('request.jwt.claim.sub',cohost::text,true);
 assert not public.can_manage_chat_room_appearance(room), 'Demoted member retained artwork controls';
 assert not (private.wired_watch_snapshot(room)->>'can_control')::boolean, 'Demoted session starter retained Watch Party control';
 assert not (wired_profile_moderation.chat_media_room(room,'poll',null,voice,null,null,null,0)->>'can_moderate')::boolean,
  'Demoted session starter retained group moderation';
 assert (public.wired_hyperbeam_room(room,cohost,'navigate')->>'state')='unavailable', 'Demoted session starter retained Hyperbeam control';
 begin
  perform private.wired_set_public_watch_title(room,browser,'Demoted title');
  raise exception 'Demoted session starter updated Hyperbeam title';
 exception when insufficient_privilege then null;
 end;
 begin
  perform wired_profile_moderation.chat_media_room(room,'end',null,voice,null,null,null,0);
  raise exception 'Demoted session starter ended shared voice';
 exception when insufficient_privilege then null;
 end;

 perform wired_profile_moderation.chat_media_room(room,'leave',null,voice,null,null,null,0);
 perform set_config('request.jwt.claim.sub',host::text,true);
 assert wired_profile_moderation.chat_media_room(room,'status',null,null,null,null,null,0) is not null,
  'Demoted member leaving terminated voice for remaining participants';
 perform private.wired_watch_command(room,'claim_host',null,null,null,null,0,false,0);
 perform wired_profile_moderation.chat_media_room(room,'end',null,null,null,null,null,0);
 perform wired_private.member_room_management(room,'appoint',cohost,null,null);
 perform set_config('request.jwt.claim.sub',cohost::text,true);
 result:=wired_profile_moderation.chat_media_room(room,'start','live',null,null,null,null,0);
 assert (result->>'can_moderate')::boolean, 'Co-host was denied livestream moderation';
 perform set_config('request.jwt.claim.sub',host::text,true);
 assert (wired_profile_moderation.chat_media_room(room,'status',null,null,null,null,null,0)->>'can_moderate')::boolean,
  'Room host was denied inherited livestream moderation';
 perform wired_private.member_room_management(room,'remove',cohost,null,null);
 assert wired_profile_moderation.chat_media_room(room,'status',null,null,null,null,null,0) is null,
  'Livestream continued with a demoted publisher';
 perform wired_private.member_room_management(room,'appoint',cohost,null,null);
 perform set_config('request.jwt.claim.sub',cohost::text,true);
 begin
  perform wired_private.member_room_management(room,'kick',host,null,null);
  raise exception 'Co-host removed room host';
 exception when insufficient_privilege then null;
 end;
 perform wired_private.member_room_management(room,'kick_permanent',member,null,null);
 perform set_config('request.jwt.claim.sub',member::text,true);
 begin
  perform public.join_member_chat_room(room);
  raise exception 'Permanently removed user rejoined';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',host::text,true);
 perform wired_private.member_room_management(room,'unban',member,null,null);
 perform set_config('request.jwt.claim.sub',member::text,true);
 perform public.join_member_chat_room(room);
 update public.thread_members set hidden_at=now() where thread_id=room and user_id=cohost;
 update public.thread_members set hidden_at=null where thread_id=room and user_id=cohost;
 assert not private.wired_named_room_manager(room,cohost), 'Rejoining restored a departed co-host grant';
end;
$test$;
rollback;
