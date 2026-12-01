drop policy "Replies must reference a visible comment" on public.post_comments;

create function private.check_visible_post_comment_parent()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parent_comment_id is not null and not exists (
    select 1 from public.post_comments parent
    where parent.id = new.parent_comment_id and parent.post_id = new.post_id
  ) then
    raise foreign_key_violation using message = 'The comment you are replying to is unavailable.';
  end if;
  return new;
end;
$$;

revoke all on function private.check_visible_post_comment_parent() from public, anon, authenticated;

create trigger check_visible_post_comment_parent
before insert or update of parent_comment_id, post_id on public.post_comments
for each row execute function private.check_visible_post_comment_parent();
