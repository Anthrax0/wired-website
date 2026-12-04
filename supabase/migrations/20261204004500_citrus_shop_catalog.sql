insert into public.global_store_items (sku, name, description, category, image_url, price_points, active, sort_order)
values
  ('citrus-profile-frame', 'Citrus Profile Frame', 'An illustrated orange wreath for your profile photo.', 'Profile cosmetics', 'assets/profile/citrus/frame.webp', 400, true, 27),
  ('citrus-nameplate', 'Citrus Nameplate', 'An orange comic-style nameplate.', 'Profile cosmetics', 'assets/profile/citrus/nameplate.webp', 250, true, 28),
  ('citrus-profile-banner', 'Citrus Profile Banner', 'A widescreen citrus splash for your profile banner.', 'Profile cosmetics', 'assets/profile/citrus/banner.webp', 250, true, 29),
  ('citrus-profile-background', 'Citrus Profile Background', 'A citrus comic backdrop for your profile.', 'Profile cosmetics', 'assets/profile/citrus/background.webp', 250, true, 30)
on conflict (sku) do nothing;
