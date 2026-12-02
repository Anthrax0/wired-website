create table public.gift_wishlist_items (
 user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 gift_key text not null check (gift_key in ('coffee', 'cookie', 'cake', 'pizza', 'burger', 'sushi', 'cocktail', 'mocktail', 'dinner', 'flowers', 'roses', 'chocolates', 'teddy', 'heart', 'champagne', 'doughnut', 'ice_cream', 'cupcake', 'bubble_tea', 'ramen', 'red_wine', 'withered_rose', 'gothic_candle', 'crystal_ball', 'precious_gem', 'diamond_ring', 'royal_crown')),
 primary key (user_id, gift_key)
);
alter table public.gift_wishlist_items enable row level security;
revoke all on public.gift_wishlist_items from public, anon, authenticated;
grant select, delete on public.gift_wishlist_items to authenticated;
grant insert (gift_key) on public.gift_wishlist_items to authenticated;

create policy "Members read wishlists when gifting is allowed"
on public.gift_wishlist_items for select to authenticated
using ((select auth.uid()) is not null
 and (user_id = (select auth.uid()) or public.wired_gift_sender_allowed(user_id)));

create policy "Members add their own gift wishes"
on public.gift_wishlist_items for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "Members remove their own gift wishes"
on public.gift_wishlist_items for delete to authenticated
using (user_id = (select auth.uid()));
