alter table public.communities add column if not exists icon_url text;
notify pgrst, 'reload schema';
