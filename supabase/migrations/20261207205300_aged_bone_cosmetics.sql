do $migration$
declare target regprocedure; definition text; original text;
begin
 foreach target in array array['public.set_my_profile_cosmetic(uuid,boolean)'::regprocedure,'public.community_cosmetic_sync_item()'::regprocedure,'wired_private.validate_profile_art_slots()'::regprocedure] loop
  definition:=pg_get_functiondef(target); original:=definition;
  definition:=replace(definition,$old$'red-tech-profile-banner')$old$,$new$'red-tech-profile-banner','aged-bone-profile-banner')$new$);
  definition:=replace(definition,$old$'red-tech-profile-background')$old$,$new$'red-tech-profile-background','aged-bone-profile-background')$new$);
  definition:=replace(definition,$old$'red-tech-chat-bubble')$old$,$new$'red-tech-chat-bubble','aged-bone-chat-bubble')$new$);
  definition:=replace(definition,$old$'red-tech-profile-'||slot.sku)$old$,$new$'red-tech-profile-'||slot.sku,'aged-bone-profile-'||slot.sku)$new$);
  if definition=original and position('aged-bone' in definition)=0 then raise exception 'Aged Bone slot mapping missing from %',target; end if;
  if definition<>original then execute definition; end if;
 end loop;
end $migration$;
insert into public.global_store_items(id,sku,name,description,category,image_url,price_points,active,sort_order)
values
 ('2379ec6e-ad8f-47b8-a853-82241788e565','aged-bone-chat-bubble','Aged Bone Chat Bubble','Weathered bone and skull message panel.','Profile cosmetics','assets/profile/aged-bone/chat-bubble.webp',250,false,49),
 (gen_random_uuid(),'aged-bone-profile-frame','Aged Bone Profile Frame','Horned skull and aged bone circular frame.','Profile cosmetics','assets/profile/aged-bone/frame.webp',400,false,45),
 (gen_random_uuid(),'aged-bone-profile-banner','Aged Bone Banner','Wide gothic skull and weathered bone artwork.','Profile cosmetics','assets/profile/aged-bone/banner.webp',250,false,46),
 (gen_random_uuid(),'aged-bone-profile-background','Aged Bone Background','Dark portrait-oriented gothic bone artwork.','Profile cosmetics','assets/profile/aged-bone/background.webp',250,false,47),
 (gen_random_uuid(),'aged-bone-nameplate','Aged Bone Nameplate','Weathered bone username plate.','Profile cosmetics','assets/profile/aged-bone/nameplate.webp',250,false,48)
on conflict (sku) do nothing;
