alter table public.global_store_items
  add column retired boolean not null default false,
  add constraint retired_store_items_are_inactive check (not retired or not active);

update public.global_store_items
set active = false, retired = true
where sku in (
  'neon-profile-frame',
  'cyberpunk-nameplate',
  'violet-profile-theme',
  'black-rose-profile-frame',
  'black-rose-nameplate',
  'moonlit-yokai-frame',
  'spirit-nameplate',
  'shinobi-profile-frame',
  'shinobi-nameplate',
  'ninja-profile-theme',
  'inferno-profile-theme',
  'inferno-nameplate',
  'inferno-profile-frame',
  'frost-profile-frame',
  'frost-nameplate',
  'frost-profile-theme'
);

create or replace function public.my_store_inventory()
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'item_id', p.item_id, 'price_points', p.price_points, 'created_at', p.created_at,
    'global_store_items', jsonb_build_object(
      'id', i.id, 'sku', i.sku, 'name', i.name, 'description', i.description,
      'category', i.category, 'image_url', i.image_url, 'price_points', i.price_points
    )
  ) order by p.created_at desc), '[]'::jsonb)
  from public.global_store_purchases p
  join public.global_store_items i on i.id = p.item_id
  where p.user_id = (select auth.uid()) and not i.retired;
$$;

create function wired_private.reject_retired_cosmetics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  items uuid[];
begin
  if tg_table_name = 'profiles' then
    items := array[new.equipped_frame_item_id, new.equipped_nameplate_item_id, new.equipped_theme_item_id];
  else
    items := array[new.item_id];
  end if;

  if exists (select 1 from public.global_store_items where id = any(items) and retired) then
    raise exception 'This cosmetic has been retired.';
  end if;

  return new;
end;
$$;

revoke all on function wired_private.reject_retired_cosmetics() from public, anon, authenticated;

create trigger reject_retired_global_cosmetics
before insert or update of equipped_frame_item_id, equipped_nameplate_item_id, equipped_theme_item_id
on public.profiles
for each row execute function wired_private.reject_retired_cosmetics();

create trigger reject_retired_community_cosmetics
before insert or update of item_id on public.community_profile_cosmetics
for each row execute function wired_private.reject_retired_cosmetics();

update public.profiles p
set equipped_frame_item_id = case when p.equipped_frame_item_id = any(r.ids) then null else p.equipped_frame_item_id end,
    equipped_nameplate_item_id = case when p.equipped_nameplate_item_id = any(r.ids) then null else p.equipped_nameplate_item_id end,
    equipped_theme_item_id = case when p.equipped_theme_item_id = any(r.ids) then null else p.equipped_theme_item_id end
from (select array_agg(id) as ids from public.global_store_items where retired) r
where p.equipped_frame_item_id = any(r.ids)
   or p.equipped_nameplate_item_id = any(r.ids)
   or p.equipped_theme_item_id = any(r.ids);

delete from public.community_profile_cosmetics c
using public.global_store_items i
where c.item_id = i.id and i.retired;
