do $migration$
declare target regprocedure; definition text; original text;
begin
 foreach target in array array['public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,'public.community_cosmetic_sync_item()'::regprocedure,'wired_private.validate_profile_art_slots()'::regprocedure] loop
  definition:=pg_get_functiondef(target); original:=definition;
  if position('neon-punk' in definition)=0 then
   definition:=replace(definition,$old$'red-tech-profile-banner'$old$,$new$'red-tech-profile-banner','neon-punk-profile-banner'$new$);
   definition:=replace(definition,$old$'red-tech-profile-background'$old$,$new$'red-tech-profile-background','neon-punk-profile-background'$new$);
   definition:=replace(definition,$old$'red-tech-chat-bubble'$old$,$new$'red-tech-chat-bubble','neon-punk-chat-bubble'$new$);
   definition:=replace(definition,$old$'red-tech-profile-'||slot.sku$old$,$new$'red-tech-profile-'||slot.sku,'neon-punk-profile-'||slot.sku$new$);
   if definition=original then raise exception 'Neon Punk slot mapping missing from %',target; end if;
   execute definition;
  end if;
 end loop;
end $migration$;
insert into public.global_store_items(id,sku,name,description,category,image_url,price_points,active,sort_order)
values
 ('6809e581-e7bd-4fa3-882e-537687641c03','neon-punk-chat-bubble','Neon Punk Chat Bubble','Black leather and silver safety pins with hot-pink message text.','Profile cosmetics','assets/profile/neon-punk/chat-bubble.webp',250,false,55),
 (gen_random_uuid(),'neon-punk-profile-frame','Neon Punk Profile Frame','Black leather circular frame with chrome safety pins and hot-pink lightning.','Profile cosmetics','assets/profile/neon-punk/frame.webp',400,false,51),
 (gen_random_uuid(),'neon-punk-profile-banner','Neon Punk Banner','Black and hot-pink punk banner with silver hardware.','Profile cosmetics','assets/profile/neon-punk/banner.webp',250,false,52),
 (gen_random_uuid(),'neon-punk-profile-background','Neon Punk Background','Black leather portrait background with neon pink accents.','Profile cosmetics','assets/profile/neon-punk/background.webp',250,false,53),
 (gen_random_uuid(),'neon-punk-nameplate','Neon Punk Nameplate','Silver grommets, safety pins and pink lightning around your username.','Profile cosmetics','assets/profile/neon-punk/nameplate.webp',250,false,54)
on conflict (sku) do nothing;
