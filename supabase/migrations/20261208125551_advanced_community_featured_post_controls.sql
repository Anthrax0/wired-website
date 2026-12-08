alter table public.community_featured_posts add column if not exists expires_at timestamptz, add column if not exists priority integer not null default 0 check(priority between 0 and 999), add column if not exists show_on_home boolean not null default true, add column if not exists pin_in_latest boolean not null default true;
alter policy "Members read featured posts" on public.community_featured_posts using (exists(select 1 from public.posts p where p.id=community_featured_posts.post_id and not p.removed and public.wired_can_interact_with(p.author_id) and (public.can_feature_community_posts(p.community_id) or (public.is_community_member(p.community_id) and (community_featured_posts.expires_at is null or community_featured_posts.expires_at>now())))));
create or replace function wired_private.configure_community_feature(p_post_id uuid,p_action text,p_priority integer,p_home boolean,p_latest boolean,p_expires_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); cid uuid;
begin
 select p.community_id into cid from public.posts p where p.id=p_post_id and not p.removed and public.wired_can_interact_with(p.author_id);
 if actor is null or cid is null or not public.can_feature_community_posts(cid) or exists(select 1 from public.community_bans b where b.community_id=cid and b.user_id=actor and (b.expires_at is null or b.expires_at>now())) then raise exception 'Community featuring permission required' using errcode='42501'; end if;
 if p_action='remove' then delete from public.community_featured_posts where post_id=p_post_id;return; end if;
 if p_action is distinct from 'save' or p_priority is null or p_priority not between 0 and 999 or p_home is null or p_latest is null or (p_expires_at is not null and (p_expires_at<=now() or p_expires_at>now()+interval '90 days')) then raise exception 'Choose valid feature settings' using errcode='22023'; end if;
 insert into public.community_featured_posts as f(post_id,priority,show_on_home,pin_in_latest,expires_at) values(p_post_id,p_priority,p_home,p_latest,p_expires_at)
 on conflict(post_id) do update set priority=excluded.priority,show_on_home=excluded.show_on_home,pin_in_latest=excluded.pin_in_latest,expires_at=excluded.expires_at,featured_at=case when f.expires_at<=now() then now() else f.featured_at end;
end; $$;
revoke all on function wired_private.configure_community_feature(uuid,text,integer,boolean,boolean,timestamptz) from public,anon,authenticated;
grant execute on function wired_private.configure_community_feature(uuid,text,integer,boolean,boolean,timestamptz) to authenticated;
create or replace function public.wired_configure_community_feature(p_post_id uuid,p_action text default 'save',p_priority integer default 0,p_home boolean default true,p_latest boolean default true,p_expires_at timestamptz default null)
returns void language sql security invoker set search_path='' as $$ select wired_private.configure_community_feature(p_post_id,p_action,p_priority,p_home,p_latest,p_expires_at); $$;
revoke all on function public.wired_configure_community_feature(uuid,text,integer,boolean,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.wired_configure_community_feature(uuid,text,integer,boolean,boolean,timestamptz) to authenticated;;
