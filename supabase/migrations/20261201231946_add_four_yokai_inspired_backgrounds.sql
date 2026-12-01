insert into public.global_store_items (sku, name, description, category, image_url, price_points, active, sort_order)
values
  ('yokai-bg-the-crimson-stall', 'The Crimson Stall', 'A red lamp stains the cracked tiles of an abandoned washroom. Inspired by Aka Manto.', 'Yokai Backgrounds', 'assets/yokai-backgrounds/the-crimson-stall.webp', 550, true, 250),
  ('yokai-bg-pawprints-after-midnight', 'Pawprints After Midnight', 'Wet pawprints trail past shuttered houses beneath the last streetlamp. Inspired by Jinmenken.', 'Yokai Backgrounds', 'assets/yokai-backgrounds/pawprints-after-midnight.webp', 550, true, 251),
  ('yokai-bg-the-harvest-after-dark', 'The Harvest After Dark', 'Split melons lie beneath a sickle moon behind an abandoned farmhouse. Inspired by Makuwauri no Bakemono.', 'Yokai Backgrounds', 'assets/yokai-backgrounds/the-harvest-after-dark.webp', 750, true, 252),
  ('yokai-bg-the-red-root-hollow', 'The Red Root Hollow', 'Crimson roots knot around a forest hollow where tiny lights glimmer in the leaf litter. Inspired by Tsutsugamushi.', 'Yokai Backgrounds', 'assets/yokai-backgrounds/the-red-root-hollow.webp', 550, true, 253)
on conflict (sku) do nothing;
