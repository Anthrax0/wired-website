alter table wired_private.community_contests drop constraint community_contests_community_id_fkey, add constraint community_contests_community_id_fkey foreign key(community_id) references public.communities(id) on delete cascade;
alter table wired_private.community_contests drop constraint community_contests_creator_id_fkey, add constraint community_contests_creator_id_fkey foreign key(creator_id) references public.profiles(id) on delete cascade;
alter table wired_private.community_contests drop constraint community_contests_winner_id_fkey, add constraint community_contests_winner_id_fkey foreign key(winner_id) references public.profiles(id) on delete set null;
alter table wired_private.community_contest_entries drop constraint community_contest_entries_user_id_fkey, add constraint community_contest_entries_user_id_fkey foreign key(user_id) references public.profiles(id) on delete cascade;
create function wired_private.refund_deleted_contest() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status='open' and old.prize>0 and exists(select 1 from public.profiles where id=old.creator_id) then
  insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(old.creator_id,old.prize,'earn',old.id::text,'Contest prize refund on removal') on conflict do nothing;
 end if;
 return old;
end; $$;
revoke all on function wired_private.refund_deleted_contest() from public,anon,authenticated;
create trigger refund_removed_contest before delete on wired_private.community_contests for each row execute function wired_private.refund_deleted_contest();;
