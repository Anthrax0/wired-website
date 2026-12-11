-- Release step: apply only after Livewire frontend has passed tests and is deployed.
BEGIN;
ALTER TABLE public.global_store_items DROP CONSTRAINT global_store_items_price_points_check, ADD CONSTRAINT global_store_items_price_points_check CHECK (price_points > 0 OR (price_points = 0 AND sku IN ('wired-staff-profile-frame', 'wired-staff-nameplate', 'wired-staff-profile-banner', 'wired-staff-profile-background', 'wired-staff-chat-bubble', 'wired-staff-anarchy-profile-frame', 'wired-staff-anarchy-nameplate', 'wired-staff-anarchy-profile-banner', 'wired-staff-anarchy-profile-background', 'wired-staff-anarchy-chat-bubble', 'wired-staff-livewire-profile-frame', 'wired-staff-livewire-nameplate', 'wired-staff-livewire-profile-banner', 'wired-staff-livewire-profile-background', 'wired-staff-livewire-chat-bubble')));
ALTER TABLE public.global_store_purchases DROP CONSTRAINT global_store_purchases_price_points_check, ADD CONSTRAINT global_store_purchases_price_points_check CHECK (price_points > 0 OR (price_points = 0 AND item_id IN ('8fd620e5-0188-4f99-96df-2e887ddf0001'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0002'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0003'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0004'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0005'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0011'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0012'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0013'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0014'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0015'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0021'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0022'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0023'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0024'::uuid, '8fd620e5-0188-4f99-96df-2e887ddf0025'::uuid)));
CREATE OR REPLACE FUNCTION wired_private.guard_staff_aesthetic_grants()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.global_store_items i WHERE i.id=NEW.item_id AND i.sku LIKE 'wired-staff-%') AND (NEW.price_points<>0 OR NOT EXISTS(SELECT 1 FROM public.wired_admins a WHERE a.user_id=NEW.user_id AND a.role::text IN ('owner','admin'))) THEN
 RAISE EXCEPTION 'WIRED Staff Aesthetics are free grants reserved for app owners and administrators.';
 END IF;
 RETURN NEW;
END; $$;
INSERT INTO public.global_store_items(id,sku,name,description,category,image_url,price_points,active,retired,sort_order) VALUES
('8fd620e5-0188-4f99-96df-2e887ddf0021','wired-staff-livewire-profile-frame','WIRED Staff Livewire Profile Frame','Metallic silver, graphite and electric red. Exclusive to WIRED owners and administrators.','Profile cosmetics','assets/profile/wired-staff-livewire/frame.webp',0,true,false,9920),
('8fd620e5-0188-4f99-96df-2e887ddf0022','wired-staff-livewire-nameplate','WIRED Staff Livewire Nameplate','Metallic silver, graphite and electric red. Exclusive to WIRED owners and administrators.','Profile cosmetics','assets/profile/wired-staff-livewire/nameplate.webp',0,true,false,9921),
('8fd620e5-0188-4f99-96df-2e887ddf0023','wired-staff-livewire-profile-banner','WIRED Staff Livewire Profile Banner','Metallic silver, graphite and electric red. Exclusive to WIRED owners and administrators.','Profile cosmetics','assets/profile/wired-staff-livewire/banner.webp',0,true,false,9922),
('8fd620e5-0188-4f99-96df-2e887ddf0024','wired-staff-livewire-profile-background','WIRED Staff Livewire Profile Background','Metallic silver, graphite and electric red. Exclusive to WIRED owners and administrators.','Profile cosmetics','assets/profile/wired-staff-livewire/background.webp',0,true,false,9923),
('8fd620e5-0188-4f99-96df-2e887ddf0025','wired-staff-livewire-chat-bubble','WIRED Staff Livewire Chat Bubble','Metallic silver, graphite and electric red. Exclusive to WIRED owners and administrators.','Profile cosmetics','assets/profile/wired-staff-livewire/chat-bubble.webp',0,true,false,9924)
ON CONFLICT (sku) DO NOTHING;
INSERT INTO public.global_store_purchases(user_id,item_id,price_points)
SELECT DISTINCT a.user_id,i.id,0 FROM public.wired_admins a JOIN public.profiles p ON p.id=a.user_id CROSS JOIN public.global_store_items i
WHERE a.role::text IN ('owner','admin') AND i.sku LIKE 'wired-staff-livewire-%' AND NOT EXISTS (SELECT 1 FROM public.global_store_purchases g WHERE g.user_id=a.user_id AND g.item_id=i.id);
COMMIT;
