insert into public.global_store_items(id,sku,name,description,category,price_points,active,sort_order)
select '97d56300-6487-4c56-9504-5115fa0a0703', 'thorn-garden-chat-bubble', 'Thorn Garden Chat Bubble',
       'Rose-red text framed by silver thorns, burgundy roses, and white rabbits.',
       'Profile cosmetics', 250, true, sort_order+1
from public.global_store_items where sku='thorn-garden-profile-frame';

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
 if v_item.sku in ('emo-kitty-chat-bubble','glitched-chat-bubble','thorn-garden-chat-bubble') then v_slot:='chat_bubble';
 elsif v_item.sku in ('emo-kitty-profile-banner','glitched-profile-banner','thorn-garden-profile-banner') then v_slot:='banner';
 elsif v_item.sku in ('emo-kitty-profile-background','glitched-profile-background','thorn-garden-profile-background') then v_slot:='background';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%frame%' then v_slot:='frame';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%nameplate%' then v_slot:='nameplate';
 elsif lower(coalesce(v_item.sku,'')||' '||coalesce(v_item.name,'')) like '%theme%' then v_slot:='theme';
 else raise exception 'Item is not an equippable cosmetic.'; end if;
 if v_slot='chat_bubble' then
  update public.profiles set equipped_chat_bubble_item_id=case when p_equip then p_item_id else null end where id=v_user returning * into v_profile;
 elsif v_slot='banner' then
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
 return jsonb_build_object('username',v_profile.username,'slot',v_slot,'frame',v_profile.equipped_frame_item_id,'nameplate',v_profile.equipped_nameplate_item_id,'theme',v_profile.equipped_theme_item_id,'banner',v_profile.equipped_banner_item_id,'background',v_profile.equipped_background_item_id,'chat_bubble',v_profile.equipped_chat_bubble_item_id,'action',case when p_equip then 'equipped' else 'unequipped' end);
end $function$;

CREATE OR REPLACE FUNCTION wired_private.validate_profile_art_slots()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1
    from (values (new.equipped_banner_item_id,'banner'),
                 (new.equipped_background_item_id,'background'),
                 (new.equipped_chat_bubble_item_id,'chat-bubble')) as slot(item_id,sku)
    where slot.item_id is not null and not exists (
      select 1 from public.global_store_items i
      join public.global_store_purchases p on p.item_id=i.id
      where p.user_id=new.id and i.id=slot.item_id and (case when slot.sku='chat-bubble' then i.sku in ('emo-kitty-chat-bubble','glitched-chat-bubble','thorn-garden-chat-bubble') else i.sku in ('emo-kitty-profile-'||slot.sku,'glitched-profile-'||slot.sku,'thorn-garden-profile-'||slot.sku) end) and not i.retired
    )
  ) then raise exception 'You must own the correct profile artwork to equip it.'; end if;
  return new;
end;
$function$;
