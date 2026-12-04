insert into public.pet_species (
  slug, name, description, rarity, emoji, adoption_cost, active, sort_order,
  ability_name, ability_description, personality, evolution_level,
  evolved_name, evolved_emoji, evolution_description,
  third_evolution_level, third_evolved_name, third_evolution_description,
  fourth_evolution_level, fourth_evolved_name, fourth_evolution_description
)
values (
  'shironeri', 'Shirōneri', 'A drifting bundle of stitched cloth that grows into a tattered dragon.', 'common', '🐉', 150, true, 390,
  'Rag Flutter', 'Sweeps a fluttering strip of cloth at its target.', 'Quiet, curious, and protective.',
  15, 'Awakened Shirōneri', '🐉', 'The cloth takes a serpentine shape and learns Stitched Coil.',
  45, 'Ascendant Shirōneri', 'Its horns grow in and it learns Tattered Lash.',
  90, 'Eternal Shirōneri', 'Its dragon form fully unfurls and unlocks Hollow Roar.'
)
on conflict (slug) do nothing;
