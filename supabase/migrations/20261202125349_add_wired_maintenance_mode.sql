create table private.wired_maintenance_settings (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false,
 message text not null default 'WIRED is temporarily down for maintenance. Please check back shortly.'
  check (char_length(btrim(message)) between 1 and 400)
);
insert into private.wired_maintenance_settings default values;
revoke all on private.wired_maintenance_settings from public, anon, authenticated, service_role;

create function public.wired_maintenance_status()
returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object('enabled', s.enabled, 'message', s.message, 'can_manage',
  exists(select 1 from public.wired_admins a where a.user_id = (select auth.uid()) and a.role = 'owner'))
 from private.wired_maintenance_settings s where s.singleton;
$$;

create function public.set_wired_maintenance(p_enabled boolean, p_message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
 if not exists(select 1 from public.wired_admins a where a.user_id = (select auth.uid()) and a.role = 'owner') then
  raise insufficient_privilege using message = 'Only a WIRED owner can manage maintenance mode.';
 end if;
 update private.wired_maintenance_settings
 set enabled = p_enabled, message = btrim(p_message)
 where singleton;
 return public.wired_maintenance_status();
end;
$$;

create function public.wired_maintenance_write_allowed()
returns boolean language sql stable security definer set search_path = '' as $$
 select not exists (select 1 from private.wired_maintenance_settings s where s.enabled)
  or exists (select 1 from public.wired_admins a where a.user_id = (select auth.uid()) and a.role = 'owner');
$$;

create function public.wired_maintenance_pre_request()
returns void language plpgsql stable set search_path = '' as $$
begin
 if coalesce(current_setting('request.method', true), '') not in ('GET','HEAD','OPTIONS')
  and not public.wired_maintenance_write_allowed() then
  raise sqlstate 'PT503' using message = 'WIRED is temporarily in maintenance mode. Please try again shortly.';
 end if;
end;
$$;

revoke all on function public.wired_maintenance_status(), public.set_wired_maintenance(boolean, text),
 public.wired_maintenance_write_allowed(), public.wired_maintenance_pre_request()
 from public, anon, authenticated, service_role;
grant execute on function public.wired_maintenance_status(), public.wired_maintenance_write_allowed(),
 public.wired_maintenance_pre_request() to anon, authenticated, service_role;
grant execute on function public.set_wired_maintenance(boolean, text) to authenticated;

create policy "WIRED maintenance prevents media uploads"
on storage.objects as restrictive for insert to anon, authenticated
with check ((select public.wired_maintenance_write_allowed()));
create policy "WIRED maintenance prevents media changes"
on storage.objects as restrictive for update to anon, authenticated
using ((select public.wired_maintenance_write_allowed()))
with check ((select public.wired_maintenance_write_allowed()));
create policy "WIRED maintenance prevents media deletion"
on storage.objects as restrictive for delete to anon, authenticated
using ((select public.wired_maintenance_write_allowed()));

alter role authenticator set pgrst.db_pre_request = 'public.wired_maintenance_pre_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
