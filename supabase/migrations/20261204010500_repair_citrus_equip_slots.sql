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
    definition := replace(definition, $old$'thorn-garden-profile-banner')$old$, $new$'thorn-garden-profile-banner', 'citrus-profile-banner')$new$);
    definition := replace(definition, $old$'thorn-garden-profile-background')$old$, $new$'thorn-garden-profile-background', 'citrus-profile-background')$new$);
    definition := replace(definition, $old$'thorn-garden-chat-bubble')$old$, $new$'thorn-garden-chat-bubble', 'citrus-chat-bubble')$new$);
    definition := replace(definition, $old$'thorn-garden-profile-'||slot.sku)$old$, $new$'thorn-garden-profile-'||slot.sku, 'citrus-profile-'||slot.sku)$new$);
    if position('citrus' in definition) = 0 then
      raise exception 'Citrus artwork is missing from %', target;
    end if;
    execute definition;
  end loop;
end
$migration$;
