create table wired_private.community_post_reposts (
 post_id uuid primary key references public.posts(id) on delete cascade,
 original_id uuid references public.posts(id) on delete set null
);
alter table wired_private.community_post_reposts enable row level security;
revoke all on wired_private.community_post_reposts from public,anon,authenticated;
create unique index community_post_reposts_original_target_guard on wired_private.community_post_reposts(post_id,original_id);
create or replace function wired_private.create_community_repost(p_original uuid,p_destination uuid,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); original public.posts%rowtype; new_id uuid; src_public boolean;
begin
 if actor is null or not wired_private.can_access_saved_community_posts(p_destination) then raise exception 'Join the destination community first' using errcode='42501';end if;
 select * into original from public.posts where id=p_original and not removed and public.wired_can_interact_with(author_id);
 if not found or not wired_private.can_access_saved_community_posts(original.community_id) then raise exception 'Original post unavailable' using errcode='42501';end if;
 if exists(select 1 from wired_private.community_post_reposts where post_id=p_original) then raise exception 'Open the original post to repost it';end if;
 select visibility='public' and discoverable is true into src_public from public.communities where id=original.community_id;
 if p_destination<>original.community_id and src_public is not true then raise exception 'Private or unlisted community posts cannot be reposted elsewhere' using errcode='42501';end if;
 if char_length(coalesce(p_note,''))>1000 then raise exception 'Note must be at most 1000 characters';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||p_destination::text||p_original::text,0));
 if exists(select 1 from wired_private.community_post_reposts r join public.posts p on p.id=r.post_id where r.original_id=p_original and p.community_id=p_destination and p.author_id=actor and not p.removed) then raise exception 'You already reposted this here';end if;
 insert into public.posts(community_id,author_id,title,body,kind,metadata) values(p_destination,actor,'Reposted content',btrim(coalesce(p_note,'')),'blog','{}'::jsonb) returning id into new_id;
 insert into wired_private.community_post_reposts(post_id,original_id) values(new_id,p_original);
 return new_id;
end; $$;
revoke all on function wired_private.create_community_repost(uuid,uuid,text) from public,anon,authenticated;
grant execute on function wired_private.create_community_repost(uuid,uuid,text) to authenticated;
create or replace function public.wired_create_community_repost(p_original uuid,p_destination uuid,p_note text default '')
returns uuid language sql security invoker set search_path='' as $$ select wired_private.create_community_repost(p_original,p_destination,p_note); $$;
revoke all on function public.wired_create_community_repost(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.wired_create_community_repost(uuid,uuid,text) to authenticated;
create or replace function wired_private.community_repost_sources(p_posts uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(cardinality(p_posts),0)>100 then return '{}'::jsonb;end if;
 return (select coalesce(jsonb_object_agg(r.post_id,case when o.id is not null and not o.removed and public.wired_can_interact_with(o.author_id) and wired_private.can_access_saved_community_posts(o.community_id) and (o.community_id=p.community_id or (c.visibility='public' and c.discoverable)) then jsonb_build_object('id',o.id,'community_id',o.community_id,'title',o.title,'kind',o.kind,'author',coalesce(nullif(cp.nickname,''),pr.username,'WIRED member')) else jsonb_build_object('unavailable',true) end),'{}'::jsonb)
 from wired_private.community_post_reposts r join public.posts p on p.id=r.post_id left join public.posts o on o.id=r.original_id left join public.communities c on c.id=o.community_id left join public.profiles pr on pr.id=o.author_id left join public.community_profiles cp on cp.user_id=o.author_id and cp.community_id=o.community_id
 where r.post_id=any(p_posts) and not p.removed and public.wired_can_interact_with(p.author_id) and wired_private.can_access_saved_community_posts(p.community_id));
end; $$;
revoke all on function wired_private.community_repost_sources(uuid[]) from public,anon,authenticated;
grant execute on function wired_private.community_repost_sources(uuid[]) to authenticated;
create or replace function public.wired_community_repost_sources(p_posts uuid[])
returns jsonb language sql stable security invoker set search_path='' as $$ select wired_private.community_repost_sources(p_posts); $$;
revoke all on function public.wired_community_repost_sources(uuid[]) from public,anon,authenticated;
grant execute on function public.wired_community_repost_sources(uuid[]) to authenticated;;
