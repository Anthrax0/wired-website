create table wired_private.muted_threads (
 thread_id uuid not null,
 user_id uuid not null,
 primary key (thread_id,user_id),
 foreign key (thread_id,user_id) references public.thread_members(thread_id,user_id) on delete cascade
);
alter table wired_private.muted_threads enable row level security;
revoke all on wired_private.muted_threads from public, anon, authenticated;

create function wired_private.my_thread_mute(p_thread uuid,p_muted boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
 if viewer is null or not exists (
  select 1 from public.thread_members where thread_id=p_thread and user_id=viewer and hidden_at is null
 ) then raise exception 'This conversation is unavailable.'; end if;
 if p_muted is true then
  insert into wired_private.muted_threads(thread_id,user_id) values(p_thread,viewer) on conflict do nothing;
 elsif p_muted is false then
  delete from wired_private.muted_threads where thread_id=p_thread and user_id=viewer;
 end if;
 return exists(select 1 from wired_private.muted_threads where thread_id=p_thread and user_id=viewer);
end;
$$;
revoke all on function wired_private.my_thread_mute(uuid,boolean) from public, anon, authenticated;
grant execute on function wired_private.my_thread_mute(uuid,boolean) to authenticated;

create function public.my_thread_mute(p_thread uuid,p_muted boolean default null)
returns boolean language sql security invoker set search_path='' as $$
 select wired_private.my_thread_mute(p_thread,p_muted);
$$;
revoke all on function public.my_thread_mute(uuid,boolean) from public, anon, authenticated;
grant execute on function public.my_thread_mute(uuid,boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.notify_community_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare cid uuid;
begin
 select community_id into cid from public.threads where id=new.thread_id and kind='community';
 if cid is null then return new; end if;
 insert into public.community_notifications(community_id,recipient_id,actor_id,thread_id,notification_type,details)
 select cid,tm.user_id,new.author_id,new.thread_id,'community_chat',left(new.body,160)
 from public.thread_members tm where tm.thread_id=new.thread_id and tm.user_id<>new.author_id and not exists (select 1 from wired_private.muted_threads muted where muted.thread_id=new.thread_id and muted.user_id=tm.user_id);
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION private.wired_notify_global_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin
insert into public.global_notifications(recipient_id,actor_id,thread_id,notification_type,message_id) select tm.user_id,new.author_id,new.thread_id,'global_chat_message',new.id from public.thread_members tm join public.threads t on t.id=tm.thread_id where tm.thread_id=new.thread_id and t.community_id is null and t.kind in ('dm','group') and tm.user_id<>new.author_id and tm.hidden_at is null and not exists (select 1 from wired_private.muted_threads muted where muted.thread_id=new.thread_id and muted.user_id=tm.user_id) and not exists(select 1 from public.wired_user_blocks b where (b.blocker_id=new.author_id and b.blocked_id=tm.user_id) or (b.blocked_id=new.author_id and b.blocker_id=tm.user_id)); return new; end $function$
;

CREATE OR REPLACE FUNCTION private.wired_notify_private_community_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.community_notifications
    (community_id, recipient_id, actor_id, thread_id, notification_type, details)
  select t.community_id, m.user_id, new.author_id, t.id, 'community_chat', left(new.body, 160)
  from public.threads t join public.thread_members m on m.thread_id = t.id
  where t.id = new.thread_id and t.kind in ('dm', 'group') and t.community_id is not null
    and m.user_id <> new.author_id and m.hidden_at is null and not exists (select 1 from wired_private.muted_threads muted where muted.thread_id=new.thread_id and muted.user_id=m.user_id)
    and private.wired_active_community_member(t.community_id, m.user_id)
    and not private.wired_chat_pair_blocked(new.author_id, m.user_id);
  return new;
end;
$function$
;
