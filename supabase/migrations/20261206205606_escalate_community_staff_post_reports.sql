alter table public.reports add column app_review_only boolean not null default false;
alter table public.reports add column reported_author_id uuid;
alter table public.reports add column reported_community_id uuid;
create or replace function wired_profile_moderation.route_staff_post_report()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.target_type='post' then
  select p.author_id,p.community_id into new.reported_author_id,new.reported_community_id from public.posts p where p.id::text=new.target_id;
  if not found or new.reported_author_id is null then raise exception 'Post unavailable.' using errcode='42501';end if;
  if auth.uid() is not null and (new.reporter_id is distinct from auth.uid() or new.reported_author_id=auth.uid() or not wired_profile_moderation.can_submit_in(new.reported_community_id,new.reported_author_id)) then
    raise exception 'Post unavailable to flag.' using errcode='42501';
  end if;
  new.app_review_only:=wired_profile_moderation.report_target_is_staff(new.reported_community_id,new.reported_author_id);
 else new.app_review_only:=false;new.reported_author_id:=null;new.reported_community_id:=null;
 end if;
 return new;
end;
$$;
revoke all on function wired_profile_moderation.route_staff_post_report() from public,anon,authenticated;
create trigger route_staff_post_report before insert on public.reports for each row execute function wired_profile_moderation.route_staff_post_report();
update public.reports r set reported_author_id=p.author_id,reported_community_id=p.community_id,app_review_only=wired_profile_moderation.report_target_is_staff(p.community_id,p.author_id) from public.posts p where r.target_type='post' and p.id::text=r.target_id;
-- Ordinary staff must not be able to change routing, targets, evidence or ownership.
revoke update on public.reports from authenticated,anon;
grant update(status) on public.reports to authenticated;
create policy "App administrators view escalated post reports" on public.reports for select to authenticated using(app_review_only and public.is_wired_staff() and reported_author_id is distinct from auth.uid());
create policy "App administrators resolve escalated post reports" on public.reports for update to authenticated using(app_review_only and public.is_wired_staff() and reported_author_id is distinct from auth.uid() and status='open') with check(app_review_only and public.is_wired_staff() and reported_author_id is distinct from auth.uid() and status='resolved');
create policy "Escalated post report visibility guard" on public.reports as restrictive for select to authenticated using(not app_review_only or reporter_id=auth.uid() or (public.is_wired_staff() and reported_author_id is distinct from auth.uid()));
create policy "Escalated post report update guard" on public.reports as restrictive for update to authenticated using(not app_review_only or (public.is_wired_staff() and reported_author_id is distinct from auth.uid() and status='open')) with check(not app_review_only or (public.is_wired_staff() and reported_author_id is distinct from auth.uid() and status='resolved'));
create or replace function wired_profile_moderation.escalate_promoted_staff_reports()
returns trigger language plpgsql security definer set search_path=''
as $$
declare cid uuid; subject_id uuid;
begin
 if tg_table_name='communities' then cid:=new.id;subject_id:=new.owner_id;
 else cid:=new.community_id;subject_id:=new.user_id;end if;
 if wired_profile_moderation.report_target_is_staff(cid,subject_id) then
  update public.member_profile_reports r set scope='app' where r.community_id=cid and r.member_id=subject_id and r.scope='community';
  update public.reports r set app_review_only=true where r.reported_community_id=cid and r.reported_author_id=subject_id and not r.app_review_only;
 end if;
 return new;
end;
$$;
create or replace function wired_profile_moderation.review_community_post_flags(p_community_id uuid,p_report_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 if not public.is_community_curator(p_community_id) then raise exception 'Curator access required.' using errcode='42501';end if;
 if p_report_id is null then
  return (select coalesce(jsonb_agg(to_jsonb(item)),'[]'::jsonb) from (
   select r.id,r.reason,p.title from public.reports r join public.posts p on p.id::text=r.target_id
   where r.status='open' and r.target_type='post' and p.community_id=p_community_id and not r.app_review_only
   order by r.created_at desc limit 100
  ) item);
 end if;
 update public.reports r set status='resolved' where r.id=p_report_id and r.status='open' and r.target_type='post' and not r.app_review_only and exists(select 1 from public.posts p where p.id::text=r.target_id and p.community_id=p_community_id);
 if not found then raise exception 'Open post flag unavailable.' using errcode='22023';end if;
 insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community_id,auth.uid(),'resolve_report','Report '||p_report_id::text||' resolved');
 return null;
end;
$$;
create or replace function public.moderate_remove_community_post(p_community_id uuid,p_post_id uuid,p_report_id uuid default null)
returns void language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();was_removed boolean;closed_reports integer;was_hidden boolean;protected_case boolean:=false;
begin
 if actor is null then raise exception 'Staff access required.' using errcode='42501';end if;
 if p_report_id is not null then
  select r.app_review_only into protected_case from public.reports r where r.id=p_report_id and r.target_type='post' and r.target_id=p_post_id::text and r.reported_author_id is distinct from actor for update;
  if not found then raise exception 'Report unavailable.' using errcode='42501';end if;
 end if;
 if protected_case then
  if not public.is_wired_staff() then raise exception 'App administrator review required.' using errcode='42501';end if;
 elsif not public.can_moderate_community(p_community_id) then raise exception 'Only this community’s staff can remove its posts.' using errcode='42501';end if;
 select removed into was_removed from public.posts where id=p_post_id and community_id=p_community_id for update;
 if not found then raise exception 'Post not found in this community.';end if;
 delete from wired_profile_moderation.hidden_community_posts where post_id=p_post_id;was_hidden:=found;
 if not was_removed then update public.posts set removed=true where id=p_post_id and community_id=p_community_id;end if;
 update public.reports r set status='resolved' where r.target_type='post' and r.target_id=p_post_id::text and r.status='open' and (not r.app_review_only or (protected_case and r.reported_author_id is distinct from actor));
 get diagnostics closed_reports=row_count;
 if not protected_case and (not was_removed or was_hidden or closed_reports>0) then
  insert into public.moderation_actions(community_id,actor_id,action,details) values(p_community_id,actor,case when p_report_id is null then 'remove_post' else 'remove_reported_post' end,'Post '||p_post_id::text||' removed'||case when closed_reports>0 then ' · '||closed_reports::text||' open report(s) resolved' else '' end);
 end if;
end;
$$;