do $migration$
declare target regprocedure; definition text; original text;
begin
 foreach target in array array['public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,'public.community_cosmetic_sync_item()'::regprocedure,'wired_private.validate_profile_art_slots()'::regprocedure] loop
  definition:=pg_get_functiondef(target); original:=definition;
  definition:=replace(definition,$old$'citrus-profile-banner')$old$,$new$'citrus-profile-banner','red-tech-profile-banner')$new$);
  definition:=replace(definition,$old$'citrus-profile-background')$old$,$new$'citrus-profile-background','red-tech-profile-background')$new$);
  definition:=replace(definition,$old$'citrus-chat-bubble')$old$,$new$'citrus-chat-bubble','red-tech-chat-bubble')$new$);
  definition:=replace(definition,$old$'citrus-profile-'||slot.sku)$old$,$new$'citrus-profile-'||slot.sku,'red-tech-profile-'||slot.sku)$new$);
  if definition=original and position('red-tech' in definition)=0 then raise exception 'Red Tech slot mapping missing from %',target; end if;
  if definition<>original then execute definition; end if;
 end loop;
end $migration$;
insert into public.global_store_items(id,sku,name,description,category,image_url,price_points,active,sort_order)
values
 ('dba4231f-83ee-49e8-8409-01ac840c23ee','red-tech-chat-bubble','Red Tech Chat Bubble','Neon red HUD message panel.','Profile cosmetics','assets/profile/red-tech/chat-bubble.webp',250,false,44),
 (gen_random_uuid(),'red-tech-profile-frame','Red Tech Profile Frame','Circular neon red targeting frame.','Profile cosmetics','assets/profile/red-tech/frame.webp',400,false,40),
 (gen_random_uuid(),'red-tech-profile-banner','Red Tech Banner','Wide crimson futuristic HUD artwork.','Profile cosmetics','assets/profile/red-tech/banner.webp',250,false,41),
 (gen_random_uuid(),'red-tech-profile-background','Red Tech Background','Dark portrait-oriented red HUD artwork.','Profile cosmetics','assets/profile/red-tech/background.webp',250,false,42),
 (gen_random_uuid(),'red-tech-nameplate','Red Tech Nameplate','Red angular illuminated username plate.','Profile cosmetics','assets/profile/red-tech/nameplate.webp',250,false,43)
on conflict (sku) do nothing;
