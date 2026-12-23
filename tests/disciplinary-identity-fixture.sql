-- Disposable PostgreSQL only. Synthetic identities; never run against WIRED.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema wired_profile_moderation;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,wired_profile_moderation to authenticated;
create table public.wired_admins(user_id uuid primary key,role text);
create table public.profiles(id uuid primary key,username text,avatar_url text);
create table public.communities(id uuid primary key,name text,owner_id uuid);
create table public.community_profiles(community_id uuid,user_id uuid,nickname text,avatar_url text,primary key(community_id,user_id));
create table public.community_members(community_id uuid,user_id uuid,role text,banned boolean,banned_until timestamptz,primary key(community_id,user_id));
create table public.moderation_actions(id uuid primary key default gen_random_uuid(),community_id uuid,actor_id uuid,target_user_id uuid,action text,details text,created_at timestamptz default now());
create table public.moderation_warnings(id uuid primary key default gen_random_uuid(),community_id uuid,user_id uuid,moderator_id uuid,reason text,created_at timestamptz default now());
create table public.community_bans(community_id uuid,user_id uuid,expires_at timestamptz,primary key(community_id,user_id));
create table wired_profile_moderation.community_mutes(community_id uuid,user_id uuid,scope text,issued_by uuid,reason text,created_at timestamptz default now(),expires_at timestamptz,primary key(community_id,user_id,scope));
create table wired_profile_moderation.community_strikes(community_id uuid,user_id uuid,issued_by uuid,reason text,expires_at timestamptz,primary key(community_id,user_id));
create table wired_profile_moderation.community_lockdowns(community_id uuid primary key,scopes text[],reason text,activated_by uuid,activated_at timestamptz default now(),expires_at timestamptz);
create table wired_profile_moderation.disciplinary_appeals(id uuid primary key default gen_random_uuid(),community_id uuid,appellant_id uuid,source_kind text,source_id uuid,issuer_id uuid,reason text,status text default 'pending',decision_reason text,reviewer_id uuid,created_at timestamptz default now(),reviewed_at timestamptz);
create function public.is_wired_staff() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.wired_admins where user_id=auth.uid() and role in ('owner','admin'))$$;
create function public.can_moderate_community(cid uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.community_members where community_id=cid and user_id=auth.uid() and role in ('owner','mod') and not coalesce(banned,false))$$;
create function wired_profile_moderation.staff_content_permission(cid uuid,permission text) returns boolean language sql stable as $$select public.can_moderate_community(cid) or public.is_wired_staff()$$;
alter table public.moderation_actions enable row level security;
alter table public.moderation_warnings enable row level security;
create policy fixture_actions on public.moderation_actions for select to authenticated using(public.can_moderate_community(community_id));
create policy fixture_warnings on public.moderation_warnings for select to authenticated using(user_id=auth.uid() or public.can_moderate_community(community_id));
grant select on public.moderation_actions,public.moderation_warnings to authenticated;
insert into public.profiles values
('00000000-0000-0000-0000-000000000001','Private Admin','private-admin.png'),
('00000000-0000-0000-0000-000000000002','Community Leader','leader.png'),
('00000000-0000-0000-0000-000000000003','Affected Member','member.png'),
('00000000-0000-0000-0000-000000000004','Outsider','outsider.png'),
('00000000-0000-0000-0000-000000000005','Private Owner','private-owner.png');
insert into public.wired_admins values ('00000000-0000-0000-0000-000000000001','admin'),('00000000-0000-0000-0000-000000000005','owner');
insert into public.communities values ('10000000-0000-0000-0000-000000000001','Fixture community','00000000-0000-0000-0000-000000000002');
insert into public.community_members values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','owner',false,null),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','member',false,null);
insert into public.moderation_actions(community_id,actor_id,target_user_id,action,details) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','issue_strike','Bullying & Harassment: fixture'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','ban_member','Fixture reason');
insert into public.moderation_warnings(community_id,user_id,moderator_id,reason) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000005','Fixture warning');

create table public.member_profile_reports(id uuid primary key default gen_random_uuid(),community_id uuid,member_id uuid,status text default 'open',message_removed_by uuid,message_removed_at timestamptz,message_removal_reason text);
create table public.reports(id uuid primary key default gen_random_uuid(),reported_community_id uuid,reported_author_id uuid,status text default 'open');
insert into public.reports(id,reported_community_id,reported_author_id) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');
