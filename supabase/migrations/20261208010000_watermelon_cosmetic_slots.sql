do $migration$
declare target regprocedure; definition text; original text;
begin
 foreach target in array array['public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,'public.community_cosmetic_sync_item()'::regprocedure,'wired_private.validate_profile_art_slots()'::regprocedure] loop
  definition:=pg_get_functiondef(target); original:=definition;
  if position('watermelon' in definition)=0 then
   definition:=replace(definition,$old$'neon-splatter-profile-banner'$old$,$new$'neon-splatter-profile-banner','watermelon-profile-banner'$new$);
   definition:=replace(definition,$old$'neon-splatter-profile-background'$old$,$new$'neon-splatter-profile-background','watermelon-profile-background'$new$);
   definition:=replace(definition,$old$'neon-splatter-chat-bubble'$old$,$new$'neon-splatter-chat-bubble','watermelon-chat-bubble'$new$);
   definition:=replace(definition,$old$'neon-splatter-profile-'||slot.sku$old$,$new$'neon-splatter-profile-'||slot.sku,'watermelon-profile-'||slot.sku$new$);
   if definition=original then raise exception 'Watermelon slot mapping missing from %',target; end if;
   execute definition;
  end if;
 end loop;
end $migration$;