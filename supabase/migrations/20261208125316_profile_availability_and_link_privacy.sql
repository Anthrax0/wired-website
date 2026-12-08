create table wired_private.profile_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 availability text not null default 'online' check(availability in ('online','away','busy')),
 show_linked_communities boolean not null default true
);
alter table wired_private.profile_preferences enable row level security;
revoke all on wired_private.profile_preferences from public,anon,authenticated;
create or replace function wired_private.my_profile_preferences(p_status text,p_show_links boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer uuid:=auth.uid(); pref wired_private.profile_preferences%rowtype; visible boolean;
begin
 if viewer is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_status is not null and p_status not in ('online','away','busy','invisible') then raise exception 'Invalid availability'; end if;
 if p_status is not null or p_show_links is not null then
  insert into wired_private.profile_preferences as pref(user_id,availability,show_linked_communities) values(viewer,case when p_status in ('away','busy') then p_status else 'online' end,coalesce(p_show_links,true))
  on conflict(user_id) do update set availability=case when p_status is null then pref.availability else excluded.availability end,show_linked_communities=coalesce(p_show_links,pref.show_linked_communities);
  if p_status is not null then perform wired_private.my_online_visibility(p_status<>'invisible'); end if;
 end if;
 select * into pref from wired_private.profile_preferences where user_id=viewer;
 visible:=wired_private.my_online_visibility(null);
 return jsonb_build_object('status',case when not visible then 'invisible' else coalesce(pref.availability,'online') end,'show_links',coalesce(pref.show_linked_communities,true));
end; $$;
revoke all on function wired_private.my_profile_preferences(text,boolean) from public,anon,authenticated;
grant execute on function wired_private.my_profile_preferences(text,boolean) to authenticated;
create or replace function public.wired_my_profile_preferences(p_status text default null,p_show_links boolean default null)
returns jsonb language sql security invoker set search_path='' as $$ select wired_private.my_profile_preferences(p_status,p_show_links); $$;
revoke all on function public.wired_my_profile_preferences(text,boolean) from public,anon,authenticated;
grant execute on function public.wired_my_profile_preferences(text,boolean) to authenticated;
create or replace function wired_private.account_availability(p_members uuid[],p_heartbeat boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare presence jsonb;
begin
 presence:=wired_private.account_presence(p_members,p_heartbeat);
 return (select coalesce(jsonb_object_agg(x.key,case when x.value='true'::jsonb then coalesce(p.availability,'online') else 'offline' end),'{}'::jsonb) from jsonb_each(presence) x left join wired_private.profile_preferences p on p.user_id=x.key::uuid);
end; $$;
revoke all on function wired_private.account_availability(uuid[],boolean) from public,anon,authenticated;
grant execute on function wired_private.account_availability(uuid[],boolean) to authenticated;
create or replace function public.wired_account_availability(p_members uuid[],p_heartbeat boolean)
returns jsonb language sql security invoker set search_path='' as $$ select wired_private.account_availability(p_members,p_heartbeat); $$;
revoke all on function public.wired_account_availability(uuid[],boolean) from public,anon,authenticated;
grant execute on function public.wired_account_availability(uuid[],boolean) to authenticated;
create or replace function wired_private.can_view_profile_links(p_profile uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid()=p_profile or (auth.uid() is not null and public.wired_can_interact_with(p_profile) and coalesce((select show_linked_communities from wired_private.profile_preferences where user_id=p_profile),true));
$$;
revoke all on function wired_private.can_view_profile_links(uuid) from public,anon,authenticated;
grant execute on function wired_private.can_view_profile_links(uuid) to authenticated;
alter policy linked_community_read on public.profile_linked_communities to authenticated using (wired_private.can_view_profile_links(profile_id) and exists(select 1 from public.communities c where c.id=profile_linked_communities.community_id and c.visibility='public' and c.discoverable is true));;
