CREATE OR REPLACE FUNCTION public.wired_purchase_once(p_request_id uuid, p_operation text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r wired_internal.transaction_requests%rowtype; out_result jsonb;
family text; ids uuid[]; item record; total integer; balance integer; purchased integer:=0; purchase_id uuid; expected integer;
begin
if u is null or p_request_id is null or p_payload is null or p_operation is null then raise exception 'Authentication and request details required'; end if;
if p_operation not in ('gift','adoption','background','theme_set') then raise exception 'Unsupported operation'; end if;
insert into wired_internal.transaction_requests(user_id,request_id,operation,payload) values(u,p_request_id,p_operation,p_payload) on conflict do nothing;
select * into strict r from wired_internal.transaction_requests where user_id=u and request_id=p_request_id for update;
if r.operation is distinct from p_operation or r.payload is distinct from p_payload then raise exception 'Request ID already used with different details'; end if;
if r.result is not null then return r.result; end if;
case p_operation when 'gift' then out_result:=public.purchase_global_friend_gift(p_payload->>'gift_key');
when 'adoption' then out_result:=jsonb_build_object('pet_id',public.adopt_pet(p_payload->>'species_slug',p_payload->>'nickname'));
when 'background' then out_result:=public.purchase_my_yokai_background((p_payload->>'item_id')::uuid);
when 'theme_set' then
 family:=p_payload->>'family';
 expected:=(p_payload->>'max_price')::integer;
 if family is null or family !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(family)>80 or expected is null or expected<0 then raise exception 'Invalid theme set'; end if;
 perform 1 from public.profiles where id=u for update;
 if not found then raise exception 'Member account not found'; end if;
 select array_agg(i.id) into ids from (select id from public.global_store_items where active and not coalesce(retired,false) and lower(category)='profile cosmetics' and sku=any(array[family||'-profile-frame',family||'-nameplate',family||'-profile-banner',family||'-profile-background',family||'-chat-bubble']) order by id for share) i;
 if coalesce(cardinality(ids),0)<>5 then raise exception 'This complete theme set is not available'; end if;
 select coalesce(sum(greatest(1,floor(i.price_points::numeric*0.8)::integer)),0)::integer into total from public.global_store_items i where i.id=any(ids) and not exists(select 1 from public.global_store_purchases p where p.user_id=u and p.item_id=i.id);
 if total>expected then raise exception 'Theme set price changed. Refresh the shop.'; end if;
 select coalesce(sum(amount),0)::integer into balance from public.global_wallet_transactions where user_id=u;
 if balance<total then raise exception 'Not enough WIRED points for this theme set'; end if;
 for item in select i.id,i.name,greatest(1,floor(i.price_points::numeric*0.8)::integer) as paid from public.global_store_items i where i.id=any(ids) and not exists(select 1 from public.global_store_purchases p where p.user_id=u and p.item_id=i.id) order by i.id loop
 insert into public.global_store_purchases(user_id,item_id,price_points) values(u,item.id,item.paid) returning id into purchase_id;
 insert into public.global_wallet_transactions(user_id,amount,transaction_type,source_id,description) values(u,-item.paid,'purchase','store:'||purchase_id::text,'Theme Set: '||item.name);
 purchased:=purchased+1;
 end loop;
 out_result:=jsonb_build_object('purchased',purchased,'price_points',total,'balance',balance-total);
end case;
if out_result is null then raise exception 'Missing transaction result'; end if;
update wired_internal.transaction_requests set result=out_result where user_id=u and request_id=p_request_id;
return out_result;
end $function$

revoke execute on function public.wired_purchase_once(uuid,text,jsonb) from public,anon;
grant execute on function public.wired_purchase_once(uuid,text,jsonb) to authenticated,service_role;
