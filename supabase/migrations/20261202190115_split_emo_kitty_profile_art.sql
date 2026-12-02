alter table public.profiles
  add column equipped_banner_item_id uuid references public.global_store_items(id),
  add column equipped_background_item_id uuid references public.global_store_items(id);

alter table public.community_profile_cosmetics
  drop constraint community_profile_cosmetics_slot_check,
  add constraint community_profile_cosmetics_slot_check
    check (slot in ('theme', 'frame', 'nameplate', 'banner', 'background'));

insert into public.global_store_items (sku,name,description,category,price_points,active,sort_order)
select piece.sku,piece.name,piece.description,'Profile cosmetics',250,true,theme.sort_order+piece.position
from public.global_store_items theme
cross join (values
 ('emo-kitty-profile-banner','Emo Kitty Banner','Emo Kitty artwork for the top of your profile.',1),
 ('emo-kitty-profile-background','Emo Kitty Background','Emo Kitty artwork behind your profile content.',2)
) as piece(sku,name,description,position)
where theme.sku='emo-kitty-profile-theme';

insert into public.global_store_purchases (user_id,item_id,price_points)
select distinct on (owned.user_id, piece.id) owned.user_id,piece.id,
       greatest(1, (owned.price_points + case when piece.sku='emo-kitty-profile-banner' then 1 else 0 end) / 2)
from public.global_store_purchases owned
join public.global_store_items theme on theme.id=owned.item_id and theme.sku='emo-kitty-profile-theme'
cross join public.global_store_items piece
where piece.sku in ('emo-kitty-profile-banner','emo-kitty-profile-background')
order by owned.user_id,piece.id,owned.created_at,owned.id;

create or replace function public.community_cosmetic_sync_item()
returns trigger
language plpgsql
set search_path = ''
as $$
declare item_sku text; item_retired boolean;
begin
  select p.item_id,i.sku,i.retired into new.item_id,item_sku,item_retired
  from public.global_store_purchases p join public.global_store_items i on i.id=p.item_id
  where p.id=new.purchase_id and p.user_id=new.user_id;
  if new.item_id is null then raise exception 'Purchase not owned'; end if;
  if item_retired then raise exception 'This cosmetic has been retired.'; end if;
  if (new.slot='banner') <> (item_sku='emo-kitty-profile-banner')
     or (new.slot='background') <> (item_sku='emo-kitty-profile-background') then
    raise exception 'Choose a cosmetic that fits this slot.';
  end if;
  return new;
end;
$$;

update public.profiles p
set equipped_banner_item_id=(select id from public.global_store_items where sku='emo-kitty-profile-banner'),
    equipped_background_item_id=(select id from public.global_store_items where sku='emo-kitty-profile-background'),
    equipped_theme_item_id=null
from public.global_store_items theme
where theme.sku='emo-kitty-profile-theme' and p.equipped_theme_item_id=theme.id;

insert into public.community_profile_cosmetics (community_id,user_id,slot,purchase_id,item_id)
select old.community_id,old.user_id,piece.slot,purchase.id,purchase.item_id
from public.community_profile_cosmetics old
join public.global_store_items theme on theme.id=old.item_id and theme.sku='emo-kitty-profile-theme'
cross join (values ('banner','emo-kitty-profile-banner'),('background','emo-kitty-profile-background')) piece(slot,sku)
join public.global_store_items item on item.sku=piece.sku
join public.global_store_purchases purchase on purchase.item_id=item.id and purchase.user_id=old.user_id
on conflict (community_id,user_id,slot) do nothing;

delete from public.community_profile_cosmetics c using public.global_store_items i
where c.item_id=i.id and i.sku='emo-kitty-profile-theme';

update public.global_store_items set active=false, retired=true where sku='emo-kitty-profile-theme';

create function wired_private.validate_profile_art_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from (values (new.equipped_banner_item_id,'emo-kitty-profile-banner'),
                 (new.equipped_background_item_id,'emo-kitty-profile-background')) as slot(item_id,sku)
    where slot.item_id is not null and not exists (
      select 1 from public.global_store_items i
      join public.global_store_purchases p on p.item_id=i.id
      where p.user_id=new.id and i.id=slot.item_id and i.sku=slot.sku and not i.retired
    )
  ) then raise exception 'You must own the correct profile artwork to equip it.'; end if;
  return new;
end;
$$;

revoke all on function wired_private.validate_profile_art_slots() from public, anon, authenticated;

create trigger validate_profile_art_slots
before insert or update of equipped_banner_item_id, equipped_background_item_id on public.profiles
for each row execute function wired_private.validate_profile_art_slots();

create function wired_private.clear_recycled_profile_art()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.global_store_purchases where user_id=old.user_id and item_id=old.item_id) then
    update public.profiles
    set equipped_banner_item_id=null
    where id=old.user_id and equipped_banner_item_id=old.item_id;
    update public.profiles
    set equipped_background_item_id=null
    where id=old.user_id and equipped_background_item_id=old.item_id;
  end if;
  return old;
end;
$$;

revoke all on function wired_private.clear_recycled_profile_art() from public, anon, authenticated;

create trigger clear_recycled_profile_art
after delete on public.global_store_purchases
for each row execute function wired_private.clear_recycled_profile_art();

CREATE OR REPLACE FUNCTION public.set_my_profile_cosmetic(p_item_id uuid, p_equip boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_item public.global_store_items%rowtype; v_slot text; v_profile public.profiles%rowtype;
begin
 if v_user is null then raise exception 'Sign in to update cosmetics.'; end if;
 select * into v_item from public.global_store_items where id=p_item_id and not retired;
 if not found then raise exception 'Store item not found.'; end if;
 if not exists(select 1 from public.global_store_purchases where user_id=v_user and item_id=p_item_id) then raise exception 'Cosmetic is not owned by this account.'; end if;
 if v_item.sku='emo-kitty-profile-banner' then v_slot:='banner';
 elsif v_item.sku='emo-kitty-profile-background' then v_slot:='background';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%frame%' then v_slot:='frame';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%nameplate%' then v_slot:='nameplate';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%theme%' then v_slot:='theme';
 else raise exception 'Item is not an equippable cosmetic.'; end if;
 if v_slot='banner' then
  update public.profiles set equipped_banner_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 elsif v_slot='background' then
  update public.profiles set equipped_background_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 elsif v_slot='frame' then
  update public.profiles set equipped_frame_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 elsif v_slot='nameplate' then
  update public.profiles set equipped_nameplate_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 else
  update public.profiles set equipped_theme_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 end if;
 if not found then raise exception 'Account profile not found.'; end if;
 return jsonb_build_object('username',v_profile.username,'slot',v_slot,'frame',v_profile.equipped_frame_item_id,'nameplate',v_profile.equipped_nameplate_item_id,'theme',v_profile.equipped_theme_item_id,'banner',v_profile.equipped_banner_item_id,'background',v_profile.equipped_background_item_id,'action',case when p_equip then 'equipped' else 'unequipped' end);
end $function$;
