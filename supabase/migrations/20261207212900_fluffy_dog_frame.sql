insert into public.global_store_items(id,sku,name,description,category,image_url,price_points,active,sort_order)
values (gen_random_uuid(),'fluffy-dog-profile-frame','Fluffy Dog','Soft golden-brown fur, floppy ears, red leather collar and a bone-shaped tag.','Profile cosmetics','assets/profile/fluffy-dog/frame.webp',400,false,50)
on conflict (sku) do nothing;
