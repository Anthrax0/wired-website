create table if not exists wired_profile_moderation.community_wiki_pins (
 community_id uuid not null references public.communities(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 post_id uuid not null references public.posts(id) on delete cascade,
 pinned_at timestamptz not null default now(),
 primary key(community_id,user_id,post_id)
);
alter table wired_profile_moderation.community_wiki_pins enable row level security;
revoke all on wired_profile_moderation.community_wiki_pins from public,anon,authenticated;
create or replace function wired_profile_moderation.community_wiki_pins_action(p_community_id uuid,p_action text,p_post_id uuid,p_profile_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target uuid:=coalesce(p_profile_id,auth.uid()); source_category text;
begin
 if not wired_private.can_access_saved_community_posts(p_community_id) then raise exception 'Community membership required' using errcode='42501'; end if;
 if not public.wired_can_interact_with(target) or not private.wired_active_community_member(p_community_id,target) then raise exception 'Profile unavailable' using errcode='42501'; end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'author_id',p.author_id) order by x.pinned_at desc,p.id),'[]'::jsonb)
   from wired_profile_moderation.community_wiki_pins x join public.posts p on p.id=x.post_id
   join wired_profile_moderation.community_wiki_catalog w on w.post_id=p.id and w.status='approved'
   where x.community_id=p_community_id and x.user_id=target and p.community_id=p_community_id and p.kind='wiki' and not p.removed and public.wired_can_interact_with(p.author_id));
 end if;
 if p_action not in ('status','pin','unpin') or target<>actor then raise exception 'Invalid wiki action' using errcode='42501'; end if;
 if p_action='unpin' then
  delete from wired_profile_moderation.community_wiki_pins where community_id=p_community_id and user_id=actor and post_id=p_post_id;
  return jsonb_build_object('approved',false,'pinned',false);
 end if;
 select w.category into source_category from public.posts p join wired_profile_moderation.community_wiki_catalog w on w.post_id=p.id and w.status='approved'
 where p.id=p_post_id and p.community_id=p_community_id and p.kind='wiki' and not p.removed and public.wired_can_interact_with(p.author_id);
 if not found then
  if p_action='pin' then raise exception 'Only approved wiki entries can be pinned'; end if;
  return jsonb_build_object('approved',false,'pinned',false);
 end if;
 if p_action='pin' then
  perform pg_advisory_xact_lock(hashtextextended(actor::text||p_community_id::text,0));
  if (select count(*) from wired_profile_moderation.community_wiki_pins where community_id=p_community_id and user_id=actor)>=100 and not exists(select 1 from wired_profile_moderation.community_wiki_pins where community_id=p_community_id and user_id=actor and post_id=p_post_id) then raise exception 'You can pin up to 100 wiki entries per community'; end if;
  insert into wired_profile_moderation.community_wiki_pins(community_id,user_id,post_id) values(p_community_id,actor,p_post_id) on conflict do nothing;
 end if;
 return jsonb_build_object('approved',true,'pinned',exists(select 1 from wired_profile_moderation.community_wiki_pins where community_id=p_community_id and user_id=actor and post_id=p_post_id),
 'related',(select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (select p.id,p.title from public.posts p join wired_profile_moderation.community_wiki_catalog w on w.post_id=p.id and w.status='approved' where p.community_id=p_community_id and p.kind='wiki' and not p.removed and p.id<>p_post_id and w.category=source_category and public.wired_can_interact_with(p.author_id) order by p.title,p.id limit 10) r));
end; $$;
revoke all on function wired_profile_moderation.community_wiki_pins_action(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function wired_profile_moderation.community_wiki_pins_action(uuid,text,uuid,uuid) to authenticated;
create or replace function public.wired_community_wiki_pins(p_community_id uuid,p_action text,p_post_id uuid default null,p_profile_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select wired_profile_moderation.community_wiki_pins_action(p_community_id,p_action,p_post_id,p_profile_id);
$$;
revoke all on function public.wired_community_wiki_pins(uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.wired_community_wiki_pins(uuid,text,uuid,uuid) to authenticated;;
