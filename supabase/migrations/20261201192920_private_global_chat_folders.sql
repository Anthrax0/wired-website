create table public.chat_folders (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 40),
 unique (owner_id,id)
);
create unique index chat_folders_owner_name on public.chat_folders(owner_id,lower(btrim(name)));
create table public.chat_folder_threads (
 owner_id uuid not null default auth.uid(),
 thread_id uuid not null references public.threads(id) on delete cascade,
 folder_id uuid not null,
 primary key (owner_id,thread_id),
 foreign key (owner_id,folder_id) references public.chat_folders(owner_id,id) on delete cascade
);
create index chat_folder_threads_folder_idx on public.chat_folder_threads(owner_id,folder_id);
alter table public.chat_folders enable row level security;
alter table public.chat_folder_threads enable row level security;
revoke all on public.chat_folders,public.chat_folder_threads from public,anon,authenticated;
grant select,delete on public.chat_folders,public.chat_folder_threads to authenticated;
grant insert(name),update(name) on public.chat_folders to authenticated;
grant insert(thread_id,folder_id),update(folder_id) on public.chat_folder_threads to authenticated;
create policy "Members manage their chat folders" on public.chat_folders for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy "Members read their chat folder assignments" on public.chat_folder_threads for select to authenticated
 using (owner_id=(select auth.uid()));
create policy "Members remove their chat folder assignments" on public.chat_folder_threads for delete to authenticated
 using (owner_id=(select auth.uid()));
create policy "Members insert their global chat folder assignments" on public.chat_folder_threads for insert to authenticated
  with check (owner_id=(select auth.uid()) and exists (
  select 1 from public.threads t join public.thread_members m on m.thread_id=t.id
  where t.id=chat_folder_threads.thread_id and t.community_id is null and t.kind in ('dm','group')
    and m.user_id=(select auth.uid()) and m.hidden_at is null
  ));
create policy "Members update their global chat folder assignments" on public.chat_folder_threads for update to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()) and exists (
  select 1 from public.threads t join public.thread_members m on m.thread_id=t.id
  where t.id=chat_folder_threads.thread_id and t.community_id is null and t.kind in ('dm','group')
    and m.user_id=(select auth.uid()) and m.hidden_at is null
  ));
