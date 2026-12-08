do $migration$
declare target regprocedure; definition text; original text;
begin
 foreach target in array array['public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,'public.community_cosmetic_sync_item()'::regprocedure,'wired_private.validate_profile_art_slots()'::regprocedure] loop
  definition:=pg_get_functiondef(target); original:=definition;
  if position('black-serpent' in definition)=0 then
   definition:=replace(definition,$old$'watermelon-profile-banner'$old$,$new$'watermelon-profile-banner','black-serpent-profile-banner'$new$);
   definition:=replace(definition,$old$'watermelon-profile-background'$old$,$new$'watermelon-profile-background','black-serpent-profile-background'$new$);
   definition:=replace(definition,$old$'watermelon-chat-bubble'$old$,$new$'watermelon-chat-bubble','black-serpent-chat-bubble'$new$);
   definition:=replace(definition,$old$'watermelon-profile-'||slot.sku$old$,$new$'watermelon-profile-'||slot.sku,'black-serpent-profile-'||slot.sku$new$);
   if definition=original then raise exception 'Black Serpent slot mapping missing from %',target; end if;
   execute definition;
  end if;
 end loop;
end $migration$;