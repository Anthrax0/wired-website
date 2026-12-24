-- Proposed migration: register with Supabase migration tooling before deployment.
-- Backwards compatible: old feature RPC still works and retains the layout.
alter table public.community_featured_posts
 add column if not exists display_layout text not null default 'auto'
 check (display_layout in ('auto','large','compact','thumbnail'));

create or replace function wired_private.configure_community_feature_layout(
 p_post_id uuid,p_action text,p_priority integer,p_home boolean,p_latest boolean,
 p_expires_at timestamptz,p_layout text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_layout is null or p_layout not in ('auto','large','compact','thumbnail') then
  raise exception 'Choose a valid featured post layout' using errcode='22023';
 end if;
 -- Reuse the existing staff authorization, ban, expiry and post-visibility checks.
 perform wired_private.configure_community_feature(p_post_id,p_action,p_priority,p_home,p_latest,p_expires_at);
 if p_action='save' then
  update public.community_featured_posts set display_layout=p_layout where post_id=p_post_id;
 end if;
end; $$;
revoke all on function wired_private.configure_community_feature_layout(uuid,text,integer,boolean,boolean,timestamptz,text) from public,anon,authenticated;
grant execute on function wired_private.configure_community_feature_layout(uuid,text,integer,boolean,boolean,timestamptz,text) to authenticated;

create or replace function public.wired_configure_community_feature_layout(
 p_post_id uuid,p_action text,p_priority integer,p_home boolean,p_latest boolean,
 p_expires_at timestamptz,p_layout text)
returns void language sql security invoker set search_path='' as $$
 select wired_private.configure_community_feature_layout(p_post_id,p_action,p_priority,p_home,p_latest,p_expires_at,p_layout);
$$;
revoke all on function public.wired_configure_community_feature_layout(uuid,text,integer,boolean,boolean,timestamptz,text) from public,anon,authenticated;
grant execute on function public.wired_configure_community_feature_layout(uuid,text,integer,boolean,boolean,timestamptz,text) to authenticated;
