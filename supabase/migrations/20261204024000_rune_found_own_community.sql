create or replace function public.wired_found_rune_community(p_name text,p_description text,p_welcome text,p_tagline text,p_art uuid)
returns uuid language plpgsql set search_path='' as $$
declare
 rune constant uuid := '9abab4e9-5a16-448e-adb6-778dd4986732';
 cid uuid;
 art_path text := rune::text||'/'||p_art::text||'.webp';
 art_url text := 'https://kovvnvvkopqkgjmcvvdw.supabase.co/storage/v1/object/public/community-covers/'||art_path;
begin
 perform pg_advisory_xact_lock(hashtextextended('wired_found_rune_community',0));
 select id into cid from public.communities where owner_id=rune order by created_at limit 1;
 if found then return cid; end if;
 if not exists(select 1 from public.wired_bot_state s join public.profiles p on p.id=s.bot_id join auth.users u on u.id=p.id where s.bot_id=rune and s.enabled and p.is_test_bot and coalesce(u.banned_until,'-infinity')<=now())
 or not exists(select 1 from public.wired_bot_scheduler_control where enabled)
 then raise exception 'Rune is disabled'; end if;
 if coalesce(length(trim(p_name)),0) not between 2 and 60 or coalesce(length(trim(p_description)),0) not between 1 and 500
 or coalesce(length(trim(p_welcome)),0) not between 1 and 500 or coalesce(length(trim(p_tagline)),0) not between 1 and 120
 or exists(select 1 from public.communities where lower(name)=lower(trim(p_name))) then raise exception 'Invalid community details'; end if;
 if not exists(select 1 from storage.objects where bucket_id='community-covers' and name=art_path) then raise exception 'Cover is missing'; end if;
 insert into public.communities(name,description,category,visibility,owner_id,cover_url,icon_url,tagline,welcome_message,rules,allow_test_bots)
 values(trim(p_name),trim(p_description),'Other','public',rune,art_url,art_url,p_tagline,p_welcome,'Credit artists, label AI artwork, and ask before remixing another member’s work. WIRED community rules apply.',true) returning id into cid;
 insert into public.community_members(community_id,user_id,role) values(cid,rune,'owner') on conflict(community_id,user_id) do update set role='owner';
 return cid;
end $$;
revoke all on function public.wired_found_rune_community(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.wired_found_rune_community(text,text,text,text,uuid) to service_role;