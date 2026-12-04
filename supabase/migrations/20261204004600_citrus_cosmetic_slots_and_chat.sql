do $migration$
declare
  target regprocedure;
  definition text;
begin
  foreach target in array array[
    'public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,
    'public.community_cosmetic_sync_item()'::regprocedure,
    'wired_private.validate_profile_art_slots()'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    definition := replace(definition, '''thorn-garden-profile-banner'')''', '''thorn-garden-profile-banner'', ''citrus-profile-banner'')');
    definition := replace(definition, '''thorn-garden-profile-background'')''', '''thorn-garden-profile-background'', ''citrus-profile-background'')');
    definition := replace(definition, '''thorn-garden-chat-bubble'')''', '''thorn-garden-chat-bubble'', ''citrus-chat-bubble'')');
    definition := replace(definition, '''thorn-garden-profile-''||slot.sku)', '''thorn-garden-profile-''||slot.sku, ''citrus-profile-''||slot.sku)');
    execute definition;
  end loop;
end
$migration$;

insert into public.global_store_items (id,sku,name,description,category,image_url,price_points,active,sort_order)
values ('5b8cb6aa-c3c1-4d8d-85fd-4ed46f16db17','citrus-chat-bubble','Citrus Chat Bubble','Orange splash artwork with bright orange chat text.','Profile cosmetics','assets/profile/citrus/chat-bubble.webp',250,true,31)
on conflict (sku) do nothing;
