alter table public.profiles
 add column music_youtube_id text
 check (music_youtube_id ~ '^[A-Za-z0-9_-]{11}$');
