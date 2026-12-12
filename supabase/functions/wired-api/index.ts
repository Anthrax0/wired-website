import { createClient } from 'npm:@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, PATCH, OPTIONS'};
const out=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,'Content-Type':'application/json'}});
const err=(s:string,n=400)=>out({error:s},n);
const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const admin=serviceKey?createClient(Deno.env.get('SUPABASE_URL')!,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}}):null;
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
 try {
  const h=req.headers.get('Authorization')||'', token=h.startsWith('Bearer ')?h.slice(7):'';
  if(!token) return err('Sign in is required.',401);
  const keys=Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  const key=keys?JSON.parse(keys).default:Deno.env.get('SUPABASE_ANON_KEY');
  if(!key) return err('Supabase configuration missing.',500);
  const sb=createClient(Deno.env.get('SUPABASE_URL')!,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:au,error:ae}=await sb.auth.getUser(token); if(ae||!au.user) return err('Session expired. Please log in again.',401);
  const uid=au.user.id, u=new URL(req.url), path=u.pathname.split('/wired-api')[1]||'/', p=path.split('/').filter(Boolean);
  const b=(req.method==='POST'||req.method==='PATCH')?await req.json().catch(()=>({})): {};
  const getAdminRole=async()=>{if(!admin)return null;const {data,error}=await admin.from('wired_admins').select('role').eq('user_id',uid).maybeSingle();if(error)throw error;return data?.role||null;};
  const adminRole=await getAdminRole();
  if(req.method==='GET'&&path==='/admin/me')return out({is_admin:!!adminRole,role:adminRole});
  if(p[0]==='admin'&&p[1]==='admins'&&req.method==='POST'){
   if(adminRole!=='owner')return err('Only the WIRED owner can manage administrator access.',403);
   const target=String(b.username||'').trim().toLowerCase(), action=String(b.action||'');
   if(!target||!['grant','revoke'].includes(action))return err('Choose a username and grant or revoke action.');
   const {data:profile,error:pe}=await admin.from('profiles').select('id,username').ilike('username',target).maybeSingle();if(pe)throw pe;if(!profile)return err('WIRED user not found.',404);
   if(profile.id===uid&&action==='revoke')return err('The owner account cannot revoke its own access.',403);
   if(action==='grant'){const {error}=await admin.from('wired_admins').upsert({user_id:profile.id,role:'admin',granted_by:uid},{onConflict:'user_id'});if(error)throw error;}
   else {const {error}=await admin.from('wired_admins').delete().eq('user_id',profile.id).neq('role','owner');if(error)throw error;}
   return out({ok:true,action,username:profile.username});
  }
  const globalAdminOnly=(p[0]==='reports'&&p[2]==='resolve')||(p[0]==='posts'&&p[2]==='remove')||(p[0]==='reports'&&p[2]==='list');
  if(globalAdminOnly&&!adminRole)return err('Global administrator access is required.',403);
  const items=(v:unknown)=>out({items:v||[]});
  const petImage=(name:string)=>{const n=String(name||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');return n;};
  // Global notifications: list, unread count, mark one read, and mark all read.
  if(req.method==='GET'&&path==='/notifications'){
   const [{data,error},{count:unreadCount,error:countError}]=await Promise.all([
    sb.from('global_notifications').select('id,actor_id,notification_type,profile_comment_id,thread_id,request_status,created_at,read_at').eq('recipient_id',uid).order('created_at',{ascending:false}).limit(100),
    sb.from('global_notifications').select('id',{count:'exact',head:true}).eq('recipient_id',uid).is('read_at',null)
   ]);
   if(error)throw error;if(countError)throw countError;
   const rows=data||[], actorIds=[...new Set(rows.map((n:any)=>n.actor_id).filter(Boolean))];
   const {data:actors,error:actorError}=actorIds.length?await sb.from('profiles').select('id,username,avatar_url').in('id',actorIds):{data:[],error:null};
   if(actorError)throw actorError;
   const actorMap=new Map((actors||[]).map((a:any)=>[a.id,a]));
   const enriched=rows.map((n:any)=>({...n,actor:actorMap.get(n.actor_id)||null}));
   return out({items:enriched,unread_count:unreadCount||0});
  }
  if(p[0]==='notifications'&&p.length===3&&p[2]==='read'&&req.method==='POST'){
   const {data,error}=await sb.from('global_notifications').update({read_at:new Date().toISOString()}).eq('id',p[1]).eq('recipient_id',uid).is('read_at',null).select('id').maybeSingle();
   if(error)throw error;
   return out({ok:true,updated:!!data});
  }
  if(req.method==='POST'&&path==='/notifications/read-all'){
   const {data,error}=await sb.from('global_notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',uid).is('read_at',null).select('id');
   if(error)throw error;
   return out({ok:true,updated_count:(data||[]).length,unread_count:0});
  }
  if(req.method==='GET'&&path==='/profile/me'){
   const {data:profile,error:pe}=await sb.from('profiles').select('id,username,id_verified,avatar_url,bio,equipped_companion_pet_id,equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id').eq('id',uid).single();
   if(pe)throw pe;
   let companion=null;
   if(profile.equipped_companion_pet_id){
    const {data:pet,error:petError}=await sb.from('user_pets').select('id,nickname,level,pet_species(slug,name,rarity,description)').eq('id',profile.equipped_companion_pet_id).eq('owner_id',uid).maybeSingle();
    if(petError)throw petError;
    if(pet){const s=pet.pet_species||{};companion={id:pet.id,nickname:pet.nickname,level:pet.level,pet_key:s.slug,display_name:s.name,rarity:s.rarity,description:s.description,image_name:petImage(s.name)};}
   }
   return out({profile,companion});
  }
  if(req.method==='POST'&&path==='/profile/companion'){
   const petId=b.petId===null||b.petId===''?null:String(b.petId||'');
   if(petId){
    const {data:pet,error:petError}=await sb.from('user_pets').select('id').eq('id',petId).eq('owner_id',uid).maybeSingle();
    if(petError)throw petError;if(!pet)return err('You can only display a yokai you have adopted.',403);
   }
   const {error}=await sb.from('profiles').update({equipped_companion_pet_id:petId}).eq('id',uid);
   if(error)throw error;
   return out({ok:true,pet_id:petId});
  }
  if(req.method==='GET'&&p[0]==='profiles'&&p.length===2){
   const profileId=p[1];
   const {data:profile,error:pe}=await sb.from('profiles').select('id,username,id_verified,avatar_url,bio,equipped_companion_pet_id,equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id').eq('id',profileId).maybeSingle();
   if(pe)throw pe;if(!profile)return err('Profile not found.',404);
   let companion=null;
   if(profile.equipped_companion_pet_id){
    const {data:pet,error:petError}=await sb.from('user_pets').select('id,nickname,level,pet_species(slug,name,rarity,description)').eq('id',profile.equipped_companion_pet_id).eq('owner_id',profileId).maybeSingle();
    if(petError)throw petError;
    if(pet){const s=pet.pet_species||{};companion={id:pet.id,nickname:pet.nickname,level:pet.level,pet_key:s.slug,display_name:s.name,rarity:s.rarity,description:s.description,image_name:petImage(s.name)};}
   }
   return out({profile,companion});
  }
  if(req.method==='GET'&&path==='/pets/trades'){
   const {data:offers,error}=await sb.from('pet_transfer_offers').select('id,pet_id,seller_id,buyer_id,price_points,status,created_at,user_pets(id,nickname,level,pet_species(name,slug,rarity)),seller:profiles!pet_transfer_offers_seller_id_fkey(username),buyer:profiles!pet_transfer_offers_buyer_id_fkey(username)').eq('status','pending').order('created_at',{ascending:false}).limit(100);
   if(error)throw error;
   return out({offers:(offers||[]).filter((x:any)=>!x.buyer_id||x.buyer_id===uid||x.seller_id===uid).map((x:any)=>({...x,can_accept:x.seller_id!==uid&&(!x.buyer_id||x.buyer_id===uid),can_cancel:x.seller_id===uid,can_decline:x.buyer_id===uid}))});
  }
  if(req.method==='POST'&&path==='/pets/trades'){
   const petId=String(b.petId||'').trim(),price=Number(b.pricePoints),recipient=String(b.recipientUsername||'').trim();
   if(!petId||!Number.isInteger(price)||price<1||price>10000000)return err('Enter a valid pet and point price.');
   let buyerId=null;
   if(recipient){const {data:target,error:targetError}=await admin.from('profiles').select('id').ilike('username',recipient).maybeSingle();if(targetError)throw targetError;if(!target)return err('That WIRED username was not found.',404);buyerId=target.id;}
   const {data,error}=await admin.rpc('create_pet_transfer_offer',{p_actor:uid,p_pet:petId,p_price:price,p_buyer:buyerId});
   if(error)return err(error.message||'Could not create the adoption offer.');
   return out({ok:true,offer_id:data},201);
  }
  if(p[0]==='pets'&&p[1]==='trades'&&p.length===3&&req.method==='POST'){
   const action=String(b.action||'accept');if(!['accept','decline','cancel'].includes(action))return err('Choose accept, decline, or cancel.');
   const {data,error}=await admin.rpc('resolve_pet_transfer_offer',{p_actor:uid,p_offer:p[2],p_accept:action==='accept'});
   if(error)return err(error.message||'Could not resolve this offer.');
   return out(data);
  }
  if(req.method==='GET'&&path==='/pets'){
   if(!admin)return err('Pet service is unavailable.',500);
   const [{data:species,error:se},{data:pets,error:pe},{data:tx,error:te},{data:equipment,error:ee}]=await Promise.all([
    admin.from('pet_species').select('*').eq('active',true).order('sort_order',{ascending:true}),
    admin.from('user_pets').select('*,pet_species(*)').eq('owner_id',uid).order('adopted_at',{ascending:false}),
    admin.from('global_wallet_transactions').select('amount').eq('user_id',uid),
    admin.from('user_pet_equipment').select('pet_id,slot,global_store_items(name,sku,category)').eq('owner_id',uid)
   ]);
   if(se)throw se;if(pe)throw pe;if(te)throw te;if(ee)throw ee;
   const catalog=(species||[]).map((x:any)=>({pet_key:x.slug,display_name:x.name,rarity:String(x.rarity||'common').replace(/^./,(c:string)=>c.toUpperCase()),adoption_cost:x.adoption_cost,image_name:petImage(x.name),description:x.description||x.personality||''}));
   const owned=(pets||[]).map((x:any)=>{const s=x.pet_species||{};return {...x,pet_key:s.slug,rarity:String(s.rarity||'common').replace(/^./,(c:string)=>c.toUpperCase()),wired_pet_catalog:{display_name:s.name,image_name:petImage(s.name),rarity:String(s.rarity||'common').replace(/^./,(c:string)=>c.toUpperCase()),description:s.description||s.personality||''}};});
   return out({catalog,species:species||[],owned,equipment:equipment||[],points:(tx||[]).reduce((n:number,x:any)=>n+Number(x.amount||0),0)});
  }
  if(req.method==='POST'&&path==='/pets/adopt'){
   const key=String(b.petKey||'').trim();if(!key)return err('Choose a yokai to adopt.');
   const {data,error}=await sb.rpc('adopt_pet',{p_species_slug:key});if(error)return err(error.message||'Adoption failed.');
   const {data:profile,error:profileError}=await sb.from('profiles').select('equipped_companion_pet_id').eq('id',uid).single();if(profileError)throw profileError;
   if(!profile.equipped_companion_pet_id){const {error:setError}=await sb.from('profiles').update({equipped_companion_pet_id:data}).eq('id',uid).is('equipped_companion_pet_id',null);if(setError)throw setError;}
   return out({ok:true,pet_id:data,auto_equipped:!profile.equipped_companion_pet_id});
  }
  if(req.method==='POST'&&path==='/pets/release'){
   const petId=String(b.petId||'');if(!petId)return err('Choose a companion to release.');
   const {data,error}=await sb.rpc('release_pet',{p_pet_id:petId});if(error)return err(error.message||'Pet release failed.');
   return out({ok:true,released:true,pet_id:petId});
  }
  if(req.method==='POST'&&path==='/pets/interact'){
   const petId=String(b.petId||'');const action=String(b.action||'');if(!petId)return err('Choose a companion.');
   const {data,error}=await sb.rpc('care_for_pet',{p_pet_id:petId,p_action:action});if(error)return err(error.message||'Pet interaction failed.');
   return out({ok:true,pet_id:data,earned:5});
  }
  if(req.method==='GET'&&path==='/store/items'){
   const [{data:catalog,error:ce},{data:purchases,error:pe},{data:tx,error:te},{data:profile,error:profileError}]=await Promise.all([
    sb.from('global_store_items').select('id,sku,name,description,category,image_url,price_points').eq('active',true).order('sort_order',{ascending:true}),
    sb.from('global_store_purchases').select('id,item_id,price_points,created_at,global_store_items(sku,name)').eq('user_id',uid).order('created_at',{ascending:false}),
    sb.from('global_wallet_transactions').select('amount').eq('user_id',uid),
    sb.from('profiles').select('equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id').eq('id',uid).single()
   ]);
   if(ce)throw ce;if(pe)throw pe;if(te)throw te;if(profileError)throw profileError;
   return out({items:(catalog||[]).map((x:any)=>({id:x.id,item_key:x.sku,name:x.name,description:x.description,category:x.category,cost:x.price_points,image_url:x.image_url})),purchases:(purchases||[]).map((x:any)=>({id:x.id,item_id:x.item_id,item_key:x.global_store_items?.sku||'',name:x.global_store_items?.name||'',price_points:x.price_points,created_at:x.created_at})),equipped:profile||{},points:(tx||[]).reduce((n:number,x:any)=>n+Number(x.amount||0),0)});
  }
  if(req.method==='POST'&&path==='/store/purchase'){
   const key=String(b.itemKey||'').trim();if(!key)return err('Choose a store item.');
   const {data:item,error:ie}=await admin.from('global_store_items').select('id').eq('sku',key).eq('active',true).maybeSingle();if(ie)throw ie;if(!item)return err('That store item is unavailable.',404);
   const {data,error}=await admin.rpc('purchase_global_store_item',{p_user_id:uid,p_item_id:item.id});if(error)return err(error.message||'Purchase could not be completed.');
   return out({ok:true,...(data||{})});
  }
  if(req.method==='GET'&&path==='/store'){
   const [{data:catalog,error:catalogError},{data:transactions,error:walletError},{data:purchases,error:purchaseError},{data:profile,error:profileError}]=await Promise.all([
    sb.from('global_store_items').select('id,sku,name,description,category,image_url,price_points').eq('active',true).order('sort_order',{ascending:true}),
    sb.from('global_wallet_transactions').select('amount').eq('user_id',uid),
    sb.from('global_store_purchases').select('id,item_id,price_points,created_at,global_store_items(name,sku,description,category)').eq('user_id',uid).order('created_at',{ascending:false}),
    sb.from('profiles').select('equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id').eq('id',uid).single()
   ]);
   if(catalogError)throw catalogError;if(walletError)throw walletError;if(purchaseError)throw purchaseError;if(profileError)throw profileError;
   return out({items:catalog||[],purchases:purchases||[],equipped:profile||{},balance:(transactions||[]).reduce((n:number,x:any)=>n+Number(x.amount||0),0)});
  }
  if(req.method==='POST'&&path==='/store/equip'){
   const itemId=String(b.item_id||'');if(!itemId)return err('Choose an item to equip.');
   const {data,error}=await admin.rpc('equip_global_store_item',{p_user_id:uid,p_item_id:itemId});
   if(error)return err(error.message||'Could not equip item.',400);
   return out({ok:true,...data});
  }
  if(req.method==='POST'&&path==='/store/purchase'){
   const itemId=String(b.item_id||'');if(!itemId)return err('Choose a store item.');
   const {data,error}=await admin.rpc('purchase_global_store_item',{p_user_id:uid,p_item_id:itemId});
   if(error)return err(error.message||'Purchase could not be completed.',400);
   return out({ok:true,...data});
  }
  if(p[0]==='communities'&&p[1]&&p[2]==='checkin'){
   const cid=p[1];
   if(req.method==='GET'){
    const {data:rows,error}=await sb.from('community_checkins').select('checkin_date,points').eq('community_id',cid).eq('user_id',uid).order('checkin_date',{ascending:false}).limit(60);
    if(error)throw error;
    const today=new Date().toISOString().slice(0,10),dates=new Set((rows||[]).map((r:any)=>String(r.checkin_date).slice(0,10)));
    let streak=0;const d=new Date(today+'T00:00:00.000Z');
    while(dates.has(d.toISOString().slice(0,10))){streak++;d.setUTCDate(d.getUTCDate()-1);}
    return out({checked_in_today:dates.has(today),points:(rows||[]).reduce((n:number,r:any)=>n+Number(r.points||0),0),streak});
   }
   if(req.method==='POST'){
    const {data:member,error:memberError}=await sb.from('community_members').select('user_id,banned,banned_until').eq('community_id',cid).eq('user_id',uid).maybeSingle();
    if(memberError)throw memberError;
    if(!member||member.banned&&(!member.banned_until||new Date(member.banned_until)>new Date()))return err('Join this community before checking in.',403);
    const {data:row,error}=await sb.from('community_checkins').insert({community_id:cid,user_id:uid}).select('id,checkin_date,points').single();
    if(error&&String(error.code)==='23505')return err('You have already checked in today. Come back tomorrow!',409);
    if(error)throw error;
    const {error:walletError}=await admin.from('global_wallet_transactions').insert({user_id:uid,amount:10,transaction_type:'checkin_reward',source_id:row.id,description:'Community daily check-in'});
    if(walletError&&!String(walletError.code).includes('23505'))throw walletError;
    return out({ok:true,checkin:row},201);
   }
  }
  if(req.method==='GET'&&p[0]==='communities'&&p[1]&&p[2]==='leaderboard'){
   const cid=p[1];
   const {data:community,error:communityError}=await sb.from('communities').select('id,visibility').eq('id',cid).maybeSingle();
   if(communityError)throw communityError;if(!community)return err('Community not found.',404);
   const {data:member}=await sb.from('community_members').select('user_id').eq('community_id',cid).eq('user_id',uid).maybeSingle();
   if(community.visibility==='private'&&!member)return err('Join this private community to view its leaderboard.',403);
   const target=u.searchParams.get('member');
   if(target&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target))return err('Invalid member.',400);
   const {data:rows,error}=await admin.rpc('wired_community_activity_totals',{p_community_id:cid,p_member_id:target});
   if(error)throw error;
   return items(rows||[]);
  }
  if(req.method==='GET'&&path==='/communities'){
   const {data,error}=await sb.from('communities').select('*').order('created_at',{ascending:false}); if(error)throw error;
   const {data:m}=await sb.from('community_members').select('community_id').eq('user_id',uid).eq('banned',false);
   const ids=new Set((m||[]).map((x:any)=>x.community_id));
   const {data:jr}=await sb.from('community_join_requests').select('community_id,status').eq('user_id',uid);
   const requests=new Map((jr||[]).map((x:any)=>[x.community_id,x.status]));
   const {data:bans,error:banError}=await sb.from('community_bans').select('community_id,expires_at').eq('user_id',uid);
   if(banError)throw banError;
   const bannedIds=new Set((bans||[]).filter((row:any)=>!row.expires_at||Date.parse(row.expires_at)>Date.now()).map((row:any)=>row.community_id));
   return items((data||[]).filter((c:any)=>c.discoverable!==false||c.owner_id===uid||ids.has(c.id)).map((c:any)=>({...c,joined:c.owner_id===uid||ids.has(c.id),join_request_status:requests.get(c.id)||null,is_banned:bannedIds.has(c.id),members:'—'})));
  }
  if(req.method==='POST'&&path==='/communities'){
   const {data:c,error}=await sb.from('communities').insert({name:String(b.name||'').trim(),description:String(b.description||''),category:String(b.category||'Other'),visibility:b.visibility==='private'?'private':'public',cover_url:String(b.cover_url||'').trim()||null,rules:String(b.rules||''),welcome_message:String(b.welcome_message||''),owner_id:uid}).select('*').single(); if(error)throw error;
   const {error:e}=await sb.from('community_members').insert({community_id:c.id,user_id:uid,role:'owner'}); if(e)throw e; return out(c,201);
  }
  if(req.method==='GET'&&path==='/me/communities'){
   const {data:m,error}=await sb.from('community_members').select('community_id').eq('user_id',uid).eq('banned',false); if(error)throw error;
   const ids=(m||[]).map((x:any)=>x.community_id); if(!ids.length)return items([]);
   const {data,error:e}=await sb.from('communities').select('*').in('id',ids);if(e)throw e;return items(data);
  }
  if(p[0]==='communities'&&p.length>=2){
   const cid=p[1];
   if(req.method==='POST'&&p[2]==='join'){
    const {data:ban,error:banError}=await sb.from('community_bans').select('expires_at').eq('community_id',cid).eq('user_id',uid).maybeSingle();
    if(banError)throw banError;
    const banned=!!ban&&(!ban.expires_at||Date.parse(ban.expires_at)>Date.now());
    if(banned)return err('You are banned from this community.',403);
    const {data:c,error:ce}=await sb.from('communities').select('id,visibility').eq('id',cid).maybeSingle();if(ce)throw ce;if(!c)return err('Community not found.',404);
    if(c.visibility==='private'){
     const {data:prior,error:pe}=await sb.from('community_join_requests').select('id,status').eq('community_id',cid).eq('user_id',uid).maybeSingle();if(pe)throw pe;
     if(prior?.status==='cancelled'){
      const {error}=await admin.from('community_join_requests').update({status:'pending',reviewed_by:null,reviewed_at:null}).eq('id',prior.id).eq('user_id',uid).eq('status','cancelled');
      if(error){if(error.code==='42501')return err('You are banned from this community.',403);throw error;}
      return out({ok:true,pending:true,status:'pending'});
     }
     if(prior)return out({ok:true,pending:prior.status==='pending',status:prior.status});
     const {error}=await sb.from('community_join_requests').insert({community_id:cid,user_id:uid,status:'pending'});if(error)throw error;
     return out({ok:true,pending:true,status:'pending'},201);
    }
    const {error}=await sb.from('community_members').insert({community_id:cid,user_id:uid});if(error){if(error.code==='42501')return err(error.message,403);if(error.code!=='23505')throw error;}return out({ok:true,pending:false});
   }
   if(req.method==='PATCH'&&p[2]==='settings'){
     const {data:community,error:communityError}=await sb.from('communities').select('owner_id').eq('id',cid).maybeSingle();if(communityError)throw communityError;if(!community)return err('Community not found.',404);
     let allowed=community.owner_id===uid;
     if(!allowed){const {data:membership,error:membershipError}=await sb.from('community_members').select('role,banned').eq('community_id',cid).eq('user_id',uid).maybeSingle();if(membershipError)throw membershipError;allowed=!!membership&&!membership.banned&&['mod','owner'].includes(membership.role);}
     if(!allowed)return err('Only community owners and moderators can change these settings.',403);
     const color=String(b.theme_color||'');if(!/^#[0-9a-fA-F]{6}$/.test(color))return err('Choose a valid accent color.');
     const imageUrl=(value:any)=>{const v=String(value||'').trim();if(!v)return null;try{const u=new URL(v);if(u.protocol!=='https:')throw new Error();return u.toString().slice(0,2000);}catch{throw new Error('Community image URLs must use HTTPS.');}};
     const patch={icon_url:imageUrl(b.icon_url),cover_url:imageUrl(b.cover_url),description:String(b.description||'').trim().slice(0,500),category:String(b.category||'Other').trim().slice(0,40)||'Other',rules:String(b.rules||'').trim().slice(0,3000),welcome_message:String(b.welcome_message||'').trim().slice(0,1000),theme_color:color,visibility:b.visibility==='private'?'private':'public',discoverable:b.discoverable!==false};
     const {data:updated,error:updateError}=await admin.from('communities').update(patch).eq('id',cid).select('*').single();if(updateError)throw updateError;return out(updated);
    }
    if(req.method==='GET'&&p[2]==='requests'){
    const {data,error}=await sb.from('community_join_requests').select('id,community_id,user_id,status,created_at,profiles!community_join_requests_user_id_fkey(username,avatar_url)').eq('community_id',cid).eq('status','pending').order('created_at',{ascending:true});if(error)throw error;
    return items((data||[]).map((x:any)=>({...x,username:x.profiles?.username||'WIRED member',avatar_url:x.profiles?.avatar_url||null,profiles:undefined})));
   }
   if(req.method==='PATCH'&&p[2]==='requests'&&p[3]){
    const status=String(b.status||'');if(!['approved','declined'].includes(status))return err('Choose approve or decline.');
    const {data:request,error:re}=await sb.from('community_join_requests').select('id,user_id,status').eq('id',p[3]).eq('community_id',cid).single();if(re)throw re;if(request.status!=='pending')return err('This request has already been reviewed.');
    if(status==='approved'){const {error:me}=await sb.from('community_members').insert({community_id:cid,user_id:request.user_id,role:'member'});if(me&&!String(me.code).includes('23505'))throw me;}
    const {error}=await sb.from('community_join_requests').update({status,reviewed_at:new Date().toISOString(),reviewed_by:uid}).eq('id',p[3]);if(error)throw error;
    return out({ok:true,status});
   }
   if(req.method==='GET'&&p[2]==='role'){
    if(await getAdminRole()==='owner')return out({role:'owner',is_banned:false,app_owner:true});
    const {data:ban,error:banError}=await sb.from('community_bans').select('expires_at').eq('community_id',cid).eq('user_id',uid).maybeSingle();
    if(banError)throw banError;
    const banned=!!ban&&(!ban.expires_at||Date.parse(ban.expires_at)>Date.now());
    if(banned)return out({role:null,is_banned:true});
    const {data:c}=await sb.from('communities').select('owner_id').eq('id',cid).maybeSingle();if(c?.owner_id===uid)return out({role:'owner'});const {data}=await sb.from('community_members').select('role,banned').eq('community_id',cid).eq('user_id',uid).maybeSingle();return out({role:data&&!data.banned?data.role:null});}
   if(req.method==='POST'&&p[2]==='delete-public-chat'){
    const {data:c,error:ce}=await admin.from('communities').select('owner_id').eq('id',cid).maybeSingle();if(ce)throw ce;if(!c)return err('Community not found.',404);
    const {data:m,error:me}=await admin.from('community_members').select('role,banned').eq('community_id',cid).eq('user_id',uid).maybeSingle();if(me)throw me;
    const {data:ban,error:be}=await admin.from('community_bans').select('expires_at').eq('community_id',cid).eq('user_id',uid).maybeSingle();if(be)throw be;
    if(await getAdminRole()!=='owner'&&((ban&&(!ban.expires_at||Date.parse(ban.expires_at)>Date.now()))||m?.banned||(c.owner_id!==uid&&!['owner','mod'].includes(m?.role))))return err('Only community owners and moderators can delete public chats.',403);
    const {data:deleted,error:de}=await admin.from('threads').delete().eq('community_id',cid).eq('kind','community').select('id');if(de)throw de;
    return out({ok:true,deleted:(deleted||[]).map((t:any)=>t.id)});
   }
   if(req.method==='POST'&&p[2]==='chat'){const {data,error}=await sb.rpc('create_thread',{p_kind:'community',p_community_id:cid,p_participant_ids:[]});if(error)throw error;const {error:restoreError}=await admin.from('thread_members').update({hidden_at:null}).eq('thread_id',data).eq('user_id',uid);if(restoreError)throw restoreError;return out({id:data});}
   if(req.method==='GET'&&p[2]==='posts'){
    const pageParam=u.searchParams.get('page');
    const paged=pageParam!==null;
    if(paged&&(!/^\d{1,5}$/.test(pageParam!)||Number(pageParam)>10000))return err('Invalid feed page.',400);
    const page=paged?Number(pageParam):0, size=20;
    const query=sb.from('posts').select('id,community_id,author_id,title,body,kind,metadata,removed,created_at,profiles:profiles!posts_author_id_fkey(username,id_verified)').eq('community_id',cid).eq('removed',false).order('created_at',{ascending:false}).order('id',{ascending:false});
    const {data:rows,error}=await (paged?query.range(page*size,page*size+size):query.limit(100));if(error)throw error;
    const hasMore=paged&&(rows||[]).length>size;
    const data=paged?(rows||[]).slice(0,size):rows;
    const feedItems=(entries:any[])=>paged?out({items:entries,page,page_size:size,has_more:hasMore}):items(entries);
    const ids=(data||[]).map((x:any)=>x.id);if(!ids.length)return feedItems([]);
    const [cs,rs,vs]=await Promise.all([
     sb.from('post_comments').select('id,post_id,author_id,parent_comment_id,body,created_at,edited_at').in('post_id',ids).order('created_at',{ascending:true}),
     sb.from('post_reactions').select('post_id,user_id,reaction').in('post_id',ids),
     sb.from('post_poll_votes').select('post_id,user_id,option_index').in('post_id',ids)
    ]);
    if(cs.error)throw cs.error;if(rs.error)throw rs.error;if(vs.error)throw vs.error;
    const commentAuthorIds=[...new Set((cs.data||[]).map((z:any)=>z.author_id))];const {data:commentProfiles,error:cpe}=commentAuthorIds.length?await sb.from('profiles').select('id,username').in('id',commentAuthorIds):{data:[],error:null};if(cpe)throw cpe;const commentNames=new Map((commentProfiles||[]).map((z:any)=>[z.id,z.username]));
    return feedItems((data||[]).map((x:any)=>{
     const comments=(cs.data||[]).filter((z:any)=>z.post_id===x.id).map((z:any)=>({...z,username:commentNames.get(z.author_id)||'WIRED member'}));
     const reactions=(rs.data||[]).filter((z:any)=>z.post_id===x.id);
     const votes=(vs.data||[]).filter((z:any)=>z.post_id===x.id);
     const counts:Record<string,number>={};for(const z of reactions)counts[z.reaction]=(counts[z.reaction]||0)+1;
     const options=Array.isArray(x.metadata?.options)?x.metadata.options:[];
     const voteCounts=options.map((_:any,i:number)=>votes.filter((z:any)=>z.option_index===i).length);
     const safeMetadata={...(x.metadata||{})};if(x.kind==='quiz'){delete safeMetadata.correct_index;if(Array.isArray(safeMetadata.questions))safeMetadata.questions=safeMetadata.questions.map((q:any)=>({prompt:String(q.prompt||''),options:Array.isArray(q.options)?q.options:[]}));}return {...x,metadata:safeMetadata,username:x.profiles?.username||'WIRED member',id_verified:x.profiles?.id_verified||false,profiles:undefined,comments,reaction_counts:counts,my_reactions:reactions.filter((z:any)=>z.user_id===uid).map((z:any)=>z.reaction),vote_counts:voteCounts,my_vote:votes.find((z:any)=>z.user_id===uid)?.option_index??null};
    }));
   }
   if(req.method==='POST'&&p[2]==='posts'){
    const kind=String(b.kind||'blog');const allowed=['blog','image','poll','quiz','question','story','wiki'];
    if(!allowed.includes(kind))return err('Choose a supported post type.');
    const title=String(b.title||'').trim(),body=String(b.body||'').trim(),metadata=b.metadata&&typeof b.metadata==='object'&&!Array.isArray(b.metadata)?b.metadata:{};
    if(!title)return err('Add a post title.');
    if(kind==='image'&&!String(metadata.media_url||''))return err('Choose an image for your image post.');
    let legacyCorrectIndex:number|null=null;const quizAnswerRows:any[]=[];
    if(kind==='poll'){
     const options=Array.isArray(metadata.options)?metadata.options.map((v:any)=>String(v).trim()).filter(Boolean):[];
     if(options.length<2||options.length>8)return err('Polls need 2 to 8 answer options.');
     metadata.options=options;
    }
    if(kind==='quiz'){
     if(Array.isArray(metadata.questions)){
      if(metadata.questions.length<1||metadata.questions.length>20)return err('A quiz needs between 1 and 20 questions.');
      const cleanQuestions:any[]=[];
      for(let i=0;i<metadata.questions.length;i++){
       const q=metadata.questions[i]||{},prompt=String(q.prompt||'').trim().slice(0,300);
       const options=Array.isArray(q.options)?q.options.map((v:any)=>String(v).trim()).filter(Boolean):[];
       const correct=Number(q.correct_index);
       if(!prompt)return err('Every quiz question needs a prompt.');
       if(options.length<2||options.length>6)return err('Each quiz question needs 2 to 6 answer options.');
       if(!Number.isInteger(correct)||correct<0||correct>=options.length)return err('Choose the correct answer for every quiz question.');
       cleanQuestions.push({prompt,options});
       quizAnswerRows.push({question_index:i,correct_index:correct});
      }
      metadata.questions=cleanQuestions;
     }else{
      const options=Array.isArray(metadata.options)?metadata.options.map((v:any)=>String(v).trim()).filter(Boolean):[];
      if(options.length<2||options.length>8)return err('Legacy quizzes need 2 to 8 answer options.');
      if(!Number.isInteger(metadata.correct_index)||metadata.correct_index<0||metadata.correct_index>=options.length)return err('Choose the correct quiz answer.');
      legacyCorrectIndex=Number(metadata.correct_index);metadata.options=options;delete metadata.correct_index;
     }
    }
    const {data,error}=await sb.from('posts').insert({community_id:cid,author_id:uid,title,body,kind,metadata}).select('*').single();if(error)throw error;
    if(kind==='quiz'){
     if(!admin){await sb.from('posts').delete().eq('id',data.id);return err('Quiz answer storage is not configured.',500);}
     const answerResult=quizAnswerRows.length
      ?await admin.from('wired_api_post_quiz_questions').insert(quizAnswerRows.map(x=>({...x,post_id:data.id,created_by:uid})))
      :await admin.from('wired_api_post_quiz_answers').insert({post_id:data.id,correct_index:legacyCorrectIndex,created_by:uid});
     if(answerResult.error){await sb.from('posts').delete().eq('id',data.id);throw answerResult.error;}
    }
    return out(data,201);
   }
   if(p[0]==='communities'&&p.length>=5&&p[2]==='posts'&&p[4]==='comments'&&req.method==='POST'){
   const cid=p[1],postId=p[3],bodyText=String(b.body||'').trim();
   if(!bodyText)return err('Write a comment first.');
   if(bodyText.length>4000)return err('Comments can be up to 4,000 characters.');
   const {data:post,error:postError}=await admin.from('posts').select('id,community_id,removed').eq('id',postId).eq('community_id',cid).maybeSingle();
   if(postError)throw postError;if(!post||post.removed)return err('Post not found.',404);
   const {data:community,error:communityError}=await admin.from('communities').select('owner_id').eq('id',cid).maybeSingle();
   if(communityError)throw communityError;
   const {data:membership,error:membershipError}=await admin.from('community_members').select('banned,banned_until').eq('community_id',cid).eq('user_id',uid).maybeSingle();
   if(membershipError)throw membershipError;
   const activeMember=community?.owner_id===uid||(!!membership&&!membership.banned&&(!membership.banned_until||new Date(membership.banned_until)<=new Date()));
   if(!activeMember)return err('Join this community to comment.',403);
   const parentCommentId=b.parent_comment_id?String(b.parent_comment_id):null;
   if(parentCommentId){const {data:parent,error:parentError}=await admin.from('post_comments').select('id,post_id').eq('id',parentCommentId).eq('post_id',postId).maybeSingle();if(parentError)throw parentError;if(!parent)return err('The comment you are replying to was not found.',404);}
   const {data,error}=await admin.from('post_comments').insert({post_id:postId,author_id:uid,parent_comment_id:parentCommentId,body:bodyText}).select('id,post_id,author_id,parent_comment_id,body,created_at').single();
   if(error)throw error;
   const {data:profile}=await admin.from('profiles').select('username').eq('id',uid).maybeSingle();
   return out({...data,username:profile?.username||'WIRED member'},201);
  }
  if(p[0]==='posts'&&p.length>=3){
   const postId=p[1];
   if(req.method==='POST'&&p[2]==='comments'){
    const body=String(b.body||'').trim();if(!body)return err('Write a comment first.');
    if(body.length>4000)return err('Comments can be up to 4,000 characters.');
    const {data:post,error:postError}=await admin.from('posts').select('id,community_id,removed').eq('id',postId).maybeSingle();
    if(postError)throw postError;if(!post||post.removed)return err('Post not found.',404);
    const {data:community,error:communityError}=await admin.from('communities').select('owner_id').eq('id',post.community_id).maybeSingle();
    if(communityError)throw communityError;
    const {data:membership,error:membershipError}=await admin.from('community_members').select('banned,banned_until').eq('community_id',post.community_id).eq('user_id',uid).maybeSingle();
    if(membershipError)throw membershipError;
    const activeMember=community?.owner_id===uid||(!!membership&&!membership.banned&&(!membership.banned_until||new Date(membership.banned_until)<=new Date()));
    if(!activeMember)return err('Join this community to comment.',403);
    const {data,error}=await admin.from('post_comments').insert({post_id:postId,author_id:uid,body}).select('id,post_id,author_id,body,created_at').single();if(error)throw error;
    const {data:pr}=await admin.from('profiles').select('username').eq('id',uid).maybeSingle();return out({...data,username:pr?.username||'WIRED member'},201);
   }
   if(req.method==='POST'&&p[2]==='reactions'){
    const reaction=String(b.reaction||'like');if(!['like','love','laugh','wow','support'].includes(reaction))return err('Unsupported reaction.');
    if(!admin)return err('Reaction service unavailable.',503);
    const {data:reactionPost,error:postError}=await admin.from('posts').select('community_id,removed').eq('id',postId).maybeSingle();
    if(postError)throw postError;
    if(!reactionPost||reactionPost.removed)return err('Post not found.',404);
    const {data:reactionCommunity,error:communityError}=await admin.from('communities').select('owner_id').eq('id',reactionPost.community_id).maybeSingle();
    if(communityError)throw communityError;
    const {data:reactionMember,error:memberError}=await admin.from('community_members').select('banned,banned_until').eq('community_id',reactionPost.community_id).eq('user_id',uid).maybeSingle();
    if(memberError)throw memberError;
    if(reactionCommunity?.owner_id!==uid&&(!reactionMember||reactionMember.banned||(reactionMember.banned_until&&new Date(reactionMember.banned_until)>new Date())))return err('Join this community to react.',403);
    const {data:active,error}=await admin.rpc('toggle_post_reaction',{p_post_id:postId,p_user_id:uid,p_reaction:reaction});
    if(error)throw error;
    return out({active});
   }
   if(req.method==='POST'&&p[2]==='vote'){
    const option=Number(b.option_index);if(!Number.isInteger(option)||option<0)return err('Choose an answer.');
    const {data:post,error:pe}=await sb.from('posts').select('kind,metadata').eq('id',postId).single();if(pe)throw pe;
    if(!['poll','quiz'].includes(post.kind))return err('This post does not accept votes.');
    const options=Array.isArray(post.metadata?.options)?post.metadata.options:[];
    if(option>=options.length)return err('That answer is not available.');
    const {data:prior,error:ve}=await sb.from('post_poll_votes').select('option_index').eq('post_id',postId).eq('user_id',uid).maybeSingle();if(ve)throw ve;
    const result=prior?await sb.from('post_poll_votes').update({option_index:option,created_at:new Date().toISOString()}).eq('post_id',postId).eq('user_id',uid):await sb.from('post_poll_votes').insert({post_id:postId,user_id:uid,option_index:option});
    if(result.error)throw result.error;if(post.kind==='quiz'){if(!admin)return err('Quiz answer storage is not configured.',500);const {data:answer,error:answerError}=await admin.from('wired_api_post_quiz_answers').select('correct_index').eq('post_id',postId).single();if(answerError)throw answerError;return out({ok:true,correct:option===answer.correct_index});}return out({ok:true});
   }
  }
  if(req.method==='GET'&&p[2]==='reports'){const {data:ps,error:pe}=await sb.from('posts').select('id,title,author_id,profiles:profiles!posts_author_id_fkey(username)').eq('community_id',cid);if(pe)throw pe;const ids=(ps||[]).map((x:any)=>String(x.id));if(!ids.length)return items([]);const {data:rs,error}=await sb.from('reports').select('*').in('target_id',ids).eq('status','open');if(error)throw error;const map=new Map((ps||[]).map((x:any)=>[String(x.id),x]));return items((rs||[]).map((r:any)=>{const x:any=map.get(r.target_id)||{};return {...r,title:x.title||'Post',author:x.profiles?.username||'Member',author_id:x.author_id||''}}));}
   if(req.method==='POST'&&p[2]==='members'&&p[4]==='ban'){
     const {error}=await sb.rpc('set_community_member_ban',{p_community_id:cid,p_user_id:p[3],p_banned:b.banned!==false,p_banned_until:b.banned_until||null,p_reason:String(b.reason||'Community moderation')});
     if(error)return err(error.message,error.code==='42501'?403:400);
     return out({ok:true});
    }
  }
  if(p[0]==='posts'&&p.length>=3){
   const postId=p[1];
   if(req.method==='POST'&&p[2]==='quiz-submit'){
    if(!admin)return err('Quiz service is unavailable.',500);
    const {data:post,error:postError}=await sb.from('posts').select('id,community_id,kind,metadata,removed').eq('id',postId).maybeSingle();
    if(postError)throw postError;if(!post||post.removed)return err('Quiz not found.',404);
    if(post.kind!=='quiz'||!Array.isArray(post.metadata?.questions))return err('This is not a multi-question quiz.',400);
    const {data:membership,error:membershipError}=await sb.from('community_members').select('user_id,banned,banned_until').eq('community_id',post.community_id).eq('user_id',uid).maybeSingle();
    if(membershipError)throw membershipError;
    if(!membership||membership.banned&&(!membership.banned_until||new Date(membership.banned_until)>new Date()))return err('Join this community to take its quizzes.',403);
    const questions=post.metadata.questions,answers=Array.isArray(b.answers)?b.answers.map((x:any)=>Number(x)):[];
    if(answers.length!==questions.length)return err('Answer every question before submitting.');
    for(let i=0;i<answers.length;i++){const options=Array.isArray(questions[i]?.options)?questions[i].options:[];if(!Number.isInteger(answers[i])||answers[i]<0||answers[i]>=options.length)return err('One or more answers are invalid.');}
    const {data:correctRows,error:answerError}=await admin.from('wired_api_post_quiz_questions').select('question_index,correct_index').eq('post_id',postId).order('question_index',{ascending:true});
    if(answerError)throw answerError;if(!correctRows||correctRows.length!==questions.length)return err('Quiz answer key is incomplete. Please contact a moderator.',500);
    const answerKey=new Map(correctRows.map((x:any)=>[Number(x.question_index),Number(x.correct_index)]));
    const results=answers.map((answer:number,i:number)=>({question_index:i,selected_index:answer,correct_index:answerKey.get(i),correct:answer===answerKey.get(i)}));
    const score=results.filter((x:any)=>x.correct).length,total=questions.length;
    const {data:attempt,error:attemptError}=await admin.from('wired_api_post_quiz_attempts').insert({post_id:postId,user_id:uid,score,total,answers}).select('id').single();
    if(attemptError)throw attemptError;
    return out({ok:true,score,total,results,attempt_id:attempt.id});
   }
   if(req.method==='POST'&&p[2]==='comments'){
    const body=String(b.body||'').trim();if(!body)return err('Write a comment first.');
    if(!admin)return err('Comment service unavailable.',503);
    if(body.length>4000)return err('Comments can be up to 4,000 characters.');
    const {data:post,error:postError}=await admin.from('posts').select('id,community_id,removed').eq('id',postId).maybeSingle();
    if(postError)throw postError;if(!post||post.removed)return err('Post not found.',404);
    const {data:community,error:communityError}=await admin.from('communities').select('owner_id').eq('id',post.community_id).maybeSingle();
    if(communityError)throw communityError;
    const {data:membership,error:membershipError}=await admin.from('community_members').select('banned,banned_until').eq('community_id',post.community_id).eq('user_id',uid).maybeSingle();
    if(membershipError)throw membershipError;
    const activeMember=community?.owner_id===uid||(!!membership&&!membership.banned&&(!membership.banned_until||new Date(membership.banned_until)<=new Date()));
    if(!activeMember)return err('Join this community to comment.',403);
    const {data,error}=await admin.from('post_comments').insert({post_id:postId,author_id:uid,body}).select('id,post_id,author_id,body,created_at').single();if(error)throw error;
    const {data:pr}=await admin.from('profiles').select('username').eq('id',uid).maybeSingle();return out({...data,username:pr?.username||'WIRED member'},201);
   }
   if(req.method==='POST'&&p[2]==='reactions'){
    const reaction=String(b.reaction||'like');if(!['like','love','laugh','wow','support'].includes(reaction))return err('Unsupported reaction.');
    if(!admin)return err('Reaction service unavailable.',503);
    const {data:reactionPost,error:postError}=await admin.from('posts').select('community_id,removed').eq('id',postId).maybeSingle();
    if(postError)throw postError;
    if(!reactionPost||reactionPost.removed)return err('Post not found.',404);
    const {data:reactionCommunity,error:communityError}=await admin.from('communities').select('owner_id').eq('id',reactionPost.community_id).maybeSingle();
    if(communityError)throw communityError;
    const {data:reactionMember,error:memberError}=await admin.from('community_members').select('banned,banned_until').eq('community_id',reactionPost.community_id).eq('user_id',uid).maybeSingle();
    if(memberError)throw memberError;
    if(reactionCommunity?.owner_id!==uid&&(!reactionMember||reactionMember.banned||(reactionMember.banned_until&&new Date(reactionMember.banned_until)>new Date())))return err('Join this community to react.',403);
    const {data:active,error}=await admin.rpc('toggle_post_reaction',{p_post_id:postId,p_user_id:uid,p_reaction:reaction});
    if(error)throw error;
    return out({active});
   }
   if(req.method==='POST'&&p[2]==='vote'){
    const option=Number(b.option_index);if(!Number.isInteger(option)||option<0)return err('Choose an answer.');
    const {data:post,error:pe}=await sb.from('posts').select('kind,metadata').eq('id',postId).single();if(pe)throw pe;
    if(!['poll','quiz'].includes(post.kind))return err('This post does not accept votes.');
    if(post.kind==='quiz'&&Array.isArray(post.metadata?.questions))return err('Submit the complete quiz instead of voting on one answer.');
    const options=Array.isArray(post.metadata?.options)?post.metadata.options:[];
    if(option>=options.length)return err('That answer is not available.');
    const {data:prior,error:ve}=await sb.from('post_poll_votes').select('option_index').eq('post_id',postId).eq('user_id',uid).maybeSingle();if(ve)throw ve;
    const result=prior?await sb.from('post_poll_votes').update({option_index:option,created_at:new Date().toISOString()}).eq('post_id',postId).eq('user_id',uid):await sb.from('post_poll_votes').insert({post_id:postId,user_id:uid,option_index:option});
    if(result.error)throw result.error;if(post.kind==='quiz'){if(!admin)return err('Quiz answer storage is not configured.',500);const {data:answer,error:answerError}=await admin.from('wired_api_post_quiz_answers').select('correct_index').eq('post_id',postId).single();if(answerError)throw answerError;return out({ok:true,correct:option===answer.correct_index});}return out({ok:true});
   }
  }
  if(req.method==='POST'&&p[0]==='posts'&&p[2]==='remove'){const {error}=await sb.from('posts').update({removed:true}).eq('id',p[1]);if(error)throw error;return out({ok:true});}
  if(req.method==='POST'&&p[0]==='blocks'){const {error}=await sb.from('blocks').insert({blocker_id:uid,blocked_id:p[1]});if(error&&!String(error.code).includes('23505'))throw error;return out({ok:true});}
  if(req.method==='POST'&&path==='/reports'){const {error}=await sb.from('reports').insert({reporter_id:uid,target_type:b.targetType,target_id:String(b.targetId||''),reason:String(b.reason||'')});if(error)throw error;return out({ok:true},201);}
  if(req.method==='POST'&&p[0]==='reports'&&p[2]==='resolve'){const {data:r,error:re}=await sb.from('reports').select('target_type,target_id').eq('id',p[1]).single();if(re)throw re;if(b.removePost&&r.target_type==='post'){const {error}=await sb.from('posts').update({removed:true}).eq('id',r.target_id);if(error)throw error;}const {error}=await sb.from('reports').update({status:String(b.status||'actioned')}).eq('id',p[1]);if(error)throw error;return out({ok:true});}
  if(req.method==='GET'&&path==='/threads'){const {data:m,error:me}=await sb.from('thread_members').select('thread_id').eq('user_id',uid).is('hidden_at',null);if(me)throw me;const ids=(m||[]).map((x:any)=>x.thread_id);if(!ids.length)return items([]);const {data:ts,error}=await sb.from('threads').select('*').in('id',ids).order('created_at',{ascending:false});if(error)throw error;const result=[];for(const t of ts||[]){let title=t.kind==='community'?'Community chat':'Direct message';if(t.kind==='community'&&t.community_id){const {data:c}=await sb.from('communities').select('name').eq('id',t.community_id).maybeSingle();if(t.public_chat_name||c?.name)title=t.public_chat_name||c.name;}else{const {data:ms}=await sb.from('thread_members').select('user_id').eq('thread_id',t.id).neq('user_id',uid);const ids=(ms||[]).map((x:any)=>x.user_id);if(ids.length){const {data:prs}=await sb.from('profiles').select('username').in('id',ids);const names=(prs||[]).map((x:any)=>x.username).filter(Boolean);if(t.kind==='group')title=names.length?names.join(', '):'Group chat';else if(names[0])title=names[0];}}const {data:last}=await sb.from('messages').select('body').eq('thread_id',t.id).order('id',{ascending:false}).limit(1).maybeSingle();result.push({...t,title,last_body:last?.body||null});}return items(result);}
  if(req.method==='POST'&&path==='/threads/group'){
if(!admin)return err('Chat service unavailable.',500);
let ids:string[]=[];
if(Array.isArray(b.user_ids)){
 ids=[...new Set<string>(b.user_ids.map((x:any)=>String(x)))];
 if(ids.some(id=>!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id)))return err('Choose valid members.');
 if(ids.length<2||ids.length>998)return err('Choose between 2 and 998 other members.');
 const found=new Set<string>();
 for(let i=0;i<ids.length;i+=100){const {data,error}=await sb.from('profiles').select('id').in('id',ids.slice(i,i+100));if(error)throw error;for(const row of data||[])found.add(row.id);}
 if(ids.some(id=>!found.has(id)))return err('One or more selected members are unavailable.');
}else{
 const names=Array.isArray(b.usernames)?[...new Set<string>(b.usernames.map((x:any)=>String(x).trim().toLowerCase()).filter(Boolean))]:[];
 if(names.length<2||names.length>998)return err('Choose between 2 and 998 other members.');
 const {data:profiles,error:pe}=await sb.from('profiles').select('id,username');if(pe)throw pe;
 const matched=names.map(name=>(profiles||[]).find((pr:any)=>String(pr.username||'').toLowerCase()===name));if(matched.some(x=>!x))return err('One or more WIRED usernames could not be found.');
 ids=[...new Set<string>(matched.map((x:any)=>x.id))];
}
if(ids.includes(uid)||ids.length<2)return err('Group chats need at least two other people.');
// The existing database notification trigger also enforces inbound preferences, blocks and rate limits.
for(const id of ids){
 const {data:blocked,error:be}=await admin.from('blocks').select('blocker_id').or('and(blocker_id.eq.'+uid+',blocked_id.eq.'+id+'),and(blocker_id.eq.'+id+',blocked_id.eq.'+uid+')').limit(1);if(be)throw be;if(blocked?.length)return err('A selected member cannot be invited.',403);
 const {data:setting,error:se}=await admin.from('inbound_chat_settings').select('permission').eq('user_id',id).is('community_id',null).maybeSingle();if(se)throw se;
 if(setting?.permission==='disabled')return err('A selected member is not accepting chat requests.',403);
 if(setting?.permission==='following'){const {data:f,error:fe}=await admin.from('profile_follows').select('follower_id').eq('follower_id',id).eq('following_id',uid).maybeSingle();if(fe)throw fe;if(!f)return err('A selected member only accepts requests from members they follow.',403);}
}
const {data:t,error:te}=await admin.from('threads').insert({kind:'group',community_id:null,created_by:uid}).select('id').single();if(te)throw te;try{const {error:me}=await admin.from('thread_members').insert({thread_id:t.id,user_id:uid,added_by:uid});if(me)throw me;const {error:ne}=await admin.from('global_notifications').insert(ids.map(id=>({recipient_id:id,actor_id:uid,thread_id:t.id,notification_type:'global_chat_request',request_status:'pending'})));if(ne)throw ne;}catch(e){await admin.from('threads').delete().eq('id',t.id);throw e;}return out({id:t.id,requests_sent:ids.length},201);}
  if(req.method==='POST' && path==='/threads/dm'){
   if(!admin)return err('Chat service unavailable.',500);
   const communityId=b.community_id||null;
   let peerId;
   if(communityId){
    if(!b.user_id)return err('Choose a community member to invite.');
    peerId=b.user_id;
   }else if(b.user_id){
    const {data:peer,error}=await sb.from('profiles').select('id').eq('id',b.user_id).maybeSingle();if(error)throw error;if(!peer)return err('Member unavailable.');peerId=peer.id;
   }else{
    const {data:peer,error}=await sb.from('profiles').select('id')
      .ilike('username',String(b.username||'').trim()).maybeSingle();
    if(error)throw error;
    if(!peer)return err('No WIRED user found with that username.');
    peerId=peer.id;
   }
   const {data,error:requestError}=await admin.rpc('wired_request_direct_chat',{
    p_actor:uid,p_peer:peerId,p_thread:null,p_community:communityId
   });
   if(requestError)return err(requestError.message);
   return out(data,data.pending||data.id?200:201);
  }
  if(req.method==='GET'&&(path==='/chat-invite-members'||(p[0]==='threads'&&p.length===3&&p[2]==='followers'))){
   if(!admin)return err('Chat service unavailable.',500);
   let communityId:string|null=null,existing=new Set<string>([uid]);
   if(p[0]==='threads'){
    const {data:thread,error:te}=await sb.from('threads').select('id,community_id,direct_archived').eq('id',p[1]).maybeSingle();if(te)throw te;if(!thread||thread.direct_archived)return err('Chat unavailable.',404);
    const {data:member,error:me}=await sb.from('thread_members').select('user_id').eq('thread_id',thread.id).eq('user_id',uid).maybeSingle();if(me)throw me;if(!member)return err('You are not a member of this chat.',403);
    communityId=thread.community_id;
    const {data:members,error:me2}=await admin.from('thread_members').select('user_id').eq('thread_id',thread.id);if(me2)throw me2;for(const m of members||[])existing.add(m.user_id);
   }else communityId=u.searchParams.get('community');
   if(communityId){const {data:cm,error:ce}=await admin.from('community_members').select('user_id,banned').eq('community_id',communityId).eq('user_id',uid).maybeSingle();if(ce)throw ce;if(!cm||cm.banned)return err('Join this community first.',403);}
   const all=u.searchParams.get('scope')==='all',term=(u.searchParams.get('q')||'').trim().slice(0,80).replace(/^@/,'');
   let offset=Math.max(0,Math.min(1000000,parseInt(u.searchParams.get('offset')||'0',10)||0)),results:any[]=[];
   const {data:blocked,error:be}=await admin.from('blocks').select('blocker_id,blocked_id').or('blocker_id.eq.'+uid+',blocked_id.eq.'+uid);if(be)throw be;for(const b of blocked||[]){existing.add(b.blocker_id);existing.add(b.blocked_id);}
   let more=true;
   for(let scan=0;scan<12&&results.length<40&&more;scan++){
    const query=sb.from('profiles').select('id,username,display_name,avatar_url').neq('id',uid).order('username').order('id');
    if(term){const literal='"%'+term.replace(/[\\"]/g,ch=>'\\'+ch)+'%"';query.or('username.ilike.'+literal+',display_name.ilike.'+literal);}
    const {data,error}=await query.range(offset,offset+39);if(error)throw error;const rows=data||[];offset+=rows.length;more=rows.length===40;
    let candidates=rows.filter((row:any)=>!existing.has(row.id));if(!candidates.length)continue;
    if(communityId){const {data,error}=await admin.from('community_members').select('user_id,banned').eq('community_id',communityId).in('user_id',candidates.map((x:any)=>x.id));if(error)throw error;const allowed=new Set((data||[]).filter((x:any)=>!x.banned).map((x:any)=>x.user_id));candidates=candidates.filter((x:any)=>allowed.has(x.id));}
    if(!all&&candidates.length){let query=admin.from(communityId?'community_profile_follows':'profile_follows').select('follower_id').eq('following_id',uid).in('follower_id',candidates.map((x:any)=>x.id));if(communityId)query=query.eq('community_id',communityId);const {data,error}=await query;if(error)throw error;const allowed=new Set((data||[]).map((x:any)=>x.follower_id));candidates=candidates.filter((x:any)=>allowed.has(x.id));}
    results.push(...candidates);
   }
   return out({items:results,next_offset:offset,has_more:more});
  }
  if(p[0]==='threads'&&p.length>=3&&p[2]==='invite'&&req.method==='POST'){
   const tid=p[1],invitee=String(b.user_id||'');if(!invitee||invitee===uid)return err('Choose another member to invite.');
   const {data:thread,error:te}=await sb.from('threads').select('id,kind,community_id,direct_member_low,direct_member_high,direct_archived').eq('id',tid).maybeSingle();if(te)throw te;if(!thread)return err('Chat not found.',404);
   const {data:member,error:me}=await sb.from('thread_members').select('user_id').eq('thread_id',tid).eq('user_id',uid).maybeSingle();if(me)throw me;if(!member)return err('You are not a member of this chat.',403);
   if(thread.direct_archived)return err('This archived chat is read-only.');
   const originalPair=[thread.direct_member_low,thread.direct_member_high];
   if(thread.kind==='dm'||(originalPair.includes(uid)&&originalPair.includes(invitee))){
    if(!admin)return err('Chat service unavailable.',500);
    const {data,error}=await admin.rpc('wired_request_direct_chat',{p_actor:uid,p_peer:invitee,p_thread:tid});
    if(error)return err(error.message);
    return out(data,data.pending?200:201);
   }
   if(thread.community_id){const {data:cm,error:ce}=await sb.from('community_members').select('user_id,banned').eq('community_id',thread.community_id).in('user_id',[uid,invitee]);if(ce)throw ce;if((cm||[]).filter((m:any)=>!m.banned).length!==2)return err('Both people must be active community members.',403);}
   // Inbound chat preferences and block enforcement are also applied by the notification trigger.
   const {data:blocked,error:be}=await sb.from('blocks').select('blocker_id').or('and(blocker_id.eq.'+uid+',blocked_id.eq.'+invitee+'),and(blocker_id.eq.'+invitee+',blocked_id.eq.'+uid+')').limit(1);if(be)throw be;if(blocked?.length)return err('This member cannot be invited.',403);
   const {data:members,error:me2}=await sb.from('thread_members').select('user_id').eq('thread_id',tid);if(me2)throw me2;const memberIds=(members||[]).map((x:any)=>x.user_id);if(memberIds.includes(invitee))return err('This member is already in the chat.');if(memberIds.length>=(thread.community_id?50:999))return err('This chat has reached its member limit.');
   if(!admin)return err('Chat service is unavailable.',500);
   const {data:pending,error:pendingError}=await admin.from('global_notifications').select('id').eq('recipient_id',invitee).eq('actor_id',uid).eq('thread_id',tid).eq('notification_type','global_chat_request').eq('request_status','pending').limit(1);
   if(pendingError)throw pendingError;if(pending?.length)return err('A chat request is already pending.'); const {data:reserved,error:reserveError}=await admin.from('global_notifications').select('recipient_id').eq('thread_id',tid).eq('notification_type','global_chat_request').eq('request_status','pending');if(reserveError)throw reserveError;const occupied=new Set([...memberIds,...(reserved||[]).map((x:any)=>x.recipient_id)]);if(occupied.has(invitee))return err('A chat request is already pending.');if(occupied.size>=(thread.community_id?50:999))return err('All chat spaces are reserved.');
   const {error:requestError}=await admin.from('global_notifications').insert({recipient_id:invitee,actor_id:uid,thread_id:tid,community_id:thread.community_id,notification_type:'global_chat_request',request_status:'pending'});
   if(requestError)throw requestError;return out({ok:true,user_id:invitee,request_sent:true},201);
  }
  if(p[0]==='threads'&&p.length===3&&p[2]==='request'&&req.method==='POST'){
   if(!admin)return err('Chat service unavailable.',500);
   const {data,error}=await admin.rpc('wired_respond_chat_request',{
    p_user:uid,p_thread:p[1],p_notification:String(b.notification_id||''),p_status:String(b.status||'')
   });
   if(error)return err(error.message);
   return out(data);
  }
  if(req.method==='POST'&&p[0]==='threads'&&p.length===3&&p[2]==='leave'){if(!admin)return err('Chat service unavailable.',500);const tid=p[1];const {data:m,error:me}=await admin.from('thread_members').select('user_id').eq('thread_id',tid).eq('user_id',uid).maybeSingle();if(me)throw me;if(!m)return err('You are not a member of this chat.',404);const {error:de}=await admin.rpc('wired_leave_chat_with_notice',{p_thread:tid,p_user:uid});if(de)throw de;return out({ok:true});}
  if(p[0]==='threads'&&p.length>=2){const tid=p[1];if(req.method==='POST'&&p[2]==='delete'){const {data:member,error:memberError}=await sb.from('thread_members').select('thread_id').eq('thread_id',tid).eq('user_id',uid).maybeSingle();if(memberError)throw memberError;if(!member)return err('Chat not found in your inbox.',404);const {error}=await admin.from('thread_members').update({hidden_at:new Date().toISOString()}).eq('thread_id',tid).eq('user_id',uid);if(error)throw error;return out({ok:true,deleted_for:uid});}if(req.method==='GET'&&p[2]==='messages'){const after=Number(u.searchParams.get('after')||0);let q=sb.from('messages').select('id,thread_id,author_id,body,created_at,unsent_at,edited_at,voice_path,profiles(username)').eq('thread_id',tid).order('id',{ascending:true}).limit(100);if(after>0)q=q.gt('id',after);const {data,error}=await q;if(error)throw error;return items((data||[]).map((x:any)=>({...x,username:x.profiles?.username||'Member',profiles:undefined})));}if(req.method==='POST'&&p[2]==='messages'){const {data,error}=await sb.from('messages').insert({thread_id:tid,author_id:uid,body:String(b.body||'').trim()}).select('*').single();if(error)throw error;return out(data,201);}}
  return err('Endpoint not found.',404);
 }catch(e){return err(e instanceof Error?e.message:'Request failed.');}
});
