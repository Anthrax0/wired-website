# Fluffy Dog chat bubble release
Owner approved a no-tag design with fixed ears, continuous fur and a continuous red collar with one centered buckle. Renderer uses the existing original frame art at a uniform fixed scale for four corners, individually generated fur strands for the three expandable edges, and a continuous leather rail for the bottom. The tag is excluded. This is an implementation approximation of the generated visual reference, not an exact raster export.
 
Before release:
1. Review Chromium and WebKit screenshot artifacts; test single-letter, wide, multiline, and long unbroken messages. Verify appearance in actual global/community chat and store/profile previews.
2. Register the item only when the branch is ready for production. Existing comparable chat bubbles cost 250 points; proposed matching price, subject to owner confirmation. No existing Fluffy Dog chat-bubble item was found at implementation time. Run the following SQL only after visual checks, keeping the existing SKU untouched on conflict.
 
```sql
insert into public.global_store_items(id,sku,name,description,category,image_url,price_points,active,sort_order)
values ('c84278db-4ea6-493d-a916-8ce94814746e','fluffy-dog-chat-bubble','Fluffy Dog Chat Bubble','Golden-brown fur, floppy ears and a red leather collar with a centered buckle.','Profile cosmetics',null,250,true,50)
on conflict (sku) do nothing;
```
 
The existing profile frame asset and other cosmetics are unchanged. No live database writes have been made. Verify the store row ID matches app.js before activating.
