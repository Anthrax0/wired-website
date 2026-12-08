alter table public.messages add column if not exists client_send_id uuid;
create unique index if not exists messages_client_send_unique on public.messages (author_id,thread_id,client_send_id) where client_send_id is not null;
