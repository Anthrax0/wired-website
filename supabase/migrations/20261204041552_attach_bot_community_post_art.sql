-- Use WIRED's existing illustrated backgrounds for bot community posts.
create or replace function private.wired_attach_bot_post_art()
returns trigger language plpgsql set search_path = '' as $$
declare
  art_url text;
begin
  if not exists (select 1 from public.profiles where id = new.author_id and is_test_bot) then
    return new;
  end if;

  select 'https://anthrax0.github.io/wired-website/' || i.image_url into art_url
  from public.global_store_items i
  where i.active and i.sku like 'yokai-bg-%' and i.image_url like 'assets/yokai-backgrounds/%.webp'
  order by md5(new.id::text || i.sku)
  limit 1;

  if art_url is not null then
    new.metadata := coalesce(new.metadata, '{}'::jsonb) ||
      jsonb_build_object('media_url', art_url, 'media_urls', jsonb_build_array(art_url));
  end if;
  return new;
end;
$$;

drop trigger if exists wired_attach_bot_post_art on public.posts;
create trigger wired_attach_bot_post_art before insert or update of metadata on public.posts
for each row when (new.kind in ('blog','image') and not (coalesce(new.metadata,'{}'::jsonb) ?| array['media_url','media_urls']))
execute function private.wired_attach_bot_post_art();

update public.posts p set metadata = p.metadata
from public.profiles a
where a.id = p.author_id and a.is_test_bot and not p.removed and p.kind in ('blog','image')
  and not (coalesce(p.metadata,'{}'::jsonb) ?| array['media_url','media_urls']);

-- Only newly published posts get automatic artwork from now on.
drop trigger wired_attach_bot_post_art on public.posts;
create trigger wired_attach_bot_post_art before insert on public.posts
for each row when (new.kind in ('blog','image') and not (coalesce(new.metadata,'{}'::jsonb) ?| array['media_url','media_urls']))
execute function private.wired_attach_bot_post_art();
