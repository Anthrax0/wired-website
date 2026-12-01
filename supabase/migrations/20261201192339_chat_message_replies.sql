alter table public.messages add column reply_to_id bigint;
alter table public.messages add constraint messages_reply_to_fkey
  foreign key (reply_to_id) references public.messages(id) on delete set null;

create function private.wired_validate_message_reply()
returns trigger language plpgsql set search_path=''
as $$
begin
  if new.reply_to_id is null then return new; end if;
  if new.reply_to_id >= new.id or not exists (
    select 1 from public.messages m
    where m.id=new.reply_to_id and m.thread_id=new.thread_id and m.unsent_at is null
      and public.wired_can_interact_with(m.author_id)
  ) then
    raise exception 'The original message is unavailable.' using errcode='23514';
  end if;
  return new;
end
$$;
revoke all on function private.wired_validate_message_reply() from public, anon, authenticated;
create trigger wired_validate_message_reply
before insert or update of reply_to_id,thread_id on public.messages
for each row execute function private.wired_validate_message_reply();
create index messages_reply_to_id_idx on public.messages(reply_to_id) where reply_to_id is not null;
