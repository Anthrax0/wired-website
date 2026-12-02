create function wired_profile_moderation.community_member_activity(p_community_id uuid, p_days integer, p_page integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  since_at timestamptz;
begin
  if actor is null or p_community_id is null
     or not public.can_moderate_community(p_community_id)
     or not exists (select 1 from public.communities where id=p_community_id)
     or exists (
       select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=actor
         and (b.expires_at is null or b.expires_at>now())
     ) then
    raise exception 'Community staff access required.' using errcode='42501';
  end if;
  if p_days is null or p_days not in (7,30) or p_page is null or p_page<0 then
    raise exception 'Choose a valid activity period and page.' using errcode='22023';
  end if;
  since_at := statement_timestamp() - make_interval(days=>p_days);
  return (
    with selected as (
      select m.user_id, m.joined_at, p.username
      from public.community_members m
      join public.profiles p on p.id=m.user_id
      where m.community_id=p_community_id and not coalesce(m.banned,false)
        and (m.banned_until is null or m.banned_until<=now())
        and not exists (
          select 1 from public.community_bans b where b.community_id=p_community_id and b.user_id=m.user_id
            and (b.expires_at is null or b.expires_at>now())
        )
      order by lower(p.username), m.user_id
      limit 21 offset p_page::bigint*20
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'name',s.username,'joined',s.joined_at,
      'posts',(select count(*) from public.posts p where p.community_id=p_community_id
        and p.author_id=s.user_id and not p.removed and p.created_at>=since_at),
      'comments',(select count(*) from public.post_comments c join public.posts p on p.id=c.post_id
        where p.community_id=p_community_id and not p.removed and c.author_id=s.user_id and c.created_at>=since_at),
      'checkins',(select count(*) from public.community_checkins c where c.community_id=p_community_id
        and c.user_id=s.user_id and c.created_at>=since_at)
    ) order by lower(s.username),s.user_id),'[]'::jsonb)
    from selected s
  );
end;
$$;
revoke all on function wired_profile_moderation.community_member_activity(uuid,integer,integer) from public, anon;
grant execute on function wired_profile_moderation.community_member_activity(uuid,integer,integer) to authenticated;

create function public.community_member_activity(p_community_id uuid,p_days integer default 7,p_page integer default 0)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select wired_profile_moderation.community_member_activity(p_community_id,p_days,p_page);
$$;
revoke all on function public.community_member_activity(uuid,integer,integer) from public, anon;
grant execute on function public.community_member_activity(uuid,integer,integer) to authenticated;
