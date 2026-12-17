alter table public.community_profile_titles
 add column title_color text check (title_color is null or title_color ~ '^#[0-9A-Fa-f]{6}$'),
 add column title_font text not null default 'default' check (title_font in ('default','bold','serif','italic','mono','script','rounded','condensed'));
grant insert (title_color,title_font) on public.community_profile_titles to authenticated;
