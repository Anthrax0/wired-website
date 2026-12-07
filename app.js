function communityMemberLevel(points){return Math.min(99,Math.max(1,Math.floor(Math.max(0,Number(points)||0)/100)+1));}
const COMMUNITY_RANKS=[
 {min:1,name:'Beginner',symbol:'●',tier:'newblood'},
 {min:5,name:'Novice',symbol:'●',tier:'initiate'},
 {min:10,name:'Decaffeinated',symbol:'◆',tier:'nightwalker'},
 {min:20,name:'Regular',symbol:'◆',tier:'phantom'},
 {min:30,name:'Contributor',symbol:'★',tier:'sentinel'},
 {min:45,name:'Experienced',symbol:'★',tier:'warden'},
 {min:60,name:'Veteran',symbol:'★',tier:'ascendant'},
 {min:75,name:'Expert',symbol:'✦',tier:'legend'},
 {min:90,name:'Elite',symbol:'✦',tier:'monarch'},
 {min:99,name:'Master',symbol:'✦',tier:'sovereign'}
];
function communityLevelTitle(level){
 const base=[...COMMUNITY_RANKS].reverse().find(rank=>level>=rank.min)||COMMUNITY_RANKS[0];
 return {...base,name:state.communityRankTitles?.[base.min]||base.name};
}
async function loadCommunityRankTitles(communityId){
 state.communityRankTitles={};
 const {data,error}=await sb.from('community_rank_titles').select('min_level,title').eq('community_id',communityId);
 if(error){console.warn('Community rank titles unavailable',error);return;}
 state.communityRankTitles=Object.fromEntries((data||[]).map(row=>[row.min_level,row.title]));
}
async function saveCommunityRankTitles(event){
 event.preventDefault();
 if(!['owner','mod'].includes(state.activeCommunityRole))return toast('Only community managers can edit rank titles.');
 const communityId=state.activeCommunity?.id;
 if(!communityId)return;
 const changes=[];
 for(const rank of COMMUNITY_RANKS){
  const field=document.getElementById('communityRankTitle'+rank.min);
  const value=(field?.value||'').trim();
  if(!value||value.length>32){toast('Rank titles must be 1–32 characters.');return;}
  changes.push({community_id:communityId,min_level:rank.min,title:value});
 }
 const button=document.querySelector('#communityRankForm button[type="submit"]');
 if(button)button.disabled=true;
 try{
  const {error}=await sb.from('community_rank_titles').upsert(changes,{onConflict:'community_id,min_level'});
  if(error)throw error;
  await loadCommunityRankTitles(communityId);
  renderCommunity();toast('Community rank titles saved.');
 }catch(error){toast(errorText(error));if(button)button.disabled=false;}
}
async function resetCommunityRankTitles(){
 if(!['owner','mod'].includes(state.activeCommunityRole))return;
 const {error}=await sb.from('community_rank_titles').delete().eq('community_id',state.activeCommunity.id);
 if(error){toast(errorText(error));return;}
 await loadCommunityRankTitles(state.activeCommunity.id);renderCommunity();toast('Default rank titles restored.');
}
function communityLevelBadge(member){
 const points=Math.max(0,Number(member.communityPoints)||0);
 const level=communityMemberLevel(points),rank=communityLevelTitle(level);
 const progress=level===99?'Maximum level':(100-points%100)+' XP until next level';
 return '<span class="community-level-badge community-level-'+rank.tier+'" title="'+points+' community XP · '+progress+'"><span aria-hidden="true">'+rank.symbol+'</span> Lv. '+level+' · '+escapeHTML(rank.name)+'</span>';
}
function communityAvatarLevelBadge(member){
 const points=Math.max(0,Number(member.communityPoints)||0),level=communityMemberLevel(points),rank=communityLevelTitle(level);
 return '<span class="community-avatar-level community-avatar-level-'+rank.tier+'" title="Level '+level+' · '+escapeHTML(rank.name)+' · '+points+' XP" aria-label="Level '+level+', '+escapeHTML(rank.name)+'"><span class="community-avatar-level-symbol" aria-hidden="true">'+rank.symbol+'</span><span class="community-avatar-level-number">'+level+'</span></span>';
}
function communityAvatarWithBadge(url,member,extraClass=''){
 return '<span class="community-avatar-wrap '+extraClass+'">'+(url?'<img class="member-avatar" loading="lazy" decoding="async" src="'+escapeHTML(url)+'" alt="">':'<span class="member-avatar member-avatar-fallback">W</span>')+communityAvatarLevelBadge(member)+accountPresenceMarkup(member.user_id)+'</span>';
}
async function loadCommunityMemberLevels(communityId){
 try{const result=await api('/communities/'+encodeURIComponent(communityId)+'/leaderboard');
 const byId=new Map((result.items||[]).map(item=>[String(item.user_id||item.id),Number(item.points)||0]));
 state.moderationMembers=state.moderationMembers.map(m=>({...m,communityPoints:byId.get(String(m.user_id))||0}));
 }catch(error){console.warn('Community levels unavailable',error);}
}
// Accessible WIRED-themed replacement for native browser confirmation and input popups.
function wiredDialog(message,{input=false,defaultValue='',danger=true,multiline=false,maxLength=4000}={}){
 return new Promise(resolve=>{
  const overlay=document.createElement('div');overlay.className='wired-dialog-overlay';
  const dialog=document.createElement('section');dialog.className='wired-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','wiredDialogTitle');
  const title=document.createElement('h2');title.id='wiredDialogTitle';title.textContent=input?(multiline?message:'WIRED · Member Management'):danger?'Confirm Action':'WIRED';
  const body=document.createElement('p');body.textContent=message;body.hidden=multiline;
  const actions=document.createElement('div');actions.className='wired-dialog-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='wired-dialog-cancel';cancel.textContent='Cancel';
  const accept=document.createElement('button');accept.type='button';accept.className=danger?'wired-dialog-danger':'wired-dialog-accept';accept.textContent=input?(multiline?'Save':'Submit'):/recycl/i.test(message)?'Recycle':/release/i.test(message)?'Release':'Confirm';
  dialog.append(title,body);
  let field=null;if(input){field=document.createElement(multiline?'textarea':'input');if(multiline){field.rows=5;field.maxLength=maxLength;field.style.width='100%';}field.className='wired-dialog-input';field.value=defaultValue;field.setAttribute('aria-label',message);dialog.append(field);}
  actions.append(cancel,accept);dialog.append(actions);overlay.append(dialog);document.body.append(overlay);
  const previous=document.activeElement;
  const close=value=>{document.removeEventListener('keydown',keyHandler,true);overlay.remove();previous?.focus?.();resolve(value);};
  const keyHandler=e=>{if(e.key==='Escape'){e.preventDefault();close(input?null:false);}else if(e.key==='Tab'){const focusables=[cancel,...(field?[field]:[]),accept];const index=focusables.indexOf(document.activeElement);if(e.shiftKey&&index===0){e.preventDefault();accept.focus();}else if(!e.shiftKey&&index===focusables.length-1){e.preventDefault();cancel.focus();}}else if(e.key==='Enter'&&input&&!multiline){e.preventDefault();close(field.value);}};
  document.addEventListener('keydown',keyHandler,true);
  cancel.addEventListener('click',()=>close(input?null:false));accept.addEventListener('click',()=>close(input?field.value:true));
  overlay.addEventListener('click',e=>{if(e.target===overlay)close(input?null:false);});
  (field||cancel).focus();
 });
}
/* WIRED website — connected to the existing Supabase project and wired-api Edge Function. */
// Fresh main-branch deployment: gothic yokai portrait syntax was corrected.
const SUPABASE_URL = "https://kovvnvvkopqkgjmcvvdw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_ptGg0nN4LZbi3Au4jVnB_Q_zaWr1N2X";
const API_BASE = `${SUPABASE_URL}/functions/v1/wired-api`;
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
const $ = id => document.getElementById(id);
const state = {page:"home", user:null, profile:null, communities:[], activeCommunity:null, activeThread:null, threads:[], messages:[], editAccountOpen:false,activeCommunityRole:null,joinRequests:[],discoveryQuery:"",discoveryCategory:"all",discoverySort:"newest",realtimeChannel:null,globalChatSection:(()=>{try{return ['global','communities','direct','groups','all'].includes(sessionStorage.getItem('wired:globalChatSection'))?sessionStorage.getItem('wired:globalChatSection'):'all'}catch(e){return 'all'}})(),managerOpen:false,moderationMembers:[],moderationReports:[],moderationWarnings:[],moderationActions:[],profileImages:[],profileComments:[],profilePosts:[],viewingProfile:null,profileReturnPage:null,people:[],peopleSearchResults:null,discoverPeopleResults:null,peopleSearchRequest:0,discoverPeopleSearchRequest:0,peopleQuery:"",discoverPeopleQuery:"",incomingRequests:[],outgoingRequests:[],friends:[],profileSocial:{following:[],followers:[],friends:[]},profileSocialTab:"following",relationshipRequests:[],activeRelationship:null,communityCheckinState:{checked_in_today:false,points:0,streak:0},communityLeaderboard:[],communityRankTitles:{},leaderboardOpen:false,globalStoreItems:[],globalStorePurchases:[],globalStoreBalance:0,globalStoreEquipped:{},notifications:[],notificationUnread:0,notificationChannel:null,relationshipEndChannel:null,relationshipEndPopup:null,quizResults:{},petSpecies:[],userPets:[]};
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2800)}
function escapeHTML(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function errorText(e){return e?.message||"Something went wrong. Please try again."}
async function api(path,method="GET",body=null){
  const {data:{session}}=await sb.auth.getSession();
  if(!session?.access_token) throw new Error("Please log in first.");
  const res=await fetch(API_BASE+path,{method,cache:"no-store",headers:{"Content-Type":"application/json","apikey":SUPABASE_PUBLISHABLE_KEY,"Authorization":"Bearer "+session.access_token},...(body?{body:JSON.stringify(body)}:{})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||`Request failed (${res.status}).`);
  return data;
}
async function loadProfile(){
  if(!state.user){state.profile=null;return;}
  const [profileResult,companionResult]=await Promise.all([
    sb.from("profiles").select("username,display_name,nickname_color,comment_permission,id_verified,is_test_bot,bio,avatar_url,cover_url,music_youtube_id,music_audio_path,hide_profile_audio_player,music_video_path,duel_music_path,background_image_path,equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id,equipped_banner_item_id,equipped_background_item_id,equipped_chat_bubble_item_id").eq("id",state.user.id).maybeSingle(),
    sb.rpc("my_bonded_companion")
  ]);
  if(profileResult.error)throw profileResult.error;
  if(companionResult.error)throw companionResult.error;
  state.profile={...profileResult.data,companion:companionResult.data||null};
  // Read cosmetic slots directly through an authenticated server-side function.
  // This avoids stale or inconsistent profile SELECT results in the store UI.
  const {data:cosmetics,error:cosmeticError}=await sb.rpc('my_profile_cosmetic_state');
  if(cosmeticError)throw cosmeticError;
  if(cosmetics){
   state.profile.equipped_frame_item_id=cosmetics.frame||null;
   state.profile.equipped_nameplate_item_id=cosmetics.nameplate||null;
   state.profile.equipped_theme_item_id=cosmetics.theme||null;
  }
  if(!state.globalStoreItems.length)await loadGlobalStore().catch(e=>console.warn('Cosmetic catalog unavailable',e));
  state.profileComments=await loadProfileComments(state.user.id).catch(e=>{console.warn("Profile comments unavailable",e);return [];});
}
async function loadProfileComments(profileId){
 if(!profileId)return [];
 const {data,error}=await sb.from("profile_comments").select("id,profile_id,author_id,body,created_at,parent_comment_id,edited_at,has_image").eq("profile_id",profileId).order("created_at",{ascending:true}).limit(300);
 if(error)throw error;const rows=data||[],ids=[...new Set(rows.map(x=>x.author_id))];
 const {data:authors,error:authorError}=ids.length?await sb.from("profiles").select("id,username,avatar_url").in("id",ids):{data:[],error:null};
 if(authorError)throw authorError;const byId=new Map((authors||[]).map(x=>[x.id,x]));
 return rows.map(x=>({...x,author:byId.get(x.author_id)||{username:"WIRED member"}}));
}
function editableTextMarkup(item){
 return '<div data-editable-content><p data-editable-body>'+escapeHTML(item.body)+'</p>'+
  '<small class="hint" data-edited-label'+(item.edited_at?'':' hidden')+'>Edited</small></div>';
}
function commentActionAttributes(kind,id,canEdit,canDelete=canEdit){
 if(!canDelete)return '';
 return ' tabindex="0" aria-haspopup="dialog" aria-label="Hold or press Enter for comment actions." data-comment-actions="'+escapeHTML(id)+'" data-comment-kind="'+kind+'"'+(canEdit?' data-comment-edit':'');
}
function attachCommentActions(scope,deleteComment,onEdit){
 if(!scope)return;
 attachHoldActions(scope,'[data-comment-actions]',comment=>{
  if(!comment.isConnected||$('commentActions')||!state.user)return;
  const userId=state.user.id;
  const dialog=document.createElement('dialog');
  dialog.id='commentActions';
  dialog.setAttribute('aria-labelledby','commentActionsTitle');
  dialog.innerHTML='<h2 id="commentActionsTitle">Comment Actions</h2><form method="dialog">'+
   (comment.hasAttribute('data-comment-edit')?'<button class="ghost" value="edit">Edit comment</button>':'')+
   '<button class="ghost" value="delete">Delete comment</button><button class="ghost" value="cancel" autofocus>Cancel</button></form>';
  document.body.append(dialog);
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>{
   const action=dialog.returnValue;
   dialog.remove();
   if(!comment.isConnected||state.user?.id!==userId)return;
   comment.focus({preventScroll:true});
   const {commentActions:id,commentKind:kind}=comment.dataset;
   if(action==='edit')void editAuthoredText(kind,id,comment.querySelector('[data-editable-body]').textContent,onEdit);
   if(action==='delete')void deleteComment(id);
  },{once:true});
  dialog.showModal();
 },true);
}
async function editAuthoredText(kind,id,original,onEdit){
 const author=state.user?.id;
 try{
  const input=await wiredDialog(kind==='message'?'Edit message':'Edit comment',{
   input:true,multiline:true,defaultValue:original,danger:false,maxLength:kind.includes('profile')?1000:4000
  });
  if(input===null||state.user?.id!==author)return;
  const body=input.trim();
  if(!body){toast('Enter some text before saving.');return;}
  if(body===original)return;
  const {data:editedAt,error}=await sb.rpc('edit_my_chat_text',{p_kind:kind,p_id:id,p_body:body});
  if(error)throw error;
  onEdit?.(id,body,editedAt);
  const lists=kind==='message'?[state.messages]:kind==='post'?(state.posts||[]).map(post=>post.comments):
   kind==='profile'?[state.profileComments,state.viewingProfile?.comments]:[];
  for(const rows of lists){
   const item=rows?.find(row=>String(row.id)===id);
   if(item&&!item.unsent_at){item.body=body;item.edited_at=editedAt;}
  }
  const selector=kind==='message'?'[data-message-actions="'+CSS.escape(id)+'"] [data-editable-content]':
   '[data-comment-kind="'+CSS.escape(kind)+'"][data-comment-actions="'+CSS.escape(id)+'"] [data-editable-content]';
  for(const visible of document.querySelectorAll(selector)){
   visible.querySelector('[data-editable-body]').textContent=body;
   visible.querySelector('[data-edited-label]').hidden=false;
  }
 }catch(error){toast(errorText(error));}
}
const PROFILE_COMMENT_BUCKET="profile-comment-media";

function profileCommentImagePicker(){
 return '<label class="field wired-comment-attachment">Attach image or GIF<input type="file" name="commentImage" accept="image/jpeg,image/png,image/webp,image/gif"></label>';
}
function profileCommentImagePath(kind,authorId,commentId){
 return kind+"/"+authorId+"/"+commentId;
}
async function loadProfileCommentImages(host){
 if(!host)return;
 const images=[...host.querySelectorAll("[data-comment-image]")];
 if(!images.length)return;
 try{
  const {data,error}=await sb.storage.from(PROFILE_COMMENT_BUCKET).createSignedUrls(images.map(image=>image.dataset.commentImage),900);
  if(error)throw error;
  const urls=new Map((data||[]).map(image=>[image.path,image.signedUrl]));
  for(const image of images){
   if(!image.isConnected)continue;
   const url=urls.get(image.dataset.commentImage);
   if(!url){image.replaceWith(document.createTextNode("Attachment unavailable."));continue;}
   image.addEventListener("error",()=>image.replaceWith(document.createTextNode("Attachment unavailable.")),{once:true});
   image.src=url;
  }
 }catch(error){
  console.warn("Comment attachments unavailable",error);
  for(const image of images)if(image.isConnected)image.replaceWith(document.createTextNode("Attachment unavailable."));
 }
}

async function submitProfileComment(form,profileId,communityId=null,postId=null){
 const userId=state.user?.id;
 const button=form.querySelector('button[type="submit"]');
 if(!userId||button.disabled)return;
 const body=form.querySelector("textarea").value.trim();
 const file=form.elements.commentImage?.files?.[0];
 if(!body&&!file){toast("Write a comment or attach an image or GIF.");return;}
 const kind=postId?"post":communityId?"community-profile":"profile";
 const table=postId?"post_comments":communityId?"community_profile_comments":"profile_comments";
 const parentId=form.dataset.replyForm;
 const row={id:crypto.randomUUID(),author_id:userId,body,has_image:!!file};
 if(postId)row.post_id=postId;
 else {
  row.profile_id=profileId;
  if(communityId)row.community_id=communityId;
 }
 if(parentId)row.parent_comment_id=parentId;
 const media=sb.storage.from(PROFILE_COMMENT_BUCKET);
 const path=file?profileCommentImagePath(kind,userId,row.id):null;
 let uploaded=false;
 button.disabled=true;
 try{
  if(file){
   checkProfileImage(file);
   const {error}=await media.upload(path,file,{contentType:file.type,upsert:false});
   if(error)throw error;
   uploaded=true;
  }
  if(state.user?.id!==userId)throw new Error("Your session changed. Sign in and try again.");
  const {error}=await sb.from(table).insert(row);
  if(error)throw error;
  form.reset();
  toast(parentId?"Reply posted.":"Comment posted.");
  return row;
 }catch(error){
  if(uploaded&&state.user?.id===userId){
   // A failed response can arrive after the insert committed. Keep any file referenced by a saved comment.
   const {data,error:lookupError}=await sb.from(table).select("id").eq("id",row.id).maybeSingle();
   if(!lookupError&&!data)await media.remove([path]);
  }
  toast(errorText(error));
 }finally{button.disabled=false;}
}
function commentHeading(count,level){
 return '<'+level+' class="comment-heading">Comments <span class="hint">'+count+'</span></'+level+'>';
}
function commentAuthorMarkup(name,createdAt,userId,avatarUrl,kind='profile',preview=false){
 const date=createdAt?new Date(createdAt):null;
 const time=date&&!Number.isNaN(date.getTime())?
  '<time datetime="'+date.toISOString()+'" title="'+escapeHTML(date.toLocaleString())+'">'+escapeHTML(date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))+'</time>':'';
 const label=name||'WIRED member';
 const identity=compactMemberAvatarMarkup(avatarUrl,userId,label)+'<strong>'+escapeHTML(label)+'</strong>';
 const communityId=kind==='profile'?'':state.activeCommunity?.id||'';
 const author=userId&&!preview?'<button type="button" class="wired-comment-author" data-comment-profile="'+escapeHTML(userId)+'" data-comment-community="'+escapeHTML(communityId)+'" aria-label="View profile of '+escapeHTML(label)+'" style="display:inline-flex;align-items:center;gap:6px;min-height:44px;max-width:100%;background:transparent;border:0;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer">'+identity+'</button>':'<span style="display:inline-flex;align-items:center;gap:6px">'+identity+'</span>';
 return '<div class="profile-comment-top">'+author+time+'</div>';
}
document.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-comment-profile]');
 if(!button)return;
 const userId=button.dataset.commentProfile,cid=button.dataset.commentCommunity;
 if(!userId)return;
 if(cid){
  if(state.page!=='community'||state.activeCommunity?.id!==cid)return;
  const dialog=button.closest('dialog');
  if(dialog?.open)dialog.close();
  void openCommunityMemberProfile(userId,cid);
 }else{
  void openMemberProfile(userId);
 }
});
function profileCommentsMarkup(profileId,comments,kind='profile',{profile=state.viewingProfile,preview=false}={}){
 const p=profile;
 const restricted=kind==="profile"&&state.user&&(preview||state.user.id!==profileId)&&p?.id===profileId&&(p.comment_permission==="nobody"||(p.comment_permission==="friends"&&!(p.isFollowing&&p.followsMe)));
 const isPost=kind==='post';
 const canComment=!!state.user&&!restricted&&(!isPost||!!state.activeCommunityRole);
 const maxLength=isPost?4000:1000;
 const composerId=isPost?'':' id="profileCommentForm"';
 const bodyId=isPost?'':' id="profileCommentBody"';
 const rows=comments||[],roots=rows.filter(x=>!x.parent_comment_id);
 const byParent=new Map(),byId=new Map(rows.map(x=>[String(x.id),x]));
 for(const item of rows){const parent=item.parent_comment_id?String(item.parent_comment_id):null;if(!byParent.has(parent))byParent.set(parent,[]);byParent.get(parent).push(item);}
 const ordered=[],seen=new Set();
 function walk(item,depth){
  const key=String(item.id);if(seen.has(key))return;seen.add(key);
  ordered.push({item,depth:Math.min(depth,8)});
  for(const child of byParent.get(key)||[])walk(child,depth+1);
 }
 for(const root of roots)walk(root,0);
 for(const item of rows)if(!seen.has(String(item.id)))walk(item,0);
 const renderOne=(x,depth)=>{
  const id=escapeHTML(x.id),canDelete=!preview&&state.user&&(state.user.id===x.author_id||state.user.id===profileId);
  const parent=depth&&x.parent_comment_id?byId.get(String(x.parent_comment_id)):null;
  const replyLabel=depth?'<div class="profile-reply-context">↳ Reply to '+escapeHTML(parent?.author?.username||parent?.username||'comment')+'</div>':'';
  return '<article class="profile-comment'+(depth?' profile-comment-reply-item':'')+'" style="'+(depth?'margin-left:'+Math.min(depth*12,36)+'px;':'')+'"'+(isPost?'':' id="profile-comment-'+id+'"')+commentActionAttributes(kind,x.id,!preview&&!!state.user&&state.user.id===x.author_id,canDelete)+'>'+replyLabel+commentAuthorMarkup(x.author?.username||x.username,x.created_at,x.author_id,x.author?.avatar_url||x.avatar_url,kind,preview)+editableTextMarkup(x)+(x.has_image?'<img class="wired-comment-image" data-comment-image="'+escapeHTML(profileCommentImagePath(kind,x.author_id,x.id))+'" alt="Comment attachment" loading="lazy">':'')+(!preview&&state.user&&state.user.id!==x.author_id?'<button type="button" class="ghost small" data-wired-flag-kind="'+(kind==='post'?'post_comment':kind==='community-profile'?'community_profile_comment':'profile_comment')+'" data-wired-flag-id="'+id+'">Flag</button>':'')+(canComment?'<button type="button" class="profile-comment-reply" data-show-reply="'+id+'">Reply</button><form class="profile-reply-form" data-reply-form="'+id+'" hidden><textarea name="body" maxlength="'+maxLength+'" rows="2" aria-label="Write a reply" placeholder="Write a reply…"></textarea>'+profileCommentImagePicker()+'<div class="profile-comment-footer"><button class="primary small" type="submit">Send reply</button></div></form>':'')+'</article>';
 };
 return '<section class="profile-comments comment-section" aria-label="'+(isPost?'Post comments':'Profile comments')+'">'+commentHeading(rows.length,isPost?'h4':'h3')+(canComment?'<details class="comment-disclosure"><summary>Comment</summary><form'+composerId+' class="profile-comment-form"><label class="field"><span class="sr-only">Write a comment</span><textarea'+bodyId+' maxlength="'+maxLength+'" rows="3" placeholder="'+(isPost?'Write a comment on this post…':'Write a comment on this profile…')+'"></textarea></label>'+profileCommentImagePicker()+'<div class="profile-comment-footer"><button class="primary small" type="submit">Post comment</button></div></form></details>':'<p class="hint">'+(restricted?'This member restricts profile comments.':isPost&&state.user?'Join this community to leave a comment.':'Log in to leave a comment.')+'</p>')+'<div class="profile-comment-list">'+(ordered.length?ordered.map(({item,depth})=>renderOne(item,depth)).join(''):'<p class="empty">No comments yet.</p>')+'</div></section>';
}
function attachProfileCommentHandlers(profileId){
 void loadProfileCommentImages(document.querySelector(".profile-comments"));
 $("profileCommentForm")?.addEventListener("submit",e=>postProfileComment(e,profileId));
 document.querySelectorAll("[data-show-reply]").forEach(b=>b.addEventListener("click",()=>{const f=document.querySelector('[data-reply-form="'+CSS.escape(b.dataset.showReply)+'"]');if(f){f.hidden=!f.hidden;if(!f.hidden)f.querySelector("textarea")?.focus();}}));
 document.querySelectorAll("[data-reply-form]").forEach(f=>f.addEventListener("submit",e=>postProfileComment(e,profileId)));
 attachCommentActions(document.querySelector(".profile-comments"),id=>deleteProfileComment(id,profileId));
}
async function postProfileComment(e,profileId){
 e.preventDefault();
 const posted=await submitProfileComment(e.currentTarget,profileId);
 if(!posted||state.user?.id!==posted.author_id)return;
 try{
  const comments=await loadProfileComments(profileId);
  if(state.page==="member-profile"&&state.viewingProfile?.id===profileId){state.viewingProfile.comments=comments;renderMemberProfile();}
  else if(state.page==="profile"&&state.user?.id===profileId){state.profileComments=comments;render();}
  if(posted.parent_comment_id)requestAnimationFrame(()=>document.getElementById("profile-comment-"+posted.id)?.scrollIntoView({behavior:"smooth",block:"nearest"}));
 }catch(error){toast("Posted. Refresh to see the comment.");console.warn(error);}
}
async function deleteProfileComment(commentId,profileId){
 if(!commentId||!await wiredDialog("Delete this profile comment?"))return;
 try{const {error}=await sb.from("profile_comments").delete().eq("id",commentId);if(error)throw error;const comments=await loadProfileComments(profileId);
 if(state.page==="member-profile"&&state.viewingProfile?.id===profileId){state.viewingProfile.comments=comments;renderMemberProfile();}
 else if(state.page==="profile"&&state.user?.id===profileId){state.profileComments=comments;render();}
 toast("Comment deleted.");
 }catch(err){toast(errorText(err));}
}

async function loadCommunityProfileComments(cid,profileId){
 const {data,error}=await sb.from('community_profile_comments').select('id,community_id,profile_id,author_id,body,created_at,parent_comment_id,edited_at,has_image').eq('community_id',cid).eq('profile_id',profileId).order('created_at',{ascending:true}).limit(300);
 if(error)throw error;
 const ids=[...new Set((data||[]).map(x=>x.author_id))];
 const [global,local]=await Promise.all([
  ids.length?sb.from('profiles').select('id,username,avatar_url').in('id',ids):{data:[],error:null},
  ids.length?sb.from('community_profiles').select('user_id,nickname,avatar_url').eq('community_id',cid).in('user_id',ids):{data:[],error:null}
 ]);
 if(global.error)throw global.error;
 if(local.error)console.warn('Community comment identities unavailable',local.error);
 const byId=new Map((global.data||[]).map(x=>[x.id,x]));
 const localById=new Map((local.data||[]).map(x=>[x.user_id,x]));
 return (data||[]).map(x=>{
  const g=byId.get(x.author_id),c=localById.get(x.author_id);
  return {...x,author:{username:c?.nickname||g?.username||'WIRED member',avatar_url:c?.avatar_url||g?.avatar_url||null}};
 });
}
async function renderCommunityProfileComments(panel,cid,profileId,preview=false){
 const slot=panel.querySelector('#communityProfileComments');
 if(!slot)return;
 try{
  const comments=await loadCommunityProfileComments(cid,profileId);
  if(!slot.isConnected)return;
  // Reuse the global profile comment tree, reply indentation and controls.
  slot.innerHTML=profileCommentsMarkup(profileId,comments,'community-profile',{preview}).replace('id="profileCommentForm"','id="communityProfileCommentForm"').replace('id="profileCommentBody"','id="communityProfileCommentBody"');
  void loadProfileCommentImages(slot);
  if(preview){bindPreviewCommentControls(slot);return;}
  slot.querySelectorAll('#communityProfileCommentForm,[data-reply-form]').forEach(form=>form.addEventListener('submit',async event=>{
   event.preventDefault();
   const posted=await submitProfileComment(form,profileId,cid);
   if(posted&&slot.isConnected)await renderCommunityProfileComments(panel,cid,profileId);
  }));
  slot.querySelectorAll('[data-show-reply]').forEach(b=>b.addEventListener('click',()=>{
   const form=slot.querySelector('[data-reply-form="'+CSS.escape(b.dataset.showReply)+'"]');
   if(form){form.hidden=!form.hidden;if(!form.hidden)form.querySelector('textarea')?.focus();}
  }));
  attachCommentActions(slot.querySelector('.profile-comments'),async id=>{
   if(!await wiredDialog('Delete this community profile comment?'))return;
   try{
    const {error}=await sb.from('community_profile_comments').delete().eq('id',id).eq('community_id',cid).eq('profile_id',profileId);
    if(error)throw error;
    await renderCommunityProfileComments(panel,cid,profileId);toast('Comment deleted.');
   }catch(err){toast('Could not delete comment: '+errorText(err));}
  });
 }catch(err){slot.innerHTML='<p class="hint">Comments unavailable: '+escapeHTML(errorText(err))+'</p>';}
}
function unreadCommunityNotifications(communityId){
 return (state.notifications||[]).filter(row=>row.community_id===communityId&&!row.read_at);
}
async function checkAdminPopupNotice(){
 const uid=state.user?.id;
 if(!uid||state.adminNoticeLoading||document.getElementById('adminNoticeOverlay'))return;
 state.adminNoticeLoading=true;
 try{
  const {data,error}=await sb.from('admin_popup_notices').select('id,title,body,notice_kind').eq('recipient_id',uid).is('acknowledged_at',null).order('created_at').limit(1).maybeSingle();
  if(error)throw error;
  if(!data||state.user?.id!==uid)return;
  const kicker=data.notice_kind==='yokai_adoption_win'?'YOKAI POUND':'WIRED ADMINISTRATION';
  document.body.insertAdjacentHTML('beforeend','<div class="relationship-end-overlay" id="adminNoticeOverlay"><section class="relationship-end-dialog" role="alertdialog" aria-modal="true" aria-labelledby="adminNoticeTitle"><p class="relationship-end-kicker">'+kicker+'</p><h2 id="adminNoticeTitle">'+escapeHTML(data.title)+'</h2><p>'+escapeHTML(data.body)+'</p><button type="button" class="primary" id="adminNoticeAck">OK</button></section></div>');
  const button=document.getElementById('adminNoticeAck');
  button.addEventListener('click',async()=>{
   if(state.user?.id!==uid){document.getElementById('adminNoticeOverlay')?.remove();return;}
   button.disabled=true;
   try{
    const {data:ack,error}=await sb.from('admin_popup_notices').update({acknowledged_at:new Date().toISOString()}).eq('id',data.id).eq('recipient_id',uid).select('id').single();
    if(error||!ack)throw error||new Error('Acknowledgment failed');
    document.getElementById('adminNoticeOverlay')?.remove();
    void checkAdminPopupNotice();
   }catch(e){button.disabled=false;toast(errorText(e));}
  });
 }catch(e){console.warn('Admin notice unavailable',e);}
 finally{state.adminNoticeLoading=false;}
}
window.setInterval(()=>{if(!document.hidden)void checkAdminPopupNotice();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkAdminPopupNotice();});
let notificationLoadSequence=0;
let notificationAppliedSequence=0;
const notificationPageSize=40;
const notificationSources={
 global:{table:"global_notifications",columns:"id,recipient_id,actor_id,notification_type,profile_comment_id,thread_id,community_id,request_status,details,created_at,read_at"},
 community:{table:"community_notifications",columns:"id,community_id,recipient_id,actor_id,post_id,thread_id,comment_id,details,notification_type,created_at,read_at"}
};
let notificationPages=null;
function filterNotificationScope(query,source,scope,communityId){
 if(scope==="global")return query.is("community_id",null);
 if(communityId)return query.eq("community_id",communityId);
 return source==="global"?query.not("community_id","is",null):query;
}
function notificationPageQuery(userId, source, scope, communityId, cursor){
 const {table,columns}=notificationSources[source];
 let query=sb.from(table).select(columns).eq("recipient_id",userId);
 query=source==="global"?query.or("read_at.is.null,request_status.eq.pending"):query.is("read_at",null);
 query=filterNotificationScope(query,source,scope,communityId);
 if(cursor)query=query.or("created_at.lt."+cursor.created_at+",and(created_at.eq."+cursor.created_at+",id.lt."+cursor.id+")");
 return query.order("created_at",{ascending:false}).order("id",{ascending:false}).limit(notificationPageSize+1);
}
async function fetchNotificationPage(userId, scope, communityId, cursors={}){
 const sources=scope==="global"?["global"]:["global","community"];
 const pages=await Promise.all(sources.map(async source=>{
  if(cursors[source]===null)return {source,rows:[],next:null};
  const {data,error}=await notificationPageQuery(userId,source,scope,communityId,cursors[source]);
  if(error)throw error;
  const rows=(data||[]).slice(0,notificationPageSize);
  return {source,rows,next:data?.length>notificationPageSize?rows.at(-1):null};
 }));
 const rows=pages.flatMap(({source,rows})=>source==="community"?rows.map(row=>({...row,isCommunity:true})):rows);
 return {rows,cursors:Object.fromEntries(pages.map(({source,next})=>[source,next]))};
}
async function enrichNotifications(rows){
 const communityIds=[...new Set(rows.map(n=>n.community_id).filter(Boolean))];
 const actorIds=[...new Set(rows.map(x=>x.actor_id).filter(Boolean))];
 const commentIds=[...new Set(rows.map(x=>x.profile_comment_id).filter(Boolean))];
 const [communities,actors,comments]=await Promise.all([
  communityIds.length?sb.from('communities').select('id,name,icon_url').in('id',communityIds):{data:[],error:null},
  actorIds.length?sb.from("profiles").select("id,username,avatar_url").in("id",actorIds):{data:[],error:null},
  commentIds.length?sb.from("profile_comments").select("id,body").in("id",commentIds):{data:[],error:null}
 ]);
 if(communities.error||actors.error||comments.error)throw communities.error||actors.error||comments.error;
 const communityMap=new Map((communities.data||[]).map(c=>[c.id,c]));
 const actorMap=new Map((actors.data||[]).map(x=>[x.id,x])),commentMap=new Map((comments.data||[]).map(x=>[x.id,x]));
 return rows.map(n=>({...n,actor:actorMap.get(n.actor_id)||{username:"WIRED member"},comment:commentMap.get(n.profile_comment_id),communityName:communityMap.get(n.community_id)?.name||"Community",communityIcon:communityMap.get(n.community_id)?.icon_url}));
}
function notificationRowKey(row){return (row.isCommunity?"community:":"global:")+row.id;}
function preserveOlderNotificationRows(fresh, previous){
 if(!fresh||!previous?.expanded)return fresh;
 const freshKeys=new Set(fresh.rows.map(notificationRowKey));
 const rows=[...fresh.rows];
 const cursors={...fresh.cursors};
 for(const source of Object.keys(cursors)){
  const isCommunity=source==="community";
  const priorRows=previous.rows.filter(row=>Boolean(row.isCommunity)===isCommunity);
  // When the new first page no longer overlaps, keep its cursor so no gap is skipped.
  if(!cursors[source])continue;
  const boundaryIndex=priorRows.findIndex(row=>row.id===cursors[source].id);
  if(boundaryIndex<0)continue;
  rows.push(...priorRows.slice(boundaryIndex+1).filter(row=>!freshKeys.has(notificationRowKey(row))));
  cursors[source]=previous.cursors[source];
 }
 return {...fresh,rows,cursors,expanded:true};
}
async function loadGlobalNotifications({preserveOlder=false}={}){
 void checkAdminPopupNotice();
 const sequence=++notificationLoadSequence;
 const userId=state.user?.id;
 if(!userId){notificationAppliedSequence=sequence;notificationPages=null;state.notifications=[];state.notificationUnread=0;updateNotificationBell();return;}
 const activeId=state.activeCommunity?.id;
 const communityId=isCommunitySection(activeId,"notifications")?activeId:null;
 const [global,community,local,globalUnread,communityUnread]=await Promise.all([
  fetchNotificationPage(userId,"global"),
  fetchNotificationPage(userId,"community"),
  communityId?fetchNotificationPage(userId,"community",communityId):null,
  ...Object.values(notificationSources).map(({table})=>sb.from(table).select("id",{count:"exact",head:true}).eq("recipient_id",userId).is("read_at",null))
 ]);
 if(state.user?.id!==userId||sequence<notificationAppliedSequence)return;
 if(globalUnread.error||communityUnread.error)throw globalUnread.error||communityUnread.error;
 const uniqueRows=[...new Map([...global.rows,...community.rows,...(local?.rows||[])].map(row=>[notificationRowKey(row),row])).values()];
 const enriched=await enrichNotifications(uniqueRows);
 if(state.user?.id!==userId||sequence<notificationAppliedSequence)return;
 const byKey=new Map(enriched.map(row=>[notificationRowKey(row),row]));
 for(const page of [global,community,local].filter(Boolean))page.rows=page.rows.map(row=>byKey.get(notificationRowKey(row)));
 notificationAppliedSequence=sequence;
 const previous=preserveOlder&&notificationPages?.userId===userId?notificationPages:null;
 notificationPages={
  userId,communityId,
  global:preserveOlderNotificationRows(global,previous?.global),
  community:preserveOlderNotificationRows(community,previous?.community),
  local:preserveOlderNotificationRows(local,previous?.communityId===communityId?previous?.local:null)
 };
 state.notifications=enriched;
 state.notificationUnread=(globalUnread.count||0)+(communityUnread.count||0);
 updateNotificationBell();
}
async function loadOlderNotifications(button, scope, communityId, host){
 const pages=notificationPages;
 const page=pages?.[scope];
 if(!page||button.disabled||pages.userId!==state.user?.id)return;
 const stillCurrent=()=>notificationPages===pages&&pages.userId===state.user?.id&&host.isConnected&&
  (communityId?isCommunitySection(communityId,"notifications"):state.page==="notifications");
 button.disabled=true;
 button.textContent="Loading…";
 try{
  const older=await fetchNotificationPage(pages.userId,scope,communityId,page.cursors);
  const enriched=await enrichNotifications(older.rows);
  if(!stillCurrent())return;
  page.rows=[...new Map([...page.rows,...enriched].map(row=>[notificationRowKey(row),row])).values()];
  page.cursors=older.cursors;
  page.expanded=true;
  renderNotifications(communityId,host);
  host.querySelector('[data-older-notifications="'+scope+'"]')?.focus();
 }catch(error){
  if(!stillCurrent())return;
  button.disabled=false;
  button.textContent="Retry loading older notifications";
  toast(errorText(error));
 }finally{
  if(button.isConnected&&button.disabled){button.disabled=false;button.textContent="Load older notifications";}
 }
}
async function openPointsHistory(pageHost=null){
 if(!state.user)return;
 document.getElementById('wiredPointsHistoryOverlay')?.remove();
 const overlay=pageHost||document.createElement('div');
 if(!pageHost){overlay.id='wiredPointsHistoryOverlay';overlay.className='wired-points-overlay';}
 const body='<p class="wired-points-current">Current balance: <strong>'+Number(state.globalStoreBalance||0).toLocaleString()+' points</strong></p><div id="wiredPointsHistoryBody"><p class="hint">Loading transactions…</p></div>';
 overlay.innerHTML=pageHost?body:'<section class="wired-points-dialog" role="dialog" aria-modal="true" aria-labelledby="wiredPointsTitle"><div class="wired-points-dialog-head"><div><span class="pet-kicker">THE LEDGER OF FORTUNES</span><h2 id="wiredPointsTitle">Points History</h2></div><button type="button" class="ghost" data-close-points aria-label="Close points history">✕</button></div>'+body+'</section>';
 if(!pageHost){
  document.body.appendChild(overlay);
  const close=()=>overlay.remove();
  overlay.querySelector('[data-close-points]').addEventListener('click',close);
  overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 }
 const host=overlay.querySelector('#wiredPointsHistoryBody');
 const userId=state.user.id;
 try{
  const rows=[];let offset=0;const batchSize=500;
  while(true){
   const {data,error}=await sb.from('global_wallet_transactions').select('id,amount,transaction_type,description,created_at').eq('user_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+batchSize-1);
   if(error)throw error;rows.push(...(data||[]));
   if(!data||data.length<batchSize)break;
   offset+=batchSize;
   if(offset>=10000)break;
  }
  if(!host.isConnected||state.user?.id!==userId)return;
  // Use the same freshly fetched ledger for both balance and transaction totals.
  state.globalStoreBalance=rows.reduce((sum,row)=>sum+(Number(row.amount)||0),0);
  const balanceLabel=overlay.querySelector('.wired-points-current strong');
  if(balanceLabel)balanceLabel.textContent=state.globalStoreBalance.toLocaleString()+' points';
  updateNotificationBell();
  const earned=rows.reduce((n,x)=>n+Math.max(0,Number(x.amount)||0),0);
  const spent=rows.reduce((n,x)=>n+Math.abs(Math.min(0,Number(x.amount)||0)),0);
  host.innerHTML='<div class="wired-points-totals"><div><span>Earned</span><strong class="points-earned">+'+earned.toLocaleString()+'</strong></div><div><span>Spent</span><strong class="points-spent">−'+spent.toLocaleString()+'</strong></div></div><h3>Transaction History</h3>'+(rows.length?'<div class="wired-points-transactions">'+rows.map(x=>{const amount=Number(x.amount)||0;return '<article class="wired-points-transaction"><div><strong>'+escapeHTML(x.description||x.transaction_type||'Points activity')+'</strong><small>'+escapeHTML(new Date(x.created_at).toLocaleString())+'</small></div><b class="'+(amount>=0?'points-earned':'points-spent')+'">'+(amount>=0?'+':'−')+Math.abs(amount).toLocaleString()+'</b></article>';}).join('')+'</div>':'<p class="hint">No recorded points transactions yet.</p>')+(offset>=10000?'<p class="hint">Showing the latest 10,000 transactions.</p>':'');
 }catch(err){if(host.isConnected)host.innerHTML='<p class="hint">Could not load points history: '+escapeHTML(errorText(err))+'</p>';}
}
document.addEventListener('click',e=>{if(e.target.closest('#headerPoints'))openPointsHistory();});
function inboxThreadUnread(thread){
 return isGlobalThread(thread)?Math.max(0,Number(thread.unreadCount)||0):communityUnreadCount(thread.id,true);
}
function updateInboxUnreadRows(){
 const counts=new Map(state.threads.map(thread=>[String(thread.id),inboxThreadUnread(thread)]));
 document.querySelectorAll('[data-inbox-unread-thread]').forEach(badge=>{
  const count=counts.get(badge.dataset.inboxUnreadThread)||0;
  badge.hidden=!count;
  badge.textContent=count>99?'99+':String(count);
  badge.setAttribute('aria-label',count+' unread messages');
 });
}
function updateWiredChatBadges(){
 const total=(state.threads||[]).reduce((sum,t)=>sum+inboxThreadUnread(t),0);
 if(state.page==='chats'&&!state.activeThread){
  updateInboxUnreadRows();
  updateInboxScopeBadges();
  queueMicrotask(refreshUnreadOnlyInbox);
 }
 document.querySelectorAll('.tab[data-page="chats"],[data-wired-drawer-page="chats"]').forEach(button=>{
  let badge=button.querySelector('[data-wired-chat-unread]');
  if(!badge){badge=document.createElement('span');badge.className='notification-count';badge.dataset.wiredChatUnread='';button.append(badge);}
  badge.hidden=!state.user||!total;badge.textContent=total>99?'99+':String(total);badge.setAttribute('aria-label',total+' unread messages');
 });
}
function updateNotificationBell(){
 updateWiredChatBadges();
 const b=$("notificationsBtn"),count=$("notificationCount");if(!b)return;
 const communityCount=unreadCommunityNotifications(state.activeCommunity?.id).length;
 document.querySelectorAll('[data-community-unread]').forEach(badge=>{
  badge.hidden=!communityCount;
  badge.textContent=communityCount>99?'99+':String(communityCount);
 });
 b.hidden=!state.user;
 const points=$("headerPoints");if(points){points.hidden=!state.user;points.textContent="◉ "+Number(state.globalStoreBalance||0).toLocaleString()+" points";}
 if(count){count.textContent=state.notificationUnread>99?"99+":String(state.notificationUnread);count.hidden=!state.notificationUnread;}
}
function subscribeGlobalNotifications(){
 if(state.notificationChannel){sb.removeChannel(state.notificationChannel);state.notificationChannel=null;}
 if(!state.user)return;
 const recipient="recipient_id=eq."+state.user.id;
 const refresh=payload=>{
  const notice=payload?.new;
  if(notice&&notice.recipient_id===state.user?.id){
   if(notice.notification_type==="event_created")toast("New community event: "+notice.details);
   if(notice.notification_type==="event_reminder")toast(notice.details||"A community event you RSVP’d to starts soon.");
  }
  return loadGlobalNotifications({preserveOlder:true}).then(()=>{
  if(state.page==="chats"&&(!state.activeThread||notice?.notification_type==="global_chat_leave")){
   if(notice?.notification_type==="global_chat_message"&&state.threads.some(thread=>thread.id===notice.thread_id))void refreshInboxUnread();
   else void loadThreads();
  }
  if(state.page==="community"&&state.communityTab==="chats"&&payload?.new?.community_id===state.activeCommunity?.id)loadThreads();
  if(state.page==='notifications')renderNotifications();
  else if(isCommunitySection(state.activeCommunity?.id,'notifications'))renderCommunityNotifications();
 }).catch(error=>console.warn('Notifications refresh failed',error));
 };
 state.notificationChannel=sb.channel("global-notifications-"+state.user.id)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"global_notifications",filter:recipient},refresh)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"community_notifications",filter:recipient},refresh)
  .subscribe();
}
async function openNotifications(){
 state.page="notifications";updateCommunityNavigation();
 try{sessionStorage.setItem("wired:lastPage","notifications");}catch(e){}
 document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));
 const userId=state.user?.id;
 const view=$("view");
 view.innerHTML='<div class="section-head"><h2>Notifications</h2></div><p class="hint" role="status" data-notification-loading>Loading notifications…</p>';
 const status=view.querySelector("[data-notification-loading]");
 const stillOpening=()=>state.page==="notifications"&&state.user?.id===userId&&view.contains(status);
 try{
  await loadGlobalNotifications();
  if(stillOpening())renderNotifications();
 }catch(e){
  if(!stillOpening())return;
  status.textContent="Could not load notifications: "+errorText(e);
  const retry=document.createElement("button");
  retry.type="button";
  retry.className="ghost";
  retry.textContent="Retry";
  retry.addEventListener("click",openNotifications);
  status.after(retry);
 }
}
let mobileNotificationSection="global";
const notificationSelections=new WeakMap();

function renderNotifications(communityId=null,host=$("view")){
 const v=host,pages=notificationPages?.userId===state.user?.id?notificationPages:null;
 const local=pages?.communityId===communityId?pages?.local:null;
 const items=communityId?(local?.rows||[]):[...(pages?.global.rows||[]),...(pages?.community.rows||[])];
 const rows=items.filter(n=>!n.read_at||n.request_status==="pending").sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const olderButton=(scope,page)=>page&&Object.values(page.cursors).some(Boolean)?'<button type="button" class="ghost" data-older-notifications="'+scope+'">Load older notifications</button>':'';
 let selection=notificationSelections.get(host);
 if(selection?.userId!==state.user?.id||selection?.communityId!==communityId||
    !host.querySelector("[data-notification-selection]")){
  notificationSelections.delete(host);
  selection=null;
 }
 const selectable=new Map(rows.filter(row=>row.request_status!=="pending").map(row=>[notificationRowKey(row),row]));
 if(selection)for(const key of selection.keys)if(!selectable.has(key))selection.keys.delete(key);
 const markReadButton=(scope,page)=>{
  const hasUnread=page?.rows.some(row=>!row.read_at)||Object.values(page?.cursors||{}).some(Boolean);
  const busy=pendingNotificationReads.has(notificationReadKey(state.user?.id,scope,communityId));
  const label=scope==='global'?'Mark all global notifications as read':scope==='community'?'Mark all community notifications as read':'Mark all notifications in this community as read';
  return '<button type="button" class="ghost" data-mark-notifications-read="'+scope+'" aria-label="'+label+'"'+(!selection&&hasUnread&&!busy?'':' disabled')+'>'+(busy?'Marking as read…':'Mark all as read')+'</button>';
 };
 const heading='<div class="section-head"><h2>'+(communityId?'Community notifications':'Notifications')+'</h2>'+(communityId?markReadButton('local',local):'')+'</div>'+
  '<div class="wired-notification-selection" data-notification-selection>'+
  (selection?'<button type="button" class="ghost" data-notification-select>Cancel</button><button type="button" class="danger" data-notification-delete disabled>Delete selected</button>':
   '<button type="button" class="ghost" data-notification-select '+(selectable.size?'':'disabled')+'>Select</button>')+'</div>';
 const renderList=(items,empty)=>'<div class="notification-list">'+(items.length?items.map(n=>{
  const who=escapeHTML(n.actor?.username||"WIRED member"),isComment=n.notification_type==="profile_comment";
  const isChat=n.notification_type==="global_chat_request",isCommunity=!!n.isCommunity,isLeave=n.notification_type==="global_chat_leave"||(isCommunity&&n.notification_type==="community_chat"&&String(n.details||"").endsWith(" has left the chat."));
  const isAdoption=n.notification_type==="global_yokai_adoption",isReportResolved=n.notification_type==="report_resolved";
  const isDuel=n.notification_type==="global_duel",isFollow=n.notification_type==="new_follower";
  const duelSummary=n.details==="Duel invitation"?who+" invited you to a duel":who+" · "+escapeHTML(n.details||"Duel update");
  const communityIcon=n.communityIcon?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.communityIcon)+'" alt="">':'W';
  const detail=n.community_id?'<span class="notification-excerpt notification-community"><span class="notification-community-icon" aria-hidden="true">'+communityIcon+'</span><span>'+escapeHTML(n.communityName)+(n.details?' · '+escapeHTML(n.details):'')+'</span></span>':isComment&&n.comment?.body?'<span class="notification-excerpt">'+escapeHTML(n.comment.body)+'</span>':'';
  return '<div class="notification-item '+(n.read_at?'':'unread')+'"><button type="button" class="notification-open" data-notification-key="'+escapeHTML(notificationRowKey(n))+'" data-notification-id="'+escapeHTML(n.id)+'" data-notification-actor="'+escapeHTML(n.actor_id)+'" data-notification-type="'+escapeHTML(n.notification_type)+'" data-notification-comment="'+escapeHTML(n.profile_comment_id||'')+'" data-notification-community="'+escapeHTML(n.community_id||'')+'"><span class="notification-avatar wired-presence-avatar">'+(n.actor?.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.actor.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(n.actor_id)+'</span><span class="notification-copy">'+(isReportResolved?'<strong>Your report has been reviewed and resolved.</strong>':isAdoption?'<strong>'+escapeHTML(n.details||'Yokai adoption completed.')+'</strong>':isDuel?duelSummary:'<strong>'+who+'</strong> '+(isLeave?'has left the chat':isCommunity?({'community_chat':'sent a community chat message in ','community_reply':'replied to you in ','community_mention':'mentioned you in ','community_relationship':'sent a relationship update from ','community_moderation':'sent a moderation notice from ','event_created':'posted a new event in ','event_reminder':'has an upcoming event in ','community_broadcast':'broadcast an announcement in ','community_post':'posted in '}[n.notification_type]||'updated ')+escapeHTML(n.communityName):isChat?(n.community_id?'invited you to a chat in '+escapeHTML(n.communityName):'invited you to a global chat'):n.notification_type==="global_chat_message"?'sent you a global chat message':isComment?'commented on your profile':isFollow?'started following you':'sent you a notification'))+detail+'<time>'+escapeHTML(new Date(n.created_at).toLocaleString())+'</time></span><span class="notification-kind">'+(isReportResolved?'REPORT UPDATE':isAdoption?'YOKAI ADOPTION':isLeave?'CHAT DEPARTURE':isCommunity?({'community_chat':'CHAT','community_reply':'REPLY','community_mention':'MENTION','community_relationship':'RELATIONSHIP','community_moderation':'MODERATION','event_created':'NEW EVENT','event_reminder':'EVENT REMINDER','community_broadcast':'ANNOUNCEMENT','community_post':'COMMUNITY'}[n.notification_type]||'COMMUNITY'):isChat?'CHAT REQUEST':n.notification_type==="global_chat_message"?'CHAT MESSAGE':isComment?'COMMENT':isDuel?'DUEL':isFollow?'FOLLOW':'UPDATE')+'</span>'+(n.read_at?'':'<i class="notification-unread-dot"></i>')+'</button>'+(isChat&&n.request_status==='pending'?'<div class="chat-request-actions"><button type="button" class="primary" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="accepted">Accept</button><button type="button" class="ghost" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="declined">Decline</button></div>':isChat?'<span class="chat-request-status">'+escapeHTML(n.request_status||'closed')+'</span>':'')+'</div>';
 }).join(''):'<div class="empty">'+empty+'</div>')+'</div>';
 const isCommunityNotification=n=>Boolean(n.isCommunity||n.community_id);
 v.innerHTML=heading+(communityId ? renderList(rows,'No unread notifications in this community.')+olderButton('local',local) :
  '<div class="wired-notification-switch" role="group" aria-label="Notification categories"><button type="button" class="ghost" data-notification-section="global" aria-pressed="'+(mobileNotificationSection==="global")+'">Global</button><button type="button" class="ghost" data-notification-section="community" aria-pressed="'+(mobileNotificationSection==="community")+'">Community</button></div><div class="notification-columns" data-mobile-notification-section="'+mobileNotificationSection+'"><section aria-labelledby="global-notifications-heading"><div class="section-head"><h3 id="global-notifications-heading">Global Notifications</h3>'+markReadButton('global',pages?.global)+'</div>'+
  renderList(rows.filter(n=>!isCommunityNotification(n)),'No unread global notifications.')+olderButton('global',pages?.global)+'</section>'+
  '<section aria-labelledby="community-notifications-heading"><div class="section-head"><h3 id="community-notifications-heading">Community Notifications</h3>'+markReadButton('community',pages?.community)+'</div>'+
  renderList(rows.filter(isCommunityNotification),'No unread community notifications.')+olderButton('community',pages?.community)+'</section></div>');
 v.querySelectorAll("[data-notification-section]").forEach(button=>button.addEventListener("click",()=>{
  mobileNotificationSection=button.dataset.notificationSection;
  v.querySelector(".notification-columns").dataset.mobileNotificationSection=mobileNotificationSection;
  v.querySelectorAll("[data-notification-section]").forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
 }));
 v.querySelectorAll("[data-mark-notifications-read]").forEach(button=>button.addEventListener("click",()=>
  markNotificationsRead(button,button.dataset.markNotificationsRead,communityId,host)
 ));
 v.querySelectorAll("[data-older-notifications]").forEach(button=>button.addEventListener("click",()=>loadOlderNotifications(button,button.dataset.olderNotifications,communityId,host)));
 const rowsByKey=new Map(rows.map(row=>[notificationRowKey(row),row]));
 const selectButton=v.querySelector("[data-notification-select]");
 const deleteButton=v.querySelector("[data-notification-delete]");
 function updateSelection(){
  if(!selection)return;
  const count=selection.keys.size;
  selectButton.disabled=selection.busy;
  deleteButton.disabled=!count||selection.busy;
  deleteButton.textContent=selection.busy?"Deleting…":count?"Delete selected ("+count+")":"Delete selected";
 }
 selectButton.onclick=()=>{
  if(selection)notificationSelections.delete(host);
  else notificationSelections.set(host,{userId:state.user?.id,communityId,keys:new Set(),busy:false});
  renderNotifications(communityId,host);
  host.querySelector("[data-notification-select]")?.focus();
 };
 if(deleteButton)deleteButton.onclick=async()=>{
  if(selection.busy||!selection.keys.size)return;
  selection.busy=true;
  updateSelection();
  try{
   await deleteNotifications([...selection.keys].map(key=>selectable.get(key)),communityId,host);
  }finally{
   selection.busy=false;
   if(notificationSelections.get(host)===selection&&notificationViewIsCurrent(selection.userId,communityId,host)){
    if(!selection.keys.size)notificationSelections.delete(host);
    renderNotifications(communityId,host);
    host.querySelector("[data-notification-select]")?.focus();
   }
  }
 };
 updateSelection();
 v.querySelectorAll(".notification-open[data-notification-key]").forEach(button=>{
  const key=button.dataset.notificationKey,row=rowsByKey.get(key);
  if(!row)return;
  if(selection){
   if(!selectable.has(key)){button.disabled=true;return;}
   const marker=document.createElement("span");
   marker.className="wired-notification-check";
   marker.setAttribute("aria-hidden","true");
   button.prepend(marker);
   const paint=()=>{
    const selected=selection.keys.has(key);
    marker.textContent=selected?"☑":"☐";
    button.setAttribute("aria-pressed",String(selected));
   };
   paint();
   button.onclick=()=>{
    if(selection.busy)return;
    if(selection.keys.has(key))selection.keys.delete(key);
    else selection.keys.add(key);
    paint();
    updateSelection();
   };
   return;
  }
  button.onclick=()=>void openNotification(row);
  if(selectable.has(key))bindNotificationSwipe(button,async()=>{
   if(button.disabled)return;
   button.disabled=true;
   try{await deleteNotifications([row],communityId,host);}
   finally{button.disabled=false;}
  });
 });
 v.querySelectorAll("[data-chat-request]").forEach(b=>b.addEventListener("click",()=>respondToGlobalChatRequest(b.dataset.chatRequest,b.dataset.thread,b.dataset.status,b)));
}
function bindNotificationSwipe(button, remove){
 const row=button.parentElement;
 const action=document.createElement("button");
 action.type="button";
 action.className="danger notification-swipe-delete";
 action.textContent="Delete";
 action.setAttribute("aria-label","Delete notification");
 action.hidden=true;
 row.insertBefore(action,button);
 button.classList.add("notification-swipe");

 let gesture=null,open=false,suppressClick=false;
 const revealWidth=88;
 function setOpen(value){
  open=value;
  action.hidden=!value;
  row.classList.toggle("notification-delete-open",value);
  button.style.transform="";
 }
 action.onclick=remove;
 row.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&open){
   setOpen(false);
   button.focus();
  }
 });
 button.addEventListener("dragstart",event=>event.preventDefault());
 button.addEventListener("pointerdown",event=>{
  if(!event.isPrimary||event.button!==0||button.disabled)return;
  suppressClick=false;
  gesture={id:event.pointerId,x:event.clientX,y:event.clientY,dragging:false};
  button.setPointerCapture(event.pointerId);
 });
 button.addEventListener("pointermove",event=>{
  if(gesture?.id!==event.pointerId)return;
  const x=event.clientX-gesture.x,y=event.clientY-gesture.y;
  if(!gesture.dragging){
   if(Math.abs(y)>10&&Math.abs(y)>=Math.abs(x)){gesture=null;return;}
   if(Math.abs(x)<12||Math.abs(x)<=Math.abs(y))return;
   gesture.dragging=true;
   suppressClick=true;
  }
  action.hidden=!(open||x<0);
  const position=Math.max(-revealWidth,Math.min(0,(open?-revealWidth:0)+x));
  button.style.transform="translateX("+position+"px)";
 });
 const finish=event=>{
  if(gesture?.id!==event.pointerId)return;
  const distance=event.clientX-gesture.x;
  const completed=event.type==="pointerup"&&gesture.dragging;
  gesture=null;
  setOpen(completed&&distance<=-35?true:completed&&distance>=35?false:open);
 };
 for(const type of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(type,finish);
 button.addEventListener("click",event=>{
  if((suppressClick&&event.detail)||open){
   if(open&&!(suppressClick&&event.detail))setOpen(false);
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
}

function notificationViewIsCurrent(userId,communityId,host){
 return state.user?.id===userId&&host.isConnected&&
  (communityId?isCommunitySection(communityId,"notifications"):state.page==="notifications");
}

async function deleteNotifications(rows,communityId,host){
 const userId=state.user?.id;
 if(!userId||!rows.length)return;
 const stillViewing=()=>notificationViewIsCurrent(userId,communityId,host);
 const deleted=new Map();
 const failures=[];
 for(const source of ["global","community"]){
  const group=rows.filter(row=>Boolean(row.isCommunity)===(source==="community"));
  for(let offset=0;offset<group.length&&state.user?.id===userId;offset+=notificationPageSize){
   const batch=group.slice(offset,offset+notificationPageSize);
   try{
    const {data,error}=await sb.from(notificationSources[source].table).delete()
     .eq("recipient_id",userId).in("id",batch.map(row=>row.id)).select("id");
    if(error)throw error;
    const confirmed=new Set((data||[]).map(row=>row.id));
    for(const row of batch)if(confirmed.has(row.id))deleted.set(notificationRowKey(row),row);
   }catch(error){failures.push(error);}
  }
 }
 if(state.user?.id!==userId)return;
 if(deleted.size){
  // Prevent an earlier read from restoring a deleted row.
  notificationAppliedSequence=++notificationLoadSequence;
  const keep=row=>!deleted.has(notificationRowKey(row));
  state.notifications=state.notifications.filter(keep);
  for(const page of [notificationPages?.global,notificationPages?.community,notificationPages?.local]){
   if(page)page.rows=page.rows.filter(keep);
  }
  state.notificationUnread=Math.max(0,state.notificationUnread-[...deleted.values()].filter(row=>!row.read_at).length);
  updateNotificationBell();
  if(stillViewing())renderNotifications(communityId,host);
 }
 if(stillViewing()&&deleted.size!==rows.length){
  toast(deleted.size?"Some notifications could not be deleted.":"Could not delete the selected notifications."+
   (failures.length?" "+errorText(failures[0]):""));
 }
 try{
  await loadGlobalNotifications({preserveOlder:true});
  if(stillViewing())renderNotifications(communityId,host);
 }catch(error){
  if(stillViewing())toast("Could not refresh notifications: "+errorText(error));
 }
}

const pendingChatRequestResponses=new Set();

async function respondToGlobalChatRequest(notificationId,threadId,status,button){
 const userId=state.user?.id;
 if(!userId||!notificationId||!threadId||!['accepted','declined'].includes(status))return;
 const key=userId+':'+notificationId;
 if(pendingChatRequestResponses.has(key))return;
 const sourcePage=state.page;
 const sourceCommunity=state.activeCommunity?.id;
 const stillViewingRequest=()=>state.page===sourcePage&&state.activeCommunity?.id===sourceCommunity&&
  (sourcePage!=='community'||isCommunitySection(sourceCommunity,'notifications'));
 pendingChatRequestResponses.add(key);
 if(button){button.disabled=true;button.textContent=status==='accepted'?'Accepting…':'Declining…';}
 let confirmed=false;
 let refresh;
 try{
  const result=await api('/threads/'+encodeURIComponent(threadId)+'/request','POST',{notification_id:notificationId,status});
  confirmed=true;
  if(state.user?.id!==userId)return;
  const refreshNotifications=async()=>{
   try{
    await loadGlobalNotifications({preserveOlder:true});
    if(state.user?.id!==userId||!stillViewingRequest())return;
    if(sourcePage==='community')renderCommunityNotifications();
    else if(sourcePage==='notifications')renderNotifications();
   }catch(error){console.warn('Chat request notification refresh failed',error);}
  };
  refresh=refreshNotifications();
  toast(status==='accepted'?'You joined the chat.':'Chat request declined.');
  if(status==='accepted'&&stillViewingRequest()){
   state.deletedThreadIds?.delete(String(threadId));
   if(result.community_id)await openCommunity(result.community_id,'chats');
   else nav('chats',{loadChatInbox:false});
   const stillViewingChats=()=>state.user?.id===userId&&!state.activeThread&&
    (result.community_id?isCommunitySection(result.community_id,'chats'):state.page==='chats');
   if(!stillViewingChats())return;
   await loadThreads();
   if(!stillViewingChats())return;
   if(state.threads.some(thread=>thread.id===threadId))await openThread(threadId);
   else toast('You can open the accepted invitation from Chats when it appears.');
  }
 }catch(error){
  if(state.user?.id===userId)toast(confirmed?'Chat joined. Could not open the conversation: '+errorText(error):errorText(error));
 }finally{
  await refresh;
  pendingChatRequestResponses.delete(key);
  if(!confirmed&&button){button.disabled=false;button.textContent=status==='accepted'?'Accept':'Decline';}
 }
 return confirmed;
}

const pendingNotificationReads=new Set();
function notificationReadKey(userId,scope,communityId){
 return userId+":"+scope+":"+(communityId||"");
}

async function markNotificationsRead(button,scope,communityId,host){
 const userId=state.user?.id;
 const key=notificationReadKey(userId,scope,communityId);
 if(!userId||button.disabled||pendingNotificationReads.has(key))return;
 pendingNotificationReads.add(key);
 button.disabled=true;
 button.textContent="Marking as read…";
 const readAt=new Date().toISOString();
 const sources=scope==="global"?["global"]:["global","community"];
 try{
  const results=await Promise.allSettled(sources.map(async source=>{
   const query=sb.from(notificationSources[source].table).update({read_at:readAt})
    .eq("recipient_id",userId).is("read_at",null);
   const {error}=await filterNotificationScope(query,source,scope,communityId);
   if(error)throw error;
  }));
  if(state.user?.id!==userId)return;
  const failures=results.filter(result=>result.status==="rejected");
  if(failures.length){
   const message=failures.length===results.length?"Could not mark notifications as read":"Some notifications could not be marked as read";
   toast(message+": "+errorText(failures[0].reason));
  }
  try{await loadGlobalNotifications();}
  catch(error){
   if(state.user?.id===userId)toast("Could not refresh notifications: "+errorText(error));
  }
 }finally{
  pendingNotificationReads.delete(key);
  if(notificationViewIsCurrent(userId,communityId,host))renderNotifications(communityId,host);
 }
}
async function openNotification(row){
 const {id,actor_id:actorId,notification_type:type,profile_comment_id:commentId,community_id:communityId}=row;
 if(row?.request_status==='pending')return;
 if(row&&!row.read_at){const {error}=await sb.from(row.isCommunity?"community_notifications":"global_notifications").update({read_at:new Date().toISOString()}).eq("id",id);if(error){toast(errorText(error));return;}await loadGlobalNotifications();}
 if(communityId){
  if(type==='community_broadcast'&&row.post_id){
   await revealCommunityPost(communityId,row.post_id,'latest',state.user?.id);
   return;
  }
  await openCommunity(communityId,row?.thread_id?'chats':'latest');
  if(state.activeCommunity?.id!==communityId||!state.activeCommunityRole)return;
  if(type==="event_created"||type==="event_reminder"){
   const panel=$("communityEventsPanel");
   if(panel){panel.open=true;panel.scrollIntoView({block:"start"});}
  }else if(row?.thread_id){
   await loadThreads();
   if(state.page==='community'&&state.activeCommunity?.id===communityId)await openThread(row.thread_id);
  }else if(row?.post_id){
   document.querySelector('[data-community-post="'+CSS.escape(String(row.post_id))+'"]')?.scrollIntoView({block:'center'});
  }
  return;
 }
 if(type==="report_resolved"){if(state.page==="notifications")renderNotifications();openMySubmittedReports();return;}
 if(type==="global_yokai_adoption"){if(state.page==="notifications")renderNotifications();return;}
 if(type==="global_chat_message"&&row?.thread_id){nav("chats",{loadChatInbox:false});await loadThreads();if(state.threads.some(t=>String(t.id)===String(row.thread_id)))await openThread(row.thread_id);return;}
 if(type==="profile_comment"&&commentId){
  state.page="profile";await Promise.all([loadProfile(),loadProfileSocial(),loadRelationshipData()]).catch(()=>{});render();
  setTimeout(()=>document.getElementById("profile-comment-"+commentId)?.scrollIntoView({behavior:"smooth",block:"center"}),120);
 }else await openMemberProfile(actorId);
}

function showRelationshipEndedPopup(row){
 if(!state.user||!row||row.status!=="ended"||!row.ended_by||row.ended_by===state.user.id||![row.requester_id,row.recipient_id].includes(state.user.id))return;
 const key="wired-relationship-end-ack:"+state.user.id+":"+row.id;
 try{if(localStorage.getItem(key))return;}catch(e){}
 if(state.relationshipEndPopup?.id===row.id)return;
 state.relationshipEndPopup={id:row.id,key};
 const messages=["You've been dumped. 💔","Your subscription to this relationship has expired.","BREAKING NEWS: You've been dumped. Please remain calm."];
 const message=messages[Math.floor(Math.random()*messages.length)];
 document.getElementById("relationshipEndOverlay")?.remove();
 document.body.insertAdjacentHTML("beforeend",'<div class="relationship-end-overlay" id="relationshipEndOverlay"><section class="relationship-end-dialog" role="alertdialog" aria-modal="true" aria-labelledby="relationshipEndTitle" aria-describedby="relationshipEndMessage"><div class="relationship-end-icon" aria-hidden="true">💔</div><p class="relationship-end-kicker">WIRED RELATIONSHIP UPDATE</p><h2 id="relationshipEndTitle">Relationship Ended</h2><p id="relationshipEndMessage">'+escapeHTML(message)+'</p><button type="button" class="primary" id="relationshipEndAccept">Accept</button></section></div>');
 document.getElementById("relationshipEndAccept")?.addEventListener("click",()=>{
  try{localStorage.setItem(key,new Date().toISOString());}catch(e){}
  state.relationshipEndPopup=null;
  document.getElementById("relationshipEndOverlay")?.remove();
 });
}
async function showCommunityRelationshipEndedPopup(row){
 if(!state.user||row?.status!=='ended'||!row.ended_by||row.ended_by===state.user.id||![row.requester_id,row.recipient_id].includes(state.user.id))return;
 const key='wired-community-relationship-end-ack:'+state.user.id+':'+row.id;
 try{if(localStorage.getItem(key))return;}catch(e){}
 if(state.relationshipEndPopup?.id===row.id)return;
 const {data:community,error}=await sb.from('communities').select('name').eq('id',row.community_id).maybeSingle();
 if(error){console.warn('Community relationship popup lookup failed',error);return;}
 const communityName=community?.name||'Unknown community';
 state.relationshipEndPopup={id:row.id,key};
 const messages=["You've been dumped. 💔","Your subscription to this relationship has expired.","BREAKING NEWS: You've been dumped. Please remain calm."];
 const message=messages[Math.floor(Math.random()*messages.length)];
 document.getElementById('relationshipEndOverlay')?.remove();
 document.body.insertAdjacentHTML('beforeend','<div class="relationship-end-overlay" id="relationshipEndOverlay"><section class="relationship-end-dialog" role="alertdialog" aria-modal="true" aria-labelledby="relationshipEndTitle" aria-describedby="relationshipEndMessage"><div class="relationship-end-icon" aria-hidden="true">💔</div><p class="relationship-end-kicker">WIRED COMMUNITY RELATIONSHIP UPDATE</p><h2 id="relationshipEndTitle">Relationship Ended</h2><p class="hint">Community: '+escapeHTML(communityName)+'</p><p id="relationshipEndMessage">'+escapeHTML(message)+'</p><button type="button" class="primary" id="relationshipEndAccept">Accept</button></section></div>');
 document.getElementById('relationshipEndAccept')?.addEventListener('click',()=>{
  try{localStorage.setItem(key,new Date().toISOString());}catch(e){}
  state.relationshipEndPopup=null;document.getElementById('relationshipEndOverlay')?.remove();
 });
}
async function checkCommunityRelationshipEnds(){
 if(!state.user)return;
 const uid=state.user.id;
 const {data,error}=await sb.from('community_relationships').select('id,community_id,requester_id,recipient_id,status,ended_by,updated_at').eq('status','ended').or('requester_id.eq.'+uid+',recipient_id.eq.'+uid).order('updated_at',{ascending:false}).limit(15);
 if(error){console.warn('Community breakup lookup failed',error);return;}
 for(const row of data||[]){
  if(row.ended_by===uid)continue;
  const key='wired-community-relationship-end-ack:'+uid+':'+row.id;
  try{if(localStorage.getItem(key))continue;}catch(e){}
  await showCommunityRelationshipEndedPopup(row);break;
 }
}
function subscribeCommunityRelationshipEnds(){
 if(state.communityRelationshipEndChannel){sb.removeChannel(state.communityRelationshipEndChannel);state.communityRelationshipEndChannel=null;}
 if(!state.user)return;
 state.communityRelationshipEndChannel=sb.channel('community-relationship-ends-'+state.user.id)
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'community_relationships'},payload=>{
   const row=payload.new;
   if(row?.status==='ended')showCommunityRelationshipEndedPopup(row).catch(e=>console.warn(e));
  }).subscribe();
 checkCommunityRelationshipEnds().catch(e=>console.warn(e));
}
function subscribeRelationshipEnds(){
 if(state.relationshipEndChannel){sb.removeChannel(state.relationshipEndChannel);state.relationshipEndChannel=null;}
 if(!state.user)return;
 state.relationshipEndChannel=sb.channel("relationship-ends-"+state.user.id)
  .on("postgres_changes",{event:"UPDATE",schema:"public",table:"relationship_requests"},payload=>{
   const row=payload.new;
   if(row?.status==="ended"&&row.ended_by&&row.ended_by!==state.user?.id&&[row.requester_id,row.recipient_id].includes(state.user?.id))showRelationshipEndedPopup(row);
  }).subscribe();
}
async function loadRelationshipData(){
 if(!state.user){state.relationshipRequests=[];state.activeRelationship=null;return;}
 const q=await sb.from("relationship_requests").select("id,requester_id,recipient_id,status,ended_by,created_at,updated_at").or("requester_id.eq."+state.user.id+",recipient_id.eq."+state.user.id).order("created_at",{ascending:false});
 if(q.error)throw q.error;const rows=q.data||[],ids=[...new Set(rows.map(r=>r.requester_id===state.user.id?r.recipient_id:r.requester_id))];
 const p=ids.length?await sb.from("profiles").select("id,username,avatar_url").in("id",ids):{data:[],error:null};if(p.error)throw p.error;
 const byId=new Map((p.data||[]).map(x=>[x.id,x]));state.relationshipRequests=rows.map(r=>({...r,person:byId.get(r.requester_id===state.user.id?r.recipient_id:r.requester_id)}));
 state.activeRelationship=state.relationshipRequests.find(r=>r.status==="accepted")||null;
 const ended=state.relationshipRequests.find(r=>r.status==="ended"&&r.ended_by&&r.ended_by!==state.user.id);if(ended)showRelationshipEndedPopup(ended);
}
async function requestRelationship(id){try{
 await loadRelationshipData();
 if(state.activeRelationship)throw new Error("End your current relationship first.");
 const f=await sb.from("friend_requests").select("id").eq("status","accepted").or("and(sender_id.eq."+state.user.id+",recipient_id.eq."+id+"),and(sender_id.eq."+id+",recipient_id.eq."+state.user.id+")").limit(1).maybeSingle();
 if(f.error)throw f.error;if(!f.data)throw new Error("You must be friends first.");
 const q=await sb.from("relationship_requests").insert({requester_id:state.user.id,recipient_id:id,status:"pending"});if(q.error)throw q.error;
 toast("Relationship request sent.");await openMemberProfile(id);
}catch(e){toast(errorText(e));}}
async function relationshipAction(id,status){try{
 const q=await sb.from("relationship_requests").update({status:status,ended_by:status==="ended"?state.user.id:null,updated_at:new Date().toISOString()}).eq("id",id);if(q.error)throw q.error;
 toast(status==="accepted"?"Relationship confirmed on both profiles.":"Relationship status updated.");
 if(status==="ended"){const ended=await sb.from("relationship_requests").select("id,requester_id,recipient_id,status,ended_by").eq("id",id).maybeSingle();if(!ended.error)showRelationshipEndedPopup(ended.data);}
 if(state.page==="member-profile"&&state.viewingProfile)await openMemberProfile(state.viewingProfile.id);else{await loadRelationshipData();render();}
}catch(e){toast(errorText(e));}}
function myRelationshipMarkup(){
 const rows=state.relationshipRequests||[];
 const incoming=rows.filter(r=>r.status==="pending"&&r.recipient_id===state.user.id);
 const outgoing=rows.filter(r=>r.status==="pending"&&r.requester_id===state.user.id);
 if(!incoming.length&&!outgoing.length)return "";
 let h='<section class="profile-relationship"><h2>Relationship Requests</h2>';
 if(incoming.length)h+='<h3>Incoming Requests</h3>'+incoming.map(r=>'<div class="relationship-request"><span>'+escapeHTML(r.person?.username||"WIRED member")+'</span><button class="primary" data-rel-accept="'+r.id+'">Accept</button><button class="ghost" data-rel-decline="'+r.id+'">Decline</button></div>').join("");
 if(outgoing.length)h+='<h3>Sent Requests</h3>'+outgoing.map(r=>'<div class="relationship-request"><span>'+escapeHTML(r.person?.username||"WIRED member")+'</span><button class="ghost" data-rel-cancel="'+r.id+'">Cancel</button></div>').join("");
 return h+'</section>';
}
function relationshipSubtitleMarkup(r, own=false){
 if(!r||r.status!=="accepted")return "";
 const partner=r.person?.username||(own?"WIRED member":"WIRED member");
 const partnerId=r.person?.id;
 const avatarUrl=r.person?.avatar_url;
 const avatar=avatarUrl?'<img src="'+escapeHTML(avatarUrl)+'" alt="'+escapeHTML(partner)+' avatar" style="width:100%;height:100%;object-fit:cover;border-radius:50%">':'<span aria-hidden="true">'+escapeHTML(partner.slice(0,1).toUpperCase())+'</span>';
 const portrait='<span class="relationship-partner-avatar wired-presence-avatar" style="display:inline-flex;flex:none;width:30px;height:30px;border-radius:50%;overflow:hidden;align-items:center;justify-content:center;background:#000;border:1px solid var(--section-neon,#51f4ff);color:#fff;vertical-align:middle">'+avatar+accountPresenceMarkup(partnerId)+'</span>';
 const partnerLink=partnerId?'<button type="button" class="profile-relationship-partner-link" data-relationship-partner="'+escapeHTML(partnerId)+'" style="display:inline-flex;align-items:center;gap:8px;vertical-align:middle">'+portrait+'<span>'+escapeHTML(partner)+'</span></button>':portrait+' '+escapeHTML(partner);
 return '<div class="profile-relationship-subtitle-row"><p class="profile-relationship-subtitle">In a relationship with '+partnerLink+'</p>'+(own?'<button type="button" class="ghost small" id="relationshipEndOwnBtn">End Relationship</button>':'')+'</div>';
}
function relationshipMarkup(p){
 const r=p.relationshipRequest;
 if(r?.status==="accepted")return "";
 if(r&&r.status==="pending"&&r.recipient_id===state.user.id)return '<section class="profile-relationship"><h3>Relationship Request</h3><button class="primary" id="relationshipAcceptBtn">Accept</button><button class="ghost" id="relationshipDeclineBtn">Decline</button></section>';
 if(r&&r.status==="pending")return '<section class="profile-relationship"><h3>Relationship Request Sent</h3><button class="ghost" id="relationshipCancelBtn">Cancel</button></section>';
 return "";
}
async function loadProfileGallery(){
 if(!state.user){state.profileImages=[];return;}
 const {data,error}=await sb.from("profile_images").select("id,user_id,image_url,storage_path,created_at").eq("user_id",state.user.id).order("created_at",{ascending:false});
 if(error)throw error;state.profileImages=data||[];
}
async function loadProfileSocial(){
 if(!state.user){state.profileSocial={following:[],followers:[],friends:[]};return;}
 const [followingResult,followersResult,friendsResult]=await Promise.all([
  sb.from("profile_follows").select("following_id").eq("follower_id",state.user.id),
  sb.from("profile_follows").select("follower_id").eq("following_id",state.user.id),
  sb.from("friend_requests").select("sender_id,recipient_id").eq("status","accepted").or("sender_id.eq."+state.user.id+",recipient_id.eq."+state.user.id)
 ]);
 if(followingResult.error)throw followingResult.error;
 if(followersResult.error)throw followersResult.error;
 if(friendsResult.error)throw friendsResult.error;
 const followingIds=(followingResult.data||[]).map(x=>x.following_id);
 const followerIds=(followersResult.data||[]).map(x=>x.follower_id);
 const friendIds=followingIds.filter(id=>followerIds.includes(id));
 const ids=[...new Set([...followingIds,...followerIds,...friendIds])];
 const {data:profiles,error}=ids.length?await sb.from("profiles").select("id,username,avatar_url").in("id",ids):{data:[],error:null};
 if(error)throw error;
 const byId=new Map((profiles||[]).map(p=>[p.id,p]));
 state.profileSocial={
  following:followingIds.map(id=>byId.get(id)).filter(Boolean),
  followers:followerIds.map(id=>byId.get(id)).filter(Boolean),
  friends:[...new Set(friendIds)].map(id=>byId.get(id)).filter(Boolean)
 };
}
function profileSocialMarkup(){
 const social=state.profileSocial||{following:[],followers:[],friends:[]};
 const tabs=[["following","Following"],["followers","Followers"],["friends","Friends"]];
 return '<section class="profile-social-section" aria-label="Social connections"><div class="profile-social-counts">'+tabs.map(([key,label])=>'<button type="button" class="profile-social-count" data-social-open="'+key+'"><strong>'+social[key].length+'</strong><span>'+label+'</span><small>View list →</small></button>').join("")+'</div></section>';
}
const PROFILE_PAGES={
 "profile-menu":"Profile menu",
 "profile-edit":"Edit Profile",
 "profile-communities":"Community profiles",
 "profile-account":"Account",
 "profile-settings":"Settings",
 "profile-points":"Point stash",
 "profile-saved":"Saved Posts",
 "profile-blocked":"Blocked Users"
};
function openProfilePage(page){
 nav(page);
 window.scrollTo({top:0,behavior:"instant"});
}
const INBOUND_CHAT_OPTIONS=[
 ["everyone","Everyone"],
 ["following","Members I’m Following"],
 ["disabled","Disabled"]
];

async function mountOnlineVisibilitySetting(host){
 const owner=state.user?.id;
 if(!owner)return;
 const form=document.createElement('form');
 form.className='settings-form';
 form.innerHTML='<label class="field">Online visibility<select name="visibility" disabled><option value="visible">Show online status</option><option value="hidden">Hide online status</option></select></label><p class="hint">Hiding your status shows your account as offline and removes you from community online lists and automatic online duel matching.</p><button type="submit" class="primary" disabled>Save visibility</button><p role="status" class="hint">Loading online visibility…</p>';
 host.append(form);
 const select=form.elements.visibility,save=form.querySelector('button'),status=form.querySelector('[role="status"]');
 const current=()=>form.isConnected&&state.user?.id===owner;
 async function update(visible){
  select.disabled=save.disabled=true;
  status.textContent=visible===undefined?'Loading online visibility…':'Saving online visibility…';
  let ready=visible!==undefined;
  try{
   const {data,error}=await sb.rpc('my_online_visibility',visible===undefined?{}:{p_visible:visible});
   if(error)throw error;
   if(!current())return;
   if(visible!==undefined)queueAccountPresenceRefresh();
   select.value=data?'visible':'hidden';
   status.textContent=visible===undefined?'':data?'Online status is visible.':'Online status is hidden.';
   ready=true;
  }catch(error){
   if(current())status.textContent=errorText(error)+(visible===undefined?' Reopen Settings to try again.':'');
  }finally{
   if(current())select.disabled=save.disabled=!ready;
  }
 }
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(current()&&!save.disabled)void update(select.value==='visible');
 });
 await update();
}

async function mountInboundChatSettings(host,communityId=null){
 const userId=state.user.id;
 const form=document.createElement("form");
 form.className="settings-form";
 form.innerHTML=`<label class="field">Allow Inbound Chat Requests
  <select name="permission" required disabled>
   <option value="" disabled selected>Choose who can send requests</option>
   ${INBOUND_CHAT_OPTIONS.map(([value,label])=>`<option value="${value}">${label}</option>`).join("")}
  </select></label>
  <button type="submit" class="primary" disabled>Save chat request setting</button>
  <p class="hint" role="status">Loading chat request setting…</p>`;
 host.append(form);
 const select=form.elements.permission,save=form.querySelector("button"),status=form.querySelector('[role="status"]');
 const isCurrent=()=>form.isConnected&&state.user?.id===userId;
 try{
  const query=sb.from("inbound_chat_settings").select("permission").eq("user_id",userId);
  const {data,error}=await (communityId?query.eq("community_id",communityId):query.is("community_id",null)).maybeSingle();
  if(error)throw error;
  if(!isCurrent())return;
  select.value=data?.permission||"everyone";
  status.textContent=data?"":"Everyone can send chat requests until you change this setting.";
  select.disabled=false;
 }catch(error){
  if(isCurrent())status.textContent=errorText(error);
  return;
 }
 select.onchange=()=>{save.disabled=false;status.textContent="";};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!isCurrent()||save.disabled)return;
  select.disabled=true;
  save.disabled=true;
  status.textContent="Saving…";
  try{
   const {error}=await sb.from("inbound_chat_settings").upsert({
    user_id:userId,community_id:communityId,permission:select.value
   },{onConflict:"user_id,community_id"});
   if(error)throw error;
   if(isCurrent())status.textContent="Chat request setting saved.";
  }catch(error){
   if(isCurrent()){status.textContent=errorText(error);save.disabled=false;}
  }finally{
   if(isCurrent())select.disabled=false;
  }
 };
}

function bindInboundChatSettings(details,communityId){
 details.addEventListener("toggle",()=>{
  if(details.open&&!details.querySelector("form"))void mountInboundChatSettings(details,communityId);
 });
}

async function mountCommunityChatSettings(host){
 const userId=state.user.id;
 const section=document.createElement("section");
 section.innerHTML='<h3>Communities</h3><p class="hint" role="status">Loading communities…</p>';
 host.append(section);
 const status=section.querySelector("p");
 try{
  const {items}=await api("/communities");
  if(!section.isConnected||state.user?.id!==userId)return;
  const communities=(items||[]).filter(c=>!c.is_banned&&(c.joined||c.owner_id===userId||c.role))
   .sort((a,b)=>(a.name||"").localeCompare(b.name||""));
  if(!communities.length){status.textContent="Join a community to set its chat request preferences.";return;}
  status.remove();
  for(const community of communities){
   const details=document.createElement("details");
   details.className="card";
   const summary=document.createElement("summary");
   const identity=document.createElement("span");
   identity.style.cssText="display:inline-flex;align-items:center;gap:10px;vertical-align:middle;max-width:90%";
   const icon=document.createElement("span");
   icon.style.cssText="width:40px;height:40px;flex:none;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#000";
   icon.setAttribute("aria-hidden","true");
   icon.textContent=(community.name||"W").slice(0,1).toUpperCase();
   if(community.icon_url||community.cover_url){
    const img=document.createElement("img");
    img.alt="";img.loading="lazy";img.decoding="async";
    img.style.cssText="width:100%;height:100%;object-fit:cover";
    img.onerror=()=>img.remove();
    img.src=community.icon_url||community.cover_url;
    icon.append(img);
    img.onload=()=>{for(const node of [...icon.childNodes])if(node!==img)node.remove();};
   }
   const name=document.createElement("span");
   name.textContent=community.name;
   identity.append(icon,name);
   summary.append(identity);
   details.append(summary);
   section.append(details);
   bindInboundChatSettings(details,community.id);
  }
 }catch(error){
  if(section.isConnected)status.textContent=errorText(error);
 }
}

function profileAccountForms(){
 return `<form id="usernameForm" class="settings-form"><label class="field">Username<input id="settingsUsername" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" value="${escapeHTML(state.profile?.username||"")}" autocomplete="username"></label><button class="primary">Save username</button></form><form id="emailForm" class="settings-form"><label class="field">Email address<input id="settingsEmail" type="email" required value="${escapeHTML(state.user.email||"")}" autocomplete="email"></label><button class="primary">Update email</button><p class="hint">Supabase will send a confirmation email before the new address takes effect.</p></form><form id="passwordForm" class="settings-form"><label class="field">New password<input id="settingsPassword" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></label><label class="field">Confirm new password<input id="settingsPasswordConfirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Re-enter new password"></label><button class="primary">Change password</button></form><p class="status" id="settingsStatus" aria-live="polite"></p>`;
}
function profilePageRow(label,detail=""){
 return `<span><strong>${escapeHTML(label)}</strong>${detail?`<small>${escapeHTML(detail)}</small>`:""}</span><span class="wired-profile-chevron" aria-hidden="true">›</span>`;
}
function profilePageAvatar(url,userId){
 return `<span class="profile-social-avatar${userId?' wired-presence-avatar':''}">${url?`<img loading="lazy" decoding="async" src="${escapeHTML(url)}" alt="">`:"W"}${accountPresenceMarkup(userId)}</span>`;
}
async function renderLinkedCommunities(host,profileId,editing=false,preview=false){
 try{
  const {data:links,error}=await sb.from("profile_linked_communities").select("community_id").eq("profile_id",profileId);if(error)throw error;
  const selected=new Set((links||[]).map(x=>x.community_id));
  let query=sb.from("communities").select(editing?"id,name,cover_url":"id,name,cover_url,icon_url").eq("visibility","public").eq("discoverable",true).order("name");
  if(editing){
   const [memberships,owned]=await Promise.all([sb.from("community_members").select("community_id,banned,banned_until").eq("user_id",profileId),sb.from("communities").select("id").eq("owner_id",profileId).eq("visibility","public").eq("discoverable",true)]);
   if(memberships.error)throw memberships.error;if(owned.error)throw owned.error;
   const eligible=[...new Set([...(memberships.data||[]).filter(m=>!m.banned&&(!m.banned_until||new Date(m.banned_until)<=new Date())).map(m=>m.community_id),...(owned.data||[]).map(c=>c.id)])];
   if(!eligible.length){if(host.isConnected)host.textContent="Join a public community to link it here.";return;}
   query=query.in("id",eligible);
  }
  if(!editing){if(!selected.size){if(host.isConnected)host.remove();return;}query=query.in("id",[...selected]);}
  const {data:items,error:err}=await query;if(err)throw err;if(!host.isConnected)return;
  host.replaceChildren();
  if(!items?.length){if(!editing){host.remove();return;}host.textContent="No eligible public communities to link.";return;}
  const title=document.createElement("h3");title.textContent="Linked Communities";host.append(title);
  if(!editing){
   const track=document.createElement("div");
   track.className="wired-linked-community-track";
   for(const community of items){
    const card=document.createElement("button");
    card.type="button";
    card.className="wired-linked-community-card";
    card.title=community.name;
    const artwork=community.cover_url||community.icon_url;
    if(artwork){
     const image=document.createElement("img");
     image.src=artwork;
     image.alt="";
     image.loading="lazy";
     card.append(image);
    }
    const name=document.createElement("span");
    name.textContent=community.name;
    card.append(name);
    if(preview)card.disabled=true;
    else card.onclick=()=>openCommunity(community.id,"overview");
    track.append(card);
   }
   host.append(track);
   return;
  }
  async function updateLink(communityId,link){
   if(state.user?.id!==profileId)return;
   const controls=[...host.querySelectorAll("button:enabled, select:enabled")];
   for(const control of controls)control.disabled=true;
   try{
    const table=sb.from("profile_linked_communities");
    const result=link
     ?await table.insert({profile_id:profileId,community_id:communityId})
     :await table.delete().eq("profile_id",profileId).eq("community_id",communityId);
    if(result.error)throw result.error;
    await renderLinkedCommunities(host,profileId,true);
   }catch(error){toast(errorText(error));}
   finally{for(const control of controls)control.disabled=false;}
  }
  const linked=items.filter(community=>selected.has(community.id));
  for(const community of linked){
   const row=document.createElement("div");
   row.className="wired-profile-row";
   const name=document.createElement("button");
   name.type="button";
   name.className="ghost";
   name.textContent=community.name;
   name.onclick=()=>openCommunity(community.id,"overview");
   const unlink=document.createElement("button");
   unlink.type="button";
   unlink.className="ghost";
   unlink.textContent="Unlink";
   unlink.setAttribute("aria-label","Unlink "+community.name);
   unlink.onclick=()=>void updateLink(community.id,false);
   row.append(name,unlink);
   host.append(row);
  }
  const available=items.filter(community=>!selected.has(community.id));
  if(!available.length)return;
  const picker=document.createElement("div");
  picker.className="settings-form";
  const label=document.createElement("label");
  label.className="field";
  label.textContent="Add a linked community";
  const select=document.createElement("select");
  select.append(new Option("Choose a community",""));
  for(const community of available)select.append(new Option(community.name,community.id));
  label.append(select);
  const link=document.createElement("button");
  link.type="button";
  link.className="ghost";
  link.textContent="Link";
  link.disabled=true;
  select.onchange=()=>{link.disabled=!select.value;};
  link.onclick=()=>{if(select.value)void updateLink(select.value,true);};
  picker.append(label,link);
  host.append(picker);
 }catch(e){if(host.isConnected)host.textContent="Unable to load linked communities.";}
}
function mountLinkedCommunities(root,profileId,editing=false,preview=false){
 const host=document.createElement("section");
 host.className=editing?"card wired-profile-rows":"wired-linked-communities";
 host.setAttribute("aria-label","Linked communities");
 host.textContent="Loading linked communities…";
 const before=editing?null:root.querySelector('.profile-yokai-card')||root.querySelector('.profile-about');
 if(before)before.before(host);else root.append(host);
 void renderLinkedCommunities(host,profileId,editing,preview);
}
function renderProfilePage(view){
 if(!state.user){nav("home");return;}
 const page=state.page;
 if(view.firstElementChild?.dataset.profilePage===page && page!=="profile-edit")return;
 const back=["profile-menu","profile-edit"].includes(page)?"My profile":"Profile menu";
 view.innerHTML=`<section class="wired-profile-page" data-profile-page="${page}"><div class="section-head wired-profile-heading"><button type="button" class="ghost" id="profilePageBack" aria-label="Back to ${back}">←</button><h2>${PROFILE_PAGES[page]}</h2></div><div id="profilePageBody" class="card"></div></section>`;
 const body=view.querySelector("#profilePageBody");
 view.querySelector("#profilePageBack").onclick=()=>openProfilePage(["profile-menu","profile-edit"].includes(page)?"profile":"profile-menu");
 if(page==="profile-menu"){
  const items=["profile-communities","profile-saved","profile-settings","profile-account","profile-points","store","profile-blocked"];
  body.classList.add("wired-profile-rows");
  for(const target of items){
   const button=document.createElement("button");
   button.type="button";
   button.className="wired-profile-row";
   button.innerHTML=profilePageRow(PROFILE_PAGES[target]||"Store");
   button.onclick=()=>openProfilePage(target);
   body.appendChild(button);
  }
  if(wiredStaffAccess){
   const button=document.createElement("button");
   button.type="button";
   button.className="wired-profile-row";
   button.innerHTML=profilePageRow("Moderation Dashboard");
   button.onclick=()=>openMemberProfileReports();
   body.append(button);
  }
 }else if(page==="profile-edit"){
  body.innerHTML=`<div class="profile-person">${profilePortraitMarkup(state.profile?.avatar_url,state.profile?.equipped_frame_item_id,"Your profile photo",state.user?.id)}</div><div class="profile-upload-row"><label class="profile-upload">Change profile photo<input id="wiredAvatarUpload" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label></div><form id="usernameForm" class="settings-form"><label class="field">Username<input id="settingsUsername" required minlength="3" maxlength="20" value="${escapeHTML(state.profile?.username||"")}"></label><button class="primary">Save username</button></form><form id="bioForm" class="profile-bio-form"><label class="field">Edit Bio<textarea id="profileBio" maxlength="1000" rows="4">${escapeHTML(state.profile?.bio||"")}</textarea></label><button class="primary" type="submit">Save biography</button></form><p id="settingsStatus" role="status"></p>`;
  const privacy=document.createElement("form");privacy.className="settings-form";
  privacy.innerHTML='<label class="field">Comment Permission<select name="permission"><option value="everyone">Everyone</option><option value="friends">Friends Only</option><option value="nobody">Nobody</option></select></label><button type="submit" class="primary">Save comment permission</button>';
  privacy.elements.permission.value=state.profile?.comment_permission||"everyone";
  privacy.onsubmit=async e=>{e.preventDefault();const userId=state.user?.id;if(!userId)return;const button=privacy.querySelector("button");button.disabled=true;try{const {data,error}=await sb.from("profiles").update({comment_permission:privacy.elements.permission.value}).eq("id",userId).select("comment_permission").single();if(error)throw error;if(state.user?.id===userId){state.profile.comment_permission=data.comment_permission;toast("Comment permission saved.");}}catch(err){toast(errorText(err));}finally{button.disabled=false;}};
  body.append(privacy);
  mountLinkedCommunities(body,state.user.id,true);
  const identity=document.createElement("form");
  identity.className="settings-form";
  identity.innerHTML=`<label class="field">Display Name<input name="display" maxlength="20" value="${escapeHTML(state.profile?.display_name||state.profile?.username||"")}"></label><details style="grid-column:1 / -1;min-width:0"><summary style="cursor:pointer;padding:8px 0">Nickname Color</summary><label class="field">Choose color<input name="color" type="color" value="${/^#[0-9a-f]{6}$/i.test(state.profile?.nickname_color||"")?state.profile.nickname_color:"#ffffff"}"></label><label><input name="defaultColor" type="checkbox" ${state.profile?.nickname_color?"":"checked"}> Use default nickname color</label></details><div style="grid-column:1 / -1;display:flex;justify-content:flex-end;padding-top:8px"><button class="primary" type="submit" style="max-width:100%;margin-left:auto">Save appearance</button></div>`;
  body.prepend(identity);
  identity.elements.color.addEventListener("input",()=>{identity.elements.defaultColor.checked=false;});
  identity.elements.color.addEventListener("change",()=>{identity.elements.defaultColor.checked=false;});
  identity.onsubmit=async e=>{
   e.preventDefault();const userId=state.user?.id;if(!userId)return;
   const values=new FormData(identity);
   const display_name=String(values.get("display")||"").trim()||null;
   const nickname_color=values.has("defaultColor")?null:String(values.get("color"));
   const button=identity.querySelector("button");button.disabled=true;
   try{const {data,error}=await sb.from("profiles").update({display_name,nickname_color}).eq("id",userId).select("display_name,nickname_color").single();if(error)throw error;if(state.user?.id!==userId)return;Object.assign(state.profile,data);toast("Profile appearance saved.");if(state.page==="profile-edit")render();}catch(err){toast(errorText(err));}finally{button.disabled=false;}
  };
  const cosmetics=document.createElement("section");
  cosmetics.className="wired-profile-rows";
  cosmetics.innerHTML='<h3>Profile Cosmetics</h3><button type="button" class="ghost" data-global-aesthetic>Add Profile Aesthetic</button><button type="button" class="ghost" id="profileCosmeticStore">Browse cosmetics</button>';
  cosmetics.querySelector('[data-global-aesthetic]').onclick=()=>openProfileAesthetic();
  body.prepend(cosmetics);
  const banner=document.createElement("section");
  banner.innerHTML='<div id="globalBannerPreview">'+
   globalProfileBannerMarkup(state.profile?.cover_url)+'</div><div class="profile-upload-row">'+
   '<button type="button" class="profile-upload" id="globalBannerPicker">'+
   (state.profile?.cover_url?"Change banner image":"Upload banner image")+'</button>'+
   '<button type="button" class="ghost" id="globalBannerRemove"'+
   (state.profile?.cover_url?"":" hidden")+'>Remove profile banner</button>'+
   '<input id="wiredCoverUpload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden></div>'+
   '<p class="hint">JPG, PNG, WebP or GIF, up to 10 MB. An equipped banner cosmetic displays over your uploaded image.</p>';
  banner.querySelector("#globalBannerPicker").onclick=()=>banner.querySelector("#wiredCoverUpload").click();
  banner.querySelector("#globalBannerRemove").onclick=()=>removeGlobalProfileBanner(banner);
  cosmetics.querySelector("#profileCosmeticStore").onclick=()=>nav("store",{storeSection:"profile"});
  cosmetics.append(banner);
  body.querySelector("#usernameForm").onsubmit=saveUsername;
  body.querySelector("#bioForm").onsubmit=saveBiography;
  mountProfileMusicEditor(body,state.user.id);
  mountProfileMediaEditor(body,state.user.id,"video");
   mountProfileMediaEditor(body,state.user.id);
  body.querySelector("#wiredAvatarUpload").onchange=e=>uploadProfileImage(e,"avatar");
  body.querySelector("#wiredCoverUpload").onchange=e=>uploadProfileImage(e,"cover");
 }else if(page==="profile-settings"){
  mountWiredAppAudioSetting(body);
  void mountOnlineVisibilitySetting(body);
  void mountInboundChatSettings(body);
  void mountCommunityChatSettings(body);
 }else if(page==="profile-account"){
  body.innerHTML=profileAccountForms()+'<button class="ghost" id="accountLogoutBtn" type="button">Log Out</button>';
  body.querySelector("#accountLogoutBtn").onclick=()=>{if(state.user)void logout().catch(error=>toast(errorText(error)));};
  body.querySelector("#usernameForm").onsubmit=saveUsername;
  body.querySelector("#emailForm").onsubmit=saveEmail;
  body.querySelector("#passwordForm").onsubmit=savePassword;
 }else if(page==="profile-saved"){
  void loadSavedProfilePosts(body,state.user.id);
 }else if(page==="profile-points"){
  const activity=document.createElement('p');
  activity.className='wired-points-current';
  activity.textContent='Loading activity XP…';
  const history=document.createElement('div');
  body.append(activity,history);
  void openPointsHistory(history);
  void sb.rpc('wired_my_activity_xp').then(({data,error})=>{
   if(!activity.isConnected)return;
   if(error){activity.textContent='Could not load activity XP.';return;}
   const chat=Number(data.chat)||0,watch=Number(data.watch)||0;
   activity.textContent=`Activity XP: ${(chat+watch).toLocaleString()} · Chat: ${chat.toLocaleString()} · Watch Parties: ${watch.toLocaleString()}`;
  });
 }else{
  body.classList.add("wired-profile-rows");
  void loadProfilePageList(body,page,state.user.id);
 }
}
async function loadSavedProfilePosts(body,userId,offset=0){
 const pageSize=30;
 const current=()=>body.isConnected&&state.page==="profile-saved"&&state.user?.id===userId;
 body.innerHTML='<p class="hint" role="status">Loading saved posts…</p>';
 try{
  const {data,error}=await sb.from("community_saved_posts")
   .select("post_id,posts!inner(title,community_id,kind)")
   .eq("user_id",userId).order("saved_at",{ascending:false}).order("post_id").range(offset,offset+pageSize);
  if(error)throw error;
  if(!current())return;
  body.replaceChildren();
  if(!data.length){
   if(offset)return loadSavedProfilePosts(body,userId,offset-pageSize);
   body.innerHTML='<p class="hint">You have no saved posts available.</p>';
   return;
  }
  const list=document.createElement("div");
  list.className="wired-profile-rows";
  const status=document.createElement("p");
  status.className="hint";
  status.setAttribute("role","status");
  for(const saved of data.slice(0,pageSize)){
   const post=saved.posts;
   const row=document.createElement("div");
   row.className="wired-profile-row";
   const open=document.createElement("button");
   open.type="button";
   open.className="ghost";
   open.innerHTML=profilePageRow(post.title||"Untitled post",state.communities.find(c=>c.id===post.community_id)?.name||"Community post");
   const remove=document.createElement("button");
   remove.type="button";
   remove.className="ghost small";
   remove.textContent="Unsave";
   remove.setAttribute("aria-label","Unsave "+(post.title||"untitled post"));
   open.onclick=async()=>{
    open.disabled=true;
    try{
     await revealCommunityPost(post.community_id,saved.post_id,isCommunityWiki(post)?"wiki":"saved",userId);
    }catch(error){toast(errorText(error));}
    finally{open.disabled=false;}
   };
   remove.onclick=async()=>{
    remove.disabled=true;
    try{
     const {error}=await sb.from("community_saved_posts").delete().eq("user_id",userId).eq("post_id",saved.post_id);
     if(error)throw error;
     if(current())await loadSavedProfilePosts(body,userId,offset);
    }catch(error){
     if(current())status.textContent=errorText(error);
    }finally{remove.disabled=false;}
   };
   row.append(open,remove);
   list.append(row);
  }
  body.append(list,status);
  const paging=document.createElement("div");
  function pageButton(label,nextOffset){
   const button=document.createElement("button");
   button.type="button";
   button.className="ghost";
   button.textContent=label;
   button.onclick=()=>void loadSavedProfilePosts(body,userId,nextOffset);
   paging.append(button);
  }
  if(offset)pageButton("Previous",offset-pageSize);
  if(data.length>pageSize)pageButton("Next",offset+pageSize);
  if(paging.childElementCount)body.append(paging);
 }catch(error){
  if(current())body.querySelector('[role="status"]').textContent=errorText(error);
 }
}
async function loadProfilePageList(body,page,userId){
 body.innerHTML='<p class="hint" role="status">Loading…</p>';
 try{
  let rows;
  if(page==="profile-communities"){
   const [directory,localResult]=await Promise.all([
    api("/communities"),
    sb.from("community_profiles").select("community_id,nickname,avatar_url").eq("user_id",userId)
   ]);
   if(localResult.error)throw localResult.error;
   const locals=new Map((localResult.data||[]).map(profile=>[profile.community_id,profile]));
   rows=(directory.items||[])
    .filter(community=>!community.is_banned&&(community.joined||community.owner_id===userId||community.role))
    .sort((a,b)=>(a.name||"").localeCompare(b.name||""))
    .map(community=>{
     const local=locals.get(community.id);
     return {id:community.id,label:local?.nickname||state.profile?.username||"WIRED member",detail:community.name||"Community",avatar:local?.avatar_url||state.profile?.avatar_url,communityIcon:community.icon_url||community.cover_url};
    });
  }else{
   const {data:blocks,error}=await sb.from("wired_user_blocks").select("blocked_id").eq("blocker_id",userId).order("blocked_id");
   if(error)throw error;
   const ids=(blocks||[]).map(block=>block.blocked_id);
   const profiles=new Map();
   for(let start=0;start<ids.length;start+=100){
    const {data,error:profileError}=await sb.from("profiles").select("id,username,avatar_url").in("id",ids.slice(start,start+100));
    if(profileError)throw profileError;
    for(const profile of data||[])profiles.set(profile.id,profile);
   }
   rows=ids.map(id=>({id,label:profiles.get(id)?.username||"Blocked member",avatar:profiles.get(id)?.avatar_url}));
  }
  if(!body.isConnected||state.user?.id!==userId)return;
  body.replaceChildren();
  if(!rows.length){
   body.innerHTML=page==="profile-communities"?'<p class="hint">You haven’t joined any communities yet.</p>':'<p class="hint">You haven’t blocked any members.</p>';
   return;
  }
  for(const row of rows){
   const button=document.createElement("button");
   button.type="button";
   button.className="wired-profile-row";
   button.innerHTML=profilePageAvatar(row.avatar,page==="profile-communities"?userId:undefined)+profilePageRow(row.label,row.detail);
   if(page==="profile-communities"){
    const detail=button.querySelector("small");
    if(detail){
     detail.style.cssText="display:flex;align-items:center;gap:6px";
     const icon=document.createElement("span");
     icon.style.cssText="width:22px;height:22px;flex:none;display:inline-grid;place-items:center;overflow:hidden;border-radius:5px;background:#000;font-size:12px";
     icon.setAttribute("aria-hidden","true");
     icon.textContent=(row.detail||"W").slice(0,1).toUpperCase();
     if(row.communityIcon){
      const img=document.createElement("img");
      img.alt="";img.style.cssText="width:100%;height:100%;object-fit:cover";
      img.onload=()=>icon.replaceChildren(img);
      img.src=row.communityIcon;
     }
     detail.prepend(icon);
    }
   }
   button.onclick=async()=>{
    if(page==="profile-blocked"){
     await openMemberProfile(row.id);
     return;
    }
    button.disabled=true;
    try{
     await openCommunity(row.id);
     if(state.page==="community"&&state.activeCommunity?.id===row.id&&state.activeCommunityRole){
      await openCommunitySection("profile");
      window.scrollTo({top:0,behavior:"instant"});
     }
    }finally{button.disabled=false;}
   };
   body.appendChild(button);
  }
 }catch(error){
  if(body.isConnected)body.innerHTML='<p class="hint" role="alert">'+escapeHTML(errorText(error))+'</p>';
 }
}
function renderProfileSocialPage(){
 const social=state.profileSocial||{following:[],followers:[],friends:[]};
 const tabs=[["following","Following"],["followers","Followers"],["friends","Friends"]];
 const active=state.profileSocialTab||"following";
 const rows=social[active]||[];
 const v=$("view");
 v.innerHTML='<button type="button" class="link" id="backToMyProfile">← Back to profile</button><div class="section-head"><h2>'+tabs.find(x=>x[0]===active)[1]+'</h2><p>'+rows.length+' '+(rows.length===1?'member':'members')+'</p></div><div class="profile-social-list">'+(rows.length?rows.map(p=>'<button type="button" class="profile-social-person" data-social-person="'+escapeHTML(p.id)+'"><span class="profile-social-avatar wired-presence-avatar">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><b>'+escapeHTML(p.username||"WIRED member")+'</b><span>View profile →</span></button>').join(""):'<p class="empty">No '+active+' yet.</p>')+'</div>';
 v.querySelector("#backToMyProfile")?.addEventListener("click",()=>nav("profile"));
 v.querySelectorAll("[data-social-person]").forEach(b=>b.addEventListener("click",()=>openMemberProfile(b.dataset.socialPerson)));
}

async function openMemberProfile(userId){
 if(!userId)return;
 if(state.user?.id===userId){state.profileReturnPage=state.page;openProfilePage('profile');return;}
 try{const block=await wiredBlockState(userId);if(block.blockedBy){toast('This profile is unavailable.');return;}if(block.blocked){state.profileReturnPage=state.page;state.viewingProfile={id:userId,username:'Blocked member',wiredBlocked:true};state.page='member-profile';saveWiredRoute();render();return;}}catch(e){toast(errorText(e));return;}
 try{
  state.profileReturnPage=state.page;
  const [profileResult,companionResult]=await Promise.all([
   sb.from('profiles').select('id,username,display_name,nickname_color,comment_permission,bio,avatar_url,cover_url,id_verified,is_test_bot,music_youtube_id,music_audio_path,hide_profile_audio_player,music_video_path,background_image_path,equipped_frame_item_id,equipped_nameplate_item_id,equipped_theme_item_id,equipped_banner_item_id,equipped_background_item_id,equipped_chat_bubble_item_id').eq('id',userId).maybeSingle(),
   sb.rpc('profile_bonded_companion',{p_profile_id:userId})
  ]);
  const {data,error}=profileResult;
  if(error)throw error;
  if(!data)throw new Error('This profile is unavailable.');
  if(companionResult.error)throw companionResult.error;
  data.companion=companionResult.data||null;
  const [{data:comments,error:commentError},{data:follow},{data:friend},{data:relationship},{data:currentRelationship},{data:reverseFollow}] = await Promise.all([
   sb.from('profile_comments') .select('id,profile_id,author_id,body,created_at,parent_comment_id,edited_at,has_image').eq('profile_id',userId).order('created_at',{ascending:false}).limit(100),
   sb.from('profile_follows').select('follower_id').eq('follower_id',state.user.id).eq('following_id',userId).maybeSingle(),
   sb.from('friend_requests').select('id,sender_id,recipient_id,status').or('and(sender_id.eq.'+state.user.id+',recipient_id.eq.'+userId+'),and(sender_id.eq.'+userId+',recipient_id.eq.'+state.user.id+')').order('created_at',{ascending:false}).limit(1).maybeSingle(),
   sb.from('relationship_requests').select('id,requester_id,recipient_id,status').or('and(requester_id.eq.'+state.user.id+',recipient_id.eq.'+userId+'),and(requester_id.eq.'+userId+',recipient_id.eq.'+state.user.id+')').in('status',['pending','accepted']).order('created_at',{ascending:false}).limit(1).maybeSingle(),
   sb.from('relationship_requests').select('id,requester_id,recipient_id,status').or('and(requester_id.eq.'+state.user.id+',recipient_id.eq.'+userId+'),and(requester_id.eq.'+userId+',recipient_id.eq.'+state.user.id+')').eq('status','accepted').limit(1).maybeSingle(),
   sb.from('profile_follows').select('follower_id').eq('follower_id',userId).eq('following_id',state.user.id).maybeSingle()
  ]);
  if(commentError)throw commentError;
  const commentIds=[...new Set((comments||[]).map(x=>x.author_id))];const {data:commentAuthors,error:authorsError}=commentIds.length?await sb.from('profiles').select('id,username,avatar_url').in('id',commentIds):{data:[],error:null};if(authorsError)throw authorsError;const authorMap=new Map((commentAuthors||[]).map(x=>[x.id,x]));
  // A public profile displays its owner's confirmed relationship, not only a relationship with the viewer.
  const {data:publicRelationship,error:publicRelationshipError}=await sb.from('relationship_requests')
    .select('id,requester_id,recipient_id,status')
    .or('requester_id.eq.'+userId+',recipient_id.eq.'+userId)
    .eq('status','accepted').limit(1).maybeSingle();
  if(publicRelationshipError)throw publicRelationshipError;
  let displayRelationship=null;
  if(publicRelationship){
    const partnerId=publicRelationship.requester_id===userId?publicRelationship.recipient_id:publicRelationship.requester_id;
    const {data:partner,error:partnerError}=await sb.from('profiles').select('id,username,avatar_url').eq('id',partnerId).maybeSingle();
    if(partnerError)throw partnerError;
    displayRelationship={...publicRelationship,person:partner||{id:partnerId,username:'WIRED member'}};
  }
  state.viewingProfile={...data,comments:(comments||[]).map(x=>({...x,author:authorMap.get(x.author_id)||{username:'WIRED member'}})),isFollowing:!!follow,followsMe:!!reverseFollow,friendRequest:friend||null,relationshipRequest:relationship||null,currentRelationship:currentRelationship||null,displayRelationship};state.page='member-profile';try{sessionStorage.setItem('wired:openedMember',userId);sessionStorage.setItem('wired:lastPage','member-profile');}catch(e){}saveWiredRoute();render();
 }catch(e){toast(errorText(e));}
}
function yokaiTypeName(name){
 return name?.replace(/-(\p{L})/gu, (_, letter) => "-"+letter.toUpperCase());
}
function yokaiCompanionName(nickname, species){
 return nickname && nickname !== species ? nickname : yokaiTypeName(species);
}
function profileYokaiMarkup(companion,owned=false,showChallenge=false){
 if(!companion)return "";
 const species=yokaiTypeName(companion.display_name)||"Yokai";
 const name=yokaiCompanionName(companion.nickname,companion.display_name)||species;
 const portrait=yokaiPortraitUrl(species,companion.pet_key,companion.level);
 const speciesClass=String(companion.pet_key||species).toLowerCase().replace(/[^a-z0-9-]/g,"");
 return '<section class="profile-yokai-card yokai-motion yokai-'+escapeHTML(speciesClass)+'"'+(owned&&companion.id?' data-open-owned-yokai="'+escapeHTML(companion.id)+'" role="button" tabindex="0" style="cursor:pointer"':'')+'><div class="profile-yokai-art'+yokaiBackgroundClass(companion.background_sku)+'"'+yokaiBackgroundStyle(companion.background_sku)+'><img class="yokai-portrait-image" src="'+portrait+'" alt="'+escapeHTML(species)+' companion">'+yokaiAccessoryOverlay((state.petEquipment||[]).filter(x=>String(x.pet_id)===String(companion.id)),companion)+'</div><div class="profile-yokai-info"><span class="profile-yokai-kicker">✦ BONDED COMPANION</span><h3>'+escapeHTML(name)+'</h3><p>'+escapeHTML(species)+' · Level '+Number(companion.level||1)+'</p><span class="profile-yokai-rarity">'+escapeHTML(companion.rarity||"Common")+'</span></div>'+
  (showChallenge&&companion.id?'<button type="button" class="ghost small" data-bonded-challenge disabled>Challenge</button>':'')+'</section>';
}
function bindBondedChallenge(root,member,companion){
 const button=root.querySelector('[data-bonded-challenge]');
 if(!button||!companion?.id||member.id===state.user?.id)return;
 button.dataset.bondedChallengeOwner=member.id;
 button.dataset.bondedChallengePet=companion.id;
 button.title='Available when this member is online and their companion accepts challenges.';
 button.addEventListener('click',async()=>{
  if(button.disabled)return;
  button.disabled=true;
  button.dataset.openingChallenge='';
  try{await openYokaiDuelChallenge(member,companion.id);}
  finally{
   delete button.dataset.openingChallenge;
   if(button.isConnected)queueAccountPresenceRefresh();
  }
 });
 queueAccountPresenceRefresh();
}

async function refreshBondedChallenges(viewer){
 const buttons=[...document.querySelectorAll('[data-bonded-challenge-owner]')];
 await Promise.all(buttons.map(async button=>{
  const owner=button.dataset.bondedChallengeOwner;
  if(accountPresenceStatuses.get(owner)!==true){
   button.disabled=true;
   return;
  }
  try{
   const {data,error}=await sb.rpc('available_duel_pets',{p_target:owner});
   if(!button.isConnected||state.user?.id!==viewer)return;
   button.disabled=!!error||accountPresenceStatuses.get(owner)!==true||
    Object.hasOwn(button.dataset,'openingChallenge')||
    !(Array.isArray(data)&&data.some(pet=>String(pet.id)===button.dataset.bondedChallengePet));
  }catch{if(button.isConnected)button.disabled=true;}
 }));
}

async function openViewedMemberSocial(userId,type){
 try{
  const [a,b]=await Promise.all([sb.from('profile_follows').select('following_id').eq('follower_id',userId),sb.from('profile_follows').select('follower_id').eq('following_id',userId)]);
  if(a.error||b.error)throw a.error||b.error;
  const following=(a.data||[]).map(x=>x.following_id),followers=(b.data||[]).map(x=>x.follower_id);
  const ids=type==='following'?following:type==='followers'?followers:following.filter(id=>followers.includes(id));
  const {data,error}=ids.length?await sb.from('profiles').select('id,username,avatar_url').in('id',ids):{data:[],error:null};
  if(error)throw error;
  const v=$('view');v.innerHTML='<button type="button" class="link" id="backViewedSocial">← Back to profile</button><h2>'+escapeHTML(type[0].toUpperCase()+type.slice(1))+'</h2><div class="profile-social-list">'+((data||[]).map(p=>'<button type="button" class="profile-social-person" data-social-person="'+escapeHTML(p.id)+'"><b>'+escapeHTML(p.username||'WIRED member')+'</b></button>').join('')||'<p class="hint">No members.</p>')+'</div>';
  v.querySelector('#backViewedSocial')?.addEventListener('click',()=>openMemberProfile(userId));
  v.querySelectorAll('[data-social-person]').forEach(el=>el.addEventListener('click',()=>openMemberProfile(el.dataset.socialPerson)));
 }catch(e){toast(errorText(e));}
}
async function copyMemberId(memberId){
 if(!memberId)return;
 try{
  await navigator.clipboard.writeText(memberId);
  toast('Member ID copied.');
 }catch{
  const dialog=openProfileReportDialog('Member ID','<label class="field">Select and copy this ID<input type="text" readonly value="'+escapeHTML(memberId)+'"></label>');
  const field=dialog.querySelector('input');
  field.focus();
  field.select();
 }
}

function profileActionsMarkup(community, moderation, manageTitles = false, member = null) {
 const canEndRelationship = member?.relationshipRequest?.status === 'accepted' &&
  member.currentRelationship?.id === member.relationshipRequest.id;
 const canRequestRelationship = member?.friendRequest?.status === 'accepted' && !member.currentRelationship && !['accepted','pending'].includes(member.relationshipRequest?.status);
 return `<details class="wired-profile-actions">
   <summary class="ghost" aria-label="${community ? 'Community profile actions' : 'Global profile actions'}">
     <span class="${community ? 'wired-profile-dots' : 'wired-profile-lines'}" aria-hidden="true">${community ? '⋯' : ''}</span>
   </summary>
   <div class="wired-profile-action-panel">
     <button type="button" data-profile-action="chat">Start a Chat</button>
     <button type="button" data-profile-action="flag">Flag Member Profile</button>
     <button type="button" data-profile-action="copy-id">Copy Member ID</button>
     ${manageTitles ? '<button type="button" data-profile-action="titles">Manage Titles</button>' : ''}
     ${moderation ? '<button type="button" data-profile-action="moderate">Moderation Tools</button>' : ''}
     ${member ? '<button type="button" data-profile-action="gift">Send Gift</button><button type="button" data-profile-action="duel">Challenge to Duel</button>' : ''}
     ${!community&&member ? '<button type="button" data-profile-action="follow">'+(member.isFollowing?'Unfollow':'Follow')+'</button>' : ''}
     ${canRequestRelationship ? '<button type="button" data-profile-action="relationship">Request Relationship</button>' : ''}
     ${canEndRelationship ? '<button type="button" data-profile-action="end-relationship">End Relationship</button>' : ''}
     <button type="button" data-profile-action="block">Block User</button>
   </div>
 </details>`;
}

document.addEventListener('click', event => {
 for (const menu of document.querySelectorAll('.wired-profile-actions[open]')) {
  if (!menu.contains(event.target)) menu.open = false;
 }
});

function bindProfileActions(root, member, community = null, moderate = null, manageTitles = null) {
 const menu = root.querySelector('.wired-profile-actions');
 if (!menu) return;
 const summary = menu.querySelector('summary');
 const close = () => { menu.open = false; summary.focus(); };
 menu.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) { event.preventDefault(); close(); }
 });
 menu.querySelector('[data-profile-action="chat"]').onclick = () => {
  close();
  if (community) void startCommunityDM(member.id, community.id);
  else void startDMByUsername(member.username);
 };
 menu.querySelector('[data-profile-action="flag"]').onclick = () => {
  close();
  openMemberProfileFlag(member, community);
 };
 menu.querySelector('[data-profile-action="block"]').onclick = () => {
  close();
  void toggleWiredBlock(member.id);
 };
 menu.querySelector('[data-profile-action="copy-id"]').onclick = () => {
  close();
  void copyMemberId(member.id);
 };
 const memberActions = {
  follow: () => toggleFollow(member.id),
  gift: () => openGiftShopForProfile(member.id, member.username),
  duel: () => openYokaiDuelChallenge(member),
  relationship: () => requestRelationship(member.id),
  'end-relationship': () => relationshipAction(member.relationshipRequest.id,'ended')
 };
 for (const [action, run] of Object.entries(memberActions)) {
  menu.querySelector('[data-profile-action="' + action + '"]')?.addEventListener('click', () => { close(); void run(); });
 }
 if (manageTitles) menu.querySelector('[data-profile-action="titles"]').onclick = () => { close(); manageTitles(); };
 if (moderate) menu.querySelector('[data-profile-action="moderate"]').onclick = () => { close(); moderate(); };
}

function openProfileReportDialog(title, content) {
 const dialog = document.createElement('dialog');
 dialog.className = 'card wired-profile-report-dialog';
 dialog.setAttribute('aria-labelledby', 'wiredProfileReportTitle');
 dialog.innerHTML = `<h2 id="wiredProfileReportTitle">${escapeHTML(title)}</h2>${content}
   <button class="ghost" type="button" data-profile-report-close>Close</button>`;
 dialog.querySelector('[data-profile-report-close]').onclick = () => dialog.close();
 dialog.addEventListener('close', () => {
  if(Object.hasOwn(dialog.dataset,'suspendForProfilePreview')){
   delete dialog.dataset.suspendForProfilePreview;
  }else dialog.remove();
 });
 document.body.append(dialog);
 dialog.showModal();
 return dialog;
}

const reportScreenshotField='<label class="field">Screenshot (optional)<input type="file" name="screenshot" accept="image/png,image/jpeg,image/webp"></label><p class="hint">PNG, JPEG, or WebP, up to 3 MB.</p>';
const reportScreenshotPattern=/^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/|webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQ)[A-Za-z0-9+/]*={0,2}$/;

async function readReportScreenshot(form){
 const file=form.elements.screenshot.files[0];
 if(!file)return null;
 if(!file.size||file.size>3*1024*1024)throw new Error("Choose a screenshot up to 3 MB.");
 if(!["image/png","image/jpeg","image/webp"].includes(file.type))throw new Error("Choose a PNG, JPEG, or WebP screenshot.");
 const data=await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(new Error("Could not read the screenshot."));
  reader.readAsDataURL(file);
 });
 if(!reportScreenshotPattern.test(data))throw new Error("The screenshot does not match its image format.");
 return data;
}

async function viewReportScreenshot(button,table){
 const userId=state.user?.id;
 if(!userId||button.disabled)return;
 button.disabled=true;
 try{
  const {data,error}=await sb.from(table).select("screenshot_data").eq("id",button.dataset.reportScreenshot).maybeSingle();
  if(error)throw error;
  if(!button.isConnected||state.user?.id!==userId)return;
  if(!reportScreenshotPattern.test(data?.screenshot_data||""))throw new Error("Screenshot unavailable.");
  const dialog=openProfileReportDialog("Report Screenshot","");
  const img=document.createElement("img");
  img.alt="Screenshot submitted with the report";
  img.style.cssText="display:block;max-width:100%;max-height:65vh;object-fit:contain";
  img.src=data.screenshot_data;
  dialog.querySelector("[data-profile-report-close]").before(img);
 }catch(error){
  if(button.isConnected&&state.user?.id===userId)toast(errorText(error));
 }finally{button.disabled=false;}
}

const WIRED_FLAG_CATEGORIES=['Harassment or Bullying','Hate Speech','Sexual Harassment/Misconduct','Inappropriate Content','Threats or Violence','Spam or Scams','Impersonation','Privacy Violation','Other Violation'];
function flagReasonMarkup(){
 return '<fieldset class="wired-flag-reasons"><legend>Why are you flagging this?</legend>'+WIRED_FLAG_CATEGORIES.map(category=>'<label><input type="radio" name="category" value="'+escapeHTML(category)+'" required><span>'+escapeHTML(category)+'</span></label>').join('')+'</fieldset><label class="field">Additional details (optional)<textarea name="details" maxlength="1400" rows="3" placeholder="Tell the reviewing team what happened…"></textarea></label>';
}
function flagReasonValue(form){
 const category=form.elements.category.value;
 const details=form.elements.details.value.trim();
 if(!WIRED_FLAG_CATEGORIES.includes(category))return '';
 return [category,details].filter(Boolean).join('\n\n');
}
function bindFlagForm(dialog){
 dialog.classList.add('wired-flag-dialog');
 const form=dialog.querySelector('form');
 const input=form.elements.screenshot;
 const preview=document.createElement('div');
 preview.className='wired-flag-preview';preview.hidden=true;
 const image=document.createElement('img');image.alt='Screenshot preview';
 const remove=document.createElement('button');remove.type='button';remove.className='ghost';remove.textContent='Remove screenshot';
 preview.append(image,remove);input.closest('label').after(preview);
 let sequence=0;
 const clear=()=>{sequence++;image.removeAttribute('src');preview.hidden=true;};
 remove.onclick=()=>{input.value='';clear();};
 input.addEventListener('change',async()=>{
  clear();const request=sequence;
  if(!input.files.length)return;
  try{const data=await readReportScreenshot(form);if(!dialog.open||request!==sequence)return;image.src=data;preview.hidden=false;}
  catch(error){if(dialog.open&&request===sequence){input.value='';form.querySelector('[role="status"]').textContent=errorText(error);}}
 });
 dialog.addEventListener('close',clear,{once:true});
}
function flagPrivacyMarkup(){
 return '<p class="hint wired-flag-privacy">Reports are reviewed privately. Flags against community owners, leaders or curators go to WIRED app owners and administrators. Track your report in My Reports.</p>';
}
function openExtendedFlag(kind,id,label){
 const user=state.user?.id;if(!user||!id)return;
 const dialog=openProfileReportDialog('Flag '+label,'<form>'+flagReasonMarkup()+flagPrivacyMarkup()+reportScreenshotField+'<p role="status"></p><button type="submit" class="primary">Send Report</button></form>');
 bindFlagForm(dialog);
 const form=dialog.querySelector('form'),status=form.querySelector('[role="status"]'),button=form.querySelector('[type="submit"]');
 form.onsubmit=async event=>{
  event.preventDefault();if(button.disabled||state.user?.id!==user)return;
  const reason=flagReasonValue(form);if(!reason)return;
  button.disabled=true;status.textContent='Sending report…';
  try{
   const screenshot=await readReportScreenshot(form);
   if(!dialog.open||state.user?.id!==user)return;
   const {error}=await sb.rpc('wired_submit_extended_flag',{p_kind:kind,p_id:id,p_reason:reason,p_screenshot:screenshot});
   if(error)throw error;
   if(dialog.open)dialog.close();if(state.user?.id===user)toast('Flag submitted. Track it in My Reports.');
  }catch(e){if(dialog.open&&state.user?.id===user)status.textContent=e.code==='23505'?'You already have an open flag for this content.':errorText(e);}
  finally{button.disabled=false;}
 };
}
const WIRED_FLAG_KIND_LABELS={post_comment:'Post comment',profile_comment:'Profile comment',community_profile_comment:'Community profile comment',chat_room:'Chat room',community:'Community',chat_message:'Chat message',member_profile:'Member profile',community_post:'Community post'};
function openReportEscalation(source,id,community,onSuccess){
 const user=state.user?.id;
 if(!user||!community?.id||!id||$('wiredReportEscalation'))return;
 const dialog=openProfileReportDialog('Escalate Report','<p>This forwards the original report and evidence to WIRED app owners and administrators. Community staff will no longer be able to review or resolve it.</p><form><label class="field">Why are you escalating this report?<textarea name="explanation" required maxlength="1500" rows="5" placeholder="Explain why app administration should review this case…"></textarea></label><p role="status"></p><button type="submit" class="primary">Submit Escalation</button></form>');
 dialog.id='wiredReportEscalation';
 const form=dialog.querySelector('form'),status=form.querySelector('[role="status"]'),submit=form.querySelector('[type="submit"]');
 form.onsubmit=async event=>{
  event.preventDefault();if(submit.disabled||state.user?.id!==user)return;
  const explanation=form.elements.explanation.value.trim();
  if(!explanation){status.textContent='An explanation is required.';return;}
  submit.disabled=true;status.textContent='Forwarding report…';
  try{
   const {error}=await sb.rpc('wired_escalate_report',{p_source:source,p_report:id,p_community:community.id,p_explanation:explanation});
   if(error)throw error;
   if(dialog.open)dialog.close();
   if(state.user?.id===user){toast('Report escalated to WIRED administration.');await onSuccess?.();}
  }catch(e){if(dialog.open&&state.user?.id===user)status.textContent=errorText(e);}
  finally{submit.disabled=false;}
 };
}
async function showReportEscalationDetails(source,id){
 const user=state.user?.id;if(!user||!wiredStaffAccess)return;
 try{
  const {data,error}=await sb.rpc('wired_report_escalation_details',{p_source:source,p_report:id});
  if(error)throw error;if(state.user?.id!==user)return;
  const row=data?.[0];
  openProfileReportDialog('Escalation Details',row?'<p class="hint">'+escapeHTML(new Date(row.escalated_at).toLocaleString())+'</p><h3>Escalation explanation</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHTML(row.explanation)+'</p>':'<p>No manual escalation explanation is available. This report may have been routed automatically.</p>');
 }catch(e){if(state.user?.id===user)toast(errorText(e));}
}
function openFlagCenter(community=null){
 const user=state.user?.id;if(!user||(!community&&!wiredStaffAccess))return;
 const dialog=openProfileReportDialog(community?'Community Flag Center':'WIRED Flag Center','<div class="wired-flag-filters"><label class="field">Status<select name="status"><option value="open">Pending review</option><option value="resolved">Resolved</option></select></label><label class="field">Category<select name="category"><option value="">All categories</option>'+WIRED_FLAG_CATEGORIES.map(c=>'<option>'+escapeHTML(c)+'</option>').join('')+'</select></label><label class="field">Date<select name="days"><option value="0">All dates</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label></div><p role="status"></p><div data-flag-center-list></div><div class="card-actions"><button class="ghost" type="button" data-flag-prev hidden>Previous</button><button class="ghost" type="button" data-flag-next hidden>Next</button><button class="ghost" type="button" data-flag-refresh>Refresh</button></div>');
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-flag-center-list]'),filters=[...dialog.querySelectorAll('select')],prev=dialog.querySelector('[data-flag-prev]'),next=dialog.querySelector('[data-flag-next]'),refresh=dialog.querySelector('[data-flag-refresh]');
 let rows=[],page=0,busy=false;
 const current=()=>dialog.open&&state.user?.id===user&&(community||wiredStaffAccess);
 async function load(){
  if(!current()||busy)return;busy=true;status.textContent='Loading flags…';list.replaceChildren();[...filters,prev,next,refresh].forEach(b=>b.disabled=true);
  try{
   const {data,error}=await sb.rpc('wired_flag_center',{p_community:community?.id||null,p_status:filters[0].value,p_category:filters[1].value,p_days:Number(filters[2].value),p_offset:page*20});
   if(!current())return;if(error)throw error;rows=data.slice(0,20);
   list.innerHTML=rows.map((r,i)=>'<article class="card"><strong>'+escapeHTML(WIRED_FLAG_KIND_LABELS[r.kind]||r.kind)+'</strong><p class="hint">'+escapeHTML(new Date(r.created_at).toLocaleString())+'</p><p>'+escapeHTML(r.reason)+'</p>'+(r.excerpt?'<blockquote class="wired-profile-report-reason">'+escapeHTML(r.excerpt)+'</blockquote>':'')+'<p class="hint">Target: '+escapeHTML(r.target_id)+'</p><div class="card-actions"><button type="button" class="ghost" data-flag-profile="'+i+'">View member</button>'+(r.has_screenshot?'<button type="button" class="ghost" data-flag-evidence="'+i+'" data-report-screenshot="'+escapeHTML(r.report_id)+'">View screenshot</button>':'')+(r.report_status==='open'?'<button type="button" class="ghost" data-flag-resolve="'+i+'">Resolve</button>'+(community?'<button type="button" class="ghost" data-flag-escalate="'+i+'">Escalate Report</button>':''): '')+(!community?'<button type="button" class="ghost" data-flag-escalation-details="'+i+'">Escalation Details</button>':'')+'</div></article>').join('');
   status.textContent=rows.length?'Page '+(page+1):'No matching flags.';next.hidden=data.length<=20;
  }catch(e){if(current()){status.textContent=errorText(e);next.hidden=true;}}
  finally{busy=false;if(current()){prev.hidden=page===0;[...filters,prev,next,refresh].forEach(b=>b.disabled=false);}}
 }
 filters.forEach(f=>f.onchange=()=>{page=0;void load();});
 prev.onclick=()=>{if(page>0&&!busy){page--;void load();}};next.onclick=()=>{if(!busy){page++;void load();}};refresh.onclick=()=>void load();
 list.onclick=async event=>{
  if(!current()||busy)return;
  const button=event.target.closest('[data-flag-profile],[data-flag-evidence],[data-flag-resolve],[data-flag-escalate],[data-flag-escalation-details]');
  if(!button||button.disabled)return;
  const r=rows[Number(button.dataset.flagProfile??button.dataset.flagEvidence??button.dataset.flagResolve??button.dataset.flagEscalate??button.dataset.flagEscalationDetails)];
  if(!r)return;
  if(button.hasAttribute('data-flag-escalate')){openReportEscalation(r.source,r.report_id,community,load);return;}
  if(button.hasAttribute('data-flag-escalation-details')){await showReportEscalationDetails(r.source,r.report_id);return;}
  if(button.hasAttribute('data-flag-evidence')){await viewReportScreenshot(button,r.source);return;}
  if(button.hasAttribute('data-flag-profile')){dialog.close();await openMemberProfile(r.subject_id);return;}
  if(!await wiredDialog('Resolve this flag? The reporter will receive a private status update.')||!current())return;
  button.disabled=true;
  try{
   const {data,error}=await sb.from(r.source).update({status:'resolved'}).eq('id',r.report_id).eq('status','open').select('id').maybeSingle();
   if(error)throw error;if(!data)throw new Error('Flag unavailable or already resolved.');
   if(current()){toast('Flag resolved.');void load();}
  }catch(e){if(current())status.textContent=errorText(e);}
  finally{button.disabled=false;}
 };
 void load();
}
function openCommunityPostFlag(post, subject='Post'){
 const reporter=state.user?.id;
 if(!reporter||!state.activeCommunityRole||post.author_id===reporter)return;
 const dialog=openProfileReportDialog("Flag "+subject,`<p>${escapeHTML(post.title||"Community post")}</p><form>
  ${flagReasonMarkup()}
  ${flagPrivacyMarkup()}
  ${reportScreenshotField}<p role="status"></p><button type="submit" class="primary">Send Report</button>
 </form>`);
 const form=dialog.querySelector("form");
 bindFlagForm(dialog);
 const status=form.querySelector('[role="status"]');
 const submit=form.querySelector('[type="submit"]');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||state.user?.id!==reporter)return;
  const reason=flagReasonValue(form);
  if(!reason){status.textContent="Enter a reason for your report.";return;}
  submit.disabled=true;
  try{
   const screenshot_data=await readReportScreenshot(form);
   if(!dialog.open||state.user?.id!==reporter)return;
   const {error}=await sb.from("reports").insert({reporter_id:reporter,target_type:"post",target_id:post.id,reason,screenshot_data});
   if(error)throw error;
   if(dialog.open)dialog.close();
   if(state.user?.id===reporter)toast(subject+" flagged for review.");
  }catch(error){if(dialog.open&&state.user?.id===reporter)status.textContent=errorText(error);}
  finally{submit.disabled=false;}
 };
}

function openMemberProfileFlag(member, community) {
 const dialog = openProfileReportDialog('Flag Member Profile', `<p>${escapeHTML(member.username || 'WIRED member')}</p>
   <form>
     <label class="field">Violation type<select name="scope">
        ${community ? '<option value="community">Community violation</option>' : ''}
        <option value="app">WIRED app violation</option>
     </select></label>
     <p class="hint" data-report-destination></p>
     ${flagReasonMarkup()}
     ${flagPrivacyMarkup()}
     ${reportScreenshotField}<p role="status"></p><button type="submit" class="primary">Send Report</button>
   </form>`);
 const form = dialog.querySelector('form');
 bindFlagForm(dialog);
 const reporter=state.user?.id;
 const scope = form.elements.scope;
 const destination = form.querySelector('[data-report-destination]');
 const status = form.querySelector('[role="status"]');
 const updateDestination = () => {
  destination.textContent = scope.value === 'community'
   ? 'Community staff normally review these reports. Reports against owners, leaders and curators are sent to WIRED app owners and administrators instead.'
   : 'Sent to WIRED app owners and administrators.';
 };
 scope.onchange = updateDestination;
 updateDestination();
 form.onsubmit = async event => {
  event.preventDefault();
  const reason = flagReasonValue(form);
  if (!reason) { status.textContent = 'Enter a reason for your report.'; return; }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
   const screenshot_data=await readReportScreenshot(form);
   if(!dialog.open||state.user?.id!==reporter)return;
   const {error} = await sb.from('member_profile_reports').insert({
    member_id: member.id, community_id: community?.id || null, scope: scope.value, reason, screenshot_data
   });
   if (error) throw error;
   dialog.close();
   toast('Profile report submitted.');
  } catch (error) {
   status.textContent = error.code === '23505' ? 'You already have an open report for this profile and violation type.' : errorText(error);
   button.disabled = false;
  }
 };
}

async function openRuneDraftReview() {
 if(!state.user||!wiredStaffAccess)return;
 const userId=state.user.id;
 const dialog=openProfileReportDialog('Rune Draft Review',`
  <p role="status">Loading drafts…</p><div data-rune-drafts></div>
  <details><summary>Rune’s communities</summary>
   <p data-rune-community-status role="status"></p>
   <div data-rune-communities></div>
  </details>`);
 const communities=dialog.querySelector('[data-rune-communities]');
 const communityStatus=dialog.querySelector('[data-rune-community-status]');
 async function loadCommunities(){
  communityStatus.textContent='Loading communities…';
  const {data,error}=await sb.rpc('wired_rune_communities');
  if(!current())return;
  if(error)throw error;
  communityStatus.textContent=data.length?'':'No eligible communities.';
  communities.innerHTML=data.map(community=>'<article class="moderation-row"><strong>'+escapeHTML(community.name)+'</strong>'+
   (community.joined?'<span class="hint">Joined</span>':'<button type="button" class="ghost" data-rune-join="'+escapeHTML(community.community_id)+'">Add Rune</button>')+'</article>').join('');
 }
 const communitySection=communities.closest('details');
 const refreshCommunities=()=>loadCommunities().catch(error=>{if(current())communityStatus.textContent=errorText(error);});
 communitySection.addEventListener('toggle',()=>{if(communitySection.open)void refreshCommunities();});
 communities.addEventListener('click',async event=>{
  const button=event.target.closest('[data-rune-join]');
  if(!button||button.disabled||!current())return;
  button.disabled=true;
  try{
   const {error}=await sb.rpc('wired_join_rune_community',{p_community:button.dataset.runeJoin});
   if(error)throw error;
   if(current())await refreshCommunities();
  }catch(error){if(current())communityStatus.textContent=errorText(error);}
  finally{button.disabled=false;}
 });
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-rune-drafts]');
 const current=()=>dialog.open&&state.user?.id===userId;
 async function load(){
  const {data,error}=await sb.rpc('wired_pending_rune_drafts');
  if(!current())return;
  if(error){status.textContent=errorText(error);return;}
  status.textContent=data.length?'':'No pending drafts.';
  list.innerHTML=data.map(draft=>'<article class="moderation-row"><div><strong>'+escapeHTML(draft.post_title||'Community post')+
   '</strong><p>'+escapeHTML(draft.draft_body)+'</p></div><div class="card-actions">'+
   '<button class="primary" type="button" data-rune-review="approve" data-queue-id="'+escapeHTML(draft.queue_id)+'">Approve &amp; publish</button> '+
   '<button class="ghost" type="button" data-rune-review="reject" data-queue-id="'+escapeHTML(draft.queue_id)+'">Reject</button></div></article>').join('');
 }
 let reviewing=false;
 list.addEventListener('click',async event=>{
  const button=event.target.closest('[data-rune-review]');
  if(!button||reviewing||!current())return;
  reviewing=true;
  const buttons=list.querySelectorAll('button');
  buttons.forEach(control=>control.disabled=true);
  const approve=button.dataset.runeReview==='approve';
  try{
   const {error}=await sb.rpc('wired_review_rune_draft',{p_queue_id:button.dataset.queueId,p_approve:approve});
   if(error)throw error;
   if(!current())return;
   toast(approve?'Rune’s draft was published.':'Rune’s draft was rejected.');
   await load();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{reviewing=false;buttons.forEach(control=>control.disabled=false);}
 });
 try{await load();}catch(error){if(current())status.textContent=errorText(error);}
}

function openMySubmittedReports(){
 const user=state.user?.id;
 if(!user||$('wiredMyReports'))return;
 const dialog=openProfileReportDialog('My Reports','<p class="hint">Only you can view your submitted report history here. Moderators review reports separately.</p><p role="status"></p><div data-my-report-list></div><div class="card-actions"><button type="button" class="ghost" data-report-back hidden>Previous</button><button type="button" class="ghost" data-report-more hidden>Next</button><button type="button" class="ghost" data-report-refresh>Refresh</button></div>');
 dialog.id='wiredMyReports';
 const list=dialog.querySelector('[data-my-report-list]'),status=dialog.querySelector('[role="status"]'),back=dialog.querySelector('[data-report-back]'),more=dialog.querySelector('[data-report-more]'),refresh=dialog.querySelector('[data-report-refresh]');
 let page=0,busy=false;
 const current=()=>dialog.open&&state.user?.id===user;
 async function load(){
  if(!current()||busy)return;
  busy=true;back.disabled=more.disabled=refresh.disabled=true;status.textContent='Loading reports…';list.replaceChildren();
  try{
   const {data,error}=await sb.rpc('wired_my_submitted_reports',{p_offset:page*20});
   if(!current())return;
   if(error)throw error;
   const rows=Array.isArray(data)?data:[];
   list.innerHTML=rows.slice(0,20).map(report=>'<article class="card"><strong>'+escapeHTML(report.report_kind)+'</strong><p class="hint">'+escapeHTML(new Date(report.submitted_at).toLocaleString())+'</p><p>'+escapeHTML(report.category||'Report')+'</p><strong>'+escapeHTML(report.report_status)+'</strong></article>').join('');
   status.textContent=rows.length?'Page '+(page+1):'No submitted reports on this page.';
   more.hidden=rows.length<=20;
  }catch(error){if(current()){status.textContent=errorText(error);more.hidden=true;}}
  finally{busy=false;if(current()){back.hidden=page===0;back.disabled=more.disabled=refresh.disabled=false;}}
 }
 back.onclick=()=>{if(page>0&&!busy){page--;void load();}};
 more.onclick=()=>{if(!busy){page++;void load();}};
 refresh.onclick=()=>void load();
 void load();
}
function openEscalatedPostReports(){
 const user=state.user?.id;
 if(!user||!wiredStaffAccess)return;
 const dialog=openProfileReportDialog('Escalated Post Reports','<p class="hint">App-level review only. Community staff cannot review these reports.</p><label class="field">Status<select data-escalated-filter><option value="open">Pending review</option><option value="resolved">Resolved</option></select></label><p role="status"></p><div data-escalated-list></div><div class="card-actions"><button type="button" class="ghost" data-escalated-prev hidden>Previous</button><button type="button" class="ghost" data-escalated-next hidden>Next</button><button type="button" class="ghost" data-escalated-refresh>Refresh</button></div>');
 const filter=dialog.querySelector('[data-escalated-filter]'),list=dialog.querySelector('[data-escalated-list]'),status=dialog.querySelector('[role="status"]'),prev=dialog.querySelector('[data-escalated-prev]'),next=dialog.querySelector('[data-escalated-next]'),refresh=dialog.querySelector('[data-escalated-refresh]');
 let page=0,busy=false;
 const current=()=>dialog.open&&state.user?.id===user&&wiredStaffAccess;
 async function load(){
  if(!current()||busy)return;
  busy=true;filter.disabled=prev.disabled=next.disabled=refresh.disabled=true;list.replaceChildren();status.textContent='Loading reports…';
  try{
   const {data,error}=await sb.from('reports').select('id,target_id,reason,created_at,has_screenshot,reported_author_id,reported_community_id').eq('app_review_only',true).eq('target_type','post').eq('status',filter.value).neq('reported_author_id',user).order('created_at',{ascending:false}).order('id').range(page*20,page*20+20);
   if(!current())return;if(error)throw error;
   list.innerHTML=data.slice(0,20).map(r=>'<article class="card"><strong>Escalated post report</strong><p class="hint">'+escapeHTML(new Date(r.created_at).toLocaleString())+'</p><p class="hint">Post '+escapeHTML(r.target_id)+'</p><p>'+escapeHTML(r.reason)+'</p><div class="card-actions"><button type="button" class="ghost" data-escalated-profile="'+escapeHTML(r.reported_author_id)+'">View member</button>'+(r.has_screenshot?'<button type="button" class="ghost" data-report-screenshot="'+escapeHTML(r.id)+'">View screenshot</button>':'')+(filter.value==='open'?'<button type="button" class="ghost" data-escalated-resolve="'+escapeHTML(r.id)+'">Resolve</button><button type="button" class="ghost" data-escalated-remove="'+escapeHTML(r.id)+'" data-post="'+escapeHTML(r.target_id)+'" data-community="'+escapeHTML(r.reported_community_id)+'">Remove post</button>':'')+'</div></article>').join('');
   status.textContent=data.length?'Page '+(page+1):'No reports.';
   next.hidden=data.length<=20;
  }catch(e){if(current()){status.textContent=errorText(e);next.hidden=true;}}
  finally{busy=false;if(current()){prev.hidden=page===0;filter.disabled=prev.disabled=next.disabled=refresh.disabled=false;}}
 }
 filter.onchange=()=>{page=0;void load();};prev.onclick=()=>{if(page>0&&!busy){page--;void load();}};next.onclick=()=>{if(!busy){page++;void load();}};refresh.onclick=()=>void load();
 list.onclick=async event=>{
  if(!current()||busy)return;
  const shot=event.target.closest('[data-report-screenshot]');if(shot){await viewReportScreenshot(shot,'reports');return;}
  const profile=event.target.closest('[data-escalated-profile]');if(profile){dialog.close();await openMemberProfile(profile.dataset.escalatedProfile);return;}
  const button=event.target.closest('[data-escalated-resolve],[data-escalated-remove]');if(!button||button.disabled)return;
  const remove=!!button.dataset.escalatedRemove;
  if(!await wiredDialog(remove?'Remove this reported post and resolve the report?':'Resolve this report?')||!current())return;
  button.disabled=true;
  try{
   const result=remove?await sb.rpc('moderate_remove_community_post',{p_community_id:button.dataset.community,p_post_id:button.dataset.post,p_report_id:button.dataset.escalatedRemove}):await sb.from('reports').update({status:'resolved'}).eq('id',button.dataset.escalatedResolve).eq('app_review_only',true).eq('status','open').select('id').maybeSingle();
   if(result.error)throw result.error;
   if(!remove&&!result.data)throw new Error('Report no longer available.');
   if(current()){toast(remove?'Post removed.':'Report resolved.');void load();}
  }catch(e){if(current())status.textContent=errorText(e);}
  finally{button.disabled=false;}
 };
 void load();
}
function openMemberProfileReports(community = null) {
 if (!state.user || (!community && !wiredStaffAccess)) return;
 const userId = state.user.id;
 const dialog = openProfileReportDialog(community ? 'Community Reports' : 'Moderation Dashboard', `
   <label class="field">Reports<select data-report-status>
     <option value="open">Open</option><option value="resolved">Resolved</option>
   </select></label>
   <p role="status"></p><div data-profile-report-list></div>
   <div class="card-actions">
     <button type="button" class="ghost" data-report-prev hidden>Previous</button>
     <button type="button" class="ghost" data-report-next hidden>Next</button>
     <button type="button" class="ghost" data-report-retry hidden>Retry</button>
   </div>`);
 const status = dialog.querySelector('[role="status"]');
 const list = dialog.querySelector('[data-profile-report-list]');
 const filter = dialog.querySelector('[data-report-status]');
 const previous = dialog.querySelector('[data-report-prev]');
 const next = dialog.querySelector('[data-report-next]');
 const retry = dialog.querySelector('[data-report-retry]');
 const pageSize = 20;
 let page = 0;
 const isCurrent = () => dialog.open && state.user?.id === userId && (community || wiredStaffAccess);
 async function load() {
  if (!isCurrent()) return;
  status.textContent = 'Loading reports…';
  filter.disabled = true;
  previous.hidden = next.hidden = retry.hidden = true;
  list.replaceChildren();
  const reportStatus = filter.value;
  try {
   let query = sb.from('member_profile_reports')
    .select('id,member_id,reason,created_at,message_id,message_excerpt,message_removed_at,message_removal_reason,has_screenshot,member:profiles!member_profile_reports_member_id_fkey(username),community:communities(name)')
    .eq('scope', community ? 'community' : 'app').eq('status', reportStatus)
    .order('created_at', {ascending:reportStatus === 'open'}).order('id')
    .range(page * pageSize, (page + 1) * pageSize);
   if (community) query = query.eq('community_id', community.id);
   const {data, error} = await query;
   if (!isCurrent()) return;
   if (error) throw error;
   previous.hidden = page === 0;
   next.hidden = data.length <= pageSize;
   status.textContent = data.length ? 'Page ' + (page + 1) : 'No ' + reportStatus + ' reports on this page.';
   list.innerHTML = data.slice(0, pageSize).map(report => `<article class="card">
     <strong>${escapeHTML(report.member?.username || 'Member ' + report.member_id)}</strong>
     <p class="hint">${escapeHTML(new Date(report.created_at).toLocaleString())}${!community && report.community ? ' · ' + escapeHTML(report.community.name) : ''}</p>
     <p class="hint">${report.message_id != null ? 'Chat Message' : 'Member Profile'}</p>
     ${report.message_id != null ? `<blockquote class="wired-profile-report-reason">${escapeHTML(report.message_excerpt || '')}</blockquote>` : ''}
     <p class="wired-profile-report-reason">${escapeHTML(report.reason)}</p>
     ${report.message_removed_at ? `<p class="hint">Message removed · ${escapeHTML(new Date(report.message_removed_at).toLocaleString())}</p>
     <p class="wired-profile-report-reason">${escapeHTML(report.message_removal_reason || '')}</p>` : ''}
     <div class="card-actions"><button type="button" class="ghost" data-view-reported-member="${escapeHTML(report.member_id)}">View Profile</button>
    ${report.has_screenshot ? `<button type="button" class="ghost" data-report-screenshot="${escapeHTML(report.id)}">View Screenshot</button>` : ''}
     ${community && reportStatus === 'open' ? `<button type="button" class="ghost" data-escalate-profile-report="${escapeHTML(report.id)}">Escalate Report</button>` : !community ? `<button type="button" class="ghost" data-profile-escalation-details="${escapeHTML(report.id)}">Escalation Details</button>` : ''}
     ${reportStatus === 'open' ? `<button type="button" class="ghost" data-resolve-profile-report="${escapeHTML(report.id)}">Resolve</button>
     ${report.message_id != null ? `<button type="button" class="ghost" data-remove-reported-message="${escapeHTML(report.id)}">Remove Message</button>` : ''}` : ''}</div>
   </article>`).join('');
  } catch (error) {
   if (!isCurrent()) return;
   status.textContent = errorText(error);
   previous.hidden = page === 0;
   retry.hidden = false;
  } finally {
   if (isCurrent()) filter.disabled = false;
  }
 }
 filter.onchange = () => { page = 0; void load(); };
 previous.onclick = () => { page--; void load(); };
 next.onclick = () => { page++; void load(); };
 retry.onclick = () => void load();
 list.onclick = async event => {
  if (!isCurrent()) return;
  const escalate=event.target.closest('[data-escalate-profile-report]');
  if(escalate){openReportEscalation('member_profile_reports',escalate.dataset.escalateProfileReport,community,load);return;}
  const details=event.target.closest('[data-profile-escalation-details]');
  if(details){await showReportEscalationDetails('member_profile_reports',details.dataset.profileEscalationDetails);return;}
  const screenshot=event.target.closest('[data-report-screenshot]');
  if(screenshot){await viewReportScreenshot(screenshot,'member_profile_reports');return;}
  const profile = event.target.closest('[data-view-reported-member]');
  if (profile) {
   dialog.close();
   const id = profile.dataset.viewReportedMember;
   if (community) await openCommunityMemberProfile(id, community.id);
   else await openMemberProfile(id);
   return;
  }
  const button = event.target.closest('[data-resolve-profile-report], [data-remove-reported-message]');
  if (!button || button.disabled) return;
  const controls = dialog.querySelectorAll('select, [data-report-prev], [data-report-next], [data-profile-report-list] button');
  controls.forEach(control => control.disabled = true);
  try {
   const removalId = button.dataset.removeReportedMessage;
   if (removalId) {
    const reason = await wiredDialog('Reason for removing this message from the chat', {
     input:true, multiline:true, maxLength:500, danger:true
    });
    if (!isCurrent() || reason === null) return;
    if (!reason.trim()) { status.textContent = 'Enter a reason to remove this message.'; return; }
    const {data, error} = await sb.rpc('remove_flagged_chat_message', {
     p_report_id:removalId, p_reason:reason.trim()
    });
    if (!isCurrent()) return;
    if (error) throw error;
    if (data === 'unavailable') {
     status.textContent = 'This message is no longer in the chat. You can resolve the report.';
     return;
    }
    toast(data === 'removed' ? 'Message removed and report resolved.' : 'This report is no longer open.');
   } else {
    const {data, error} = await sb.from('member_profile_reports').update({status:'resolved'})
     .eq('id',button.dataset.resolveProfileReport).eq('status','open').select('id').maybeSingle();
    if (!isCurrent()) return;
    if (error) throw error;
    toast(data ? 'Report resolved.' : 'This report is no longer open.');
   }
   page = 0;
   await load();
  } catch (error) {
   if (isCurrent()) status.textContent = errorText(error);
  } finally {
   if (isCurrent()) controls.forEach(control => control.disabled = false);
  }
 };
 void load();
}

function orangeGroveBanner(coverClass){
 const fruit = '<span class="orange-grove-fruit">🍊</span>';
 return `<div class="${coverClass} orange-grove-banner" aria-hidden="true">${fruit.repeat(5)}</div>`;
}

function accountPresenceMarkup(userId){
 if(!userId)return '';
 return '<span class="wired-account-presence" data-account-presence="'+escapeHTML(userId)+'" role="img" hidden></span>';
}


function compactMemberAvatarMarkup(url,userId,name){
 if(!userId)return '';
 const photo=url?'<img loading="lazy" decoding="async" src="'+escapeHTML(url)+'" alt="">':'<span aria-hidden="true">'+escapeHTML(Array.from(name||'W')[0].toUpperCase())+'</span>';
 return '<span class="wired-presence-avatar wired-compact-avatar">'+photo+accountPresenceMarkup(userId)+'</span> ';
}
const accountPresenceSelector='[data-account-presence]';
let accountPresenceViewer,accountPresenceTimer,accountPresenceRequest;
const accountPresenceStatuses=new Map();
const profileStaffEmblemRoles=new Map();
function paintProfileStaffEmblems(){
 for(const badge of document.querySelectorAll('[data-wired-profile-staff-emblem]')){
  const role=profileStaffEmblemRoles.get(badge.dataset.wiredProfileStaffEmblem);
  const label=role==='owner'?'WIRED Owner':role==='admin'?'WIRED Administrator':'';
  badge.hidden=!label;
  if(label){badge.setAttribute('aria-label',label);badge.title=label;}else{badge.removeAttribute('aria-label');badge.removeAttribute('title');}
 }
}
async function refreshProfileStaffEmblems(batches,viewer){
 const results=await Promise.allSettled(batches.map(async batch=>{
  const {data,error}=await sb.rpc('wired_profile_staff_emblems',{p_members:batch});
  if(error)throw error;
  return {batch,data:data||{}};
 }));
 if(state.user?.id!==viewer||accountPresenceViewer!==viewer)return;
 profileStaffEmblemRoles.clear();
 for(const result of results)if(result.status==='fulfilled'){
  const {batch,data}=result.value;
  for(const id of batch)profileStaffEmblemRoles.set(id,['owner','admin'].includes(data[id])?data[id]:null);
 }
 paintProfileStaffEmblems();
}

function paintAccountPresence(){
 for(const badge of document.querySelectorAll(accountPresenceSelector)){
  const online=accountPresenceStatuses.get(badge.dataset.accountPresence);
  badge.hidden=typeof online!=='boolean';
  if(badge.hidden)continue;
  const label=online?'Online':'Offline';
  badge.dataset.online=String(online);
  badge.setAttribute('aria-label',label);
  badge.title=label;
 }
}

async function refreshAccountPresence(){
 const viewer=state.user?.id;
 if(accountPresenceViewer!==viewer){
  accountPresenceViewer=viewer;
  accountPresenceStatuses.clear();
  profileStaffEmblemRoles.clear();
  paintAccountPresence();
  paintProfileStaffEmblems();
 }
 if(!viewer||document.hidden||accountPresenceRequest)return;
 const request={};
 accountPresenceRequest=request;
 const ids=[...new Set([
  ...Array.from(document.querySelectorAll(accountPresenceSelector),badge=>badge.dataset.accountPresence),
  ...Array.from(document.querySelectorAll('[data-bonded-challenge-owner]'),button=>button.dataset.bondedChallengeOwner)
 ])];
 const batches=[];
 for(let i=0;i<ids.length;i+=100)batches.push(ids.slice(i,i+100));
 if(!batches.length)batches.push([]);
 try{
  const results=await Promise.allSettled(batches.map(async (batch,index)=>{
   const {data,error}=await sb.rpc('wired_account_presence',{p_members:batch,p_heartbeat:index===0});
   if(error)throw error;
   return Object.entries(data||{});
  }));
  if(state.user?.id!==viewer||accountPresenceViewer!==viewer)return;
  accountPresenceStatuses.clear();
  for(const result of results){
   if(result.status==='fulfilled'){
    for(const [id,online] of result.value)accountPresenceStatuses.set(id,online);
   }
  }
  paintAccountPresence();
  await Promise.all([refreshProfileStaffEmblems(batches,viewer),refreshBondedChallenges(viewer)]);
 }finally{
  accountPresenceRequest=null;
 }
}

function queueAccountPresenceRefresh(){
 clearTimeout(accountPresenceTimer);
 accountPresenceTimer=setTimeout(()=>{
  if(accountPresenceRequest){queueAccountPresenceRefresh();return;}
  void refreshAccountPresence();
 },200);
}

new MutationObserver(records=>{
 for(const record of records){
  for(const node of record.addedNodes){
   if(node.nodeType!==Node.ELEMENT_NODE)continue;
   if(node.matches(accountPresenceSelector)||node.querySelector(accountPresenceSelector)){
    const viewer=state.user?.id;
    if(accountPresenceViewer===viewer){
     paintAccountPresence();
     paintProfileStaffEmblems();
     const ids=[...document.querySelectorAll(accountPresenceSelector)];
     const emblems=[...document.querySelectorAll('[data-wired-profile-staff-emblem]')];
     if(ids.every(badge=>accountPresenceStatuses.has(badge.dataset.accountPresence))&&emblems.every(badge=>profileStaffEmblemRoles.has(badge.dataset.wiredProfileStaffEmblem)))return;
    }
    queueAccountPresenceRefresh();
    return;
   }
  }
 }
}).observe(document.body,{childList:true,subtree:true});
window.setInterval(()=>void refreshAccountPresence(),30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueAccountPresenceRefresh();});
queueAccountPresenceRefresh();

function aiBotBadge(profile){
 return profile?.is_test_bot===true?' <span class="pill" style="color:#51f4ff;white-space:nowrap">AI Bot</span>':'';
}

function bindPreviewCommentControls(root){
 root.querySelectorAll('form').forEach(form=>{
  form.addEventListener('submit',event=>event.preventDefault());
  form.querySelectorAll('button,textarea,input').forEach(control=>control.disabled=true);
 });
 root.querySelectorAll('[data-show-reply]').forEach(button=>button.addEventListener('click',()=>{
  const reply=root.querySelector('[data-reply-form="'+CSS.escape(button.dataset.showReply)+'"]');
  if(reply)reply.hidden=!reply.hidden;
 }));
}
let globalProfilePreview=null;

function closeGlobalProfilePreview(reopenEditor=false){
 const preview=globalProfilePreview;
 if(!preview)return;
 globalProfilePreview=null;
 if(preview.editor&&!reopenEditor)preview.editor.remove();
 if(reopenEditor&&state.user?.id===preview.profile.id&&state.page===preview.page){
  render();
  window.scrollTo({top:preview.scrollTop,behavior:'instant'});
  if(preview.editor?.isConnected)preview.editor.showModal();
 }
}

function openGlobalProfilePreview(overrides={},editor=null){
 if(!state.user||!state.profile||(!editor&&document.querySelector('dialog[open]')))return;
 if(editor){
  editor.dataset.suspendForProfilePreview='';
  editor.close();
 }
 globalProfilePreview={
  page:state.page,scrollTop:window.scrollY,editor,
  profile:{...state.profile,id:state.user.id,displayRelationship:state.activeRelationship,
   comments:state.profileComments||[],...overrides}
 };
 render();
 window.scrollTo({top:0,behavior:'instant'});
}

function profileMusicMarkup(id,audioPath,videoPath,hideAudioPlayer=false){
 if(videoPath)return '<section class="profile-about" data-profile-music aria-label="Profile music video">'+
  '<video controls playsinline preload="none" aria-label="Profile music video" style="display:block;width:100%;max-width:640px" data-profile-video="'+escapeHTML(videoPath)+'"></video>'+
  '<p class="hint" role="status" hidden></p></section>';
 if(audioPath)return '<section class="profile-about" data-profile-music aria-label="Profile music"'+(hideAudioPlayer?' hidden style="display:none!important"':'')+'>'+
  '<audio'+(hideAudioPlayer?'':' controls')+' preload="none" aria-label="Profile music" style="width:100%;max-width:300px" data-profile-audio="'+escapeHTML(audioPath)+'"></audio>'+
  '<p class="hint" role="status" hidden></p></section>';
 if(!/^[A-Za-z0-9_-]{11}$/.test(id||""))return "";
 return '<section class="profile-about" data-profile-music aria-label="Profile music">'+
  wiredYouTubeMarkup({body:"https://youtu.be/"+id},"▶ Play")+'</section>';
}

function mountProfileMusicEditor(body,userId){
 const form=document.createElement("form");
 form.className="settings-form";
 form.innerHTML='<h3>Profile Music</h3><label class="field">YouTube link<input name="track" type="url" maxlength="2048"></label>'+
  '<button type="button" class="ghost" data-preview-track>Preview track</button> '+
  '<button type="submit" class="primary">Save track</button> '+
  '<button type="button" class="ghost" data-remove-track>Remove track</button>'+
  '<p class="hint" role="status"></p><div data-music-preview></div>';
 body.append(form);
 const input=form.elements.track;
 const status=form.querySelector('[role="status"]');
 const preview=form.querySelector("[data-music-preview]");
 const buttons=form.querySelectorAll("button");
 const remove=form.querySelector("[data-remove-track]");
 const url=id=>id?"https://youtu.be/"+id:"";
 input.value=url(state.profile?.music_youtube_id);
 remove.disabled=!state.profile?.music_youtube_id;
 const current=()=>form.isConnected&&state.user?.id===userId;
 function selectedTrack(){
  const id=wiredYouTubeId(input.value);
  if(!id)status.textContent="Enter a valid YouTube video link.";
  return id;
 }
 input.oninput=()=>{preview.replaceChildren();status.textContent="";};
 form.querySelector("[data-preview-track]").onclick=()=>{
  const id=selectedTrack();
  if(!id)return;
  status.textContent="";
  preview.innerHTML=profileMusicMarkup(id);
  bindWiredYouTube(preview,{playOnClick:true});
 };
 async function save(id){
  buttons.forEach(button=>button.disabled=true);
  input.disabled=true;
  try{
   const {data,error}=await sb.from("profiles").update({music_youtube_id:id})
    .eq("id",userId).select("music_youtube_id").single();
   if(error)throw error;
   if(state.user?.id===userId&&state.profile)state.profile.music_youtube_id=data.music_youtube_id;
   if(current()){
    input.value=url(data.music_youtube_id);
    preview.replaceChildren();
    status.textContent=id?"Profile track saved.":"Profile track removed.";
   }
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{
   if(current()){
    input.disabled=false;
    buttons.forEach(button=>button.disabled=false);
    remove.disabled=!state.profile?.music_youtube_id;
   }
  }
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const id=selectedTrack();
  if(id)void save(id);
 };
 remove.onclick=()=>void save(null);
}

const profileVideoBucket="profile-video";
const profileAudioBucket="profile-audio";
const profileAudioMaxMB=16;
const profileVideoMaxMB=25;
const profileAudioTypes={mp3:["audio/mpeg"],m4a:["audio/mp4","audio/x-m4a"]};

async function mountProfileMedia(root){
 const audio=root.querySelector("[data-profile-audio],[data-profile-video]");
 if(!audio)return;
 const videoPath=audio.dataset.profileVideo;
 const status=audio.nextElementSibling;
 function showError(){
  status.hidden=false;
  status.textContent=videoPath?"Unable to load this profile music video.":"Unable to load this profile track.";
 }
 audio.addEventListener("error",showError);
 try{
  const {data,error}=await sb.storage.from(videoPath?profileVideoBucket:profileAudioBucket).createSignedUrl(videoPath||audio.dataset.profileAudio,3600);
  if(!audio.isConnected)return;
  if(error)throw error;
  audio.src=data.signedUrl;
  const canAutoplay=()=>audio.isConnected;
  if(!canAutoplay())return;
  try{
   applyWiredAppAudio(audio);
   await audio.play();
  }catch(error){
   if(videoPath&&error.name==="NotAllowedError"&&canAutoplay()){
    audio.muted=true;
    await audio.play().catch(()=>{});
   }
  }
 }catch{
  if(audio.isConnected)showError();
 }
}

const appAudioMutedMedia=new WeakSet();
const appAudioShadowRoots=new WeakSet();
let appAudioPreference={key:null,enabled:true};
function wiredAppAudioEnabled(){
 const key='wired:app-audio:'+(state.user?.id||'guest');
 if(appAudioPreference.key!==key){
  let enabled=true;
  try{enabled=localStorage.getItem(key)!=='off';}catch{}
  appAudioPreference={key,enabled};
 }
 return appAudioPreference.enabled;
}
function applyWiredAppAudio(media){
 if(!(media instanceof HTMLMediaElement))return;
 if(!wiredAppAudioEnabled()){
  if(!media.muted){appAudioMutedMedia.add(media);media.muted=true;}
 }else if(appAudioMutedMedia.delete(media))media.muted=false;
}
function mountWiredAppAudioSetting(body){
 const section=document.createElement('section');
 section.className='settings-form';
 section.innerHTML='<label class="profile-audio-visibility"><span>App audio</span><span class="profile-audio-switch">'+
  '<input type="checkbox" role="switch" aria-describedby="wiredAppAudioHint"><span class="profile-audio-switch-track" aria-hidden="true"></span></span></label>'+
  '<p id="wiredAppAudioHint" class="hint">Turn off sound and music in WIRED on this device.</p>';
 body.append(section);
 const input=section.querySelector('input');
 input.checked=wiredAppAudioEnabled();
 input.addEventListener('change',()=>{
  appAudioPreference.enabled=input.checked;
  try{localStorage.setItem(appAudioPreference.key,input.checked?'on':'off');}catch{}
  refreshWiredAppAudio();
 });
}
function bindWiredAppAudioEvents(root){
 for(const event of ['play','volumechange'])root.addEventListener(event,event=>applyWiredAppAudio(event.target),true);
}
function applyWiredHyperbeamAudio(surface){
 const root=surface?.shadowRoot;
 if(!root)return;
 if(!appAudioShadowRoots.has(root)){
  appAudioShadowRoots.add(root);
  bindWiredAppAudioEvents(root);
 }
 root.querySelectorAll('audio,video').forEach(applyWiredAppAudio);
}
function refreshWiredAppAudio(){
 document.querySelectorAll('audio,video').forEach(applyWiredAppAudio);
 document.querySelectorAll('.wired-hyperbeam-surface').forEach(applyWiredHyperbeamAudio);
 document.querySelector('#wiredWatchParty')?.dispatchEvent(new Event('wired-app-audio-change'));
}
bindWiredAppAudioEvents(document);
window.addEventListener('storage',event=>{
 if(event.key!==appAudioPreference.key)return;
 appAudioPreference.key=null;
 refreshWiredAppAudio();
});

function mountProfileMediaEditor(body,userId,kind="audio"){
 const video=kind==="video", duel=kind==="duel";
 const column=duel?"duel_music_path":video?"music_video_path":"music_audio_path";
 const item=duel?"duel track":video?"music video":"track";
 const maxMB=video?profileVideoMaxMB:profileAudioMaxMB;
 const maxBytes=maxMB*1024*1024;
 const form=document.createElement("form");
 form.className="settings-form";
 form.innerHTML=(video?
  '<h3>Upload Music Video</h3><label class="field">Video file<input name="mediaFile" type="file" accept=".mp4,video/mp4" required></label>'+
  '<p class="hint">MP4, up to '+maxMB+' MB. An uploaded music video takes priority over profile audio and YouTube.</p>'+
  '<button class="primary" type="submit">Upload video</button> <button class="ghost" type="button" data-remove-audio>Remove uploaded video</button>':
  (duel?'':'<h3>Upload Profile Audio</h3>')+'<label class="field">Audio file<input name="mediaFile" type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a" required></label>'+
  '<p class="hint">MP3 or M4A, up to '+maxMB+' MB. '+(duel?'Your track loops during your duels and plays only for you.':'Upload tracks you have permission to use. An uploaded track takes priority over your YouTube link.')+'</p>'+
  '<button class="primary" type="submit">Upload track</button> <button class="ghost" type="button" data-remove-audio>Remove uploaded track</button>'+
  (duel?'':'<label class="profile-audio-visibility"><span>Hide audio player</span><span class="profile-audio-switch"><input type="checkbox" role="switch" name="hideAudioPlayer"><span class="profile-audio-switch-track" aria-hidden="true"></span></span></label><p class="hint" data-audio-visibility-status role="status"></p>'))+
  '<p class="hint" role="status"></p>';
 body.append(form);
 const input=form.elements.mediaFile;
 const submit=form.querySelector('[type="submit"]');
 const remove=form.querySelector("[data-remove-audio]");
 const status=form.querySelector('[role="status"]');
 remove.disabled=!state.profile?.[column];
 const hidePlayer=form.elements.hideAudioPlayer;
 if(hidePlayer){
  const feedback=form.querySelector('[data-audio-visibility-status]');
  hidePlayer.checked=state.profile?.hide_profile_audio_player===true;
  hidePlayer.addEventListener('change',async()=>{
   const hidden=hidePlayer.checked;
   hidePlayer.disabled=true;
   feedback.textContent='Saving…';
   try{
    const {data,error}=await sb.from('profiles').update({hide_profile_audio_player:hidden})
     .eq('id',userId).select('hide_profile_audio_player').single();
    if(error)throw error;
    if(state.user?.id===userId&&state.profile)state.profile.hide_profile_audio_player=data.hide_profile_audio_player;
    feedback.textContent='Audio player preference saved.';
   }catch(error){
    hidePlayer.checked=!hidden;
    feedback.textContent=errorText(error);
   }finally{
    hidePlayer.disabled=false;
   }
  });
 }
 async function save(file){
  const previous=state.profile?.[column]||null;
  let path=null;
  let contentType;
  if(file){
   const extension=file.name.split(".").pop().toLowerCase();
   const allowed=video?(extension==="mp4"?["video/mp4"]:null):profileAudioTypes[extension];
   if(!Array.isArray(allowed)){status.textContent=video?"Choose an MP4 video.":"Choose a file ending in .mp3 or .m4a.";return;}
   if(!file.size){status.textContent="This file is empty.";return;}
   if(file.size>maxBytes){status.textContent="This "+item+" is "+(file.size/1048576).toFixed(2)+" MB. The maximum is "+maxMB+" MB.";return;}
   const reportedType=(file.type||"").toLowerCase();
   const aliases=video?[]:extension==="mp3"?["audio/mp3","audio/x-mp3","audio/mpeg3","audio/x-mpeg-3"]:["audio/m4a","audio/x-mp4"];
   if(reportedType&&!allowed.includes(reportedType)&&!aliases.includes(reportedType)&&reportedType!=="application/octet-stream"){
    status.textContent="Unsupported file type: "+reportedType+(video?". Choose an MP4 video.":". Choose an MP3 or M4A track.");return;
   }
   path=userId+"/"+crypto.randomUUID()+"."+extension;
   contentType=allowed[0];
  }
  input.disabled=submit.disabled=remove.disabled=true;
  status.textContent=file?"Uploading "+item+"…":"Removing "+item+"…";
  const bucket=sb.storage.from(video?profileVideoBucket:profileAudioBucket);
  try{
   if(file){
    const {error}=await bucket.upload(path,file,{contentType,upsert:false});
    if(error)throw error;
   }
   let update=sb.from("profiles").update({[column]:path}).eq("id",userId);
   update=previous?update.eq(column,previous):update.is(column,null);
   const {data,error}=await update.select(column).maybeSingle();
   if(error)throw error;
   if(!data){
    if(path)await bucket.remove([path]);
    throw new Error("Your profile "+item+" changed in another session. Reload and try again.");
   }
   if(state.user?.id===userId&&state.profile){
    state.profile[column]=data[column];
    if(duel){
     const arena=body.closest('[data-duel-arena]');
     if(arena?.isConnected)void syncDuelMusic(arena,arena.dataset.duelMusicActive==="true");
    }
   }
   input.value="";
   status.textContent=path?"Profile "+item+" saved.":"Profile "+item+" removed.";
   if(previous){
    const {error:cleanupError}=await bucket.remove([previous]);
    if(cleanupError)status.textContent+=" The previous file could not be deleted.";
   }
  }catch(error){
   status.textContent=errorText(error);
  }finally{
   input.disabled=submit.disabled=false;
   remove.disabled=!state.profile?.[column];
  }
 }
 form.onsubmit=event=>{
  event.preventDefault();
  if(input.files[0])void save(input.files[0]);
 };
 remove.onclick=()=>void save(null);
}

function globalProfileBannerMarkup(url,classes="profile-cover"){
 return '<div class="'+classes+'" style="overflow:hidden">'+(url?'<img src="'+escapeHTML(url)+
  '" alt="" style="display:block;width:100%;height:100%;object-fit:cover">':'')+'</div>';
}

function profileBannerMarkup(cover,bannerId,theme,classes='profile-cover'){
 const image=profileArtworkUrl(bannerId,'banner')||cover;
 if(image)return globalProfileBannerMarkup(image,classes);
 if(theme==='orange-fruit-theme')return orangeGroveBanner(classes);
 const themedCover={
  'emo-kitty-theme':'emo-kitty-cover',
  'glitched-theme':'glitched-cover',
  'thorn-garden-theme':'thorn-garden-cover',
  'black-rose-theme':'black-rose-cover'
 }[theme];
 return themedCover?'<div class="'+classes+' '+themedCover+'"></div>':globalProfileBannerMarkup(null,classes);
}

function profileThemeClass(themeId){
 return themeId==='d703a32c-2257-4bb6-b18c-9f87d0fdc3a6'?'black-rose-theme':equippedCosmeticClass(themeId,'theme');
}

function profileNameplateClass(nameplateId,themeId){
 const art=equippedCosmeticClass(nameplateId,'nameplate')||({
  '706278b4-ad29-432c-8b91-1bfb713899bf':'black-rose-nameplate',
  '8028d5a4-d964-45e8-8241-fb00c652a42a':'orange-fruit-nameplate'
 }[nameplateId]||'');
 return [nameplateId?'equipped-nameplate':'',art,themeId?'equipped-violet-theme':''].filter(Boolean).join(' ');
}

const profileNameplateSelector='.profile-person :is(h2,h3).equipped-nameplate';
let profileNameplateFrame;
function scheduleProfileNameplateFit(){
 cancelAnimationFrame(profileNameplateFrame);
 profileNameplateFrame=requestAnimationFrame(()=>{
  for(const badge of document.querySelectorAll(profileNameplateSelector)){
   const parent=badge.parentElement;
   const parentStyle=getComputedStyle(parent);
   const available=parent.clientWidth-parseFloat(parentStyle.paddingLeft)-parseFloat(parentStyle.paddingRight);
   if(available<=0)continue;
   badge.style.removeProperty('font-size');
   const original=parseFloat(getComputedStyle(badge).fontSize);
   const label=badge.querySelector('.profile-nameplate-label');
   if(!label)badge.style.setProperty('max-width','none','important');
   const fits=()=>label
    ?label.getBoundingClientRect().width<=badge.clientWidth*.46
    :badge.getBoundingClientRect().width<=available;
   if(!fits()){
    let low=0,high=original;
    for(let i=0;i<9;i++){
     const mid=(low+high)/2;
     badge.style.setProperty('font-size',mid+'px','important');
     if(fits())low=mid;else high=mid;
    }
    badge.style.setProperty('font-size',low+'px','important');
   }
   badge.style.removeProperty('max-width');
  }
 });
}
new MutationObserver(records=>{
 if(records.some(record=>Array.from(record.addedNodes).some(node=>
  node.nodeType===Node.ELEMENT_NODE&&(node.matches(profileNameplateSelector)||node.querySelector(profileNameplateSelector))
 )))scheduleProfileNameplateFit();
}).observe(document.body,{childList:true,subtree:true});
window.addEventListener('resize',scheduleProfileNameplateFit);
document.fonts?.ready.then(scheduleProfileNameplateFit);

function profileMemberNameMarkup(profile,fallback='WIRED member'){
 const color=/^#[0-9a-f]{6}$/i.test(profile?.nickname_color||'')?profile.nickname_color:'inherit';
 const name=profile?.display_name||profile?.username||fallback;
 const classes=profileNameplateClass(profile?.equipped_nameplate_item_id,profile?.equipped_theme_item_id);
 const illustrated=classes.split(' ').some(name=>/^(citrus|glitched|emo-kitty|thorn-garden)-nameplate$/.test(name));
 const label='<span style="color:'+color+'">'+escapeHTML(name)+'</span>'+aiBotBadge(profile)+
  (profile?.id_verified?' <span class="pill">✓ Verified</span>':'');
 return '<h3 class="wired-profile-member-name '+classes+'">'+
  (illustrated?'<span class="profile-nameplate-label">'+label+'</span>':label)+'</h3>';
}

function renderMemberProfile(p=state.viewingProfile,v=$('view'),preview=false){
 if(!p)return;
 if(p.wiredBlocked){v.innerHTML='<button type="button" class="link" id="backBlockedProfile">← Back</button><section class="card"><h2>Blocked</h2><p>You blocked this member across WIRED.</p><button type="button" class="ghost" id="profileBlockBtn">Blocked</button></section>';v.querySelector('#backBlockedProfile').onclick=()=>openProfilePage(state.profileReturnPage==='profile-blocked'?'profile-blocked':'people');v.querySelector('#profileBlockBtn')?.addEventListener('click',()=>toggleWiredBlock(p.id));return;}
 const theme=profileThemeClass(p.equipped_theme_item_id);
 const coverMarkup=profileBannerMarkup(p.cover_url,p.equipped_banner_item_id,theme,'profile-cover');
 const avatar=profilePortraitMarkup(p.avatar_url,p.equipped_frame_item_id,'Profile photo',p.id);
 v.innerHTML='<div class="wired-global-profile-toolbar"><button type="button" class="link" id="backMemberProfile">← Back</button></div><section class="card profile-custom-card profile-unified-card wired-shared-global-profile '+(p.equipped_theme_item_id?'equipped-profile-theme ':'')+theme+' '+profileBackgroundClass(p.equipped_background_item_id)+'">'+coverMarkup+'<div class="profile-unified-content"><div class="wired-global-profile-card-actions">'+profileActionsMarkup(false,false,false,p)+'</div><div class="profile-person">'+avatar+'<div class="wired-member-identity">'+profileMemberNameMarkup(p)+relationshipSubtitleMarkup(p.displayRelationship,false)+'</div></div>'+relationshipMarkup(p)+profileYokaiMarkup(p.companion,false,true)+'<section class="profile-about"><h3>About Me</h3><p>'+escapeHTML(p.bio||'This member hasn’t added a biography yet.')+'</p></section>'+profileMusicMarkup(p.music_youtube_id,p.music_audio_path,p.music_video_path,p.hide_profile_audio_player)+profileCommentsMarkup(p.id,p.comments,'profile',{profile:p,preview})+'</div></section>';
 void paintProfileBackground(v.querySelector('.profile-custom-card'),profileBackgroundClass(p.equipped_background_item_id)?null:p.background_image_path);
 bindWiredYouTube(v,{playOnClick:true,autoplayProfileMusic:true});
 void mountProfileMedia(v);
 const quick=document.createElement('div');quick.className='profile-social-actions wired-member-social-tabs';
 quick.innerHTML=['Followers','Following','Friends'].map((label,i)=>'<button type="button" class="ghost small" data-member-social="'+['followers','following','friends'][i]+'">'+label+'</button>').join('');
 const companionSection=v.querySelector('.profile-yokai-card, .profile-companion, .profile-yokai, .bonded-companion, .profile-yokai-section, .profile-companion-section');
 if(companionSection)companionSection.before(quick);else (v.querySelector('.profile-about')||v.querySelector('.profile-person'))?.before(quick);
 const actions=document.createElement('div');
 actions.className='wired-member-quick-actions';
 actions.innerHTML='<button type="button" class="small" data-member-quick-follow>'+(p.isFollowing?'Unfollow':'Follow')+'</button>'+
  '<button type="button" class="small" data-member-quick-chat>Chat</button>';
 quick.before(actions);
 mountLinkedCommunities(v,p.id,false,preview);
 if(preview){
  v.querySelector('#backMemberProfile').textContent='Close preview';
  v.querySelector('#backMemberProfile').addEventListener('click',()=>closeGlobalProfilePreview(true));
  v.querySelectorAll('button:not(#backMemberProfile):not([data-load-youtube]):not([data-show-reply])').forEach(button=>{
   button.disabled=true;
   button.style.opacity='1';
  });
  bindPreviewCommentControls(v);
  void loadProfileCommentImages(v);
  return;
 }
 attachProfileCommentHandlers(p.id);
 bindBondedChallenge(v,p,p.companion);
 actions.querySelector('[data-member-quick-follow]').onclick=()=>void toggleFollow(p.id);
 actions.querySelector('[data-member-quick-chat]').onclick=()=>void startDMByUsername(p.username);
 quick.querySelectorAll('[data-member-social]').forEach(el=>el.addEventListener('click',()=>openViewedMemberSocial(p.id,el.dataset.memberSocial)));
 $('backMemberProfile')?.addEventListener('click',()=>{if(wiredRouteHistory.length)void wiredGoBack();else nav('people');});

 v.querySelectorAll('[data-relationship-partner]').forEach(button=>{
  button.addEventListener('click',()=>void openMemberProfile(button.dataset.relationshipPartner));
 });
 bindProfileActions(v,p);
 $('relationshipAcceptBtn')?.addEventListener('click',()=>relationshipAction(p.relationshipRequest.id,'accepted'));
 $('relationshipDeclineBtn')?.addEventListener('click',()=>relationshipAction(p.relationshipRequest.id,'declined'));
 $('relationshipCancelBtn')?.addEventListener('click',()=>relationshipAction(p.relationshipRequest.id,'ended'));
}
async function toggleFollow(userId){
 try{const {data:existing,error}=await sb.from('profile_follows').select('follower_id').eq('follower_id',state.user.id).eq('following_id',userId).maybeSingle();if(error)throw error;
 if(existing){const {error:e}=await sb.from('profile_follows').delete().eq('follower_id',state.user.id).eq('following_id',userId);if(e)throw e;}else{const {error:e}=await sb.from('profile_follows').insert({follower_id:state.user.id,following_id:userId});if(e)throw e;}
 if(state.viewingProfile?.id===userId){state.viewingProfile.isFollowing=!existing;renderMemberProfile();await loadProfileSocial();}else{toast(existing?'Unfollowed profile.':'Following profile.');await loadPeople();}
 }catch(e){toast(errorText(e));}
}
async function handleProfileFriend(p){
 try{const fr=p.friendRequest;if(fr?.status==='accepted'){await startDMByUsername(p.username);return;}
 if(fr?.status==='pending'&&fr.recipient_id===state.user.id){const {error}=await sb.from('friend_requests').update({status:'accepted',updated_at:new Date().toISOString()}).eq('id',fr.id);if(error)throw error;toast('Friend request accepted.');}
 else if(fr?.status==='pending'){toast('Friend request already sent.');return;}
 else{const {error}=await sb.from('friend_requests').insert({sender_id:state.user.id,recipient_id:p.id,status:'pending'});if(error)throw error;toast('Friend request sent.');}
 await openMemberProfile(p.id);
 }catch(e){toast(errorText(e));}
}
async function startDMByUsername(username){
 try{
  const d=await api('/threads/dm','POST',{username});
  if(d.request_sent){toast(d.pending?'Chat request already pending.':'Chat request sent.');return;}
  state.deletedThreadIds?.delete(String(d.id));
  state.page='chats';
  await loadThreads();
  await openThread(d.id);
 }catch(e){toast(errorText(e));}
}
async function startCommunityDM(memberId,communityId){
 try{
  const result=await api('/threads/dm','POST',{user_id:memberId,community_id:communityId});
  if(result.request_sent){
   toast(result.pending?'Chat request already pending.':'Community chat request sent.');
   return;
  }
  if(state.activeCommunity?.id!==communityId)return;
  await openCommunitySection('chats');
  await loadThreads();
  await openThread(result.id);
 }catch(error){toast(errorText(error));}
}
let discoverPeopleSearchTimer;
function searchDiscoverPeople(query){
 clearTimeout(discoverPeopleSearchTimer);
 const userId=state.user?.id;
 const term=query.trim();
 const search={userId,term,status:"loading",results:[]};
 state.discoverPeopleSearch=search;
 renderDiscoverPeople();
 if(userId)discoverPeopleSearchTimer=setTimeout(()=>loadDiscoverPeopleSearch(search),term?250:0);
}
async function loadDiscoverPeopleSearch(search, more=false){
 if(state.discoverPeopleSearch!==search||state.user?.id!==search.userId||search.pending)return;
 search.pending=true;
 const offset=more?search.offset||0:0;
 try{
  const query=sb.from("profiles").select("id,username,bio,avatar_url,id_verified,is_test_bot")
    .neq("id",search.userId).order("created_at",{ascending:false,nullsFirst:false}).order("id");
  if(search.term)query.ilike("username","%"+search.term+"%");
  const pageSize=search.term?24:5;
  const [{data,error}]=await Promise.all([
   query.range(offset,offset+pageSize),
   (offset===0?refreshGlobalMemberConnections():Promise.resolve()).catch(error=>console.warn("Could not load member connections",error))
  ]);
  if(error)throw error;
  if(state.discoverPeopleSearch!==search||state.user?.id!==search.userId)return;
  const rows=data||[], page=rows.slice(0,pageSize);
  search.results=more?[...new Map([...search.results,...page].map(p=>[p.id,p])).values()]:page;
  search.offset=offset+page.length;
  search.hasMore=rows.length>pageSize;
  search.status="ready";search.moreError=false;
 }catch{
  if(more)search.moreError=true;else search.status="error";
 }finally{
  search.pending=false;
  if(state.discoverPeopleSearch===search&&state.user?.id===search.userId)renderDiscoverPeople();
 }
}
async function loadPeople(){
 if(!state.user)return;
 try{const [profiles,requests]=await Promise.all([
  sb.from('profiles').select('id,username,bio,avatar_url,id_verified,is_test_bot').neq('id',state.user.id).order('username').limit(100),
  sb.from('friend_requests').select('id,sender_id,recipient_id,status,created_at').or('sender_id.eq.'+state.user.id+',recipient_id.eq.'+state.user.id).order('created_at',{ascending:false}).limit(100)
 ]);
 if(profiles.error)throw profiles.error;if(requests.error)throw requests.error;
 state.people=profiles.data||[];
 const {data:following,error:followError}=await sb.from('profile_follows').select('following_id').eq('follower_id',state.user.id);if(followError)throw followError;state.peopleFollowing=new Set((following||[]).map(x=>x.following_id));
 const rows=requests.data||[];
 const accepted=rows.filter(x=>x.status==='accepted');const incoming=rows.filter(x=>x.status==='pending'&&x.recipient_id===state.user.id);const outgoing=rows.filter(x=>x.status==='pending'&&x.sender_id===state.user.id);
 const ids=[...new Set([...accepted.map(x=>x.sender_id===state.user.id?x.recipient_id:x.sender_id),...incoming.map(x=>x.sender_id),...outgoing.map(x=>x.recipient_id)])];
 const {data:names,error:nameError}=ids.length?await sb.from('profiles').select('id,username,avatar_url').in('id',ids):{data:[],error:null};if(nameError)throw nameError;
 const map=new Map((names||[]).map(x=>[x.id,x]));
 state.friends=accepted.map(x=>({...x,person:map.get(x.sender_id===state.user.id?x.recipient_id:x.sender_id)}));
 state.incomingRequests=incoming.map(x=>({...x,person:map.get(x.sender_id)}));
 state.outgoingRequests=outgoing.map(x=>({...x,person:map.get(x.recipient_id)}));
 if(state.page==='people')render();
 }catch(e){toast(errorText(e));}
}
async function respondFriendRequest(id,status){try{const {error}=await sb.from('friend_requests').update({status,updated_at:new Date().toISOString()}).eq('id',id);if(error)throw error;toast(status==='accepted'?'Friend added.':'Request declined.');await loadPeople();}catch(e){toast(errorText(e));}}
function renderPeople(){
 if(!state.user){$('view').innerHTML='<div class="empty">Log in to discover global WIRED profiles and connect with members.</div>';return;}
 const q=state.peopleQuery.trim().toLowerCase();const results=(state.peopleSearchResults||state.people).filter(p=>String(p.username||'').toLowerCase().includes(q));
 const personCard=p=>{const fr=[...state.incomingRequests,...state.outgoingRequests,...state.friends].find(x=>x.sender_id===p.id||x.recipient_id===p.id);const isFollowing=state.peopleFollowing?.has(p.id);const avatar=p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W';return '<article class="card people-card"><button class="people-person" data-person="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+avatar+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.username||'WIRED member')+'</b>'+aiBotBadge(p)+'<small>'+escapeHTML(p.bio||'WIRED member')+'</small></span></button><div class="people-actions"><button class="ghost" data-follow="'+escapeHTML(p.id)+'">'+(isFollowing?'Following':'＋ Follow')+'</button><button class="ghost" data-friend="'+escapeHTML(p.id)+'">'+(fr?.status==='accepted'?'Friends':fr?.status==='pending'?(fr.sender_id===state.user.id?'Requested':'Accept request'):'Add friend')+'</button></div></article>';};
 const list=(rows,empty,allowResponse=false)=>rows.length?rows.map(x=>'<div class="people-request"><span>'+escapeHTML(x.person?.username||'WIRED member')+'</span>'+(allowResponse&&x.status==='pending'?'<button class="ghost" data-accept="'+x.id+'">Accept</button><button class="ghost" data-decline="'+x.id+'">Decline</button>':'')+'</div>').join(''):'<div class="empty">'+empty+'</div>';
 const v=$('view');v.innerHTML='<div class="section-head"><h2>Global Members</h2><p>Find and connect with WIRED members everywhere.</p></div><label class="field">Search profiles<input id="peopleSearch" type="search" value="'+escapeHTML(state.peopleQuery)+'" placeholder="Search usernames"></label><div class="people-grid">'+results.map(personCard).join('')+'</div><div class="section-head"><h2>Friend Requests</h2></div><div class="card"><h3>Incoming</h3>'+list(state.incomingRequests,'No incoming requests.',true)+'<h3>Sent</h3>'+list(state.outgoingRequests,'No pending requests sent.')+'</div><div class="section-head"><h2>Your Friends</h2></div><div class="card">'+(state.friends.length?state.friends.map(x=>'<div class="people-request"><span>'+escapeHTML(x.person?.username||'WIRED member')+'</span><button class="ghost" data-chat="'+escapeHTML(x.person?.username||'')+'">Message</button></div>').join(''):'<div class="empty">Your accepted friends will appear here.</div>')+'</div>';
 $('peopleSearch')?.addEventListener('input',e=>{state.peopleQuery=e.target.value;renderPeople();const el=$('peopleSearch');el?.focus();el?.setSelectionRange(state.peopleQuery.length,state.peopleQuery.length);});
 v.querySelectorAll('[data-person]').forEach(b=>b.addEventListener('click',()=>openMemberProfile(b.dataset.person)));
 v.querySelectorAll('[data-follow]').forEach(b=>b.addEventListener('click',()=>toggleFollow(b.dataset.follow)));
 v.querySelectorAll('[data-friend]').forEach(b=>b.addEventListener('click',()=>{const p=state.people.find(x=>x.id===b.dataset.friend);if(p)openMemberProfile(p.id).then(()=>handleProfileFriend(state.viewingProfile));}));
 v.querySelectorAll('[data-accept]').forEach(b=>b.addEventListener('click',()=>respondFriendRequest(b.dataset.accept,'accepted')));
 v.querySelectorAll('[data-decline]').forEach(b=>b.addEventListener('click',()=>respondFriendRequest(b.dataset.decline,'declined')));
 v.querySelectorAll('[data-chat]').forEach(b=>b.addEventListener('click',()=>startDMByUsername(b.dataset.chat)));
}
const profileBackgroundBucket="profile-backgrounds";

async function paintProfileBackground(card,path){
 if(!card)return;
 card.dataset.profileBackground=path||"";
 card.style.removeProperty("background");
 if(!path)return;
 const {data,error}=await sb.storage.from(profileBackgroundBucket).createSignedUrl(path,3600);
 if(error||card.dataset.profileBackground!==path)return;
 const background='linear-gradient(#00000070,#000000a6),url('+JSON.stringify(data.signedUrl)+') center top / cover no-repeat #000000';
 card.style.setProperty("background",background,"important");
}

function mountBackgroundEditor(root,userId,communityId,path,onSaved){
 const form=document.createElement("div");
 form.className="settings-form";
 form.innerHTML='<label class="field">Choose background image<input name="backgroundImage" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
  '<p class="hint">JPG, PNG, WEBP or GIF up to 10 MB. Equipped background cosmetics display over your uploaded image.</p>'+
  '<div><button type="button" class="primary" data-save-background>Save Background</button> <button type="button" class="ghost" data-remove-background>Remove Background</button></div><p role="status"></p>';
 root.append(form);
 const input=form.querySelector('[name="backgroundImage"]');
 const submit=form.querySelector('[data-save-background]');
 const remove=form.querySelector('[data-remove-background]');
 const status=form.querySelector('[role="status"]');
 remove.disabled=!path;
 async function save(file){
  if(state.user?.id!==userId||submit.disabled)return;
  const previous=path||null;
  const bucket=sb.storage.from(profileBackgroundBucket);
  const table=communityId?"community_profiles":"profiles";
  let next=null;
  input.disabled=submit.disabled=remove.disabled=true;
  status.textContent=file?"Uploading background…":"Removing background…";
  try{
   if(file){
    checkProfileImage(file);
    if(!file.size)throw new Error("Choose a nonempty image.");
    if(communityId&&!previous){
     const {error}=await sb.from(table).upsert({
      community_id:communityId,user_id:userId,nickname:(state.profile?.username||"Member").slice(0,40)
     },{onConflict:"community_id,user_id",ignoreDuplicates:true});
     if(error)throw error;
    }
    const extension={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"}[file.type];
    next=userId+"/"+(communityId||"global")+"/"+crypto.randomUUID()+"."+extension;
    const {error}=await bucket.upload(next,file,{contentType:file.type,upsert:false});
    if(error)throw error;
   }
   let update=sb.from(table).update({background_image_path:next});
   update=communityId?update.eq("community_id",communityId).eq("user_id",userId):update.eq("id",userId);
   update=previous?update.eq("background_image_path",previous):update.is("background_image_path",null);
   const {data,error}=await update.select("background_image_path").maybeSingle();
   if(error)throw error;
   if(!data){
    if(next)await bucket.remove([next]);
    throw new Error("The profile changed. Reopen the editor and try again.");
   }
   path=data.background_image_path;
   if(state.user?.id===userId){
    if(communityId){
     onSaved?.(path);
     }else if(state.profile){
     state.profile.background_image_path=path;
     onSaved?.(path);
     if(state.page==="profile"&&!profileBackgroundClass(state.profile.equipped_background_item_id)){
      void paintProfileBackground($("view")?.querySelector(".profile-unified-card"),path);
     }
    }
   }
   input.value="";
   status.textContent=path?"Background saved.":"Background removed.";
   if(previous){
    const {error:cleanupError}=await bucket.remove([previous]);
    if(cleanupError)status.textContent+=" The previous image could not be deleted.";
   }
  }catch(error){status.textContent=errorText(error);}
  finally{input.disabled=submit.disabled=false;remove.disabled=!path;}
 }
 submit.onclick=()=>{if(input.files[0])void save(input.files[0]);else status.textContent="Choose a background image first.";};
 remove.onclick=()=>void save(null);
}

function checkProfileImage(file){
 if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type))throw new Error("Choose a JPG, PNG, WEBP, or GIF image.");
 if(file.size>10*1024*1024)throw new Error("Images must be under 10 MB each.");
}
function mountAestheticBannerEditor(root,userId,communityId,cover,onSaved){
 root.innerHTML='<label class="field">Choose banner image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
  '<p class="hint">JPG, PNG, WEBP or GIF up to 10 MB. An equipped banner takes precedence over your upload.</p>'+
  '<div class="card-actions"><button type="button" class="primary" data-save-banner>Save Banner</button></div><p role="status"></p>';
 const input=root.querySelector('input'),button=root.querySelector('[data-save-banner]'),status=root.querySelector('[role="status"]');
 button.onclick=async()=>{
  const file=input.files?.[0];
  if(!file){status.textContent='Choose a banner image first.';return;}
  if(button.disabled||state.user?.id!==userId)return;
  button.disabled=input.disabled=true;
  status.textContent='Uploading banner…';
  const bucket=sb.storage.from('profile-media');
  let path=null,saved=false;
  try{
   checkProfileImage(file);
   if(!file.size)throw new Error('Choose a nonempty image.');
   const table=communityId?'community_profiles':'profiles';
   if(communityId&&!cover){
    const {error}=await sb.from(table).upsert({
     community_id:communityId,user_id:userId,nickname:(state.profile?.username||'Member').slice(0,40)
    },{onConflict:'community_id,user_id',ignoreDuplicates:true});
    if(error)throw error;
   }
   const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[file.type];
   const prefix=communityId?userId+'/communities/'+communityId+'/':userId+'/';
   path=prefix+'cover-'+crypto.randomUUID()+'.'+extension;
   const {error:uploadError}=await bucket.upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
   if(uploadError){path=null;throw uploadError;}
   if(state.user?.id!==userId)throw new Error('Your session changed. Reopen the editor and try again.');
   const url=bucket.getPublicUrl(path).data.publicUrl;
   let update=sb.from(table).update(communityId?{cover_url:url,updated_at:new Date().toISOString()}:{cover_url:url});
   update=communityId?update.eq('community_id',communityId).eq('user_id',userId):update.eq('id',userId);
   update=cover?update.eq('cover_url',cover):update.is('cover_url',null);
   const {data,error}=await update.select('cover_url').maybeSingle();
   if(error)throw error;
   if(!data)throw new Error('The banner changed. Reopen the editor and try again.');
   saved=true;
   cover=data.cover_url;
   if(state.user?.id===userId)onSaved(cover);
   input.value='';
   status.textContent='Banner saved.';
  }catch(error){
   if(path&&!saved&&state.user?.id===userId)await bucket.remove([path]).catch(()=>{});
   status.textContent=errorText(error);
  }finally{button.disabled=input.disabled=false;}
 };
}

async function removeGlobalProfileBanner(banner){
 const userId=state.user?.id, cover=state.profile?.cover_url;
 if(!userId||!cover)return;
 const picker=banner.querySelector("#globalBannerPicker");
 const remove=banner.querySelector("#globalBannerRemove");
 const input=banner.querySelector("#wiredCoverUpload");
 if(input.disabled)return;
 input.disabled=picker.disabled=remove.disabled=true;
 try{
  const {data,error}=await sb.from("profiles").update({cover_url:null})
   .eq("id",userId).eq("cover_url",cover).select("cover_url").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("The banner changed. Reopen Edit Profile and try again.");
  if(state.user?.id!==userId)return;
  state.profile.cover_url=data.cover_url;
  banner.querySelector("#globalBannerPreview").replaceChildren();
  picker.textContent="Upload banner image";
  remove.hidden=true;
  toast("Profile banner removed.");
 }catch(err){
  if(state.user?.id===userId)toast(errorText(err));
 }finally{
  input.disabled=picker.disabled=remove.disabled=false;
 }
}
async function uploadProfileImage(event,kind){
 const input=event.target,userId=state.user?.id,file=input.files?.[0];
 if(!file||!userId)return;
 const picker=input.id==="wiredCoverUpload"?$("globalBannerPicker"):null;
 input.disabled=true;
 if(picker)picker.disabled=true;
 try{checkProfileImage(file);const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];
 const path=userId+"/"+kind+"-"+crypto.randomUUID()+"."+ext;
 const {error:upErr}=await sb.storage.from("profile-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(upErr)throw upErr;
 const url=sb.storage.from("profile-media").getPublicUrl(path).data.publicUrl;
 if(state.user?.id!==userId)return;
 const field=kind==="avatar"?"avatar_url":"cover_url";const {error}=await sb.from("profiles").update({[field]:url}).eq("id",userId);if(error)throw error;
 if(state.user?.id!==userId)return;
 state.profile={...(state.profile||{}),[field]:url};
 if(picker?.isConnected){
  $("globalBannerPreview").innerHTML=globalProfileBannerMarkup(url);
  picker.textContent="Change banner image";
  $("globalBannerRemove").hidden=false;
 }else{
  render();
 }
 toast(kind==="avatar"?"Profile photo saved!":"Profile banner saved!");
 }catch(err){if(state.user?.id===userId)toast(errorText(err));}finally{
  input.value="";
  input.disabled=false;
  if(picker)picker.disabled=false;
 }
}
let communityListRequest=0;
let featuredCommunityList={userId:null,ids:[]};
let featuredCommunityRevision=0;
async function fetchFeaturedCommunityIds(){
 const {data,error}=await sb.from('featured_communities').select('community_id').order('position');
 if(error)throw error;
 return data.map(row=>row.community_id);
}
async function loadCommunities(){
  const request=++communityListRequest;
  const featuredRevision=featuredCommunityRevision;
  const userId=state.user?.id;
  if(!userId){state.communities=[];return;}
  const [data,featuredIds]=await Promise.all([
   api("/communities"),
   fetchFeaturedCommunityIds().catch(error=>{console.warn('Featured communities unavailable',error);return null;})
  ]);
  if(request!==communityListRequest||state.user?.id!==userId)return;
  state.communities=data.items||[];
  if(featuredIds&&featuredRevision===featuredCommunityRevision)featuredCommunityList={userId,ids:featuredIds};
}
let wiredMaintenance=null;
let wiredMaintenanceRequest=0;
let wiredMaintenanceNotice=null;
const wiredMaintenancePaused=()=>Boolean(wiredMaintenance?.enabled&&!wiredMaintenance.can_manage);

function applyWiredMaintenance(status){
 const wasPaused=wiredMaintenancePaused();
 wiredMaintenance=status;
 if(!wiredMaintenancePaused()){
  wiredMaintenanceNotice?.close();
  if(wasPaused&&!status.enabled)location.reload();
  return;
 }
 if(!wiredMaintenanceNotice?.open){
  const dialog=document.createElement("dialog");
  dialog.className="card wired-profile-report-dialog";
  dialog.setAttribute("aria-label","WIRED maintenance");
  dialog.innerHTML='<h2>WIRED is under maintenance</h2><p data-maintenance-notice></p><button class="ghost" type="button" data-maintenance-account></button>';
  dialog.addEventListener("cancel",event=>event.preventDefault());
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
  wiredMaintenanceNotice=dialog;
 }
 const notice=wiredMaintenanceNotice;
 const message=notice.querySelector("[data-maintenance-notice]");
 if(message.textContent!==status.message)message.textContent=status.message;
 const account=notice.querySelector("[data-maintenance-account]");
 const label=state.user?"Sign out":"Owner sign in";
 if(account.textContent!==label)account.textContent=label;
 account.onclick=()=>{
  if(state.user)void logout().then(refreshWiredMaintenance).catch(error=>toast(errorText(error)));
  else openAuth();
 };
}

async function refreshWiredMaintenance(){
 const request=++wiredMaintenanceRequest;
 try{
  const {data,error}=await sb.rpc("wired_maintenance_status",{},{get:true});
  if(error)throw error;
  if(data&&request===wiredMaintenanceRequest)applyWiredMaintenance(data);
 }catch(error){console.warn("Maintenance status unavailable",error);}
}

function openWiredMaintenanceSettings(){
 if(!wiredMaintenance?.can_manage||!state.user)return;
 const userId=state.user.id;
 const dialog=openProfileReportDialog("Maintenance Mode",`<form class="settings-form">
  <label><input type="checkbox" name="enabled"> Pause member activity</label>
  <label class="field">Maintenance notice<textarea name="message" required maxlength="400" rows="4"></textarea></label>
  <p class="hint">Members will see this notice until you turn maintenance mode off.</p>
  <button class="primary" type="submit">Save maintenance settings</button>
  <p class="hint" role="status"></p></form>`);
 const form=dialog.querySelector("form");
 const {enabled,message}=form.elements;
 const submit=form.querySelector('[type="submit"]');
 const status=form.querySelector('[role="status"]');
 enabled.checked=wiredMaintenance.enabled;
 message.value=wiredMaintenance.message;
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||state.user?.id!==userId)return;
  const notice=message.value.trim();
  if(!notice){status.textContent="Enter a maintenance notice.";return;}
  submit.disabled=true;
  enabled.disabled=message.disabled=true;
  try{
   const {data,error}=await sb.rpc("set_wired_maintenance",{p_enabled:enabled.checked,p_message:notice});
   if(error)throw error;
   if(state.user?.id!==userId)return;
   ++wiredMaintenanceRequest;
   applyWiredMaintenance(data);
   if(dialog.open)status.textContent=data.enabled?"Maintenance mode is on.":"Maintenance mode is off.";
  }catch(error){if(dialog.open)status.textContent=errorText(error);}
  finally{
   enabled.disabled=message.disabled=false;
   submit.disabled=false;
  }
 };
}

let wiredStaffAccess=false;
let wiredStaffUserId=null;
const canManageFeaturedCommunities=()=>wiredStaffAccess&&wiredStaffUserId===state.user?.id;
async function refreshWiredStaffAccess(){
 const userId=state.user?.id;
 if(userId){
  const {data,error}=await sb.rpc("is_wired_staff");
  if(state.user?.id!==userId)return;
  wiredStaffAccess=!error&&data===true;
 }else wiredStaffAccess=false;
 wiredStaffUserId=userId;
 document.querySelectorAll('.tab[data-page="bugs"],.tab[data-page="features"]').forEach(tab=>tab.hidden=!wiredStaffAccess);
 if(!wiredStaffAccess&&(state.page==="bugs"||state.page==="features"))state.page="home";
}
async function refreshUser(){
  const {data:{session}}=await sb.auth.getSession();
  state.user=session?.user||null;
  await refreshWiredMaintenance();
  if(wiredMaintenancePaused())return;
  if(state.user){await loadGlobalStore().catch(e=>console.warn('Wallet refresh unavailable',e));await loadProfile().catch(()=>{});await loadCommunities().catch(()=>{});await loadProfileSocial().catch(e=>console.warn("Profile social data unavailable",e));await loadGlobalNotifications().catch(e=>console.warn("Notifications unavailable",e));subscribeGlobalNotifications();subscribeFriendGifts();subscribeRelationshipEnds();subscribeCommunityRelationshipEnds();await loadRelationshipData().catch(e=>console.warn("Relationship data unavailable",e));}
  else {if(wiredGiftChannel){sb.removeChannel(wiredGiftChannel);wiredGiftChannel=null;}document.getElementById('wiredFriendGiftPopup')?.remove();wiredGiftPopupActive=false;if(state.relationshipEndChannel){sb.removeChannel(state.relationshipEndChannel);state.relationshipEndChannel=null;}state.relationshipEndPopup=null;document.getElementById("relationshipEndOverlay")?.remove();state.profile=null;state.communities=[];}
  await refreshWiredStaffAccess();
  if(!wiredRestoringRoute)render();
}
function updateCommunityNavigation(){
 const accountButton=$("accountBtn");if(accountButton)accountButton.textContent=state.user?"My account":"Log in";updateNotificationBell();
 const inside=state.page==='community'&&!!state.activeCommunity;
 updateCommunitySidebar();
 const labels={home:inside?'Community Home':'Home',chats:inside?'Community Chats':'Chats',profile:inside?'Community Profile':'Me'};
 for(const [page,label] of Object.entries(labels)){
  const button=document.querySelector('.tab[data-page="'+page+'"]');if(!button)continue;
  const textNode=Array.from(button.childNodes).find(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim());
  if(page==='profile'){const span=button.querySelector('.community-nav-label');if(span)span.textContent=label;else{button.innerHTML='<span class="me-tab-symbol" aria-hidden="true">✌︎</span><span class="community-nav-label">'+label+'</span>';}}
  else if(textNode)textNode.textContent=label;
  else button.textContent=label;
 }
}
function handleCommunityNavigation(page){
 if(state.page!=='community'||!state.activeCommunity||!['home','chats','profile'].includes(page))return false;
 if(page==='home'){openCommunitySection('latest');return true;}
 if(page==='profile'){
  if(!state.activeCommunityRole){toast('Join this community to create your community profile.');return true;}
  openCommunitySection('profile');
  return true;
 }
 if(page==='chats'){
  if(!state.activeCommunityRole){toast('Join this community to use Community Chats.');return true;}
  openCommunitySection('chats');
  return true;
 }
 return false;
}
function goGlobalHome(){if(state.page==='community'){state.page='home';try{sessionStorage.removeItem('wired:lastCommunityProfile');}catch{}}nav('home');window.scrollTo({top:0,behavior:'smooth'});}
document.querySelector('.brand')?.addEventListener('click',event=>{event.preventDefault();goGlobalHome();});
function nav(page,{chatSection=state.globalChatSection,loadChatInbox=true,storeSection="home",giftTarget=null,sanctuaryView="home",sanctuaryCompanionId=null,discoveryMode=""}={}){closeGlobalProfilePreview();try{sessionStorage.removeItem("wired:openedMember");sessionStorage.removeItem("wired:sanctuaryView");}catch(e){}if(page==="discover")page="home";if(page==="home")state.discoveryMode=discoveryMode;if(page==="chats"){state.globalChatSection=chatSection;try{sessionStorage.setItem("wired:globalChatSection",chatSection);}catch(e){}}if(page==="pets"){state.yokaiSanctuaryView=sanctuaryView;state.yokaiListingCompanionId=sanctuaryCompanionId;}if(page==="store"){wiredGiftTarget=storeSection==="gifts"?giftTarget:null;wiredStoreSection=storeSection;try{sessionStorage.setItem("wired:storeSection",storeSection);}catch(e){}}if(!wiredBackBusy&&!wiredRestoringRoute&&handleCommunityNavigation(page))return;if((page==="bugs"||page==="features")&&!wiredStaffAccess)return;if(page==="notifications"){openNotifications();return;}state.page=page;state.activeCommunity=null;state.communityProfileId=null;state.activeThread=null;updateCommunityNavigation();try{sessionStorage.setItem("wired:lastPage",page);sessionStorage.removeItem("wired:lastCommunity");sessionStorage.removeItem('wired:lastCommunityProfile');}catch(e){}document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.page===page));saveWiredRoute();render();if(page==="home")void refreshCommunityChatUnread();if(page==="home"||page==="communities"||page==="all-communities"||page==="your-communities")loadCommunities().then(render).catch(e=>toast(errorText(e)));if(page==="chats"&&loadChatInbox)loadThreads();if(page==="pets")loadPetParadise().then(render).catch(e=>toast(errorText(e)));if(page==="store"&&state.user){
 const userId=state.user.id;
 const isCurrent=()=>state.user?.id===userId&&state.page==="store"&&wiredStoreSection===storeSection&&wiredGiftTarget===giftTarget;
 Promise.all([loadProfile(),loadGlobalStore(),loadPetParadise(),...(storeSection==="gifts"?[loadGiftFriends(),loadReturnedGiftInventory()]:[])])
  .then(()=>{if(isCurrent())render();}).catch(e=>{if(isCurrent())toast(errorText(e));});
 }if(page==="people"||page==="home")loadPeople().then(()=>{if(state.page==="home")renderDiscoverPeople();});if(page==="profile"&&state.user)Promise.all([loadProfile(),loadProfileSocial(),loadRelationshipData(),loadPetParadise()]).then(()=>{if(state.page==="profile")render();}).catch(e=>toast(errorText(e)));}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>nav(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>nav(b.dataset.go)));
$('homeExploreCommunities')?.addEventListener('click',()=>{
 if(state.user)nav('all-communities');
 else openAuth('login');
});
$("notificationsBtn")?.addEventListener("click",openNotifications);
function canViewCommunityShortcut(community,userId,role){
 return Boolean(community&&!community.is_banned&&(community.visibility==='public'||role||community.role||community.joined||community.owner_id===userId));
}
function pinnedCommunityIds(userId){
 try{
  const ids=JSON.parse(localStorage.getItem('wired:pinnedCommunities:'+userId)||'[]');
  return Array.isArray(ids)?[...new Set(ids.filter(id=>typeof id==='string'))]:[];
 }catch{return [];}
}
function communityPinMarkup(community,userId){
 if(!userId||!canViewCommunityShortcut(community,userId,state.activeCommunity?.id===community.id?state.activeCommunityRole:null))return '';
 const pinned=pinnedCommunityIds(userId).includes(community.id);
 return '<button type="button" class="ghost small" data-pin-community="'+escapeHTML(community.id)+'" aria-pressed="'+pinned+'" aria-label="Pin '+escapeHTML(community.name)+' to Home">'+(pinned?'Pinned':'Pin')+'</button>';
}
let communityChatUnread={userId:null,byThread:new Map(),byCommunity:new Map()};
let communityChatUnreadRequest=0;
function communityUnreadCount(id,byThread=false){
 if(communityChatUnread.userId!==state.user?.id)return 0;
 return (byThread?communityChatUnread.byThread:communityChatUnread.byCommunity).get(id)||0;
}
function updateCommunityHomeUnread(){
 document.querySelectorAll('[data-community-unread-chats]').forEach(button=>{
  const count=communityUnreadCount(button.dataset.communityUnreadChats);
  button.hidden=!count;
  button.textContent=(count>99?'99+':count)+' unread';
 });
}
async function refreshCommunityChatUnread(){
 const userId=state.user?.id;
 if(!userId)return;
 const request=++communityChatUnreadRequest;
 const {data,error}=await sb.rpc('wired_community_chat_unread_counts');
 if(error){console.warn('Community unread counts unavailable',error);return;}
 if(request!==communityChatUnreadRequest||state.user?.id!==userId)return;
 const byThread=new Map(),byCommunity=new Map();
 for(const row of data||[]){
  const count=Number(row.unread_count)||0;
  byThread.set(row.thread_id,count);
  byCommunity.set(row.community_id,(byCommunity.get(row.community_id)||0)+count);
 }
 communityChatUnread={userId,byThread,byCommunity};
 updateCommunityHomeUnread();
 updateWiredChatBadges();
}
function pinnedCommunitiesMarkup(){
 const userId=state.user?.id;
 if(!userId)return '';
 const accessible=new Map(state.communities.filter(community=>canViewCommunityShortcut(community,userId)).map(community=>[community.id,community]));
 const pins=pinnedCommunityIds(userId);
 const row=community=>{
  const id=escapeHTML(community.id),name=escapeHTML(community.name);
  const count=communityUnreadCount(community.id);
  return '<div class="home-community-row"><button type="button" class="ghost home-community-name" data-open-community="'+id+'">'+name+'</button>'+
   '<button type="button" class="ghost small" data-community-unread-chats="'+id+'" '+(count?'':'hidden')+' aria-label="Open unread chats in '+name+'">'+(count>99?'99+':count)+' unread</button>'+
   communityPinMarkup(community,userId)+'</div>';
 };
 const communities=pins.map(id=>accessible.get(id)).filter(Boolean);
 return communities.length?'<section class="home-community-group" aria-label="Pinned Communities"><h2>Pinned Communities</h2>'+communities.map(row).join('')+'</section>':'';
}
document.addEventListener('click',event=>{
 const pin=event.target.closest('[data-pin-community]');
 const unread=event.target.closest('[data-community-unread-chats]');
 if(pin){
  const userId=state.user?.id,id=pin.dataset.pinCommunity;
  const community=state.communities.find(c=>c.id===id)||state.activeCommunity;
  if(!userId||community?.id!==id||!canViewCommunityShortcut(community,userId))return;
  const pins=pinnedCommunityIds(userId);
  const pinned=pins.includes(id);
  try{localStorage.setItem('wired:pinnedCommunities:'+userId,JSON.stringify(pinned?pins.filter(value=>value!==id):[id,...pins]));}
  catch{toast('Could not save this community pin.');return;}
  if(state.page==='home'){
   render();
   const escapedId=CSS.escape(id);
   (document.querySelector('[data-pin-community="'+escapedId+'"]')||$('viewAllCommunities'))?.focus();
  }else{
   pin.setAttribute('aria-pressed',String(!pinned));
   pin.textContent=pinned?'Pin':'Pinned';
   if(state.page==='community')updateCommunitySidebar();
  }
 }else if(unread){
  void openCommunity(unread.dataset.communityUnreadChats,'chats');
 }
});
window.setInterval(()=>{
 if(!document.hidden&&state.page==='home')void refreshCommunityChatUnread();
},30000);
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&state.page==='home')void refreshCommunityChatUnread();
});

function communityCards(items){
  if(!items.length)return `<div class="empty">No communities to show yet. Create the first one!</div>`;
  return '<div class="amino-community-grid">'+items.map(c=>{
   const cover=c.cover_url||c.icon_url||'';
   const icon=c.icon_url||cover;
   const joined=!!(c.joined||c.role||(c.owner_id&&c.owner_id===state.user?.id))&&!c.is_banned;
   const action=joined?'Enter Community':c.is_banned||c.join_request_status==='pending'?'View Community':c.visibility==='private'?'Request to Join':'Join Community';
   const status=c.is_banned?'Banned':joined?(c.owner_id===state.user?.id?'Owner':'Joined'):c.join_request_status==='pending'?'Request pending':c.join_request_status==='declined'?'Request declined':'';
   return '<article class="amino-community-card" style="'+(cover?'--community-cover:url(&quot;'+escapeHTML(cover)+'&quot;)':'')+'"><div class="amino-card-shade"></div><div class="amino-community-icon">'+(icon?'<img loading="lazy" decoding="async" src="'+escapeHTML(icon)+'" alt="">':'<span>W</span>')+'</div><span class="amino-category">'+escapeHTML(c.category||'Community')+'</span><div class="amino-card-content"><h3>'+escapeHTML(c.name)+'</h3><p>'+escapeHTML(c.tagline||c.description||'')+'</p><div class="amino-card-actions"><button class="'+(joined?'amino-enter':'amino-join')+'" data-open-community="'+escapeHTML(c.id)+'">'+action+'</button>'+(status?'<span class="amino-status">'+escapeHTML(status)+'</span>':'')+'</div></div></article>';
  }).join('')+'</div>';
}
const globalMemberPageSize=50;
let globalMemberDirectoryRequest=null;
async function loadGlobalMemberDirectory(reset=false){
 const userId=state.user?.id;
 if(!userId||globalMemberDirectoryRequest?.userId===userId)return;
 if(reset||state.globalMemberDirectoryUser!==userId){
  state.globalMemberDirectoryUser=userId;
  state.globalMemberDirectory=[];
  state.globalMemberOffset=0;
  state.globalMemberHasMore=true;
 }
 if(state.globalMemberHasMore===false)return;
 const request={userId};
 globalMemberDirectoryRequest=request;
 if(state.page==="global-members")renderGlobalMemberDirectory();
 try{
  const offset=state.globalMemberOffset;
  const {data,error}=await sb.rpc("wired_global_member_directory",{p_offset:offset});
  if(state.user?.id!==userId||globalMemberDirectoryRequest!==request)return;
  if(error)throw error;
  const page=(data||[]).slice(0,globalMemberPageSize);
  const existingIds=new Set(state.globalMemberDirectory.map(member=>member.id));
  state.globalMemberDirectory.push(...page.filter(member=>!existingIds.has(member.id)));
  state.globalMemberOffset=offset+page.length;
  state.globalMemberHasMore=(data||[]).length>globalMemberPageSize;
  await refreshGlobalMemberConnections();
 }catch(e){
  if(state.user?.id===userId&&globalMemberDirectoryRequest===request)toast(errorText(e));
 }finally{
  if(globalMemberDirectoryRequest===request){
   globalMemberDirectoryRequest=null;
   if(state.page==="global-members")renderGlobalMemberDirectory();
   else renderDiscoverPeople();
  }
 }
}
async function refreshGlobalMemberConnections(){
 if(!state.user)return;
 const id=state.user.id;
 const [outgoing,incoming,accepted]=await Promise.all([
  sb.from("profile_follows").select("following_id").eq("follower_id",id),
  sb.from("profile_follows").select("follower_id").eq("following_id",id),
  sb.from("friend_requests").select("sender_id,recipient_id").eq("status","accepted").or("sender_id.eq."+id+",recipient_id.eq."+id)
 ]);
 if(state.user?.id!==id)return;
 if(outgoing.error)throw outgoing.error;
 if(incoming.error)throw incoming.error;
 // Friend-request records are optional; they must not corrupt follow status.
 state.globalMemberFollowing=new Set((outgoing.data||[]).map(x=>String(x.following_id)));
 state.globalMemberFollowers=new Set((incoming.data||[]).map(x=>String(x.follower_id)));
 state.globalMemberFriends=new Set((accepted.error?[]:accepted.data||[]).map(x=>String(x.sender_id===id?x.recipient_id:x.sender_id)));
}
const directoryFollowPending=new Set();
async function toggleDirectoryFollow(userId){
 if(!state.user||String(userId)===String(state.user.id))return;
 const target=String(userId),uid=state.user.id;
 if(directoryFollowPending.has(target))return;
 // The rendered button represents the user's requested action. Do not reinterpret
 // an Unfollow click as Follow based on a potentially stale follow query.
 const button=[...document.querySelectorAll("[data-directory-follow]")].find(x=>x.dataset.directoryFollow===target);
 const shouldUnfollow=button?.textContent?.trim()==="Unfollow";
 directoryFollowPending.add(target);
 if(button)button.disabled=true;
 try{
  if(shouldUnfollow){
   const {error}=await sb.from("profile_follows").delete().eq("follower_id",uid).eq("following_id",target);
   if(error)throw error;
  }else{
   // Concurrent clicks, other devices, and stale lists must never cause a
   // duplicate-primary-key error when following someone already followed.
   const {error}=await sb.from("profile_follows").upsert(
    {follower_id:uid,following_id:target},
    {onConflict:"follower_id,following_id",ignoreDuplicates:true}
   );
   if(error)throw error;
  }
  await refreshGlobalMemberConnections();
  if(state.page==="global-members")renderGlobalMemberDirectory();
  else renderDiscoverPeople();
  const isFollowing=state.globalMemberFollowing?.has(target);
  if(isFollowing===shouldUnfollow)toast("Follow status did not update. Please try again.");
 }catch(e){
  toast("Could not change follow status: "+errorText(e));
  try{await refreshGlobalMemberConnections();if(state.page==="global-members")renderGlobalMemberDirectory();else renderDiscoverPeople();}
  catch(refreshError){console.warn("Could not refresh follow status",refreshError);}
 }finally{
  directoryFollowPending.delete(target);
  const latest=[...document.querySelectorAll("[data-directory-follow]")].find(x=>x.dataset.directoryFollow===target);
  if(latest)latest.disabled=false;
 }
}
let globalDirectoryFilter={userId:null,query:""};
let globalDirectorySearchTimer;
function renderGlobalMemberDirectory(){
 const v=$("view");if(!v)return;
 const directoryIsCurrent=!!state.user&&state.globalMemberDirectoryUser===state.user.id;
 if(globalDirectoryFilter.userId!==state.user?.id)globalDirectoryFilter={userId:state.user?.id,query:""};
 const oldInput=$("globalDirectorySearch"),focused=document.activeElement===oldInput,selection=focused?[oldInput.selectionStart,oldInput.selectionEnd]:null;
 const q=globalDirectoryFilter.query.trim().toLowerCase();
 const members=(directoryIsCurrent?state.globalMemberDirectory:[]).filter(p=>!q||[p.username,p.display_name].some(n=>String(n||"").toLowerCase().includes(q)));
 v.innerHTML='<div class="section-head"><div><h2>All Global Members</h2><p>Explore WIRED-wide profiles.</p></div></div><label class="field">Search members<input type="search" id="globalDirectorySearch" placeholder="Search by username" value="'+escapeHTML(globalDirectoryFilter.query)+'"></label><button class="ghost" id="globalMembersBack">← Back to Discover</button><div class="people-grid">'+members.map(p=>{
 const self=p.id===state.user?.id;
 const staffLabel={owner:"WIRED Owner",admin:"WIRED Administrator",moderator:"WIRED Moderator"}[p.staff_role];
 const following=state.globalMemberFollowing?.has(String(p.id));
 return '<article class="card global-member-card"><button class="discover-person-result global-member-profile" type="button" data-global-member="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.username||"WIRED member")+'</b>'+aiBotBadge(p)+(staffLabel?'<small>'+staffLabel+'</small>':'')+'<small>'+escapeHTML(p.bio||"WIRED member")+'</small></span><span class="discover-person-open">View profile →</span></button><div class="global-member-actions">'+(self?'<span class="hint">Your profile</span>':'<button class="ghost" type="button" data-directory-follow="'+escapeHTML(p.id)+'">'+(following?'Unfollow':'Follow')+'</button><button class="ghost" type="button" data-directory-chat="'+escapeHTML(p.id)+'">Chat</button>')+'</div></article>';
 }).join("")+'</div>'+(state.user&&globalMemberDirectoryRequest?.userId===state.user.id?'<div class="empty">Loading members…</div>':directoryIsCurrent&&state.globalMemberHasMore?'<button class="ghost" id="globalMembersMore">Load more members</button>':members.length?'':'<div class="empty">No matching global profiles found.</div>');
 const searchInput=$("globalDirectorySearch");
 searchInput.addEventListener("input",()=>{globalDirectoryFilter.query=searchInput.value;renderGlobalMemberDirectory();});
 if(focused){searchInput.focus({preventScroll:true});if(selection[0]!=null)searchInput.setSelectionRange(...selection);}
 clearTimeout(globalDirectorySearchTimer);
 if(q&&directoryIsCurrent&&state.globalMemberHasMore&&!globalMemberDirectoryRequest){
  const offset=state.globalMemberOffset,userId=state.user.id;
  globalDirectorySearchTimer=setTimeout(async()=>{
   if(state.page!=="global-members"||state.user?.id!==userId||!globalDirectoryFilter.query.trim())return;
   await loadGlobalMemberDirectory();
   if(state.globalMemberOffset===offset){clearTimeout(globalDirectorySearchTimer);}
  },350);
 }
 $("globalMembersBack")?.addEventListener("click",()=>wiredRouteHistory.at(-1)?.page==='home'?wiredGoBack():nav("home"));
 $("globalMembersMore")?.addEventListener("click",()=>loadGlobalMemberDirectory());
 v.querySelectorAll("[data-global-member]").forEach(b=>b.addEventListener("click",()=>openMemberProfile(b.dataset.globalMember)));
 v.querySelectorAll("[data-directory-follow]").forEach(b=>b.addEventListener("click",()=>toggleDirectoryFollow(b.dataset.directoryFollow)));
 v.querySelectorAll("[data-directory-chat]").forEach(b=>b.addEventListener("click",()=>{
  const p=members.find(x=>x.id===b.dataset.directoryChat);
  if(p?.username)startDMByUsername(p.username);
 }));
}
function renderDiscoverPeople(){
 const host=$("discoverPeopleResults");if(!host)return;
 if(!state.user){host.innerHTML='<div class="empty">Log in to search WIRED profiles.</div>';return;}
 const q=state.discoverPeopleQuery.trim().toLowerCase();
 const search=state.discoverPeopleSearch;
 const current=search?.userId===state.user.id&&search.term.toLowerCase()===q;
 if(!current){searchDiscoverPeople(state.discoverPeopleQuery);return;}
 if(search.status==="loading"){host.innerHTML=q?'<div class="empty">Searching members…</div>':'<div class="empty">Loading members…</div>';return;}
 if(search.status==="error"){
  host.innerHTML='<div class="empty">Member search couldn’t load. <button type="button" class="ghost" id="retryDiscoverPeople">Retry</button></div>';
  $("retryDiscoverPeople").addEventListener("click",()=>searchDiscoverPeople(state.discoverPeopleQuery));
  return;
 }
 const members=q?search.results.filter(p=>String(p.username||'').toLowerCase().includes(q)):search.results;
 host.innerHTML=members.map(p=>{
  const following=state.globalMemberFollowing?.has(String(p.id)),id=escapeHTML(p.id);
  return '<article class="wired-home-result"><button class="ghost wired-home-result-link" type="button" data-discover-person="'+id+'">'+
   compactMemberAvatarMarkup(p.avatar_url,p.id,p.username)+'<span class="wired-home-result-copy"><strong>'+escapeHTML(p.username||'WIRED member')+'</strong>'+aiBotBadge(p)+
   '<small>View Profile</small></span></button><button class="ghost small" type="button" data-directory-follow="'+id+'">'+(following?'Unfollow':'Follow')+'</button></article>';
 }).join('')||'<p class="hint" role="status">'+(q?'No members match your search.':'No members to show.')+'</p>';
 if(q&&search.hasMore){
  host.insertAdjacentHTML("beforeend",'<button type="button" class="ghost" id="moreDiscoverPeople" '+(search.pending?'disabled':'')+'>'+(search.pending?'Loading…':search.moreError?'Retry loading more':'Load more members')+'</button>');
  $("moreDiscoverPeople").addEventListener("click",()=>{void loadDiscoverPeopleSearch(search,true);renderDiscoverPeople();});
 }
 host.querySelectorAll("[data-discover-person]").forEach(b=>b.addEventListener("click",()=>openMemberProfile(b.dataset.discoverPerson)));
 host.querySelectorAll("[data-directory-follow]").forEach(b=>b.addEventListener("click",()=>toggleDirectoryFollow(b.dataset.directoryFollow)));
 paintAccountPresence();
}
function communityMatchesSearch(community,query){
 const term=query.trim().toLowerCase();
 return !term||[community.name,community.description,community.category].some(value=>String(value||'').toLowerCase().includes(term));
}
const wiredSearchCategories=[
 ['all','All'],['communities','Communities'],['people','Members'],['chats','Chats'],['posts','Posts & Wikis'],['events','Events']
];
async function searchHomeChats(term,scope,userId){
 if(inboxThreadsUserId!==userId)return [];
 const matches=[];
 for(const thread of state.threads){
  const communityId=thread.community_id||thread.communityId;
  const community=state.communities.find(item=>item.id===communityId);
  if(communityId&&!directoryCommunityIsJoined(community||{},userId))continue;
  const title=thread.directPeer?.username||thread.room_name||thread.public_chat_name||thread.title||'Conversation';
  if(!title.toLowerCase().includes(term))continue;
  const peer=thread.direct_member_low===userId?thread.direct_member_high:
   thread.direct_member_high===userId?thread.direct_member_low:null;
  matches.push({id:thread.id,title,subtitle:community?.name,peer});
 }
 matches.sort((a,b)=>Number(b.title.toLowerCase()===term)-Number(a.title.toLowerCase()===term)||
  Number(b.title.toLowerCase().startsWith(term))-Number(a.title.toLowerCase().startsWith(term))||
  a.title.localeCompare(b.title));
 const results=[];
 const limit=scope==='all'?8:30;
 for(let offset=0;offset<matches.length&&results.length<limit;offset+=limit){
  const batch=await Promise.all(matches.slice(offset,offset+limit).map(async match=>{
   if(!match.peer)return match;
   const {data,error}=await sb.rpc('wired_can_interact_with',{p_other:match.peer});
   if(error)throw error;
   return data===true?match:null;
  }));
  results.push(...batch.filter(Boolean));
 }
 return results.slice(0,limit);
}

function openWiredHomeSearch(){
 const userId=state.user?.id;
 if(!userId)return;
 const dialog=openProfileReportDialog('Search WIRED',
  '<label class="field">Search <input type="search" maxlength="120" placeholder="Name, title, or keywords" data-wired-search-input></label>'+
  '<div class="wired-home-search-filters" role="group" aria-label="Search categories">'+wiredSearchCategories.map(([key,label])=>
   '<button type="button" class="ghost" data-wired-search-scope="'+key+'" aria-pressed="'+(key==='all')+'">'+escapeHTML(label)+'</button>').join('')+
  '</div><div data-wired-search-results aria-live="polite"></div>');
 const input=dialog.querySelector('[data-wired-search-input]');
 const host=dialog.querySelector('[data-wired-search-results]');
 const active=()=>dialog.open&&state.page==='home'&&state.user?.id===userId;
 let scope='all',generation=0,timer,results=[],threadRefresh;
 function search(){
  const request=++generation,term=input.value.trim().toLowerCase(),category=scope;
  const current=()=>active()&&generation===request;
  clearTimeout(timer);
  results=[];
  host.textContent=term?'Searching…':'';
  if(!term)return;
  timer=setTimeout(async()=>{
   const lookup=async()=>{
    const {data,error}=await sb.rpc('wired_home_search',{p_term:term,p_scope:category});
    if(error)throw error;
    return data||[];
   };
   const chats=async()=>{
    threadRefresh??=loadThreads({throwOnError:true});
    await threadRefresh;
    if(!current())return [];
    return (await searchHomeChats(term,category,userId)).map(row=>({...row,category:'chats'}));
   };
   const [content,conversations]=await Promise.allSettled([
    category==='chats'?[]:lookup(),
    category==='all'||category==='chats'?chats():[]
   ]);
   if(!current())return;
   results=[...(content.value||[]),...(conversations.value||[])];
   const partial=content.status==='rejected'||conversations.status==='rejected';
   host.innerHTML=wiredSearchCategories.slice(1).map(([key,label])=>{
    const rows=results.map((row,index)=>({row,index})).filter(({row})=>row.category===key);
    if(!rows.length)return '';
    return '<section><h3>'+escapeHTML(label)+'</h3>'+rows.map(({row,index})=>{
     const subtitle=[row.subtitle,row.starts_at?new Date(row.starts_at).toLocaleString():null].filter(Boolean).join(' · ');
     return '<article class="wired-home-result"><button type="button" class="ghost wired-home-result-link" data-wired-search-result="'+index+'">'+
      '<span class="wired-home-result-copy"><strong>'+escapeHTML(row.title)+'</strong>'+
      (subtitle?'<small>'+escapeHTML(subtitle)+'</small>':'')+'</span></button></article>';
    }).join('')+'</section>';
   }).join('')+(partial?'<p class="hint">Some results couldn’t load. <button type="button" class="ghost" data-wired-search-retry>Retry</button></p>':
    results.length?'':'<p class="hint">No matches found.</p>');
  },250);
 }
 input.addEventListener('input',search);
 dialog.querySelectorAll('[data-wired-search-scope]').forEach(button=>button.addEventListener('click',()=>{
  scope=button.dataset.wiredSearchScope;
  dialog.querySelectorAll('[data-wired-search-scope]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  search();
 }));
 dialog.addEventListener('close',()=>clearTimeout(timer));
 host.addEventListener('click',async event=>{
  if(!active())return;
  if(event.target.closest('[data-wired-search-retry]')){threadRefresh=null;search();return;}
  const button=event.target.closest('[data-wired-search-result]');
  const row=button&&results[Number(button.dataset.wiredSearchResult)];
  if(!row)return;
  dialog.close();
  try{
   switch(row.category){
    case 'communities': await openCommunity(row.id,'overview'); break;
    case 'people': await openMemberProfile(row.id); break;
    case 'chats':
     nav('chats',{loadChatInbox:false});
     await openInboxThread(row.id);
     break;
    case 'posts':
     await revealCommunityPost(row.community_id,row.id,row.is_wiki?'wiki':'latest',userId);
     break;
    case 'events':
     await openCommunity(row.community_id,'events');
     if(state.user?.id===userId&&isCommunitySection(row.community_id,'events')){
      $('communityEventsPanel')?.dispatchEvent(new CustomEvent('wired-reveal-event',{detail:row}));
     }
     break;
   }
  }catch(error){toast(errorText(error));}
 });
 input.focus();
}
function eligibleFeaturedCommunity(community){
 return community.visibility==='public'&&community.discoverable!==false;
}
function homeDiscoveryCommunities(communities,query,userId){
 const visible=communities.filter(community=>!community.is_banned&&
  (community.visibility!=='private'||directoryCommunityIsJoined(community,userId))&&
  communityMatchesSearch(community,query));
 if(query.trim())return visible.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))).slice(0,8);
 const isWired=community=>String(community.name||'').trim().toLowerCase()==='wired';
 return visible.filter(community=>community.visibility!=='private')
  .sort((a,b)=>Number(isWired(b))-Number(isWired(a))).slice(0,4);
}
async function openFeaturedCommunitiesManager(){
 const userId=state.user?.id;
 if(!canManageFeaturedCommunities()||document.querySelector('.wired-featured-manager[open]'))return;
 const dialog=openProfileReportDialog('Manage Featured Communities',`
  <form class="settings-form">
   <fieldset disabled>
    <legend>Featured order</legend>
    <ol class="wired-featured-list" data-featured-order></ol>
    <label class="field">Search communities
     <input type="search" placeholder="Name, description, or category" data-featured-search>
    </label>
    <ul class="wired-featured-list" data-featured-results></ul>
    <button type="submit" class="primary" data-featured-save disabled>Save changes</button>
   </fieldset>
   <p class="hint" role="status">Loading featured communities…</p>
  </form>`);
 dialog.classList.add('wired-featured-manager');
 const form=dialog.querySelector('form');
 const fields=form.querySelector('fieldset');
 const order=form.querySelector('[data-featured-order]');
 const results=form.querySelector('[data-featured-results]');
 const search=form.querySelector('[data-featured-search]');
 const save=form.querySelector('[data-featured-save]');
 const status=form.querySelector('[role="status"]');
 const current=()=>dialog.open&&state.user?.id===userId&&canManageFeaturedCommunities();
 let original;
 try{original=await fetchFeaturedCommunityIds();}
 catch(error){status.textContent=errorText(error);return;}
 if(!current())return;
 const communities=new Map(state.communities.map(community=>[community.id,community]));
 const candidates=[...communities.values()].filter(eligibleFeaturedCommunity)
  .sort((a,b)=>a.name.localeCompare(b.name));
 let draft=original.slice();
 const sameOrder=()=>draft.length===original.length&&draft.every((id,index)=>id===original[index]);
 const name=id=>communities.get(id)?.name||'Unavailable community';
 function renderResults(){
  results.innerHTML=candidates.filter(community=>!draft.includes(community.id)&&communityMatchesSearch(community,search.value))
   .map(community=>`<li><span>${escapeHTML(community.name)}</span><button type="button" class="ghost small" data-featured-add="${escapeHTML(community.id)}" aria-label="Add ${escapeHTML(community.name)}">Add</button></li>`).join('')
   ||'<li class="hint">No eligible communities match.</li>';
 }
 function renderDraft(focusIndex){
  order.innerHTML=draft.map((id,index)=>`<li data-featured-index="${index}">
   <button type="button" class="ghost wired-featured-handle" aria-label="Reorder ${escapeHTML(name(id))}. Use the up and down arrow keys or drag." title="Drag to reorder">⠿</button>
   <span>${escapeHTML(name(id))}</span>
   <button type="button" class="ghost" data-featured-remove aria-label="Remove ${escapeHTML(name(id))}">Remove</button>
  </li>`).join('')||'<li class="hint">No featured communities.</li>';
  save.disabled=sameOrder();
  renderResults();
  if(focusIndex!=null)order.querySelector(`[data-featured-index="${focusIndex}"] button`)?.focus();
 }
 function move(from,to){
  if(to<0||to>=draft.length||from===to)return;
  const [id]=draft.splice(from,1);
  draft.splice(to,0,id);
  renderDraft(to);
 }
 search.addEventListener('input',renderResults);
 results.addEventListener('click',event=>{
  const id=event.target.closest('[data-featured-add]')?.dataset.featuredAdd;
  if(!id||!current()||fields.disabled||draft.includes(id))return;
  draft.push(id);
  renderDraft();
  search.focus();
 });
 order.addEventListener('click',event=>{
  if(!event.target.closest('[data-featured-remove]')||!current()||fields.disabled)return;
  const index=Number(event.target.closest('[data-featured-index]').dataset.featuredIndex);
  draft.splice(index,1);
  renderDraft(Math.min(index,draft.length-1));
  if(!draft.length)search.focus();
 });
 order.addEventListener('keydown',event=>{
  if(!event.target.closest('.wired-featured-handle')||!['ArrowUp','ArrowDown'].includes(event.key)||fields.disabled)return;
  event.preventDefault();
  const from=Number(event.target.closest('[data-featured-index]').dataset.featuredIndex);
  move(from,from+(event.key==='ArrowUp'?-1:1));
 });
 let drag=null;
 function dropTarget(y){
  const rows=[...order.querySelectorAll('[data-featured-index]')];
  const index=rows.findIndex(row=>y<row.getBoundingClientRect().bottom);
  return rows[index<0?rows.length-1:index];
 }
 order.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('.wired-featured-handle');
  if(!handle||!event.isPrimary||event.button!==0||fields.disabled)return;
  handle.focus({preventScroll:true});
  drag={pointerId:event.pointerId,from:Number(handle.closest('[data-featured-index]').dataset.featuredIndex)};
  order.setPointerCapture(event.pointerId);
 });
 order.addEventListener('pointermove',event=>{
  if(drag?.pointerId!==event.pointerId)return;
  order.querySelector('.wired-featured-drop')?.classList.remove('wired-featured-drop');
  dropTarget(event.clientY)?.classList.add('wired-featured-drop');
 });
 function finishDrag(event){
  if(drag?.pointerId!==event.pointerId)return;
  const {from}=drag;
  drag=null;
  order.querySelector('.wired-featured-drop')?.classList.remove('wired-featured-drop');
  if(event.type==='pointerup'&&!fields.disabled)move(from,Number(dropTarget(event.clientY).dataset.featuredIndex));
 }
 order.addEventListener('pointerup',finishDrag);
 order.addEventListener('lostpointercapture',finishDrag);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!current()||fields.disabled||sameOrder())return;
  fields.disabled=true;
  status.textContent='Saving featured communities…';
  try{
   const {error}=await sb.rpc('save_featured_communities',{p_expected:original,p_communities:draft});
   if(error)throw error;
   if(state.user?.id!==userId)return;
   ++featuredCommunityRevision;
   featuredCommunityList={userId,ids:draft};
   dialog.close();
   if(state.page==='home'){
    render();
    $('manageFeaturedCommunities')?.focus();
   }
   toast('Featured communities saved.');
  }catch(error){status.textContent=errorText(error);}
  finally{fields.disabled=false;}
 });
 fields.disabled=false;
 status.textContent='';
 renderDraft();
}
function homeCommunityOrder(items,userId){
 let order=[];try{const saved=JSON.parse(localStorage.getItem('wired:community-order:'+userId)||'[]');if(Array.isArray(saved))order=saved;}catch{}
 const rank=new Map(order.map((id,i)=>[String(id),i]));
 return items.slice().sort((a,b)=>(rank.get(String(a.id))??Infinity)-(rank.get(String(b.id))??Infinity));
}
function bindHomeCommunityOrder(grid,userId){
 if(!grid)return;
 const cards=()=>Array.from(grid.querySelectorAll(':scope > .amino-community-card'));
 const save=()=>{try{localStorage.setItem('wired:community-order:'+userId,JSON.stringify(cards().map(c=>c.querySelector('[data-open-community]').dataset.openCommunity)));}catch{toast('Community order could not be saved.');}};
 let drag=null,timer=null,suppressUntil=0;
 grid.querySelectorAll('.amino-community-card').forEach(card=>{
  const handle=document.createElement('button');handle.type='button';handle.className='ghost';handle.textContent='⠿';handle.setAttribute('aria-label','Hold and drag to reorder community; use arrow keys to move');handle.style.cssText='position:absolute;bottom:5px;right:5px;z-index:5;touch-action:none;min-width:36px;min-height:36px;padding:3px;cursor:grab';card.append(handle);
  handle.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const list=cards(),i=list.indexOf(card),j=i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);if(list[j]){grid.insertBefore(card,j<i?list[j]:list[j].nextSibling);save();handle.focus();}});
  card.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||e.target.closest('[data-open-community]'))return;
   const startX=e.clientX,startY=e.clientY,id=e.pointerId;
   drag={card,id,startX,startY,active:false,original:cards()};
   timer=setTimeout(()=>{if(!drag||drag.id!==id)return;drag.active=true;card.style.opacity='.65';card.style.outline='2px solid var(--neon-cyan,#51f4ff)';card.setPointerCapture(id);},350);
  });
  card.addEventListener('contextmenu',e=>{if(drag)e.preventDefault();});
 });
 grid.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.active){if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>10){clearTimeout(timer);drag=null;}return;}
  if(e.cancelable)e.preventDefault();
  const target=cards().find(c=>{if(c===drag.card)return false;const r=c.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;});
  if(target){const list=cards();grid.insertBefore(drag.card,list.indexOf(target)<list.indexOf(drag.card)?target:target.nextSibling);}
 },{passive:false});
 const finish=e=>{if(!drag||e.pointerId!==drag.id)return;clearTimeout(timer);const d=drag;drag=null;if(d.active){d.card.style.opacity='';d.card.style.outline='';if(e.type==='pointercancel')d.original.forEach(c=>grid.append(c));else save();suppressUntil=Date.now()+500;}};
 grid.addEventListener('pointerup',finish);grid.addEventListener('pointercancel',finish);
 grid.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopPropagation();}},true);
}
function renderWiredHome(view){
 const userId=state.user?.id;
 if(!userId){
  view.innerHTML='<section class="section-head"><h2>Explore WIRED</h2><button type="button" class="primary" id="homeLogIn">Log in</button></section>';
  $('homeLogIn').onclick=()=>openAuth('login');
  return;
 }
 state.discoverPeopleQuery='';
 const shortcuts=pinnedCommunitiesMarkup();
 const canManageFeatured=canManageFeaturedCommunities();
 const eligibleCards=new Map(state.communities.filter(community=>eligibleFeaturedCommunity(community)&&!community.is_banned)
  .map(community=>[community.id,community]));
 const featuredCommunities=featuredCommunityList.userId===userId
  ?featuredCommunityList.ids.map(id=>eligibleCards.get(id)).filter(Boolean):[];
 const joinedCommunities=homeCommunityOrder(state.communities.filter(community=>directoryCommunityIsJoined(community,userId)),userId);
 view.innerHTML='<section class="wired-home-search"><button type="button" class="ghost" id="openWiredHomeSearch">Search WIRED</button></section>'+
  (featuredCommunities.length||canManageFeatured?'<section id="wiredHomeFeatured" aria-labelledby="wiredHomeFeaturedHeading"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2>'+
   (canManageFeatured?'<button type="button" class="ghost small" id="manageFeaturedCommunities">Manage Featured Communities</button>':'')+'</div>'+
   (featuredCommunities.length?communityCards(featuredCommunities):'')+'</section>':'')+
  (joinedCommunities.length||shortcuts?'<section class="wired-home-shortcuts" id="wiredHomeShortcuts" aria-labelledby="wiredHomeJoinedHeading"><h2 id="wiredHomeJoinedHeading"><button type="button" id="openYourCommunities" style="font:inherit;color:inherit;background:none;border:0;padding:0;box-shadow:none;text-align:left;cursor:pointer">Your Communities ›</button></h2>'+
   (joinedCommunities.length?communityCards(joinedCommunities):'')+shortcuts+'</section>':'')+
  '<div class="wired-home-discovery" id="wiredHomeDiscovery">'+
   '<section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2><button type="button" id="openDiscoverCommunities" style="font:inherit;color:inherit;background:none;border:0;padding:0;box-shadow:none;text-align:left;cursor:pointer">Discover Communities ›</button></h2>'+
    '<button type="button" class="ghost small" id="homeCreateCommunity">Create Community</button></div>'+
    '<div id="wiredHomeCommunityResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllCommunities">View All Communities →</button></section>'+
   '<section id="wiredHomeMembers"><div class="wired-community-section-heading"><h2>Discover Members</h2></div>'+
    '<div id="discoverPeopleResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllGlobalMembers">View All Members →</button></section></div>';
 $('openWiredHomeSearch').addEventListener('click',openWiredHomeSearch);
 const results=homeDiscoveryCommunities(state.communities,'',userId);
 $('wiredHomeCommunityResults').innerHTML=results.length?communityCards(results):'<p class="hint">No communities to show yet.</p>';
 renderDiscoverPeople();
 $('wiredHomeDiscovery').addEventListener('click',openHomeCommunity);
 $('wiredHomeFeatured')?.addEventListener('click',openHomeCommunity);
 $('manageFeaturedCommunities')?.addEventListener('click',openFeaturedCommunitiesManager);
 bindHomeCommunityOrder($('wiredHomeShortcuts')?.querySelector('.amino-community-grid'),userId);
 $('wiredHomeShortcuts')?.addEventListener('click',openHomeCommunity);
 $('openYourCommunities')?.addEventListener('click',()=>nav('your-communities'));
 $('homeCreateCommunity').onclick=()=>nav('create');
 $('viewAllCommunities').onclick=()=>{
  nav('all-communities');
 };
 $('openDiscoverCommunities').onclick=()=>$('viewAllCommunities').click();
 $('viewAllGlobalMembers').onclick=()=>{
  state.page='global-members';
  try{sessionStorage.setItem('wired:lastPage','global-members');}catch{}
  saveWiredRoute();
  render();
  void loadGlobalMemberDirectory(true);
 };
}
function openHomeCommunity(event){
 if(state.page!=='home')return;
 const button=event.target.closest('[data-open-community]');
 if(button)void openCommunity(button.dataset.openCommunity,'overview');
}
async function loadGlobalStore(){
 if(!state.user){state.globalStoreItems=[];state.globalStorePurchases=[];state.globalStoreBalance=0;return;}
 const [data,inventoryResult,backgroundCatalog]=await Promise.all([
  api('/store'),
  sb.rpc('my_store_inventory'),
  sb.from('global_store_items').select('id,sku,name,description,category,price_points,sort_order')
   .eq('category','Yokai Backgrounds').eq('active',true).order('sort_order')
 ]);
 if(inventoryResult.error)throw inventoryResult.error;
 const items=(data.items||[]).filter(item=>item.sku!=='kitsune-hoodie');
 state.globalStoreItems=backgroundCatalog.error?items:[
  ...items.filter(item=>item.category!=='Yokai Backgrounds'),
  ...(backgroundCatalog.data||[])
 ];
 state.globalStorePurchases=(inventoryResult.data||[]).filter(purchase=>purchase.global_store_items?.sku!=='kitsune-hoodie'&&purchase.item_id!=='bcda12ba-0f3e-4a5d-9d94-e9989d9c4f64');
 state.globalStoreEquipped=data.equipped||{};
 // The transaction ledger is authoritative; /store can return a stale zero balance.
 const {data:ledger,error:ledgerError}=await sb.from('global_wallet_transactions').select('amount').eq('user_id',state.user.id);
 state.globalStoreBalance=ledgerError?Number(data.balance||0):(ledger||[]).reduce((sum,row)=>sum+Number(row.amount||0),0);
 if(ledgerError)console.warn('Wallet ledger unavailable; using store balance',ledgerError);
 updateNotificationBell();
}
async function toggleGlobalStoreCosmetic(id,button){
 const wasUnequip=button?.textContent?.trim()==='Unequip';
 if(button){button.disabled=true;button.textContent='Updating…';}
 try{
  const {data,error}=await sb.rpc('set_my_profile_cosmetic',{p_item_id:id,p_equip:!wasUnequip});
  if(error)throw error;
  if(!data||!data.slot||!data.username)throw new Error('Cosmetic update returned no account state.');
  if(!state.profile)state.profile={};
  state.profile.equipped_frame_item_id=data.frame||null;
  state.profile.equipped_nameplate_item_id=data.nameplate||null;
  state.profile.equipped_theme_item_id=data.theme||null;
  state.profile.equipped_banner_item_id=data.banner||null;
  state.profile.equipped_background_item_id=data.background||null;
  state.profile.equipped_chat_bubble_item_id=data.chat_bubble||null;
  // Never overwrite the transaction result with an older asynchronous profile read.
  render();
  toast('Profile '+data.slot.replace('_',' ')+' '+data.action+'.');
  // Keep the result visible; the next navigation reloads the server state.
 }catch(e){toast(errorText(e));if(button){button.disabled=false;button.textContent=wasUnequip?'Unequip':'Equip';}}
}
const wiredPendingTransactions=new Set();
async function wiredRunTransaction(action,run){
 const key=String(state.user?.id||'guest')+':'+action;
 if(wiredPendingTransactions.has(key))return;
 wiredPendingTransactions.add(key);
 try{return await run();}catch(error){toast(errorText(error));}finally{wiredPendingTransactions.delete(key);}
}
// Keep uncertain purchase requests across reloads; never retry with a fresh ID.
async function wiredPurchaseOnce(operation,payload){
 const userId=state.user?.id;
 if(!userId)throw new Error('Please log in first.');
 const key='wired:purchase:v1:'+userId+':'+operation+':'+JSON.stringify(payload);
 let requestId=localStorage.getItem(key);
 if(!requestId){requestId=crypto.randomUUID();localStorage.setItem(key,requestId);}
 const {data,error}=await sb.rpc('wired_purchase_once',{p_request_id:requestId,p_operation:operation,p_payload:payload});
 if(error)throw error;
 if(!data||(operation==='gift'&&!data.gift_id)||(operation==='adoption'&&!data.pet_id))throw new Error('Transaction not confirmed. Retry the same request.');
 localStorage.removeItem(key);
 return data;
}
async function purchaseGlobalStoreItem(id){
 return wiredRunTransaction('purchaseGlobalStoreItem',()=>wiredTransaction_purchaseGlobalStoreItem(id));
}
async function wiredTransaction_purchaseGlobalStoreItem(id){
 const userId=state.user?.id;
 try{
  const item=(state.globalStoreItems||[]).find(x=>String(x.id)===String(id));
  if(!item)throw new Error('Store item not found. Refresh the store and try again.');
  if(item.category==='Yokai Backgrounds'){
   await wiredPurchaseOnce('background',{item_id:id});
  }else{
   const itemKey=item.item_key||item.sku;
   if(!itemKey)throw new Error('This store item has no purchase key.');
   await api('/store/purchase','POST',{itemKey});
  }
 }catch(error){toast(errorText(error));return;}
 await refreshAfterStoreTransaction(userId,'Purchase complete. Your item is now in My purchases.',[loadGlobalStore]);
}
async function refreshAfterStoreTransaction(userId,message,loaders){
 if(!userId||state.user?.id!==userId)return;
 const results=await Promise.allSettled(loaders.map(load=>Promise.resolve().then(load)));
 if(state.user?.id!==userId)return;
 const refreshFailed=results.some(result=>result.status==='rejected');
 let renderFailed=false;
 if(state.page==='store'){try{render();}catch(error){renderFailed=true;console.warn('Store render after confirmed transaction failed',error);}}
 toast(refreshFailed||renderFailed?message+' Some details could not refresh. Reopen the Store to update them.':message);
}
const profileCosmeticSlots={
 theme:'Theme',frame:'Avatar Frame',nameplate:'Nameplate',banner:'Profile Banner',background:'Profile Background'
};
function profileArtworkFamily(item,slot){
 const sku=(typeof item==='string'?state.globalStoreItems.find(entry=>entry.id===item):item)?.sku;
 const match=/^(emo-kitty|glitched|thorn-garden|citrus)-profile-(banner|background)$/.exec(sku||'');
 return match?.[2]===slot?match[1]:'';
}
function profileArtworkUrl(item,slot){
 const family=profileArtworkFamily(item,slot);
 return family?'assets/profile/'+family+'/'+slot+'.webp':'';
}
function profileBackgroundClass(item){
 const family=profileArtworkFamily(item,'background');
 return family?family+'-profile-background':'';
}
function profileCosmeticFitsSlot(item,slot){
 return !!item&&new RegExp(slot.replace("_","[- ]"),'i').test((item.sku||'')+' '+(item.name||''));
}
function storeCosmeticType(item){
 const key=String([item?.sku,item?.name].filter(Boolean).join(' ')).toLowerCase();
 const families=[
 ['citrus',/\bcitrus\b/],['emo-kitty',/emo[ -]kitty/],['glitched',/\bglitched\b/],['thorn-garden',/thorn[ -]garden/],['black-rose',/black[ -]?rose/],['orange',/orange[ -]?fruit/],
 ['frostbound',/frostbound/],['inferno',/inferno/],
 ['moonlit',/moonlit/],['shinobi',/shinobi|shadow[ -]?ninja/],
 ['kitsune',/kitsune/],['violet',/violet/],['cyberpunk',/cyberpunk/],['neon',/neon/]
 ];
 const family=(families.find(([,re])=>re.test(key))||[])[0]||'custom';
 const kind=/hoodie|apparel|outfit|clothing/.test(key)?'apparel':/frame/.test(key)?'frame':/nameplate/.test(key)?'nameplate':/theme/.test(key)?'theme':/banner/.test(key)?'banner':/background/.test(key)?'background':'generic';
 if(family==='orange')return kind==='frame'?'orange-frame':kind==='nameplate'?'orange-nameplate':'orange-fruit';
 if(family==='black-rose')return kind==='frame'?'black-rose-frame':kind==='nameplate'?'black-rose-nameplate':'black-rose-theme';
 if(family==='shinobi')return kind==='theme'?'shadow-ninja-theme':'shinobi-'+kind;
 if(family==='kitsune'&&kind==='apparel')return 'kitsune-hoodie';
 if(family==='custom')return kind;
 return family+'-'+kind;
}
function storeItemArt(item){
 const bubble=chatBubbleStyles.find(style=>style.sku===item?.sku);
 if(bubble)return '<img class="store-cosmetic-image store-cosmetic-bubble" src="assets/profile/'+bubble.family+'/chat-bubble.webp" alt="" loading="lazy">';
 const type=storeCosmeticType(item);
 const illustratedNameplate=/^(thorn-garden|glitched|emo-kitty|citrus)-nameplate$/.exec(type);
 if(illustratedNameplate){
  const family=illustratedNameplate[1];
  return '<span class="wired-nameplate-sample wired-nameplate-'+family+'"><img src="assets/profile/'+family+'/nameplate.webp" alt="" loading="lazy"><span>WIRED</span></span>';
 }
 const banner=profileArtworkUrl(item,'banner');
 const citrus=type==='citrus-frame'||type==='citrus-nameplate';
 if(citrus)return '<img class="store-cosmetic-image" src="assets/profile/citrus/'+type.slice('citrus-'.length)+'.webp'+(type==='citrus-frame'?'?v=slim-1':'')+'" alt="" loading="lazy">';
 const artwork=banner||profileArtworkUrl(item,'background');
 if(artwork)return '<img class="store-cosmetic-image '+(banner?'store-cosmetic-banner':'store-cosmetic-background')+'" src="'+artwork+'" alt="" loading="lazy">';
 const kind=/frame$/.test(type)?'frame':/nameplate$/.test(type)?'nameplate':/theme$|orange-fruit$/.test(type)?'theme':/hoodie$|apparel$/.test(type)?'apparel':'generic';
 const known=['citrus-frame','citrus-nameplate','emo-kitty-frame','emo-kitty-nameplate','emo-kitty-theme','glitched-frame','glitched-nameplate','glitched-theme','thorn-garden-frame','thorn-garden-nameplate','thorn-garden-theme','black-rose-frame','black-rose-nameplate','black-rose-theme','orange-frame','orange-nameplate','orange-fruit','frostbound-frame','frostbound-nameplate','frostbound-theme','inferno-frame','inferno-nameplate','inferno-theme','moonlit-frame','shinobi-frame','shinobi-nameplate','shadow-ninja-theme','kitsune-hoodie'].includes(type);
 if(known)return storeCosmeticArt(type);
 const title=escapeHTML(item?.name||'WIRED cosmetic');
 const symbol=kind==='frame'?'✦':kind==='nameplate'?'◆':kind==='theme'?'◈':'✧';
 if(kind==='frame')return '<div class="store-preview-avatar store-generated-art" aria-label="Empty decorative profile photo frame"></div>';
 if(kind==='nameplate')return '<div class="store-preview-nameplate store-generated-art">'+symbol+' '+title+'</div>';
 if(kind==='theme')return '<div class="store-preview-profile store-generated-art"><div class="store-preview-cover">'+symbol+'</div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">W</span><div><b>'+title+'</b><small>Global profile</small></div></div></div>';
 return '<div class="store-preview-generic-art">'+symbol+'<small>'+title+'</small></div>';
}
function equippedCosmeticClass(itemId,kind){
 if(!itemId)return '';
 const item=(state.globalStoreItems||[]).find(x=>String(x.id)===String(itemId));
 const type=item?storeCosmeticType(item):'';
 if(type==='moonlit-'+kind||type==='shinobi-'+kind||type==='shadow-ninja-'+kind||type==='frostbound-'+kind||type==='inferno-'+kind||type==='kitsune-'+kind)return 'equipped-'+type;
 if(type==='citrus-'+kind||type==='thorn-garden-'+kind||type==='glitched-'+kind||type==='emo-kitty-'+kind)return type;
 if(type==='black-rose-'+kind)return 'black-rose-'+kind;
 if((kind==='theme'&&type==='orange-fruit')||type==='orange-'+kind)return 'orange-fruit-'+kind;
 return '';
}
function profileAvatarFrameClass(itemId){
 if(!itemId)return '';
 const frame=equippedCosmeticClass(itemId,'frame');
 if(frame==='citrus-frame'||frame==='thorn-garden-frame'||frame==='glitched-frame'||frame==='emo-kitty-frame')return frame;
 if(frame==='black-rose-frame'||itemId==='22c45a25-ffa2-4757-8ab7-501e0eec90c4')return 'black-rose-frame';
 if(itemId==='1a48d530-1e6b-4bde-9c99-c242bda3990c')return 'equipped-neon-frame orange-fruit-frame';
 return frame?'equipped-neon-frame '+frame:'equipped-neon-frame';
}
function profilePortraitMarkup(avatarUrl, frameItemId, alt = '', userId){
 const frame=profileAvatarFrameClass(frameItemId);
 const photo=avatarUrl
  ? '<img class="profile-portrait-photo" src="'+escapeHTML(avatarUrl)+'" alt="'+escapeHTML(alt)+'">'
  : '<span class="profile-portrait-photo" aria-hidden="true">W</span>';
 return '<span class="profile-portrait '+frame+'">'+photo+accountPresenceMarkup(userId)+(userId?'<span class="wired-profile-staff-emblem" data-wired-profile-staff-emblem="'+escapeHTML(userId)+'" role="img" hidden></span>':'')+'</span>';
}
function storeCosmeticArt(type){
 if(type==='citrus-frame')return '<div class="store-preview-avatar citrus-frame" role="img" aria-label="Citrus profile frame"></div>';
 if(type==='citrus-nameplate')return '<div class="store-preview-nameplate citrus-nameplate">WIRED</div>';
 if(type==='emo-kitty-frame')return '<div class="store-preview-avatar emo-kitty-frame" role="img" aria-label="Emo Kitty profile frame"></div>';
 if(type==='emo-kitty-nameplate')return '<div class="store-preview-nameplate emo-kitty-nameplate">WIRED</div>';
 if(type==='emo-kitty-theme')return '<div class="store-preview-profile emo-kitty-theme"><div class="store-preview-cover emo-kitty-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">W</span><div><b>Emo Kitty</b><small>Global profile</small></div></div></div>';
 if(type==='glitched-frame')return '<div class="store-preview-avatar glitched-frame" role="img" aria-label="Glitched profile frame"></div>';
 if(type==='glitched-nameplate')return '<div class="store-preview-nameplate glitched-nameplate">WIRED</div>';
 if(type==='glitched-theme')return '<div class="store-preview-profile glitched-theme"><div class="store-preview-cover glitched-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">W</span><div><b>Glitched</b><small>Global profile</small></div></div></div>';
 if(type==='thorn-garden-frame')return '<div class="store-preview-avatar thorn-garden-frame" aria-label="Thorn Garden profile frame"></div>';
 if(type==='thorn-garden-nameplate')return '<div class="store-preview-nameplate thorn-garden-nameplate">WIRED</div>';
 if(type==='thorn-garden-theme')return '<div class="store-preview-profile thorn-garden-theme"><div class="store-preview-cover thorn-garden-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">W</span><div><b>Thorn Garden</b><small>Global profile</small></div></div></div>';
 if(type==='frostbound-frame'||type==='inferno-frame')return '<div class="store-preview-avatar '+type+'"></div>';
 if(type==='frostbound-nameplate'||type==='inferno-nameplate')return '<div class="store-preview-nameplate '+type+'">'+(type==='frostbound-nameplate'?'❄ FROSTBOUND':'🔥 INFERNO')+' <small>WIRED</small></div>';
 if(type==='frostbound-theme'||type==='inferno-theme')return '<div class="store-preview-profile '+type+'"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">A</span><div><b>anthrax</b><small>'+ (type==='frostbound-theme'?'Frostbound':'Inferno')+' profile</small></div></div></div>';
 if(type==='moonlit-frame')return '<div class="store-preview-avatar moonlit-frame"></div>';
 if(type==='shinobi-frame')return '<div class="store-preview-avatar shinobi-frame"></div>';
 if(type==='shinobi-nameplate')return '<div class="store-preview-nameplate shinobi-nameplate">⛩ SHINOBI <small>WIRED</small></div>';
 if(type==='shadow-ninja-theme')return '<div class="store-preview-profile shadow-ninja-theme"><div class="store-preview-cover">☾</div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">忍</span><div><b>SHADOW NINJA</b><small>Global profile</small></div></div></div>';
 if(type==='kitsune-hoodie')return '<div class="store-preview-hoodie"><div class="hoodie-ears">▲　▲</div><div class="hoodie-body">🦊</div><small>KITSUNE</small></div>';
 if(type==='black-rose-frame')return '<div class="store-preview-avatar black-rose-frame"></div>';
 if(type==='black-rose-nameplate')return '<div class="store-preview-nameplate black-rose-nameplate">Black Rose</div>';
 if(type==='black-rose-theme')return '<div class="store-preview-profile black-rose-theme"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar black-rose-frame" aria-hidden="true">W</span><div><b>Black Rose</b></div></div></div>';
 if(type==='orange-frame')return '<div class="store-preview-avatar orange-fruit-frame"></div>';
 if(type==='frame')return '<div class="store-preview-avatar equipped-neon-frame"></div>';
 if(type==='orange-nameplate')return '<div class="store-preview-nameplate orange-fruit-nameplate"><span>🍃</span> WIRED <small>@anthrax</small><span>🍊</span></div>';
 if(type==='nameplate')return '<div class="store-preview-nameplate equipped-nameplate">WIRED <small>@anthrax</small></div>';
 if(type==='orange-fruit')return '<div class="store-preview-profile equipped-profile-theme orange-fruit-preview">'+orangeGroveBanner("store-preview-cover")+'<div class="store-preview-profile-head"><span class="store-preview-mini-avatar">🍊</span><div><b>WIRED MEMBER</b><small>Global profile</small></div></div><div class="store-preview-bio"><i></i><i></i></div></div>';
  if(type==='theme')return '<div class="store-preview-profile equipped-profile-theme"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">A</span><div><b class="equipped-violet-theme">anthrax</b><small>Global profile</small></div></div><div class="store-preview-bio"><i></i><i></i></div></div>';
 return '<span class="cosmetic-preview-generic">✦</span>';
}
function yokaiAccessoryOverlay(items,pet){
 const skus=new Set((items||[]).map(x=>String(x.global_store_items?.sku||x.sku||'')));
 const piece=(sku,art,style)=>skus.has(sku)?'<span title="'+escapeHTML(sku.replace(/pet-/g,'').replace(/-/g,' '))+'" style="position:absolute;'+style+';font-size:clamp(20px,5vw,34px);line-height:1;filter:drop-shadow(0 2px 6px #000);pointer-events:none">'+art+'</span>':'';
 const species=String(pet?.pet_species?.slug||pet?.pet_key||pet?.species?.slug||'').toLowerCase();
 const eclipse=''; // Eclipse Halo visual effect disabled at user's request.
 return '<span class="yokai-accessory-layer" style="position:absolute;inset:0;pointer-events:none;z-index:3">'+
 eclipse+
 piece('pet-ear-crown','🔔','top:3%;left:50%;transform:translateX(-50%)')+
 piece('pet-bunny-ears','🦊','top:0;right:17%')+
 piece('pet-bow-collar','⛓️','bottom:28%;left:50%;transform:translateX(-50%)')+
 piece('pet-star-collar','🧿','bottom:26%;left:52%')+
 piece('pet-rubber-duck','🪆','bottom:5%;right:10%')+
 piece('pet-crystal-ball','🔮','bottom:5%;left:8%')+
 piece('pet-cloud-bed','⚰️','bottom:0;left:35%')+
 piece('pet-mushroom-house','⛩️','bottom:2%;right:2%')+'</span>';
}
function yokaiBackgroundUrl(sku){
 const match=/^yokai-bg-([a-z0-9-]+)$/.exec(sku||'');
 return match?'assets/yokai-backgrounds/'+match[1]+'.webp':'';
}
function yokaiBackgroundClass(sku){
 return yokaiBackgroundUrl(sku)?' yokai-background-equipped':'';
}
function yokaiBackgroundStyle(sku){
 const url=yokaiBackgroundUrl(sku);
 return url?' style="--yokai-background:url('+url+')"':'';
}
function yokaiBackgroundCard(item,owned){
 const art=yokaiBackgroundUrl(item.sku);
 const description=(item.description||'').replace(/((?:Inspired by|Designed for) )([^.!?]+)([.!?]?)$/i,
  (_, prefix, name, punctuation) => prefix+yokaiTypeName(name)+punctuation);
 const image='<img src="'+art+'" alt="'+escapeHTML(item.name)+'" loading="lazy">';
 return '<article class="card store-item"><a class="yokai-background-preview" href="'+art+'" target="_blank" rel="noopener" aria-label="Preview '+escapeHTML(item.name)+'">'+image+'</a><h3>'+escapeHTML(item.name)+'</h3><p>'+escapeHTML(description)+'</p><div class="store-item-buy"><b>◉ '+Number(item.price_points).toLocaleString()+' points</b><button class="primary" data-store-buy="'+escapeHTML(item.id)+'" '+(owned||Number(state.globalStoreBalance)<Number(item.price_points)?'disabled':'')+'>'+(owned?'Owned':'Purchase')+'</button></div></article>';
}
let yokaiBackgroundTarget='';
async function setYokaiBackground(petId,itemId,expectedItemId=null){
 try{
  const {error}=await sb.rpc('set_my_yokai_background',{p_pet_id:petId,p_item_id:itemId,p_expected_item_id:expectedItemId});
  if(error)throw error;
  await loadYokaiBackgrounds();
  if(state.page==='store'&&wiredStoreSection==='yokai')renderGlobalStore();
  toast(itemId?'Background equipped.':'Background removed.');
 }catch(e){toast(errorText(e));}
}
async function loadYokaiBackgrounds(){
 const owner=state.user?.id;
 if(!owner){state.yokaiBackgrounds={};return;}
 const {data,error}=await sb.rpc('my_yokai_backgrounds');
 if(error)throw error;
 if(state.user?.id===owner)state.yokaiBackgrounds=Object.fromEntries((data||[]).map(row=>[row.pet_id,row]));
}
function yokaiBackgroundInventory(purchases){
 const pets=state.userPets||[];
 if(!pets.some(pet=>String(pet.id)===yokaiBackgroundTarget))yokaiBackgroundTarget=String(pets[0]?.id||'');
 const equipped=state.yokaiBackgrounds?.[yokaiBackgroundTarget];
 const picker=pets.length?yokaiCompanionPicker(pets,{name:'background-companion',label:'Companion',selected:yokaiBackgroundTarget,attributes:'data-yokai-background-target'})+
  '<button type="button" class="ghost" data-yokai-background-clear '+(equipped?'':'disabled')+'>No background</button>':'<p class="hint">Summon a yokai to equip a background.</p>';
 const rows=purchases.map(purchase=>{
  const item=purchase.global_store_items;
  const itemId=escapeHTML(purchase.item_id);
  const isEquipped=equipped?.item_id===purchase.item_id;
  const refund=Math.floor(Math.max(0,Number(purchase.price_points)||0)*.25);
  return '<article class="store-purchase-row pet-merch-inventory"><img class="yokai-background-thumb" src="'+yokaiBackgroundUrl(item.sku)+'" alt="" loading="lazy"><div><b>'+escapeHTML(item.name)+'</b><small>'+(isEquipped?'Equipped':'Owned')+'</small></div><div class="yokai-wardrobe-actions"><button type="button" class="ghost" data-yokai-background-item="'+itemId+'" '+(isEquipped?'data-unequip ':(!yokaiBackgroundTarget?'disabled':''))+'>'+(isEquipped?'Unequip':'Equip to yokai')+'</button><button type="button" class="ghost" data-store-recycle="'+escapeHTML(purchase.id)+'">Recycle · +'+refund.toLocaleString()+' points</button></div></article>';
 }).join('');
 return '<section class="store-purchases" id="myYokaiBackgrounds" tabindex="-1"><div class="section-head"><h2>My Backgrounds</h2></div>'+picker+(rows||'<p class="empty">You haven’t purchased a background yet.</p>')+'</section>';
}
function petStoreEmoji(item){
 const sku=String(item?.sku||"");
 return ({'pet-ear-crown':'🔔','pet-bunny-ears':'🦊','pet-rainbow-halo':'🌑','pet-bow-collar':'⛓️','pet-star-collar':'🧿','pet-rubber-duck':'🪆','pet-crystal-ball':'🔮','pet-cloud-bed':'⚰️','pet-mushroom-house':'⛩️' ,'sanctuary-bundle':'🪦','yokai-plushie':'👻'})[sku]||'🕯️';
}
async function recycleStorePurchase(purchaseId){
 return wiredRunTransaction('recycleStorePurchase',()=>wiredTransaction_recycleStorePurchase(purchaseId));
}
async function wiredTransaction_recycleStorePurchase(purchaseId){
 const userId=state.user?.id;
 const purchase=(state.globalStorePurchases||[]).find(p=>String(p.id)===String(purchaseId));
 if(!purchase)return toast('Purchase not found. Reload the store.');
 const refund=Math.floor(Math.max(0,Number(purchase.price_points)||0)*0.25);
 const name=purchase.global_store_items?.name||'this item';
 if(!await wiredDialog('Recycle '+name+' for '+refund.toLocaleString()+' points (25% of its original purchase price)? This permanently removes the item.'))return;
 if(state.user?.id!==userId)return;
 let result;
 try{
  const {data,error}=await sb.rpc('recycle_my_store_item',{p_purchase_id:purchaseId});
  if(error)throw error;
  result=data;
 }catch(error){toast(errorText(error));return;}
 await refreshAfterStoreTransaction(userId,'Recycled '+name+'. +'+Number(result?.refund||0).toLocaleString()+' points.',
  [loadGlobalStore,loadProfile,loadPetParadise]);
}
async function equipPetStoreItem(itemId,petId,button){
 if(!itemId||!petId){toast("Choose one of your yokai first.");return;}
 if(button){button.disabled=true;button.textContent="Equipping…";}
 try{const {error}=await sb.rpc("equip_pet_store_item",{p_pet_id:petId,p_item_id:itemId});if(error)throw error;await loadPetParadise();toast("Yokai merchandise equipped! ✨");render();}
 catch(e){toast(errorText(e));if(button){button.disabled=false;button.textContent="Equip to yokai";}}
}
let wiredStoreSection='home';
try{const savedStoreSection=sessionStorage.getItem('wired:storeSection');if(['home','profile','yokai','gifts'].includes(savedStoreSection))wiredStoreSection=savedStoreSection;}catch(e){}
const WIRED_FRIEND_GIFTS=[
 ['coffee','☕','Coffee',15],['cookie','🍪','Cookie',15],['cake','🍰','Cake',20],
 ['pizza','🍕','Pizza',20],['burger','🍔','Burger',25],['sushi','🍣','Sushi',25],
 ['cocktail','🍹','Cocktail',25],['mocktail','🍸','Mocktail',25],['dinner','🍽️','Dinner',30],
 ['flowers','💐','Flower Bouquet',90],['roses','🌹','Roses',90],['chocolates','🍫','Chocolate Box',90],
 ['teddy','🧸','Teddy Bear',90],['heart','💝','Heart Gift',90],['champagne','🍾','Champagne',150],
 ["doughnut","🍩","Doughnut",15],
 ["ice_cream","🍦","Ice Cream",20],
 ["cupcake","🧁","Cupcake",20],
 ["bubble_tea","🧋","Bubble Tea",25],
 ["ramen","🍜","Ramen",30],
 ["red_wine","🍷","Red Wine",30],
 ["withered_rose","🥀","Withered Rose",45],
 ["gothic_candle","🕯️","Gothic Candle",60],
 ["crystal_ball","🔮","Crystal Ball",120],
 ["precious_gem","💎","Precious Gem",1000],
 ["diamond_ring","💍","Diamond Ring",1500],
 ["royal_crown","👑","Royal Crown",3500]
].sort((a,b)=>a[3]-b[3]);
let wiredGiftFriends=[],wiredGiftInventory=[],wiredGiftChannel=null,wiredGiftPopupActive=false,wiredGiftTarget=null;
async function wiredBlockState(userId){
 if(!state.user||!userId||userId===state.user.id)return {blocked:false,blockedBy:false};
 const {data:mine,error}=await sb.from('wired_user_blocks').select('blocked_id').eq('blocker_id',state.user.id).eq('blocked_id',userId).maybeSingle();
 if(error)throw error;
 const {data:allowed,error:accessError}=await sb.rpc('wired_can_interact_with',{p_other:userId});
 if(accessError)throw accessError;
 return {blocked:!!mine,blockedBy:allowed===false&&!mine};
}
async function toggleWiredBlock(userId){
 if(!state.user||userId===state.user.id)return;
 const {data:existing,error:readError}=await sb.from('wired_user_blocks').select('blocked_id').eq('blocker_id',state.user.id).eq('blocked_id',userId).maybeSingle();
 if(readError)return toast(errorText(readError));
 const blocking=!existing;
 if(!await wiredDialog(blocking?'Block this member across WIRED, including all communities and gifts?':'Unblock this member across WIRED?',{danger:blocking}))return;
 const result=blocking?await sb.from('wired_user_blocks').insert({blocker_id:state.user.id,blocked_id:userId}):await sb.from('wired_user_blocks').delete().eq('blocker_id',state.user.id).eq('blocked_id',userId);
 if(result.error)return toast(errorText(result.error));
 toast(blocking?'Member blocked across WIRED.':'Member unblocked.');
 if(state.page==='member-profile'&&state.profileReturnPage==='profile-blocked')openProfilePage('profile-blocked');
 else if(state.page==='member-profile')await openMemberProfile(userId);
 else if(state.activeCommunity?.id)await openCommunityMemberProfile(userId);
}
function openGiftShopForProfile(userId,name,communityId=null){
 if(!state.user||userId===state.user.id)return;
 nav('store',{storeSection:'gifts',giftTarget:{id:userId,username:name||'WIRED member',communityId}});
 window.scrollTo({top:0,behavior:'smooth'});
}

async function loadGiftFriends(){
 if(!state.user)return;
 const [{data,error},{data:blocks,error:blockError}]=await Promise.all([sb.from('profiles').select('id,username,avatar_url').neq('id',state.user.id).order('username'),sb.from('wired_user_blocks').select('blocked_id').eq('blocker_id',state.user.id)]);
 if(error||blockError)throw error||blockError;const excluded=new Set((blocks||[]).map(b=>b.blocked_id));wiredGiftFriends=(data||[]).filter(p=>!excluded.has(p.id));
}
async function loadReturnedGiftInventory(){
 const userId=state.user?.id;
 if(!userId)return;
 const {data,error}=await sb.from('global_friend_gifts').select('id,gift_name,gift_emoji,base_points').eq('sender_id',userId).in('status',['rejected','inventory']).order('created_at',{ascending:false});
 if(error)throw error;
 if(state.user?.id===userId)wiredGiftInventory=data||[];
}
function giftRecycleRefund(gift){
 return Math.floor(Number(gift.base_points)/4);
}
async function recycleInventoryGift(giftId,button){
 return wiredRunTransaction('recycleInventoryGift',()=>wiredTransaction_recycleInventoryGift(giftId,button));
}
async function wiredTransaction_recycleInventoryGift(giftId,button){
 const userId=state.user?.id;
 if(!userId)return;
 const gift=wiredGiftInventory.find(item=>item.id===giftId);
 if(!gift)return toast('This gift is no longer in your inventory.');
 button.disabled=true;
 try{
  const refund=giftRecycleRefund(gift);
  if(!await wiredDialog('Recycle '+gift.gift_name+' for '+refund.toLocaleString()+' points (25% of its purchase price)? This permanently removes the gift.'))return;
  if(state.user?.id!==userId)return;
  let result;
  try{
   const {data,error}=await sb.rpc('recycle_my_inventory_gift',{p_gift_id:giftId});
   if(error)throw error;
   result=data;
  }catch(error){
   if(state.user?.id===userId)toast(errorText(error));
   return;
  }
  if(state.user?.id!==userId)return;
  wiredGiftInventory=wiredGiftInventory.filter(item=>item.id!==giftId);
  await refreshAfterStoreTransaction(userId,'Recycled '+gift.gift_name+'. +'+Number(result?.refund??refund).toLocaleString()+' points.',[loadGlobalStore]);
 }finally{button.disabled=false;}
}
async function resendReturnedGift(giftId){
 return wiredRunTransaction('resendReturnedGift',()=>wiredTransaction_resendReturnedGift(giftId));
}
async function wiredTransaction_resendReturnedGift(giftId){
 const userId=state.user?.id;
 if(!userId)return;
 if(!wiredGiftInventory.some(item=>item.id===giftId))return toast('This gift is no longer in your inventory.');
 const recipient=document.getElementById('giftFriendRecipient')?.value;
 if(!recipient)return toast('Choose a WIRED member to receive this gift.');
 const friend=wiredGiftFriends.find(x=>x.id===recipient)||(wiredGiftTarget?.id===recipient?wiredGiftTarget:null);
 if(!friend)return toast('Choose a recipient.');
 const {data:allowed,error:allowedError}=await sb.rpc('wired_gift_sender_allowed',{p_sender:recipient});
 if(allowedError||!allowed)return toast('Gifts are unavailable between blocked accounts.');
 const confirmed=await wiredDialog('Send this gift to '+friend.username+'? No additional points will be charged.',{danger:false});
 if(!confirmed||state.user?.id!==userId)return;
 const {error}=await sb.rpc('resend_global_friend_gift',{p_gift_id:giftId,p_recipient_id:recipient,p_sender_community_id:(wiredGiftTarget?.id===recipient?wiredGiftTarget.communityId:null)});
 if(state.user?.id!==userId)return;
 if(error)return toast(errorText(error));
 wiredGiftInventory=wiredGiftInventory.filter(item=>item.id!==giftId);
 await refreshAfterStoreTransaction(userId,'Gift sent to '+friend.username+'.',[loadReturnedGiftInventory]);
}
async function purchaseFriendGift(event){
 return wiredRunTransaction('gift-purchase',()=>wiredTransaction_purchaseFriendGift(event));
}
async function wiredTransaction_purchaseFriendGift(event){
 event.preventDefault();
 const userId=state.user?.id;
 if(!userId)return;
 const giftKey=document.getElementById('giftTypeSelect')?.value;
 const gift=WIRED_FRIEND_GIFTS.find(x=>x[0]===giftKey);
 if(!gift)return toast('Choose a gift.');
 if(gift[3]>state.globalStoreBalance)return toast('Not enough points.');
 const confirmed=await wiredDialog('Purchase '+gift[1]+' '+gift[2]+' for '+gift[3]+' points? It will be added to your gift inventory, ready to send later.',{danger:false});
 if(!confirmed||state.user?.id!==userId)return;
 const button=document.querySelector('#purchaseFriendGiftForm button[type="submit"]');if(button)button.disabled=true;
 try{
  let giftId;
  try{
   const data=await wiredPurchaseOnce('gift',{gift_key:giftKey});
   giftId=data?.gift_id;
   if(!giftId)throw new Error('Purchase could not be confirmed. Please check your points history.');
  }catch(error){
   if(state.user?.id===userId)toast(errorText(error));
   return;
  }
  if(state.user?.id!==userId)return;
  const [wallet]=await Promise.allSettled([loadGlobalStore(),loadReturnedGiftInventory()]);
  if(state.user?.id!==userId)return;
  let visible=wiredGiftInventory.some(item=>item.id===giftId);
  if(!visible){
   try{
    const {data,error}=await sb.from('global_friend_gifts').select('id,gift_name,gift_emoji,base_points')
     .eq('id',giftId).eq('sender_id',userId).eq('status','inventory').maybeSingle();
    if(state.user?.id!==userId)return;
    if(!error&&data){
     if(!wiredGiftInventory.some(item=>item.id===giftId))wiredGiftInventory.unshift(data);
     visible=true;
    }
   }catch(error){console.warn('Gift inventory confirmation unavailable',error);}
  }
  if(state.user?.id!==userId)return;
  if(state.page==='store'&&wiredStoreSection==='gifts')renderGlobalStore();
  const message=visible?gift[2]+' saved to My Gift Inventory.':gift[2]+' purchased. Gift inventory could not refresh.';
  toast(!visible||wallet.status==='rejected'?message+' Reopen Gifts to update your inventory and balance.':message);
 }finally{
  if(button)button.disabled=false;
 }
}
function mountGiftWishlists(view){
 const owner=view.querySelector("#myGiftWishlist");
 const recipientList=view.querySelector("#recipientGiftWishlist");
 const recipient=view.querySelector("#giftFriendRecipient");
 const userId=state.user?.id;
 if(!owner||!recipientList||!recipient||!userId)return;
 const current=()=>owner.isConnected&&state.user?.id===userId;
 async function loadWishes(id){
  const {data,error}=await sb.from("gift_wishlist_items").select("gift_key").eq("user_id",id);
  if(error)throw error;
  return new Set((data||[]).map(item=>item.gift_key));
 }
 const status=owner.querySelector("[role=status]");
 const choices=owner.querySelector("[data-gift-wishes]");
 owner.addEventListener("toggle",async()=>{
  if(!owner.open||owner.dataset.loaded)return;
  owner.dataset.loaded="pending";
  status.textContent="Loading wishlist…";
  try{
   const wishes=await loadWishes(userId);
   if(!current())return;
   for(const [key,icon,name] of WIRED_FRIEND_GIFTS){
    const label=document.createElement("label");
    const input=document.createElement("input");
    input.type="checkbox";
    input.checked=wishes.has(key);
    input.onchange=async()=>{
     const checked=input.checked;
     input.disabled=true;
     try{
      const table=sb.from("gift_wishlist_items");
      const {error}=checked?await table.insert({gift_key:key})
       :await table.delete().eq("user_id",userId).eq("gift_key",key);
      if(error&&!(checked&&error.code==="23505"))throw error;
      if(current())status.textContent=checked?"Added to wishlist.":"Removed from wishlist.";
     }catch(error){
      if(current()){
       input.checked=!checked;
       status.textContent=errorText(error);
      }
     }finally{input.disabled=false;}
    };
    label.append(input,document.createTextNode(" "+icon+" "+name));
    choices.append(label);
   }
   owner.dataset.loaded="true";
   status.textContent="";
  }catch(error){
   if(!current())return;
   delete owner.dataset.loaded;
   status.textContent="Could not load your wishlist. Reopen it to retry.";
  }
 });
 let request=0;
 async function loadRecipientWishes(){
  const sequence=++request;
  const id=recipient.value;
  recipientList.replaceChildren();
  recipientList.hidden=!id;
  if(!id)return;
  const heading=document.createElement("h4");
  heading.textContent="Recipient’s Wishlist";
  const message=document.createElement("p");
  message.className="hint";
  message.setAttribute("role","status");
  message.textContent="Loading wishlist…";
  recipientList.append(heading,message);
  try{
   const keys=await loadWishes(id);
   if(!current()||sequence!==request)return;
   const gifts=WIRED_FRIEND_GIFTS.filter(gift=>keys.has(gift[0]));
   if(!gifts.length){message.textContent="No wishlist items available.";return;}
   message.remove();
   for(const [key,icon,name] of gifts){
    const pick=document.createElement("button");
    pick.type="button";
    pick.className="ghost small";
    pick.textContent=icon+" "+name;
    pick.onclick=()=>{
     view.querySelector('[data-select-gift="'+CSS.escape(key)+'"]')?.click();
     view.querySelector("#giftTypeSelect")?.focus();
    };
    recipientList.append(pick);
   }
  }catch(error){
   if(current()&&sequence===request)message.textContent="Could not load this wishlist.";
  }
 }
 recipient.addEventListener("change",loadRecipientWishes);
 void loadRecipientWishes();
}

function updateGiftPrice(){
 const gift=WIRED_FRIEND_GIFTS.find(x=>x[0]===document.getElementById('giftTypeSelect')?.value);
 const target=document.getElementById('friendGiftPrice');if(!target||!gift)return;
 target.textContent='Purchase for '+gift[3]+' points. Send later from your inventory. Your friend receives '+(gift[3]+Math.ceil(gift[3]*.1))+' points when accepted, including the 10% gift bonus.';
}
function showFriendGiftPopup(gift,sender){
 const userId=state.user?.id;
 if(!userId||wiredGiftPopupActive||wiredHandledGiftIds.has(gift.id))return;
 wiredGiftPopupActive=true;
 document.getElementById('wiredFriendGiftPopup')?.remove();
 const overlay=document.createElement('div');overlay.id='wiredFriendGiftPopup';overlay.className='wired-dialog-overlay';
 overlay.innerHTML='<section class="wired-dialog wired-gift-dialog" role="dialog" aria-modal="true" aria-labelledby="wiredGiftTitle"><div class="wired-gift-big-emoji">'+escapeHTML(gift.gift_emoji)+'</div><h2 id="wiredGiftTitle">You received a gift!</h2><p><strong>'+escapeHTML(sender||'A WIRED friend')+'</strong> sent you '+escapeHTML(gift.gift_name)+' '+escapeHTML(gift.gift_emoji)+'</p><p class="wired-gift-points">+'+Number(gift.total_points)+' points will be added to your account if accepted, including the 10% gift bonus.</p><div class="wired-gift-response-actions"><button type="button" class="primary" id="acceptWiredGift">Accept gift</button><button type="button" class="ghost" id="rejectWiredGift">Reject gift</button></div></section>';
 document.body.appendChild(overlay);
 const closeGiftPopup=()=>{wiredHandledGiftIds.add(gift.id);overlay.remove();if(!document.getElementById('wiredFriendGiftPopup'))wiredGiftPopupActive=false;};
 const finishResponse=async message=>{
  closeGiftPopup();
  try{
   await refreshAfterStoreTransaction(userId,message,[loadGlobalStore]);
  }finally{
   if(state.user?.id===userId)checkIncomingFriendGifts();
  }
 };
 const respond=async accept=>{
  const acceptButton=overlay.querySelector('#acceptWiredGift'),rejectButton=overlay.querySelector('#rejectWiredGift');
  if(!overlay.isConnected||state.user?.id!==userId||acceptButton.disabled)return;
  acceptButton.disabled=true;rejectButton.disabled=true;
  let message=accept?'Gift accepted! Points added to your account.':'Gift rejected. Returned to sender’s gift inventory.';
  try{
   const {error}=await sb.rpc('respond_global_friend_gift',{p_gift_id:gift.id,p_accept:accept});
   if(state.user?.id!==userId)return;
   if(error){
    // An earlier request may have succeeded even when its response was lost.
    const {data:current, error:statusError}=await sb.from('global_friend_gifts').select('status').eq('id',gift.id).eq('recipient_id',userId).maybeSingle();
    if(state.user?.id!==userId)return;
    if(!statusError&&current&&current.status!=='pending'){
     message=current.status==='accepted'?'Gift already accepted!':'Gift already handled.';
    }else{
     throw error;
    }
   }
  }catch(error){
   if(state.user?.id===userId&&overlay.isConnected){
    toast(errorText(error));acceptButton.disabled=false;rejectButton.disabled=false;
   }
   return;
  }
  await finishResponse(message);
 };
 // Verify status before presenting actions: stale tabs must not trap members in an old popup.
 sb.from('global_friend_gifts').select('status').eq('id',gift.id).eq('recipient_id',userId).maybeSingle().then(({data})=>{
  if(state.user?.id===userId&&data&&data.status!=='pending'&&overlay.isConnected&&!overlay.querySelector('#acceptWiredGift').disabled){closeGiftPopup();checkIncomingFriendGifts();}
 }).catch(()=>{});
 overlay.querySelector('#acceptWiredGift').addEventListener('click',()=>respond(true));
 overlay.querySelector('#rejectWiredGift').addEventListener('click',()=>respond(false));
}
let wiredGiftCheckRunning=false;
const wiredHandledGiftIds=new Set();
async function checkIncomingFriendGifts(){
 if(!state.user||wiredGiftPopupActive||wiredGiftCheckRunning)return;
 wiredGiftCheckRunning=true;
 const recipient=state.user.id;
 try{
 const {data,error}=await sb.from('global_friend_gifts').select('id,sender_id,gift_name,gift_emoji,total_points,sender_profile_scope,sender_community_id').eq('recipient_id',state.user.id) .eq('status','pending').order('created_at',{ascending:true}).limit(1);
 if(error||!data?.length){if(error)console.warn('Gift inbox unavailable',error);return;}
 const gift=data[0];
 if(wiredHandledGiftIds.has(gift.id))return;
 const {data:allowed,error:allowedError}=await sb.rpc('wired_gift_sender_allowed',{p_sender:gift.sender_id});
 if(allowedError||!allowed){if(allowedError)console.warn('Gift block check failed',allowedError);return;}
 let senderName=null;
 if(gift.sender_profile_scope==='community'&&gift.sender_community_id){
  const {data:communitySender}=await sb.from('community_profiles').select('nickname').eq('community_id',gift.sender_community_id).eq('user_id',gift.sender_id).maybeSingle();
  senderName=communitySender?.nickname||null;
 }
 if(!senderName){const {data:sender}=await sb.from('profiles').select('username').eq('id',gift.sender_id).maybeSingle();senderName=sender?.username;}
 const {data:current,error:verifyError}=await sb.from('global_friend_gifts').select('status').eq('id',gift.id).eq('recipient_id',recipient).maybeSingle();
 if(verifyError||current?.status!=='pending'||state.user?.id!==recipient||wiredGiftPopupActive||wiredHandledGiftIds.has(gift.id))return;
 showFriendGiftPopup(gift,senderName);
 }finally{wiredGiftCheckRunning=false;}
}
function subscribeFriendGifts(){
 if(wiredGiftChannel){sb.removeChannel(wiredGiftChannel);wiredGiftChannel=null;}
 if(!state.user)return;
 wiredGiftChannel=sb.channel('wired-gifts-'+state.user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'global_friend_gifts',filter:'recipient_id=eq.'+state.user.id},()=>checkIncomingFriendGifts()).subscribe();
 checkIncomingFriendGifts();
}
let wiredShopKind='all',wiredShopMode='browse',wiredShopSearch='';
function renderGlobalStore(){
 const v=$('view');
 if(!state.user){v.innerHTML='<div class="section-head"><h2>Global Store</h2></div><div class="card"><p>Log in to browse the WIRED-wide store and use your points.</p><button class="primary" id="storeLoginBtn">Log in</button></div>';v.querySelector('#storeLoginBtn')?.addEventListener('click',openAuth);return;}
 const showProfile=wiredStoreSection==='profile';
 const cosmeticKinds=[['all','All'],['frame','Frames'],['chat-bubble','Chat bubbles'],['nameplate','Nameplates'],['banner','Banners'],['background','Backgrounds'],['theme','Themes'],['other','Other']];
 const cosmeticKind=item=>{
  const key=String((item?.sku||'')+' '+(item?.name||'')+' '+(item?.category||'')).toLowerCase();
  if(/chat[-_ ]?bubble/.test(key))return 'chat-bubble';
  for(const kind of ['frame','nameplate','banner','background','theme'])if(key.includes(kind))return kind;
  return 'other';
 };
 const allCosmetics=state.globalStoreItems.filter(x=>!String(x.category||"").startsWith("Yokai "));
 const sectionTab=(id,label)=>'<button type="button" data-store-section="'+id+'" aria-pressed="'+String(wiredStoreSection===id)+'">'+label+'</button>';
 const storeTabs='<nav class="wired-shop-tabs" aria-label="Store categories">'+sectionTab('home','Explore')+sectionTab('profile','Cosmetics')+sectionTab('yokai','Yokai')+sectionTab('gifts','Gifts')+'</nav>';
 const showYokai=wiredStoreSection==='yokai';
 const showGifts=wiredStoreSection==='gifts';
 const petItems=showYokai?state.globalStoreItems.filter(x=>x.category==="Yokai Backgrounds")
  .sort((a,b)=>Number(a.price_points)-Number(b.price_points)||Number(a.sort_order||0)-Number(b.sort_order||0)):[];
 const profileItems=showProfile?allCosmetics:[];
 const purchases=state.globalStorePurchases||[];
 const ownedItemIds=new Set(purchases.map(p=>String(p.item_id)));
 const petPurchases=showYokai?purchases.filter(p=>String(p.global_store_items?.category||"").startsWith("Yokai ")&&p.global_store_items.category!=="Yokai Backgrounds"):[];
 const backgroundPurchases=showYokai?purchases.filter(p=>p.global_store_items?.category==="Yokai Backgrounds"):[];
 const profilePurchases=showProfile?purchases.filter(p=>!String(p.global_store_items?.category||"").startsWith("Yokai ")):[];
 const petShop=petItems.length?'<section class="store-category-section"><div class="section-head"><h2>Yokai Backgrounds</h2><button type="button" class="ghost" data-open-yokai-backgrounds>My Backgrounds ↓</button></div><div class="store-grid">'+petItems.map(item=>yokaiBackgroundCard(item,ownedItemIds.has(String(item.id)))).join('')+'</div></section>':'';
 const profileShop=profileItems.length?'<section class="store-category-section"><div class="section-head"><div><h2>✨ Profile Cosmetics</h2><p class="hint">Customize your global profile.</p></div></div><div class="store-grid">'+profileItems.map(item=>'<article class="card store-item" data-shop-kind="'+cosmeticKind(item)+'" data-shop-search="'+escapeHTML([item.name,item.category,item.description,item.sku].filter(Boolean).join(' ').toLowerCase())+'" data-shop-owned="'+String(ownedItemIds.has(String(item.id)))+'"><div class="store-item-art store-art-'+storeCosmeticType(item)+'">'+storeItemArt(item)+'<span class="store-preview-caption">PROFILE PREVIEW</span></div><span class="pill">'+escapeHTML(item.category||'Digital item')+'</span><h3>'+escapeHTML(item.name)+'</h3><p>'+escapeHTML(item.description||'')+'</p><div class="store-item-buy"><b>◉ '+Number(item.price_points)+' points</b><button class="primary" data-store-buy="'+escapeHTML(item.id)+'" '+(ownedItemIds.has(String(item.id))||Number(state.globalStoreBalance)<Number(item.price_points)?'disabled':'')+'>'+(ownedItemIds.has(String(item.id))?'Owned':'Purchase')+'</button></div></article>').join('')+'</div></section>':'';
 const isYokaiItemEquipped=(itemId,petId)=>{const sku=(state.globalStoreItems||[]).find(i=>String(i.id)===String(itemId))?.sku;return (state.petEquipment||[]).some(e=>String(e.pet_id)===String(petId)&&(String(e.item_id||'')===String(itemId)||!!sku&&String(e.global_store_items?.sku||e.sku||'')===String(sku)));};
 const petInventory=showYokai?(petPurchases.length?petPurchases.map(p=>'<article class="store-purchase-row pet-merch-inventory"><span class="store-purchase-icon pet-inventory-emoji">'+petStoreEmoji({sku:p.global_store_items?.sku})+'</span><div><b>'+escapeHTML(p.global_store_items?.name||'Yokai merchandise')+'</b><small>'+escapeHTML(p.global_store_items?.description||'')+'</small>'+yokaiCompanionPicker(state.userPets||[],{name:'equip-'+p.item_id,label:'Equip to',selected:state.userPets?.[0]?.id,attributes:'data-yokai-target="'+escapeHTML(p.item_id)+'"'})+'</div><div class="yokai-wardrobe-actions"><button class="ghost" data-pet-equip-item="'+escapeHTML(p.item_id)+'" '+(!(state.userPets||[]).length||isYokaiItemEquipped(p.item_id,state.userPets[0]?.id)?'disabled':'')+'>'+(isYokaiItemEquipped(p.item_id,state.userPets[0]?.id)?'Equipped':'Equip to yokai')+'</button>'+('<button class="ghost" data-store-recycle="'+escapeHTML(p.id)+'">Recycle · +'+Math.floor(Math.max(0,Number(p.price_points)||0)*.25)+' points</button>')+'</div></article>').join(''):'<div class="empty">Your yokai wardrobe is empty. Choose a charm or relic above!</div>'):'';
 const equippedProfileIds=new Set([state.profile?.equipped_frame_item_id,state.profile?.equipped_nameplate_item_id,state.profile?.equipped_theme_item_id,state.profile?.equipped_banner_item_id,state.profile?.equipped_background_item_id,state.profile?.equipped_chat_bubble_item_id].filter(Boolean).map(String));
 const profileInventory=showProfile?(profilePurchases.length?profilePurchases.map(p=>'<article class="store-purchase-row profile-purchase-row purchase-'+storeCosmeticType(p.global_store_items||p)+'"><span class="store-purchase-icon">'+storeItemArt(p.global_store_items||p)+'</span><div><b>'+escapeHTML(p.global_store_items?.name||'WIRED store item')+'</b><small>'+escapeHTML(p.global_store_items?.description||'')+'</small></div><button class="ghost" data-store-equip="'+escapeHTML(p.item_id)+'" '+(equippedProfileIds.has(String(p.item_id))?'aria-label="Unequip item"':'')+'>'+(equippedProfileIds.has(String(p.item_id))?'Unequip':'Equip')+'</button>'+('<button class="ghost" data-store-recycle="'+escapeHTML(p.id)+'">Recycle · +'+Math.floor(Math.max(0,Number(p.price_points)||0)*.25)+' points</button>')+'</article>').join(''):'<div class="empty">No profile cosmetics purchased yet.</div>'):'';
 const shopColors={frame:'pink','chat-bubble':'cyan',nameplate:'lime',banner:'violet',background:'gold',theme:'orange',other:'cyan'};
 const shopSymbols={frame:'◎','chat-bubble':'▱',nameplate:'◇',banner:'▰',background:'▧',theme:'✦',other:'✧'};
 const shopCategoryCards=cosmeticKinds.filter(([kind])=>kind!=='all'&&kind!=='other').map(([kind,label])=>'<button type="button" class="wired-shop-category shop-'+shopColors[kind]+'" data-store-section="profile" data-shop-open-kind="'+kind+'"><span aria-hidden="true">'+shopSymbols[kind]+'</span><strong>'+label+'</strong></button>').join('');
 const shelves=cosmeticKinds.filter(([kind])=>kind!=='all').map(([kind,label])=>{
  const items=allCosmetics.filter(item=>cosmeticKind(item)===kind);
  if(!items.length)return '';
  return '<section class="wired-shop-shelf shop-'+shopColors[kind]+'"><div class="wired-shop-shelf-head"><h3>'+label+'</h3><button type="button" data-store-section="profile" data-shop-open-kind="'+kind+'">See all ›</button></div><div class="wired-shop-shelf-track">'+items.slice(0,6).map(item=>'<button type="button" class="wired-shop-shelf-item" data-store-section="profile" data-shop-open-kind="'+kind+'" data-shop-open-item="'+escapeHTML(item.id)+'"><div class="store-item-art">'+storeItemArt(item)+'</div><strong>'+escapeHTML(item.name)+'</strong><small>'+(ownedItemIds.has(String(item.id))?'Owned':'◉ '+Number(item.price_points).toLocaleString())+'</small></button>').join('')+'</div></section>';
 }).join('');
 const storeHome='<div class="wired-shop-home"><button type="button" class="wired-shop-inventory-link" data-store-section="profile" data-shop-open-inventory><span>My cosmetics</span><small>'+purchases.filter(p=>!String(p.global_store_items?.category||'').startsWith('Yokai ')).length+' owned · View inventory ›</small></button><div class="wired-shop-category-grid">'+shopCategoryCards+'</div>'+shelves+'<div class="wired-shop-specials"><button type="button" class="shop-lime" data-store-section="yokai"><strong>Yokai Shop</strong><small>Backgrounds &amp; wardrobe ›</small></button><button type="button" class="shop-violet" data-store-section="gifts"><strong>Gift Shop</strong><small>Browse &amp; send gifts ›</small></button></div></div>';
 const profileTools='<div class="wired-shop-tools"><div class="wired-shop-mode" role="group" aria-label="Cosmetics view"><button type="button" data-shop-mode="browse" aria-pressed="true">Browse</button><button type="button" data-shop-mode="inventory" aria-pressed="false">My inventory</button></div><div data-shop-filters><label class="wired-shop-search"><span class="sr-only">Search cosmetics</span><input type="search" data-shop-search-input placeholder="Search cosmetics…" aria-label="Search cosmetics"></label><div class="wired-shop-filters" aria-label="Cosmetic categories">'+cosmeticKinds.map(([kind,label])=>'<button type="button" data-shop-filter="'+kind+'" aria-pressed="'+String(kind==='all')+'">'+label+'</button>').join('')+'</div><p class="hint" data-shop-result-count aria-live="polite"></p></div></div>';
 const back='<button type="button" class="ghost wired-store-back" data-store-section="home">← All Shop Categories</button>';
 const inventoryProfile='<section class="store-purchases"><div class="section-head"><h2>✨ My Profile Purchases</h2><span>Your account inventory</span></div>'+profileInventory+'</section>';
 const inventoryYokai='<section class="store-purchases"><div class="section-head"><div><h2>🐾 Yokai Wardrobe</h2><span>Choose a companion to equip each item to.</span></div></div>'+petInventory+'</section>';
 const giftShop=showGifts?('<section class="card wired-gift-shop"><div class="section-head"><h2>🎁 Gifts</h2></div><p>Purchase gifts first and save them in your gift inventory. Send gifts to any WIRED member, without following or friendship requirements. Recipients receive the gift value plus a 10% bonus when accepted.</p><form id="purchaseFriendGiftForm"><label class="field">Choose a gift<select id="giftTypeSelect" required>'+WIRED_FRIEND_GIFTS.map(g=>'<option value="'+g[0]+'">'+g[1]+' '+g[2]+' · '+g[3]+' points</option>').join('')+'</select></label><div class="wired-gift-grid">'+WIRED_FRIEND_GIFTS.map(g=>'<button type="button" class="wired-gift-tile" data-select-gift="'+g[0]+'"><span>'+g[1]+'</span><strong>'+g[2]+'</strong><small>'+g[3]+' points</small></button>').join('')+'</div><p class="hint" id="friendGiftPrice"></p><button type="submit" class="primary">Purchase gift</button></form><details id="myGiftWishlist"><summary>My Gift Wishlist</summary><p class="hint">Members who can send you gifts can see your picks.</p><div class="wired-gift-grid" data-gift-wishes></div><p class="hint" role="status"></p></details><section class="wired-returned-gifts"><h3>🎁 My Gift Inventory</h3><p class="hint">Purchased and rejected gifts are stored here. Sending a gift costs no additional points.</p><label class="field">Send inventory gift to member<select id="giftFriendRecipient"><option value="">Choose a recipient</option>'+(wiredGiftTarget&&!wiredGiftFriends.some(f=>f.id===wiredGiftTarget.id)?'<option value="'+escapeHTML(wiredGiftTarget.id)+'">'+escapeHTML(wiredGiftTarget.username)+' (selected profile)</option>':'')+wiredGiftFriends.map(f=>'<option value="'+escapeHTML(f.id)+'">'+escapeHTML(f.username)+'</option>').join('')+'</select></label><section id="recipientGiftWishlist" hidden></section><div class="wired-gift-grid">'+(wiredGiftInventory.map(g=>'<article class="wired-gift-tile"><span>'+escapeHTML(g.gift_emoji)+'</span><strong>'+escapeHTML(g.gift_name)+'</strong><small>Purchased for '+Number(g.base_points)+' points</small><button type="button" class="ghost" data-resend-gift="'+escapeHTML(g.id)+'">Send gift</button><button type="button" class="ghost" data-recycle-gift="'+escapeHTML(g.id)+'">Recycle · +'+giftRecycleRefund(g).toLocaleString()+' points</button></article>').join('')||'<p class="hint">Your gift inventory is empty.</p>')+'</div></section></section>'):'';
 const contents=showProfile?profileTools+'<div data-shop-browse>'+(profileShop||'<div class="empty">No profile cosmetics available yet.</div>')+'<div class="empty" data-shop-empty hidden>No matching cosmetics.</div></div><div data-shop-inventory hidden>'+inventoryProfile+'</div>':showYokai?(petShop||'<div class="empty">No yokai backgrounds available yet.</div>')+yokaiBackgroundInventory(backgroundPurchases)+(petPurchases.length?inventoryYokai:''):showGifts?giftShop:storeHome;
 v.innerHTML='<div class="store-heading wired-shop-heading"><div class="section-head"><div><h2>WIRED Store</h2><p class="hint">Make it yours.</p></div><button type="button" class="store-wallet store-wallet-history" aria-label="View points transaction history" title="View points earned and spent"><span>Your points</span><b>◉ '+Number(state.globalStoreBalance||0)+'</b></button></div></div>'+storeTabs+'<div class="wired-shop-content">'+contents+'</div>';
 v.querySelector('#purchaseFriendGiftForm')?.addEventListener('submit',purchaseFriendGift);
 if(wiredGiftTarget){const recipient=v.querySelector('#giftFriendRecipient');if(recipient)recipient.value=wiredGiftTarget.id;}
 v.querySelectorAll('[data-recycle-gift]').forEach(button=>button.addEventListener('click',()=>recycleInventoryGift(button.dataset.recycleGift,button)));
 v.querySelectorAll('[data-resend-gift]').forEach(button=>button.addEventListener('click',()=>resendReturnedGift(button.dataset.resendGift)));
 v.querySelector('#giftTypeSelect')?.addEventListener('change',updateGiftPrice);
 v.querySelectorAll('[data-select-gift]').forEach(button=>button.addEventListener('click',()=>{const select=v.querySelector('#giftTypeSelect');if(select){select.value=button.dataset.selectGift;updateGiftPrice();}v.querySelectorAll('[data-select-gift]').forEach(tile=>tile.classList.toggle('selected',tile===button));}));
 if(wiredStoreSection==='gifts'){updateGiftPrice();mountGiftWishlists(v);}
 v.querySelector('.store-wallet-history')?.addEventListener('click',()=>void openPointsHistory());
 v.querySelectorAll('[data-store-section]').forEach(b=>b.addEventListener('click',()=>{wiredShopKind=b.dataset.shopOpenKind||'all';wiredShopMode=b.hasAttribute('data-shop-open-inventory')?'inventory':'browse';wiredShopSearch='';const openItem=b.dataset.shopOpenItem;wiredStoreSection=b.dataset.storeSection;if(wiredStoreSection!=='gifts')wiredGiftTarget=null;try{sessionStorage.setItem('wired:storeSection',wiredStoreSection);}catch(e){}saveWiredRoute();if(wiredStoreSection==='gifts')Promise.all([loadGiftFriends(),loadReturnedGiftInventory()]).then(()=>{if(state.page==='store'&&wiredStoreSection==='gifts')renderGlobalStore()}).catch(e=>toast(errorText(e)));renderGlobalStore();if(openItem){const target=Array.from(v.querySelectorAll('[data-store-buy]')).find(el=>el.dataset.storeBuy===openItem)?.closest('.store-item');target?.scrollIntoView({block:'nearest'});}}));
 if(showProfile){
  const search=v.querySelector('[data-shop-search-input]');
  const cards=[...v.querySelectorAll('[data-shop-kind]')];
  const applyFilter=()=>{
   let visible=0;
   for(const card of cards){const match=(wiredShopKind==='all'||card.dataset.shopKind===wiredShopKind)&&(!wiredShopSearch||card.dataset.shopSearch.includes(wiredShopSearch.toLowerCase()));card.hidden=!match;if(match)visible++;}
   v.querySelectorAll('[data-shop-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shopFilter===wiredShopKind)));
   const empty=v.querySelector('[data-shop-empty]');if(empty)empty.hidden=visible!==0||cards.length===0;
   const count=v.querySelector('[data-shop-result-count]');if(count)count.textContent=visible+' item'+(visible===1?'':'s');
  };
  const applyMode=()=>{
   const inventory=wiredShopMode==='inventory';
   v.querySelector('[data-shop-browse]').hidden=inventory;
   v.querySelector('[data-shop-inventory]').hidden=!inventory;
   v.querySelector('[data-shop-filters]').hidden=inventory;
   v.querySelectorAll('[data-shop-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shopMode===wiredShopMode)));
  };
  search.value=wiredShopSearch;
  search.addEventListener('input',()=>{wiredShopSearch=search.value.trim();applyFilter();});
  v.querySelectorAll('[data-shop-filter]').forEach(b=>b.addEventListener('click',()=>{wiredShopKind=b.dataset.shopFilter;applyFilter();}));
  v.querySelectorAll('[data-shop-mode]').forEach(b=>b.addEventListener('click',()=>{wiredShopMode=b.dataset.shopMode;applyMode();}));
  applyFilter();applyMode();
 }


 v.querySelectorAll('[data-store-buy]').forEach(button=>button.addEventListener('click',async()=>{
  button.disabled=true;
  await purchaseGlobalStoreItem(button.dataset.storeBuy);
  if(button.isConnected)button.disabled=false;
 }));
 v.querySelector('[data-open-yokai-backgrounds]')?.addEventListener('click',()=>{
  const inventory=v.querySelector('#myYokaiBackgrounds');
  inventory?.focus({preventScroll:true});
  inventory?.scrollIntoView();
 });
 v.querySelector('[data-yokai-background-target]')?.addEventListener('change',event=>{
  yokaiBackgroundTarget=event.target.value;
  renderGlobalStore();
  v.querySelector('[data-yokai-background-target] input:checked')?.focus({preventScroll:true});
 });
 v.querySelectorAll('[data-yokai-background-item],[data-yokai-background-clear]').forEach(button=>button.addEventListener('click',async()=>{
  const itemId=button.dataset.yokaiBackgroundItem;
  const clear=button.hasAttribute('data-unequip')||button.hasAttribute('data-yokai-background-clear');
  button.disabled=true;
  await setYokaiBackground(yokaiBackgroundTarget,clear?null:itemId,clear?state.yokaiBackgrounds?.[yokaiBackgroundTarget]?.item_id:null);
  if(button.isConnected)button.disabled=false;
 }));
 v.querySelectorAll('[data-store-equip]').forEach(b=>b.addEventListener('click',()=>toggleGlobalStoreCosmetic(b.dataset.storeEquip,b)));
 v.querySelectorAll('[data-store-recycle]').forEach(b=>b.addEventListener('click',()=>recycleStorePurchase(b.dataset.storeRecycle)));
 v.querySelectorAll('[data-pet-equip-item]').forEach(button=>{
  const id=button.dataset.petEquipItem;
  const picker=button.closest('.store-purchase-row').querySelector('[data-yokai-target]');
  const selected=()=>picker?.querySelector('input:checked')?.value;
  const update=()=>{
   const petId=selected();
   const equipped=petId&&isYokaiItemEquipped(id,petId);
   button.textContent=equipped?'Equipped':'Equip to yokai';
   button.disabled=equipped||!petId;
  };
  picker?.addEventListener('change',update);
  update();
  button.addEventListener('click',()=>equipPetStoreItem(id,selected(),button));
 });
}
function isGlobalGroupThread(thread){return thread.type==="group"||thread.kind==="group"||thread.thread_type==="group"||thread.is_group===true||thread.is_group_chat===true||Number(thread.member_count||thread.participant_count||0)>2;}
function isGlobalThread(thread){return !thread.community_id&&!thread.communityId&&thread.type!=="community"&&thread.kind!=="community";}

async function loadPetParadise(){
  if(!state.user){state.petSpecies=[];state.userPets=[];state.petEquipment=[];state.yokaiBackgrounds={};return;}
  // Use the authenticated server endpoint so the account's own collection is
  // read by the verified user id, independent of browser-side table RLS.
  const owner=state.user.id;
  const [data,progress,bonds]=await Promise.all([
   api("/pets?fresh="+Date.now()),
   sb.from("user_pets").select("id,level,xp,level_xp,xp_to_next_level,is_test_subject,allow_duel_invites").eq("owner_id",owner),
   sb.rpc("my_yokai_care_bond_days"),
   loadYokaiBackgrounds().catch(error=>console.warn("Yokai background refresh unavailable",error))
  ]);
  if(state.user?.id!==owner)return;
  state.petSpecies=data.species||[];
  const progressByPet = new Map((progress.data || []).map(pet => [pet.id, pet]));
  const bondsByPet = new Map((bonds.data||[]).map(row=>[row.pet_id,row.care_days]));
  state.userPets = (data.owned || []).map(pet => ({...pet,...progressByPet.get(pet.id),bondCareDays:bondsByPet.get(pet.id)}));
  state.petEquipment=data.equipment||[];
  const {data:careRecharges,error:careRechargeError}=await sb.rpc("my_yokai_care_recharges");
  if(!careRechargeError)state.yokaiCareRecharges=Object.fromEntries((careRecharges||[]).map(x=>[String(x.pet_id)+":"+x.action_type,x.ready_at]));
  const {data:recharges,error:rechargeError}=await sb.rpc("my_yokai_skill_recharges");
  if(!rechargeError)state.yokaiSkillRecharges=Object.fromEntries((recharges||[]).map(x=>[String(x.pet_id),x.ready_at]));
  const {data:evolvedRecharges,error:evolvedRechargeError}=await sb.rpc("my_evolved_yokai_skill_recharges");
  if(!evolvedRechargeError)state.evolvedYokaiSkillRecharges=Object.fromEntries((evolvedRecharges||[]).map(x=>[String(x.pet_id),x.ready_at]));
  const {data:ascendantRecharges,error:ascendantRechargeError}=await sb.rpc("my_ascendant_yokai_skill_recharges");
  if(!ascendantRechargeError)state.ascendantYokaiSkillRecharges=Object.fromEntries((ascendantRecharges||[]).map(x=>[String(x.pet_id),x.ready_at]));
  const {data:eternalRecharges,error:eternalRechargeError}=await sb.rpc("my_eternal_yokai_skill_recharges");
  if(!eternalRechargeError)state.eternalYokaiSkillRecharges=Object.fromEntries((eternalRecharges||[]).map(x=>[String(x.pet_id),x.ready_at]));
  const {data:pastAdoptions,error:adoptionHistoryError}=await sb.from("global_wallet_transactions").select("id").eq("user_id",state.user.id).eq("transaction_type","purchase").like("source_id","pet:%").limit(1);
  state.freeFirstCommonAvailable=!state.userPets.length&&!adoptionHistoryError&&!(pastAdoptions||[]).length;
}
function renameOwnedYokai(id){
 const pet=(state.userPets||[]).find(p=>String(p.id)===String(id));
 if(!pet||!state.user)return;
 const species=pet.pet_species||{}, original=yokaiTypeName(species.name)||"Yokai";
 document.getElementById("yokaiAcquisitionOverlay")?.remove();
 const overlay=document.createElement("div");overlay.id="yokaiAcquisitionOverlay";overlay.className="yokai-acquisition-overlay";
 overlay.innerHTML='<div class="yokai-acquisition-box" role="dialog" aria-modal="true" aria-label="Rename companion"><h2>Rename Companion</h2><form><label>Companion name<input maxlength="24" required autocomplete="off"></label><div class="yokai-acquisition-actions"><button type="button" class="ghost" data-cancel>Cancel</button><button type="button" class="ghost" data-reset>Restore original name</button><button type="submit" class="primary">Save name</button></div></form></div>';
 const form=overlay.querySelector("form"),input=form.querySelector("input");
 input.value=pet.nickname||original;
 overlay.querySelector("[data-cancel]").onclick=()=>overlay.remove();
 overlay.querySelector("[data-reset]").onclick=()=>{input.value=original;input.focus();};
 form.onsubmit=async e=>{
  e.preventDefault();const name=input.value.trim();if(!name||name.length>24){toast("Enter a name of 1–24 characters.");return;}
  const btn=form.querySelector('[type="submit"]');btn.disabled=true;
  try{
   const {data,error}=await sb.from("user_pets").update({nickname:name}).eq("id",id).eq("owner_id",state.user.id).select("id");
   if(error||!data?.length)throw error||new Error("Could not save companion name.");
   overlay.remove();await loadPetParadise();render();toast("Companion renamed!");
  }catch(err){toast(errorText(err));btn.disabled=false;}
 };
 document.body.appendChild(overlay);input.focus();input.select();
}
function yokaiAcquisitionDialog(species,petId){
 document.getElementById("yokaiAcquisitionOverlay")?.remove();
 const overlay=document.createElement("div");overlay.id="yokaiAcquisitionOverlay";overlay.className="yokai-acquisition-overlay";
 const title=escapeHTML(yokaiTypeName(species.name)||"Yokai");
 const close=()=>overlay.remove();
 const showName=()=>{
  overlay.querySelector(".yokai-acquisition-box").innerHTML='<h2>Name Your New Companion</h2><p>What would you like to call your '+title+'?</p><form id="yokaiNewNameForm"><input id="yokaiNewNameInput" maxlength="24" required placeholder="Companion name" autocomplete="off"><div class="yokai-acquisition-actions"><button type="button" class="ghost" id="yokaiSkipName">Maybe later</button><button class="primary" type="submit">Save name</button></div></form>';
  overlay.querySelector("#yokaiSkipName").onclick=close;
  overlay.querySelector("#yokaiNewNameForm").onsubmit=async e=>{
   e.preventDefault();const name=overlay.querySelector("#yokaiNewNameInput").value.trim();if(!name||!petId)return;
   const btn=e.currentTarget.querySelector('[type="submit"]');btn.disabled=true;btn.textContent="Saving…";
   const {data,error}=await sb.from("user_pets").update({nickname:name}).eq("id",petId).eq("owner_id",state.user.id).select("id");
   if(error||!data?.length){toast(errorText(error||new Error("Could not save companion name.")));btn.disabled=false;btn.textContent="Save name";return;}
   close();await loadPetParadise();render();toast("Your companion is now named "+name+"!");
  };
  overlay.querySelector("#yokaiNewNameInput").focus();
 };
 overlay.innerHTML='<div class="yokai-acquisition-box" role="dialog" aria-modal="true" aria-label="New Yokai companion"><h2>Congratulations!</h2><p>You’ve befriended a '+title+'. Would you like to name your new companion?</p><div class="yokai-acquisition-actions"><button type="button" class="ghost" id="yokaiNameLater">Not now</button><button type="button" class="primary" id="yokaiNameNow">Yes, name them</button></div></div>';
 document.body.appendChild(overlay);
 overlay.querySelector("#yokaiNameLater").onclick=close;
 overlay.querySelector("#yokaiNameNow").onclick=showName;
}
const YOKAI_OWNERSHIP_LIMIT=5;
async function adoptPet(slug){
 return wiredRunTransaction('adopt',()=>wiredTransaction_adoptPet(slug));
}
async function wiredTransaction_adoptPet(slug){
 const userId=state.user?.id;if(!userId)return;
 if(!wiredStaffAccess&&(state.userPets||[]).length>=YOKAI_OWNERSHIP_LIMIT)return toast("You can own up to 5 yokai companions.");
 const species=state.petSpecies.find(p=>p.slug===slug);if(!species)return;
 const button=document.querySelector('[data-pet-adopt="'+CSS.escape(slug)+'"]');
 if(button){button.disabled=true;button.textContent="Adopting…";}
 let petId;
 try{
  const data=await wiredPurchaseOnce('adoption',{species_slug:slug,nickname:species.name});
  petId=data.pet_id;
 }catch(e){
  if(state.user?.id===userId)toast(errorText(e)+" Check My Yokai and your points history before retrying.");
  if(button){button.disabled=false;button.textContent=species.adoption_cost?"Adopt · "+species.adoption_cost+" pts":"Adopt for free";}
  return;
 }
 if(state.user?.id!==userId)return;
 try{
  await loadPetParadise();
  if(state.user?.id!==userId)return;
  render();
 }catch(e){
  if(state.user?.id===userId)toast("Adoption confirmed. Refresh My Yokai to see your companion; do not adopt again to retry loading.");
  return;
 }
 if(petId)yokaiAcquisitionDialog(species,petId);
 else toast("Adoption completed. Check My Yokai for your companion.");
}
// Companion dialogue is cosmetic: the server remains authoritative for care rewards.
const YOKAI_WHISPERS={"Kodama":["The roots remember every footstep.","The forest has been listening.","Do not wake what sleeps beneath the bark."],"Zashiki-warashi":["I heard someone breathing in the empty room.","Will you stay? The others never do.","The house remembers those who leave."],"Kappa":["The river is deeper than it looks.","Come closer. The water is lovely.","I know what waits beneath the surface."],"Kitsune":["You believe everything I tell you? How delightful.","One of my faces is telling the truth.","A secret for a secret, little mortal."],"Bakeneko":["The shadows obey me better than you do.","Did you hear the voice behind you?","I have worn many faces before this one."],"Oni":["Do not mistake patience for mercy.","I hunger for a worthy challenge.","Even mountains tremble when I wake."],"Yatagarasu":["Three paths lie ahead. Two end in darkness.","I have seen the omen already.","The sky remembers what you have forgotten."],"Tengu":["Pride is a blade. Yours is dull.","The mountain has judged you.","Earn my respect, or face the wind."],"Yuki-onna":["The snow will keep your secrets forever.","Your breath is so wonderfully fragile.","Silence is prettiest beneath the ice."],"Nurikabe":["There is no way around me.","The road behind you has vanished.","I can wait longer than you can."],"Rokurokubi":["I saw what you hid after midnight.","Your window was open last night.","There is nowhere my gaze cannot reach."],"Jorogumo":["Every thread leads back to me.","Struggle if you wish. It amuses me.","My web has room for one more secret."],"Nekomata":["The dead have excellent stories.","My second tail knows your secrets.","The candles flicker when I am pleased."],"Kasa-obake":["Did that shadow just blink?","Rain hides the loveliest screams.","Peekaboo. I was behind you all along."],"Shinigami":["Your time is borrowed.","I can hear the silence between your heartbeats.","Every name finds its way into my ledger."],"Amabie":["The tide brings a warning tonight.","Some futures should remain beneath the waves.","I have seen what the sea will claim."],"Gashadokuro":["The bones beneath the earth are restless.","I hear the living from miles away.","My hunger outlives empires."],"Ushi-oni":["The shore is no place for the careless.","The black tide rises for me.","I do not forgive trespassers."],"Onryō":["Betrayal echoes beyond the grave.","I have not forgotten a single face.","Revenge is patient. So am I."],"Komainu":["The shrine is watching through my eyes.","One step closer, and be judged.","My oath was carved in stone."],"Futakuchi-onna":["One mouth smiles. The other hungers.","Did you hear my hair whisper?","There is never enough to satisfy me."],"Kamaitachi":["Too slow. The wind already cut you.","I dance where blades cannot be seen.","Hear that? The storm is laughing."],"Nurarihyon":["You seem surprised to find me here.","This house has always been mine.","Do sit. I insist."],"Sasquatch":["I have watched you from the tree line.","The wilderness keeps its own laws.","You are not alone among these trees."],"Yeti":["The mountain has no mercy.","I can smell fear through the snow.","Even the blizzard knows my name."]};
const yokaiSpeech=new Map();
const yokaiBondMilestones=[
 {care:0,bonus:0,label:'Getting acquainted',dialogue:''},
 {care:3,bonus:2,label:'Familiar',dialogue:'I know your footsteps now.'},
 {care:14,bonus:4,label:'Trusted',dialogue:'When the veil grows thin, I will stay beside you.'},
 {care:30,bonus:6,label:'Kindred',dialogue:'Even beyond the veil, I would find you again.'}
];
function yokaiBondMilestone(pet){
 return yokaiBondMilestones.findLast(tier=>tier.care<=(pet.bondCareDays??0));
}
function yokaiBondMarkup(pet){
 if(pet.bondCareDays==null)return '<p class="hint">Care bond progress unavailable.</p>';
 const milestone=yokaiBondMilestone(pet);
 const next=yokaiBondMilestones.find(tier=>tier.care>milestone.care);
 return '<div class="pet-stat"><strong>Care bond · '+milestone.label+'</strong>'+
  '<div><progress aria-label="Care bond progress" value="'+pet.bondCareDays+'" max="'+yokaiBondMilestones.at(-1).care+'"></progress></div>'+
  '<small>'+(next?pet.bondCareDays+' / '+next.care+' care days to '+next.label:'Highest bond reached')+'</small><small>One bond day per UTC day with care.</small>'+
  (milestone.bonus?'<small>+'+milestone.bonus+'% XP and points from care and skills. Fractional bonuses carry over.</small>':'')+'</div>';
}

function yokaiReaction(pet,action){
  const species=pet.pet_species||{};
  const lines=YOKAI_WHISPERS[species.name]||["The veil stirs around us.","Something unseen is watching.","The shadows know your name."];
  const mood=Number(pet.hunger)<25?"hungry":Number(pet.energy)<25?"tired":Number(pet.happiness)<25?"lonely":"steady";
  const moods={hungry:"My hunger grows stronger.",tired:"Even I must retreat into darkness.",lonely:"Have you forgotten the one who watches you?"};
  const prefix=action==="feed"?"An offering. How interesting.":action==="play"?"You dare to summon my attention?":"The shadows grow quiet.";
  const quote=mood!=="steady"&&Math.random()<0.45?moods[mood]:lines[Math.floor(Math.random()*lines.length)];
  const bondDialogue=yokaiBondMilestone(pet).dialogue;
  return prefix+" "+(bondDialogue&&mood==="steady"&&Math.random()<0.5?bondDialogue:quote);
}
const yokaiCareActions = {
  feed: "🥩 Feed",
  play: "⚔️ Train",
  rest: "🌙 Rest"
};
const pendingYokaiCare = new Set();

function yokaiCareButtonStatus(petId, action) {
  const key = petId + ":" + action;
  if(pendingYokaiCare.has(key))return {disabled:true,label:"Working…"};
  const remaining = yokaiRechargeLabel(state.yokaiCareRecharges?.[key]);
  return {disabled:Boolean(remaining),label:remaining ? "Ready in "+remaining.replace(/^00:/,"") : "Ready"};
}

function yokaiCareButtonsMarkup(pet) {
  const petId = pet.id;
  const baseXp = 1 + Math.floor(((Number(pet.level) || 1) - 1) / 5);
  return Object.entries(yokaiCareActions).map(([action,label])=>{
    const status = yokaiCareButtonStatus(petId,action);
    return '<button type="button" class="pet-action" data-pet-care="'+escapeHTML(petId)+'" data-action="'+action+'"'+(status.disabled?' disabled':'')+'>'+label+'<br><span>+'+baseXp+' base XP</span><br><span data-care-status>'+status.label+'</span></button>';
  }).join('');
}

function yokaiCareReadyCount(petId){
  return Object.keys(yokaiCareActions).filter(action=>!yokaiCareButtonStatus(petId,action).disabled).length;
}
function yokaiCareReadyLabel(petId){
  return yokaiCareReadyCount(petId)+' / 3 care actions ready';
}
let careReadyFilterUserId=null;
function updateYokaiCareFilter(){
  const filter=$('yokaiCareReadyOnly');
  if(!filter)return;
  const section=filter.closest('.pet-section');
  let shown=0;
  section.querySelectorAll('[data-owned-yokai]').forEach(card=>{
    card.hidden=filter.checked&&yokaiCareReadyCount(card.dataset.ownedYokai)===0;
    if(!card.hidden)shown++;
  });
  section.querySelectorAll('.yokai-rarity-group').forEach(group=>{
    group.hidden=!group.querySelector('[data-owned-yokai]:not([hidden])');
  });
  $('yokaiCareFilterEmpty').hidden=!filter.checked||shown>0;
}
function updateYokaiCareButtons() {
  updateYokaiCareFilter();
  document.querySelectorAll('[data-yokai-care-summary]').forEach(summary=>{
    const label=yokaiCareReadyLabel(summary.dataset.yokaiCareSummary);
    if(summary.textContent!==label)summary.textContent=label;
  });
  document.querySelectorAll("[data-pet-care]").forEach(button=>{
    const status = yokaiCareButtonStatus(button.dataset.petCare,button.dataset.action);
    button.disabled = status.disabled;
    const label = button.querySelector("[data-care-status]");
    if(label.textContent !== status.label)label.textContent = status.label;
  });
}

async function careForPet(id,action){
  if(yokaiCareButtonStatus(id,action).disabled)return;
  const owner = state.user?.id;
  const key = id + ":" + action;
  const startedAt = Date.now();
  pendingYokaiCare.add(key);
  updateYokaiCareButtons();
  try{
    const {error}=await sb.rpc("care_for_yokai_sheet",{p_pet_id:id,p_action:action});
    if(error){
      if(state.user?.id===owner)await loadPetParadise().catch(()=>{});
      throw error;
    }
    if(state.user?.id!==owner)return;
    // Use the existing 15-minute cooldown until the refresh returns a server timestamp.
    state.yokaiCareRecharges ??= {};
    state.yokaiCareRecharges[key] = new Date(startedAt + 15 * 60 * 1000).toISOString();
    await Promise.allSettled([loadPetParadise(),loadGlobalStore()]);
    if(state.user?.id!==owner)return;
    const caredPet=(state.userPets||[]).find(p=>String(p.id)===String(id));
    if(caredPet)yokaiSpeech.set(String(id),yokaiReaction(caredPet,action));
    render();
    const {data:careHistory,error:careHistoryError}=await sb.from("pet_actions")
      .select("xp_awarded,points_awarded").eq("user_id",owner).eq("pet_id",id).eq("action_type",action)
      .order("created_at",{ascending:false}).limit(1);
    if(state.user?.id!==owner)return;
    const reward=careHistoryError?null:careHistory?.[0];
    const message=action==="feed"?"Yum! Your pet enjoyed its snack.":action==="play"?"Training complete!":"Your pet is feeling refreshed.";
    const xp = reward?.xp_awarded;
    const points = reward?.points_awarded;
    const xpMessage = xp != null ? " +" + xp + " XP." : "";
    const pointsMessage = points != null ? " +" + points + " WIRED points! ✨" : " Points awarded to your wallet.";
    toast(message + xpMessage + pointsMessage);
  }catch(e){
    if(state.user?.id===owner)toast(errorText(e));
  }finally{
    pendingYokaiCare.delete(key);
    updateYokaiCareButtons();
  }
}
async function invokeEternalYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking eternal skill…";}
 try{
  const {data,error}=await sb.rpc("invoke_eternal_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"✦ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP · +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);render();
  toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 7 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeAscendantYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking ascendant skill…";}
 try{
  const {data,error}=await sb.rpc("invoke_ascendant_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"✦ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP · +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);render();
  toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 5 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeEvolvedYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking awakened skill…";}
 try{
  const {data,error}=await sb.rpc("invoke_evolved_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"✦ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP · +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);
  render();toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 3 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking…";}
 try{
  const {data,error}=await sb.rpc("invoke_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  const pet=(state.userPets||[]).find(p=>String(p.id)===String(id));
  const skill=data?.skill||pet?.pet_species?.ability_name||"Yokai skill";
  yokaiSpeech.set(String(id),"✦ "+skill+" unleashed! "+(data?.critical?"A rare omen magnifies its power. ":"")+"+"+Number(data?.xp||0)+" XP · +"+Number(data?.points||0)+" points"+(data?.energy?" · +"+data.energy+" energy":"")+(data?.happiness?" · +"+data.happiness+" happiness":"")+(data?.fullness?" · +"+data.fullness+" fullness":""));
  await Promise.all([loadPetParadise(),loadGlobalStore()]);render();toast(skill+" activated! +"+Number(data?.points||0)+" points. Skill recharges in 1 hour.");
 }catch(e){
  await loadPetParadise().catch(()=>{});
  render();
  if(!Object.keys(state.yokaiSkillRecharges||{}).some(k=>k===String(id)))toast(errorText(e));
 }
}
async function releasePet(id,button){
  const pet=(state.userPets||[]).find(x=>String(x.id)===String(id));
  const species=pet?.pet_species||{};
  const label=yokaiCompanionName(pet?.nickname,species.name)||"this yokai";
  if(!await wiredDialog("Release "+label+"? This permanently removes the companion from your collection. No WIRED points will be refunded."))return;
  if(button){button.disabled=true;button.textContent="Releasing…";}
  try{
    // Use the authenticated database RPC and require its success response.
    const {data,error}=await sb.rpc("release_pet",{p_pet_id:id});
    if(error)throw error;
    if(data!==true)throw new Error("The release was not confirmed by the server.");
    await Promise.all([loadPetParadise(),loadProfile()]);
    if(state.profile?.companion?.id===id)state.profile.companion=null;
    if((state.userPets||[]).some(x=>String(x.id)===String(id))){
      throw new Error("The yokai still appears in your collection. Please refresh and try again.");
    }
    render();
    toast(label+" has been released.");
  }catch(e){
    const message=errorText(e);
    if(/only release a companion you own/i.test(message)){
      try{
        await loadPetParadise();
        render();
        if(!(state.userPets||[]).some(x=>String(x.id)===String(id))){
          toast(label+" was already released. Your collection has been refreshed.");
          return;
        }
      }catch(refreshError){console.warn("Yokai refresh failed",refreshError);}
    }
    toast(message);
    if(button){button.disabled=false;button.textContent="Release Companion";}
  }
}
function yokaiPortraitUrl(name,slug,level=1){
  const keys=[slug,name].filter(Boolean).map(value=>String(value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,""));
  const base="./assets/yokai/";
  if(keys.includes("jinmenken")){
    const stage=level>=90?4:level>=45?3:level>=15?2:1;
    return base+["jinmenken-1.gif","jinmenken-2.gif","jinmenken-3.gif","jinmenken-4.jpg"][stage-1];
  }
  if(keys.includes("shironeri")){
    const stage=level>=90?4:level>=45?3:level>=15?2:1;
    return base+"shironeri-"+stage+".gif";
  }
  if(keys.includes("yanari") && level>=15){
    const stage=level>=90?4:level>=45?3:2;
    return base+"yanari-"+stage+".gif";
  }
  if(keys.includes("akamanto") && level>=15){
    const stage=level>=90?4:level>=45?3:2;
    return base+"aka-manto-"+stage+".gif";
  }
  if(keys.includes("nuppeppo")){
    if(level>=90) return base+"nuppeppo-4.gif";
    if(level>=45) return base+"nuppeppo-3.gif";
    if(!(level>=15)) return base+"nuppeppo-1.gif?v=2";
  }
  const gifs={
    "makuwaurinobakemono":"makuwauri no bakemono.GIF",
    "tsutsugamushi":"tsutsugamushi.GIF",
    "akamanto":"aka manto.GIF",
    "betobetosan":"betobeto-san.GIF",
    "dodomeki":"dodomeki.GIF",
    "nureonna":"nure-onna.GIF",
    "kejoro":"kejōrō.GIF",
    "kejorō":"kejōrō.GIF",
    "keukegen":"keukegen.GIF",
    "nuppeppo":"nuppeppō.GIF",
    "yanari":"yanari.GIF",
    "sasquatch":"Sasquatch.GIF",
    "amabie":"amabie.GIF",
    "bakeneko":"bakeneko.GIF",
    "futakuchionna":"futakuchi-onna .GIF",
    "gashadokuro":"gashadokuro.GIF",
    "jurogumo":"jurogumo.GIF",
    "kamaitachi":"kamaitachi.GIF",
    "kappa":"kappa.GIF",
    "kasaobake":"kasa-obake.GIF",
    "kitsune":"kitsune.GIF",
    "kodama":"kodama.GIF",
    "komainu":"komainu.GIF",
    "nekomata":"nekomata.GIF",
    "nurarihyon":"nurarihyon.GIF",
    "nurikabe":"nurikabe.GIF",
    "oni":"oni.GIF",
    "onryo":"onryō.GIF",
    "rokurokubi":"rokurokubi.GIF",
    "shinigami":"shinigami.GIF",
    "tengu":"tengu.GIF",
    "ushioni":"ushi-oni.gif",
    "yatagarasu":"yatagarasu.GIF",
    "yeti":"yeti.GIF",
    "yukionna":"yuki-onna.GIF",
    "zashikiwarashi":"zashiki-warashi.GIF",
    "bigfoot":"Sasquatch.GIF",
    "jorogumo":"jurogumo.GIF"
  };
  const aliases={mythicalyeti:"yeti",yokaiyeti:"yeti",snowyeti:"yeti",mythicalsasquatch:"sasquatch"};
  for(const key of keys){
    const match=gifs[key]||gifs[aliases[key]];
    if(match) return base+encodeURIComponent(match)+"?v=105";
  }
  return "";
}
function yokaiTestSubjectBadge(pet) {
  return pet.is_test_subject === true
    ? '<span class="yokai-test-subject"><span class="yokai-test-subject-icon" aria-hidden="true">☣︎</span> <span class="yokai-test-subject-label">Test Subject</span></span>'
    : '';
}

function yokaiCompanionPortrait(pet){
 const species=pet?.pet_species||{};
 const portrait=yokaiPortraitUrl(species.name,species.slug,pet?.level);
 return portrait?'<img src="'+escapeHTML(portrait)+'" alt="" loading="lazy">':'<span aria-hidden="true">☾</span>';
}

function yokaiCompanionPicker(pets, {name, label, selected = '', allowNone = false, attributes = '', showLevel = false, showRarity = false}) {
  const group = escapeHTML(name);
  const choices = pets.map(pet => {
    const species = pet.pet_species || {};
    const nickname = yokaiCompanionName(pet.nickname,species.name) || 'Yokai';
    const details = [
      species.name && yokaiTypeName(species.name) !== nickname ? escapeHTML(yokaiTypeName(species.name)) : '',
      showLevel ? 'Level ' + escapeHTML(pet.level ?? 1) : '',
      showRarity && species.rarity ? escapeHTML(species.rarity.toLowerCase().replace(/^./, letter => letter.toUpperCase())) : ''
    ].filter(Boolean).join(' · ');
    return '<label class="yokai-companion-option"><input type="radio" name="' + group + '" value="' +
      escapeHTML(pet.id) + '"' + (String(pet.id) === String(selected) ? ' checked' : '') + '>' +
      yokaiCompanionPortrait(pet) +
      '<span><strong>' + escapeHTML(nickname) + '</strong>' +
      (details ? '<small>' + details + '</small>' : '') + yokaiTestSubjectBadge(pet) + '</span></label>';
  });
  if (allowNone) choices.unshift('<label class="yokai-companion-option"><input type="radio" name="' +
    group + '" value=""' + (selected ? '' : ' checked') + '><span>No companion</span></label>');
  return '<fieldset class="yokai-companion-picker" ' + attributes + '><legend>' + escapeHTML(label) +
    '</legend>' + choices.join('') + '</fieldset>';
}
function petStat(label,value,icon){
  const n=Math.max(0,Math.min(100,Number(value)||0));
  return '<div class="pet-stat"><div><span>'+icon+' '+label+'</span><b>'+n+'%</b></div><div class="pet-stat-track"><i style="width:'+n+'%"></i></div></div>';
}
function yokaiRechargeLabel(readyAt){
 const remaining=Math.max(0,Math.ceil((Date.parse(readyAt)-Date.now())/1000));
 if(!remaining)return null;
 return String(Math.floor(remaining/3600)).padStart(2,"0")+":"+String(Math.floor(remaining%3600/60)).padStart(2,"0")+":"+String(remaining%60).padStart(2,"0");
}
const yokaiSpeciesSkillNames = {"shironeri":["Stitched Coil","Tattered Lash","Hollow Roar"],"tsutsugamushi":["Crescent Lash","Pestilent Bite","Plague Frenzy"],"makuwauri no bakemono":["Crescent Cleave","Harvest Fury","Cursed Samurai’s Wrath"],"makuwauri-no-bakemono":["Crescent Cleave","Harvest Fury","Cursed Samurai’s Wrath"],"jinmenken": ["Gravewind", "Cursed Stream", "Doom Dump"], "aka manto": ["Scarlet Deception", "Curse of the Red Cloak", "Final Choice"], "aka-manto": ["Scarlet Deception", "Curse of the Red Cloak", "Final Choice"]};
const yokaiEvolutionSkillDescriptions = {
  "shironeri":["Coils its stitched body around its target.","Whips at its target with strips of tattered cloth.","Unleashes a roar from its fully awakened dragon form."],
  "makuwauri no bakemono":["Sweeps its katana in a crescent arc.","Unleashes a furious series of golden slashes.","Channels its final awakening into a devastating sword strike."],
  "tsutsugamushi":["Sweeps its crescent tail at the opponent.","Delivers a venomous mandible bite.","Unleashes a frenzy of mandible and tail strikes."],
  "jinmenken": ["Lets out a fart that rolls across the arena as a foul green cloud.", "Lifts a hind leg and sends a cursed stream of pee at its target.", "Squats and drops a steaming turd that lands with a heavy thud."],
  "aka manto": ["Conjures deceptive crimson and blue illusions to strike from an unexpected direction.", "Unfurls its cursed mantle in a powerful wave of crimson energy.", "Unleashes the full power of its final awakening in a devastating crimson strike."],
  "betobeto-san": ["A second pair of footsteps joins its own, tracking whoever dares look back.", "The whole road goes quiet except for a single step that lands just behind you.", "It folds the road into an endless procession of footsteps, then walks out alone."],
  "kappa": ["It stirs the pond into a tight whirlpool and reels the current in with its webbed hands.", "The river bends to its will, sweeping past the banks it guards.", "It opens a path into the riverbed and sends the drowned current surging back through it."],
  "kasa-obake": ["It spins on its one foot and whips up a gust beneath its open canopy.", "It calls down a shower of phantom umbrellas that snap shut in unison.", "Its canopy opens onto a midnight storm, and every raindrop echoes with laughter."],
  "keukegen": ["Its tangled fur releases a drifting cloud that creeps into the cracks around it.", "It blankets the room in a living mat of hair that ripples with every footstep.", "It sheds its blight into the shadows, and the shadows crawl back wearing its fur."],
  "kodama": ["It calls thorny roots from the ground to close around a trespasser’s tracks.", "The forest answers its whisper, sending branches to bar every path out.", "It draws the forest through the veil in one breath, and an ancient grove rises in its wake."],
  "nurikabe": ["It raises another wall behind itself, closing a route that looked open a moment ago.", "It turns the path into a courtyard of shifting walls that answer to its will.", "It seals the horizon behind one impossible wall, then tears it open to reveal the void."],
  "yanari": ["It hammers the rafters until the whole room rattles in rhythm.", "It stamps once, and every floorboard rises in a wave from one end of the room to the other.", "It shakes the house so fiercely that the echo survives after the walls fall silent."],
  "zashiki-warashi": ["It winds up a toy that runs on stolen good luck and refuses to stop laughing.", "It turns the house into a game where the doors only open when it wins.", "It cracks its favorite toy and spills a lifetime of hoarded fortune into the room."],
  "dodomeki": ["The eyes along its arms open together and spot every hidden trinket.", "It floods the room with phantom eyes, watching every hand that moves.", "It opens its last hidden eye and sees through every disguise the living have ever worn."],
  "kejoro": ["Her hair unfurls in measured strands, tracing every movement in the room.", "She weaves her tresses into a curtain that closes around whatever she chooses to keep.", "She draws one long strand through the veil and pulls a storm of spectral hair after it."],
  "nuppeppo": ["It leaves a clinging trail of grave-cold mist as it lumbers closer.", "It gathers the mist into a swollen shape that mimics its outstretched embrace.", "It reaches through the veil and gathers the last warmth from the other side into its arms."],
  "nure-onna": ["She coils beneath the river, letting a false reflection draw eyes away from her tail.", "She winds the current into a ring and lets her reflection speak from every side.", "She parts the river’s surface like a veil, revealing a depth with no bottom."],
  "amabie": ["Its scales catch the moonlight and briefly show the shape of the next wave.", "It sings a warning that rises from every pool before the first drop falls.", "It parts a wall of black water to reveal a prophecy written in pale scales."],
  "bakeneko": ["It borrows a familiar voice and sends it purring from an empty corner.", "It casts a roomful of feline shadows, each speaking with a different borrowed voice.", "It tears open the silence and releases every voice it has ever stolen at once."],
  "kamaitachi": ["It snaps a wing-arm outward, carving two crossing trails into the wind.", "It spins into a howling vortex that flings crescent gusts in every direction.", "It strikes the air so quickly that the storm splits around a moment of perfect silence."],
  "kitsune": ["It scatters foxfire into a trail of false footprints that lead back to its den.", "It raises a ring of foxfire doubles, each one wearing a different expression.", "It burns through its own mirage and steps from the flames while the false world falls away."],
  "komainu": ["It stamps the shrine threshold and wakes the guardian light beneath the stones.", "It calls spectral shrine guardians to stand watch at every approach.", "It opens the oldest shrine gate and draws its sleeping ward into the courtyard."],
  "nekomata": ["Its two tails draw separate trails of blue gravefire that meet in midair.", "It circles the graveyard once, dancing between lanterns lit by its twin tails.", "It lifts both tails and pulls a blue blaze through the veil, lighting the graves from beneath."],
  "tengu": ["It beats its wings sharply and shapes the gust into a clean downward cut.", "It circles high above the shrine, gathering the storm before dropping through its center.", "It drives a final gale through the clouds, leaving a blade-thin opening from sky to earth."],
  "futakuchi-onna": ["Her hair lifts strand by strand as the hidden mouth whispers for another bite.", "The hidden mouth draws the room’s shadows toward it while her face remains still.", "She lets her hair fall, and the unseen mouth swallows the last echo in the room."],
  "oni": ["It drives a fist into the ground, waking a line of embers across its territory.", "Its roar calls a ring of flame that surges with every step it takes.", "It breaks the seal beneath its feet and lets the heat of its domain roar into the open."],
  "rokurokubi": ["Her neck slips around a corner while her body sits perfectly still.", "She threads her neck through the rafters and watches the room from above.", "She stretches past the last visible doorway and draws back a laugh from beyond the veil."],
  "ushi-oni": ["It scrapes its horns through the shallows, drawing dark water into its wake.", "It bellows across the shore, raising a tide that follows its charge.", "It drives its horns into the tide and tears a path through a wall of black seawater."],
  "yuki-onna": ["Her breath crystallizes in the air, leaving a trail of pale frost across the floor.", "She draws snowfall into a silent spiral and walks through its frozen center.", "She exhales once, and a passage of still white winter opens through the veil."],
  "gashadokuro": ["It snaps scattered bones into a towering hand and curls the fingers around its shadow.", "It calls a procession of skeletons from the earth, each one answering its hunger.", "It tears a gap in the grave mist and hauls an entire giant skeleton through it."],
  "jorogumo": ["She pulls a single silk thread, drawing hidden strands tight across the room.", "She weaves a labyrinth overhead and feels every step through the silk.", "She plucks the thread that anchors her web to the veil, and the whole lattice pulls taut."],
  "nurarihyon": ["He strolls through a closed doorway and makes the household shadows greet him as their master.", "He settles into the best seat and commands the rooms to rearrange themselves around him.", "He dismisses the boundary between worlds with a flick of his wrist and walks through as though invited."],
  "onryo": ["She presses her grudge into a shadow that follows its target from room to room.", "She calls the echoes of old grievances until they gather behind her in a silent procession.", "She pulls her oldest grudge through the veil, and every echo falls silent before it."],
  "shinigami": ["It traces a pale crescent and watches the last light drain from its edge.", "It opens a procession of cold lanterns, counting the final steps beneath its breath.", "It draws one final line across the veil, and the lanterns go dark in order."],
  "yatagarasu": ["Its three talons leave glowing marks that point toward the next omen.", "It circles above the clouds, tracing three rings that close over the same spot.", "It tears a three-pointed opening in the clouds and reveals the omen beyond them."],
  "sasquatch": ["It strikes a pine trunk with an open palm, sending a warning through the roots of its territory.", "It vanishes into the treeline, then calls a wall of pine-shadow and rolling thunder around itself.", "It tears through the mist at the edge of the forest, with splintered bark and violet embers in its wake."],
  "yeti": ["It slams both fists into the snow and sends frost branching through the ground.", "It disappears into a whiteout, then returns beneath a crown of spinning ice.", "It breaks the frozen veil with a single blow and steps through the storm behind it."]
};
const yokaiEvolutionSkillPoints = {
  common:[4,6,10], uncommon:[4,6,10], rare:[5,8,12],
  epic:[7,10,15], legendary:[9,13,20], mythical:[12,18,25]
};

const yokaiCareSkills = [
  {name:'Spirit Bond', hours:1, recharges:'yokaiSkillRecharges', invoke:invokeYokaiSkill},
  {name:'Awakened Dominion', hours:3, recharges:'evolvedYokaiSkillRecharges', invoke:invokeEvolvedYokaiSkill,
    xp:24, criticalXp:10, restoration:'+16 happiness and +12 energy'},
  {name:'Sovereign Eclipse', hours:5, recharges:'ascendantYokaiSkillRecharges', invoke:invokeAscendantYokaiSkill,
    xp:42, criticalXp:15, restoration:'+22 happiness, +12 fullness, and +22 energy'},
  {name:'Veilbreaker', hours:7, recharges:'eternalYokaiSkillRecharges', invoke:invokeEternalYokaiSkill,
    xp:65, criticalXp:20, restoration:'+30 happiness, +20 fullness, and +30 energy'}
];

// Row-major order of the 8 × 6 static portrait sheet.
const yokaiEvolutionStillFiles = [
  "Sasquatch.GIF", "aka manto.GIF", "amabie.GIF", "bakeneko.GIF", "betobeto-san.GIF", "dodomeki.GIF", "futakuchi-onna .GIF", "gashadokuro.GIF",
  "jinmenken-1.gif", "jinmenken-2.gif", "jinmenken-3.gif", "jinmenken-4.jpg", "jinmenken.GIF", "jurogumo.GIF", "kamaitachi.GIF", "kappa.GIF",
  "kasa-obake.GIF", "kejōrō.GIF", "keukegen.GIF", "kitsune.GIF", "kodama.GIF", "komainu.GIF", "makuwauri no bakemono.GIF", "nekomata.GIF",
  "nuppeppō.GIF", "nurarihyon.GIF", "nure-onna.GIF", "nurikabe.GIF", "oni.GIF", "onryō.GIF", "rokurokubi.GIF", "shinigami.GIF",
  "shironeri-1.gif", "shironeri-2.gif", "shironeri-3.gif", "shironeri-4.gif", "tengu.GIF", "tsutsugamushi.GIF", "ushi-oni.gif", "yanari.GIF",
  "yatagarasu.GIF", "yeti.GIF", "yuki-onna.GIF", "zashiki-warashi.GIF"
];

const yokaiEvolutionAcknowledged = new Set();
let loadingYokaiEvolution = false;
let activeYokaiDuelOwner = null;

function yokaiEvolutionLevel(species, index) {
  return Number([1, species.evolution_level, species.third_evolution_level, species.fourth_evolution_level][index])
    || [1, 15, 45, 90][index];
}

function yokaiEvolutionForm(species, index) {
  const names = [species.name, species.evolved_name, species.third_evolved_name, species.fourth_evolved_name];
  const fallback = ['','Awakened ','Ascendant ','Eternal '][index] + (species.name || 'Yokai');
  return yokaiTypeName(names[index] || fallback) || fallback;
}

function yokaiEvolutionStill(species, level) {
  const url = yokaiPortraitUrl(species.name, species.slug, level);
  const filename = decodeURIComponent(url.split('?')[0].split('/').pop());
  if (/^(?:aka-manto-[234]|nuppeppo-[134]|yanari-[234])\.gif$/.test(filename)) {
    const stillUrl = url.replace(/\.gif(?=\?|$)/, '.webp');
    return `<img class="yokai-evolution-animated-portrait" src="${escapeHTML(stillUrl)}" alt="">`;
  }
  const index = yokaiEvolutionStillFiles.indexOf(filename);
  if (index < 0) return '<span class="yokai-evolution-sigil">✦</span>';
  const x = (index % 8) * 100 / 7;
  const y = Math.floor(index / 8) * 100 / 5;
  return `<span class="yokai-evolution-portrait" style="background-position:${x}% ${y}%"></span>`;
}

function yokaiEvolutionSinglePlayGif(bytes) {
  // GIFs play once when the looping application extension is absent.
  const looping = /!\xff\x0b(?:NETSCAPE2\.0|ANIMEXTS1\.0)\x03\x01[\s\S]{2}\x00/;
  const match = looping.exec(new TextDecoder('latin1').decode(bytes));
  return new Blob(match ? [bytes.subarray(0, match.index), bytes.subarray(match.index + match[0].length)] : [bytes], {type:'image/gif'});
}

function showYokaiEvolution(pet, index, {event, onDone} = {}) {
  const species = pet.pet_species || {};
  const level = event?.unlock_level ?? yokaiEvolutionLevel(species, index);
  const {name:skill} = yokaiCareSkillDetails(pet, index);
  const companion = yokaiCompanionName(pet.nickname, species.name) || 'Your Yokai';
  const dialog = document.createElement('dialog');
  dialog.className = 'card yokai-duel-dialog yokai-evolution-dialog';
  dialog.setAttribute('aria-labelledby', 'yokai-evolution-title');
  dialog.innerHTML = `<p class="eyebrow">LEVEL ${level} EVOLUTION</p>
    <h2 id="yokai-evolution-title">${escapeHTML(companion)} evolved!</h2>
    <div class="yokai-evolution-art" aria-hidden="true">
      <div class="yokai-evolution-before">${yokaiEvolutionStill(species, level - 1)}</div>
      <div class="yokai-evolution-after">${yokaiEvolutionStill(species, level)}</div>
    </div>
    <p class="yokai-evolution-form">${escapeHTML(yokaiEvolutionForm(species, index))}</p>
    <p>New skill unlocked · <strong>${escapeHTML(skill)}</strong></p>
    <form method="dialog" class="yokai-evolution-actions">
      <button type="button" class="ghost" data-evolution-skip hidden>Skip animation</button>
      <button class="ghost" value="skill">View Skill</button>
      <button class="primary" value="continue" autofocus>Continue</button>
    </form>`;
  const skip = dialog.querySelector('[data-evolution-skip]');
  let animationUrl, portrait, skipped = false;
  const animationRequest = new AbortController();
  const stopPortrait = () => {
    animationRequest.abort();
    if (portrait) {
      if (portrait.isConnected) {
        const still = document.createElement('span');
        still.innerHTML = yokaiEvolutionStill(species, level);
        portrait.replaceWith(still.firstElementChild);
      }
      portrait = null;
    }
    if (animationUrl) URL.revokeObjectURL(animationUrl);
    animationUrl = null;
  };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finishAnimation = () => {
    dialog.classList.remove('is-revealing');
    if (document.activeElement === skip) dialog.querySelector('[value="continue"]').focus();
    skip.hidden = true;
  };
  skip.addEventListener('click', () => { skipped = true; stopPortrait(); finishAnimation(); });
  const art = dialog.querySelector('.yokai-evolution-after');
  art.addEventListener('animationend', finishAnimation);
  const stopForPreference = e => { if (e.matches) { skipped = true; stopPortrait(); finishAnimation(); } };
  motion.addEventListener('change', stopForPreference);
  if (!motion.matches) {
    skip.hidden = false;
    dialog.classList.add('is-revealing');
  }
  dialog.addEventListener('close', () => {
    const viewSkill = dialog.returnValue === 'skill';
    stopPortrait();
    motion.removeEventListener('change', stopForPreference);
    dialog.remove();
    const next = () => { if (onDone) void onDone(); };
    if (viewSkill && (!event || state.user?.id === event.owner_id)) {
      showYokaiCareSkillDetails(pet, index).addEventListener('close', next, {once:true});
    } else {
      next();
    }
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
  const url = yokaiPortraitUrl(species.name, species.slug, level);
  if (!motion.matches && /\.gif(?:\?|$)/i.test(url)) {
    void Promise.all([
      new Promise(resolve => setTimeout(resolve, 900)),
      fetch(url, {signal:animationRequest.signal}).then(response => response.ok ? response.arrayBuffer() : null)
    ]).then(([,buffer]) => {
      if (!buffer || !dialog.open || skipped || motion.matches || !dialog.classList.contains('is-revealing')) return;
      animationUrl = URL.createObjectURL(yokaiEvolutionSinglePlayGif(new Uint8Array(buffer)));
      portrait = new Image();
      portrait.className = 'yokai-evolution-animated-portrait';
      portrait.alt = '';
      portrait.onload = () => {
        if (!dialog.open || skipped || motion.matches) return;
        art.querySelector('.yokai-evolution-portrait, .yokai-evolution-animated-portrait, .yokai-evolution-sigil')?.replaceWith(portrait);
      };
      portrait.src = animationUrl;
    }).catch(() => { /* The static portrait remains available. */ });
  }
}

async function showPendingYokaiEvolution({petId, afterDuel = false} = {}) {
  const owner = state.user?.id;
  const isOwnedView = () => state.page === 'pets' && state.yokaiSanctuaryView === 'owned';
  const canShow = () => owner && state.user?.id === owner && !document.hidden
    && (afterDuel || isOwnedView()) && activeYokaiDuelOwner !== owner
    && !document.querySelector('dialog[open], .yokai-acquisition-overlay');
  if (loadingYokaiEvolution || !canShow()) return;
  const pets = new Map((state.userPets || []).filter(pet => !petId || pet.id === petId).map(pet => [pet.id, pet]));
  if (!pets.size) return;
  loadingYokaiEvolution = true;
  try {
    const {data, error} = await sb.from('yokai_evolution_reveals')
      .select('pet_id,owner_id,skill_index,unlock_level').eq('owner_id', owner).eq('seen', false)
      .in('pet_id', [...pets.keys()]).order('created_at').order('skill_index');
    if (error) throw error;
    if (!canShow()) return;
    const keyFor = event => `${owner}:${event.pet_id}:${event.skill_index}`;
    const event = (data || []).find(row => !yokaiEvolutionAcknowledged.has(keyFor(row)));
    if (!event) return;
    const pet = pets.get(event.pet_id);
    showYokaiEvolution(pet, event.skill_index, {event, onDone: async () => {
      if (state.user?.id !== owner) return;
      yokaiEvolutionAcknowledged.add(keyFor(event));
      const {error:ackError} = await sb.from('yokai_evolution_reveals').update({seen:true})
        .eq('owner_id', owner).eq('pet_id', event.pet_id).eq('skill_index', event.skill_index).eq('seen', false);
      if (ackError) console.warn('Evolution reveal could not be acknowledged', ackError);
      await showPendingYokaiEvolution({petId, afterDuel});
    }});
  } catch (error) {
    console.warn('Evolution reveals unavailable', error);
  } finally {
    loadingYokaiEvolution = false;
  }
}

function yokaiEvolutionReplayMarkup(pet) {
  const species = pet.pet_species || {};
  const stages = [1,2,3].filter(index => Number(pet.level) >= yokaiEvolutionLevel(species, index));
  if (!stages.length) return '';
  return `<details class="yokai-evolution-history"><summary>Replay evolution</summary>
    ${stages.map(index => `<button class="ghost small" type="button" data-evolution-replay="${index}">Level ${yokaiEvolutionLevel(species, index)} · ${escapeHTML(yokaiEvolutionForm(species, index))}</button>`).join('')}
  </details>`;
}

function yokaiCareSkillDetails(pet, index) {
  const skill = yokaiCareSkills[index];
  const species = pet.pet_species || {};
  const unlock = yokaiEvolutionLevel(species, index);
  const speciesKey = yokaiSpeciesKey(species.name || species.slug || '');
  const descriptions = Object.hasOwn(yokaiEvolutionSkillDescriptions, speciesKey) ? yokaiEvolutionSkillDescriptions[speciesKey] : [];
  const rarity = species.rarity?.toLowerCase();
  const points = Object.hasOwn(yokaiEvolutionSkillPoints, rarity) ? yokaiEvolutionSkillPoints[rarity][index - 1] : undefined;
  return {
    ...skill, unlock, points,
    name: index === 0 ? species.ability_name || skill.name : (Object.hasOwn(yokaiSpeciesSkillNames, speciesKey) ? yokaiSpeciesSkillNames[speciesKey][index - 1] : skill.name),
    description: index === 0 ? species.ability_description || 'A unique gift that grows with your bond.' : descriptions[index - 1],
    form: [species.name, species.evolved_name, species.third_evolved_name, species.fourth_evolved_name][index]
  };
}

function yokaiCareSkillRemaining(id, index) {
  return yokaiRechargeLabel(state[yokaiCareSkills[index].recharges]?.[id]);
}

function yokaiCareSkillsMarkup(pet, count) {
  return `<section class="yokai-care-skills" data-yokai-care-skills="${escapeHTML(pet.id)}">
    <p class="hint">Press and hold a skill to view its details.</p>
    ${yokaiCareSkills.slice(0, count).map((_, index) => {
      const {name} = yokaiCareSkillDetails(pet, index);
      const remaining = yokaiCareSkillRemaining(pet.id, index);
      return `<div class="yokai-care-skill-row">
        <button class="pet-action yokai-skill-action" type="button" data-care-skill="${index}" aria-disabled="${Boolean(remaining)}">
          Invoke Skill: ${escapeHTML(name)}<small data-skill-timer ${remaining ? '' : 'hidden'}>${remaining ? 'Recharging · ' + remaining : ''}</small>
        </button>
        <button class="pet-action yokai-care-skill-info" type="button" aria-label="Details for ${escapeHTML(name)}" data-care-skill-details="${index}">ⓘ</button>
      </div>`;
    }).join('')}
    </section>`;
}

function showYokaiCareSkillDetails(pet, index) {
  const {name, form, description, hours, unlock, xp, criticalXp, points, restoration} = yokaiCareSkillDetails(pet, index);
  const dialog = document.createElement('dialog');
  dialog.className = 'card yokai-duel-dialog';
  dialog.setAttribute('aria-labelledby', 'yokai-care-skill-title');
  dialog.innerHTML = `<h2 id="yokai-care-skill-title">${escapeHTML(name)}</h2>
    ${form ? `<p class="hint">${escapeHTML(yokaiTypeName(form))}</p>` : ''}
    ${description ? `<p>${escapeHTML(description)}</p>` : ''}
    ${xp ? `<ul>
      <li><strong>${xp} base XP</strong>${points === undefined ? ' plus points based on rarity' : ' and <strong>' + points + ' WIRED points</strong>'}.</li>
      <li>20% chance to earn ${criticalXp} extra base XP. Your Yokai’s rarity XP bonus applies afterward.</li>
      <li>Restores ${restoration}, up to 100% per stat.</li>
    </ul>` : ''}
    <p>Unlocks at level ${unlock} · ${hours}-hour cooldown</p>
    <form method="dialog"><button class="primary">Close</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function bindYokaiCareSkills(section, pet) {
  section.querySelectorAll('[data-care-skill-details]').forEach(button => {
    button.addEventListener('click', () => showYokaiCareSkillDetails(pet, Number(button.dataset.careSkillDetails)));
  });
  section.querySelectorAll('[data-care-skill]').forEach(button => {
    const index = Number(button.dataset.careSkill);
    let timer, point, suppressTap = false;
    const cancelHold = () => { clearTimeout(timer); point = null; };
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      cancelHold();
      suppressTap = false;
      point = {x:event.clientX, y:event.clientY};
      timer = setTimeout(() => {
        if (!button.isConnected) return;
        suppressTap = true;
        showYokaiCareSkillDetails(pet, index);
      }, 500);
    });
    button.addEventListener('pointermove', event => {
      if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) > 10) {
        suppressTap = true;
        cancelHold();
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, cancelHold);
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') suppressTap = false;
    });
    button.addEventListener('click', () => {
      if (suppressTap || yokaiCareSkillRemaining(pet.id, index)) return;
      void yokaiCareSkills[index].invoke(pet.id, button);
    });
  });
}

setInterval(()=>{
 if(state.page!=="pets")return;
 updateYokaiCareButtons();
 updateYokaiExpeditionCountdown();
 document.querySelectorAll('[data-yokai-care-skills] [data-care-skill]').forEach(button=>{
  if (button.disabled) return;
  const id = button.closest('[data-yokai-care-skills]').dataset.yokaiCareSkills;
  const remaining = yokaiCareSkillRemaining(id, Number(button.dataset.careSkill));
  if (button.getAttribute('aria-disabled') !== String(Boolean(remaining))) {
    button.setAttribute('aria-disabled', String(Boolean(remaining)));
  }
  const timer = button.querySelector('[data-skill-timer]');
  timer.hidden = !remaining;
  timer.textContent = remaining ? 'Recharging · ' + remaining : '';
 });
},1000);
async function renderYokaiPound(panel) {
  const owner = state.user.id;
  const status = panel.querySelector('[role="status"]');
  const listings = panel.querySelector('.yokai-pound-listings');
  const more = panel.querySelector('[data-pound-more]');
  const points = value => Number(value).toLocaleString() + ' points';
  let offset = 0;
  let busy = false;

  function listingCard(item) {
    const free = item.opening_bid === 0;
    const hasBid = item.bid_points != null;
    const closingTime = item.ends_at ? new Date(item.ends_at) : null;
    const reserveStatus = typeof item.reserve_met !== 'boolean' ? '' :
      '<small style="color:' + (item.reserve_met ? '#a9edbd' : '#ff858b') + '">' +
      (item.reserve_met ? 'Reserve met' : 'Reserve not met') + '</small>';
    const ownerReserve = item.mine && item.reserve_bid != null ? ' · Minimum ' + points(item.reserve_bid) : '';
    const minBid = hasBid ? item.bid_points + 1 : item.opening_bid;
    const id = escapeHTML(item.id);
    const action = (name, label, price = '') =>
      '<button type="button" class="ghost" data-pound-action="' + name + '" data-listing="' + id + '" data-points="' + price + '">' + label + '</button>';
    let controls;
    if (item.mine) {
      controls = (hasBid && !closingTime ? action('settle', 'Accept highest adoption offer', item.bid_points) : '') + action('cancel', 'Close adoption listing');
    } else if (free) {
      controls = action('adopt', 'Adopt for free');
    } else {
      controls = (item.is_high_bidder ? action('withdraw', 'Withdraw my offer') : '') +
        (minBid <= 10000000 ? '<form data-pound-bid="' + id + '"><label class="field">Your offer in points <input name="points" type="number" inputmode="numeric" min="' + minBid + '" max="10000000" required></label><button class="primary">Make an adoption offer</button></form>' : '');
    }
    return '<article class="card yokai-pound-card"><img class="yokai-portrait-image" loading="lazy" decoding="async" alt="" src="' +
      escapeHTML(yokaiPortraitUrl(item.species,item.slug,item.level)) + '"><div><h3>' + escapeHTML(yokaiCompanionName(item.nickname,item.species)) +
      '</h3><p>' + escapeHTML(yokaiTypeName(item.species)) + ' · Level ' + Number(item.level) + ' · Listed by ' +
      escapeHTML(item.seller || 'WIRED member') + '</p><p>' + (free ? 'Free adoption' :
        (hasBid ? 'Highest adoption offer · ' + points(item.bid_points) + (item.is_high_bidder ? ' (yours)' : '') : 'Opening bid · ' + points(item.opening_bid))) +
      ownerReserve + '</p>' + reserveStatus + (closingTime ? '<p>Ends ' + escapeHTML(closingTime.toLocaleString()) + '</p>' : '') +
      '<div class="yokai-pound-actions">' + controls + '</div></div></article>';
  }

  async function load(reset) {
    const start = reset ? 0 : offset;
    more.disabled = true;
    const {data, error} = await sb.rpc('list_yokai_pound_timed_v2', {p_offset:start});
    more.disabled = false;
    if (error) throw error;
    if (!panel.isConnected || state.user?.id !== owner) return;
    const rows = data || [];
    if (reset) listings.innerHTML = '';
    listings.insertAdjacentHTML('beforeend', rows.map(listingCard).join(''));
    if (reset && !rows.length) listings.innerHTML = '<p class="empty">No yokai are listed right now.</p>';
    offset = start + rows.length;
    more.hidden = rows.length < 30;
  }

  async function manage(action, id, price, listingOptions) {
    if (busy || !panel.isConnected || state.user?.id !== owner) return;
    return wiredRunTransaction('yokai-market',()=>manageTransaction(action, id, price, listingOptions));
  }
  async function manageTransaction(action, id, price, listingOptions) {
    if (busy || !panel.isConnected || state.user?.id !== owner) return;
    if (action === 'settle' && !window.confirm('Accept the highest adoption offer of ' + points(price) + ' and send this companion to their new home?')) return;
    busy = true;
    status.textContent = 'Updating Yokai Pound…';
    try {
      const {error} = await (listingOptions
        ? sb.rpc('create_timed_yokai_pound_listing', {p_id:id,p_points:price,...listingOptions})
        : sb.rpc('manage_yokai_pound', {p_action:action,p_id:id,p_points:price}));
      if (error) throw error;
      const messages = {list:'Your companion is up for adoption.',bid:'Adoption offer sent.',withdraw:'Adoption offer withdrawn.',cancel:'Adoption listing closed.',adopt:'Yokai adopted.',settle:'Adoption completed.'};
      toast(messages[action]);
      if (action === 'adopt' || action === 'settle') {
        const results = await Promise.allSettled([loadPetParadise(),loadProfile(),loadGlobalStore()]);
        if (results.some(result => result.status === 'rejected')) toast('Adoption completed. Reload to refresh your account.');
        if (state.page === 'pets' && state.yokaiSanctuaryView === 'pound') renderPetParadise();
      } else {
        await load(true);
        status.textContent = messages[action];
      }
    } catch (error) {
      try { await load(true); } catch {}
      status.textContent = errorText(error);
    } finally {
      busy = false;
    }
  }
  const listingForm = panel.querySelector('[data-pound-list]');
  if (listingForm) {
    const openingBid = listingForm.elements.points;
    const reserve = listingForm.elements.reserve;
    function updateReserve() {
      reserve.disabled = Number(openingBid.value) === 0;
      reserve.closest('label').hidden = reserve.disabled;
    }
    openingBid.addEventListener('input',updateReserve);
    updateReserve();
  }
  panel.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('[data-pound-list], [data-pound-bid]')) return;
    event.preventDefault();
    const values = new FormData(form);
    const listing = form.hasAttribute('data-pound-list');
    const price = Number(values.get('points'));
    const reserve = values.get('reserve');
    if (listing && price > 0 && reserve !== '' && Number(reserve) < price) {
      status.textContent = 'The minimum accepted bid must be at least the opening bid.';
      return;
    }
    const listingOptions = listing ? {
      p_reserve:price > 0 && reserve !== '' ? Number(reserve) : null,
      p_hours:Number(values.get('hours'))
    } : null;
    void manage(listing ? 'list' : 'bid', listing ? values.get('pet') : form.dataset.poundBid, price, listingOptions);
  });
  panel.addEventListener('click', event => {
    const button = event.target.closest('[data-pound-action]');
    if (button) void manage(button.dataset.poundAction,button.dataset.listing,button.dataset.points ? Number(button.dataset.points) : null);
  });
  more.addEventListener('click', () => {
    if (!busy) load(false).catch(error => { status.textContent = errorText(error); });
  });
  try { await load(true); status.textContent = ''; }
  catch (error) { status.textContent = errorText(error); }
}

async function renderYokaiAdoptionExchanges(panel) {
  const member = state.user.id;
  const status = panel.querySelector('[role="status"]');
  const listings = panel.querySelector('.yokai-pound-listings');
  const more = panel.querySelector('[data-exchange-more]');
  let offset = 0;
  let busy = false;

  function exchangeCard(item) {
    const requested = [yokaiTypeName(item.requested_species) || 'Any yokai type',
      item.requested_rarity, 'Level ' + item.minimum_level + '+'].filter(Boolean).join(' · ');
    const matches = (state.userPets || []).filter(pet =>
      Number(pet.level) >= item.minimum_level &&
      (!item.requested_species_id || (pet.species_id || pet.pet_species?.id) === item.requested_species_id) &&
      (!item.requested_rarity || pet.pet_species?.rarity === item.requested_rarity));
    const id = escapeHTML(item.id);
    const nickname = escapeHTML(yokaiCompanionName(item.nickname,item.species));
    const controls = item.mine
      ? '<button type="button" class="ghost" data-close-exchange="' + id + '">Close exchange listing</button>'
      : matches.length
        ? '<form data-accept-exchange="' + id + '" data-companion-name="' + nickname + '">' +
          yokaiCompanionPicker(matches,{name:'offered-pet',label:'Your matching companions',selected:matches[0].id,showLevel:true}) +
          '<button class="primary">Exchange companions</button></form>'
        : '<p class="hint">You don’t have a matching companion.</p>';
    return '<article class="card yokai-pound-card"><img class="yokai-portrait-image" loading="lazy" decoding="async" alt="" src="' +
      escapeHTML(yokaiPortraitUrl(item.species,item.slug,item.level)) + '"><div><h3>' + nickname +
      '</h3><p>' + escapeHTML(yokaiTypeName(item.species)) + ' · Level ' + Number(item.level) + ' · Listed by ' +
      escapeHTML(item.owner_name || 'WIRED member') + '</p><p>Looking for ' + escapeHTML(requested) +
      '</p><p>Ends ' + escapeHTML(new Date(item.ends_at).toLocaleString()) +
      '</p><div class="yokai-pound-actions">' + controls + '</div></div></article>';
  }

  async function load(reset) {
    more.disabled = true;
    try {
      const start = reset ? 0 : offset;
      const {data,error} = await sb.rpc('list_yokai_adoption_exchanges',{p_offset:start});
      if (error) throw error;
      if (!panel.isConnected || state.user?.id !== member) return;
      const rows = data || [];
      if (reset) listings.innerHTML = '';
      listings.insertAdjacentHTML('beforeend',rows.map(exchangeCard).join(''));
      if (reset && !rows.length) listings.innerHTML = '<p class="empty">No adoption exchanges are open right now.</p>';
      offset = start + rows.length;
      more.hidden = rows.length < 30;
    } finally {
      more.disabled = false;
    }
  }

  async function manage(rpc, params, message, swapped = false) {
    if (busy || !panel.isConnected || state.user?.id !== member) return;
    return wiredRunTransaction('yokai-market',()=>manageTransaction(rpc, params, message, swapped));
  }
  async function manageTransaction(rpc, params, message, swapped = false) {
    if (busy || !panel.isConnected || state.user?.id !== member) return;
    busy = true;
    status.textContent = 'Updating adoption exchanges…';
    try {
      const {error} = await sb.rpc(rpc,params);
      if (error) throw error;
      toast(message);
      if (swapped) {
        await Promise.all([loadPetParadise(),loadProfile()]);
        if (panel.isConnected && state.user?.id === member) renderPetParadise();
      } else {
        await load(true);
        status.textContent = message;
      }
    } catch (error) {
      status.textContent = errorText(error);
    } finally {
      busy = false;
    }
  }

  const listingForm = panel.querySelector('[data-list-exchange]');
  if (listingForm) {
    const {species,rarity} = listingForm.elements;
    let anyTypeRarity = rarity.value;
    function syncRequestedRarity() {
      if (!rarity.disabled) anyTypeRarity = rarity.value;
      rarity.disabled = Boolean(species.value);
      rarity.value = rarity.disabled ? species.selectedOptions[0].dataset.rarity : anyTypeRarity;
    }
    species.addEventListener('change',syncRequestedRarity);
    syncRequestedRarity();
  }

  panel.addEventListener('submit',event => {
    const form = event.target;
    if (!form.matches('[data-list-exchange], [data-accept-exchange]')) return;
    event.preventDefault();
    const values = new FormData(form);
    if (form.hasAttribute('data-list-exchange')) {
      void manage('create_yokai_adoption_exchange',{
        p_pet:values.get('pet'),p_species:values.get('species') || null,
        p_rarity:form.elements.rarity.value || null,p_level:Number(values.get('level')),p_hours:Number(values.get('hours'))
      },'Your adoption exchange is listed.');
      return;
    }
    const pet = (state.userPets || []).find(pet => String(pet.id) === values.get('offered-pet'));
    if (!pet || !window.confirm('Exchange ' + (yokaiCompanionName(pet.nickname,pet.pet_species?.name) || 'your companion') +
      ' for ' + form.dataset.companionName + '? Both companions will move to their new homes immediately.')) return;
    void manage('accept_yokai_adoption_exchange',{p_listing:form.dataset.acceptExchange,p_pet:pet.id},'Companions exchanged.',true);
  });
  panel.addEventListener('click',event => {
    const close = event.target.closest('[data-close-exchange]');
    if (close) void manage('manage_yokai_pound',{p_action:'cancel',p_id:close.dataset.closeExchange},'Exchange listing closed.');
  });
  more.addEventListener('click',() => {
    if (!busy) load(false).catch(error => { status.textContent = errorText(error); });
  });
  try {
    await load(true);
    status.textContent = '';
  } catch (error) {
    status.textContent = errorText(error);
  }
}

function yokaiActionIcon(path){
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"></path></svg>`;
}
function ownedYokaiActions(pet){
  const id=escapeHTML(pet.id);
  const name=escapeHTML(yokaiCompanionName(pet.nickname,pet.pet_species?.name)||'Yokai');
  const bonded=state.profile?.companion?.id===pet.id;
  return `<details class="yokai-card-menu">
    <summary aria-label="Companion actions for ${name}"><span aria-hidden="true"></span></summary>
    <div class="yokai-card-menu-panel">
      <button type="button" data-pet-rename="${id}">${yokaiActionIcon("m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4")}<span>Rename Companion</span></button>
      <button type="button" data-pet-bond="${id}" data-remove-bond="${bonded}">${yokaiActionIcon("M16 21H4v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2ZM14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm2 5 2 2 4-4")}<span>${bonded?'Remove Companion from Profile':'Make Profile Companion'}${!bonded&&state.profile?.companion?.id?'<small>Replaces your current companion</small>':''}</span></button>
      <button type="button" data-yokai-view="pound" data-listing-companion="${id}">${yokaiActionIcon("M12 13c-2 0-3 2-5 4-2 3 2 5 5 3 3 2 7 0 5-3-2-2-3-4-5-4ZM4 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm5-4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm5 4a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z")}<span>List for Adoption</span></button>
      <button type="button" data-yokai-view="exchange" data-listing-companion="${id}">${yokaiActionIcon("M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4")}<span>Adoption Exchange</span></button>
      <button type="button" class="yokai-card-menu-danger" data-pet-release="${id}">${yokaiActionIcon("M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7")}<span>Release Companion</span></button>
    </div>
  </details>`;
}
let savingYokaiBond=false;
async function changeYokaiProfileBond(petId,remove){
  if(savingYokaiBond||!state.user||!state.userPets.some(pet=>pet.id===petId))return;
  savingYokaiBond=true;
  try{
    const requestedId=remove?null:petId;
    const {error}=await sb.rpc('set_my_profile_companion',{p_pet_id:requestedId});
    if(error)throw error;
    await loadProfile();
    if((state.profile?.companion?.id||null)!==requestedId)throw new Error('Companion change did not persist. Please try again.');
    toast(remove?'Companion removed from profile.':'Profile companion updated.');
  }catch(error){
    toast(errorText(error));
  }finally{
    savingYokaiBond=false;
    if(state.page==='pets'&&state.yokaiSanctuaryView==='owned')renderPetParadise();
  }
}
function showYokaiSanctuaryView(view,companionId=null){
  state.yokaiSanctuaryView=view;
  state.yokaiListingCompanionId=companionId;
  try{sessionStorage.setItem('wired:sanctuaryView',view);}catch(e){}
  saveWiredRoute();
  renderPetParadise();
}
document.addEventListener('click',event=>{
  document.querySelectorAll('.yokai-card-menu[open]').forEach(menu=>{
    if(!menu.contains(event.target))menu.open=false;
  });
});

const duelInvitesSeen = new Set();
const duelRewardsSeen = new Set();
const duelMoves = ['Guard', 'Attack', 'Skill 1', 'Skill 2', 'Skill 3', 'Skill 4'];
const duelMoveDisplayOrder = [1, 2, 3, 4, 5, 0];
const yokaiBasicAttacks = {
  "makuwauri no bakemono":["Samurai Slash","feint","arc","#f4ce89"],
  "makuwauri-no-bakemono":["Samurai Slash","feint","arc","#f4ce89"],
  "tsutsugamushi":["Mandible Snap","low","bite","#a32c42"],
  "jinmenken": ["Savage Snap", "low", "bite", "#a8c65a"],
  "aka manto": ["Crimson Swipe", "feint", "swipe", "#ef354e"],
  "aka-manto": ["Crimson Swipe", "feint", "swipe", "#ef354e"],
  "betobeto-san": ["Heel Tap", "stalk", "step", "#b8a2ed"],
  "kappa": ["Pond Hook", "low", "water", "#69dcad"],
  "kasa-obake": ["Umbrella Jab", "hop", "jab", "#f7849d"],
  "keukegen": ["Dustball Tackle", "roll", "dust", "#c4a994"],
  "kodama": ["Briar Flick", "cast", "twig", "#99df71"],
  "nurikabe": ["Closing Wall", "slide", "wall", "#d5c4dd"],
  "yanari": ["Floorboard Snap", "stomp", "board", "#dc9a66"],
  "zashiki-warashi": ["Toy Toss", "cast", "toy", "#ff95b9"],
  "dodomeki": ["Pickpocket Swipe", "feint", "swipe", "#efc873"],
  "kejoro": ["Silken Lash", "cast", "lash", "#f498c7"],
  "nuppeppo": ["Clammy Bump", "slide", "dust", "#b9a484"],
  "nure-onna": ["Undertow Lash", "low", "lash", "#62c2d5"],
  "amabie": ["Salt Quill", "cast", "quill", "#98f4ed"],
  "bakeneko": ["False Purr", "tumble", "swipe", "#ff9a8c"],
  "kamaitachi": ["Crosswind Cut", "feint", "arc", "#a8f2b9"],
  "kitsune": ["Foxfire Snap", "feint", "fire", "#ff995d"],
  "komainu": ["Threshold Pounce", "hop", "swipe", "#f4ce89"],
  "nekomata": ["Twin-Tail Spark", "cast", "spark", "#79ccff"],
  "tengu": ["Talon Descent", "dive", "swipe", "#ec8b86"],
  "futakuchi-onna": ["Hidden Bite", "feint", "bite", "#e896a3"],
  "oni": ["Iron Knuckle", "charge", "slam", "#ff765f"],
  "rokurokubi": ["Over-the-Shoulder Snap", "stalk", "bite", "#ad95eb"],
  "ushi-oni": ["Blackwater Gore", "charge", "water", "#a88bf0"],
  "yuki-onna": ["Frost Touch", "slide", "frost", "#acddff"],
  "gashadokuro": ["Bone Pinch", "loom", "pinch", "#e5d7b5"],
  "jorogumo": ["Tripwire Pluck", "cast", "thread", "#ffc4db"],
  "nurarihyon": ["Guest’s Rebuke", "cast", "jab", "#e4a9fc"],
  "onryo": ["Grudge Claw", "stalk", "swipe", "#b4a2fc"],
  "shinigami": ["Reaper’s Tap", "cast", "arc", "#a98bff"],
  "yatagarasu": ["Three-Talon Dive", "dive", "swipe", "#dbb8fd"],
  "sasquatch": ["Pinewood Shove", "charge", "dust", "#b3ca85"],
  "yeti": ["Icebreaker Fist", "loom", "frost", "#9ae7ff"]
};
const yokaiAttackMotion = {
  stalk:[.37, 6, 0], low:[.33, 15, 10], hop:[.34, -58, -9],
  roll:[.34, 5, 120], cast:[.035, -8, -5], slide:[.33, 0, 0],
  stomp:[.08, -55, 0], tumble:[.28, 10, 66], feint:[.27, -18, -12],
  dive:[.34, -74, 21], charge:[.36, 2, -13], loom:[.24, -30, -10]
};
const yokaiProjectileEffects = new Set(['twig', 'toy', 'quill', 'spark', 'fire', 'jab']);

function yokaiSpeciesKey(name) {
  const key = String(name || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const aliases = {auroraphenix:'yatagarasu',cloudkit:'zashiki-warashi',emberpup:'kappa',futakuchi:'futakuchi-onna',glimmerdragon:'oni',kasaobake:'kasa-obake',moonfox:'kitsune',mossling:'kodama',starwhale:'bakeneko',ushioni:'ushi-oni',yukionna:'yuki-onna'};
  return Object.hasOwn(aliases,key) ? aliases[key] : key;
}

function yokaiBasicAttack(fighter) {
  const key = yokaiSpeciesKey(fighter.species || fighter.slug || '');
  return Object.hasOwn(yokaiBasicAttacks, key) ? yokaiBasicAttacks[key] : ['Attack', 'charge', 'swipe', '#c56bff'];
}

function yokaiDuelMoveName(fighter, move) {
  if (move === 1) return yokaiBasicAttack(fighter)[0];
  if (move >= 2 && move < duelMoves.length) {
    const key = yokaiSpeciesKey(fighter.species || fighter.slug || '');
    const custom = Object.hasOwn(yokaiSpeciesSkillNames, key) ? yokaiSpeciesSkillNames[key] : [];
    const firstSkill = key === 'jinmenken' ? 'Snot Shot' : fighter.skill;
    const name = (move === 2 && firstSkill) || custom[move - 3] || yokaiCareSkills[move - 2].name;
    return `${duelMoves[move]}: ${name}`;
  }
  return duelMoves[move];
}

const yokaiDuelSkillEffects = [
  {motion:'cast', duration:660, scale:1.2},
  {motion:'loom', duration:760, scale:1.45},
  {motion:'dive', duration:870, scale:1.7},
  {motion:'cast', duration:990, scale:2.05}
];

const akaMantoDuelEffects = [
  {motion:"cast", duration:660, scale:1.2, effect:"arc", color:"#ef354e"},
  {motion:"feint", duration:760, scale:1.45, effect:"spark", color:"#528dff"},
  {motion:"charge", duration:870, scale:1.7, effect:"swipe", color:"#c51b43"},
  {motion:"cast", duration:990, scale:2.05, effect:"fire", color:"#ff244b"}
];

const tsutsugamushiDuelEffects = [
  {motion:"low",duration:660,scale:1.2,effect:"bite",color:"#a32c42"},
  {motion:"feint",duration:760,scale:1.45,effect:"arc",color:"#e34a53"},
  {motion:"charge",duration:870,scale:1.7,effect:"bite",color:"#83c94b"},
  {motion:"charge",duration:990,scale:2.05,effect:"swipe",color:"#ff244b"}
];
const jinmenkenDuelEffects = [
  {motion:'cast', duration:660, scale:1.2, effect:'snot', color:'#a5d96b'},
  {motion:'cast', duration:1000, scale:1.45, effect:'gas', color:'#83c94b'},
  {motion:'cast', duration:870, scale:1.7, effect:'pee', color:'#ebc555'},
  {motion:'low', duration:1250, scale:2.05, effect:'slam', color:'#a77348'}
];
function jinmenkenParticles(stage, origin, target, effect, delay, duration, scale, color) {
  const gas = effect === 'gas';
  const dump = effect === 'slam';
  const count = gas ? Math.round(7 * scale) : dump ? 1 : 5;
  const distance = dump ? 0 : target - origin;
  const top = effect === 'snot' ? '42%' : '55%';
  for (let i = 0; i < count; i++) {
    const particle = document.createElement('span');
    particle.setAttribute('aria-hidden', 'true');
    Object.assign(particle.style, {
      position:'absolute', pointerEvents:'none', zIndex:'5', left:origin+'px', top,
      width:gas?'36px':dump?'18px':effect==='pee'?'9px':'6px',
      height:gas?'30px':dump?'12px':'5px', borderRadius:dump?'45% 60% 42% 45%':'50%',
      background:gas?'radial-gradient(ellipse, #b5e76c99, #548e3b66 55%, transparent 75%)':color
    });
    stage.append(particle);
    const drift = (i % 5 - 2) * 8;
    const height = dump ? 24 : gas ? -15 + drift : 8 + drift;
    const animation = particle.animate([
      {opacity:0, transform:'translate(-50%, -50%) scale(.4)'},
      {opacity:.9, transform:'translate('+distance*.65+'px,'+height+'px) scale('+scale+')', offset:.55},
      {opacity:0, transform:'translate('+distance+'px,'+(height+(gas?-20:18))+'px) scale('+scale+')'}
    ], {duration, delay:delay+i*35, easing:'ease-out'});
    animation.finished.then(()=>particle.remove(),()=>particle.remove());
  }
}

function addYokaiDuelEffect(stage, className, x, color, frames, options, effect) {
  const graphic = document.createElement('span');
  graphic.className = className;
  if (effect) graphic.dataset.effect = effect;
  graphic.setAttribute('aria-hidden', 'true');
  graphic.style.color = color;
  graphic.style.left = x + 'px';
  stage.append(graphic);
  const animation = graphic.animate(frames, options);
  animation.finished.then(() => graphic.remove(), () => graphic.remove());
}

function animateYokaiDuelMoves(card, duel, previousRound) {
  const round = duel.history.at(-1);
  if (!round || previousRound === undefined || previousRound >= round.turn ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const stage = card.querySelector('.yokai-duel-fighters');
  const sprites = stage.querySelectorAll('.yokai-duel-sprite');
  if (sprites.length !== 2 || typeof sprites[0].animate !== 'function') return;
  const stageWidth = stage.clientWidth;
  const moves = [
    [round.a, duel.challenger_fighter, 0, round.a_crit],
    [round.b, duel.opponent_fighter, 1, round.b_crit]
  ];
  for (const [move, fighter, side] of moves) {
    if (move !== 0) continue;
    const [, , , color] = yokaiBasicAttack(fighter);
    const origin = (side === 0 ? .25 : .75) * stageWidth;
    addYokaiDuelEffect(stage, 'yokai-duel-guard', origin, color, [
      {opacity:0, transform:'translate(-50%, -50%) scale(.62)'},
      {opacity:1, transform:'translate(-50%, -50%) scale(1)', offset:.28},
      {opacity:.87, transform:'translate(-50%, -50%) scale(1.04)', offset:.82},
      {opacity:0, transform:'translate(-50%, -50%) scale(1.13)'}
    ], {duration:1180, easing:'ease-out'});
  }
  let delay = 0;
  moves.filter(([move]) => move > 0 && move < duelMoves.length).forEach(([move, fighter, side, critical]) => {
    const [, basicMotion, basicEffect, basicColor] = yokaiBasicAttack(fighter);
    const isAkaManto = /^aka[ -]?manto$/i.test(fighter.species || fighter.slug || "");
    const isJinmenken = yokaiSpeciesKey(fighter.species || fighter.slug || '') === 'jinmenken';
    const skill = (yokaiSpeciesKey(fighter.species || fighter.slug || "") === "tsutsugamushi" ? tsutsugamushiDuelEffects : isJinmenken ? jinmenkenDuelEffects : isAkaManto ? akaMantoDuelEffects : yokaiDuelSkillEffects)[move - 2];
    const effect = skill?.effect || basicEffect;
    const color = skill?.color || basicColor;
    const motion = skill?.motion || basicMotion;
    const duration = skill?.duration || 560;
    const [distance, lift, rotation] = yokaiAttackMotion[motion];
    const direction = side === 0 ? 1 : -1;
    const origin = (side === 0 ? .25 : .75) * stageWidth;
    const target = stageWidth - origin;
    const sprite = sprites[side];
    const transform = (x, y, angle) => `translate(${x * direction}px, ${y}px) rotate(${angle * direction}deg)`;
    sprite.animate([
      {transform:transform(0, 0, 0), offset:0},
      {transform:transform(motion === 'slide' ? 0 : -10, motion === 'dive' ? lift : 0, -4), offset:.24},
      {transform:transform(stageWidth * distance * .65, lift, rotation * .7), offset:.48},
      {transform:transform(stageWidth * distance, lift * .2, rotation), offset:.62},
      {transform:transform(0, 0, 0), offset:1}
    ], {duration, delay, easing:'ease-in-out'});
    const projectile = yokaiProjectileEffects.has(effect) || motion === 'cast';
    const scale = skill?.scale || 1;
    if (skill) {
      const skillClass = 'yokai-duel-sigil yokai-duel-sigil-' + (move - 1);
      addYokaiDuelEffect(stage, skillClass, origin, color, [
        {opacity:0, transform:'translate(-50%, -50%) scale(.35) rotate(-35deg)'},
        {opacity:.9, transform:'translate(-50%, -50%) scale(1) rotate(0deg)', offset:.6},
        {opacity:0, transform:'translate(-50%, -50%) scale(1.3) rotate(18deg)'}
      ], {duration:Math.round(duration * .66), delay, easing:'ease-out'});
      addYokaiDuelEffect(stage, skillClass + ' yokai-duel-sigil-impact' + (critical ? ' yokai-duel-sigil-critical' : ''), target, color, [
        {opacity:0, transform:'translate(-50%, -50%) scale(.28)'},
        {opacity:.96, transform:`translate(-50%, -50%) scale(${scale})`, offset:.27},
        {opacity:0, transform:`translate(-50%, -50%) scale(${scale * 1.46})`}
      ], {duration:Math.round(duration * .59), delay:delay + Math.round(duration * .57), easing:'ease-out'});
    }
    addYokaiDuelEffect(stage, 'yokai-duel-strike', target, color, [
      {opacity:0, transform:`translate(calc(-50% + ${projectile ? origin - target : 0}px), -50%) scale(${.5 * scale})`, offset:0},
      {opacity:1, transform:`translate(-50%, -50%) scale(${1.05 * scale})`, offset:.56},
      {opacity:0, transform:`translate(-50%, -50%) scale(${1.42 * scale})`, offset:1}
    ], {duration:Math.round(duration * .82), delay:delay + Math.round(duration * (projectile ? .25 : .4)), easing:'ease-out'}, effect);
    if (isJinmenken && skill) {
      const rear = effect === 'gas' || effect === 'pee' || effect === 'slam';
      jinmenkenParticles(stage, rear ? origin-direction*stageWidth*.07 : origin, target, effect, delay+Math.round(duration*.25), duration, scale, color);
    }
    delay += Math.round(duration * (skill ? .84 : .66));
  });
}


async function yokaiDuelRequest(action, params = {}) {
  const {data, error} = await sb.rpc('yokai_duel', {p_action: action, ...params});
  if (error) throw error;
  return data;
}

async function requireOnlineDuelOwner(memberId){
  const {data,error}=await sb.rpc('wired_account_presence',{p_members:[memberId],p_heartbeat:false});
  if(error)throw error;
  if(data?.[memberId]!==true)throw new Error('This member is offline.');
}

async function openYokaiDuelChallenge(member,targetPetId=null) {
  const pets = state.userPets || [];
  if (!pets.length) { toast('Adopt a Yokai before challenging a member.'); return; }
  let opponents;
  try {
    if(targetPetId)await requireOnlineDuelOwner(member.id);
    const {data,error}=await sb.rpc('available_duel_pets',{p_target:member.id});
    if(error)throw error;
    opponents=Array.isArray(data)?data:[];
    if(targetPetId)opponents=opponents.filter(pet=>String(pet.id)===String(targetPetId));
  } catch(error){toast(errorText(error));return;}
  if(!opponents.length){toast(targetPetId?'This companion is not accepting challenges.':'This member has no Yokai accepting duel invitations.');return;}
  const dialog = document.createElement('dialog');
  dialog.className = 'card yokai-duel-dialog';
  dialog.setAttribute('aria-labelledby', 'duelChallengeTitle');
  dialog.innerHTML = `<h2 id="duelChallengeTitle">Challenge ${escapeHTML(member.username || 'this member')}</h2>
    <form>${yokaiCompanionPicker(pets, {name:'pet', label:'Choose your companion', selected:pets[0].id, showLevel:true, showRarity:true})}
    ${yokaiCompanionPicker(opponents,{name:'targetPet',label:'Choose opponent companion',selected:opponents[0].id,showLevel:true,showRarity:true})}
    <p role="status"></p><button class="primary" type="submit">Send Challenge</button>
    <button class="ghost" type="button" data-cancel>Cancel</button></form>`;
  const form = dialog.querySelector('form');
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      if(targetPetId){
        await requireOnlineDuelOwner(member.id);
        const {data,error}=await sb.rpc('available_duel_pets',{p_target:member.id});
        if(error)throw error;
        if(!Array.isArray(data)||!data.some(pet=>String(pet.id)===String(targetPetId))){
          throw new Error('This companion is not accepting challenges.');
        }
      }
      const choices=new FormData(form);
      await yokaiDuelRequest('invite_pet', {p_target:member.id,p_pet:choices.get('pet'),p_id:targetPetId||choices.get('targetPet')});
      if (!dialog.open) return;
      dialog.close();
      nav('pets', {sanctuaryView:'duels'});
    } catch (error) {
      form.querySelector('[role="status"]').textContent = errorText(error);
      submit.disabled = false;
    }
  };
  document.body.append(dialog);
  dialog.showModal();
}

function yokaiDuelFighterMarkup(fighter, hp, member) {
  if (!fighter) return '';
  const portrait = yokaiPortraitUrl(fighter.species, fighter.slug, fighter.level);
  return `<div class="yokai-duel-fighter">
    <div class="yokai-duel-sprite">${portrait ? `<img src="${escapeHTML(portrait)}" alt="" loading="lazy">` : ''}</div>
    <strong>${escapeHTML(fighter.name)}</strong>
    <small>${escapeHTML(member)} · Level ${fighter.level} · ${escapeHTML(fighter.rarity)}</small>
    <progress value="${hp}" max="${fighter.hp}" aria-label="${escapeHTML(fighter.name)} health"></progress>
    <span>${hp} / ${fighter.hp} HP</span>
  </div>`;
}

function hasYokaiDuelReward(duel) {
  return duel.status === 'finished' && (Number(duel.reward_points ?? 0) > 0 || Number(duel.reward_xp ?? 0) > 0);
}

const duelResultCandidates = new Set();
function isYokaiDuelDefeat(duel, actor) {
  return duel.status === 'finished' && (duel.winner ? duel.winner !== actor : duel.is_bot && (duel.reason === 'Forfeit' || duel.reason === 'Turn timed out' || (duel.reason === 'Knockout' && duel.challenger_hp === 0 && duel.opponent_hp > 0)));
}

function isYokaiDuelDraw(duel, actor) {
  return duel.status === 'finished' && !duel.winner && Boolean(duel.opponent_fighter) && !isYokaiDuelDefeat(duel, actor) && (hasYokaiDuelReward(duel) || /draw|double knockout|round limit/i.test(duel.reason || ''));
}

function showYokaiDuelResult(duel, actor) {
  const fighter = duel.challenger === actor ? duel.challenger_fighter : duel.opponent_fighter;
  const opponent = duel.challenger === actor ? duel.opponent_fighter : duel.challenger_fighter;
  const defeated = isYokaiDuelDefeat(duel, actor);
  const draw = isYokaiDuelDraw(duel, actor);
  const rewards = [];
  if (draw || defeated || duel.reward_xp > 0) rewards.push(`+${Number(duel.reward_xp ?? 0)} XP`);
  if (draw || defeated || duel.reward_points > 0) rewards.push(`+${Number(duel.reward_points ?? 0)} points`);
  const dialog = document.createElement('dialog');
  dialog.className = 'wired-dialog wired-gift-dialog';
  dialog.style.cssText="position:fixed;inset:0;margin:auto;box-sizing:border-box;width:min(92vw,480px);max-height:90dvh;text-align:center;";
  dialog.setAttribute('aria-labelledby', 'yokai-duel-result-title');
  dialog.innerHTML = `<p class="eyebrow">YOKAI DUEL</p>
    <h2 id="yokai-duel-result-title" style="display:table;margin-inline:auto;text-align:center;max-width:100%;box-sizing:border-box;">${draw ? 'The duel ended in a draw!' : defeated ? 'You lost the duel' : 'Congratulations! You won!'}</h2>
    <p>${escapeHTML(fighter?.name || 'Your Yokai')} ${draw ? 'drew against' : defeated ? 'lost the duel against' : 'won the duel against'} ${escapeHTML(opponent?.name || 'your opponent')}.</p>
    ${rewards.length ? `<p class="wired-gift-points">${rewards.join(' · ')}</p>` : ''}
    <form method="dialog" style="display:flex;justify-content:center;"><button class="primary" autofocus>Continue</button></form>`;
  const victory = !draw && !defeated && duel.winner === actor;
  const resultAudio = (victory || defeated || draw) ? document.querySelector('[data-duel-music-player]') : null;
  const fallbackAudio = (defeated || draw) && !resultAudio ? new Audio() : null;
  const player = resultAudio || fallbackAudio;
  if (player) {
    dialog.dataset.duelResultAudio = 'true';
    player.pause();
    player.dataset.track = draw ? 'draw' : defeated ? 'defeat' : 'victory';
    player.loop = false;
  }
  dialog.addEventListener('close', () => {
    if (player) {
      player.pause();
      player.loop = true;
      delete player.dataset.track;
      delete player.dataset.expires;
      player.removeAttribute('src');
      player.load();
    }
    dialog.remove();
    if (state.user?.id === actor && hasYokaiDuelReward(duel)) {
      const petId = fighter?.pet_id || (duel.challenger === actor ? duel.challenger_pet : duel.challenged_pet_id);
      void loadPetParadise().then(() => showPendingYokaiEvolution({petId, afterDuel:true})).catch(error => console.warn('Evolution refresh unavailable', error));
    }
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
  if (player) void (async () => {
    try {
      const url = draw ? 'assets/duel-draw.mp3' : defeated ? 'assets/duel-loss.mp3?v=2' : await preloadDuelVictory(player);
      if (!url || !dialog.open || !dialog.isConnected) return;
      if (fallbackAudio) fallbackAudio.volume = 0.4;
      if(!wiredAppAudioEnabled())return;
      player.src = url;
      applyWiredAppAudio(player);
      await player.play();
    } catch (error) { console.warn('Duel result audio unavailable', error); }
  })();
}

function matchingOnlineDuelPets(duel, pets) {
  if (duel.challenged_pet_id) return pets.filter(pet => pet.id === duel.challenged_pet_id);
  return duel.requested_species ? pets.filter(pet =>
    (pet.species_id || pet.pet_species?.id) === duel.requested_species && Number(pet.level) === duel.requested_level
  ) : pets;
}

const onlineDuelNotices = new Set();
let activeDuelToFocus = null;

function showOnlineDuelNotice(duel, actor) {
  if (!duel.requested_species && !duel.challenged_pet_id) return;
  const incoming = duel.status === 'pending' && duel.opponent === actor;
  const accepted = duel.status === 'active';
  const declined = duel.challenger === actor && duel.reason === 'Invitation declined'
    && Date.now() - Date.parse(duel.finished_at) < 5 * 60 * 1000;
  if (!incoming && !accepted && !declined) return;
  const key = `wired:online-duel:${actor}:${duel.id}:${duel.status}`;
  if (onlineDuelNotices.has(key)) return;
  try { if (sessionStorage.getItem(key)) return; } catch {}
  if (document.querySelector('dialog[open]')) return;
  onlineDuelNotices.add(key);
  try { sessionStorage.setItem(key, '1'); } catch {}

  if (accepted) {
    activeDuelToFocus = {id:duel.id};
    if (!document.querySelector('[data-duel-arena]')) nav('pets', {sanctuaryView:'duels'});
    return;
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'wired-dialog';
  dialog.setAttribute('aria-labelledby', 'online-duel-notice-title');
  const fighter = duel.challenger_fighter;
  const targetPet = duel.challenged_pet_id || duel.matching_pet_id;
  const ownPet = (state.userPets||[]).find(p=>String(p.id)===String(targetPet));
  const species = ownPet?.pet_species || (state.petSpecies||[]).find(p=>String(p.id)===String(duel.requested_species));
  const opponent = duel.opponent_fighter || (species ? {name:ownPet?.nickname||species.name,species:species.name,slug:species.slug,level:ownPet?.level||duel.requested_level,rarity:species.rarity,tier:Number(ownPet?.level||duel.requested_level)>=15?2:1} : null);
  const preview = (f,member,label) => `<div style="min-width:0;text-align:center;overflow-wrap:anywhere"><small>${label}</small>${f ? `<img src="${escapeHTML(yokaiPortraitUrl(f.species,f.slug,f.level))}" alt="" style="display:block;width:100%;height:clamp(90px,30vw,160px);object-fit:contain"><strong>${escapeHTML(f.name)}</strong><div>${escapeHTML(member||"")}</div><small>Level ${Number(f.level)} · ${escapeHTML(f.rarity||"")}</small>${Number(f.hp)>0?`<progress style="display:block;width:100%;margin-top:8px" value="${Number(f.hp)}" max="${Number(f.hp)}" aria-label="Health"></progress><small>${Number(f.hp)} / ${Number(f.hp)} HP</small>`:""}` : '<p>Matching Yokai unavailable</p>'}</div>`;
  dialog.innerHTML = incoming ? `
    <h2 id="online-duel-notice-title" style="display:table;margin-inline:auto;text-align:center">Yokai Duel Invitation</h2>
    <p style="text-align:center"><strong>${escapeHTML(duel.challenger_name)}</strong> challenged you to a duel.</p>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:start;margin:12px 0">${preview(fighter,duel.challenger_name,"Challenger")}${preview(opponent,duel.opponent_name,"Challenged Yokai")}</div>
    <form style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap"><button type="submit" class="primary" ${targetPet ? '' : 'disabled'}>Accept</button>
    <button type="button" class="ghost" data-online-decline>Decline</button></form>
    <p role="status">${targetPet ? '' : 'You no longer have a matching companion.'}</p>`
    : `<h2 id="online-duel-notice-title">Duel Invitation Declined</h2>
    <p>${escapeHTML(duel.opponent_name)} declined your duel invitation.</p>
    <form method="dialog"><button class="primary" autofocus>Continue</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  if (incoming) {
    const respond = async action => {
      const buttons = [...dialog.querySelectorAll('button')].filter(button => !button.disabled);
      buttons.forEach(button => { button.disabled = true; });
      try {
        await yokaiDuelRequest(action, {p_id:duel.id, ...(action === 'accept' ? {p_pet:targetPet} : {})});
        dialog.close();
        if (action === 'accept') {
          activeDuelToFocus = {id:duel.id};
          if (!document.querySelector('[data-duel-arena]')) nav('pets', {sanctuaryView:'duels'});
        }
        void refreshYokaiDuels();
      } catch (error) {
        dialog.querySelector('[role="status"]').textContent = errorText(error);
        buttons.forEach(button => { button.disabled = false; });
      }
    };
    dialog.querySelector('form').onsubmit = event => { event.preventDefault(); void respond('accept'); };
    dialog.querySelector('[data-online-decline]').onclick = () => { void respond('leave'); };
  }
  document.body.append(dialog);
  dialog.showModal();
}

function yokaiDuelCard(duel, actor) {
  const sender = duel.challenger === actor;
  const pet = sender ? duel.challenger_fighter : duel.opponent_fighter;
  const opponent = sender ? duel.opponent_name : duel.challenger_name;
  const last = duel.history.at(-1);
  const guardCoolingDown = (sender ? last?.a : last?.b) === 0;
  const pets = matchingOnlineDuelPets(duel, state.userPets || []);
  let controls = '';
  if (duel.status === 'pending') {
    controls = sender ? '<p>Waiting for your opponent to accept.</p>' :
      pets.length ? `<form>${yokaiCompanionPicker(pets, {name:'pet', label:'Choose your companion', selected:pets[0].id, showLevel:true, showRarity:true})}
        <button class="primary" type="submit">Accept Challenge</button></form>` : '<p>Adopt a Yokai to accept this challenge.</p>';
    controls += `<button class="ghost" type="button" data-duel-leave>${sender ? 'Cancel Invitation' : 'Decline'}</button>`;
  } else if (duel.status === 'active') {
    controls = `<p>Round ${duel.turn}${duel.deadline ? ` · <span data-duel-deadline="${escapeHTML(duel.deadline)}"></span>` : ""}</p>
      <p>${duel.my_move !== null ? 'Move locked in.' : 'Choose a move.'} ${duel.opponent_locked ? 'Opponent ready.' : ''}</p>
      <div class="yokai-duel-moves">${duelMoveDisplayOrder.filter(index => index <= pet.tier + 1).map(index => {
        const cooldown = index >= 2 ? Math.max(0, duel.ready[index - 2] - duel.turn) : Number(index === 0 && guardCoolingDown);
        const name = yokaiDuelMoveName(pet, index);
        return `<button class="ghost" type="button" data-duel-move="${index}" ${duel.my_move !== null || cooldown ? 'disabled' : ''}>
          ${escapeHTML(name)}${cooldown ? ` · ${cooldown} round${cooldown === 1 ? '' : 's'}` : ''}</button>`;
      }).join('')}</div><button class="ghost" type="button" data-duel-leave>Forfeit</button>
      ${duel.is_bot?'':`<button class="ghost small" type="button" data-spectator-consent="${!duel.my_spectator_consent}" aria-pressed="${Boolean(duel.my_spectator_consent)}">${duel.my_spectator_consent?'Stop allowing spectators':'Allow spectators'}</button><p class="hint">${duel.spectators_allowed?'Spectators can watch this duel.':'Both players must allow spectators.'}</p>`}`;
  } else {
    const defeated = isYokaiDuelDefeat(duel, actor);
    const outcome = defeated ? 'You lost' : duel.winner === actor ? 'You won' : duel.opponent_fighter ? 'Draw' : 'Invitation closed';
    controls = `<p><strong>${outcome}</strong> · ${escapeHTML(duel.reason || 'Duel ended')}</p>`;
    if (hasYokaiDuelReward(duel) || isYokaiDuelDefeat(duel, actor)) {
      controls += `<p>+${Number(duel.reward_xp ?? 0)} XP · +${Number(duel.reward_points ?? 0)} points</p>`;
    }
  }
  const describe = (fighter, move, crit, damage, opposingMove) => {
    if (move === -1) return `${escapeHTML(fighter.name)} ran out of time and skipped their move.`;
    const result = move === 0 ? '' : opposingMove === 0 && damage === 0 ? ' Guard blocked all damage.' : ` ${damage} damage.`;
    return `${escapeHTML(fighter.name)} used ${escapeHTML(yokaiDuelMoveName(fighter, move))}.${crit ? ' <strong>Critical Hit!</strong>' : ''}${result}`;
  };
  const roundMarkup = round => `<strong>Round ${escapeHTML(round.turn)}</strong><br>
    ${describe(duel.challenger_fighter,round.a,round.a_crit,round.a_damage,round.b)}<br>
    ${describe(duel.opponent_fighter,round.b,round.b_crit,round.b_damage,round.a)}`;
  const rounds = !last || !duel.challenger_fighter || !duel.opponent_fighter ? '' :
    duel.status === 'finished'
      ? `<details><summary>Round Log (${duel.history.length})</summary><ol>${duel.history.map(round => `<li>${roundMarkup(round)}</li>`).join('')}</ol></details>`
      : `<p aria-live="polite">${roundMarkup(last)}</p>`;
  const finishedAt = duel.status === 'finished' && duel.finished_at ? new Date(duel.finished_at) : null;
  const timestamp = finishedAt && Number.isFinite(finishedAt.getTime())
    ? `<p class="hint"><time datetime="${finishedAt.toISOString()}">${escapeHTML(finishedAt.toLocaleString(undefined, {dateStyle:'medium', timeStyle:'short'}))}</time></p>`
    : '';
  return `<h3>Duel with ${escapeHTML(opponent)}</h3>${timestamp}<div class="yokai-duel-fighters">
    ${yokaiDuelFighterMarkup(duel.challenger_fighter, duel.challenger_hp, duel.challenger_name)}
    ${yokaiDuelFighterMarkup(duel.opponent_fighter, duel.opponent_hp, duel.opponent_name)}
    </div>${rounds}
    ${controls}`;
}

const yokaiRarityLevels = ['common','uncommon','rare','epic','legendary','mythical'];

function groupYokaiByRarity(items) {
  return yokaiRarityLevels.map(rarity => [
    rarity,
    items.filter(item => String((item.pet_species || item).rarity || 'common').toLowerCase() === rarity)
  ]);
}

function yokaiChallengeMarkup(pets, species, online = false) {
  const choices = groupYokaiByRarity(species).flatMap(([, group]) => group).map(yokai => {
    const name = yokaiTypeName(yokai.name);
    return `<option value="${escapeHTML(yokai.id)}">${escapeHTML(name)} · ${escapeHTML(yokai.rarity)}</option>`;
  }).join('');
  return `<section class="card" ${online ? 'data-duel-online' : 'data-duel-bot'}><h3>${online ? 'Challenge Online Users' : 'Challenge a Bot'}</h3>
    <p class="hint">${online ? 'Send an invitation to one online member with a Yokai of the species and level you choose.' : 'Choose any Yokai species. The bot matches your companion’s level.'}</p>
    ${!pets.length ? '<p>Adopt a Yokai to start practicing.</p>' : !choices ? '<p>No opponent species are available.</p>' :
    `<form>
      ${yokaiCompanionPicker(pets, {name:'pet', label:'Choose your companion', selected:pets[0].id, showLevel:true, showRarity:true})}
      <label class="field">${online ? 'Opponent species' : 'Bot opponent'}<select name="species" required><option value="">Choose a species</option>${choices}</select></label>
      ${online ? `<label class="field">Opponent level<select name="level" required>
        <option value="">Choose a level</option>
        ${Array.from({length:99}, (_, index) => `<option value="${index + 1}">${index + 1}</option>`).join('')}
      </select></label>` : ''}
      <button class="primary" type="submit">${online ? 'Send Challenge' : 'Start Bot Duel'}</button>
      ${online ? '' : '<button class="ghost" type="button" data-resume-bot-duel hidden>Resume Bot Duel</button><p class="hint" data-active-bot-duel hidden>Finish your active bot duel before starting another.</p>'}
      <p data-challenge-status role="status"></p>
    </form>`}
    </section>`;
}

function updateYokaiDuelCountdowns(host) {
  host.querySelectorAll('[data-duel-deadline]').forEach(clock => {
    const seconds = Math.max(0, Math.ceil((Date.parse(clock.dataset.duelDeadline) - Date.now()) / 1000));
    clock.textContent = seconds + 's left';
  });
}

let yokaiDuelPolling = false;
function renderYokaiDuelMatchList(list, matches, actor) {
  const existing = new Map([...list.children].map(card => [card.dataset.duelId, card]));
  matches.forEach((duel, index) => {
    const card = existing.get(duel.id) || document.createElement('article');
    existing.delete(duel.id);
    card.className = 'card yokai-duel-card';
    card.dataset.duelId = duel.id;
    card.dataset.turn = duel.turn;
    card.dataset.status = duel.status;
    const markup = (duel.ranked?'<p class="pill">Ranked</p>':'')+yokaiDuelCard(duel, actor);
    if (card.duelMarkup !== markup && card.dataset.working !== 'true') {
      const choice = card.querySelector('input[name="pet"]:checked')?.value;
      card.duelMarkup = markup;
      card.innerHTML = markup;
      if (duel.status === 'active') animateYokaiDuelMoves(card, duel, card.duelRenderedRound);
      card.duelRenderedRound = duel.history.at(-1)?.turn ?? 0;
      for (const input of card.querySelectorAll('input[name="pet"]')) if (input.value === choice) input.checked = true;
    }
    if (list.children[index] !== card) list.insertBefore(card, list.children[index] || null);
  });
  for (const card of existing.values()) card.remove();
}

function renderYokaiDuelHistory(host, matches, actor, filter) {
  const visible = filter === 'all' ? matches : matches.filter(duel => Boolean(duel.is_bot) === (filter === 'bot'));
  host.querySelector('[data-duel-history-status]').textContent = visible.length ? '' :
    matches.length ? 'No past matches for this filter.' : 'No past matches yet.';
  renderYokaiDuelMatchList(host.querySelector('[data-duel-history]'), visible, actor);
}

async function refreshYokaiDuels() {
  const actor = state.user?.id;
  if (!actor || document.hidden || yokaiDuelPolling) return;
  yokaiDuelPolling = true;
  try {
    const duels = await yokaiDuelRequest('list');
    if (state.user?.id !== actor) return;
    activeYokaiDuelOwner = duels.some(duel => duel.status === 'active') ? actor : null;
    let host = document.querySelector('[data-duel-arena]');
    let earnedReward = false;
    for (const duel of duels) {
      const rewardKey = actor + ':' + duel.id;
      if (duel.status === 'active') duelResultCandidates.add(rewardKey);
      if (duel.status === 'finished' && duelResultCandidates.has(rewardKey)) {
        if (duel.winner !== actor && !isYokaiDuelDefeat(duel, actor) && !isYokaiDuelDraw(duel, actor)) {
          duelResultCandidates.delete(rewardKey);
        } else if (!document.querySelector('dialog[open]')) {
          duelResultCandidates.delete(rewardKey);
          showYokaiDuelResult(duel, actor);
        }
      }
      if (hasYokaiDuelReward(duel) && !duelRewardsSeen.has(rewardKey)) {
        duelRewardsSeen.add(rewardKey);
        earnedReward = true;
      }
      showOnlineDuelNotice(duel, actor);
      if (duel.requested_species || duel.challenged_pet_id || duel.status !== 'pending' || duel.opponent !== actor || duelInvitesSeen.has(duel.id)) continue;
      duelInvitesSeen.add(duel.id);
      if (!host) toast(duel.challenger_name + ' challenged you. Open Yokai → Duel Arena.');
    }
    if (earnedReward) void Promise.allSettled([loadPetParadise(), loadGlobalStore()]).then(() => showPendingYokaiEvolution());
    host = document.querySelector('[data-duel-arena]');
    if (!host) return;
    const botForm = host.querySelector('[data-duel-bot] form');
    if (botForm) {
      const activeBot = duels.find(duel => duel.is_bot && duel.status === 'active');
      botForm.dataset.activeBotDuel = activeBot?.id || '';
      botForm.querySelector('button[type="submit"]').disabled = Boolean(activeBot || botForm.dataset.submitting);
      botForm.querySelector('[data-resume-bot-duel]').hidden = !activeBot;
      botForm.querySelector('[data-active-bot-duel]').hidden = !activeBot;
    }
    const current = duels.filter(duel => duel.status === 'pending' || duel.status === 'active');
    const previous = duels.filter(duel => duel.status !== 'pending' && duel.status !== 'active');

    host.querySelector('[data-duel-status]').textContent = current.length ? '' : 'No active matches or pending invitations.';
    const list = host.querySelector('[data-duel-list]');
    const musicControls=host.querySelector('[data-duel-music-controls]');
    if(musicControls.parentNode!==host)host.prepend(musicControls);
    renderYokaiDuelMatchList(list, current, actor);
    updateDuelMusicVisibility(host);
    const historyFilter = host.querySelector('[data-duel-history-filter]');
    historyFilter.onchange = () => {
      if (state.user?.id === actor) renderYokaiDuelHistory(host, previous, actor, historyFilter.value);
    };
    historyFilter.onchange();
    updateYokaiDuelCountdowns(host);
    if (activeDuelToFocus) {
      const target = duels.find(duel => duel.status === 'active' &&
        (activeDuelToFocus.bot ? duel.is_bot : duel.id === activeDuelToFocus.id));
      const card = target && [...list.children].find(item => item.dataset.duelId === target.id);
      if (card) {
        activeDuelToFocus = null;
        card.scrollIntoView({block:'center'});
      } else if (duels.some(duel => duel.id === activeDuelToFocus.id && duel.status === 'finished')) {
        activeDuelToFocus = null;
      }
    }
  } catch (error) {
    const status = document.querySelector('[data-duel-status]');
    if (status && state.user?.id === actor) status.textContent = errorText(error);
  } finally {
    yokaiDuelPolling = false;
  }
}

function mountRankedYokaiDuels(panel){
 const owner=state.user?.id,form=panel.querySelector('form'),join=form.querySelector('button'),leave=panel.querySelector('[data-ranked-leave]');
 const status=panel.querySelector('[role="status"]'),board=panel.querySelector('[data-ranked-board]');
 const current=()=>panel.isConnected&&state.user?.id===owner;
 let busy=false,queued=false,timer;
 async function request(action,args={}){
  const {data,error}=await sb.rpc('ranked_yokai_duels',{p_action:action,...args});
  if(error)throw error;
  return data;
 }
 async function update(action,args={}){
  if(!current()||busy)return;
  clearTimeout(timer);
  busy=true;
  join.disabled=leave.disabled=true;
  try{
   const result=await request(action,args);
   if(!current())return;
   queued=Boolean(result.queued);
   if(result.match){
    if(action!=='poll'||leave.hidden===false)activeDuelToFocus={id:result.match};
    status.textContent='Ranked match ready in Current Matches.';
    void refreshYokaiDuels();
   }else status.textContent=queued?'Searching for a member with a Yokai of the same rarity…':'';
  }catch(error){
   if(!current())return;
   status.textContent=errorText(error);
   queued=false;
  }finally{
   busy=false;
   if(current()){
    join.disabled=queued||!form.elements.pet?.value;
    leave.disabled=false;
    leave.hidden=!queued;
    if(queued)timer=setTimeout(()=>{
     if(!document.hidden)void update('poll');
     else if(current()){queued=false;join.disabled=!form.elements.pet?.value;leave.hidden=true;status.textContent='Search paused. Join the queue when you return.';}
    },3000);
   }
  }
 }
 form.addEventListener('change',()=>{join.disabled=busy||queued||!form.elements.pet?.value;});
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!join.disabled)void update('queue',{p_pet:form.elements.pet.value});
 });
 leave.addEventListener('click',()=>void update('leave'));
 board.addEventListener('toggle',async()=>{
  if(!board.open)return;
  const rows=board.querySelector('[data-ranked-scores]');
  rows.textContent='Loading standings…';
  try{
   const leaders=await request('leaderboard');
   if(!current())return;
   rows.innerHTML=leaders.length?'<ol>'+leaders.map(row=>'<li><strong>'+escapeHTML(row.username)+'</strong> · '+Number(row.score)+' rank pts · '+Number(row.wins)+' wins / '+Number(row.matches)+' matches</li>').join('')+'</ol>':'<p>No completed ranked matches this season.</p>';
  }catch(error){if(current())rows.textContent=errorText(error);}
 });
 void update('poll');
}

async function yokaiSpectatorRequest(action,args={}){
 const {data,error}=await sb.rpc('yokai_spectators',{p_action:action,...args});
 if(error)throw error;
 return data;
}

function mountYokaiSpectators(panel){
 const owner=state.user?.id,body=panel.querySelector('[data-spectator-content]');
 const current=()=>panel.isConnected&&state.user?.id===owner&&panel.open;
 let selected=null,timer,version=0,markup='';
 async function refresh(){
  clearTimeout(timer);
  if(!current())return;
  if(document.hidden){timer=setTimeout(refresh,2500);return;}
  const request=++version;
  try{
   const matches=await yokaiSpectatorRequest(selected?'watch':'list',selected?{p_duel:selected}:{});
   if(!current()||request!==version)return;
   let next;
   if(selected){
    const duel=matches[0];
    const back='<button type="button" class="ghost small" data-spectator-back>Back to live duels</button>';
    if(!duel)next=back+'<p role="status">This duel ended or is no longer open to spectators.</p>';
    else{
     const round=duel.last_round;
     const move=(fighter,index)=>escapeHTML(index===-1?'Skipped turn':yokaiDuelMoveName(fighter,index));
     next=back+'<div class="yokai-duel-fighters">'+
      yokaiDuelFighterMarkup(duel.challenger_fighter,duel.challenger_hp,duel.challenger_name)+
      yokaiDuelFighterMarkup(duel.opponent_fighter,duel.opponent_hp,duel.opponent_name)+'</div>'+
      (round?'<p><strong>Round '+Number(round.turn)+'</strong> · '+move(duel.challenger_fighter,round.a)+' / '+move(duel.opponent_fighter,round.b)+'</p>':'<p>Waiting for the first round to resolve…</p>');
    }
   }else next=matches.length?matches.map(duel=>'<p><button type="button" class="ghost small" data-spectator-watch="'+escapeHTML(duel.id)+'">Watch '+escapeHTML(duel.challenger_name)+' vs '+escapeHTML(duel.opponent_name)+(duel.ranked?' · Ranked':'')+'</button></p>').join(''):'<p>No live duels are open to spectators.</p>';
   const arena=panel.closest("[data-duel-arena]");
   if(arena){arena.dataset.duelSpectating=String(Boolean(selected&&matches.length));void syncDuelMusic(arena,arena.dataset.duelMusicActive==="true");}
   if(next!==markup){body.innerHTML=next;markup=next;}
   if(selected&&!matches.length)return;
  }catch(error){
   if(!current()||request!==version)return;
   body.textContent='Could not load live duels. Retrying…';
   markup='';
  }
  if(current()&&request===version)timer=setTimeout(refresh,2500);
 }
 panel.addEventListener('toggle',()=>{
  if(panel.open)void refresh();
  else{clearTimeout(timer);version++;selected=null;markup='';body.replaceChildren();const arena=panel.closest('[data-duel-arena]');if(arena){arena.dataset.duelSpectating='false';void syncDuelMusic(arena,arena.dataset.duelMusicActive==='true');}}
 });
 panel.addEventListener('click',event=>{
  const watch=event.target.closest('[data-spectator-watch]');
  if(!watch&&!event.target.closest('[data-spectator-back]'))return;
  selected=watch?.dataset.spectatorWatch||null;
  markup='';
  body.textContent='Loading live duel…';
  void refresh();
 });
}

async function preloadDuelVictory(audio){
 if(audio.dataset.victoryUrl && Number(audio.dataset.victoryExpires)>Date.now()+60000)return audio.dataset.victoryUrl;
 const {data,error}=await sb.storage.from("duel-music.mp3").createSignedUrl("duel-victory.mp3",3600);
 if(error)throw error;
 audio.dataset.victoryUrl=data.signedUrl;
 audio.dataset.victoryExpires=String(Date.now()+3600000);
 return data.signedUrl;
}
async function preloadDuelMusic(host){
 const audio=host.querySelector('[data-duel-music-player]');
 if(audio.src&&Number(audio.dataset.expires)>Date.now()+60000)return;
 if(audio.dataset.loading)return;
 audio.dataset.loading="true";
 try{
  const {data,error}=await sb.storage.from("duel-music.mp3").createSignedUrl("duel-music.mp3.mp3",3600);
  if(error)throw error;
  if(!host.isConnected||document.querySelector('dialog[data-duel-result-audio][open]'))return;
  audio.src=data.signedUrl;
  audio.dataset.expires=String(Date.now()+3600000);
  audio.preload="auto";
  audio.load();
 }finally{delete audio.dataset.loading;}
}
function updateDuelMusicVisibility(host){
 const cards=[...host.querySelectorAll('[data-duel-list] > [data-status="active"]')];
 const visible=cards.find(card=>{const r=card.getBoundingClientRect();return r.top<innerHeight*0.75&&r.bottom>innerHeight*0.25;});
 const controls=host.querySelector('[data-duel-music-controls]');
 if(visible&&controls.parentNode!==visible)visible.prepend(controls);
 if(!visible&&controls.parentNode!==host)host.prepend(controls);
 void syncDuelMusic(host,Boolean(visible));
}
function playDuelMusicFromGesture(host){
 if(document.querySelector("dialog[data-duel-result-audio][open]"))return;
 if(host.dataset.duelMusicActive!=="true"&&host.dataset.duelSpectating!=="true")return;
 const audio=host.querySelector('[data-duel-music-player]');
 if(!audio.src)return;
 audio.hidden=false;
 applyWiredAppAudio(audio);
 audio.play().catch(()=>{});
}
async function syncDuelMusic(host,active){
 host.dataset.duelMusicActive=String(active);
 const audio=host.querySelector('[data-duel-music-player]');
 const status=host.querySelector('[data-duel-music-status]');
 if(document.querySelector("dialog[data-duel-result-audio][open]"))return;
 const playing=active||host.dataset.duelSpectating==="true";
 host.querySelector("[data-duel-music-controls]").style.display="none";
 if(!playing){audio.pause();audio.hidden=true;status.textContent="";delete audio.dataset.track;return;}
 if(audio.dataset.track==="active")return;
 try{
  await preloadDuelMusic(host);
  if(!host.isConnected||document.querySelector("dialog[data-duel-result-audio][open]")||!(host.dataset.duelMusicActive==="true"||host.dataset.duelSpectating==="true")||!audio.src)return;
  audio.dataset.track="active";
  audio.hidden=false;
  applyWiredAppAudio(audio);
  if(audio.paused)await audio.play();
 }catch(error){status.textContent=error.name==="NotAllowedError"?"Tap Play to start duel music.":"Unable to play duel music: "+errorText(error);}
}

function bindYokaiDuelArena(host) {
  const player=host.querySelector('[data-duel-music-player]');
  player.volume=0.4;
  player.loop=true;
  void preloadDuelMusic(host).catch(()=>{});
  void preloadDuelVictory(player).catch(error=>console.warn("Victory preload failed",error));
  const checkMusic=()=>{if(host.isConnected)updateDuelMusicVisibility(host);};
  window.addEventListener("scroll",checkMusic,true);
  host.addEventListener("submit",event=>{
    if(event.target.closest("[data-duel-bot]")||event.target.closest("[data-duel-id]"))playDuelMusicFromGesture(host);
  },true);
  host.addEventListener("click",event=>{
    if(event.target.closest("[data-spectator-watch],[data-resume-bot-duel],[data-duel-move]"))playDuelMusicFromGesture(host);
  },true);
  player.addEventListener("error",()=>{host.querySelector("[data-duel-music-status]").textContent="Audio could not be loaded (code "+(player.error?.code||0)+"). Tap Play to retry.";});
  player.addEventListener("play",()=>{host.querySelector('[data-duel-music-status]').textContent="";});
  const observer=new MutationObserver(()=>{
    if(host.isConnected)return;
    player.pause();
    player.removeAttribute("src");
    player.load();
    window.removeEventListener("scroll",checkMusic,true);
    observer.disconnect();
  });
  observer.observe($("view"),{childList:true,subtree:true});
  mountYokaiSpectators(host.querySelector('[data-yokai-spectators]'));
  mountRankedYokaiDuels(host.querySelector('[data-ranked-duels]'));
  async function submit(card, action, params = {}) {
    if (card.dataset.working === 'true') return;
    card.dataset.working = 'true';
    try {
      if(action==='spectator-consent')await yokaiSpectatorRequest('consent',{p_duel:card.dataset.duelId,...params});
      else await yokaiDuelRequest(action, {p_id:card.dataset.duelId, ...params});
      if (action === 'accept') activeDuelToFocus = {id:card.dataset.duelId};
    } catch (error) {
      toast(errorText(error));
    } finally {
      delete card.dataset.working;
      await refreshYokaiDuels();
    }
  }
  host.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    const online = Boolean(form.closest('[data-duel-online]'));
    if (online || form.closest('[data-duel-bot]')) {
      const button = form.querySelector('button[type="submit"]');
      const status = form.querySelector('[data-challenge-status]');
      if (button.disabled) return;
      form.dataset.submitting = 'true';
      button.disabled = true;
      status.textContent = '';
      void yokaiDuelRequest(online ? 'match_online' : 'start_bot', {
        p_pet:data.get('pet'), p_target:data.get('species'), ...(online ? {p_turn:Number(data.get('level'))} : {})
      })
        .then(result => {
          if (online) status.textContent = 'Challenge sent to ' + result.member + '.';
          else activeDuelToFocus = {bot:true};
        })
        .catch(error => { status.textContent = errorText(error); })
        .finally(() => {
          delete form.dataset.submitting;
          button.disabled = Boolean(form.dataset.activeBotDuel);
          void refreshYokaiDuels();
        });
      return;
    }
    const card = form.closest('[data-duel-id]');
    if (card) void submit(card, 'accept', {p_pet:data.get('pet')});
  });
  host.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.hasAttribute('data-resume-bot-duel')) {
      const id = button.form.dataset.activeBotDuel;
      const activeCard = [...host.querySelectorAll('[data-duel-id]')].find(card => card.dataset.duelId === id);
      activeCard?.scrollIntoView({block:'center'});
      return;
    }
    const card = button?.closest('[data-duel-id]');
    if (!card) return;
    if (button.hasAttribute('data-duel-move')) {
      void submit(card, 'move', {p_turn:Number(card.dataset.turn), p_move:Number(button.dataset.duelMove)});
    } else if (button.hasAttribute('data-spectator-consent')) {
      void submit(card,'spectator-consent',{p_allowed:button.dataset.spectatorConsent==='true'});
    } else if (button.hasAttribute('data-duel-leave')) {
      if (card.dataset.status !== 'active' || window.confirm('Forfeit this duel?')) void submit(card, 'leave');
    }
  });
  void refreshYokaiDuels();
}

let yokaiDuelLastPoll = 0;
setInterval(() => {
  const host = document.querySelector('[data-duel-arena]');
  if (host) updateYokaiDuelCountdowns(host);
  if (Date.now() - yokaiDuelLastPoll < (host ? 1500 : 15000)) return;
  yokaiDuelLastPoll = Date.now();
  void refreshYokaiDuels();
}, 750);

function yokaiXpProgressMarkup(pet, level) {
  if (level >= 99) return '<div class="pet-xp"><div><span>Experience</span><b>Max Level</b></div></div>';
  const required = pet.xp_to_next_level;
  const progress = pet.level_xp;
  if (!Number.isInteger(required) || required <= 0 || !Number.isInteger(progress)) {
    return '<p class="hint">XP progress unavailable.</p>';
  }
  const percent = Math.min(100, Math.max(0, progress / required * 100));
  return `<div class="pet-xp"><div><span>XP to Level ${level + 1}</span><b>${progress} / ${required} XP</b></div><i><span style="width:${percent}%"></span></i></div>`;
}

function yokaiCompendiumMarkup(speciesList){
 const rarities=yokaiRarityLevels.map(rarity=>'<option value="'+rarity+'">'+rarity[0].toUpperCase()+rarity.slice(1)+'</option>').join('');
 const cards=groupYokaiByRarity(speciesList).flatMap(([rarity,group])=>group.map(species=>{
  const name=yokaiTypeName(species.name);
  const stages=[[Number(species.evolution_level)||15,species.evolved_name],[45,species.third_evolved_name],[90,species.fourth_evolved_name]].filter(([,form])=>form);
  return '<article class="pet-adopt-card pet-rarity-'+escapeHTML(rarity)+'" data-compendium-entry data-species-name="'+escapeHTML(name)+'" data-species-rarity="'+escapeHTML(rarity)+'">'+
   '<div class="pet-adopt-art"><img class="yokai-portrait-image" loading="lazy" decoding="async" src="'+escapeHTML(yokaiPortraitUrl(species.name,species.slug,false))+'" alt=""></div>'+
   '<span class="pet-rarity">'+escapeHTML(rarity)+'</span><h3>'+escapeHTML(name)+'</h3>'+
   (species.description?'<p>'+escapeHTML(species.description)+'</p>':'')+
   (stages.length?'<details><summary>Growth stages</summary><ul>'+stages.map(([level,form])=>'<li>Level '+level+' · '+escapeHTML(yokaiTypeName(form))+'</li>').join('')+'</ul></details>':'')+'</article>';
 })).join('');
 return '<section class="pet-section" data-yokai-compendium><h2>Yokai Compendium</h2>'+
  '<label class="field">Search by name<input type="search" data-compendium-search></label>'+
  '<label class="field">Rarity<select data-compendium-rarity><option value="">All rarities</option>'+rarities+'</select></label>'+
  '<p class="hint" role="status" data-compendium-status></p><div class="pet-adoption-grid">'+cards+'</div></section>';
}

function bindYokaiCompendium(section){
 const search=section.querySelector('[data-compendium-search]');
 const rarity=section.querySelector('[data-compendium-rarity]');
 const status=section.querySelector('[data-compendium-status]');
 const entries=section.querySelectorAll('[data-compendium-entry]');
 const storageKey='wired:yokaiCompendiumFilters';
 try{
  const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');
  if(typeof saved?.query==='string')search.value=saved.query;
  if(yokaiRarityLevels.includes(saved?.rarity))rarity.value=saved.rarity;
 }catch(e){}
 const filter=()=>{
  const query=search.value.trim().toLowerCase();
  let count=0;
  for(const entry of entries){
   entry.hidden=!entry.dataset.speciesName.toLowerCase().includes(query)||(rarity.value!==''&&entry.dataset.speciesRarity!==rarity.value);
   entry.style.display=entry.hidden?'none':'';
   if(!entry.hidden)count++;
  }
  status.textContent=count?count+' species found':entries.length?'No matching Yokai.':'No Yokai species available.';
 };
 const update=()=>{
  filter();
  try{sessionStorage.setItem(storageKey,JSON.stringify({query:search.value,rarity:rarity.value}));}catch(e){}
 };
 search.addEventListener('input',update);
 rarity.addEventListener('change',update);
 filter();
}

function yokaiSummonRarityMarkup(items, renderCard, rarityLabel, collapsed){
  return groupYokaiByRarity(items).filter(([,group])=>group.length).map(([rarity,group])=>
    '<details class="yokai-rarity-group" data-summon-rarity="'+escapeHTML(rarity)+'"'+(collapsed.has(rarity)?'':' open')+'>'+
    '<summary class="yokai-rarity-heading">'+escapeHTML(rarityLabel(rarity))+' <span>('+group.length+')</span></summary>'+
    '<div class="pet-adoption-grid">'+group.map(renderCard).join('')+'</div></details>'
  ).join('');
}

function sortOwnedYokai(pets, order) {
  const name = pet => yokaiCompanionName(pet.nickname, pet.pet_species?.name) || "Yokai";
  const compareNames = (a, b) => name(a).localeCompare(name(b), undefined, {sensitivity:"base", numeric:true});
  return [...pets].sort((a, b) => {
    if(order === "level"){
      return (Number(b.level)||1) - (Number(a.level)||1) || compareNames(a,b);
    }
    return compareNames(a,b);
  });
}

function bindYokaiExpeditions(panel,pets){
 const owner=state.user.id,body=panel.querySelector('[data-expedition-body]'),status=panel.querySelector('[role="status"]');
 const current=()=>panel.isConnected&&state.user?.id===owner;
 let busy=false;
 const rpc=async (action,args={})=>{
  const {data,error}=await sb.rpc('yokai_expedition',{p_action:action,...args});
  if(error)throw error;
  return data;
 };
 const name=pet=>yokaiCompanionName(pet?.nickname,pet?.pet_species?.name)||'Yokai';
 function display(data){
  const expedition=data.active;
  if(expedition){
   const pet=pets.find(p=>p.id===expedition.pet_id);
   const localReady=Date.now()+Math.max(0,Date.parse(expedition.ready_at)-Date.parse(data.server_time));
   body.innerHTML='<div class="yokai-expedition-companion">'+yokaiCompanionPortrait(pet)+
    '<p><strong>'+escapeHTML(name(pet))+'</strong> · '+Number(expedition.xp)+' base XP · '+Number(expedition.points)+' points</p></div>'+
    '<button type="button" class="primary" data-expedition-claim="'+escapeHTML(expedition.id)+'" data-ready-at="'+new Date(localReady).toISOString()+'"></button>';
   updateYokaiExpeditionCountdown();
  }else if(!data.can_start){
   body.innerHTML='<p>Today’s expedition is complete. You can start another after midnight UTC.</p>';
  }else if(!pets.length){
   body.innerHTML='<p>Adopt a companion in Yokai Hollow to start an expedition.</p>';
  }else{
   body.innerHTML='<form>'+yokaiCompanionPicker(pets,{name:'pet',label:'Companion',selected:pets[0].id,showLevel:true})+
    '<label class="field">Expedition length<select name="minutes"><option value="30">30 minutes · 3 base XP · 2 points</option><option value="120">2 hours · 6 base XP · 3 points</option><option value="480">8 hours · 10 base XP · 5 points</option></select></label><button type="submit" class="primary">Start expedition</button></form>';
  }
 }
 async function run(action,args={}){
  if(busy||!current())return;
  busy=true;
  status.textContent=action==='status'?'Loading expeditions…':action==='start'?'Starting expedition…':'Claiming rewards…';
  try{
   let data=await rpc(action,args);
   if(!current())return;
   if(action==='claim'){
    status.textContent='Claimed '+Number(data.xp)+' XP and '+Number(data.points)+' WIRED points.';
    body.replaceChildren();
    void Promise.allSettled([loadPetParadise(),loadGlobalStore()]);
    data=await rpc('status');
   }else status.textContent='';
   if(current())display(data);
  }catch(error){
   if(!current())return;
   status.textContent+=(status.textContent.startsWith('Claimed')?' Could not refresh: ':' ')+errorText(error);
   if(!body.firstChild)body.innerHTML='<button type="button" class="ghost" data-expedition-retry>Retry</button>';
  }finally{busy=false;}
 }
 panel.addEventListener('submit',event=>{
  event.preventDefault();
  const form=new FormData(event.target);
  void run('start',{p_pet:form.get('pet'),p_minutes:Number(form.get('minutes'))});
 });
 panel.addEventListener('click',event=>{
  const claim=event.target.closest('[data-expedition-claim]');
  if(claim&&!claim.disabled)void run('claim',{p_expedition:claim.dataset.expeditionClaim});
  if(event.target.closest('[data-expedition-retry]'))void run('status');
 });
 void run('status');
}

function updateYokaiExpeditionCountdown(){
 const button=document.querySelector('[data-expedition-claim]');
 if(!button)return;
 const remaining=yokaiRechargeLabel(button.dataset.readyAt);
 button.disabled=Boolean(remaining);
 const label=remaining?'Ready in '+remaining:'Claim rewards';
 if(button.textContent!==label)button.textContent=label;
}

function renderPetParadise(ownedSortOverride){
  const v=$("view");
  if(!state.user){
    v.innerHTML='<section class="pet-hero"><span class="pet-kicker">WHERE MORTALS DARE NOT TREAD</span><h2>Yokai Hollow</h2><p>Encounter unnatural creatures from folklore and bond with a yokai companion.</p><button class="primary" id="petLoginBtn">Log in to meet a yokai</button></section>';
    $("petLoginBtn")?.addEventListener("click",openAuth);return;
  }
  const pets=state.userPets||[],first=state.freeFirstCommonAvailable===true;
  const atLimit=!wiredStaffAccess&&pets.length>=YOKAI_OWNERSHIP_LIMIT;
  const companionCount=wiredStaffAccess?String(pets.length):pets.length+' / '+YOKAI_OWNERSHIP_LIMIT;
  const companionCountLabel=wiredStaffAccess?pets.length+' companions, unlimited capacity':pets.length+' of '+YOKAI_OWNERSHIP_LIMIT+' companions';
  const listingCompanion=pets.find(pet=>pet.id===state.yokaiListingCompanionId)||pets[0];
  const rarityLabel=r=>({common:"Common",uncommon:"Uncommon",rare:"Rare",epic:"Epic",legendary:"Legendary",mythical:"Mythical"}[String(r||"").toLowerCase()]||r);
  const sanctuaryView=state.yokaiSanctuaryView||'home';
  const sortKey='wired:ownedYokaiSort:'+state.user.id;
  const sortOptions=[['rarity','Rarity'],['level','Level (highest first)'],['name','Name (A–Z)']];
  let sortOrder='rarity';
  if(sanctuaryView==='owned'){
    try{
      const savedSort=localStorage.getItem(sortKey);
      if(sortOptions.some(([value])=>value===savedSort))sortOrder=savedSort;
    }catch{}
    if(sortOptions.some(([value])=>value===ownedSortOverride))sortOrder=ownedSortOverride;
  }
  const renderPetCard=p=>{
    const species=p.pet_species||{},level=Number(p.level)||1,evolved=level>=yokaiEvolutionLevel(species,1),ascendant=level>=yokaiEvolutionLevel(species,2),eternal=level>=yokaiEvolutionLevel(species,3);
    const displayName=eternal?(species.fourth_evolved_name||("Eternal "+(species.third_evolved_name||species.name||"Yokai"))):ascendant?(species.third_evolved_name||("Ascendant "+(species.evolved_name||species.name||"Yokai"))):evolved?(species.evolved_name||("Awakened "+(species.name||"Yokai"))):(species.name||"WIRED spirit");
    const portraitUrl=yokaiPortraitUrl(species.name,species.slug,level);
    const backgroundSku=state.yokaiBackgrounds?.[p.id]?.sku;
    return '<article data-owned-yokai="'+escapeHTML(p.id)+'" class="pet-card pet-rarity-'+escapeHTML(species.rarity||"common")+'"><div class="pet-card-top"><div class="yokai-card-classification"><span class="pet-rarity">'+rarityLabel(species.rarity||"common")+'</span>'+yokaiTestSubjectBadge(p)+'</div><div class="yokai-card-controls"><span class="pet-level">LVL '+level+'</span>'+ownedYokaiActions(p)+'</div></div><label class="yokai-invite-switch"><span>Allow Invites to Duels</span><input type="checkbox" role="switch" data-duel-invites="'+escapeHTML(p.id)+'"'+(p.allow_duel_invites?' checked':'')+'><span class="yokai-invite-track" aria-hidden="true"></span></label><div class="pet-creature yokai-owned-art yokai-motion yokai-'+escapeHTML(species.slug||"spirit")+(evolved?" yokai-awakened":"")+yokaiBackgroundClass(backgroundSku)+'"'+yokaiBackgroundStyle(backgroundSku)+'><img class="yokai-portrait-image" src="'+portraitUrl+'" alt="'+escapeHTML(yokaiTypeName(displayName))+' gothic anime portrait">' + yokaiAccessoryOverlay((state.petEquipment||[]).filter(x=>x.pet_id===p.id),p) + '</div><h3>'+escapeHTML(yokaiCompanionName(p.nickname,species.name))+'</h3><p class="pet-species">'+escapeHTML(yokaiTypeName(displayName))+(eternal?' <span class="yokai-evolved-tag">✵ ETERNAL</span>':ascendant?' <span class="yokai-evolved-tag">✺ ASCENDANT</span>':evolved?' <span class="yokai-evolved-tag">✦ AWAKENED</span>':'')+'</p><button type="button" class="ghost small yokai-care-shortcut" data-yokai-care-summary="'+escapeHTML(p.id)+'">'+yokaiCareReadyLabel(p.id)+'</button>'+yokaiXpProgressMarkup(p,level)+(eternal?'<p class="yokai-evolution-note">✵ '+escapeHTML(species.fourth_evolution_description||"Your yokai has transcended!")+'</p>':ascendant?'<p class="yokai-evolution-note">✺ '+escapeHTML(species.third_evolution_description||"Your yokai has ascended!")+' Next transcendence: level 90.</p>':evolved?'<p class="yokai-evolution-note">✦ '+escapeHTML(species.evolution_description||"Your yokai has awakened!")+' Next ascension: level 45. Transcendence at level 90.</p>':'<p class="yokai-evolution-note">Next awakening: '+escapeHTML(yokaiTypeName(species.evolved_name||"Awakened form"))+' at level '+Number(species.evolution_level||15)+'. Ascension at level 45, transcendence at level 90.</p>')+'<p class="yokai-evolution-note">As your yokai grows, each awakening unlocks one additional skill.</p>'+petStat("Happiness",p.happiness,"🖤")+petStat("Fullness",p.hunger,"🥩")+petStat("Energy",p.energy,"⚡")+yokaiBondMarkup(p)+yokaiCareSkillsMarkup(p,eternal?4:ascendant?3:evolved?2:1)+yokaiEvolutionReplayMarkup(p)+'<div class="pet-actions" data-yokai-basic-care>'+yokaiCareButtonsMarkup(p)+'</div><p class="pet-footnote">Your yokai never gets sick or loses progress while you are away.</p></article>';
  };
  const petCards=sanctuaryView!=='owned'?'':sortOrder==='rarity'
    ?groupYokaiByRarity(pets).map(([rarity,group])=>group.length?'<section class="yokai-rarity-group"><h3 class="yokai-rarity-heading">'+rarityLabel(rarity)+' <span>('+group.length+')</span></h3><div class="pet-collection">'+group.map(renderPetCard).join("")+'</div></section>':'').join('')
    :'<div class="pet-collection">'+sortOwnedYokai(pets,sortOrder).map(renderPetCard).join("")+'</div>';
  const sortControl=pets.length>1?'<label class="field">Sort by<select data-owned-yokai-sort>'+sortOptions.map(([value,label])=>'<option value="'+value+'"'+(value===sortOrder?' selected':'')+'>'+label+'</option>').join('')+'</select></label>':'';
  const collapsedRarities=new Set();
  if(sanctuaryView==='summon'){
    try{
      const stored=JSON.parse(sessionStorage.getItem('wired:summonCollapsedRarities')||'[]');
      if(Array.isArray(stored))for(const rarity of stored)if(yokaiRarityLevels.includes(rarity))collapsedRarities.add(rarity);
    }catch(e){}
  }
  const shop=sanctuaryView==='summon'?yokaiSummonRarityMarkup(state.petSpecies,p=>{
    const freeCommon=first&&p.rarity==="common";
    return '<article class="pet-adopt-card pet-rarity-'+escapeHTML(p.rarity)+'"><div class="pet-adopt-art yokai-motion yokai-'+escapeHTML(p.slug||"spirit")+'"><img class="yokai-portrait-image" loading="lazy" decoding="async" src="'+yokaiPortraitUrl(p.name,p.slug,false)+'" alt="'+escapeHTML(yokaiTypeName(p.name))+' gothic anime portrait"></div><span class="pet-rarity">'+rarityLabel(p.rarity)+'</span><h3>'+escapeHTML(yokaiTypeName(p.name))+'</h3><p>'+escapeHTML(p.description)+'</p><div class="yokai-personality">☠ '+escapeHTML(p.personality||"A one-of-a-kind spirit.")+'</div><div class="yokai-ability"><b>✧ '+escapeHTML(p.ability_name||"Spirit Bond")+'</b><span>'+escapeHTML(p.ability_description||"A unique yokai gift.")+'</span></div><small class="yokai-evolution-note">Awakens into '+escapeHTML(yokaiTypeName(p.evolved_name||"an elder spirit"))+' at level '+Number(p.evolution_level||5)+'.</small><button class="primary" data-pet-adopt="'+escapeHTML(p.slug)+'"'+(atLimit?' disabled':'')+'>'+(atLimit?"Companion limit reached":freeCommon?"Adopt for free":Number(p.adoption_cost)?"Adopt · "+Number(p.adoption_cost)+" pts":"Adopt for free")+'</button></article>';
  },rarityLabel,collapsedRarities):'';
  const hero='<section class="pet-hero"><div><span class="pet-kicker">WHERE MORTALS DARE NOT TREAD</span><h2>Yokai Hollow <span>☾</span></h2><p>Beyond the veil, unnatural creatures gather. Enter their domain and bind your fate to theirs.</p></div><button type="button" class="pet-hero-count" data-yokai-view="owned" aria-label="My Yokai, '+companionCountLabel+'"><b>'+companionCount+'</b><span>'+ (wiredStaffAccess?'unlimited capacity':'companions') +'</span></button></section>';
  const footer='<p class="pet-kindness">☾ Your yokai companions keep their powers while you’re away. In the hush of the sanctuary, they await your return.</p>';
  const careFilter=pets.length?'<label class="community-joined-toggle"><input type="checkbox" id="yokaiCareReadyOnly" '+(careReadyFilterUserId===state.user.id?'checked':'')+'> Care ready only</label><p id="yokaiCareFilterEmpty" class="hint" role="status" hidden>All care actions are cooling down or in progress.</p>':'';
  const owned='<section class="pet-section"><div class="section-head"><div><h2>My Yokai</h2><p class="hint">Feed their hunger. Sharpen their power. Awaken what lurks within.</p></div>'+sortControl+'</div>'+careFilter+(pets.length?petCards:'<div class="pet-empty"><div>☾</div><h3>No Yokai Bound to You</h3><p>Enter the summoning chamber to adopt your first yokai.</p></div>')+'</section>';
  const summon='<section class="pet-section"><div class="section-head"><div><h2>Summon a Yokai</h2><p class="hint">'+(atLimit?'You can own up to '+YOKAI_OWNERSHIP_LIMIT+' yokai companions. Free a spot before adopting another.':first?'Your first Common yokai is on us.':'Collect new companions with your WIRED points.')+'</p></div></div><div class="pet-adoption-grid">'+shop+'</div></section>';
  const compendiumChoice='<button type="button" class="yokai-sanctuary-choice" data-yokai-view="compendium"><span class="yokai-choice-symbol" aria-hidden="true">☷</span><strong>Search Yokai</strong><span>Browse the compendium and growth stages</span></button>';
  const choices='<div class="yokai-sanctuary-choices"><button type="button" class="yokai-sanctuary-choice" data-yokai-view="owned"><span class="yokai-choice-symbol">☾</span><strong>My Yokai</strong><span>Visit your bonded companions</span><small>'+pets.length+' '+(pets.length===1?'companion':'companions')+'</small></button><button type="button" class="yokai-sanctuary-choice" data-yokai-view="summon"><span class="yokai-choice-symbol">✧</span><strong>Summon a Yokai</strong><span>Explore the yokai awaiting adoption</span><small>Enter the summoning chamber</small></button><button type="button" class="yokai-sanctuary-choice" data-yokai-view="pound"><span class="yokai-choice-symbol" aria-hidden="true">⚿</span><strong>Yokai Pound</strong><span>Adopt or bid on companions listed by members</span></button><button type="button" class="yokai-sanctuary-choice" data-yokai-view="duels"><span class="yokai-choice-symbol" aria-hidden="true">⚔</span><strong>Duel Arena</strong><span>Challenge members or battle Yokai bots</span></button>'+compendiumChoice+'<button type="button" class="yokai-sanctuary-choice" data-yokai-view="expeditions"><span class="yokai-choice-symbol" aria-hidden="true">✦</span><strong>Expeditions</strong><span>Send a companion out to earn XP and points</span></button></div>';
  const back='<button type="button" class="ghost yokai-sanctuary-back" data-yokai-view="home">← Back to Yokai Hollow</button>';
  const listingDuration = '<label class="field">Listing duration<select name="hours"><option value="1">1 hour</option><option value="6">6 hours</option><option value="12">12 hours</option><option value="24" selected>1 day</option><option value="72">3 days</option><option value="168">7 days</option></select></label>';
  const poundHeader = `<h2>Yokai Pound</h2>
    <nav class="yokai-pound-nav" aria-label="Yokai Pound">
      <button type="button" class="${sanctuaryView === 'pound' ? 'primary' : 'ghost'}" data-yokai-view="pound" aria-current="${sanctuaryView === 'pound' ? 'page' : 'false'}">Adoptions</button>
      <button type="button" class="${sanctuaryView === 'exchange' ? 'primary' : 'ghost'}" data-yokai-view="exchange" aria-current="${sanctuaryView === 'exchange' ? 'page' : 'false'}">Adoption Exchanges</button>
    </nav>`;
  const exchange = `<section class="pet-section yokai-pound yokai-exchanges">${poundHeader}
    <p class="hint">Trade companions directly. When another member chooses a companion that meets your request, both companions move to their new homes. No points are charged.</p>
    ${pets.length ? `<form class="card" data-list-exchange><h3>List an Adoption Exchange</h3>
      ${yokaiCompanionPicker(pets,{name:'pet',label:'Companion to exchange',selected:listingCompanion.id,showLevel:true})}
      <label class="field">Requested yokai type<select name="species"><option value="">Any type</option>
      ${(state.petSpecies || []).map(species => '<option value="' + escapeHTML(species.id) + '" data-rarity="' + escapeHTML(species.rarity) + '">' + escapeHTML(yokaiTypeName(species.name)) + '</option>').join('')}</select></label>
      <label class="field">Requested rarity<select name="rarity"><option value="">Any rarity</option>
      ${yokaiRarityLevels.map(rarity => '<option value="' + rarity + '">' + rarityLabel(rarity) + '</option>').join('')}</select></label>
      <label class="field">Minimum level<input name="level" type="number" min="1" max="99" value="1" required></label>
      ${listingDuration}<button class="primary">List exchange</button>
    </form>` : ''}
    <h3>Open Adoption Exchanges</h3><p role="status">Loading exchanges…</p>
    <div class="yokai-pound-listings" tabindex="0" role="region" aria-label="Adoption exchanges"></div>
    <button type="button" class="ghost" data-exchange-more hidden>Load more exchanges</button>
  </section>`;
  const pound = `<section class="pet-section yokai-pound">${poundHeader}
    <p class="hint">Help your companion find a new home. You can offer a free adoption or set up a timed adoption with offers in points. When time runs out, the highest offer is accepted if it meets your minimum and the adopter is eligible. Points are charged when the adoption is complete. If no offer meets your minimum, your companion stays with you.</p>
    ${pets.length ? '<form class="card" data-pound-list><h3>Find a New Home for Your Companion</h3>'+yokaiCompanionPicker(pets,{name:'pet',label:'Companion',selected:listingCompanion.id,showLevel:true})+'<label class="field">Opening bid in points (0 for free adoption)<input name="points" type="number" min="0" max="10000000" value="0" required></label><label class="field">Minimum accepted winning bid in points (optional)<input name="reserve" type="number" min="1" max="10000000" placeholder="Use opening bid"></label>'+listingDuration+'<button class="primary">Put up for adoption</button></form>' : ''}
    <h3>Companions Looking for a Home</h3><p role="status">Loading listings…</p>
    <div class="yokai-pound-listings" tabindex="0" role="region" aria-label="Yokai Pound listings"></div>
    <button type="button" class="ghost" data-pound-more hidden>Load more listings</button>
  </section>`;
  const arena = `<section class="pet-section" data-duel-arena><h2>Duel Arena</h2>
    <p>Welcome to the Duel Arena! Battle a Yokai bot or challenge another member. Open Duel Rules for details on limits, rewards, and moves.</p>
    <div data-duel-music-controls style="display:none">
    <audio data-duel-music-player style="display:none!important" aria-label="Duel music" loop preload="none" hidden></audio>
    <p class="hint" data-duel-music-status role="status"></p></div>
    <details class="card">
      <summary><strong>Duel Rules</strong></summary>
      <ul>
        <li><strong>Daily limits</strong> · ${wiredStaffAccess
          ? 'Your WIRED staff role has unlimited daily bot and member duels. Regular member limits still apply to your opponents.'
          : 'Start up to 5 bot duels and play up to 5 accepted member duels per day. Limits reset at midnight UTC. Draws and forfeits still count.'}</li>
        <li><strong>Knockout wins</strong> · Member duels award 20 base XP and 10 points. Bot duels award 10 base XP and 5 points. Add or subtract 2 base XP per rarity tier the bot is above or below your Yokai (0–20 base XP total).</li>
        <li><strong>Knockout losses</strong> · Earn 25% of the applicable base victory XP and points, rounded to whole numbers. A member duel loss awards 5 base XP and 3 points. A loss against a bot of the same rarity awards 3 base XP and 1 point.</li>
        <li><strong>Draws</strong> · A double knockout or reaching the round limit without a winner earns half the usual win reward. Each member gets 10 base XP and 5 points in a member duel. Against a bot, you get half the rarity-adjusted base XP and 2 points.</li>
        <li><strong>XP and rewards</strong> · Your Yokai’s rarity bonus applies to wins, draws, and knockout losses. XP goes to the companion that fought if you still own it. Forfeits earn nothing.</li>
        <li><strong>Turn timer</strong> · You have 45 seconds to choose a move. If you run out of time, you skip your move and the opponent’s move resolves. If neither member chooses a move, the next round starts without damage.</li>
        <li><strong>Moves</strong> · Skills 1–4 take 1–4 rounds to recharge, respectively. You can use any ready move while they recharge. Guard blocks all damage for one round and can’t be used twice in a row.</li>
      </ul>
    </details>
    ${yokaiChallengeMarkup(pets, state.petSpecies)}
    ${yokaiChallengeMarkup(pets, state.petSpecies, true)}
    <section class="card" data-ranked-duels><h3>Ranked Duels</h3>
     <p>Match with the same rarity at battle level 15. Completed matches with moves from both players count toward the monthly UTC leaderboard. Wins earn 3 rank points and draws earn 1.</p>
     <form>${yokaiCompanionPicker(pets,{name:'pet',label:'Ranked companion',showRarity:true})}<button type="submit" class="primary" disabled>Join ranked queue</button> <button type="button" class="ghost" data-ranked-leave hidden>Leave queue</button></form>
     <p role="status" class="hint"></p>
     <details data-ranked-board><summary>Ranked Leaderboard</summary><div data-ranked-scores></div></details>
    </section>
    <details class="card" data-yokai-spectators><summary><strong>Watch Live Duels</strong></summary><div data-spectator-content></div></details>
    <h3>Current Matches</h3><p data-duel-status role="status">Loading duels…</p><div data-duel-list></div>
    <details class="card"><summary><strong>Battle History</strong></summary>
      <label class="field">Match type<select data-duel-history-filter><option value="all">All matches</option><option value="bot">Bot duels</option><option value="member">Member duels</option></select></label>
      <p class="hint" role="status" data-duel-history-status>Loading past matches…</p><div data-duel-history></div></details></section>`;
  v.innerHTML=hero+(sanctuaryView==='owned'?back+owned:sanctuaryView==='summon'?back+summon:sanctuaryView==='pound'?back+pound:sanctuaryView==='exchange'?back+exchange:sanctuaryView==='duels'?back+arena:sanctuaryView==='compendium'?back+yokaiCompendiumMarkup(state.petSpecies):sanctuaryView==='expeditions'?back+'<section class="pet-section" data-yokai-expeditions><h2>Yokai Expeditions</h2><p>Start one expedition per UTC day. Return to claim XP and points when your companion is back.</p><p role="status" class="hint"></p><div data-expedition-body></div></section>':choices)+footer;
  if(sanctuaryView==='summon'){
    v.querySelectorAll('[data-summon-rarity]').forEach(group=>group.addEventListener('toggle',()=>{
      if(!group.isConnected)return;
      const rarity=group.dataset.summonRarity;
      if(group.open)collapsedRarities.delete(rarity);
      else collapsedRarities.add(rarity);
      try{sessionStorage.setItem('wired:summonCollapsedRarities',JSON.stringify([...collapsedRarities]));}catch(e){}
    }));
  }
  v.querySelector('[data-owned-yokai-sort]')?.addEventListener('change',event=>{
    const nextOrder=event.currentTarget.value;
    if(!sortOptions.some(([value])=>value===nextOrder))return;
    try{localStorage.setItem(sortKey,nextOrder);}catch{}
    renderPetParadise(nextOrder);
    v.querySelector('[data-owned-yokai-sort]')?.focus({preventScroll:true});
  });
  if (sanctuaryView === 'expeditions') bindYokaiExpeditions(v.querySelector('[data-yokai-expeditions]'),pets);
  if (sanctuaryView === 'compendium') bindYokaiCompendium(v.querySelector('[data-yokai-compendium]'));
  if (sanctuaryView === 'duels') bindYokaiDuelArena(v.querySelector('[data-duel-arena]'));
  if (sanctuaryView === 'pound') void renderYokaiPound(v.querySelector('.yokai-pound'));
  if (sanctuaryView === 'exchange') void renderYokaiAdoptionExchanges(v.querySelector('.yokai-exchanges'));
  v.querySelectorAll('[data-yokai-view]').forEach(button=>button.addEventListener('click',()=>{
    showYokaiSanctuaryView(button.dataset.yokaiView,button.dataset.listingCompanion||null);
  }));
  v.querySelectorAll('.yokai-card-menu').forEach(menu=>{
    const trigger=menu.querySelector('summary');
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&menu.open){
        event.preventDefault();
        menu.open=false;
        trigger.focus();
      }
    });
    menu.querySelectorAll('[data-pet-rename],[data-pet-bond],[data-pet-release]').forEach(button=>{
      button.addEventListener('click',()=>{
        menu.open=false;
        trigger.focus();
      });
    });
  });
  v.querySelectorAll('[data-pet-bond]').forEach(button=>button.addEventListener('click',()=>{
    void changeYokaiProfileBond(button.dataset.petBond,button.dataset.removeBond==='true');
  }));

  v.querySelectorAll("[data-duel-invites]").forEach(input=>input.addEventListener("change",async()=>{const pet=pets.find(p=>String(p.id)===input.dataset.duelInvites);if(!pet||!state.user)return;const previous=Boolean(pet.allow_duel_invites),next=input.checked;input.disabled=true;try{const {data,error}=await sb.from("user_pets").update({allow_duel_invites:next}).eq("id",pet.id).eq("owner_id",state.user.id).select("id,allow_duel_invites").single();if(error)throw error;pet.allow_duel_invites=data.allow_duel_invites;input.checked=data.allow_duel_invites;toast("Duel invitation preference saved.");}catch(error){input.checked=previous;toast(errorText(error));}finally{input.disabled=false;}}));
  v.querySelectorAll("[data-pet-adopt]").forEach(b=>b.addEventListener("click",()=>adoptPet(b.dataset.petAdopt)));
  $('yokaiCareReadyOnly')?.addEventListener('change',event=>{
    careReadyFilterUserId=event.target.checked?state.user.id:null;
    updateYokaiCareFilter();
  });
  updateYokaiCareFilter();
  v.querySelectorAll('[data-yokai-care-summary]').forEach(button=>button.addEventListener('click',()=>{
    const controls=button.closest('[data-owned-yokai]')?.querySelector('[data-yokai-basic-care]');
    controls?.scrollIntoView({block:'center'});
    controls?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }));
  v.querySelectorAll("[data-pet-care]").forEach(b=>b.addEventListener("click",()=>careForPet(b.dataset.petCare,b.dataset.action)));
  v.querySelectorAll('[data-evolution-replay]').forEach(button=>button.addEventListener('click',()=>{
    const pet = pets.find(p => p.id === button.closest('[data-owned-yokai]')?.dataset.ownedYokai);
    if (pet) showYokaiEvolution(pet, Number(button.dataset.evolutionReplay));
  }));
  if (sanctuaryView === 'owned') void showPendingYokaiEvolution();
  v.querySelectorAll('[data-yokai-care-skills]').forEach(section=>{
    const pet = pets.find(pet => String(pet.id) === section.dataset.yokaiCareSkills);
    if (pet) bindYokaiCareSkills(section, pet);
  });
  v.querySelectorAll("[data-pet-rename]").forEach(b=>b.addEventListener("click",()=>renameOwnedYokai(b.dataset.petRename)));
  v.querySelectorAll("[data-pet-release]").forEach(b=>b.addEventListener("click",()=>releasePet(b.dataset.petRelease,b)));
}
async function renderBugReports(){
 const v=$("view");if(!v)return;
 if(!wiredStaffAccess){nav("home");return;}
 if(!state.user){v.innerHTML='<section class="card"><h2>Report a Bug</h2><p>Log in to submit and track issues with WIRED.</p></section>';return;}
 v.innerHTML='<section class="bug-report-page"><h2>Report a Bug</h2><p class="hint">Found something broken? Tell us what happened so we can investigate.</p><form id="wiredBugForm" class="bug-report-form"><label class="field">Area<select name="category" required><option value="Profiles">Profiles</option><option value="Yokai">Yokai</option><option value="Communities">Communities</option><option value="Chats">Chats</option><option value="Store">Store</option><option value="Notifications">Notifications</option><option value="Other">Other</option></select></label><label class="field">Short summary<input name="title" required minlength="3" maxlength="140" placeholder="What is not working?"></label><label class="field">Describe the problem<textarea name="description" required minlength="10" maxlength="4000" rows="5" placeholder="What happened? What did you expect?"></textarea></label><label class="field">Steps to reproduce (optional)<textarea name="steps" maxlength="2000" rows="3" placeholder="1. Open… 2. Tap… 3. Error appears…"></textarea></label><button type="submit" class="primary">Submit bug report</button><p id="wiredBugFeedback" role="status"></p></form><h3>My Bug Reports</h3><div id="wiredBugHistory" class="bug-report-history"><p class="hint">Loading reports…</p></div></section>';
 const form=$("wiredBugForm");
 form.addEventListener("submit",async e=>{
  e.preventDefault();const button=form.querySelector('[type="submit"]');if(button.disabled||!state.user||!wiredStaffAccess)return;
  button.disabled=true;button.textContent="Submitting…";
  const data=new FormData(form), feedback=$("wiredBugFeedback");
  try{
   const {error}=await sb.from("bug_reports").insert({reporter_id:state.user.id,category:String(data.get("category")),title:String(data.get("title")).trim(),description:String(data.get("description")).trim(),steps_to_reproduce:String(data.get("steps")).trim(),page:"global"});
   if(error)throw error;
   form.reset();if(feedback)feedback.textContent="Bug report submitted. Thank you!";
   if(form.isConnected)await loadBugHistory();
  }catch(error){if(feedback)feedback.textContent=errorText(error);}
  finally{button.disabled=false;button.textContent="Submit bug report";}
 });
 await loadBugHistory();
}
async function loadBugHistory(page=0){
 const host=$("wiredBugHistory");if(!host||!state.user)return;
 const uid=state.user.id;
 const request=Symbol();
 host.historyRequest=request;
 const isCurrent=()=>host.historyRequest===request&&host.isConnected&&state.user?.id===uid;
 let data;
 try{
  const result=await sb.from("bug_reports").select("id,title,category,status,created_at,fix_attempted_at,reporter_verified_at").eq("reporter_id",uid).order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*30,page*30+30);
  if(result.error)throw result.error;
  data=result.data;
 }catch(error){
  if(!isCurrent())return;
  const message="Could not load reports: "+errorText(error);
  if(host.querySelector('[data-history-pagination]')){
   toast(message);
   return false;
  }
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent=message;
  const retry=document.createElement('button');
  retry.type='button';retry.className='ghost';retry.textContent='Retry';
  retry.onclick=()=>{retry.disabled=true;void loadBugHistory(page);};
  host.replaceChildren(status,retry);
  return false;
 }
 if(!isCurrent())return;
 const more=(data||[]).length>30;
 if(more)data.pop();
 host.innerHTML=(data||[]).length?data.map(r=>{
  const pending=r.status==='investigating'&&r.fix_attempted_at;
  return '<article class="bug-report-entry"><strong>'+escapeHTML(r.title)+'</strong><span>'+escapeHTML(r.category)+' · '+escapeHTML(pending?'Awaiting your verification':r.status)+' · '+escapeHTML(new Date(r.created_at).toLocaleDateString())+'</span>'+(pending?'<p class="hint">Test the fix first, then tell us whether it worked.</p><div><button class="primary" data-bug-verify="'+escapeHTML(r.id)+'" data-result="resolved">✓ Issue resolved</button> <button class="ghost" data-bug-verify="'+escapeHTML(r.id)+'" data-result="open">✗ Issue persists</button></div>':'')+'</article>';
 }).join(''):'<p class="hint">No bug reports submitted yet.</p>';
 host.querySelectorAll('[data-bug-verify]').forEach(button=>button.addEventListener('click',async()=>{
  if(state.user?.id!==uid)return;
  const status=button.dataset.result;
  button.disabled=true;
  try{
   const {data:updated,error}=await sb.from('bug_reports').update({status,reporter_verified_at:new Date().toISOString()}).eq('id',button.dataset.bugVerify).eq('reporter_id',uid).eq('status','investigating').select('id').single();
   if(error||!updated)throw error||new Error('Verification not saved');
   toast(status==='resolved'?'Thank you for confirming the fix!':'Report reopened for investigation.');
   await loadBugHistory();
  }catch(e){button.disabled=false;toast(errorText(e));}
 }));
 const controls=document.createElement('div');controls.className='section-head';controls.dataset.historyPagination='';
 const previous=document.createElement('button');previous.type='button';previous.className='ghost';previous.textContent='← Previous';previous.disabled=page===0;
 const next=document.createElement('button');next.type='button';next.className='ghost';next.textContent='Next →';next.disabled=!more;
 const label=document.createElement('span');label.textContent='Page '+(page+1);
 async function move(target){
  previous.disabled=next.disabled=true;
  try{await loadBugHistory(target);}
  finally{
   previous.disabled=page===0;
   next.disabled=!more;
  }
 }
 previous.onclick=()=>move(page-1);next.onclick=()=>move(page+1);
 controls.append(previous,label,next);host.append(controls);
}
function renderFeatureVoting(view){
 if(!state.user){nav("home");return;}
 const userId=state.user.id;
 view.innerHTML='<section class="bug-report-page"><h2>Feature Voting</h2><label class="field">Sort requests<select data-feature-sort><option value="top">Most Voted</option><option value="new">Newest</option></select></label><p class="hint" role="status"></p><div class="bug-report-history" data-feature-ballots></div></section>';
 const host=view.querySelector("[data-feature-ballots]");
 const status=host.previousElementSibling;
 const sort=view.querySelector("[data-feature-sort]");
 const pageSize=30;
 let generation=0;
 let voting=false;
 const current=()=>host.isConnected&&state.user?.id===userId;
 async function load(offset=0,focusId){
  const request=++generation;
  status.textContent="Loading requests…";
  try{
   const {data,error}=await sb.rpc("list_feature_request_ballots",{p_most_voted:sort.value==="top",p_offset:offset});
   if(error)throw error;
   if(!current()||request!==generation)return;
   if(!data.length&&offset)return load(offset-pageSize);
   status.textContent=data.length?"":"No feature requests are open for voting yet.";
   host.replaceChildren();
   for(const row of data.slice(0,pageSize)){
    const card=document.createElement("article");
    card.className="bug-report-entry";
    const title=document.createElement("strong");
    title.textContent=row.public_title;
    const vote=document.createElement("button");
    vote.type="button";
    vote.className="ghost";
    vote.setAttribute("aria-pressed",String(row.voted));
    vote.textContent=(row.voted?"Remove vote":"Upvote")+" · "+Number(row.vote_count).toLocaleString();
    vote.onclick=async()=>{
     if(voting||request!==generation)return;
     voting=true;
     vote.disabled=true;
     sort.disabled=true;
     try{
      const votes=sb.from("feature_request_votes");
      const {error}=row.voted?await votes.delete().eq("request_id",row.request_id).eq("voter_id",userId)
       :await votes.insert({request_id:row.request_id});
      if(error&&!(error.code==="23505"&&!row.voted))throw error;
      if(current()&&request===generation)await load(offset,row.request_id);
     }catch(error){if(current())status.textContent=errorText(error);}
     finally{voting=false;vote.disabled=false;sort.disabled=false;}
    };
    card.append(title,vote);
    host.append(card);
    if(focusId===row.request_id)vote.focus();
   }
   const actions=document.createElement("div");
   actions.className="card-actions";
   function addPage(label,target){
    const button=document.createElement("button");
    button.className="ghost";
    button.type="button";
    button.textContent=label;
    button.onclick=()=>{if(!voting)void load(target);};
    actions.append(button);
   }
   if(offset)addPage("Previous",offset-pageSize);
   if(data.length>pageSize)addPage("Next",offset+pageSize);
   if(actions.childElementCount)host.append(actions);
  }catch(error){if(current()&&request===generation)status.textContent=errorText(error);}
 }
 sort.onchange=()=>void load();
 void load();
}

async function renderFeatureRequests(){
 const v=$("view");if(!v)return;
 if(!wiredStaffAccess){nav("home");return;}
 v.innerHTML='<section class="bug-report-page"><h2>❗ Add Features ❗</h2><p class="hint">Suggest new features, improvements, or updates for WIRED. Requests are visible only to global owners and administrators.</p><form id="wiredFeatureForm" class="bug-report-form"><label class="field">Request type<select name="request_type" required><option value="new_feature">New feature</option><option value="improvement">Improve existing feature</option><option value="update">App update</option></select></label><label class="field">Feature or update title<input name="title" required minlength="3" maxlength="140" placeholder="What should be added or changed?"></label><label class="field">Details<textarea name="description" required minlength="10" maxlength="4000" rows="5" placeholder="Describe how it should work and why it would help."></textarea></label><label class="field">Priority<select name="priority"><option value="normal">Normal</option><option value="low">Low</option><option value="high">High</option></select></label><button class="primary" type="submit">Submit feature request</button><p id="wiredFeatureFeedback" role="status"></p></form><h3>Staff Feature Requests</h3><div id="wiredFeatureHistory" class="bug-report-history"><p class="hint">Loading requests…</p></div></section>';
 const form=$("wiredFeatureForm");
 form.addEventListener("submit",async e=>{
  e.preventDefault();const button=form.querySelector('[type="submit"]');if(button.disabled||!state.user||!wiredStaffAccess)return;
  button.disabled=true;button.textContent="Submitting…";
  const data=new FormData(form), feedback=$("wiredFeatureFeedback");
  try{
   const {error}=await sb.from("feature_requests").insert({requester_id:state.user.id,request_type:String(data.get("request_type")),title:String(data.get("title")).trim(),description:String(data.get("description")).trim(),priority:String(data.get("priority"))});
   if(error)throw error;
   form.reset();if(feedback)feedback.textContent="Feature request submitted.";
   if(form.isConnected)await loadFeatureRequests();
  }catch(error){if(feedback)feedback.textContent=errorText(error);}
  finally{button.disabled=false;button.textContent="Submit feature request";}
 });
 await loadFeatureRequests();
}
async function loadFeatureRequests(page=0){
 const host=$("wiredFeatureHistory");if(!host||!state.user||!wiredStaffAccess)return;
 const uid=state.user.id;
 const request=Symbol();
 host.historyRequest=request;
 const isCurrent=()=>host.historyRequest===request&&host.isConnected&&state.user?.id===uid&&wiredStaffAccess;
 let data;
 try{
  const result=await sb.from("feature_requests").select("id,title,request_type,priority,status,created_at,feature_request_ballots(published,public_title)").order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*50,page*50+50);
  if(result.error)throw result.error;
  data=result.data;
 }catch(error){
  if(!isCurrent())return;
  const message="Could not load requests: "+errorText(error);
  if(host.querySelector('[data-history-pagination]')){
   toast(message);
   return false;
  }
  const status=document.createElement('p');
  status.setAttribute('role','status');
  status.textContent=message;
  const retry=document.createElement('button');
  retry.type='button';retry.className='ghost';retry.textContent='Retry';
  retry.onclick=()=>{retry.disabled=true;void loadFeatureRequests(page);};
  host.replaceChildren(status,retry);
  return false;
 }
 if(!isCurrent())return;
 const more=(data||[]).length>50;
 if(more)data.pop();
 host.innerHTML=(data||[]).length?data.map(r=>'<article class="bug-report-entry"><strong>'+escapeHTML(r.title)+'</strong><span>'+escapeHTML(r.request_type.replaceAll("_"," "))+' · '+escapeHTML(r.priority)+' priority · '+escapeHTML(r.status)+' · '+escapeHTML(new Date(r.created_at).toLocaleDateString())+'</span><button type="button" class="ghost" data-publish-feature="'+escapeHTML(r.id)+'">'+
  (r.feature_request_ballots?.published?'Unpublish from voting':'Publish for voting')+'</button></article>').join(''):'<p class="hint">No feature requests submitted yet.</p>';
 host.querySelectorAll("[data-publish-feature]").forEach(button=>button.onclick=async()=>{
  const row=data.find(item=>item.id===button.dataset.publishFeature);
  if(!row||button.disabled||!isCurrent())return;
  button.disabled=true;
  try{
   const existing=row.feature_request_ballots;
   if(existing?.published){
    if(!await wiredDialog("Remove this request from member voting? Existing votes will be kept.",{danger:false}))return;
    if(!isCurrent())return;
    const {error}=await sb.from("feature_request_ballots").update({published:false}).eq("request_id",row.id);
    if(error)throw error;
   }else{
    const title=await wiredDialog("Enter a member-facing title. Only this title will be shared on the voting list.",{input:true,maxLength:140,danger:false,defaultValue:existing?.public_title||""});
    if(title===null||!isCurrent())return;
    const public_title=title.trim();
    if(public_title.length<3){toast("Enter a title of at least 3 characters.");return;}
    const ballots=sb.from("feature_request_ballots");
    const {error}=existing?await ballots.update({public_title,published:true}).eq("request_id",row.id)
     :await ballots.insert({request_id:row.id,public_title});
    if(error)throw error;
   }
   if(isCurrent())await loadFeatureRequests(page);
  }catch(error){if(isCurrent())toast(errorText(error));}
  finally{button.disabled=false;}
 });
 const controls=document.createElement('div');controls.className='section-head';controls.dataset.historyPagination='';
 const previous=document.createElement('button');previous.type='button';previous.className='ghost';previous.textContent='← Previous';previous.disabled=page===0;
 const next=document.createElement('button');next.type='button';next.className='ghost';next.textContent='Next →';next.disabled=!more;
 const label=document.createElement('span');label.textContent='Page '+(page+1);
 async function move(target){
  previous.disabled=next.disabled=true;
  try{await loadFeatureRequests(target);}
  finally{
   previous.disabled=page===0;
   next.disabled=!more;
  }
 }
 previous.onclick=()=>move(page-1);next.onclick=()=>move(page+1);
 controls.append(previous,label,next);host.append(controls);
}
const GLOBAL_CHAT_PAGE_SIZE=20;
const GLOBAL_CHAT_LIST_STORAGE='wired:globalChatListLimits';
let globalChatListView={userId:null,limits:{}};

function restoreGlobalChatListView(userId){
 const limits={};
 if(userId){
  try{
   const saved=JSON.parse(sessionStorage.getItem(GLOBAL_CHAT_LIST_STORAGE)||'null');
   if(saved?.userId===userId){
    for(const list of ['all','global','communities','all-unread','global-unread','communities-unread']){
     const limit=saved.limits?.[list];
     if(Number.isSafeInteger(limit)&&limit>GLOBAL_CHAT_PAGE_SIZE&&limit%GLOBAL_CHAT_PAGE_SIZE===0)limits[list]=limit;
    }
   }
  }catch{}
 }
 return {userId,limits};
}

function globalChatListMarkup(list,items,empty,renderCards){
 const userId=state.user?.id;
 if(globalChatListView.userId!==userId)globalChatListView=restoreGlobalChatListView(userId);
 const limit=globalChatListView.limits[list]||GLOBAL_CHAT_PAGE_SIZE;
 return `<div class="grid" data-global-chat-list="${list}">${renderCards(items.slice(0,limit))||empty}</div>`+
  (items.length>limit?`<button type="button" class="ghost small" data-more-global-chats="${list}">Load more conversations</button>`:'');
}

let chatFolders={userId:null,folders:[],assignments:new Map()};
let chatFolderSelection='';
let chatFolderLoading=null;
async function loadChatFolders(){
 const userId=state.user?.id;
 if(!userId)return;
 const request={userId};
 chatFolderLoading=request;
 try{
  const [folders,assignments]=await Promise.all([
   sb.from('chat_folders').select('id,name').order('name'),
   sb.from('chat_folder_threads').select('thread_id,folder_id')
  ]);
  if(chatFolderLoading!==request||state.user?.id!==userId)return;
  if(folders.error||assignments.error)throw folders.error||assignments.error;
  if(chatFolders.userId!==userId)chatFolderSelection='';
  chatFolders={userId,folders:folders.data,assignments:new Map(assignments.data.map(row=>[row.thread_id,row.folder_id]))};
  if(!chatFolders.folders.some(folder=>folder.id===chatFolderSelection))chatFolderSelection='';
  if(state.page==='chats'&&!state.activeThread)render();
 }catch(error){
  if(state.user?.id===userId)toast(errorText(error));
 }finally{if(chatFolderLoading===request)chatFolderLoading=null;}
}
function chatFolderOptions(selected){
 return chatFolders.folders.map(folder=>'<option value="'+escapeHTML(folder.id)+'" '+(selected===folder.id?'selected':'')+'>'+escapeHTML(folder.name)+'</option>').join('');
}
async function manageChatFolder(action){
 const userId=state.user?.id;
 const folder=chatFolders.folders.find(item=>item.id===chatFolderSelection);
 if(!userId||chatFolders.userId!==userId||(action!=='create'&&!folder))return;
 const choice=action==='delete'?await wiredDialog('Delete this folder? Its conversations will remain in All Chats.'):
  await wiredDialog(action==='create'?'New chat folder name':'Rename chat folder',{input:true,multiline:true,maxLength:40,defaultValue:action==='rename'?folder.name:''});
 if(choice==null||choice===false||state.user?.id!==userId)return;
 const name=typeof choice==='string'?choice.trim():'';
 if(action!=='delete'&&(!name||name.length>40)){toast('Enter a folder name of 1–40 characters.');return;}
 try{
  const table=sb.from('chat_folders');
  const {error}=action==='delete'?await table.delete().eq('id',folder.id):
   action==='rename'?await table.update({name}).eq('id',folder.id):await table.insert({name});
  if(error)throw error;
  if(state.user?.id===userId)await loadChatFolders();
 }catch(error){toast(error.code==='23505'?'You already have a folder with that name.':errorText(error));}
}
async function assignChatFolder(control){
 const userId=state.user?.id,threadId=control.dataset.chatFolderThread,next=control.value;
 if(!userId||chatFolders.userId!==userId)return;
 const previous=chatFolders.assignments.get(threadId);
 control.disabled=true;
 try{
  const table=sb.from('chat_folder_threads');
  const {error}=!next?await table.delete().eq('thread_id',threadId).eq('owner_id',userId):
   previous?await table.update({folder_id:next}).eq('thread_id',threadId).eq('owner_id',userId):
   await table.insert({thread_id:threadId,folder_id:next});
  if(error)throw error;
  if(state.user?.id===userId)await loadChatFolders();
 }catch(error){control.value=previous||'';toast(errorText(error));}
 finally{control.disabled=false;}
}
function unreadOnlyInbox(){
 try{return Boolean(state.user?.id&&sessionStorage.getItem('wired:unreadInbox:'+state.user.id)==='1');}
 catch{return unreadOnlyInboxFallback===state.user?.id;}
}
let unreadOnlyInboxFallback=null;
let inboxCommunitySelection={userId:null,id:''};
function inboxSelectedCommunity(){
 if(inboxCommunitySelection.userId!==state.user?.id)return null;
 return state.communities.find(community=>community.id===inboxCommunitySelection.id&&directoryCommunityIsJoined(community,state.user?.id))||null;
}
function inboxScopeMarkup(mode,selection){
 const joined=homeCommunityOrder(state.communities.filter(community=>directoryCommunityIsJoined(community,state.user?.id)),state.user?.id);
 const scopeButton=(id,label,selected,image,icon)=>'<button type="button" class="ghost inbox-scope-button" data-inbox-scope="'+escapeHTML(id)+
  '" aria-label="'+escapeHTML(label)+'" title="'+escapeHTML(label)+'" aria-pressed="'+selected+'">'+
  '<span class="inbox-scope-icon" aria-hidden="true">'+(image?'<img src="'+escapeHTML(image)+'" alt="" loading="lazy">':escapeHTML(icon))+'</span>'+
  '<span class="inbox-scope-label">'+escapeHTML(label)+'</span><span class="inbox-unread inbox-scope-badge" hidden></span></button>';
 return '<nav class="inbox-scope-rail" aria-label="Chat inboxes">'+scopeButton('all','All',mode==='all',null,'≡')+
  scopeButton('global','Global',mode==='global',null,'◎')+
  scopeButton('communities','Communities',mode==='communities'&&!selection,null,'▦')+
  joined.map(community=>scopeButton(community.id,community.name,selection?.id===community.id,
   community.icon_url||community.cover_url,Array.from(community.name||'W')[0])).join('')+'</nav>';
}
function updateInboxScopeBadges(){
 const totals=new Map([['all',0],['global',0],['communities',0]]);
 for(const thread of state.threads){
  const count=inboxThreadUnread(thread),community=thread.community_id||thread.communityId;
  totals.set('all',totals.get('all')+count);
  const scope=isGlobalThread(thread)?'global':'communities';
  totals.set(scope,totals.get(scope)+count);
  if(community)totals.set(community,(totals.get(community)||0)+count);
 }
 $('view')?.querySelectorAll('[data-inbox-scope]').forEach(button=>{
  const count=totals.get(button.dataset.inboxScope)||0;
  const badge=button.querySelector('.inbox-scope-badge');
  badge.hidden=!count;
  badge.textContent=count>99?'99+':String(count);
  const label=button.title;
  button.setAttribute('aria-label',count?label+', '+count+' unread messages':label);
 });
}
function inboxPendingRequests(){
 const pages=notificationPages?.userId===state.user?.id?notificationPages:null;
 return (pages?.global.rows||[]).filter(row=>row.notification_type==='global_chat_request'&&row.request_status==='pending');
}
async function openInboxRequests(){
 const userId=state.user?.id;
 if(!userId)return;
 const dialog=openProfileReportDialog('Chat requests','<div data-inbox-request-list aria-live="polite"></div>');
 const list=dialog.querySelector('[data-inbox-request-list]');
 const current=()=>dialog.open&&state.user?.id===userId&&state.page==='chats'&&!state.activeThread;
 async function refresh(){
  list.textContent='Loading chat requests…';
  try{
   const {data,error}=await sb.from('global_notifications').select('id,thread_id,actor_id,community_id,created_at')
    .eq('recipient_id',userId).eq('notification_type','global_chat_request').eq('request_status','pending')
    .order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
   if(error)throw error;
   const rows=await enrichNotifications(data||[]);
   if(!current())return;
   list.innerHTML=rows.map(row=>'<article class="inbox-request-item"><strong>'+escapeHTML(row.actor.username)+'</strong><small>'+
    escapeHTML(row.community_id?row.communityName:'Global chat')+'</small><div class="chat-request-actions">'+
    ['accepted','declined'].map(status=>'<button type="button" class="'+(status==='accepted'?'primary':'ghost')+'" data-inbox-request="'+
     escapeHTML(row.id)+'" data-thread="'+escapeHTML(row.thread_id)+'" data-status="'+status+'">'+(status==='accepted'?'Accept':'Decline')+'</button>').join('')+
    '</div></article>').join('')||'<p class="hint">No pending chat requests.</p>';
   if(rows.length===50)list.insertAdjacentHTML('beforeend','<p class="hint">Showing the 50 newest requests.</p>');
  }catch(error){
   if(current())list.innerHTML='<p class="hint">Could not load requests. <button type="button" class="ghost" data-retry-inbox-requests>Retry</button></p>';
  }
 }
 list.addEventListener('click',async event=>{
  if(!current())return;
  if(event.target.closest('[data-retry-inbox-requests]')){await refresh();return;}
  const button=event.target.closest('[data-inbox-request]');
  if(!button||button.disabled)return;
  const actions=[...button.closest('.chat-request-actions').querySelectorAll('button')];
  actions.forEach(action=>{action.disabled=true;});
  const {inboxRequest,thread,status}=button.dataset;
  const saved=await respondToGlobalChatRequest(inboxRequest,thread,status,button);
  if(!dialog.open)return;
  if(!current()){dialog.close();return;}
  if(saved){
   redrawInboxPreservingSearch();
   await refresh();
  }else actions.forEach(action=>{action.disabled=false;});
 });
 await refresh();
}
function inboxFilterMatches(thread,mode,folder,unreadOnly,communityId=inboxSelectedCommunity()?.id){
 const global=isGlobalThread(thread);
 if(thread.direct_archived&&!thread.last_body)return false;
 if((mode==='global'&&!global)||(mode==='communities'&&global))return false;
 if(mode==='communities'&&communityId&&(thread.community_id||thread.communityId)!==communityId)return false;
 if(folder&&mode!=='communities'&&chatFolders.assignments.get(thread.id)!==folder)return false;
 return !unreadOnly||inboxThreadUnread(thread)>0;
}
function redrawInboxPreservingSearch(){
 const view=$('view');
 const input=view.querySelector('[data-global-chat-search]');
 const search=input?.value||'';
 const focused=document.activeElement===input;
 const selection=focused?[input.selectionStart,input.selectionEnd]:null;
 const top=window.scrollY;
 render();
 const next=view.querySelector('[data-global-chat-search]');
 if(search&&next&&next.value!==search){next.value=search;next.dispatchEvent(new Event('input'));}
 window.scrollTo({top,behavior:'instant'});
 if(focused&&next){
  next.focus({preventScroll:true});
  if(selection[0]!=null)next.setSelectionRange(...selection);
 }
}
function refreshUnreadOnlyInbox(){
 const list=$('view')?.querySelector('[data-unread-inbox-list]');
 if(!list||state.page!=='chats'||state.activeThread||!unreadOnlyInbox())return;
 const mode=list.dataset.unreadInboxList;
 const folder=chatFolders.userId===state.user?.id?chatFolderSelection:'';
 const ids=state.threads.filter(thread=>inboxFilterMatches(thread,mode,folder,true)).map(thread=>thread.id).sort().join(',');
 if(ids!==list.dataset.unreadInboxIds)redrawInboxPreservingSearch();
}
function pinnedInboxThreads(){
 const userId=state.user?.id;
 if(!userId)return new Set();
 try{
  const ids=JSON.parse(localStorage.getItem('wired:pinnedThreads:'+userId)||'[]');
  return new Set(Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[]);
 }catch{return new Set();}
}
function toggleInboxPin(button){
 const userId=state.user?.id,id=button.dataset.pinInboxThread;
 if(!userId||state.page!=='chats'||!state.threads.some(thread=>String(thread.id)===id))return;
 const pins=pinnedInboxThreads();
 if(pins.has(id))pins.delete(id);
 else pins.add(id);
 try{localStorage.setItem('wired:pinnedThreads:'+userId,JSON.stringify([...pins]));}
 catch{toast('Could not save this chat pin.');return;}
 const search=$('view').querySelector('[data-global-chat-search]')?.value;
 render();
 const input=$('view').querySelector('[data-global-chat-search]');
 if(search&&input&&input.value!==search){input.value=search;input.dispatchEvent(new Event('input'));}
 const controls=$('view').querySelectorAll('[data-pin-inbox-thread="'+CSS.escape(id)+'"]');
 const visibleControl=[...controls].find(control=>!control.closest('[hidden]'));
 const options=visibleControl?.closest('details');
 if(options)options.open=true;
 (visibleControl||input)?.focus({preventScroll:true});
}
function inboxCommunity(thread){
 const id=thread.community_id||thread.communityId;
 if(!id)return null;
 return state.communities.find(community=>String(community.id)===String(id))||{name:'Community'};
}
function inboxCommunityName(thread){
 const community=inboxCommunity(thread);
 return community?(community.name||'Community'):'';
}
function inboxConversationIcon(thread,community){
 const peer=thread.directPeer;
 if(!peer&&!community)return '';
 const name=peer?peer.username:community.name;
 const image=peer?peer.avatar_url:community.icon_url;
 const initial=Array.from(name?.trim()||(peer?'W':'C'))[0].toUpperCase();
 return '<span class="inbox-community-icon" aria-hidden="true"'+(peer?' style="border-radius:50%"':'')+'>'+
  (image?'<img src="'+escapeHTML(image)+'" alt="" loading="lazy" decoding="async">':escapeHTML(initial))+
  '</span>';
}
async function openInboxThread(id){
 const thread=state.threads.find(item=>String(item.id)===String(id));
 const communityId=thread?.community_id||thread?.communityId;
 if(state.page==='chats'&&communityId){
  await openCommunity(communityId,'chats');
  if(!isCommunitySection(communityId,'chats')||!state.activeCommunityRole)return;
  await openThread(id,{replaceInboxCommunityEntry:true});
  return;
 }
 await openThread(id);
}
function bindGlobalChatCards(root){
 bindChatProfiles(root);
 root.querySelectorAll("[data-chat-folder-thread]").forEach(control=>control.addEventListener("change",()=>void assignChatFolder(control)));
 root.querySelectorAll("[data-open-thread]").forEach(button=>button.addEventListener("click",()=>void openInboxThread(button.dataset.openThread)));
 root.querySelectorAll('[data-inbox-chat-options]').forEach(options=>options.addEventListener('toggle',()=>{
  if(!options.open||options.querySelector('[data-thread-mute]'))return;
  const button=document.createElement('button');
  button.type='button';
  button.className='ghost small';
  options.querySelector('.inbox-row-actions').append(button);
  bindThreadMuteButton(button,options.dataset.inboxChatOptions);
 }));
 root.querySelectorAll('[data-pin-inbox-thread]').forEach(button=>button.addEventListener('click',()=>toggleInboxPin(button)));
 root.querySelectorAll("[data-delete-thread]").forEach(button=>button.addEventListener("click",()=>deleteThread(button.dataset.deleteThread)));
}

function globalChatSearchMarkup(lists,controls=''){
 return '<label class="field">Find a conversation<input type="search" data-global-chat-search placeholder="Search by member or chat name"></label>'+
  controls+'<div data-global-chat-search-results hidden></div><div data-global-chat-unfiltered>'+lists+'</div>';
}

function bindGlobalChatSearch(view,items,renderCards,rememberInbox=false){
 const input=view.querySelector('[data-global-chat-search]');
 if(!input)return;
 const results=view.querySelector('[data-global-chat-search-results]');
 const unfiltered=view.querySelector('[data-global-chat-unfiltered]');
 const userId=state.user?.id;
 const storageKey=rememberInbox&&userId?'wired:inboxSearch:'+userId:null;
 let limit=GLOBAL_CHAT_PAGE_SIZE;
 if(storageKey){
  try{
   const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');
   if(typeof saved?.query==='string')input.value=saved.query;
   if(Number.isSafeInteger(saved?.limit)&&saved.limit>=GLOBAL_CHAT_PAGE_SIZE)limit=saved.limit;
  }catch{}
 }
 function rememberSearch(){
  if(!storageKey)return;
  try{sessionStorage.setItem(storageKey,JSON.stringify({query:input.value,limit}));}catch{}
 }
 function draw(){
  if(!input.isConnected||state.user?.id!==userId)return;
  const query=input.value.trim().toLowerCase();
  results.hidden=!query;
  unfiltered.hidden=!!query;
  if(!query){results.replaceChildren();return;}
  const matches=items.filter(thread=>[thread.directPeer?.username,thread.title||(thread.community_id||thread.communityId?'Community conversation':'Conversation'),inboxCommunityName(thread)]
   .some(name=>name?.toLowerCase().includes(query)));
  results.innerHTML='<p class="hint" role="status">'+matches.length+' matching conversation'+(matches.length===1?'':'s')+'</p>'+
   '<div class="grid">'+renderCards(matches.slice(0,limit))+'</div>'+
   (matches.length>limit?'<button type="button" class="ghost small" data-more-chat-matches>Load more matches</button>':'');
  bindGlobalChatCards(results);
  results.querySelector('[data-more-chat-matches]')?.addEventListener('click',()=>{
   const previousLimit=limit;
   limit+=GLOBAL_CHAT_PAGE_SIZE;
   rememberSearch();
   draw();
   results.querySelectorAll('[data-open-thread]')[previousLimit]?.focus({preventScroll:true});
  });
 }
 input.addEventListener('input',()=>{limit=GLOBAL_CHAT_PAGE_SIZE;rememberSearch();draw();});
 if(input.value)draw();
}

function bindGlobalChatPagination(view,lists,renderCards){
 const listView=globalChatListView;
 view.querySelectorAll('[data-more-global-chats]').forEach(button=>button.addEventListener('click',()=>{
  if(!button.isConnected||state.page!=='chats'||state.user?.id!==listView.userId||globalChatListView!==listView)return;
  const list=button.dataset.moreGlobalChats;
  const items=lists[list];
  const start=listView.limits[list]||GLOBAL_CHAT_PAGE_SIZE;
  const end=start+GLOBAL_CHAT_PAGE_SIZE;
  const host=view.querySelector('[data-global-chat-list="'+list+'"]');
  const template=document.createElement('template');
  template.innerHTML=renderCards(items.slice(start,end));
  const firstButton=template.content.querySelector('[data-open-thread]');
  bindGlobalChatCards(template.content);
  host.append(template.content);
  listView.limits[list]=end;
  try{sessionStorage.setItem(GLOBAL_CHAT_LIST_STORAGE,JSON.stringify(listView));}catch{}
  if(end>=items.length)button.remove();
  firstButton?.focus({preventScroll:true});
 }));
}

let allCommunitySearch={userId:null,query:'',joinedOnly:false};
function directoryCommunityIsJoined(community,userId){
 return Boolean(userId&&!community.is_banned&&(community.joined||community.role||community.owner_id===userId));
}
function render(){
 updateCommunityNavigation();
 const hero=document.querySelector("#app > .hero");
 if(hero){
  hero.hidden=state.page!=="home";
 }
 if(state.activeThread&&$("backChats")&&(state.page==="chats"||state.page==="community"))return;
 const v=$("view");
 if(globalProfilePreview){
  if(globalProfilePreview.page===state.page&&globalProfilePreview.profile.id===state.user?.id){
   renderMemberProfile(globalProfilePreview.profile,v,true);
   return;
  }
  closeGlobalProfilePreview();
 }
 if(Object.hasOwn(PROFILE_PAGES,state.page)){renderProfilePage(v);return;}
 if(state.page==="bugs"){renderBugReports();return;}
 if(state.page==="features"){renderFeatureRequests();return;}
 if(state.page==="feature-voting"){renderFeatureVoting(v);return;}
 if(state.page==="your-communities"){
  const userId=state.user?.id;
  const joined=userId?homeCommunityOrder(state.communities.filter(c=>directoryCommunityIsJoined(c,userId)),userId):[];
  v.innerHTML='<section class="wired-all-communities"><div class="section-head"><h2>Your Communities</h2><button type="button" class="ghost" id="backYourCommunities">← Home</button></div><p class="hint">'+joined.length+' '+(joined.length===1?'community':'communities')+' · Hold and drag to reorder</p><div id="yourCommunityCards">'+(joined.length?communityCards(joined):'<p class="empty">You have no joined communities yet.</p>')+'</div></section>';
  $('backYourCommunities').onclick=()=>nav('home');
  const host=$('yourCommunityCards');
  bindHomeCommunityOrder(host.querySelector('.amino-community-grid'),userId);
  host.addEventListener('click',event=>{const button=event.target.closest('[data-open-community]');if(button)void openCommunity(button.dataset.openCommunity,'overview');});
  return;
 }
 if(state.page==="all-communities"){
  const userId=state.user?.id;
  const activeId=document.activeElement?.id;
  const filters=allCommunitySearch.userId===userId?allCommunitySearch:{query:'',joinedOnly:false};
  v.innerHTML='<section class="wired-all-communities"><div class="section-head"><h2>All Communities</h2><button class="ghost" id="backGlobalHome" type="button">← Global Home</button></div>'+
   (userId?'<label class="field">Search communities<input id="allCommunitySearch" type="search" placeholder="Search names, descriptions, or categories" value="'+escapeHTML(filters.query)+'"></label>'+
    '<label class="community-joined-toggle"><input id="allCommunitiesJoinedOnly" type="checkbox" '+(filters.joinedOnly?'checked':'')+'> Joined only</label>'+
    '<p class="hint" id="allCommunityCount" role="status"></p><div id="allCommunityResults"></div>':
    '<div class="empty">Log in to view WIRED communities.</div>')+'</section>';
  $('backGlobalHome').addEventListener('click',()=>nav('home'));
  const input=$('allCommunitySearch');
  if(!input)return;
  const communities=state.communities.filter(c=>c.visibility!=="private"||c.joined||c.owner_id===userId||c.role)
   .sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),undefined,{sensitivity:"base",numeric:true}));
  const host=$('allCommunityResults'),joinedOnly=$('allCommunitiesJoinedOnly');
  const draw=()=>{
   const value=input.value;
   const matches=communities.filter(community=>
    (!joinedOnly.checked||directoryCommunityIsJoined(community,userId))&&communityMatchesSearch(community,value)
   );
   $('allCommunityCount').textContent=matches.length+' '+(matches.length===1?'community':'communities');
   const empty=value.trim()?'No communities match your search.':joinedOnly.checked?'You have no joined communities to show.':'No communities to show yet.';
   host.innerHTML=matches.length?communityCards(matches):'<p class="empty">'+empty+'</p>';
  };
  const update=()=>{allCommunitySearch={userId,query:input.value,joinedOnly:joinedOnly.checked};draw();};
  input.addEventListener('input',update);
  joinedOnly.addEventListener('change',update);
  host.addEventListener('click',event=>{
   const button=event.target.closest('[data-open-community]');
   if(button)void openCommunity(button.dataset.openCommunity,'overview');
  });
  draw();
  if(activeId===input.id||activeId===joinedOnly.id)$(activeId).focus({preventScroll:true});
  return;
 }
 if(state.page==="communities"){
  const mine=state.communities.filter(c=>c.joined||c.owner_id===state.user?.id||c.role);
  const recommended=state.communities.filter(c=>!mine.some(m=>m.id===c.id));
  const card=(c,own=false)=>{const cover=c.cover_url||c.icon_url||'';const icon=c.icon_url||cover;return '<article class="wired-community-tile" style="'+(cover?'--tile-image:url(&quot;'+escapeHTML(cover)+'&quot;)':'')+'"><button class="wired-tile-open" data-open-community="'+escapeHTML(c.id)+'" aria-label="Open '+escapeHTML(c.name)+'"></button><div class="wired-tile-icon">'+(icon?'<img loading="lazy" decoding="async" src="'+escapeHTML(icon)+'" alt="">':'<span>W</span>')+'</div><div class="wired-tile-bottom"><h3>'+escapeHTML(c.name)+'</h3><span>'+(own?'Joined':'Recommended')+'</span></div><button class="wired-tile-enter" data-open-community="'+escapeHTML(c.id)+'">Open</button></article>';};
  v.innerHTML='<div class="wired-community-top"><div class="wired-mini-avatar wired-presence-avatar">'+(state.profile?.avatar_url?'<img src="'+escapeHTML(state.profile.avatar_url)+'" alt="">':'●')+accountPresenceMarkup(state.user?.id)+'</div><input id="wiredCommunitySearch" type="search" placeholder="Search communities"><span class="wired-lang">EN⌄</span><button class="wired-notice" type="button" title="Notifications">♢</button></div><h2 class="wired-page-title">My Communities</h2><div class="wired-my-grid">'+mine.map(c=>card(c,true)).join('')+'<button class="wired-join-tile" data-go="discover"><span>＋</span><b>Join a<br>community</b></button></div><button class="wired-create-cta" data-go="create"><span>▣＋</span> Create Your Own</button><div class="wired-recommended-head"><span></span><h3>Recommended</h3><span></span></div><div class="wired-recommended-grid">'+(recommended.length?recommended.map(c=>card(c,false)).join(''):'<div class="empty">You have joined all available communities.</div>')+'</div>';
  const search=$("wiredCommunitySearch");search?.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();v.querySelectorAll(".wired-community-tile").forEach(el=>{el.hidden=!el.textContent.toLowerCase().includes(q);});});
  v.querySelectorAll("[data-open-community]").forEach(b=>b.addEventListener("click",()=>openCommunity(b.dataset.openCommunity,"overview")));
  v.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>nav(b.dataset.go)));
 }
 if(state.page==="store"){renderGlobalStore();}
  if(state.page==="pets"){renderPetParadise();return;}
 if(state.page==="global-members"){renderGlobalMemberDirectory();return;}
 if(state.page==="home"){
  renderWiredHome(v);
  return;
 }
 if(state.page==="create"){
  v.innerHTML=`<div class="section-head"><h2>Create a Community</h2></div><div class="card form-card"><form id="communityForm"><label class="field">Community name<input id="cName" required maxlength="50" placeholder="e.g. Anime After Dark"></label><label class="field">Description<textarea id="cDesc" required maxlength="500" placeholder="What is your community about?"></textarea></label><label class="field">Community rules<textarea id="cRules" maxlength="3000" placeholder="Set expectations and guidelines for members"></textarea></label><label class="field">Welcome message<textarea id="cWelcome" maxlength="1000" placeholder="A message new members will see"></textarea></label><label class="field">Cover image<input id="cImage" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><img id="coverPreview" class="preview" alt="Cover preview"></label><label class="field">Category<select id="cCategory" required><option value="">Choose a category</option>${["Anime","Art","Books","Gaming","Lifestyle","Music","Technology","Other"].map(x=>`<option>${x}</option>`).join("")}</select></label><div class="field">Visibility<div class="radio-row"><label><input type="radio" name="visibility" value="public" checked> Public</label><label><input type="radio" name="visibility" value="private"> Private</label></div><p class="hint">Private communities appear in Discovery, but members must be approved before they can view posts.</p></div><button class="primary full">Create community</button><p class="hint">Community details and cover images are saved to your WIRED Supabase project.</p></form></div>`;
 }
 if(state.page==="chats"){
  const mode=['global','communities','direct','groups'].includes(state.globalChatSection)?state.globalChatSection:'all';
  const composing=mode==='direct'||mode==='groups';
  const selection=mode==='communities'?inboxSelectedCommunity():null;
  const requestCount=inboxPendingRequests().length;
  const pins=pinnedInboxThreads();
  const inboxUnread=inboxThreadUnread;
  const folderReady=chatFolders.userId===state.user?.id;
  const selected=folderReady?chatFolderSelection:'';
  const folderControls=folderReady?
   '<label class="field">Chat folder<select id="chatFolderFilter"><option value="">All Chats</option>'+chatFolderOptions(selected)+'</select></label>'+
   '<button type="button" class="ghost small" data-manage-chat-folder="create">New folder</button> '+
   (selected?'<button type="button" class="ghost small" data-manage-chat-folder="rename">Rename folder</button> <button type="button" class="ghost small" data-manage-chat-folder="delete">Delete folder</button>':''):
   '<button type="button" class="ghost small" id="retryChatFolders">Load folders</button>';
  const unreadOnly=unreadOnlyInbox();
  const threads=state.threads.filter(thread=>inboxFilterMatches(thread,mode,selected,unreadOnly))
   .sort((first,second)=>Number(pins.has(String(second.id)))-Number(pins.has(String(first.id)))||
    Number(inboxUnread(second)>0)-Number(inboxUnread(first)>0));
  const chatCards=items=>items.map(thread=>{
   const id=escapeHTML(thread.id),community=inboxCommunity(thread),count=inboxUnread(thread);
   const title=thread.directPeer?.username||thread.title||(thread.kind==='community'?'Public chat':'Conversation');
   const scope=community?escapeHTML(community.name||'Community'):'Global';
   const pinned=pins.has(String(thread.id));
   const flags=[mode==='all'&&community?scope:'',thread.direct_archived?'Archived':'',pinned?'Pinned':''].filter(Boolean).join(' · ');
   return '<article class="inbox-conversation"><button type="button" class="ghost inbox-conversation-open" data-open-thread="'+id+'">'+
    (inboxConversationIcon(thread,community)||'<span class="inbox-community-icon" aria-hidden="true">'+escapeHTML(Array.from(title)[0]||'W')+'</span>')+
    '<span class="inbox-conversation-copy"><strong>'+escapeHTML(title)+'</strong><span>'+escapeHTML(thread.last_body||'No messages yet')+'</span>'+(flags?'<small>'+flags+'</small>':'')+'</span>'+
    '<span class="inbox-unread" data-inbox-unread-thread="'+id+'" '+(count?'':'hidden')+' aria-label="'+count+' unread messages">'+(count>99?'99+':count)+'</span></button>'+
    '<details class="inbox-chat-options" data-inbox-chat-options="'+id+'"><summary aria-label="Options for '+escapeHTML(title)+'">⋯</summary>'+
    '<div class="inbox-row-actions"><button type="button" class="ghost small" data-pin-inbox-thread="'+id+'" aria-pressed="'+pinned+'" aria-label="Pin '+escapeHTML(title)+'">'+(pinned?'Unpin':'Pin')+'</button>'+
    (thread.kind==='community'?'':'<button type="button" class="chat-delete" data-delete-thread="'+id+'" aria-label="Delete '+escapeHTML(title)+' from your inbox">Delete</button>')+'</div></details>'+
    (!community&&folderReady&&chatFolders.folders.length?'<label class="field inbox-folder">Folder<select data-chat-folder-thread="'+id+'"><option value="">No folder</option>'+chatFolderOptions(chatFolders.assignments.get(thread.id))+'</select></label>':'')+'</article>';
  }).join('');
  const back='<button type="button" class="ghost small" data-global-chat-section="all">← Back to Chats</button>';
  const direct=`<section class="global-chat-section"><div class="section-head"><h2>New Direct Chat</h2>${back}</div><div class="card form-card"><label class="field">Invite a member<input id="dmMemberSearch" type="search" placeholder="Search your followers"></label><div id="dmMemberChoices" style="max-height:320px;overflow:auto">Loading followers…</div><p class="hint">Invite one member to a private chat. They must accept your request.</p></div></section>`;
  const groups=`<section class="global-chat-section"><div class="section-head"><h2>New Group Chat</h2>${back}</div><div class="card form-card"><form id="groupForm"><label class="field">Invite members<input id="groupMemberSearch" type="search" placeholder="Search your followers"></label><div id="groupMemberChoices" style="max-height:320px;overflow:auto" aria-live="polite">Loading followers…</div><p id="groupSelectedCount" class="hint">0 selected · 998 available spaces</p><p class="hint">Members join after accepting your invitation.</p><button class="primary" id="groupSendInvites" disabled>Send chat requests</button></form></div></section>`;
  const unreadIds=unreadOnly?threads.map(thread=>thread.id).sort().join(','):'';
  const requests='<button type="button" class="ghost inbox-requests-button" id="openInboxRequests"><span>Chat requests</span>'+
   (requestCount?'<span class="inbox-unread">'+(requestCount>99?'99+':requestCount)+'</span>':'')+'<span aria-hidden="true">›</span></button>';
  const tools='<details class="inbox-tools"><summary>Filters</summary><label class="inbox-unread-toggle"><input type="checkbox" id="inboxUnreadOnly" '+
   (unreadOnly?'checked':'')+'> Unread only</label>'+
   (mode==='communities'?'':'<details class="inbox-folders" '+(selected?'open':'')+'><summary>Chat folders</summary>'+folderControls+'</details>')+'</details>';
  const rooms=selection?'<button type="button" class="ghost small" id="openInboxCommunityRooms">Browse community rooms</button>':
   !unreadOnly&&mode!=='communities'?'<details class="inbox-room-directory"><summary>Browse public rooms</summary>'+memberChatRoomDirectoryMarkup(null)+'</details>':'';
  const list=globalChatListMarkup(mode+(unreadOnly?'-unread':''),threads,'<div class="empty">'+(unreadOnly?'No unread conversations here.':'No conversations here yet.')+'</div>',chatCards);
  const inbox='<section class="global-chat-section wired-inbox" '+(unreadOnly?'data-unread-inbox-list="'+mode+'" data-unread-inbox-ids="'+escapeHTML(unreadIds)+'"':'')+'>'+
   inboxScopeMarkup(mode,selection)+'<div class="inbox-main"><div class="inbox-heading"><h2>'+escapeHTML(selection?.name||
    ({global:'Global chats',communities:'Community chats'}[mode]||'Chats'))+'</h2>'+
   '<details class="inbox-compose"><summary>＋ <span>New chat</span></summary><div class="inbox-row-actions">'+
   '<button type="button" class="ghost" data-global-chat-section="direct">Direct chat</button>'+
   '<button type="button" class="ghost" data-global-chat-section="groups">Group chat</button></div></details></div>'+
   globalChatSearchMarkup(requests+list,'<div class="inbox-secondary">'+tools+rooms+'</div>')+
   '</div></section>';
  v.innerHTML=state.user?(composing?(mode==='direct'?direct:groups):inbox):'<div class="section-head"><h2>Chats</h2></div><div class="empty">Log in to use WIRED messages.</div>';
  if(!composing&&state.user){
   bindMemberChatRoomDirectory(v.querySelector('[data-room-directory]'),null);
   bindGlobalChatPagination(v,{[mode+(unreadOnly?'-unread':'')]:threads},chatCards);
   bindGlobalChatSearch(v,threads,chatCards,true);
   updateInboxScopeBadges();
   $('openInboxRequests')?.addEventListener('click',()=>void openInboxRequests());
   $('openInboxCommunityRooms')?.addEventListener('click',()=>void openCommunity(selection.id,'chats'));
   v.querySelectorAll('[data-inbox-scope]').forEach(button=>button.addEventListener('click',()=>{
    const id=button.dataset.inboxScope;
    const isMain=['all','global','communities'].includes(id);
    const {scrollTop,scrollLeft}=button.closest('.inbox-scope-rail');
    inboxCommunitySelection={userId:state.user.id,id:isMain?'':id};
    nav('chats',{chatSection:isMain?id:'communities',loadChatInbox:false});
    const rail=v.querySelector('.inbox-scope-rail');
    rail.scrollTo(scrollLeft,scrollTop);
    rail.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
   }));
  }
  $('inboxUnreadOnly')?.addEventListener('change',event=>{
   const userId=state.user?.id;
   if(!userId)return;
   const checked=event.currentTarget.checked;
   unreadOnlyInboxFallback=checked?userId:null;
   try{sessionStorage.setItem('wired:unreadInbox:'+userId,checked?'1':'0');}catch{}
   redrawInboxPreservingSearch();
   const toggle=$('inboxUnreadOnly');
   if(toggle){toggle.closest('details').open=true;toggle.focus({preventScroll:true});}
  });
  $('chatFolderFilter')?.addEventListener('change',event=>{chatFolderSelection=event.currentTarget.value;render();});
  $('retryChatFolders')?.addEventListener('click',()=>void loadChatFolders());
  v.querySelectorAll('[data-manage-chat-folder]').forEach(button=>button.addEventListener('click',()=>void manageChatFolder(button.dataset.manageChatFolder)));
  if(state.user&&!composing&&mode!=='communities'&&!folderReady&&!chatFolderLoading)void loadChatFolders();
 }
 if(state.page==="member-profile"){renderMemberProfile();return;}
  if(state.page==="profile-social"){renderProfileSocialPage();return;}
 if(state.page==="notifications"){renderNotifications();return;}
 if(state.page==="people"){renderPeople();return;}
 if(state.page==="profile"){
  const avatar=state.profile?.avatar_url||"";
  const theme=profileThemeClass(state.profile?.equipped_theme_item_id);
  v.innerHTML=`<div class="section-head wired-profile-heading"><h2>My Profile</h2>${state.user?'<button type="button" class="ghost" data-global-aesthetic>Add Profile Aesthetic</button> <button type="button" class="ghost" id="globalProfilePreview">Preview profile</button> <button type="button" class="ghost" id="copyOwnGlobalMemberId">Copy Member ID</button>':''}</div><section class="card profile-summary-card profile-unified-card wired-shared-global-profile ${state.profile?.equipped_theme_item_id?"equipped-profile-theme":""} ${theme} ${profileBackgroundClass(state.profile?.equipped_background_item_id)}">${state.user?profileBannerMarkup(state.profile?.cover_url,state.profile?.equipped_banner_item_id,theme):""}<div class="profile-unified-content">${state.user?'<button type="button" class="ghost wired-profile-menu-button" id="profileMenuBtn" aria-label="Open profile menu"><span aria-hidden="true"></span></button>':""}<div class="profile-person">${profilePortraitMarkup(avatar,state.profile?.equipped_frame_item_id,'Your profile photo',state.user?.id)}<div class="wired-member-identity">${profileMemberNameMarkup(state.user?state.profile:null,state.user?.email||"Welcome to WIRED")}${state.user?relationshipSubtitleMarkup(state.activeRelationship,true):""}${state.user?"":'<p class="muted">Log in or create an account to set up your profile.</p>'}</div></div>${state.user?'<button type="button" class="ghost" id="globalEditProfile">Edit Profile</button>':""}${state.user?profileSocialMarkup():""}${state.user?myRelationshipMarkup():""}${state.user?profileYokaiMarkup(state.profile?.companion,true):""}${state.user?'<section class="profile-about profile-about-own"><h2>About Me</h2><p class="profile-about-text">'+escapeHTML(state.profile?.bio||"Tell the WIRED community a little about yourself.")+'</p><form id="bioForm" class="profile-bio-form"><label class="field">Biography / About me<textarea id="profileBio" maxlength="1000" rows="4" placeholder="Share your interests, hobbies, and a little about yourself…">'+escapeHTML(state.profile?.bio||"")+'</textarea></label><div class="profile-bio-footer"><span class="hint">Up to 1,000 characters. Visible on your public profile.</span><button class="primary" type="submit">Save biography</button></div></form></section>':''}${profileMusicMarkup(state.user&&state.profile?.music_youtube_id,state.user&&state.profile?.music_audio_path,state.user&&state.profile?.music_video_path,state.profile?.hide_profile_audio_player)}${state.user?'':'<div class="profile-auth-actions"><button class="primary" id="profileLogin" type="button">Log in</button><button class="ghost" id="profileSignup" type="button">Sign up</button></div>'}${state.user?`${profileCommentsMarkup(state.user.id,state.profileComments)}<div class="profile-account-settings"><button class="primary" id="editAccountBtn" type="button" aria-expanded="${state.editAccountOpen?"true":"false"}">${state.editAccountOpen?"Close account settings":"Edit account"}</button><div id="accountSettingsPanel" ${state.editAccountOpen?"":"hidden"}><div class="section-head"><h2>Account Settings</h2></div>${profileAccountForms()}</div></div>`:""}</div></section>`;
  void paintProfileBackground(v.querySelector(".profile-unified-card"),profileBackgroundClass(state.profile?.equipped_background_item_id)?null:state.profile?.background_image_path);
  $("globalEditProfile")?.addEventListener("click",()=>openProfilePage("profile-edit"));
  $("profileMenuBtn")?.addEventListener("click",()=>openProfilePage("profile-menu"));
  $("bioForm")?.addEventListener("submit",saveBiography);
  bindWiredYouTube(v,{playOnClick:true,autoplayProfileMusic:true});
  void mountProfileMedia(v);
  v.querySelector('[data-global-aesthetic]')?.addEventListener('click',()=>openProfileAesthetic());
  $("globalProfilePreview")?.addEventListener("click",()=>openGlobalProfilePreview());
  $("copyOwnGlobalMemberId")?.addEventListener("click",()=>void copyMemberId(state.user?.id));
  $("relationshipEndOwnBtn")?.addEventListener("click",()=>{if(state.activeRelationship)relationshipAction(state.activeRelationship.id,"ended")});
  v.querySelectorAll("[data-relationship-partner]").forEach(b=>b.addEventListener("click",()=>openMemberProfile(b.dataset.relationshipPartner)));
  v.querySelectorAll("[data-rel-accept]").forEach(b=>b.addEventListener("click",()=>relationshipAction(b.dataset.relAccept,"accepted")));
  v.querySelectorAll("[data-rel-decline]").forEach(b=>b.addEventListener("click",()=>relationshipAction(b.dataset.relDecline,"declined")));
  v.querySelectorAll("[data-rel-cancel]").forEach(b=>b.addEventListener("click",()=>relationshipAction(b.dataset.relCancel,"ended")));

  v.querySelectorAll("[data-social-open]").forEach(b=>b.addEventListener("click",()=>{state.profileSocialTab=b.dataset.socialOpen;state.page="profile-social";render();}));
  v.querySelectorAll("[data-social-person]").forEach(b=>b.addEventListener("click",()=>openMemberProfile(b.dataset.socialPerson)));
  mountLinkedCommunities(v,state.user.id);
  attachProfileCommentHandlers(state.user.id);
 }
 v.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>nav(b.dataset.go)));
 v.querySelectorAll("[data-open-community]").forEach(b=>b.addEventListener("click",()=>openCommunity(b.dataset.openCommunity,"overview")));
 
 bindGlobalChatCards(v);
 document.querySelectorAll('[data-global-chat-section]').forEach(button=>button.addEventListener('click',()=>{
  nav('chats',{chatSection:button.dataset.globalChatSection,loadChatInbox:false});
 }));
 $("communityForm")?.addEventListener("submit",createCommunity);$("cImage")?.addEventListener("change",previewImage);
 if($("dmMemberChoices"))initDirectMemberPicker();$("groupForm")?.addEventListener("submit",startGroupChat);if($("groupForm"))initGroupMemberPicker();
 $("profileLogin")?.addEventListener("click",()=>openAuth("login")); $("profileSignup")?.addEventListener("click",()=>openAuth("register"));
 $("editAccountBtn")?.addEventListener("click",()=>{state.editAccountOpen=!state.editAccountOpen;render()});
 $("usernameForm")?.addEventListener("submit",saveUsername);
 $("emailForm")?.addEventListener("submit",saveEmail);
 $("passwordForm")?.addEventListener("submit",savePassword);
}
let coverFile=null;
function previewImage(e){coverFile=e.target.files[0]||null;const img=$("coverPreview");if(!coverFile){img.style.display="none";return;}if(coverFile.size>5*1024*1024){toast("Please choose an image under 5 MB.");e.target.value="";coverFile=null;return;}const r=new FileReader();r.onload=()=>{img.src=r.result;img.style.display="block"};r.readAsDataURL(coverFile)}
async function createCommunity(e){
 e.preventDefault();if(!state.user){toast("Please log in before creating a community.");openAuth();return;}
 const item={name:$("cName").value.trim(),description:$("cDesc").value.trim(),rules:$("cRules").value.trim(),welcome_message:$("cWelcome").value.trim(),category:$("cCategory").value,visibility:document.querySelector('input[name="visibility"]:checked').value};
 try{
  let coverUrl=null;
  if(coverFile){const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[coverFile.type];if(!ext)throw new Error("Choose a JPG, PNG, WEBP, or GIF image.");const path=`${state.user.id}/${crypto.randomUUID()}.${ext}`;const {error:uploadError}=await sb.storage.from("community-covers").upload(path,coverFile,{cacheControl:"3600",upsert:false,contentType:coverFile.type});if(uploadError)throw uploadError;coverUrl=sb.storage.from("community-covers").getPublicUrl(path).data.publicUrl;}
  await api("/communities","POST",{...item,cover_url:coverUrl});toast("Your community has been created!");coverFile=null;await loadCommunities();nav("discover");
 }catch(err){toast(errorText(err));}
}
const pendingCommunityJoins=new Set();

async function joinCommunity(id,button){
 const userId=state.user?.id;
 if(!userId)return;
 const key=userId+':'+id;
 if(pendingCommunityJoins.has(key))return;
 const community=state.activeCommunity;
 const section=state.communityTab;
 const isCurrent=()=>state.user?.id===userId&&state.activeCommunity===community&&isCommunitySection(id,section);
 pendingCommunityJoins.add(key);
 if(button)button.disabled=true;
 let confirmed=false;
 try{
  const result=await api('/communities/'+encodeURIComponent(id)+'/join','POST',{});
  confirmed=true;
  if(state.user?.id!==userId)return;
  if(button)button.textContent=result.pending?'Request sent':'Joined';
  toast(result.pending?'Your join request has been sent.':'You joined the community.');
  try{await loadCommunities();}
  catch(error){console.warn('Community list refresh failed',error);}
  if(isCurrent())await openCommunity(id,section);
 }catch(error){
  if(state.user?.id===userId)toast(confirmed?'Could not refresh the community: '+errorText(error):errorText(error));
 }finally{
  pendingCommunityJoins.delete(key);
  if(!confirmed&&button?.isConnected)button.disabled=false;
 }
}

const pendingCommunityCheckins=new Set();

async function doCommunityCheckin(){
 const userId=state.user?.id;
 const community=state.activeCommunity;
 if(!userId||!community||!state.activeCommunityRole||state.communityCheckinState?.checked_in_today)return;
 const key=userId+':'+community.id;
 if(pendingCommunityCheckins.has(key))return;
 const button=$('communityCheckinBtn');
 if(button)button.disabled=true;
 pendingCommunityCheckins.add(key);
 try{
  const result=await api('/communities/'+encodeURIComponent(community.id)+'/checkin','POST',{});
  if(state.user?.id!==userId)return;
  if(state.page==='community'&&state.activeCommunity?.id===community.id){
   state.communityCheckinState={...state.communityCheckinState,checked_in_today:true};
   const currentButton=$('communityCheckinBtn');
   if(currentButton){
    currentButton.disabled=true;
    currentButton.textContent='Checked in today';
   }
  }
  toast('Check-in complete! You earned '+Number(result.checkin?.points??10)+' points.');
 }catch(error){
  if(state.user?.id===userId)toast(errorText(error));
 }finally{
  pendingCommunityCheckins.delete(key);
  if(button?.isConnected&&state.user?.id===userId&&state.activeCommunity?.id===community.id){
   button.disabled=!!state.communityCheckinState?.checked_in_today;
  }
 }
}

const pendingCommunityLeaderboards=new Set();

async function openCommunityLeaderboard(){
 const userId=state.user?.id;
 const community=state.activeCommunity;
 const section=state.communityTab;
 const isCurrent=()=>state.user?.id===userId&&state.activeCommunity===community&&
  !!state.activeCommunityRole&&!state.managerOpen&&isCommunitySection(community?.id,section);
 if(!userId||!isCurrent())return;
 const key=userId+':'+community.id+':'+section;
 if(pendingCommunityLeaderboards.has(key))return;
 pendingCommunityLeaderboards.add(key);
 const button=$('communityLeaderboardBtn');
 if(button)button.disabled=true;
 try{
  const result=await api('/communities/'+encodeURIComponent(community.id)+'/leaderboard');
  if(!isCurrent())return;
  state.communityLeaderboard=result.items||[];
  state.leaderboardOpen=true;
  saveWiredRoute();
  renderCommunity();
 }catch(error){
  if(isCurrent())toast(errorText(error));
 }finally{
  pendingCommunityLeaderboards.delete(key);
  if(button?.isConnected)button.disabled=false;
 }
}

const COMMUNITY_SECTIONS={
 overview:['Overview','Community overview',''],
 latest:['Latest Feed','Latest posts','Be the first to share something.'],
 featured:['Featured','Featured posts','Community staff can feature posts here.'],
 wiki:['Wiki','Community wikis','No wiki entries yet.'],
 gallery:['Shared Folder','Shared Folder',''],
 events:['Events','Community Events',''],
 settings:['Settings','Community Settings',''],
 activities:['Polls & Quizzes','Polls & quizzes','No polls or quizzes yet.'],
 saved:['Saved','Saved posts','Save a post to find it here later.'],
 guidelines:['Guidelines','Community guidelines',''],
 members:['Members','Community members',''],
 online:['Online','Members online',''],
 compose:['New post','Create a post',''],
 chats:['Chats','Community chats',''],
 notifications:['Notifications','Community notifications',''],
 profile:['My profile','Community profile','']
};
function isCommunitySection(id,section){
 return !!id&&state.page==='community'&&state.activeCommunity?.id===id&&state.communityTab===section&&!$('backChats')&&!$('closeLocalProfile');
}
function communityAccent(community){
 const color=community?.theme_color;
 return /^#[a-f0-9]{6}$/i.test(color||'')?color:'#ff36b5';
}
function communityHeaderMarkup(community,joined,fallbackCount){
 const name=escapeHTML(community.name||'Community');
 const cover=community.cover_url?'<img class="wired-community-cover-art" src="'+escapeHTML(community.cover_url)+'" alt="" decoding="async">':'';
 const icon=community.icon_url?'<img class="wired-community-header-icon" src="'+escapeHTML(community.icon_url)+'" alt="">':'<span class="wired-community-header-icon wired-community-header-fallback" aria-hidden="true">W</span>';
 const count=Number(community.member_count??fallbackCount??NaN);
 const memberLabel=Number.isSafeInteger(count)&&count>=0?count.toLocaleString()+' '+(count===1?'member':'members'):'';
 const details=[community.category,memberLabel,community.visibility==='private'?'Private community':''].filter(Boolean).map(value=>escapeHTML(value)).join(' · ');
 return '<header class="wired-community-header'+(cover?' has-community-cover':'')+'">'+cover+
  '<div class="wired-community-header-glow" aria-hidden="true"></div><div class="wired-community-header-main">'+
  '<button type="button" class="wired-community-back" id="backDiscover" aria-label="Go back">←</button>'+
  '<div class="wired-community-header-identity">'+icon+'<div class="wired-community-header-copy"><h1>'+name+'</h1>'+
  (community.tagline?'<p>'+escapeHTML(community.tagline)+'</p>':'')+
  (details?'<span class="wired-community-header-subtitle">'+details+'</span>':'')+'</div></div>'+
  (joined?'<span class="wired-community-header-status">Joined</span>':'')+(state.user&&state.user.id!==community.owner_id?'<button type="button" class="ghost small" data-wired-flag-kind="community" data-wired-flag-id="'+escapeHTML(community.id)+'">Flag community</button>':'')+'</div></header>';
}
function joinedCommunityOptions(community){
 return (state.communities||[]).filter(c=>c.id!==community.id&&!c.is_banned&&(c.joined||c.role||c.owner_id===state.user?.id)).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
}
function communitySwitcherGroups(current){
 const userId=state.user?.id;
 if(!userId)return [];
 const joined=joinedCommunityOptions(current);
 const accessible=new Map(state.communities.filter(community=>
  community.id!==current.id&&canViewCommunityShortcut(community,userId)
 ).map(community=>[community.id,community]));
 const used=new Set();
 const take=ids=>ids.flatMap(id=>{
  const community=accessible.get(id);
  if(!community||used.has(id))return [];
  used.add(id);
  return [community];
 });
 return [
  ['Pinned',take(pinnedCommunityIds(userId))],
  ['Joined communities',take(joined.map(community=>community.id))]
 ];
}
const COMMUNITY_MODULES=['featured','activities','wiki','events','members','online','guidelines'];
function communityModules(community){
 return Array.isArray(community.modules)?community.modules:COMMUNITY_MODULES;
}
function openCommunityIdentity(community){
 const dialog=openProfileReportDialog('Community identity',`
  <form>
   <label class="field">Name<input name="name" value="${escapeHTML(community.name||'')}" required maxlength="80"></label>
   <label class="field">Tagline<input name="tagline" value="${escapeHTML(community.tagline||'')}" maxlength="120"></label>
   <p role="status"></p>
   <button type="submit" class="primary">Save identity</button>
  </form>`);
 const form=dialog.querySelector('form');
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('[type="submit"]');
  if(button.disabled)return;
  button.disabled=true;
  const fields=new FormData(form);
  try{
   const {data,error}=await sb.rpc('edit_community_identity',{
    p_community_id:community.id,p_name:fields.get('name'),p_tagline:fields.get('tagline')
   });
   if(error)throw error;
   Object.assign(community,data);
   const cached=state.communities.find(item=>item.id===community.id);
   if(cached)Object.assign(cached,data);
   dialog.close();
   if(state.page==='community'&&state.activeCommunity===community)renderCommunity();
   toast('Community identity saved.');
  }catch(error){
   form.querySelector('[role="status"]').textContent=errorText(error);
  }finally{button.disabled=false;}
 };
}

function openCommunityModules(community){
 const enabled=communityModules(community);
 const order=[...enabled,...COMMUNITY_MODULES.filter(key=>!enabled.includes(key))];
 const dialog=openProfileReportDialog('Community navigation',`
  <p>Choose which sections appear in the community menu and set their order.</p>
  <form>
   <div data-module-list>${order.map(key=>`
    <div class="moderation-row" data-module="${key}">
     <label><input type="checkbox" ${enabled.includes(key)?'checked':''}> ${COMMUNITY_SECTIONS[key][0]}</label>
     <div class="card-actions">
      <button type="button" class="ghost small" data-move="up" aria-label="Move ${COMMUNITY_SECTIONS[key][0]} up">↑</button>
      <button type="button" class="ghost small" data-move="down" aria-label="Move ${COMMUNITY_SECTIONS[key][0]} down">↓</button>
     </div>
    </div>`).join('')}</div>
   <p role="status"></p>
   <button type="submit" class="primary">Save navigation</button>
  </form>`);
 const form=dialog.querySelector('form');
 const list=form.querySelector('[data-module-list]');
 function updateMoveButtons(){
  for(const row of list.children){
   row.querySelector('[data-move="up"]').disabled=!row.previousElementSibling;
   row.querySelector('[data-move="down"]').disabled=!row.nextElementSibling;
  }
 }
 updateMoveButtons();
 list.addEventListener('click',event=>{
  const button=event.target.closest('[data-move]');
  if(!button)return;
  const row=button.closest('[data-module]');
  if(button.dataset.move==='up'&&row.previousElementSibling)list.insertBefore(row,row.previousElementSibling);
  if(button.dataset.move==='down'&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);
  updateMoveButtons();
  (button.disabled?row.querySelector('[data-move]:enabled'):button)?.focus();
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const save=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
  if(save.disabled)return;
  const modules=Array.from(list.children).filter(row=>row.querySelector('input').checked).map(row=>row.dataset.module);
  const userId=state.user?.id;
  save.disabled=true;
  status.textContent='Saving navigation…';
  try{
   const {data,error}=await sb.rpc('community_navigation',{p_community_id:community.id,p_modules:modules});
   if(error)throw error;
   if(state.user?.id!==userId)return;
   community.modules=data;
   if(dialog.open)dialog.close();
   if(state.page==='community'&&state.activeCommunity===community)renderCommunity();
   toast('Community navigation saved.');
  }catch(error){
   status.textContent=errorText(error);
  }finally{
   save.disabled=false;
  }
 });
}

function wiredDrawerGroup(scope,key,label,content,defaultOpen=false){
 if(!content)return '';
 let open=defaultOpen;
 try{const saved=localStorage.getItem('wired:drawer:'+String(state.user?.id||'guest')+':'+scope+':'+key);if(saved!==null)open=saved==='1';}catch{}
 if(content.includes('aria-current="page"'))open=true;
 return '<details class="wired-drawer-group" data-drawer-scope="'+scope+'" data-drawer-section="'+key+'" '+(open?'open':'')+'><summary>'+label+'</summary><div class="wired-drawer-items">'+content+'</div></details>';
}
document.addEventListener('toggle',event=>{
 const section=event.target;
 if(!section.matches?.('details.wired-drawer-group')||!section.isConnected)return;
 try{localStorage.setItem('wired:drawer:'+String(state.user?.id||'guest')+':'+section.dataset.drawerScope+':'+section.dataset.drawerSection,section.open?'1':'0');}catch{}
 if(section.dataset.drawerScope==='community'){
  for(const peer of document.querySelectorAll('details.wired-drawer-group[data-drawer-scope="community"]')){
   if(peer!==section&&peer.dataset.drawerSection===section.dataset.drawerSection&&peer.open!==section.open)peer.open=section.open;
  }
 }
},true);

// ACM-style shortcuts reuse the existing role-checked manager actions.
const MANAGED_COMMUNITY_POST_TYPES=['blog','image','quiz','question','poll','wiki','story'];
async function loadCommunityPostTypes(cid){
 const {data,error}=await sb.from('community_post_type_settings').select('disabled_types').eq('community_id',cid).maybeSingle();
 if(error)throw error;
 return new Set(data?.disabled_types||[]);
}
function openCommunityPostTypes(community){
 if(state.user?.id!==community.owner_id)return;
 const uid=state.user.id,cid=community.id;
 const dialog=openProfileReportDialog('Post Type Controls','<p class="hint">Choose which types members and bots may publish. Existing posts remain visible. Chatrooms and saved drafts are unaffected.</p><form><fieldset disabled><legend>Allowed post types</legend>'+MANAGED_COMMUNITY_POST_TYPES.map(kind=>'<label class="manager-check"><input type="checkbox" name="enabled" value="'+kind+'"> '+escapeHTML(COMMUNITY_POST_CHOICES.find(x=>x[0]===kind)?.[1]||kind)+'</label>').join('')+'<button type="submit" class="primary">Save post types</button></fieldset><p role="status">Loading settings…</p></form>');
 const form=dialog.querySelector('form'),fieldset=form.querySelector('fieldset'),status=form.querySelector('[role="status"]');
 const current=()=>dialog.open&&state.user?.id===uid&&state.activeCommunity?.id===cid;
 void loadCommunityPostTypes(cid).then(disabled=>{
  if(!current())return;
  for(const box of form.querySelectorAll('input'))box.checked=!disabled.has(box.value);
  fieldset.disabled=false;status.textContent='';
 }).catch(e=>{if(current())status.textContent=errorText(e);});
 form.onsubmit=async e=>{
  e.preventDefault();if(!current()||fieldset.disabled)return;
  const disabled_types=[...form.querySelectorAll('input:not(:checked)')].map(b=>b.value);
  fieldset.disabled=true;status.textContent='Saving…';
  try{
   const {error}=await sb.from('community_post_type_settings').upsert({community_id:cid,disabled_types},{onConflict:'community_id'});
   if(error)throw error;
   if(current()){toast('Post type controls saved.');dialog.close();}
  }catch(e){if(current())status.textContent=errorText(e);}
  finally{if(current())fieldset.disabled=false;}
 };
}
function communityContentPermissionEnabled(key){
 if(wiredStaffAccess||state.activeCommunity?.owner_id===state.user?.id)return true;
 const role=['owner','mod'].includes(state.activeCommunityRole)?'leader':state.activeCommunityCurator?'curator':null;
 return !!role&&!(state.communityStaffPermissionSettings?.[role+'_disabled']||[]).includes(key);
}
function openCommunityStaffPermissions(community){
 if(state.user?.id!==community.owner_id)return;
 const uid=state.user.id,cid=community.id;
 const choices=[['feature','Feature and unfeature posts'],['categories','Manage topics and categories'],['wiki','Review wiki submissions'],['curator_flags','Resolve curator post flags'],['warnings','Issue warnings'],['strikes','Issue strikes'],['bans','Ban and unban members'],['content_moderation','Hide, restore and remove posts'],['profile_moderation','Hide and restore member profiles'],['slow_mode','Manage chat slow mode'],['chat_rooms','Manage public chatrooms']];
 const section=(role,label)=>'<fieldset><legend>'+label+'</legend>'+choices.filter(([key])=>role==='curator'?['feature','categories','wiki','curator_flags'].includes(key):key!=='curator_flags').map(([key,title])=>'<label class="manager-check"><input type="checkbox" name="'+role+'" value="'+key+'"> '+escapeHTML(title)+'</label>').join('')+'</fieldset>';
 const dialog=openProfileReportDialog('Staff Permissions','<p class="hint">Choose which existing content and moderation permissions each staff role may use. Curators cannot be granted leader-only powers. Staff appointments and ownership transfers remain owner-controlled. Report escalation and app-wide safeguards are unchanged.</p><form><fieldset disabled>'+section('leader','Leaders')+section('curator','Curators')+'<button class="primary" type="submit">Save permissions</button></fieldset><p role="status">Loading permissions…</p></form>');
 const form=dialog.querySelector('form'),fieldset=form.querySelector('fieldset'),status=form.querySelector('[role="status"]');
 const current=()=>dialog.open&&state.user?.id===uid&&state.activeCommunity?.id===cid&&state.activeCommunity?.owner_id===uid;
 void (async()=>{
  try{
   const {data,error}=await sb.from('community_staff_permission_settings').select('leader_disabled,curator_disabled').eq('community_id',cid).maybeSingle();
   if(error)throw error;
   if(!current())return;
   for(const input of form.querySelectorAll('input'))input.checked=!(data?.[input.name+'_disabled']||[]).includes(input.value);
   fieldset.disabled=false;status.textContent='';
  }catch(error){if(current())status.textContent=errorText(error);}
 })();
 form.onsubmit=async event=>{
  event.preventDefault();if(!current()||fieldset.disabled)return;
  const disabled=role=>[...form.querySelectorAll('input[name="'+role+'"]:not(:checked)')].map(input=>input.value);
  const payload={community_id:cid,leader_disabled:disabled('leader'),curator_disabled:disabled('curator')};
  fieldset.disabled=true;status.textContent='Saving permissions…';
  try{
   const {error}=await sb.from('community_staff_permission_settings').upsert(payload,{onConflict:'community_id'});
   if(error)throw error;
   if(current()){state.communityStaffPermissionSettings=payload;toast('Staff permissions saved.');dialog.close();if(state.managerOpen)renderCommunity();}
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{if(current())fieldset.disabled=false;}
 };
}
function openCommunityPublicRoomManager(community){
 if(!communityContentPermissionEnabled('chat_rooms')){toast('Public chatroom management is disabled for your role.');return;}
 const cid=community.id,uid=state.user?.id;
 const dialog=openProfileReportDialog('Public Chatroom Manager','<p class="hint">Manage community public rooms. Pausing stops new messages, including bot messages. Hiding a member-created room removes it from public discovery and blocks public-directory joins; existing members retain access. Private chats are excluded.</p><label class="field">Search this page<input type="search" data-room-search placeholder="Room name"></label><p role="status">Loading public rooms…</p><div data-managed-public-rooms></div><div class="card-actions"><button type="button" class="ghost" data-room-prev hidden>Previous</button><button type="button" class="ghost" data-room-next hidden>Next</button></div>');
 const host=dialog.querySelector('[data-managed-public-rooms]'),status=dialog.querySelector('[role="status"]'),search=dialog.querySelector('[data-room-search]'),prev=dialog.querySelector('[data-room-prev]'),next=dialog.querySelector('[data-room-next]');
 const current=()=>dialog.open&&state.user?.id===uid&&state.activeCommunity?.id===cid;
 let offset=0,rows=[],busy=false,hasMore=false;
 function draw(){
  const q=search.value.trim().toLowerCase();
  host.innerHTML=rows.filter(r=>String(r.name||'').toLowerCase().includes(q)).map(r=>'<article class="card"><h3>'+escapeHTML(r.name||'Public chat')+'</h3><p class="hint">'+(r.kind==='community'?'Main public chat':'Member-created public room')+' · '+Number(r.members||0)+' members</p><p>'+ (r.paused?'Messages paused':'Messages enabled')+(r.kind!=='community'?' · '+(r.hidden?'Hidden by staff':r.room_listed?'Listed':'Unlisted by creator'):'')+'</p><div class="card-actions"><button type="button" class="ghost small" data-room-action="'+(r.paused?'resume':'pause')+'" data-room-id="'+escapeHTML(r.id)+'">'+(r.paused?'Resume messages':'Pause messages')+'</button>'+(r.kind!=='community'?'<button type="button" class="ghost small" data-room-action="'+(r.hidden?'restore':'hide')+'" data-room-id="'+escapeHTML(r.id)+'">'+(r.hidden?'Remove staff restriction':'Hide from discovery')+'</button>':'')+'</div></article>').join('')||'<p class="empty">No matching public rooms.</p>';
  prev.hidden=offset===0;next.hidden=!hasMore;
 }
 async function load(){
  if(!current()||busy)return;
  busy=true;status.textContent='Loading public rooms…';prev.disabled=next.disabled=true;
  try{
   const {data,error}=await sb.rpc('manage_community_public_rooms',{p_community:cid,p_offset:offset});
   if(error)throw error;
   if(!current())return;
   rows=(data||[]).slice(0,20);hasMore=(data||[]).length>20;draw();status.textContent='Page '+(offset/20+1);
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{busy=false;prev.disabled=next.disabled=false;}
 }
 search.oninput=draw;
 prev.onclick=()=>{if(!busy&&offset>0){offset-=20;void load();}};
 next.onclick=()=>{if(!busy&&hasMore){offset+=20;void load();}};
 host.addEventListener('click',async event=>{
  const b=event.target.closest('[data-room-action]');
  if(!b||busy||!current())return;
  const action=b.dataset.roomAction,id=b.dataset.roomId;
  const reason=await wiredDialog(b.textContent+' — enter a moderation reason.',{input:true,multiline:true,maxLength:500,danger:['hide','pause'].includes(action)});
  if(!current()||busy||!reason?.trim())return;
  busy=true;b.disabled=true;
  try{
   const {error}=await sb.rpc('manage_community_public_rooms',{p_community:cid,p_action:action,p_thread:id,p_reason:reason.trim()});
   if(error)throw error;
   if(current())toast('Public chatroom updated.');
  }catch(error){if(current())toast(errorText(error));}
  finally{busy=false;b.disabled=false;if(current())void load();}
 });
 void load();
}
function communityManagerGroups(community,role=state.activeCommunityRole,curator=state.activeCommunityCurator,userId=state.user?.id){
 const manager=['owner','mod'].includes(role),owner=manager&&!!userId&&community.owner_id===userId;
 if(!manager&&!curator)return [];
 const groups=[];
 if(manager){
  groups.push(['Overview',[['overview','Manager Dashboard'],['statistics','Community Statistics'],['activity','Member Activity']]],
   ['Customize',[...(owner?[['identity','Name & Tagline']]:[]),['appearance','Appearance'],['details','Description & Welcome'],['rules','Guidelines'],['privacy','Privacy & Discovery'],...(owner?[['navigation','Features & Navigation'],['post-types','Post Type Controls']]:[]),['ranks','Rank Titles']]],
   ['Members & staff',[['members','Members & Leaders'],['requests','Join Requests'],...(owner?[['curators','Manage Curators'],['staff-permissions','Staff Permissions'],['staff-invites','Staff Invitations'],['invite-codes','Invite Codes'],['ownership','Transfer Ownership']]:[])]]);
 }
 groups.push(['Content & moderation',[['topics','Topics'],['wiki-categories','Wiki Categories'],['wiki-review','Wiki Submissions'],...(manager?[['moderation','Moderation Tools'],['flags','Flag Center'],['reports','Community Reports'],['bans','Banned Members'],['hidden','Hidden Posts'],['slow','Slow Mode'],['public-rooms','Public Chatroom Manager'],['posts','Content Moderation'],['log','Moderator Activity Log']]:[['curator','Curator Tools']])]]);
 return groups;
}
function communityManagerLinks(community,dashboard=false){
 return communityManagerGroups(community).map(([label,items])=>'<div class="'+(dashboard?'card':'community-side-group')+'"><h3>'+escapeHTML(label)+'</h3><div class="'+(dashboard?'manager-grid':'')+'">'+items.filter(([key])=>!dashboard||key!=='overview').map(([key,title])=>'<button type="button" class="'+(dashboard?'manager-tile ghost':'')+'" data-community-manager-tool="'+key+'" '+(!dashboard&&key==='overview'&&state.managerOpen?'aria-current="page"':'')+'>'+escapeHTML(title)+'</button>').join('')+'</div></div>').join('');
}
document.addEventListener('click',async event=>{
 const button=event.target.closest?.('[data-community-manager-tool]');
 if(!button)return;
 const c=state.activeCommunity,key=button.dataset.communityManagerTool,uid=state.user?.id;
 if(!c||!uid||state.page!=='community'||!communityManagerGroups(c).some(([,items])=>items.some(([id])=>id===key)))return;
 $('communityMenu')?.close();
 try{
  const direct={statistics:()=>openCommunityStaffStatistics(c),activity:()=>openCommunityMemberActivity(c),identity:()=>openCommunityIdentity(c),navigation:()=>openCommunityModules(c),'post-types':()=>openCommunityPostTypes(c),curators:()=>openCommunityCurators(c),'staff-permissions':()=>openCommunityStaffPermissions(c),'staff-invites':()=>openCommunityInvitations('staff-list',c),'invite-codes':()=>openCommunityInvitations('code-list',c),ownership:()=>openCommunityOwnershipHandoff(c),topics:()=>openCommunityCategories(c,'topic'),'wiki-categories':()=>openCommunityCategories(c,'wiki'),'wiki-review':()=>openCommunityWikiCatalog(c),moderation:null,flags:()=>openFlagCenter(c),reports:()=>openMemberProfileReports(c),hidden:()=>openHiddenCommunityPosts(c),slow:()=>openCommunitySlowMode(c),'public-rooms':()=>openCommunityPublicRoomManager(c),curator:()=>openCuratorTools(c)};
  if(typeof direct[key]==='function'){direct[key]();return;}
  if(!state.managerOpen)await openCommunitySection('manager');
  if(state.activeCommunity?.id!==c.id||state.user?.id!==uid||!state.managerOpen)return;
  const anchors={overview:'communityManagerHeading',appearance:'managerCommunityAppearance',details:'managerDescription',rules:'managerRules',privacy:'managerVisibility',ranks:'communityRankForm',members:'communityManagerMembers',requests:'communityManagerRequests',moderation:'communityModerationHeading',bans:'communityManagerBans',posts:'communityManagerPosts',log:'communityManagerLog'};
  const target=$(anchors[key]);
  if(target){target.scrollIntoView({block:'start'});if(target.matches('input,textarea,select,[tabindex]'))target.focus({preventScroll:true});}
 }catch(error){toast(errorText(error));}
});
function communitySidebarMarkup(community){
 const manager=['owner','mod'].includes(state.activeCommunityRole);
 const sectionButton=key=>'<button type="button" data-community-destination="'+key+'" '+
  (state.communityTab===key&&!state.managerOpen?'aria-current="page"':'')+'>'+COMMUNITY_SECTIONS[key][0]+
  (key==='notifications'?'<span class="notification-count" data-community-unread hidden></span>':'')+'</button>';
 const group=(label,keys)=>wiredDrawerGroup('community',label,label,keys.map(sectionButton).join(''),label==='Feeds');
 const modules=communityModules(community);
 return '<div class="community-side-identity">'+(community.icon_url?
  '<img src="'+escapeHTML(community.icon_url)+'" alt="">':'<span aria-hidden="true">W</span>')+
  '<strong>'+escapeHTML(community.name||'Community')+'</strong></div>'+
  '<nav class="community-side-links" aria-label="Community menu">'+
  (state.activeCommunityRole?
   group('Feeds',['overview','featured','latest','compose','wiki','activities','saved'].filter(key=>!COMMUNITY_MODULES.includes(key)||modules.includes(key)))+
   group('Community',['chats','gallery',...['events','members','online','guidelines'].filter(key=>modules.includes(key))])+
   group('Your account',['profile','notifications','settings'])+'<div class="community-side-group"><button type="button" data-my-submitted-reports>My Reports</button></div>'+
   wiredDrawerGroup('community','manager','Community Manager',communityManagerLinks(community),false):
   '<div class="community-side-group"><button type="button" data-community-destination="discover">Browse communities</button></div>')+'</nav>';
}
function updateCommunitySidebar(){
 const workspace=$('communityWorkspace'),sidebar=$('communitySidebar'),trigger=$('communityMenuButton'),drawer=$('communityDrawer');
 if(!workspace||!sidebar||!trigger||!drawer)return;
 const community=state.page==='community'?state.activeCommunity:null;
 const inside=!!(community&&state.activeCommunityRole);
 document.body.classList.toggle('wired-inside-community',inside);
 document.body.classList.toggle('wired-community-space',!!community);
 if(community){
  const accent=communityAccent(community);
  const rgb=accent.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  document.body.style.setProperty('--community-accent',accent);
  document.body.style.setProperty('--community-accent-ink',luminance>.179?'#000':'#fff');
 }else{
  document.body.style.removeProperty('--community-accent');
  document.body.style.removeProperty('--community-accent-ink');
 }
 updateCommunityBackground(community);
 $('communityNavigation').hidden=!community;
 const tabs=$('communitySectionTabs');
 tabs.hidden=!inside;
 if(community){
  $('communityNavigationName').textContent=community.name||'Community';
  const icon=$('communityNavigationIcon');
  icon.hidden=!community.icon_url;
  if(community.icon_url)icon.setAttribute('src',community.icon_url);
  else icon.removeAttribute('src');
  const switcher=$('communitySwitcher');
  const options='<option value="">Switch community</option>'+communitySwitcherGroups(community).map(([label,items])=>
   items.length?'<optgroup label="'+label+'">'+items.map(item=>
    '<option value="'+escapeHTML(item.id)+'">'+escapeHTML(item.name||'Community')+'</option>').join('')+'</optgroup>':''
  ).join('')+'<option value="browse">Browse communities</option>';
  if(switcher.dataset.options!==options){switcher.innerHTML=options;switcher.dataset.options=options;}
 }
 if(inside){
  const sections=communityNavigationTabs(community);
  const markup=sections.map(([key,label])=>'<button type="button" data-community-destination="'+key+'">'+label+'</button>').join('');
  if(tabs.dataset.markup!==markup){tabs.innerHTML=markup;tabs.dataset.markup=markup;}
 }
 const currentTab=state.communityProfileId===state.user?.id&&state.communityTab==='profile'?'profile':
  !state.communityProfileId&&!state.managerOpen?state.communityTab:null;
 for(const button of tabs.querySelectorAll('[data-community-destination]')){
  if(button.dataset.communityDestination===currentTab)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 }
 const activeButton=tabs.querySelector('[aria-current="page"]');
 if(inside&&activeButton){
  const left=activeButton.offsetLeft,right=left+activeButton.offsetWidth;
  if(left<tabs.scrollLeft)tabs.scrollLeft=left;
  else if(right>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=right-tabs.clientWidth;
 }
 workspace.classList.toggle('community-workspace-active',!!community);
 sidebar.hidden=trigger.hidden=!community;
 workspace.style.setProperty('--community-accent',communityAccent(community));
 drawer.style.setProperty('--community-accent',communityAccent(community));
 if(!community){
  if($('communityMenu')?.open)$('communityMenu').close();
  sidebar.textContent=drawer.textContent='';
  return;
 }
 const html=communitySidebarMarkup(community);
 if(sidebar.dataset.markup!==html||!sidebar.firstChild){
  sidebar.dataset.markup=html;
  sidebar.innerHTML=drawer.innerHTML=html;
 }
 updateNotificationBell();
}
async function openCommunitySection(section){
 rememberCommunityFeedScroll();
 const cid=state.activeCommunity?.id;
 if(!cid)return;
 if(!state.activeCommunityRole&&section!=='overview'&&!(state.canFeatureCommunityPosts&&['latest','featured'].includes(section)))return;
 if(section==='manager'&&!['owner','mod'].includes(state.activeCommunityRole))return;
 ++communityProfileRequest;
 if(state.activeThread){
  state.activeThread=null;
  if(state.realtimeChannel){void sb.removeChannel(state.realtimeChannel);state.realtimeChannel=null;}
 }
 try{sessionStorage.removeItem('wired:lastCommunityProfile');}catch{}
 state.communityProfileId=null;
 state.communityTab=section==='manager'?'latest':section;
 state.managerOpen=section==='manager';
 saveWiredRoute();
 if(section==='profile'){
  updateCommunitySidebar();
  $('view').innerHTML='<p class="empty" role="status">Loading your community profile…</p>';
  window.scrollTo({top:0});
  const opened=await openCommunityMemberProfile(state.user.id,cid,()=>state.communityTab==='profile');
  if(opened===false&&state.page==='community'&&state.activeCommunity?.id===cid&&state.communityTab==='profile'){
   $('view').innerHTML='<div class="empty"><p>Could not load your community profile.</p><button class="ghost" type="button" id="retryCommunityProfile">Retry</button></div>';
   $('retryCommunityProfile').addEventListener('click',()=>openCommunitySection('profile'));
  }
  return;
 }
 renderCommunity();
 if(communityFeedScrollPositions.has(communityFeedScrollKey()))restoreCommunityFeedScroll();else window.scrollTo({top:0});
 if(['online','overview','members'].includes(section))void refreshCommunityActivity(false);
 if(section==='chats'){
  await loadThreads();
  await refreshCommunityChatUnread();
  if(isCommunitySection(cid,'chats'))renderCommunityChatList(cid);
 }else if(section==='notifications'){
  try{
   await loadGlobalNotifications();
   if(isCommunitySection(cid,'notifications'))renderCommunityNotifications();
  }catch(error){toast(errorText(error));}
 }
}
function memberChatRoomDirectoryMarkup(scope){
 return '<details class="wired-room-directory" data-room-directory><summary>'+ (scope?'Browse member rooms':'Global Chat Rooms')+'</summary>'+
  '<button type="button" class="primary small" data-room-create>Create chat room</button><p role="status"></p>'+
  '<div class="wired-room-directory-rows" data-room-list></div><button type="button" class="ghost small" data-room-more hidden>Load more</button></details>';
}

function bindMemberChatRoomDirectory(panel,scope){
 if(!panel)return;
 const userId=state.user?.id;
 const current=()=>panel.isConnected&&state.user?.id===userId;
 const list=panel.querySelector('[data-room-list]'),status=panel.querySelector('[role="status"]'),more=panel.querySelector('[data-room-more]');
 let loading=false,loaded=false,offset=0,joining=false;
 async function load(){
  if(!current()||loading)return;
  loading=true;more.disabled=true;
  status.textContent='Loading chat rooms…';
  try{
   const {data,error}=await sb.rpc('list_member_chat_rooms',{p_scope:scope,p_offset:offset});
   if(error)throw error;
   if(!current())return;
   const rooms=data.slice(0,20),paths=[...new Set(rooms.map(room=>room.cover_path).filter(Boolean))];
   const previews=paths.length?await sb.storage.from(CHAT_ROOM_ART_BUCKET).createSignedUrls(paths,3600):{data:[]};
   if(!current())return;
   const covers=new Map((previews.data||[]).filter(image=>image.signedUrl).map(image=>[image.path,image.signedUrl]));
   for(const room of rooms){
    const row=document.createElement('button');
    row.type='button';row.className='wired-room-bar';
    const url=covers.get(room.cover_path);
    row.innerHTML=(url?'<img src="'+escapeHTML(url)+'" loading="lazy" decoding="async" alt="">':'')+
     '<strong>'+escapeHTML(room.room_name)+'</strong>'+
     (room.description?'<small>'+escapeHTML(room.description)+'</small>':'');
    row.onclick=async()=>{
     if(!current()||joining)return;
     joining=true;row.disabled=true;
     try{
      const {data:id,error:joinError}=await sb.rpc('join_member_chat_room',{p_thread_id:room.id});
      if(joinError)throw joinError;
      if(current())await enterMemberChatRoom(id,scope,userId);
     }catch(error){if(current())status.textContent=errorText(error);}
     finally{joining=false;row.disabled=false;}
    };
    list.append(row);
   }
   offset+=rooms.length;
   more.hidden=data.length<=20;
   more.textContent='Load more';
   loaded=true;
   status.textContent=list.childElementCount?'':'No chat rooms yet.';
  }catch(error){
   if(current()){status.textContent=errorText(error);more.hidden=false;more.textContent='Retry';}
  }finally{loading=false;more.disabled=false;}
 }
 panel.querySelector('[data-room-create]').onclick=()=>openCreateMemberChatRoom(scope);
 more.onclick=()=>void load();
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)void load();});
 if(panel.open)void load();
}

async function enterMemberChatRoom(id,scope,userId){
 await loadThreads();
 if(state.user?.id!==userId)return;
 if(scope?!isCommunitySection(scope,'chats'):state.page!=='chats'||state.activeThread)return;
 await openThread(id);
}

function openCreateMemberChatRoom(scope){
 const userId=state.user?.id;
 const dialog=openProfileReportDialog('Create chat room',
  '<form><label class="field">Room name<input name="roomName" required maxlength="80"></label>'+
  '<p class="hint">'+(scope?'Community members can find and join this room.':'Signed-in WIRED members can find and join this room.')+'</p>'+
  '<p role="status"></p><button type="submit" class="primary">Create room</button></form>');
 const form=dialog.querySelector('form'),button=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled||state.user?.id!==userId)return;
  button.disabled=true;
  status.textContent='Creating room…';
  try{
   const {data:id,error}=await sb.rpc('create_member_chat_room',{p_scope:scope,p_name:form.elements.roomName.value});
   if(error)throw error;
   dialog.close();
   if(scope&&state.activeCommunity?.id===scope&&state.communityTab!=='chats')await openCommunitySection('chats');
   await enterMemberChatRoom(id,scope,userId);
  }catch(error){if(dialog.open)status.textContent=errorText(error);else toast(errorText(error));}
  finally{button.disabled=false;}
 };
}

function openMemberChatRoomListing(thread,current){
 const dialog=openProfileReportDialog('Manage chat room',
  '<form><label class="field">Room name<input name="roomName" required maxlength="80" value="'+escapeHTML(thread.room_name)+'"></label>'+
  '<label><input type="checkbox" name="listed" '+(thread.room_listed?'checked':'')+'> List this room for new members to join</label>'+
  '<p role="status"></p><button type="submit" class="primary">Save room</button></form>');
 const form=dialog.querySelector('form'),button=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled||!current())return;
  const name=form.elements.roomName.value.trim(),listed=form.elements.listed.checked;
  button.disabled=true;
  try{
   const {error}=await sb.rpc('set_member_chat_room_listing',{p_thread_id:thread.id,p_name:name,p_listed:listed});
   if(error)throw error;
   Object.assign(thread,{room_name:name,title:name,room_listed:listed});
   if(current()){
    const heading=document.querySelector('.chat-window-title h2');
    if(heading)heading.textContent=name;
    toast('Chat room updated.');
   }
   dialog.close();
  }catch(error){if(dialog.open)status.textContent=errorText(error);}
  finally{button.disabled=false;}
 };
}

const bundledRoomCovers = {
 'bundled/techmythos-neon-shrine': 'assets/community/techmythos-neon-shrine.json'
};
let roomCoverAssetRequests=new Map();
async function resolveRoomArt(paths){
 const distinct=[...new Set(paths.filter(Boolean))];
 const storagePaths=distinct.filter(path=>!Object.hasOwn(bundledRoomCovers,path));
 const signed=storagePaths.length?await sb.storage.from(CHAT_ROOM_ART_BUCKET).createSignedUrls(storagePaths,3600):{data:[]};
 if(signed.error)throw signed.error;
 const images=Object.fromEntries((signed.data||[]).filter(item=>item.signedUrl).map(item=>[item.path,item.signedUrl]));
 for(const path of distinct.filter(path=>Object.hasOwn(bundledRoomCovers,path))){
  if(!roomCoverAssetRequests.has(path)){
   roomCoverAssetRequests.set(path,fetch(bundledRoomCovers[path]).then(async response=>{
    if(!response.ok)throw new Error('Room cover unavailable.');
    const url=await response.json();
    if(typeof url!=='string'||!/^data:image\/webp;base64,[a-z0-9+/=]+$/i.test(url))throw new Error('Invalid room cover.');
    return url;
   }).catch(error=>{roomCoverAssetRequests.delete(path);throw error;}));
  }
  images[path]=await roomCoverAssetRequests.get(path);
 }
 return images;
}

async function applyExistingPublicRoomCover(row,id){
 try{
  const {data,error}=await sb.from('chat_room_appearance').select('cover_path').eq('thread_id',id).maybeSingle();
  if(error||!data?.cover_path||!row.isConnected)return;
  const images=await resolveRoomArt([data.cover_path]);
  if(!images[data.cover_path]||!row.isConnected)return;
  const image=document.createElement('img');
  image.alt='';image.src=images[data.cover_path];image.loading='lazy';
  row.classList.add('wired-room-bar','wired-existing-room-bar');
  row.prepend(image);
 }catch(error){console.warn('Could not load public room cover',error);}
}

let communityChatTab;
function renderCommunityChatList(communityId){
 const host=$('communityChatList');
 if(!host)return;
 const scopedThreads=(state.threads||[]).filter(thread=>String(thread.community_id||thread.communityId||'')===String(communityId));
 const threads=scopedThreads.filter(thread=>thread.kind!=='community').sort((a,b)=>Number(communityUnreadCount(b.id,true)>0)-Number(communityUnreadCount(a.id,true)>0));
 const publicThread=scopedThreads.find(thread=>thread.kind==='community');
 const publicUnread=scopedThreads.filter(thread=>thread.kind==='community').reduce((total,thread)=>total+communityUnreadCount(thread.id,true),0);
 const chatRow=(attributes,title,preview,count,icon='')=>'<button type="button" class="ghost community-chat-row" '+attributes+'>'+
  icon+'<span class="community-chat-row-copy"><strong>'+escapeHTML(title)+'</strong><small>'+escapeHTML(preview)+'</small></span>'+
  (count?'<span class="inbox-unread" aria-label="'+count+' unread messages">'+(count>99?'99+':count)+'</span>':'')+
  '<span aria-hidden="true">›</span></button>';
 const renderCards=items=>items.map(thread=>chatRow('data-open-thread="'+escapeHTML(thread.id)+'"',
  thread.directPeer?.username||thread.title||'Community conversation',thread.last_body||'No messages yet',communityUnreadCount(thread.id,true),
  inboxConversationIcon(thread,inboxCommunity(thread)))).join('');
 host.innerHTML='<div class="wired-community-section-heading"><h2>Community Chats</h2></div>'+
  '<div class="community-chat-switcher" role="group" aria-label="Community chat views">'+
  '<button type="button" class="ghost" data-chat-tab="mine" aria-controls="communityMyChats">My Chats</button>'+
  '<button type="button" class="ghost" data-chat-tab="rooms" aria-controls="communityPublicRooms">Public Rooms</button></div>'+
  '<section id="communityMyChats"><div class="community-chat-list-tools">'+
  '<button type="button" class="ghost small" id="communityChatMembers">Find a member</button></div>'+
  globalChatSearchMarkup(threads.length?'<div class="community-chat-rows">'+renderCards(threads)+'</div>':'<p class="hint">No community conversations yet.</p>')+'</section>'+
  '<section id="communityPublicRooms">'+
  chatRow('id="openPublicCommunityChat"',publicThread?.public_chat_name||'Public chat',publicThread?.public_chat_description||'Join the community conversation',publicUnread)+
  memberChatRoomDirectoryMarkup(communityId)+'</section>';
 const directory=host.querySelector('[data-room-directory]');
 const tabs=host.querySelectorAll('[data-chat-tab]');
 const selectTab=tab=>{
  communityChatTab={communityId,userId:state.user?.id,tab};
  tabs.forEach(button=>{
   const active=button.dataset.chatTab===tab;
   button.setAttribute('aria-pressed',String(active));
   $(button.getAttribute('aria-controls')).hidden=!active;
  });
  if(tab==='rooms')directory.open=true;
 };
 tabs.forEach(button=>button.onclick=()=>selectTab(button.dataset.chatTab));
 selectTab(communityChatTab?.communityId===communityId&&communityChatTab.userId===state.user?.id?
  communityChatTab.tab:threads.length?'mine':'rooms');
 host.querySelector('#communityChatMembers').addEventListener('click',()=>openCommunitySection('members'));
 const publicRow=host.querySelector('#openPublicCommunityChat');
 publicRow.addEventListener('click',()=>openCommunityChat(communityId));
 if(publicThread)void applyExistingPublicRoomCover(publicRow,publicThread.id);
 if(['owner','mod'].includes(state.activeCommunityRole)){
  const remove=document.createElement('button');remove.type='button';remove.className='chat-delete';remove.textContent='Delete Public Chat';remove.style.marginTop='10px';
  host.querySelector('#openPublicCommunityChat').after(remove);
  remove.onclick=async()=>{
   if(!await wiredDialog('Permanently delete the public chat and all its messages for everyone? A new empty public chat can be opened later.'))return;
   remove.disabled=true;
   try{const result=await api('/communities/'+encodeURIComponent(communityId)+'/delete-public-chat','POST',{});if(!result.ok)throw new Error('Deletion not confirmed.');const deleted=new Set(result.deleted||[]);state.threads=state.threads.filter(t=>!deleted.has(t.id));if(deleted.has(state.activeThread))state.activeThread=null;await loadThreads();if(String(state.activeCommunity?.id)===String(communityId))renderCommunityChatList(communityId);toast('Public chat deleted.');}catch(e){toast(errorText(e));}finally{remove.disabled=false;}
  };
 }
 bindGlobalChatCards(host);
 bindGlobalChatSearch(host,threads,renderCards);
 bindMemberChatRoomDirectory(directory,communityId);
}
function renderCommunityNotifications(){
 const host=$('communityNotificationList');
 if(host)renderNotifications(state.activeCommunity.id,host);
}
const communityMenuTriggers=[$('communityMenuButton')];
$('communitySwitcher').addEventListener('change',event=>{
 const id=event.target.value;
 event.target.value='';
 if(id==='browse'){nav('all-communities');return;}
 if(state.activeCommunity&&communitySwitcherGroups(state.activeCommunity).some(([,items])=>items.some(c=>c.id===id))){
  void openCommunity(id,'overview').catch(error=>toast(errorText(error)));
 }
});
communityMenuTriggers.forEach(trigger=>trigger.addEventListener('click',()=>{
 $('communityMenu').showModal();
 trigger.setAttribute('aria-expanded','true');
}));
$('communityMenu').addEventListener('close',()=>communityMenuTriggers.forEach(trigger=>trigger.setAttribute('aria-expanded','false')));
$('communityMenu').addEventListener('click',event=>{if(event.target===$('communityMenu'))$('communityMenu').close();});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-community-destination]');
 if(!button)return;
 if($('communityMenu')?.open)$('communityMenu').close();
 const destination=button.dataset.communityDestination;
 if(destination==='global'){goGlobalHome();return;}
 if(destination==='discover'){nav('all-communities');return;}
 if(destination==='store'){nav('store');return;}
 if(destination==='points'){void openPointsHistory();return;}
 if(destination==='curator-tools'){
  if(state.activeCommunityCurator)openCuratorTools(state.activeCommunity);
  return;
 }
 if(destination==='moderation'){
  void openCommunitySection('manager').then(()=>{
   const heading=$('communityModerationHeading');
   heading?.focus({preventScroll:true});
   heading?.scrollIntoView({block:'start'});
  }).catch(error=>toast(errorText(error)));
  return;
 }
 if(destination==='public-chat'){
  const id=state.activeCommunity?.id;
  if(id&&state.activeCommunityRole){
   openCommunitySection('chats').then(()=>{
    if(isCommunitySection(id,'chats'))return openCommunityChat(id);
   }).catch(error=>toast(errorText(error)));
  }
  return;
 }
 openCommunitySection(destination).catch(error=>toast(errorText(error)));
});
function communityFeedPosts(tab,posts,collections){
 const sorted=posts.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 if(tab==='featured'||tab==='saved'){
  const order=collections[tab];
  return sorted.filter(post=>order.has(post.id)).sort((a,b)=>Date.parse(order.get(b.id))-Date.parse(order.get(a.id)));
 }
 if(tab==='wiki')return sorted.filter(isCommunityWiki);
 if(tab==='activities')return sorted.filter(post=>['poll','quiz'].includes(post.kind));
 return sorted;
}
async function loadCommunityFeaturingFeed(communityId){
 const {data,error}=await sb.from('posts').select('id,title,body,created_at,media_urls:metadata->media_urls,media_url:metadata->>media_url')
  .eq('community_id',communityId).eq('removed',false).order('created_at',{ascending:false});
 if(error)throw error;
 return data||[];
}
function communityPostFeatureButton(post){
 const collections=state.communityPostCollections;
 if(!state.canFeatureCommunityPosts||!collections||collections.loading||collections.error)return '';
 const featured=collections.featured.has(post.id);
 return '<button type="button" class="ghost small" data-post-collection="featured" data-post-id="'+escapeHTML(post.id)+
  '" aria-pressed="'+featured+'">'+(featured?'Unpin announcement':'Pin announcement')+'</button>';
}
function communityFeaturingCard(post){
 const mediaUrls=Array.isArray(post.media_urls)?post.media_urls:(post.media_url?[post.media_url]:[]);
 const media=communityPostMediaMarkup(mediaUrls,post.title);
 return '<article class="card post"><h3>'+escapeHTML(post.title||'Post')+'</h3>'+
  (post.body?'<p>'+escapeHTML(post.body)+'</p>':'')+media+communityPostFeatureButton(post)+'</article>';
}
async function loadCommunityPostCollections(communityId){
 const [featured,saved]=await Promise.all([
  sb.from('community_featured_posts').select('post_id,featured_at,posts!inner(community_id)').eq('posts.community_id',communityId).order('featured_at',{ascending:false}),
  sb.from('community_saved_posts').select('post_id,saved_at,posts!inner(community_id)').eq('posts.community_id',communityId).order('saved_at',{ascending:false})
 ]);
 return {
  featured:new Map((featured.data||[]).map(row=>[row.post_id,row.featured_at])),
  saved:new Map((saved.data||[]).map(row=>[row.post_id,row.saved_at])),
  error:featured.error||saved.error
 };
}
async function toggleCommunityPostCollection(button){
 const type=button.dataset.postCollection,postId=button.dataset.postId;
 const community=state.activeCommunity;
 const communityId=community?.id;
 const userId=state.user?.id;
 const collections=state.communityPostCollections;
 const collection=collections[type];
 const remove=button.getAttribute('aria-pressed')==='true';
 if(button.disabled||!userId||!communityId||!collection)return;
 const table=type==='featured'?'community_featured_posts':'community_saved_posts';
 button.disabled=true;
 try{
  const result=remove?await sb.from(table).delete().eq('post_id',postId):
   await sb.from(table).insert({post_id:postId});
  if(result.error&&result.error.code!=='23505')throw result.error;
  const updated=await loadCommunityPostCollections(communityId);
  if(updated.error)throw updated.error;
  if(state.page==='community'&&state.activeCommunity===community&&state.user?.id===userId&&state.communityPostCollections===collections){
   Object.assign(collections,updated);
   if(!!updated[type].has(postId)===remove)toast('The post action could not be confirmed.');
   if(state.communityTab!=='compose'&&!state.managerOpen&&!sessionStorage.getItem('wired:lastCommunityProfile'))renderCommunity();
  }
 }catch(error){toast(errorText(error));}
 finally{button.disabled=false;}
}
async function openCommunity(id,section='latest',{restoreThreadId}={}){
 try{
  ++communityProfileRequest;
  ++wiredThreadOpenSequence;
  if(state.realtimeChannel){void sb.removeChannel(state.realtimeChannel);state.realtimeChannel=null;}
  state.activeThread=null;
  state.communityProfileId=null;
  const c=state.communities.find(x=>x.id===id)||{id,name:'Community'};state.activeCommunity=c;state.page='community';try{sessionStorage.setItem('wired:lastPage','community');sessionStorage.setItem('wired:lastCommunity',id);}catch(e){}state.activeCommunityRole=null;state.canFeatureCommunityPosts=false;state.activeCommunityCurator=false;state.communityStaffPermissionSettings=null;state.joinRequests=[];state.managerOpen=false;
  state.communityTab=section!=='profile'&&Object.hasOwn(COMMUNITY_SECTIONS,section)?section:'latest';
  updateCommunityNavigation();
  saveWiredRoute();
  state.communityPostCollections={featured:new Map(),saved:new Map(),loading:true,error:null};
  state.communityFeedError=null;
  state.communityFeedLoading=true;
  state.posts=[];
  state.moderationMembers=[];
  state.moderationWarnings=[];
  state.moderationReports=[];
  state.moderationActions=[];
  state.moderationBans=[];
  document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
  const collections=state.communityPostCollections;
  const isCurrent=()=>state.page==='community'&&state.activeCommunity===c&&state.communityPostCollections===collections;
  const [role,featureAccess,navigation,curator,staffSettings]=await Promise.all([
   api('/communities/'+encodeURIComponent(id)+'/role'),
   sb.rpc('can_feature_community_posts',{p_community_id:id}),
   sb.rpc('community_navigation',{p_community_id:id}),
   sb.rpc('is_community_curator',{p_community_id:id}),
   sb.from('community_staff_permission_settings').select('leader_disabled,curator_disabled').eq('community_id',id).maybeSingle()
  ]);
  if(!isCurrent())return;
  state.activeCommunityCurator=curator.data===true;
  state.communityStaffPermissionSettings=staffSettings.error?null:staffSettings.data;
  if(!navigation.error)c.modules=navigation.data;
  if(featureAccess.error)console.warn('Community post featuring permission unavailable',featureAccess.error);
  state.canFeatureCommunityPosts=featureAccess.data===true;
  state.activeCommunityAppOwner=role.app_owner===true;c.is_banned=!!role.is_banned;state.activeCommunityRole=role.role||((c.owner_id&&state.user?.id===c.owner_id)?'owner':null);state.communityCheckinState={checked_in_today:false,points:0,streak:0};state.communityLeaderboard=[];state.leaderboardOpen=false;
  if(!state.activeCommunityRole&&!(state.canFeatureCommunityPosts&&['latest','featured'].includes(state.communityTab)))state.communityTab='overview';
  if(state.communityTab==='overview'){renderCommunity();window.scrollTo({top:0});}
  else if(['latest','featured','wiki','activities','saved'].includes(state.communityTab))renderCommunity();
  void refreshCommunityActivity(false);
  if(restoreThreadId&&state.activeCommunityRole&&state.communityTab==='chats'){
   $('view').innerHTML='<p class="empty" role="status">Reopening your conversation…</p>';
   await loadThreads();
   if(!isCurrent()||!isCommunitySection(id,'chats'))return;
   const thread=state.threads.find(item=>item.id===restoreThreadId&&(item.community_id||item.communityId)===id);
   if(thread)await openThread(thread.id,{restoring:true});
   if(!isCurrent())return;
   if(!state.activeThread&&isCommunitySection(id,'chats'))renderCommunity();
  }
  async function loadCommunityDetails(){
  await loadCommunityRankTitles(id);if(!isCurrent())return;
  if(state.activeCommunityRole){
   const initialCheckin=state.communityCheckinState;
   try{
    const checkin=await api('/communities/'+encodeURIComponent(id)+'/checkin');
    if(isCurrent()&&state.communityCheckinState===initialCheckin)state.communityCheckinState=checkin;
   }catch(checkinError){console.warn('Community check-in status unavailable',checkinError);}
  }
  if(!isCurrent())return;
  if(state.activeCommunityRole||state.canFeatureCommunityPosts){
   try{
    const posts=state.activeCommunityRole?await loadCommunityFeed(id):await loadCommunityFeaturingFeed(id);
    if(!isCurrent())return;
    state.posts=posts;
   }catch(error){
    if(!isCurrent())return;
    state.communityFeedError=error;
   }
  }
  state.communityFeedLoading=false;
  if(!state.activeThread)renderCommunity();
  if(!restoreThreadId&&state.activeCommunityRole&&state.communityTab==='chats'&&!wiredBackBusy&&!wiredRestoringRoute){
   await Promise.all([loadThreads(),refreshCommunityChatUnread()]);
   if(isCurrent()&&isCommunitySection(id,'chats'))renderCommunityChatList(id);
  }
  if(!state.activeCommunityRole&&!state.canFeatureCommunityPosts)return;
  void loadCommunityPostCollections(id).catch(error=>({...collections,error})).then(result=>{
   if(!isCurrent())return;
   Object.assign(collections,result,{loading:false});
   if(!['compose','profile'].includes(state.communityTab)&&!state.managerOpen&&!$('closeLocalProfile')&&!$('backChats'))renderCommunity();
  });
  if(!state.activeCommunityRole)return;
  try{
  if(state.activeCommunityRole){if(['owner','mod'].includes(state.activeCommunityRole)){const q=await api('/communities/'+encodeURIComponent(id)+'/requests');state.joinRequests=q.items||[];await loadModerationData(id);}else{const {data:members,error:membersError}=await sb.from('community_members').select('user_id,role,banned,banned_until,profiles(username,avatar_url)').eq('community_id',id).order('joined_at',{ascending:true});if(membersError)throw membersError;state.moderationMembers=(members||[]).map(m=>({user_id:m.user_id,role:m.role,banned:!!m.banned&&(!m.banned_until||new Date(m.banned_until)>new Date()),username:m.profiles?.username||'WIRED member',avatar_url:m.profiles?.avatar_url||null}));const {data:warnings,error}=await sb.from('moderation_warnings').select('id,reason,created_at').eq('community_id',id).eq('user_id',state.user.id).order('created_at',{ascending:false}).limit(20);if(error)throw error;state.moderationWarnings=warnings||[];}}
  }catch(error){console.warn('Community member tools unavailable',error);}
  if(!isCurrent())return;
  if(state.activeCommunityRole&&state.moderationMembers.length){
   try{
    const {data:locals,error:localError}=await sb.from('community_profiles').select('user_id,nickname,avatar_url').eq('community_id',id);
    if(localError)throw localError;
    const byId=new Map((locals||[]).map(p=>[p.user_id,p]));
    state.moderationMembers=state.moderationMembers.map(m=>{
     const local=byId.get(m.user_id);
     return {...m,username:local?.nickname||m.username,avatar_url:local?.avatar_url||m.avatar_url};
    });
   }catch(profileError){console.warn('Community identities unavailable',profileError);}
  }
  await loadCommunityMemberLevels(id);
  if(isCurrent()&&state.communityTab==='members'&&communityDirectoryRows()===undefined)void refreshCommunityDirectory(c);
  if(isCurrent()&&!['compose','profile'].includes(state.communityTab)&&!$('closeLocalProfile')&&!$('backChats'))renderCommunity();
  }
  if(restoreThreadId)void loadCommunityDetails().catch(error=>console.warn('Community details unavailable',error));
  else await loadCommunityDetails();
 }catch(e){toast(errorText(e));}
}
function isCommunityWiki(post){
 return (post.kind||post.post_type||post.type)==='wiki';
}
function wikiMedia(post){
 const urls=Array.isArray(post.metadata?.media_urls)?post.metadata.media_urls:[post.metadata?.media_url];
 return urls.filter(url=>typeof url==='string'&&/^https?:\/\//i.test(url));
}
function wikiCoverMarkup(post){
 const cover=wikiMedia(post)[0];
 return '<span class="wiki-cover">'+(cover?'<img src="'+escapeHTML(cover)+'" alt="" loading="lazy">':
  '<span class="wiki-cover-placeholder" aria-hidden="true">▤</span>')+'</span>';
}
function wikiTileMarkup(post){
 return '<button type="button" class="wiki-tile" data-open-wiki="'+escapeHTML(post.id)+'">'+wikiCoverMarkup(post)+
  '<strong>'+escapeHTML(post.title||'Untitled wiki')+'</strong></button>';
}
function openCommunityCurators(community){
 const dialog=openProfileReportDialog('Manage Curators','<p role="status">Loading Curators…</p><div data-curator-list></div>');
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-curator-list]');
 const members=state.moderationMembers.filter(member=>member.role==='member'&&!member.banned);
 async function update(button){
  status.textContent='Loading Curators…';
  try{
   const {data,error}=await sb.rpc('manage_community_curators',button?{
    p_community_id:community.id,p_user_id:button.dataset.curatorUser,p_enabled:button.dataset.grant==='true'
   }:{p_community_id:community.id});
   if(error)throw error;
   if(!dialog.open)return;
   const assigned=new Set(data||[]);
   list.innerHTML=members.map(member=>'<div class="moderation-row"><b>'+escapeHTML(member.username||'WIRED member')+
    '</b><button class="ghost small" type="button" data-curator-user="'+escapeHTML(member.user_id)+'" data-grant="'+
    !assigned.has(member.user_id)+'">'+(assigned.has(member.user_id)?'Remove Curator':'Make Curator')+'</button></div>').join('')||
    '<p>No active members available.</p>';
   status.textContent=button?'Curator role updated.':'';
  }catch(error){status.textContent=errorText(error);}
 }
 let busy=false;
 list.addEventListener('click',async event=>{
  const button=event.target.closest('[data-curator-user]');
  if(!button||busy)return;
  busy=true;
  button.disabled=true;
  try{await update(button);}
  finally{busy=false;button.disabled=false;}
 });
 void update();
}
function openCuratorTools(community){
 if(!communityContentPermissionEnabled('curator_flags')){if(communityContentPermissionEnabled('wiki'))openCommunityWikiCatalog(community);else toast('Curator flag review is disabled by the community owner.');return;}
 const dialog=openProfileReportDialog('Curator Tools',
  '<button class="ghost" type="button" data-curator-wiki>Review wiki submissions</button>'+
  '<h3>Flagged posts</h3><p role="status">Loading flags…</p><div data-curator-flags></div>');
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-curator-flags]');
 dialog.querySelector('[data-curator-wiki]').onclick=()=>{dialog.close();openCommunityWikiCatalog(community);};
 async function load(){
  const {data,error}=await sb.rpc('review_community_post_flags',{p_community_id:community.id});
  if(error)throw error;
  list.innerHTML=(data||[]).map(report=>'<div class="moderation-row"><div><b>'+escapeHTML(report.title||'Post')+
   '</b><p>'+escapeHTML(report.reason||'Flagged post')+'</p></div><button class="ghost small" type="button" data-curator-resolve="'+
   escapeHTML(report.id)+'">Resolve</button><button type="button" class="ghost small" data-curator-escalate="'+escapeHTML(report.id)+'">Escalate Report</button></div>').join('')||'<p>No open post flags.</p>';
  status.textContent='';
 }
 list.addEventListener('click',async event=>{
  const escalate=event.target.closest('[data-curator-escalate]');
  if(escalate){openReportEscalation('reports',escalate.dataset.curatorEscalate,community,load);return;}
  const button=event.target.closest('[data-curator-resolve]');
  if(!button||button.disabled)return;
  button.disabled=true;
  try{
   const {error}=await sb.rpc('review_community_post_flags',{p_community_id:community.id,p_report_id:button.dataset.curatorResolve});
   if(error)throw error;
   await load();
  }catch(error){status.textContent=errorText(error);}
  finally{button.disabled=false;}
 });
 void load().catch(error=>{status.textContent=errorText(error);});
}
function openCommunityCategories(community,kind){
 const staff=(['owner','mod'].includes(state.activeCommunityRole)||state.activeCommunityCurator)&&communityContentPermissionEnabled('categories');
 const dialog=openProfileReportDialog(kind==='wiki'?'Wiki categories':'Community topics',
  '<p role="status">Loading categories…</p><div data-category-content></div>');
 const status=dialog.querySelector('[role="status"]'),host=dialog.querySelector('[data-category-content]');
 const user=state.user?.id;
 const current=()=>dialog.open&&state.activeCommunity?.id===community.id&&state.user?.id===user;
 const rpc=(action,args={})=>sb.rpc('community_content_categories',{p_community_id:community.id,p_action:action,...args});
 const postOptions=(items)=>items.map(post=>'<option value="'+escapeHTML(post.id)+'">'+escapeHTML(post.title||'Post')+'</option>').join('');
 let busy=false;
 async function load(){
  const {data,error}=await rpc('list');
  if(error)throw error;
  if(!current())return;
  const categories=data.categories.filter(item=>item.kind===kind);
  const posts=state.posts;
  status.textContent='';
  host.innerHTML=(categories.length?categories.map(category=>'<section class="card"><h3>'+escapeHTML(category.name)+'</h3>'+
   (kind==='topic'?(posts.filter(post=>data.topics[post.id]===category.id).map(post=>
    '<button type="button" class="ghost small" data-topic-post="'+escapeHTML(post.id)+'">'+escapeHTML(post.title||'Post')+'</button>').join('')||'<p>No posts in this topic.</p>'):'')+
   (staff?'<form data-category-action="rename" data-category-id="'+escapeHTML(category.id)+'"><label class="field">Category name<input name="name" required maxlength="48" value="'+escapeHTML(category.name)+'"></label><div class="card-actions"><button class="ghost small" type="submit">Rename</button><button class="ghost small" type="button" data-delete-category="'+escapeHTML(category.id)+'">Delete empty category</button></div></form>':'')+'</section>').join(''):'<p>No categories yet.</p>')+
   (staff?'<form data-category-action="create"><label class="field">New category<input name="name" maxlength="48" required></label><button class="primary" type="submit">Add category</button></form>':'')+
   (staff&&kind==='topic'&&posts.length&&(categories.length||Object.keys(data.topics).length)?
    '<form data-category-action="assign"><h3>Organize a post</h3><label class="field">Post<select name="post" required>'+postOptions(posts)+'</select></label>'+
    '<label class="field">Topic<select name="category"><option value="">No topic</option>'+categories.map(category=>'<option value="'+escapeHTML(category.id)+'">'+escapeHTML(category.name)+'</option>').join('')+
    '</select></label><button type="submit" class="primary">Save topic</button></form>':'');
 }
 async function change(action,args){
  if(busy||!current())return;
  busy=true;
  status.textContent='Saving…';
  try{
   const {error}=await rpc(action,args);
   if(error)throw error;
   await load();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{busy=false;}
 }
 host.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target,fields=new FormData(form);
  void change(form.dataset.categoryAction,{p_kind:kind,p_name:fields.get('name'),
   p_category_id:form.dataset.categoryId||fields.get('category')||null,p_post_id:fields.get('post')});
 });
 host.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  if(button.dataset.deleteCategory)void change('delete',{p_category_id:button.dataset.deleteCategory});
  if(button.dataset.topicPost){
   dialog.close();
   void revealCommunityPost(community.id,button.dataset.topicPost,'latest',user).catch(error=>toast(errorText(error)));
  }
 });
 void load().catch(error=>{if(current())status.textContent=errorText(error);});
}
function openCommunityWikiCatalog(community){
 const dialog=openProfileReportDialog('Wiki catalog','<div role="status">Loading the catalog…</div><div data-catalog-entries></div>');
 const status=dialog.querySelector('[role="status"]'),host=dialog.querySelector('[data-catalog-entries]');
 const communityId=community.id,userId=state.user.id;
 const current=()=>dialog.open&&state.activeCommunity?.id===communityId&&state.user?.id===userId;
 const staff=(['owner','mod'].includes(state.activeCommunityRole)||state.activeCommunityCurator)&&communityContentPermissionEnabled('wiki');
 const request=(action,postId=null,category=null)=>sb.rpc('community_wiki_catalog',{
  p_community_id:communityId,p_action:action,p_post_id:postId,p_category:category
 });
 async function load(){
  const [{data,error},categoryResult]=await Promise.all([
   request('list'),sb.rpc('community_content_categories',{p_community_id:communityId})
  ]);
  if(!current())return;
  if(categoryResult.error){status.textContent=errorText(categoryResult.error);return;}
  const wikiCategories=categoryResult.data.categories.filter(category=>category.kind==='wiki');
  if(error){status.textContent=errorText(error);return;}
  const posts=new Map(state.posts.filter(isCommunityWiki).map(post=>[post.id,post]));
  const rows=data.filter(row=>posts.has(row.post_id));
  const approved=rows.filter(row=>row.status==='approved');
  const pending=rows.filter(row=>row.status==='pending');
  const own=Array.from(posts.values()).filter(post=>post.author_id===userId&&!rows.some(row=>row.post_id===post.id));
  const categories=Array.from(new Set(approved.map(row=>row.category))).sort((a,b)=>a.localeCompare(b));
  status.textContent='';
  host.innerHTML=((['owner','mod'].includes(state.activeCommunityRole)||state.activeCommunityCurator)&&communityContentPermissionEnabled('categories')?'<button type="button" class="ghost" data-manage-wiki-categories>Manage wiki categories</button>':'')+
   (categories.length?categories.map(category=>'<section><h3>'+escapeHTML(category)+'</h3>'+
   approved.filter(row=>row.category===category).map(row=>'<div class="moderation-row">'+wikiTileMarkup(posts.get(row.post_id))+
   (staff?'<button type="button" class="ghost small" data-catalog-action="remove" data-post="'+escapeHTML(row.post_id)+'">Remove from catalog</button>':'')+'</div>').join('')+'</section>').join(''):'<p>No approved wiki entries yet.</p>')+
   (staff?'<section><h3>Pending review</h3>'+(pending.map(row=>'<div class="moderation-row">'+wikiTileMarkup(posts.get(row.post_id))+
   '<span>'+escapeHTML(row.category)+'</span><div class="card-actions">'+
   ['approve','decline'].map(action=>'<button type="button" class="ghost small" data-catalog-action="'+action+'" data-post="'+escapeHTML(row.post_id)+'">'+(action==='approve'?'Approve':'Decline')+'</button>').join('')+'</div></div>').join('')||'<p>No submissions to review.</p>')+'</section>':
   pending.length?'<p>Awaiting review: '+pending.map(row=>escapeHTML(posts.get(row.post_id).title)).join(', ')+'</p>':'')+
   (own.length&&wikiCategories.length?'<form><h3>Submit a wiki</h3><label class="field">Wiki entry<select name="post" required>'+
   own.map(post=>'<option value="'+escapeHTML(post.id)+'">'+escapeHTML(post.title)+'</option>').join('')+
   '</select></label><label class="field">Category<select name="category" required>'+
   wikiCategories.map(category=>'<option>'+escapeHTML(category.name)+'</option>').join('')+'</select></label>'+
   '<button class="primary" type="submit">Submit for review</button></form>':
    own.length?'<p>Staff must add a wiki category before members can submit entries.</p>':'');
 }
 let busy=false;
 async function change(action,postId,category){
  if(busy||!current())return;
  busy=true;
  status.textContent='Saving…';
  try{
   const {error}=await request(action,postId,category);
   if(error)throw error;
   await load();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{busy=false;}
 }
 host.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  if(button.hasAttribute('data-manage-wiki-categories')){
   dialog.close();
   openCommunityCategories(community,'wiki');
  }else if(button.dataset.catalogAction){
   void change(button.dataset.catalogAction,button.dataset.post,null);
  }else if(button.dataset.openWiki){
   const postId=button.dataset.openWiki;
   dialog.close();
   openCommunityWiki(state.posts.filter(isCommunityWiki),postId,refreshCommunityPosts);
  }
 });
 host.addEventListener('submit',event=>{
  event.preventDefault();
  const fields=new FormData(event.target);
  void change('submit',fields.get('post'),fields.get('category'));
 });
 void load().catch(error=>{if(current())status.textContent=errorText(error);});
}
function openCommunityWiki(entries,id,onPostChange){
 const index=entries.findIndex(post=>post.id===id);
 if(index===-1||!state.activeCommunityRole||$('communityWikiReader'))return;
 const communityId=state.activeCommunity.id,userId=state.user.id;
 const dialog=document.createElement('dialog');
 dialog.id='communityWikiReader';
 dialog.className='wiki-reader';
 dialog.setAttribute('aria-labelledby','communityWikiTitle');
 let selected=index;
 let saved=null;
 let busy=false;
 function draw(){
  const post=entries[selected],title=post.title||'Untitled wiki',liked=post.my_reactions?.includes('like');
  dialog.dataset.wikiId=post.id;
  const likes=Number(post.reaction_counts?.like)||0;
  dialog.innerHTML='<header class="wiki-reader-nav"><button class="ghost small" type="button" data-wiki-close autofocus>← Back</button>'+
   '<button class="ghost small" type="button" data-wiki-share>Share</button>'+communityPostActions(post)+'</header>'+
   '<div class="wiki-reader-content"><header class="wiki-reader-hero">'+wikiCoverMarkup(post)+
   '<h2 id="communityWikiTitle">'+escapeHTML(title)+'</h2><p>By '+escapeHTML(post.authorName||post.username||'WIRED member')+'</p></header>'+
   '<section class="wiki-reader-about"><h3>About</h3><div class="wiki-reader-body">'+
   (post.body?'<p>'+escapeHTML(post.body)+'</p>':'')+
   wikiMedia(post).slice(1).map(url=>'<img src="'+escapeHTML(url)+'" alt="Wiki attachment" loading="lazy">').join('')+
   '</div></section><div class="wiki-reader-comments">'+profileCommentsMarkup(post.author_id,post.comments,'post')+'</div></div>'+
   '<footer class="wiki-reader-actions">'+(post.author_id&&post.author_id!==userId?'<button class="ghost small" type="button" data-wiki-gift>Send gift</button>':'')+
   '<button class="ghost small" type="button" data-wiki-like aria-pressed="'+!!liked+'">♡ Like · '+likes+'</button>'+
   '<button class="ghost small" type="button" data-wiki-save '+(saved?'aria-pressed="'+saved.has(post.id)+'"':'disabled')+'>'+
   (saved?.has(post.id)?'Unsave':'Save')+'</button>'+
   communityPostFeatureButton(post)+'<button class="ghost small" type="button" data-wiki-next '+(selected+1>=entries.length?'disabled':'')+'>Next entry →</button></footer>';
  bindCommunityPostComments(dialog.querySelector('.profile-comments'),post,async ()=>{
   const posts=await loadCommunityFeed(communityId);
   const updated=posts.find(item=>item.id===post.id);
   if(!dialog.isConnected||!updated)return;
   post.comments=updated.comments;
   if(entries[selected]!==post)return;
   const scroll=dialog.querySelector('.wiki-reader-content').scrollTop;
   draw();
   dialog.querySelector('.wiki-reader-content').scrollTop=scroll;
  });
 }
 dialog.addEventListener('click',async event=>{
  const button=event.target.closest('.wiki-reader-nav button,.wiki-reader-actions button');
  if(!button)return;
  const post=entries[selected];
  if(button.dataset.postCollection==='featured'){
   await toggleCommunityPostCollection(button);
   if(dialog.isConnected&&entries[selected]===post){
    const scroll=dialog.querySelector('.wiki-reader-content').scrollTop;
    draw();
    dialog.querySelector('.wiki-reader-content').scrollTop=scroll;
    dialog.querySelector('[data-post-collection="featured"]')?.focus();
   }
   return;
  }
  if(button.hasAttribute('data-flag-post')){openCommunityPostFlag(post);return;}
  if(button.dataset.ownPostAction){
   openOwnCommunityPostAction(post,button.dataset.ownPostAction,editing=>{
    if(editing)draw();
    else dialog.close();
    onPostChange?.();
   });
   return;
  }
  if(button.hasAttribute('data-wiki-close')){dialog.close();return;}
  if(busy)return;
  if(button.hasAttribute('data-wiki-next')){
   selected++;
   draw();
   saveWiredRoute();
   dialog.querySelector('[data-wiki-close]').focus();
   return;
  }
  if(button.hasAttribute('data-wiki-gift')){
   dialog.close();
   void openGiftShopForProfile(post.author_id,post.authorName||post.username||'WIRED member',communityId);
   return;
  }
  busy=true;
  button.disabled=true;
  try{
   if(button.hasAttribute('data-wiki-share')){
    await shareCommunityPost(communityId,post,'wiki');
   }else if(button.hasAttribute('data-wiki-like')){
    const previous=post.my_reactions?.includes('like')||false;
    const result=await api('/posts/'+encodeURIComponent(post.id)+'/reactions','POST',{reaction:'like'});
    const active=!!result.active;
    const reactions=(post.my_reactions||[]).filter(reaction=>reaction!=='like');
    post.my_reactions=active?[...reactions,'like']:reactions;
    post.reaction_counts={...post.reaction_counts,like:Math.max(0,(Number(post.reaction_counts?.like)||0)+Number(active)-Number(previous))};
    button.setAttribute('aria-pressed',String(active));
    button.textContent='♡ Like · '+post.reaction_counts.like;
   }else if(button.hasAttribute('data-wiki-save')&&saved){
    const table=sb.from('community_saved_posts');
    const wasSaved=saved.has(post.id);
    const result=wasSaved?await table.delete().eq('post_id',post.id):await table.insert({post_id:post.id});
    if(result.error&&result.error.code!=='23505')throw result.error;
    const collection=state.activeCommunity?.id===communityId?state.communityPostCollections?.saved:null;
    for(const list of new Set([saved,collection])){
     if(wasSaved)list?.delete(post.id);
     else list?.set(post.id,new Date().toISOString());
    }
    button.setAttribute('aria-pressed',String(!wasSaved));
    button.textContent=wasSaved?'Save':'Unsave';
   }
  }catch(error){if(error.name!=='AbortError')toast(errorText(error));}
  finally{busy=false;button.disabled=false;}
 });
 dialog.addEventListener('close',()=>{
  dialog.remove();
  saveWiredRoute();
  if(state.page==='community'&&state.activeCommunity?.id===communityId&&!state.communityProfileId&&state.communityTab==='saved')renderCommunity();
 },{once:true});
 draw();
 document.body.append(dialog);
 dialog.showModal();
 saveWiredRoute();
 void loadCommunityPostCollections(communityId).then(collection=>{
  if(!dialog.isConnected)return;
  if(collection.error)throw collection.error;
  saved=collection.saved;
  const button=dialog.querySelector('[data-wiki-save]');
  const isSaved=saved.has(entries[selected].id);
  button.disabled=false;
  button.setAttribute('aria-pressed',String(isSaved));
  button.textContent=isSaved?'Unsave':'Save';
 }).catch(error=>console.warn('Wiki save status unavailable',error));
}

async function shareCommunityPost(communityId,post,kind='post'){
 const url=new URL(location.pathname,location.origin);
 url.searchParams.set('community',communityId);
 url.searchParams.set(kind,post.id);
 if(navigator.share){
  try{await navigator.share({title:post.title||'WIRED post',url:url.href});return;}
  catch(error){if(error.name==='AbortError')return;}
 }
 await navigator.clipboard.writeText(url.href);
 toast(kind==='wiki'?'Wiki link copied.':'Post link copied.');
}

async function openSharedCommunityPost(){
 const url=new URL(location.href);
 const communityId=url.searchParams.get('community');
 const wikiId=url.searchParams.get('wiki');
 const postId=wikiId||url.searchParams.get('post');
 const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
 if(!uuid.test(communityId||'')||!uuid.test(postId||''))return false;
 if(!state.user){openAuth();return false;}
 const userId=state.user.id;
 const revealed=await revealCommunityPost(communityId,postId,wikiId?'wiki':'latest',userId,()=>location.href===url.href);
 if(revealed){
  url.searchParams.delete('community');
  url.searchParams.delete('wiki');
  url.searchParams.delete('post');
  history.replaceState(history.state,'',url);
 }
 return true;
}

async function revealCommunityPost(communityId,postId,section,userId,stillCurrent=()=>true){
 await openCommunity(communityId,section);
 if(state.user?.id!==userId||state.page!=='community'||state.activeCommunity?.id!==communityId||!stillCurrent())return false;
 const entries=communityFeedPosts(section,state.posts,state.communityPostCollections);
 const index=entries.findIndex(post=>post.id===postId);
 if(!state.activeCommunityRole||index<0){
  toast(section==='wiki'?'This wiki entry is unavailable.':'This post is unavailable.');
 }else if(section==='wiki'){
  openCommunityWiki(entries,postId);
 }else{
  wiredFeedPage={scope:communityFeedPageScope(userId,communityId,section),page:Math.floor(index/COMMUNITY_FEED_PAGE_SIZE)};
  renderCommunity();
  $('view').querySelector('[data-community-post="'+CSS.escape(postId)+'"]')?.scrollIntoView({block:'center'});
 }
 return true;
}

async function revealCommunityHomePost(community,postId,section){
 try{
  await openCommunitySection(section);
  if(!isCommunitySection(community.id,section))return;
  const entries=communityFeedPosts(section,state.posts,state.communityPostCollections);
  const pinned=section==='latest'?new Set(pinnedCommunityAnnouncements().map(post=>post.id)):new Set();
  const index=entries.filter(post=>!pinned.has(post.id)).findIndex(post=>post.id===postId);
  if(index>=0){
   wiredFeedPage={scope:communityFeedPageScope(state.user?.id,community.id,section),page:Math.floor(index/COMMUNITY_FEED_PAGE_SIZE)};
   renderCommunity();
  }
  const post=$('view').querySelector('[data-community-post="'+CSS.escape(postId)+'"]');
  post?.scrollIntoView({block:'start'});
 }catch(error){toast(errorText(error));}
}

function communityPostActions(post){
 if(!state.user?.id||!state.activeCommunityRole)return '';
 if(post.author_id!==state.user.id)return '<details class="community-post-options"><summary aria-label="Post options">⋯</summary><div class="community-post-option-buttons"><button type="button" class="ghost small" data-flag-post>Flag Post</button></div></details>';
 return '<details class="community-post-options"><summary aria-label="Post options">⋯</summary><div class="community-post-option-buttons">'+
  '<button type="button" class="ghost small" data-own-post-action="edit">Edit post</button>'+
  '<button type="button" class="chat-delete" data-own-post-action="delete">Delete post</button></div></details>';
}

function openOwnCommunityPostAction(post,action,onSuccess){
 const community=state.activeCommunity,author=state.user?.id;
 if(!community||!author||post.author_id!==author||!state.activeCommunityRole||$('communityPostActionDialog'))return;
 const editing=action==='edit';
 const dialog=document.createElement('dialog');
 dialog.id='communityPostActionDialog';
 dialog.className='wired-dialog';
 dialog.setAttribute('aria-labelledby','communityPostActionTitle');
 dialog.innerHTML='<h2 id="communityPostActionTitle">'+(editing?'Edit post':'Delete post?')+'</h2><form>'+
  (editing?'<label class="field">Title<input name="title" required maxlength="120"></label><label class="field">Content<textarea name="body" maxlength="10000" rows="6"></textarea></label>':
   '<p>This permanently deletes the post and its comments.</p>')+
  '<p class="hint" role="status"></p><div class="wired-dialog-actions"><button type="button" class="ghost">Cancel</button>'+
  '<button type="submit" class="'+(editing?'primary':'wired-dialog-danger')+'">'+(editing?'Save changes':'Delete post')+'</button></div></form>';
 const form=dialog.querySelector('form'),cancel=form.querySelector('[type="button"]'),submit=form.querySelector('[type="submit"]');
 const status=form.querySelector('[role="status"]');
 if(editing){
  form.elements.title.value=post.title||'';
  form.elements.body.value=post.body||'';
 }
 const isCurrent=()=>state.page==='community'&&state.activeCommunity===community&&state.user?.id===author;
 cancel.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('cancel',event=>{if(submit.disabled)event.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  if(!isCurrent()){dialog.close();return;}
  const changes=editing?{title:form.elements.title.value.trim(),body:form.elements.body.value.trim()}:null;
  if(editing&&!changes.title){status.textContent='Enter a title.';return;}
  submit.disabled=cancel.disabled=true;
  status.textContent='';
  try{
   const posts=sb.from('posts');
   const mutation=editing?posts.update(changes):posts.delete();
   const {data,error}=await mutation.eq('id',post.id).eq('author_id',author).eq('community_id',community.id)
    .eq('removed',false).select('id').maybeSingle();
   if(error)throw error;
   if(!data)throw new Error('This post is no longer available.');
  }catch(error){
   status.textContent=errorText(error);
   submit.disabled=cancel.disabled=false;
   return;
  }
  dialog.close();
  toast(editing?'Post updated.':'Post deleted.');
  if(!isCurrent())return;
  if(editing){
   Object.assign(post,changes);
   const current=state.posts.find(item=>item.id===post.id);
   if(current)Object.assign(current,changes);
  }else{
   state.posts=state.posts.filter(item=>item.id!==post.id);
   state.communityPostCollections?.saved.delete(post.id);
   state.communityPostCollections?.featured.delete(post.id);
  }
  onSuccess?.(editing);
  if(!$('closeLocalProfile')&&!$('backChats'))renderCommunity();
 });
 document.body.appendChild(dialog);
 dialog.showModal();
}

function communityPostMediaMarkup(urls,title){
 const images=urls.filter(url=>typeof url==='string'&&/^https?:\/\//i.test(url));
 if(!images.length)return '';
 const visible=Math.min(images.length,3);
 return '<div class="wired-post-images wired-post-images-'+visible+'" data-post-images="'+escapeHTML(JSON.stringify(images))+'" data-image-title="'+escapeHTML(title||'Post images')+'">'+
  images.slice(0,visible).map((url,index)=>{
   const remaining=index===visible-1?images.length-visible:0;
   return '<button type="button" data-open-post-image="'+index+'" aria-label="Open image '+(index+1)+' of '+images.length+'">'+
    '<img decoding="async" src="'+escapeHTML(url)+'" alt="" loading="lazy">'+
    (remaining?'<span class="wired-post-image-count" aria-hidden="true">+'+remaining+'</span>':'')+'</button>';
  }).join('')+'</div>';
}

document.addEventListener('click',event=>{
 const trigger=event.target.closest('[data-open-post-image]');
 const gallery=trigger?.closest('[data-post-images]');
 if(!gallery)return;
 const urls=JSON.parse(gallery.dataset.postImages);
 let index=Number(trigger.dataset.openPostImage);
 const dialog=openProfileReportDialog(gallery.dataset.imageTitle,
  '<div class="wired-post-image-viewer"><img alt="" draggable="false"></div>'+
  (urls.length>1?'<div class="wired-post-image-controls"><button type="button" class="ghost" data-image-previous>Previous</button><span role="status"></span><button type="button" class="ghost" data-image-next>Next</button></div>':''));
 dialog.classList.add('wired-post-image-dialog');
 const viewer=dialog.querySelector('.wired-post-image-viewer'),image=viewer.querySelector('img');
 const previous=dialog.querySelector('[data-image-previous]'),next=dialog.querySelector('[data-image-next]');
 function show(){
  image.src=urls[index];
  image.alt='Post image '+(index+1)+' of '+urls.length;
  if(previous){dialog.querySelector('[role="status"]').textContent=(index+1)+' / '+urls.length;}
 }
 function step(delta){
  const target=index+delta;
  if(target>=0&&target<urls.length){index=target;show();}
 }
 if(previous){
  previous.onclick=()=>step(-1);
  next.onclick=()=>step(1);
  dialog.addEventListener('keydown',key=>{
   if(key.key==='ArrowLeft'||key.key==='ArrowRight'){
    key.preventDefault();step(key.key==='ArrowLeft'?-1:1);
   }
  });
  let swipe;
  viewer.addEventListener('pointerdown',pointer=>{
   if(!pointer.isPrimary||pointer.pointerType==='mouse')return;
   swipe={id:pointer.pointerId,x:pointer.clientX,y:pointer.clientY};
   viewer.setPointerCapture(pointer.pointerId);
  });
  viewer.addEventListener('pointerup',pointer=>{
   if(swipe?.id!==pointer.pointerId)return;
   const dx=pointer.clientX-swipe.x,dy=pointer.clientY-swipe.y;
   swipe=null;
   if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))step(dx<0?1:-1);
  });
  viewer.addEventListener('pointercancel',()=>{swipe=null;});
 }
 dialog.addEventListener('close',()=>{if(trigger.isConnected)trigger.focus();},{once:true});
 show();
});

function communityPostImages(post){
 const metadata=post.metadata;
 return Array.isArray(metadata?.media_urls)?metadata.media_urls:metadata?.media_url?[metadata.media_url]:[];
}

function renderPostCard(p){
 const options=Array.isArray(p.metadata?.options)?p.metadata.options:[],votes=(p.vote_counts||[]),total=votes.reduce((a,n)=>a+n,0);
 const wiki=isCommunityWiki(p);
 const media=wiki?wikiTileMarkup(p):communityPostMediaMarkup(communityPostImages(p),p.title);
 let interactive='';
 if(p.kind==='poll'){
  interactive='<div class="poll-options">'+options.map((o,i)=>{const n=votes[i]||0,percent=total?Math.round(n/total*100):0;return '<button class="poll-option '+(p.my_vote===i?'selected':'')+'" data-vote-post="'+escapeHTML(p.id)+'" data-vote-option="'+i+'"><span>'+escapeHTML(o)+'</span><span class="poll-result">'+n+' · '+percent+'%</span><span class="poll-bar" style="width:'+percent+'%"></span></button>';}).join('')+'</div><p class="hint">'+(p.my_vote===null?'Vote to see community results':'Your vote is recorded · '+total+' vote(s)')+'</p>';
 }else if(p.kind==='quiz'&&Array.isArray(p.metadata?.questions)){
  const questions=p.metadata.questions,result=state.quizResults?.[p.id];
  if(result){
   const rows=questions.map((q,i)=>{const r=result.results?.[i]||{},correctText=q.options?.[r.correct_index]||'Unavailable';return '<article class="quiz-result-question"><b>'+(i+1)+'. '+escapeHTML(q.prompt)+'</b><p class="'+(r.correct?'quiz-answer-correct':'quiz-answer-wrong')+'">'+(r.correct?'✓ Correct':'✕ Incorrect')+' · Correct answer: '+escapeHTML(correctText)+'</p></article>';}).join('');
   interactive='<section class="quiz-results"><div class="quiz-score"><span>YOUR SCORE</span><strong>'+Number(result.score)+' / '+Number(result.total)+'</strong><small>'+Math.round(Number(result.score)/Math.max(1,Number(result.total))*100)+'% correct</small></div>'+rows+'<button type="button" class="ghost small" data-quiz-retake="'+escapeHTML(p.id)+'">Retake quiz</button></section>';
  }else{
   interactive='<form class="quiz-run-form" data-quiz-submit="'+escapeHTML(p.id)+'"><div data-quiz-setup><label class="field">Play mode<select data-quiz-mode><option value="classic">Classic · no timer</option><option value="timed">Timed · 10 seconds per question</option><option value="hell">Hell Mode · 5 seconds and flipped answers</option></select></label><p data-quiz-attempt-status role="status"></p><button type="button" class="primary" data-quiz-start>Start quiz</button></div><div data-quiz-play hidden><p data-quiz-progress role="status"></p><p data-quiz-clock role="timer" hidden></p><ol class="quiz-run-questions">'+questions.map((q,i)=>'<li class="quiz-run-question"><b>'+escapeHTML(q.prompt)+'</b><div class="quiz-run-options">'+(q.options||[]).map((option,j)=>'<label class="quiz-run-option"><input type="radio" name="quiz-answer-'+i+'" value="'+j+'" required><span>'+escapeHTML(option)+'</span></label>').join('')+'</div></li>').join('')+'</ol><button type="button" class="ghost" data-quiz-back>Back</button> <button type="button" class="primary" data-quiz-next>Next</button> <button class="primary" type="submit">Submit quiz</button></div></form>';
  }
  interactive+='<button type="button" class="ghost small" data-quiz-rankings="'+escapeHTML(p.id)+'">Quiz rankings</button>';
 }else if(p.kind==='quiz'){
  interactive='<div class="poll-options">'+options.map((o,i)=>'<button class="poll-option '+(p.my_vote===i?'selected':'')+'" data-vote-post="'+escapeHTML(p.id)+'" data-vote-option="'+i+'"><span>'+escapeHTML(o)+'</span></button>').join('')+'</div><p class="hint">Legacy quiz · choose an answer</p>';
 }
 const icons={like:'👍',love:'❤️',laugh:'😂',wow:'😮',support:'🤝'};
 const reactions=Object.keys(icons).map(r=>'<button type="button" aria-label="React '+r+'" class="reaction '+(p.my_reactions?.includes(r)?'selected':'')+'" data-react-post="'+escapeHTML(p.id)+'" data-reaction="'+r+'">'+icons[r]+' '+(p.reaction_counts?.[r]||0)+'</button>').join('');
 const collections=state.communityPostCollections;
 const actions='<div class="community-post-actions"><button type="button" class="ghost small" data-share-community-post>Share post</button>'+
  (collections&&!collections.loading&&!collections.error?
  '<button type="button" class="ghost small" data-post-collection="saved" data-post-id="'+escapeHTML(p.id)+'" aria-pressed="'+collections.saved.has(p.id)+'">'+(collections.saved.has(p.id)?'Unsave':'Save post')+'</button>'+
  communityPostFeatureButton(p):'')+'</div>';
 const name=escapeHTML(p.authorName||p.username||'WIRED member');
 const avatar='<span class="post-author-avatar wired-presence-avatar">'+(p.authorAvatar?
  '<img src="'+escapeHTML(p.authorAvatar)+'" alt="" loading="lazy">':'W')+accountPresenceMarkup(p.author_id)+'</span>';
 const identity=avatar+'<span class="wired-post-author-copy"><strong>'+name+'</strong><small>'+escapeHTML(new Date(p.created_at).toLocaleString())+'</small></span>';
 const author=p.author_id?
  '<button type="button" class="post-author" data-profile-id="'+escapeHTML(p.author_id)+'">'+identity+'</button>':
  '<span class="post-author">'+identity+'</span>';
 return '<article class="card post" data-community-post="'+escapeHTML(p.id)+'"><div class="post-author-row">'+author+(p.id_verified?'<span class="hint">✓ Verified</span>':'')+communityPostActions(p)+'</div>'+(wiki?'':'<h3 class="wired-post-title">'+escapeHTML(p.title||'Post')+'</h3>')+(!wiki&&p.body?'<p class="wired-post-body">'+escapeHTML(p.body)+'</p>':'')+media+interactive+'<footer class="community-post-footer"><div class="post-reactions">'+reactions+'</div>'+actions+'</footer>'+profileCommentsMarkup(p.author_id,p.comments,'post')+'</article>';
}
let communityDirectoryResult=null;
let communityDirectoryRequest=null;

function communityDirectoryRows(){
 const result=communityDirectoryResult;
 return result&&result.communityId===state.activeCommunity?.id&&result.userId===state.user?.id?result.rows:undefined;
}

function communityDirectoryOnlineMarkup(rows,levels){
 const online=rows.filter(member=>member.online);
 return '<strong class="community-directory-online-count"><span class="wired-online-dot" aria-hidden="true"></span> Members online ('+online.length+')</strong>'+
  (online.length?'<div class="community-directory-online-list">'+online.map(member=>
   '<button type="button" data-directory-profile="'+escapeHTML(member.user_id)+'">'+communityAvatarWithBadge(member.avatar_url,{...member,...levels.get(member.user_id),user_id:member.user_id})+
   '<span class="community-directory-name">'+escapeHTML(member.username||'WIRED member')+aiBotBadge(member)+'</span></button>').join('')+'</div>':
   '<p class="hint">No members are online.</p>');
}

function communityDirectoryMarkup(){
 const rows=communityDirectoryRows();
 if(rows===undefined)return '<p class="empty" role="status">Loading community members…</p>';
 if(rows===null)return '<div class="empty"><p>Could not load community members.</p><button type="button" class="ghost" data-directory-retry>Retry</button></div>';
 const levels=new Map(state.moderationMembers.map(member=>[member.user_id,member]));
 const leaders=rows.filter(member=>['owner','mod'].includes(member.role)).sort((a,b)=>Number(b.role==='owner')-Number(a.role==='owner'));
 const recent=rows.filter(member=>member.on_page);
 const {page,memberCount,recentCount}=communityDirectoryResult;
 const last=Math.max(0,Math.ceil(recentCount/30)-1);
 const paging=last?'<div class="section-head"><button type="button" class="ghost" data-directory-page="prev" '+(page===0?'disabled':'')+'>← Previous</button><span>Page '+(page+1)+' of '+(last+1)+'</span><button type="button" class="ghost" data-directory-page="next" '+(page===last?'disabled':'')+'>Next →</button></div>':'';

 const group=(label,members)=>members.length?'<h3>'+label+'</h3><ul>'+members.map(member=>{
  const id=escapeHTML(member.user_id),name=escapeHTML(member.username||'WIRED member');
  const role=member.role==='owner'?'Owner':member.role==='mod'?'Moderator':'';
  return '<li><button type="button" class="community-directory-profile" data-directory-profile="'+id+'">'+
   communityAvatarWithBadge(member.avatar_url,{...member,...levels.get(member.user_id),user_id:member.user_id})+
   '<span class="community-directory-name"><strong>'+name+'</strong>'+aiBotBadge(member)+(role?'<small>'+role+'</small>':'')+'</span></button>'+
   (member.user_id===state.user.id?'':'<button type="button" class="ghost small community-directory-follow" data-directory-follow="'+id+'">'+
    (member.following?'Unfollow':'Follow')+'</button>')+'</li>';
 }).join('')+'</ul>':'';
 return '<details class="community-directory-activity" open><summary>Who’s online</summary>'+
  '<div data-directory-online>'+communityDirectoryOnlineMarkup(rows,levels)+'</div></details>'+
  '<h2>All Members ('+memberCount+')</h2>'+group('Leaders',leaders)+group('Recently Joined',recent)+paging+
  (rows.length?'':'<p class="hint">No members yet.</p>');
}

async function refreshCommunityDirectory(community,periodic=false,requestedPage){
 const userId=state.user?.id;
 if(!userId||!state.activeCommunityRole||state.communityTab!=='members'||state.managerOpen)return;
 const current=communityDirectoryRows()===undefined?null:communityDirectoryResult;
 if(periodic&&communityDirectoryRequest?.community===community&&communityDirectoryRequest.userId===userId)return;
 const request={community,userId};
 communityDirectoryRequest=request;
 let data,error;
 try{
  ({data,error}=await sb.rpc('get_community_member_directory_page',{p_community_id:community.id,p_page:requestedPage??current?.page??0}));
 }catch(failure){error=failure;}
 if(!error&&Array.isArray(data?.rows)&&communityDirectoryRequest===request){
  const ids=[...new Set(data.rows.map(member=>member.user_id).filter(Boolean))];
  const batches=Array.from({length:Math.ceil(ids.length/100)},(_,index)=>ids.slice(index*100,(index+1)*100));
  const results=await Promise.allSettled(batches.map(async batch=>{
   const {data:profiles,error:profileError}=await sb.from('profiles').select('id,is_test_bot').in('id',batch);
   if(profileError)throw profileError;
   return profiles||[];
  }));
  const flags=new Map(results.flatMap(result=>result.status==='fulfilled'?result.value.map(profile=>[profile.id,profile.is_test_bot]):[]));
  const previousFlags=new Map((current?.rows||[]).map(member=>[member.user_id,member.is_test_bot]));
  data.rows=data.rows.map(member=>({...member,is_test_bot:flags.get(member.user_id)??previousFlags.get(member.user_id)??false}));
 }
 if(communityDirectoryRequest!==request)return;
 communityDirectoryRequest=null;
 if(state.page!=='community'||state.activeCommunity!==community||state.user?.id!==userId||state.communityTab!=='members'||state.managerOpen)return;
 const directory=$('communityMemberDirectory');
 if(!directory)return;
 const previous=communityDirectoryRows();
 const rows=!error&&Array.isArray(data?.rows)?data.rows:null;
 if(!rows&&previous){
  if(!periodic)toast('Could not load community members. Try again.');
  return;
 }
 const result={communityId:community.id,userId,rows,page:data?.page??0,memberCount:data?.member_count??0,recentCount:data?.recent_count??0};
 if(periodic&&previous&&rows){
  // Preserve in-flight Follow actions and keyboard focus during presence updates.
  const previousById=new Map(previous.map(member=>[member.user_id,member]));
  const updated=rows.map(member=>({...member,following:previousById.get(member.user_id)?.following??member.following}));
  const rosterChanged=result.page!==current?.page||result.memberCount!==current?.memberCount||result.recentCount!==current?.recentCount||updated.length!==previous.length||updated.some((member,index)=>{
   const old=previous[index];
   return !old||['user_id','role','username','avatar_url','on_page','is_test_bot','online'].some(key=>member[key]!==old[key]);
  });
  communityDirectoryResult={...result,rows:updated};
  if(rosterChanged){directory.innerHTML=communityDirectoryMarkup();return;}
  const host=directory.querySelector('[data-directory-online]');
  if(host&&!host.contains(document.activeElement)){
   const levels=new Map(state.moderationMembers.map(member=>[member.user_id,member]));
   const markup=communityDirectoryOnlineMarkup(updated,levels);
   if(host.dataset.renderedMarkup!==markup){host.innerHTML=markup;host.dataset.renderedMarkup=markup;}
  }
  return;
 }
 communityDirectoryResult=result;
 directory.innerHTML=communityDirectoryMarkup();
}

async function setCommunityProfileFollow(communityId,userId,memberId,following){
 const query=sb.from('community_profile_follows');
 const {error}=following?
  await query.upsert({community_id:communityId,follower_id:userId,following_id:memberId},
   {onConflict:'community_id,follower_id,following_id',ignoreDuplicates:true}):
  await query.delete().eq('community_id',communityId).eq('follower_id',userId).eq('following_id',memberId);
 if(error)throw error;
}

async function handleCommunityDirectoryClick(event,community){
 const pager=event.target.closest('[data-directory-page]');
 if(pager&&!pager.disabled){
  const page=communityDirectoryResult.page+(pager.dataset.directoryPage==='next'?1:-1);
  pager.disabled=true;
  try{await refreshCommunityDirectory(community,false,page);}
  finally{if(pager.isConnected)pager.disabled=false;}
  return;
 }

 const profile=event.target.closest('[data-directory-profile]');
 if(profile){void openCommunityMemberProfile(profile.dataset.directoryProfile);return;}
 if(event.target.closest('[data-directory-retry]')){void refreshCommunityDirectory(community);return;}
 const button=event.target.closest('[data-directory-follow]');
 const member=button&&communityDirectoryRows()?.find(row=>row.user_id===button.dataset.directoryFollow);
 if(!member||button.disabled)return;
 const following=!member.following;
 button.disabled=true;
 try{
  await setCommunityProfileFollow(community.id,state.user.id,member.user_id,following);
  if(state.activeCommunity!==community)return;
  const currentMember=communityDirectoryRows()?.find(row=>row.user_id===member.user_id);
  if(currentMember)currentMember.following=following;
  const currentButton=Array.from($('communityMemberDirectory')?.querySelectorAll('[data-directory-follow]')||[])
   .find(candidate=>candidate.dataset.directoryFollow===member.user_id);
  if(currentButton)currentButton.textContent=following?'Unfollow':'Follow';
 }catch(error){toast(errorText(error));}
 finally{button.disabled=false;}
}

let communityActivityRequest=null;
let communityActivityResult=null;

async function refreshCommunityActivity(periodic=true){
 const community=state.activeCommunity;
 const userId=state.user?.id;
 if(!userId||!community?.id||state.page!=='community'||document.hidden)return;
 if(!state.activeCommunityRole&&state.communityTab!=='overview')return;
 if(communityActivityRequest?.community===community&&communityActivityRequest.userId===userId)return;
 const request={community,userId};
 communityActivityRequest=request;
 try{
  const {data,error}=await sb.rpc('get_community_activity',{p_community_id:community.id});
  if(communityActivityRequest!==request||state.page!=='community'||state.activeCommunity!==community||state.user?.id!==userId)return;
  communityActivityResult={community,userId,data:error?null:data};
  if(error)console.warn('Community activity unavailable',error);
  updateCommunityActivityDisplay(community);
  await refreshCommunityDirectory(community,periodic);
 }finally{
  if(communityActivityRequest===request)communityActivityRequest=null;
 }
}

function updateCommunityActivityDisplay(community){
 const online=$('communityOnlineCount'),activity=$('communityActivityLabel'),meter=$('communityActivityMeter');
 if(!online||!activity||!meter)return;
 const result=communityActivityResult?.community===community&&communityActivityResult.userId===state.user?.id?communityActivityResult:null;
 if(!result)return;
 if(!result.data){
  online.textContent='Online count unavailable';
  activity.textContent='Activity unavailable';
  meter.hidden=true;
  return;
 }
 const {online:count,active_today:active}=result.data;
 const level=active>=15?3:active>=5?2:active>=1?1:0;
 online.textContent=count.toLocaleString()+' '+(count===1?'member':'members')+' online';
 activity.textContent=['Quiet','Low','Moderate','High'][level]+' activity · '+active.toLocaleString()+' active in the past 24 hours';
 meter.value=level;
 meter.hidden=false;
}

function communityActivityMarkup(){
 return '<div class="card wired-community-overview-stats"><div><span class="wired-online-dot" aria-hidden="true"></span><strong id="communityOnlineCount" role="status">Checking who is online…</strong></div>'+
  '<div><strong id="communityActivityLabel">Checking activity…</strong><meter id="communityActivityMeter" min="0" max="3" value="0" aria-label="Community activity level" hidden></meter></div></div>';
}

function communityNavigationTabs(community){
 const modules=communityModules(community);
 return [
  ['overview','Home'],
  ...(modules.includes('featured')?[['featured','Featured']]:[]),
  ['latest','Latest'],['chats','Chats'],['gallery','Photos'],
  ...['wiki','activities','events'].filter(key=>modules.includes(key)).map(key=>[key,COMMUNITY_SECTIONS[key][0]])
 ];
}

function pinnedCommunityAnnouncements(){
 const collections=state.communityPostCollections;
 if(state.communityFeedLoading||state.communityFeedError||!collections||collections.loading||collections.error)return [];
 return communityFeedPosts('featured',state.posts,collections);
}
function communityHomePosts(posts,title,destination){
 if(!posts.length)return '';
 const latest=destination==='latest';
 const visible=latest?posts:posts.slice(0,3);
 return '<section class="community-home-posts"><div class="wired-community-section-heading"><h2>'+title+'</h2>'+
  '<button type="button" class="ghost small" data-community-destination="'+destination+'">View all</button></div>'+
  '<div class="community-home-post-grid'+(latest?' community-home-latest-grid':'')+'">'+visible.map(post=>{
   const image=communityPostImages(post).find(url=>typeof url==='string'&&/^https?:\/\//i.test(url));
   return '<button type="button" class="ghost community-home-post" data-community-home-post="'+escapeHTML(post.id)+'" data-home-feed="'+destination+'">'+
    (image?'<img src="'+escapeHTML(image)+'" alt="" loading="lazy" decoding="async">':'')+
    '<span><strong>'+escapeHTML(post.title||'Untitled post')+'</strong>'+
    (post.authorName||post.username?'<small>'+escapeHTML(post.authorName||post.username)+'</small>':'')+'</span></button>';
  }).join('')+'</div></section>';
}

function renderCommunityOverview(community,view,joined){
 const canEnter=joined&&!community.is_banned;
 const action=community.is_banned?'You are banned from this community.'
  :joined?'<button type="button" class="primary" data-community-destination="compose">New post</button>'
  :community.join_request_status==='pending'?'Your join request is waiting for approval.'
  :'<button type="button" class="primary" id="communityOverviewJoin">'+(community.visibility==='private'?'Request to Join':'Join Community')+'</button>';
 const modules=communityModules(community);
 const featured=canEnter&&modules.includes('featured')?pinnedCommunityAnnouncements():[];
 const latest=canEnter&&!state.communityFeedLoading&&!state.communityFeedError?communityFeedPosts('latest',state.posts,state.communityPostCollections):[];
 const links=[['chats','Chat Rooms'],['gallery','Photos'],...['members','wiki','guidelines']
  .filter(key=>modules.includes(key)).map(key=>[key,COMMUNITY_SECTIONS[key][0]])];
 view.innerHTML='<section class="wired-community-overview">'+communityHeaderMarkup(community,joined,null)+
  communityActivityMarkup()+
  '<div class="wired-community-overview-action">'+action+communityPinMarkup(community,state.user?.id)+
  (canEnter?'<button type="button" class="ghost" id="communityCheckinBtn" '+(state.communityCheckinState?.checked_in_today?'disabled':'')+'>'+
   (state.communityCheckinState?.checked_in_today?'Checked in today':'Check In')+'</button>':'')+
  (!joined&&state.canFeatureCommunityPosts?'<button type="button" class="ghost" id="communityOverviewFeature">Manage featured posts</button>':'')+'</div>'+
  (canEnter?'<nav class="community-home-links" aria-label="Community shortcuts">'+links.map(([key,label])=>
   '<button type="button" class="ghost" data-community-destination="'+key+'">'+label+'</button>').join('')+'</nav>':'')+
  (community.description?.trim()||community.welcome_message&&canEnter?'<section class="community-home-about"><h2>About</h2>'+
   (community.description?.trim()?'<p class="wired-community-description">'+escapeHTML(community.description.trim())+'</p>':'')+
   (canEnter&&community.welcome_message?'<p class="wired-community-description">'+escapeHTML(community.welcome_message)+'</p>':'')+'</section>':'')+
  communityHomePosts(featured,'Featured Posts','featured')+
  communityHomePosts(latest,'Latest Posts','latest')+'</section>';
 $('backDiscover')?.addEventListener('click',()=>wiredRouteHistory.length?wiredGoBack():nav('all-communities'));
 $('communityOverviewFeature')?.addEventListener('click',()=>openCommunitySection('latest'));
 $('communityOverviewJoin')?.addEventListener('click',event=>joinCommunity(community.id,event.currentTarget));
 $('communityCheckinBtn')?.addEventListener('click',doCommunityCheckin);
 view.querySelectorAll('[data-community-home-post]').forEach(button=>button.onclick=()=>{
  void revealCommunityHomePost(community,button.dataset.communityHomePost,button.dataset.homeFeed);
 });
 updateCommunityActivityDisplay(community);
}

window.setInterval(()=>void refreshCommunityActivity(),30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshCommunityActivity();});

const COMMUNITY_FEED_PAGE_SIZE=20;
let wiredFeedPage={scope:'',page:0};
const communityFeedScrollPositions=new Map();
function communityFeedScrollKey(){
 if(state.page!=='community'||!state.user?.id||!state.activeCommunityRole||state.managerOpen||!['latest','featured','wiki','activities','saved'].includes(state.communityTab))return '';
 return JSON.stringify([state.user.id,state.activeCommunity?.id,state.communityTab,wiredFeedPage.page]);
}
function rememberCommunityFeedScroll(){
 const key=communityFeedScrollKey(),view=$('view');
 if(!key||view?.dataset.feedScrollKey!==key||state.communityFeedLoading||!view.querySelector('[data-community-post],.wiki-library'))return;
 communityFeedScrollPositions.delete(key);communityFeedScrollPositions.set(key,window.scrollY);
 if(communityFeedScrollPositions.size>100)communityFeedScrollPositions.delete(communityFeedScrollPositions.keys().next().value);
}
function restoreCommunityFeedScroll(){
 const key=communityFeedScrollKey(),view=$('view');
 if(!key||view?.dataset.feedScrollKey!==key||state.communityFeedLoading||!view.querySelector('[data-community-post],.wiki-library'))return;
 const top=communityFeedScrollPositions.get(key);
 if(Number.isFinite(top))window.scrollTo({top,behavior:'instant'});
}
window.addEventListener('scroll',rememberCommunityFeedScroll,{passive:true});
function communityFeedPageScope(userId,communityId,section){
 return JSON.stringify([userId,communityId,section]);
}
function restoredCommunityPage(value){
 return Number.isSafeInteger(value)&&value>=0?value:0;
}
const COMMUNITY_POST_CHOICES=[
 ['public-chat','Public Chatroom','☏'],['image','Image','▧'],['quiz','Quiz','✓'],['question','Question','?'],
 ['poll','Poll','▥'],['wiki','Wiki Entry','◇'],['blog','Blog','✎'],['drafts','Drafts','▤'],['story','Story','✦']
];
function communityPostPickerMarkup(){
 return '<section class="card wired-post-picker" id="communityPostPicker"><h3>Create in this community</h3><div class="wired-post-choices">'+
  COMMUNITY_POST_CHOICES.map(([kind,label,icon])=>'<button type="button" data-post-choice="'+kind+'"><span aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')+
  '</div><div id="communityDraftList" hidden></div></section>';
}
let wiredDraftMediaDB;
function draftMediaDB(){
 if(!wiredDraftMediaDB)wiredDraftMediaDB=new Promise((resolve,reject)=>{
  const request=indexedDB.open('wired-post-draft-media',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('images');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 }).catch(error=>{wiredDraftMediaDB=null;throw error;});
 return wiredDraftMediaDB;
}
async function draftMedia(key,files){
 const db=await draftMediaDB();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('images',files===undefined?'readonly':'readwrite'),store=tx.objectStore('images');
  const req=files===undefined?store.get(key):files.length?store.put(files,key):store.delete(key);
  tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
function bindCommunityPostPicker(community){
 const picker=$('communityPostPicker'),editor=$('communityPostEditor');
 if(!picker||!editor)return;
 const key='wired:community-drafts:'+state.user.id+':'+community.id;
 const resumeKey=key+':active';
 const fields=['postTitle','postBody','pollOptions'];
 const quizFields=['[data-quiz-prompt]','[data-quiz-options]','[data-quiz-correct]'];
 const builder=$('quizQuestionBuilder'),draftList=$('communityDraftList');
 let activeDraft=null,mediaSequence=0;
 let disabledTypes=new Set();
 const settingsStatus=document.createElement('p');settingsStatus.className='hint';settingsStatus.setAttribute('role','status');picker.append(settingsStatus);
 void loadCommunityPostTypes(community.id).then(disabled=>{
  if(!picker.isConnected)return;
  disabledTypes=disabled;
  for(const b of picker.querySelectorAll('[data-post-choice]')){
   if(disabled.has(b.dataset.postChoice)){b.disabled=true;b.title='Disabled by the community owner';}
  }
  settingsStatus.textContent=disabled.size?'Some post types are disabled by the community owner.':'';
 }).catch(()=>{if(picker.isConnected)settingsStatus.textContent='Could not load post type settings. Publishing restrictions are still enforced.';});
 const mediaKey=kind=>key+':'+kind;
 function readDrafts(){
  try{return JSON.parse(localStorage.getItem(key)||'{}')||{};}
  catch{return {};}
 }
 function updateDraftCount(){
  const button=picker.querySelector('[data-post-choice="drafts"]');
  if(!button)return;
  let count=button.querySelector('[data-draft-count]');
  if(!count){count=document.createElement('small');count.dataset.draftCount='';count.style.cssText='display:block;color:#ff36b5;font-weight:700;margin-top:4px';button.append(count);}
  const total=Object.keys(readDrafts()).length;
  count.textContent=total+' saved';
  button.setAttribute('aria-label','Drafts, '+total+' saved');
 }
 updateDraftCount();
 async function showEditor(kind,draft){
  if(disabledTypes.has(kind)){toast('This post type is disabled in this community. Your draft is preserved.');return;}
  const sequence=++mediaSequence;
  if(editor.querySelector('[type="submit"]').disabled)return;
  draft=draft||readDrafts()[kind];
  if(draft)activeDraft={kind,snapshot:JSON.stringify(draft)};
  else activeDraft=null;
  fields.forEach(id=>{$(id).value='';});
  builder.replaceChildren();
  $('postImage').value='';
  $('postImagePreview').replaceChildren();
  status.textContent=draft?'Saved draft restored.':'';
  try{localStorage.setItem(resumeKey,kind);}catch{}
  $('postType').value=kind;
  $('communityPostEditorTitle').textContent=COMMUNITY_POST_CHOICES.find(choice=>choice[0]===kind)[1];
  picker.hidden=true;
  editor.hidden=false;
  if(draft){
   $('postImage').value='';
   $('postImagePreview').replaceChildren();
   fields.forEach(id=>{$(id).value=draft[id]||'';});
   builder.replaceChildren();
   for(const values of draft.questions||[]){
    addQuizQuestion();
    const card=builder.lastElementChild;
    card.querySelector(quizFields[0]).value=values[0];
    card.querySelector(quizFields[1]).value=values[1];
    updateQuizQuestionOptions(card);
    card.querySelector(quizFields[2]).value=values[2];
   }
  }
  updatePostComposer();
  $('postTitle').focus();
  const input=$('postImage'),submit=editor.querySelector('[type="submit"]');
  input.disabled=true;submit.disabled=true;
  try{
   const files=await draftMedia(mediaKey(kind));
   if(sequence!==mediaSequence||!editor.isConnected||editor.hidden)return;
   if(files?.length){
    const transfer=new DataTransfer();
    files.forEach(file=>transfer.items.add(file));
    input.files=transfer.files;
    $('postImagePreview').textContent=files.map(file=>file.name).join(' · ');
   }
  }catch(error){if(sequence===mediaSequence&&editor.isConnected)status.textContent='Saved images could not be restored.';}
  finally{if(sequence===mediaSequence&&editor.isConnected){input.disabled=false;submit.disabled=false;}}
 }
 function showDraftList(){
  updateDraftCount();
  const drafts=readDrafts();
  const rows=COMMUNITY_POST_CHOICES.filter(([type])=>drafts[type]).map(([type,label])=>{
   const title=escapeHTML(drafts[type].postTitle||label+' draft');
   const preview=escapeHTML(String(drafts[type].postBody||'').slice(0,160));
   return '<article class="card" style="margin:10px 0;padding:12px"><button type="button" class="ghost" style="display:block;width:100%;text-align:left;white-space:normal" data-open-community-draft="'+type+'"><small class="hint">'+escapeHTML(label)+'</small><strong style="display:block;margin:5px 0">'+title+'</strong>'+(preview?'<span style="display:block;overflow-wrap:anywhere">'+preview+'</span>':'')+'<small style="display:block;margin-top:8px">Continue editing →</small></button>'+
    '<button type="button" class="ghost small" data-delete-community-draft="'+type+'" aria-label="Delete draft: '+title+'">Delete</button></article>';
  });
  draftList.innerHTML='<h4>Drafts on this device</h4>'+(rows.join('')||'<p class="hint">No saved drafts yet.</p>');
  draftList.hidden=false;
  draftList.scrollIntoView({block:'nearest',behavior:'smooth'});
  const focusTarget=draftList.querySelector('button')||picker.querySelector('[data-post-choice="drafts"]');
  focusTarget?.focus();
 }
 picker.addEventListener('click',async event=>{
  const deleteKind=event.target.closest('[data-delete-community-draft]')?.dataset.deleteCommunityDraft;
  if(deleteKind){
   const snapshot=JSON.stringify(readDrafts()[deleteKind]);
   if(!snapshot||!await wiredDialog('Delete this saved draft from this device?')||!picker.isConnected)return;
   const drafts=readDrafts();
   if(JSON.stringify(drafts[deleteKind])!==snapshot)return;
   delete drafts[deleteKind];
   try{
    localStorage.setItem(key,JSON.stringify(drafts));
    await draftMedia(mediaKey(deleteKind),[]).catch(console.warn);
    showDraftList();
    toast('Draft deleted.');
   }catch(error){toast(errorText(error));}
   return;
  }
  const draftKind=event.target.closest('[data-open-community-draft]')?.dataset.openCommunityDraft;
  if(draftKind){
   const draft=readDrafts()[draftKind];
   if(draft)showEditor(draftKind,draft);
   return;
  }
  const kind=event.target.closest('[data-post-choice]')?.dataset.postChoice;
  if(!kind)return;
  if(kind==='public-chat'){openCreateMemberChatRoom(community.id);return;}
  if(kind!=='drafts'){showEditor(kind);return;}
  showDraftList();
 });
 $('changeCommunityPostType').addEventListener('click',()=>{
  try{localStorage.removeItem(resumeKey);}catch{}
  mediaSequence++;
  editor.querySelector('[type="submit"]').disabled=false;
  $('postImage').disabled=false;
  editor.hidden=true;
  draftList.hidden=true;
  picker.hidden=false;
  picker.querySelector('[data-post-choice="'+$('postType').value+'"]').focus();
 });
 $('postForm').addEventListener('community-post-published',event=>{
  const kind=event.detail;
  if(activeDraft?.kind!==kind)return;
  const drafts=readDrafts();
  if(JSON.stringify(drafts[kind])!==activeDraft.snapshot)return;
  delete drafts[kind];
  void draftMedia(mediaKey(kind),[]).catch(console.warn);
  try{localStorage.setItem(key,JSON.stringify(drafts));if(localStorage.getItem(resumeKey)===kind)localStorage.removeItem(resumeKey);}catch{}
 });
 const form=$('postForm');
 const status=document.createElement('p');
 status.className='hint';status.setAttribute('role','status');
 $('saveCommunityPostDraft').after(status);
 function saveDraft(manual=false){
  if(!form.isConnected||editor.hidden||form.dataset.published||editor.querySelector('[type="submit"]').disabled)return;
  const kind=$('postType').value,drafts=readDrafts();
  const draft=Object.fromEntries(fields.map(id=>[id,$(id).value]));
  draft.questions=kind==='quiz'?Array.from(builder.children,card=>quizFields.map(selector=>card.querySelector(selector).value)):[];
  if(!manual&&!fields.some(id=>draft[id].trim())&&!draft.questions.some(q=>q.some(v=>v!==''))&&!activeDraft&&!$('postImage').files.length)return;
  drafts[kind]=draft;
  try{
   localStorage.setItem(key,JSON.stringify(drafts));
   activeDraft={kind,snapshot:JSON.stringify(draft)};
   updateDraftCount();
   status.textContent='Draft saved on this device.';
   if(manual)toast(status.textContent);
  }catch(error){status.textContent='Draft could not be saved.';if(manual)toast(errorText(error));}
 }
 form.addEventListener('input',()=>{saveDraft();if($('postType').value==='quiz')queueMicrotask(()=>saveDraft());});
 form.addEventListener('change',event=>{
  saveDraft();
  if(event.target.id!=='postImage')return;
  const kind=$('postType').value,files=Array.from(event.target.files),sequence=mediaSequence;
  status.textContent='Saving draft images…';
  void draftMedia(mediaKey(kind),files).then(()=>{
   if(sequence===mediaSequence&&editor.isConnected)status.textContent='Draft and images saved on this device.';
  }).catch(()=>{if(sequence===mediaSequence&&editor.isConnected)status.textContent='Images could not be saved on this device.';});
 });
 form.addEventListener('click',event=>{
  if(event.target.closest('#addQuizQuestion,[data-remove-quiz-question]'))queueMicrotask(()=>saveDraft());
 });
 $('saveCommunityPostDraft').addEventListener('click',()=>saveDraft(true));
 try{
  const resume=localStorage.getItem(resumeKey);
  if(resume&&readDrafts()[resume]&&COMMUNITY_POST_CHOICES.some(([kind])=>kind===resume))showEditor(resume,readDrafts()[resume]);
 }catch(error){console.warn('Draft restore failed',error);}
}

function renderCommunity(){
 rememberCommunityFeedScroll();
 updateCommunitySidebar();
 const globalHero=document.querySelector('#app > .hero');if(globalHero)globalHero.hidden=true;
 const c=state.activeCommunity,v=$('view'),joined=!!state.activeCommunityRole,manager=['owner','mod'].includes(state.activeCommunityRole);
 if(state.communityTab==='overview'){renderCommunityOverview(c,v,joined);return;}
 const featuringOnly=!joined&&state.canFeatureCommunityPosts;
 const activeTab=state.communityTab||'latest';
 const postCard=featuringOnly?communityFeaturingCard:renderPostCard;
 let html='';

 const leaderboard=state.leaderboardOpen?'<section class="card community-leaderboard-panel"><div class="section-head"><h2>Community Leaderboard</h2><button type="button" class="ghost small" id="closeCommunityLeaderboard">Close</button></div>'+(state.communityLeaderboard.length?state.communityLeaderboard.map((m,i)=>'<div class="moderation-row"><b>#'+(i+1)+' '+escapeHTML(m.username)+'</b><span>'+communityLevelBadge({communityPoints:m.points})+' · '+Number(m.points)+' XP · '+Number(m.checkins)+' check-ins</span></div>').join(''):'<p class="hint">No check-ins yet. Be the first on the leaderboard!</p>')+'</section>':'';
 if(activeTab!=='latest'||!joined||state.managerOpen)html+=leaderboard;
 if(!joined&&c.rules)html+='<article class="card"><h3>Community Rules</h3><p>'+escapeHTML(c.rules)+'</p></article>';
 if(joined&&!state.managerOpen&&activeTab==='compose'){
  const publishing=pendingCommunityPosts.has(communityPostSubmissionKey(state.user.id,c.id));
  html+=communityPostPickerMarkup()+'<div class="card form-card" id="communityPostEditor" hidden><div class="section-head"><h3 id="communityPostEditorTitle"></h3><button type="button" class="ghost small" id="changeCommunityPostType">Post types</button></div><form id="postForm"><input type="hidden" id="postType" value="blog"><label class="field">Title<input id="postTitle" required maxlength="120" placeholder="Give your post a title"></label><label class="field">Content<textarea id="postBody" maxlength="10000" placeholder="Share with your community"></textarea></label><p class="hint" id="wikiCoverHint" hidden>The first image becomes the wiki cover. Other images appear under About.</p><div id="pollFields" hidden><label class="field">Poll options (one per line)<textarea id="pollOptions" rows="4" placeholder="Option one&#10;Option two&#10;Option three"></textarea></label></div><div id="quizFields" hidden><div class="quiz-builder-intro"><b>Build a multi-question quiz</b><p class="hint">Add up to 20 questions, each with 2–6 answers. Correct answers stay private until a member submits.</p></div><div id="quizQuestionBuilder"></div><button type="button" class="ghost small" id="addQuizQuestion">＋ Add question</button></div><div id="postImageWrap"><label class="field">Add images (optional)<input id="postImage" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple></label><p class="hint">Attach up to 5 images · JPG, PNG, WEBP, or GIF · up to 10 MB each</p><div id="postImagePreview" class="post-image-preview"></div></div><p class="hint" role="alert" data-post-publish-error></p><button type="submit" class="primary" '+(publishing?'disabled':'')+'>'+(publishing?'Publishing…':'Publish to community')+'</button> <button type="button" class="ghost" id="saveCommunityPostDraft">Save draft</button></form></div>';}
 else if(!joined&&c.is_banned)html+='<p class="empty">You are banned from this community.</p>';
 else if(!joined&&c.join_request_status==='pending')html+='<div class="empty">Your request to join is waiting for approval.</div>';
 else if(!joined)html+='<button class="primary" id="joinFromCommunity">'+(c.visibility==='private'?'Request to join':'Join this community')+'</button>';
 if(manager){
  if(state.managerOpen){
   html+='<section class="manager-panel"><div class="manager-heading"><div><span class="eyebrow">WIRED COMMUNITY TOOLS</span><h2 id="communityManagerHeading" tabindex="-1">Community Manager</h2><p class="muted">Customize, grow, and moderate your community.</p></div><button class="ghost" id="closeCommunityManager">Back to community</button></div><div class="manager-acm-dashboard">'+communityManagerLinks(c,true)+'</div><div class="manager-grid"><button type="button" class="manager-tile ghost" id="openManagerAppearance"><span class="manager-icon" aria-hidden="true">✦</span><b>Appearance</b><small>Palette, icon, cover, and background</small></button><article class="manager-tile"><span class="manager-icon">☷</span><b>Community details</b><small>Description, category, rules and welcome</small></article><article class="manager-tile"><span class="manager-icon">⌖</span><b>Discovery</b><small>Visibility in WIRED Discovery</small></article><article class="manager-tile"><span class="manager-icon">♙</span><b>Moderation</b><small>Review member requests below</small></article></div><button type="button" class="ghost" id="communityStaffStatistics">Community Statistics</button><button type="button" class="ghost" id="communityMemberActivity">Member Activity</button>'+(c.owner_id===state.user?.id?'<button type="button" class="ghost" id="communityOwnershipHandoff">Transfer Ownership</button><button type="button" class="ghost" id="manageCommunityStaffInvites">Staff Invitations</button><button type="button" class="ghost" id="manageCommunityInviteCodes">Community Invite Codes</button>':'')+'<form id="managerSettingsForm" class="manager-settings"><div class="section-head"><h3>Community Settings</h3><span class="pill">'+escapeHTML(state.activeCommunityRole)+'</span></div><label class="field">Community name<input value="'+escapeHTML(c.name||'')+'" disabled aria-describedby="managerNameHint"></label><p class="hint" id="managerNameHint">Community renaming will be added in a later manager update.</p>'+communityAppearanceMarkup(c)+'<label class="field">Description<textarea id="managerDescription" maxlength="500">'+escapeHTML(c.description||'')+'</textarea></label><label class="field">Category<input id="managerCategory" maxlength="40" value="'+escapeHTML(c.category||'')+'"></label><label class="field">Community rules<textarea id="managerRules" maxlength="3000">'+escapeHTML(c.rules||'')+'</textarea></label><label class="field">Welcome message<textarea id="managerWelcome" maxlength="1000">'+escapeHTML(c.welcome_message||'')+'</textarea></label><label class="field">Community visibility<select id="managerVisibility"><option value="public" '+(c.visibility==='public'?'selected':'')+'>Public</option><option value="private" '+(c.visibility==='private'?'selected':'')+'>Private</option></select></label><label class="manager-check"><input id="managerDiscoverable" type="checkbox" '+(c.discoverable!==false?'checked':'')+'> Show this community in Discovery</label><label class="manager-check"><input id="managerAllowTestBots" type="checkbox" '+(c.allow_test_bots===true?'checked':'')+'> Allow Test Bots</label><p class="hint">Permit clearly labeled WIRED test bots to participate under existing community rules.</p><button class="primary">Save community settings</button><p class="hint" id="managerSettingsStatus" aria-live="polite"></p></form></section>';
  }
  if(state.managerOpen){
   html+=communityBackgroundForm(c);
   if(c.owner_id===state.user?.id)html+='<section class="card"><h3>Community navigation</h3><div class="card-actions"><button type="button" class="ghost" id="manageCommunityIdentity">Edit name and tagline</button><button type="button" class="ghost" id="manageCommunityCurators">Manage Curators</button><button type="button" class="ghost" id="manageCommunityModules">Customize navigation</button></div></section>';
   html+='<section class="card"><div class="section-head"><h3>Community Rank Titles</h3></div><p class="hint">Rename each level range to fit your community theme. Levels and XP requirements stay the same.</p><form id="communityRankForm" class="manager-settings">'+COMMUNITY_RANKS.map(rank=>'<label class="field">Levels '+rank.min+'–'+(COMMUNITY_RANKS.find(next=>next.min>rank.min)?.min-1||99)+'<input id="communityRankTitle'+rank.min+'" maxlength="32" required value="'+escapeHTML(state.communityRankTitles?.[rank.min]||rank.name)+'"></label>').join('')+'<div class="card-actions"><button type="submit" class="primary">Save rank titles</button><button type="button" class="ghost" id="resetCommunityRanks">Restore defaults</button></div></form></section>';
  }
  if(state.managerOpen){html+='<div class="section-head"><h2 id="communityManagerRequests" tabindex="-1">Join Requests ('+state.joinRequests.length+')</h2></div>';if(state.joinRequests.length){html+=state.joinRequests.map(r=>'<article class="card"><b>'+escapeHTML(r.username||'WIRED member')+'</b><p class="muted">Requested '+new Date(r.created_at).toLocaleDateString()+'</p><div class="card-actions"><button class="primary small" data-approve-request="'+escapeHTML(r.id)+'">Approve</button><button class="ghost" data-decline-request="'+escapeHTML(r.id)+'">Decline</button></div></article>').join('');}else html+='<div class="empty">No pending join requests.</div>';}
 }
 if(manager&&state.managerOpen){
  html+='<section class="manager-panel moderation-panel"><div class="manager-heading"><div><span class="eyebrow">COMMUNITY SAFETY</span><h2 id="communityModerationHeading" tabindex="-1">Moderation Tools</h2><p class="muted">Manage members, review reports, and remove posts that break your rules.</p></div></div>';
  html+='<div class="section-head"><h3 id="communityManagerMembers" tabindex="-1">Members ('+state.moderationMembers.length+')</h3></div>';
  html+=state.moderationMembers.map(m=>'<article class="moderation-row"><div class="member-identity">'+communityAvatarWithBadge(m.avatar_url,m)+'<button class="profile-member-link" type="button" data-profile-id="'+escapeHTML(m.user_id)+'">'+escapeHTML(m.username||'WIRED member')+'</button>'+communityLevelBadge(m)+'<p class="hint">'+escapeHTML(m.role==='mod'?'Leader':m.role||'member')+(m.banned?' · Banned':'')+'</p></div><div class="card-actions">'+(m.role!=='owner'?'<button class="ghost small" data-member-role="'+escapeHTML(m.user_id)+'" data-next-role="'+(m.role==='mod'?'member':'mod')+'">'+(m.role==='mod'?'Remove Leader':'Make Leader')+'</button>'+(m.user_id!==state.user?.id&&(m.role!=='mod'||c.owner_id===state.user?.id)?'<button class="ghost small" data-member-ban="'+escapeHTML(m.user_id)+'" data-banned="'+(m.banned?'true':'false')+'">'+(m.banned?'Unban':'Temporary / permanent ban')+'</button>':'')+'<button class="ghost small" data-member-warning="'+escapeHTML(m.user_id)+'">Issue warning</button>':'<span class="pill">Owner</span>')+'</div></article>').join('')||'<div class="empty">No members found.</div>';
  const bans=state.moderationBans||[];
  html+='<div class="section-head"><h3 id="communityManagerBans" tabindex="-1">Banned Members ('+bans.length+')</h3></div>';
  html+=bans.map(ban=>'<article class="moderation-row"><div><button type="button" class="profile-member-link" data-profile-id="'+escapeHTML(ban.user_id)+'">'+escapeHTML(ban.profiles?.username||'WIRED member')+'</button><p class="hint">'+(ban.expires_at?'Until '+escapeHTML(new Date(ban.expires_at).toLocaleString()):'Permanent ban')+'</p></div>'+
   (ban.former_role!=='mod'||c.owner_id===state.user?.id?'<button type="button" class="ghost small" data-member-ban="'+escapeHTML(ban.user_id)+'" data-banned="true">Lift ban</button>':'')+'</article>').join('')||'<p class="empty">No active bans.</p>';
  html+='<button type="button" class="ghost" id="communityMemberReports">Community Reports</button> <button type="button" class="ghost" id="communitySlowMode">Slow Mode</button>';
  html+='<div class="section-head"><h3>Open Reports ('+state.moderationReports.length+')</h3></div>';
  html+=state.moderationReports.map(r=>'<article class="moderation-row"><div><b>'+escapeHTML(r.reason||'Reported content')+'</b><p class="hint">Post · '+escapeHTML(r.target_id)+'</p></div><div class="card-actions">'+(r.has_screenshot?'<button type="button" class="ghost small" data-report-screenshot="'+escapeHTML(r.id)+'">View Screenshot</button>':'')+'<button type="button" class="ghost small" data-community-post-escalate="'+escapeHTML(r.id)+'">Escalate Report</button><button class="ghost small" data-report-resolve="'+escapeHTML(r.id)+'">Resolve</button><button class="primary small" data-report-remove="'+escapeHTML(r.id)+'" data-report-post="'+escapeHTML(r.target_id)+'">Remove post</button></div></article>').join('')||'<div class="empty">No open reports for this community.</div>';
  html+='<div class="section-head"><h3 id="communityManagerPosts" tabindex="-1">Community Posts · Moderation</h3><button type="button" class="ghost small" id="communityHiddenPosts">Hidden Posts</button></div>';
  html+=state.posts.map(p=>'<article class="moderation-row"><div><b>'+escapeHTML(p.title||'Post')+'</b><p class="hint">By '+escapeHTML(p.username||'WIRED member')+'</p></div><div class="card-actions">'+(c.owner_id===state.user?.id?'<button type="button" class="ghost small" data-broadcast-community-post="'+escapeHTML(p.id)+'">Broadcast</button>':'')+'<button type="button" class="ghost small" data-hide-community-post="'+escapeHTML(p.id)+'">Hide Post</button><button class="ghost small" data-moderate-remove-post="'+escapeHTML(p.id)+'">Remove post</button></div></article>').join('')||'<div class="empty">No posts to moderate.</div>';
  html+='<div class="section-head"><h3 id="communityManagerLog" tabindex="-1">Moderator Activity Log</h3></div>';html+=state.moderationActions.map(a=>'<article class="moderation-row"><div><b>'+escapeHTML(a.action.replaceAll('_',' '))+'</b><p class="hint">'+new Date(a.created_at).toLocaleString()+'</p><p class="hint">'+escapeHTML(a.details||'')+'</p></div></article>').join('')||'<div class="empty">No moderation activity yet.</div>';html+='<div class="section-head"><h3>Member Warnings</h3></div>';html+=state.moderationWarnings.map(w=>'<article class="moderation-row"><div><b>Warning</b><p class="hint">'+escapeHTML(w.reason)+' · '+new Date(w.created_at).toLocaleString()+'</p></div></article>').join('')||'<div class="empty">No warnings issued.</div>';html+='</section>';
 }
 if(joined&&activeTab==='latest'&&state.moderationWarnings.length&&!manager){html+='<div class="section-head"><h2>Your Community Warnings</h2></div>';html+=state.moderationWarnings.map(w=>'<article class="moderation-row"><div><b>Moderator warning</b><p class="hint">'+escapeHTML(w.reason)+' · '+new Date(w.created_at).toLocaleString()+'</p></div></article>').join('');}
 if((joined||featuringOnly)&&!state.managerOpen&&['latest','featured','wiki','activities','saved'].includes(activeTab)){
  const [,title,empty]=COMMUNITY_SECTIONS[activeTab];
  const collections=state.communityPostCollections;
  const pinned=activeTab==='latest'?pinnedCommunityAnnouncements():[];
  const pinnedIds=new Set(pinned.map(post=>post.id));
  const posts=communityFeedPosts(activeTab,state.posts,collections).filter(post=>!pinnedIds.has(post.id));
  const scope=communityFeedPageScope(state.user?.id,c.id,activeTab);
  if(wiredFeedPage.scope!==scope)wiredFeedPage={scope,page:0};
  const size=COMMUNITY_FEED_PAGE_SIZE,last=Math.max(0,Math.ceil(posts.length/size)-1);
 
  const showPostTools=joined&&activeTab==='latest';
  const checkedIn=state.communityCheckinState?.checked_in_today;
  html+='<section class="community-feed" aria-labelledby="communityFeedTitle">'+
   '<div class="wired-feed-heading wired-community-section-heading"><h2 id="communityFeedTitle">'+title+'</h2>'+
   (showPostTools?'<button type="button" class="primary small" data-community-destination="compose">New post</button>':'')+'</div>';
  if(showPostTools)html+='<nav class="community-feed-tools" aria-label="Feed tools">'+
   '<button type="button" id="openCommunityTopics">Topics</button>'+
   '<button type="button" id="communityLeaderboardBtn">Leaderboard</button>'+
   '<button type="button" id="communityCheckinBtn" '+(checkedIn?'disabled':'')+'>'+(checkedIn?'Checked in today':'Check in')+'</button></nav>';
  html+=leaderboard;
  if(pinned.length)html+='<section class="community-pinned-posts" aria-label="Pinned announcements"><div class="wired-community-section-heading"><h3>Pinned Announcements</h3></div>'+pinned.map(postCard).join('')+'</section>';
  if(joined&&activeTab==='wiki')html+='<button type="button" class="ghost" id="openCommunityWikiCatalog">Browse wiki catalog</button>';
  const collectionFeed=['saved','featured'].includes(activeTab);
  if(state.communityFeedError||collectionFeed&&collections.error){
   html+='<div class="empty"><p>Could not load this feed.</p><button type="button" class="ghost" id="retryCommunityFeed">Retry</button></div>';
  }else if(state.communityFeedLoading||collectionFeed&&collections.loading){
   html+='<div role="status" aria-label="Loading posts"><p class="hint">Loading posts…</p>'+Array.from({length:3},()=>'<article class="card post" aria-hidden="true"><div style="height:12px;width:35%;background:currentColor;opacity:.12;border-radius:4px;margin-bottom:16px"></div><div style="height:18px;width:70%;background:currentColor;opacity:.12;border-radius:4px;margin-bottom:12px"></div><div style="height:12px;width:90%;background:currentColor;opacity:.08;border-radius:4px"></div></article>').join('')+'</div>';
  }else{
   wiredFeedPage.page=Math.min(last,wiredFeedPage.page);
   const page=wiredFeedPage.page,visible=posts.slice(page*size,(page+1)*size);
   html+=(visible.length&&activeTab==='wiki'?'<div class="wiki-library">'+visible.map(wikiTileMarkup).join('')+'</div>':
    visible.length?'<div class="community-feed-posts">'+visible.map(postCard).join('')+'</div>':'')||(pinned.length?'':'<div class="empty">'+empty+'</div>');
   if(last)html+='<div class="section-head"><button type="button" class="ghost" data-feed-page="prev" '+(page===0?'disabled':'')+'>← Previous</button><span>Page '+(page+1)+' of '+(last+1)+'</span><button type="button" class="ghost" data-feed-page="next" '+(page===last?'disabled':'')+'>Next →</button></div>';
  }
  html+='</section>';
 }
 if(joined&&!state.managerOpen&&activeTab==='guidelines'){
  html+='<section class="wired-guidelines"><h2>Community Guidelines</h2><p>'+escapeHTML(c.rules||'Be respectful, stay on topic, and help keep this community welcoming for everyone.')+'</p></section>';
 }
 const memberDirectory=joined&&activeTab==='members'&&!state.managerOpen?'<section id="communityMemberDirectory" class="community-directory" aria-label="Community members">'+communityDirectoryMarkup()+'</section>':'';
 if(joined&&!state.managerOpen&&activeTab==='events')html+='<section id="communityEventsPanel"><h2>Community Events</h2><div data-event-list role="status">Loading events…</div>'+(manager?'<form data-event-form><label class="field">Event title<input name="title" required maxlength="120"></label><label class="field">Description<textarea name="description" maxlength="3000"></textarea></label><label class="field">Date and time (local)<input name="starts" type="datetime-local" required></label><button class="primary" type="submit">Create event</button></form>':'')+'</section>';
 if(joined&&!state.managerOpen&&activeTab==='settings'){
  html+='<section id="communityMemberSettings"><h2>Community Settings</h2></section>';
 }
 const communityHeader=communityHeaderMarkup(c,joined,state.moderationMembers.length);
 const feedVisible=joined&&!state.managerOpen&&['latest','featured','activities','saved','wiki','gallery'].includes(activeTab);
 const toolbar=joined?'<nav class="wired-community-tools" aria-label="Community shortcuts"><button type="button" data-community-destination="overview">← Overview</button><div><button type="button" data-community-destination="points">Points</button><button type="button" data-community-destination="store">Store</button><button type="button" data-community-destination="notifications">Notifications <span class="notification-count" data-community-unread hidden></span></button></div></nav>':'';
 if(feedVisible&&activeTab==='online')html+='<section><h2>Members Online</h2>'+communityActivityMarkup()+'<button class="ghost" type="button" data-community-destination="members">View member directory</button></section>';
 if(joined&&!state.managerOpen&&activeTab==='gallery')html+='<section id="communitySharedFolder"><div class="section-head"><h2>Photos</h2><button type="button" class="primary small" data-gallery-upload>Upload photo or GIF</button></div><label class="field">Album<select data-gallery-album><option value="">All photos</option></select></label><p role="status"></p><div data-gallery-items class="community-photo-grid"></div><button type="button" class="ghost" data-gallery-more hidden>Load more</button></section>';
 if(joined&&!state.managerOpen&&activeTab==='chats')html+='<section id="communityChatList"></section>';
 if(joined&&!state.managerOpen&&activeTab==='notifications')html+='<section id="communityNotificationList"></section>';
 v.innerHTML=(featuringOnly?toolbar+communityHeader:'')+(featuringOnly?
  '<nav class="wired-community-feed-tabs" aria-label="Community posts">'+['overview','latest','featured'].map(tab=>
   '<button type="button" data-community-destination="'+tab+'" '+(tab===activeTab?'aria-current="page"':'')+'>'+COMMUNITY_SECTIONS[tab][0]+'</button>').join('')+'</nav>':'')+'<div class="community-main">'+html+memberDirectory+'</div>';
 v.dataset.feedScrollKey=communityFeedScrollKey();
 restoreCommunityFeedScroll();
 if($('communitySharedFolder'))bindCommunitySharedFolder($('communitySharedFolder'),c.id);
 if($('communityEventsPanel'))void bindCommunityEvents(c.id);
 if($('communityMemberSettings'))void mountInboundChatSettings($('communityMemberSettings'),c.id);
 $('communityMemberDirectory')?.addEventListener('click',event=>void handleCommunityDirectoryClick(event,c));
 updateNotificationBell();
 if(activeTab==='online')updateCommunityActivityDisplay(c);
 const selectedTab=v.querySelector('.wired-community-feed-tabs [aria-current="page"]');
 if(selectedTab)selectedTab.parentElement.scrollLeft=Math.max(0,selectedTab.offsetLeft-selectedTab.parentElement.offsetLeft-12);
 if($('communityChatList'))renderCommunityChatList(c.id);
 if($('communityNotificationList'))renderCommunityNotifications();
 $('retryCommunityFeed')?.addEventListener('click',()=>openCommunity(c.id,state.communityTab));
 v.querySelectorAll('[data-feed-page]').forEach(button=>button.addEventListener('click',()=>{
  if(button.disabled||state.activeCommunity!==c)return;
  wiredFeedPage.page=Math.max(0,wiredFeedPage.page+(button.dataset.feedPage==='next'?1:-1));
  renderCommunity();v.querySelector('.wired-feed-heading')?.scrollIntoView({block:'start'});
 }));

 v.querySelectorAll('[data-open-wiki]').forEach(button=>button.addEventListener('click',()=>{
  openCommunityWiki(communityFeedPosts('wiki',state.posts,state.communityPostCollections),button.dataset.openWiki);
 }));
 v.querySelectorAll('[data-post-collection]').forEach(button=>button.addEventListener('click',()=>toggleCommunityPostCollection(button)));
 $('communityTabChat')?.addEventListener('click',()=>openCommunityChat(c.id));
 $('communityCheckinBtn')?.addEventListener('click',doCommunityCheckin);
 $('communityLeaderboardBtn')?.addEventListener('click',openCommunityLeaderboard);
 bindCommunityAppearance();
 const backgroundForm=$('communityBackgroundForm');
 if(backgroundForm){
  const themePreview=$('managerCommunityAppearance')?.querySelector('.community-theme-preview');
  bindCommunityArtworkPreview(backgroundForm.elements.background,$('communityArtworkPreview-background'),source=>{
   if(source)themePreview?.style.setProperty('--theme-preview-background','url('+JSON.stringify(source)+')');
   else themePreview?.style.removeProperty('--theme-preview-background');
  });
  backgroundForm.addEventListener('submit',saveCommunityBackground);
 }
 $('closeCommunityLeaderboard')?.addEventListener('click',()=>{state.leaderboardOpen=false;saveWiredRoute();renderCommunity()});
 $('backDiscover')?.addEventListener('click',()=>wiredRouteHistory.length?wiredGoBack():nav('all-communities'));$('closeCommunityManager')?.addEventListener('click',()=>{state.managerOpen=false;renderCommunity()});$('managerSettingsForm')?.addEventListener('submit',saveCommunitySettings);$('communityRankForm')?.addEventListener('submit',saveCommunityRankTitles);$('resetCommunityRanks')?.addEventListener('click',resetCommunityRankTitles);$('joinFromCommunity')?.addEventListener('click',event=>joinCommunity(c.id,event.currentTarget));$('communityChatBtn')?.addEventListener('click',()=>openCommunityChat(c.id));$('postForm')?.addEventListener('submit',createPost);
 bindCommunityPostPicker(c);$('addQuizQuestion')?.addEventListener('click',addQuizQuestion);$('quizQuestionBuilder')?.addEventListener('input',e=>{if(e.target.matches('[data-quiz-options]'))updateQuizQuestionOptions(e.target.closest('[data-quiz-question]'));});$('quizQuestionBuilder')?.addEventListener('click',e=>{const b=e.target.closest('[data-remove-quiz-question]');if(!b)return;const host=$('quizQuestionBuilder');b.closest('[data-quiz-question]')?.remove();Array.from(host.querySelectorAll('[data-quiz-question]')).forEach((card,i)=>{const heading=card.querySelector('.quiz-question-editor-head b');if(heading)heading.textContent='Question '+(i+1);});});$('postImage')?.addEventListener('change',e=>{const host=$('postImagePreview');if(!host)return;const files=Array.from(e.target.files||[]);host.innerHTML=files.slice(0,5).map(f=>'<span>'+escapeHTML(f.name)+'</span>').join(' · ');});updatePostComposer();
 v.querySelectorAll('[data-vote-post]').forEach(b=>b.addEventListener('click',()=>voteOnPost(b.dataset.votePost,Number(b.dataset.voteOption),b)));v.querySelectorAll('[data-quiz-submit]').forEach(bindQuizPlay);v.querySelectorAll('[data-quiz-rankings]').forEach(button=>button.addEventListener('click',()=>openQuizRankings(button.dataset.quizRankings)));v.querySelectorAll('[data-quiz-retake]').forEach(b=>b.addEventListener('click',()=>{delete state.quizResults[b.dataset.quizRetake];renderCommunity();}));
 loadCommunityLocalProfile();
 v.querySelectorAll('[data-react-post]').forEach(b=>b.addEventListener('click',()=>togglePostReaction(b.dataset.reactPost,b.dataset.reaction,b)));
 v.querySelectorAll('[data-community-post] [data-flag-post]').forEach(button=>button.addEventListener('click',()=>{
  const post=state.posts.find(item=>item.id===button.closest('[data-community-post]').dataset.communityPost);
  if(post)openCommunityPostFlag(post);
 }));
 v.querySelectorAll('[data-community-post] [data-own-post-action]').forEach(button=>button.addEventListener('click',()=>{
  const post=state.posts.find(item=>item.id===button.closest('[data-community-post]').dataset.communityPost);
  if(post)openOwnCommunityPostAction(post,button.dataset.ownPostAction);
 }));
 v.querySelectorAll('[data-share-community-post]').forEach(button=>button.addEventListener('click',()=>{
  const post=state.posts.find(item=>item.id===button.closest('[data-community-post]').dataset.communityPost);
  if(post)void shareCommunityPost(c.id,post,isCommunityWiki(post)?'wiki':'post').catch(error=>toast(errorText(error)));
 }));
 v.querySelectorAll('[data-community-post]').forEach(card=>{
  const post=state.posts.find(item=>item.id===card.dataset.communityPost);
  if(post)bindCommunityPostComments(card.querySelector('.profile-comments'),post,refreshCommunityPosts);
 });
 v.querySelector('#openMyCommunityProfile')?.addEventListener('click',()=>openCommunityMemberProfile(state.user.id));
 v.querySelectorAll('[data-profile-id]').forEach(b=>b.addEventListener('click',()=>openCommunityMemberProfile(b.dataset.profileId)));
 if(c.owner_id!==state.user?.id&&!wiredStaffAccess)v.querySelectorAll('[data-member-role]').forEach(b=>b.remove());
 for(const [key,selector] of [['warnings','[data-member-warning]'],['bans','[data-member-ban]'],['content_moderation','[data-hide-community-post],[data-moderate-remove-post],[data-report-remove],#communityHiddenPosts'],['slow_mode','#communitySlowMode']])if(!communityContentPermissionEnabled(key))v.querySelectorAll(selector).forEach(b=>b.remove());
 v.querySelectorAll('[data-member-role]').forEach(b=>b.addEventListener('click',()=>setMemberRole(b.dataset.memberRole,b.dataset.nextRole)));
 if(state.activeCommunityAppOwner&&state.managerOpen){
 const host=v.querySelector('.manager-panel');
 if(host){const immediate=document.createElement('button');immediate.type='button';immediate.className='ghost';immediate.textContent='Ban Owner Immediately';host.appendChild(immediate);immediate.onclick=async()=>{const cid=state.activeCommunity.id;const reason=await wiredDialog('Permanently ban the current owner immediately, leaving ownership vacant? Enter the reason:',{input:true,danger:true});if(!reason?.trim())return;try{const {error}=await sb.rpc('app_owner_ban_community_owner',{p_community_id:cid,p_reason:reason.trim()});if(error)throw error;state.activeCommunity.owner_id=null;const local=state.communities.find(x=>x.id===cid);if(local)local.owner_id=null;toast('Owner banned immediately.');await openCommunity(cid);}catch(e){toast(errorText(e));}};
 const button=document.createElement('button');button.type='button';button.className='ghost';button.textContent='Transfer / Assign Ownership';host.appendChild(button);
 button.onclick=async()=>{const cid=state.activeCommunity.id;const old=state.activeCommunity.owner_id;const candidates=(state.moderationMembers||[]).filter(m=>m.role!=='owner'&&m.user_id!==old&&!m.banned);if(!candidates.length)return toast('No eligible replacement members.');const overlay=document.createElement('div');overlay.className='yokai-acquisition-overlay';const box=document.createElement('div');box.className='yokai-acquisition-box';overlay.appendChild(box);box.innerHTML='<h2>Ban & Transfer Ownership</h2><form><label>New owner<select required></select></label><label>Ban reason<textarea required maxlength="500"></textarea></label><button type="submit" class="primary">Confirm permanent ban and transfer</button><button type="button" class="ghost">Cancel</button></form>';const form=box.querySelector('form'),select=form.querySelector('select');if(!old){box.querySelector('h2').textContent='Assign New Owner';form.querySelector('textarea').required=false;form.querySelector('textarea').closest('label').hidden=true;form.querySelector('[type="submit"]').textContent='Assign owner';}for(const m of candidates){const opt=document.createElement('option');opt.value=m.user_id;opt.textContent=m.username;select.appendChild(opt);}form.querySelector('[type="button"]').onclick=()=>overlay.remove();form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector('[type="submit"]');btn.disabled=true;try{const {error}=old?await sb.rpc('app_owner_transfer_and_ban',{p_community_id:cid,p_new_owner:select.value,p_reason:form.querySelector('textarea').value.trim()}):await sb.rpc('app_owner_assign_vacant_community',{p_community_id:cid,p_new_owner:select.value});if(error)throw error;overlay.remove();toast(old?'Ownership transferred and former owner banned.':'New owner assigned.');await openCommunity(cid);}catch(err){toast(errorText(err));btn.disabled=false;}};document.body.appendChild(overlay);};
 }
 }
 v.querySelectorAll('[data-member-ban]').forEach(b=>b.addEventListener('click',()=>setMemberBanned(b.dataset.memberBan,b.dataset.banned!=='true')));v.querySelectorAll('[data-member-warning]').forEach(b=>b.addEventListener('click',async()=>{const reason=await wiredDialog('Enter the reason for this member warning:',{input:true,danger:false});if(reason?.trim())try{await issueMemberWarning(b.dataset.memberWarning,reason.trim())}catch(e){toast(errorText(e))}}));
 $('communityMemberReports')?.addEventListener('click',()=>openMemberProfileReports(c));
 $('communitySlowMode')?.addEventListener('click',()=>openCommunitySlowMode(c));
 $('openCommunityTopics')?.addEventListener('click',()=>openCommunityCategories(c,'topic'));
 $('openCommunityWikiCatalog')?.addEventListener('click',()=>openCommunityWikiCatalog(c));
 $('manageCommunityCurators')?.addEventListener('click',()=>openCommunityCurators(c));
 $('manageCommunityIdentity')?.addEventListener('click',()=>openCommunityIdentity(c));
 $('manageCommunityModules')?.addEventListener('click',()=>openCommunityModules(c));
 $('communityStaffStatistics')?.addEventListener('click',()=>openCommunityStaffStatistics(c));
 $('communityMemberActivity')?.addEventListener('click',()=>openCommunityMemberActivity(c));
 $('communityOwnershipHandoff')?.addEventListener('click',()=>openCommunityOwnershipHandoff(c));
 $('manageCommunityStaffInvites')?.addEventListener('click',()=>openCommunityInvitations('staff-list',c));
 $('manageCommunityInviteCodes')?.addEventListener('click',()=>openCommunityInvitations('code-list',c));
 v.querySelectorAll('[data-report-screenshot]').forEach(button=>button.addEventListener('click',()=>void viewReportScreenshot(button,'reports')));
 v.querySelectorAll('[data-report-resolve]').forEach(b=>b.addEventListener('click',()=>resolveCommunityReport(b.dataset.reportResolve)));
 v.querySelectorAll('[data-report-remove]').forEach(b=>b.addEventListener('click',()=>removeReportedPost(b.dataset.reportRemove,b.dataset.reportPost)));
 $('communityHiddenPosts')?.addEventListener('click',()=>openHiddenCommunityPosts(c));
 v.querySelectorAll('[data-broadcast-community-post]').forEach(button=>button.addEventListener('click',()=>{
  if($('communityBroadcastDialog'))return;
  const post=state.posts.find(item=>item.id===button.dataset.broadcastCommunityPost);
  if(!post)return;
  const dialog=openProfileReportDialog('Broadcast announcement',
   '<p>Send an in-app notification linking to <strong>'+escapeHTML(post.title||'this post')+'</strong> for eligible community members?</p>'+
   '<form><p role="status"></p><button type="submit" class="primary">Send broadcast</button></form>');
  dialog.id='communityBroadcastDialog';
  const form=dialog.querySelector('form'),send=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
  form.onsubmit=async event=>{
   event.preventDefault();
   if(send.disabled)return;
   send.disabled=true;
   try{
    const {data,error}=await sb.rpc('broadcast_community_post',{p_community_id:c.id,p_post_id:post.id});
    if(error)throw error;
    dialog.close();
    toast('Broadcast sent to '+Number(data)+' '+(Number(data)===1?'member.':'members.'));
   }catch(error){status.textContent=errorText(error);}
   finally{send.disabled=false;}
  };
 }));
 v.querySelectorAll('[data-hide-community-post]').forEach(button=>button.addEventListener('click',async()=>{
  if(button.disabled) return;
  button.disabled = true;
  try{await changeCommunityPostVisibility(c,button.dataset.hideCommunityPost,'hide');}
  finally{button.disabled = false;}
 }));
 v.querySelectorAll('[data-moderate-remove-post]').forEach(b=>b.addEventListener('click',()=>moderateRemovePost(b.dataset.moderateRemovePost)));
 v.querySelectorAll('[data-approve-request]').forEach(b=>b.addEventListener('click',()=>reviewJoinRequest(b.dataset.approveRequest,'approved')));
 v.querySelectorAll('[data-decline-request]').forEach(b=>b.addEventListener('click',()=>reviewJoinRequest(b.dataset.declineRequest,'declined')));
}
function openCommunityOwnershipHandoff(community){
 const ownerId = state.user?.id;
 if(!ownerId || community.owner_id !== ownerId || state.activeCommunity?.id !== community.id) return;
 const candidates = (state.moderationMembers || []).filter(member =>
  ['member','mod'].includes(member.role) && member.user_id !== ownerId && !member.banned);
 const dialog = openProfileReportDialog('Transfer Community Ownership', candidates.length ? `
  <p>You’ll become a regular member. The person you select will receive owner permissions immediately.</p>
  <form>
   <label class="field">New owner<select name="owner" required>
    <option value="" selected disabled>Choose a member</option>
    ${candidates.map(member => '<option value="'+escapeHTML(member.user_id)+'">'+escapeHTML(member.username)+'</option>').join('')}
   </select></label>
   <p role="status"></p>
   <button type="submit" class="primary">Transfer Ownership</button>
  </form>` : '<p>No eligible members are available.</p>');
 const form = dialog.querySelector('form');
 if(!form) return;
 const button = form.querySelector('[type="submit"]');
 const status = form.querySelector('[role="status"]');
 form.onsubmit = async event => {
  event.preventDefault();
  if(button.disabled || state.user?.id !== ownerId || state.activeCommunity?.id !== community.id) return;
  button.disabled = true;
  try {
   const {error} = await sb.rpc('handoff_community_ownership', {
    p_community_id:community.id, p_new_owner:form.elements.owner.value
   });
   if(error) throw error;
  } catch (error) {
   status.textContent = errorText(error);
   button.disabled = false;
   return;
  }
  if(dialog.open) dialog.close();
  if(state.user?.id !== ownerId || state.activeCommunity?.id !== community.id) return;
  state.managerOpen = false;
  toast('Community ownership transferred.');
  await openCommunity(community.id);
 };
}

function openCommunityMemberActivity(community){
 const userId=state.user?.id;
 if(!userId || state.activeCommunity?.id!==community.id)return;
 const dialog=openProfileReportDialog('Member Activity',`
  <label class="field">Activity period<select data-activity-days>
   <option value="7">Last 7 days</option><option value="30">Last 30 days</option>
  </select></label>
  <p role="status"></p><div data-activity-list></div>
  <div class="card-actions">
   <button type="button" class="ghost" data-activity-prev hidden>Previous</button>
   <button type="button" class="ghost" data-activity-next hidden>Next</button>
   <button type="button" class="ghost" data-activity-retry hidden>Retry</button>
  </div>`);
 const status=dialog.querySelector('[role="status"]');
 const list=dialog.querySelector('[data-activity-list]');
 const days=dialog.querySelector('[data-activity-days]');
 const prev=dialog.querySelector('[data-activity-prev]');
 const next=dialog.querySelector('[data-activity-next]');
 const retry=dialog.querySelector('[data-activity-retry]');
 const current=()=>dialog.open&&state.user?.id===userId&&state.activeCommunity?.id===community.id;
 let page=0;
 async function load(){
  if(!current())return;
  days.disabled=true;
  prev.hidden=next.hidden=retry.hidden=true;
  list.replaceChildren();
  status.textContent='Loading member activity…';
  try{
   const {data,error}=await sb.rpc('community_member_activity',{
    p_community_id:community.id,p_days:Number(days.value),p_page:page
   });
   if(!current())return;
   if(error)throw error;
   status.textContent=data.length?'Page '+(page+1):'No members on this page.';
   next.hidden=data.length<=20;
   list.innerHTML=data.slice(0,20).map(member=>`<article class="moderation-row"><div>
    <strong>${escapeHTML(member.name||'WIRED member')}</strong>
    <p class="hint">Joined ${escapeHTML(new Date(member.joined).toLocaleDateString())}</p>
    <p>${Number(member.posts).toLocaleString()} posts · ${Number(member.comments).toLocaleString()} post comments · ${Number(member.checkins).toLocaleString()} check-ins</p>
   </div></article>`).join('');
  }catch(error){
   if(current()){status.textContent=errorText(error);retry.hidden=false;}
  }finally{
   if(current()){prev.hidden=page===0;days.disabled=false;}
  }
 }
 days.onchange=()=>{page=0;void load();};
 prev.onclick=()=>{page--;void load();};
 next.onclick=()=>{page++;void load();};
 retry.onclick=()=>void load();
 void load();
}

function openCommunityStaffStatistics(community){
 const userId = state.user?.id;
 if(!userId || state.activeCommunity?.id !== community.id) return;
 const dialog = openProfileReportDialog('Community Statistics', `
  <p class="hint">${escapeHTML(community.name || 'Community')}</p>
  <p role="status"></p>
  <dl data-community-stats hidden></dl>
  <button type="button" class="ghost" data-retry-stats hidden>Retry</button>`);
 const status = dialog.querySelector('[role="status"]');
 const stats = dialog.querySelector('[data-community-stats]');
 const retry = dialog.querySelector('[data-retry-stats]');
 const isCurrent = () => dialog.open && state.user?.id === userId && state.activeCommunity?.id === community.id;
 const metrics = [
  ['members','Current members'],
  ['recentJoins','Current members who joined in the last 7 days'],
  ['recentPosts','Posts published in the last 7 days'],
  ['recentAuthors','Unique authors in the last 7 days']
 ];
 async function load(){
  if(!isCurrent()) return;
  retry.hidden = true;
  status.textContent = 'Loading statistics…';
  try {
   const {data,error} = await sb.rpc('community_staff_statistics',{p_community_id:community.id});
   if(!isCurrent()) return;
   if(error) throw error;
   stats.innerHTML = metrics.map(([key,label]) => '<dt>'+label+'</dt><dd>'+Number(data[key]).toLocaleString()+'</dd>').join('');
   stats.hidden = false;
   status.textContent = '';
  } catch(error) {
   if(!isCurrent()) return;
   status.textContent = errorText(error);
   retry.hidden = false;
  }
 }
 retry.onclick = () => void load();
 void load();
}

async function loadModerationData(communityId,isCurrent=()=>state.activeCommunity?.id===communityId){
 const {data:members,error:memberError}=await sb.from('community_members').select('user_id,role,banned,banned_until,profiles(username,avatar_url)').eq('community_id',communityId).order('joined_at',{ascending:true});
 if(memberError)throw memberError;
 if(!isCurrent())return;
 state.moderationMembers=(members||[]).map(m=>({user_id:m.user_id,role:m.role,banned:!!m.banned&&(!m.banned_until||new Date(m.banned_until)>new Date()),banned_until:m.banned_until,username:m.profiles?.username||'WIRED member',avatar_url:m.profiles?.avatar_url||null}));const [warnings,actions]=await Promise.all([sb.from('moderation_warnings').select('id,user_id,reason,created_at').eq('community_id',communityId).order('created_at',{ascending:false}).limit(30),sb.from('moderation_actions').select('id,actor_id,target_user_id,action,details,created_at').eq('community_id',communityId).order('created_at',{ascending:false}).limit(40)]);if(warnings.error)throw warnings.error;if(actions.error)throw actions.error;if(!isCurrent())return;state.moderationWarnings=warnings.data||[];state.moderationActions=actions.data||[];
 const {data:bans,error:banError}=await sb.from('community_bans').select('user_id,former_role,expires_at,profiles!community_bans_user_id_fkey(username)')
  .eq('community_id',communityId).or('expires_at.is.null,expires_at.gt.'+new Date().toISOString());
 if(banError)throw banError;
 if(!isCurrent())return;
 state.moderationBans=bans||[];
 const postIds=(state.posts||[]).map(p=>p.id);
 if(!postIds.length){state.moderationReports=[];return;}
 const {data:reports,error:reportError}=await sb.from('reports').select('id,target_id,reason,status,created_at,has_screenshot').eq('target_type','post').eq('status','open').in('target_id',postIds.map(String));
 if(reportError)throw reportError;
 if(isCurrent())state.moderationReports=reports||[];
}
async function logModerationAction(action,targetUserId=null,details=''){const {error}=await sb.from('moderation_actions').insert({community_id:state.activeCommunity.id,actor_id:state.user.id,target_user_id:targetUserId,action,details});if(error)throw error;}async function issueMemberWarning(userId,reason){const {error}=await sb.from('moderation_warnings').insert({community_id:state.activeCommunity.id,user_id:userId,moderator_id:state.user.id,reason});if(error)throw error;await logModerationAction('issue_warning',userId,reason);toast('Warning issued.');await openCommunity(state.activeCommunity.id);}async function setMemberRole(userId,role){
 if(state.activeCommunity?.owner_id!==state.user?.id&&!wiredStaffAccess){toast('Only the community owner may appoint or remove leaders.');return;}
 const cid=state.activeCommunity?.id;
 const button=Array.from(document.querySelectorAll('[data-member-role]')).find(b=>b.dataset.memberRole===userId);
 if(button)button.disabled=true;
 try{
  const {data,error}=await sb.from('community_members').update({role}).eq('community_id',cid).eq('user_id',userId).select('user_id,role').maybeSingle();
  if(error)throw error;
  if(!data||data.role!==role)throw new Error('Moderator change was not saved. Check your community permissions.');
  const member=state.moderationMembers.find(m=>m.user_id===userId);
  if(member)member.role=data.role;
  document.querySelectorAll('[data-member-role]').forEach(b=>{
   if(b.dataset.memberRole!==userId)return;
   b.dataset.nextRole=role==='mod'?'member':'mod';
   b.textContent=role==='mod'?'Remove Leader':'Make Leader';
  });
  try{await logModerationAction(role==='mod'?'promote_moderator':'remove_moderator',userId,'Role changed to '+role);}catch(logError){console.warn('Moderator change saved; audit log failed',logError);}
  toast(role==='mod'?'Moderator added.':'Moderator role removed.');
  await openCommunity(cid);
 }catch(e){toast(errorText(e));}
 finally{if(button?.isConnected)button.disabled=false;}
}
async function setMemberBanned(userId,banned){
 const community=state.activeCommunity;
 if(!community)return;
 let until=null;
 if(banned){
  const choice=await wiredDialog('Ban duration in hours. Enter 0 for a permanent ban.',{input:true,defaultValue:'24',danger:false});
  if(choice===null)return;
  const hours=Number(choice);
  if(!choice.trim()||!Number.isFinite(hours)||hours<0||hours>8760){toast('Enter 0 to 8760 hours.');return;}
  if(hours>0)until=new Date(Date.now()+hours*3600000).toISOString();
 }
 const reason=await wiredDialog(banned?'Reason for the ban':'Reason for lifting the ban',{
  input:true,multiline:true,maxLength:500,danger:banned
 });
 if(reason===null||state.page!=='community'||state.activeCommunity!==community)return;
 if(!reason.trim()){toast('Enter a reason to record this action.');return;}
 try{
  const {error}=await sb.rpc('set_community_member_ban',{
   p_community_id:community.id,p_user_id:userId,p_banned:banned,p_banned_until:until,p_reason:reason.trim()
  });
  if(error)throw error;
  toast(banned?'Member banned.':'Member unbanned.');
  const isCurrent=()=>state.page==='community'&&state.activeCommunity===community&&state.managerOpen;
  if(isCurrent()){
   state.moderationMembers=state.moderationMembers.filter(item=>item.user_id!==userId);
   if(!banned)state.moderationBans=(state.moderationBans||[]).filter(item=>item.user_id!==userId);
   renderCommunity();
   await loadModerationData(community.id,isCurrent).catch(error=>console.warn('Moderation history refresh failed',error));
   if(isCurrent())renderCommunity();
  }
 }catch(error){toast(errorText(error));}
}
async function resolveCommunityReport(reportId){
 try{const {error}=await sb.from('reports').update({status:'resolved'}).eq('id',reportId);if(error)throw error;await logModerationAction('resolve_report',null,'Report '+reportId+' resolved');toast('Report resolved.');await openCommunity(state.activeCommunity.id);}catch(e){toast(errorText(e));}
}
async function removeReportedPost(reportId,postId){
 await moderateRemovePost(postId,reportId);
}
async function changeCommunityPostVisibility(community, postId, action){
 const isCurrent = () => state.page === 'community' && state.activeCommunity === community;
 const hiding = action === 'hide';
 const reason = await wiredDialog(hiding ? 'Reason for hiding this post' : 'Reason for restoring this post', {
  input:true, multiline:true, maxLength:500, danger:hiding
 });
 if(reason === null || !isCurrent()) return false;
 if(!reason.trim()){toast('Enter a moderation reason.');return false;}
 try{
  const {error} = await sb.rpc('community_post_visibility', {
   p_community_id:community.id, p_action:action, p_post_id:postId, p_reason:reason.trim()
  });
  if(error) throw error;
 }catch(error){toast(errorText(error));return false;}
 toast(hiding ? 'Post hidden.' : 'Post restored.');
 if(isCurrent()){
  if(hiding) state.posts = state.posts.filter(post => String(post.id) !== postId);
  try{
   await refreshCommunityPosts();
   if(isCurrent() && state.managerOpen) await loadModerationData(community.id,isCurrent);
  }catch(error){toast('The change was saved. ' + errorText(error));}
  if(isCurrent() && state.managerOpen) renderCommunity();
 }
 return true;
}

function openHiddenCommunityPosts(community){
 const userId = state.user?.id;
 const dialog = openProfileReportDialog('Hidden Community Posts', '<p role="status"></p><div data-hidden-posts></div><button type="button" class="ghost" data-retry-hidden hidden>Retry</button>');
 const status = dialog.querySelector('[role="status"]');
 const list = dialog.querySelector('[data-hidden-posts]');
 const retry = dialog.querySelector('[data-retry-hidden]');
 const current = () => dialog.open && state.user?.id === userId && state.activeCommunity === community;
 async function load(){
  if(!current()) return;
  retry.hidden = true;
  list.replaceChildren();
  status.textContent = 'Loading hidden posts…';
  try{
   const {data,error} = await sb.rpc('community_post_visibility',{p_community_id:community.id,p_action:'list'});
   if(!current()) return;
   if(error) throw error;
   status.textContent = data.length ? '' : 'No hidden posts.';
   list.innerHTML = data.map(post => `<article class="moderation-row"><strong>${escapeHTML(post.title || 'Post')}</strong>
    <button type="button" class="ghost small" data-restore-community-post="${escapeHTML(post.id)}">Restore Post</button></article>`).join('');
  }catch(error){
   if(!current()) return;
   status.textContent = errorText(error);
   retry.hidden = false;
  }
 }
 retry.onclick = () => void load();
 list.onclick = async event => {
  const button = event.target.closest('[data-restore-community-post]');
  if(!button || button.disabled || !current()) return;
  const buttons = list.querySelectorAll('button');
  buttons.forEach(control => control.disabled = true);
  try{
   if(await changeCommunityPostVisibility(community,button.dataset.restoreCommunityPost,'restore')) await load();
  }finally{
   buttons.forEach(control => control.disabled = false);
  }
 };
 void load();
}

async function moderateRemovePost(postId,reportId=null){
 const community=state.activeCommunity;
 if(!community||!await wiredDialog('Remove this post from the community?'))return;
 if(state.page!=='community'||state.activeCommunity!==community)return;
 try{
  const {error}=await sb.rpc('moderate_remove_community_post',{
   p_community_id:community.id,p_post_id:postId,p_report_id:reportId
  });
  if(error)throw error;
  toast(reportId?'Post removed and report resolved.':'Post removed.');
  const isCurrent=()=>state.page==='community'&&state.activeCommunity===community;
  if(!isCurrent())return;
  state.posts=state.posts.filter(post=>post.id!==postId);
  state.moderationReports=state.moderationReports.filter(report=>report.target_id!==postId);
  const managerIsOpen=()=>isCurrent()&&state.managerOpen;
  if(managerIsOpen()){
   renderCommunity();
   await loadModerationData(community.id,managerIsOpen).catch(error=>console.warn('Moderation log refresh failed',error));
   if(managerIsOpen())renderCommunity();
  }
 }catch(error){toast(errorText(error));}
}
let communityBackgroundRequest=null;
function updateCommunityBackground(community){
 const path=community?.is_banned?null:community?.background_path;
 const userId=state.user?.id;
 if(!path||!userId){
  communityBackgroundRequest=null;
  document.body.classList.remove('wired-community-background');
  document.body.style.removeProperty('--wired-community-background');
  return;
 }
 if(communityBackgroundRequest?.path===path&&communityBackgroundRequest.userId===userId)return;
 const request={path,userId};
 communityBackgroundRequest=request;
 document.body.classList.remove('wired-community-background');
 document.body.style.removeProperty('--wired-community-background');
 sb.storage.from('community-backgrounds').createSignedUrl(path,3600).then(({data,error})=>{
  if(communityBackgroundRequest!==request)return;
  if(error){communityBackgroundRequest=null;return;}
  document.body.style.setProperty('--wired-community-background','url('+JSON.stringify(data.signedUrl)+')');
  document.body.classList.add('wired-community-background');
 });
}

const communityAccentPresets=[
 ['Neon Pink','#ff36b5'],['Neon Cyan','#51f4ff'],['Neon Lime','#a4ff24'],
 ['Neon Gold','#ffd43b'],['Neon Orange','#ff8640'],['Neon Violet','#bd7aff']
];
function communityAppearanceMarkup(community){
 const color=communityAccent(community);
 const images=[['Icon','icon_url'],['Cover','cover_url']];
 return '<fieldset id="managerCommunityAppearance" class="community-appearance"><legend>Community appearance</legend>'+
  '<div class="community-theme-preview" aria-label="Community theme preview" style="--preview-accent:'+color+'">'+
  '<div class="community-appearance-preview"><img data-appearance-image="Cover" class="community-appearance-cover" alt="" '+(community.cover_url?'src="'+escapeHTML(community.cover_url)+'"':'hidden')+'>'+
  '<div><img data-appearance-image="Icon" alt="" '+(community.icon_url?'src="'+escapeHTML(community.icon_url)+'"':'hidden')+'><strong>'+escapeHTML(community.name||'Community')+'</strong></div></div>'+
  '<div class="community-theme-preview-tabs" aria-hidden="true"><span>Home</span><span class="community-appearance-preview-tab">Latest</span><span>Photos</span></div>'+
  '<div class="community-theme-preview-content" aria-hidden="true"><span>Latest posts</span></div></div>'+
  '<div class="community-palette" role="group" aria-label="Accent presets">'+communityAccentPresets.map(([name,value])=>
   '<button type="button" class="ghost small" data-community-accent="'+value+'" aria-pressed="'+(color.toLowerCase()===value)+'"><span style="background:'+value+'" aria-hidden="true"></span>'+name+'</button>').join('')+'</div>'+
  '<label class="field manager-color-field">Custom accent color<input id="managerThemeColor" type="color" value="'+color+'"></label>'+
  images.map(([label,key])=>'<label class="field">Community '+label.toLowerCase()+'<input id="manager'+label+'File" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
   communityArtworkPreviewMarkup(label.toLowerCase())+(community[key]?'<label class="manager-check"><input type="checkbox" id="managerRemove'+label+'"> Remove current '+label.toLowerCase()+'</label>':'')).join('')+
  '<p class="hint">JPG, PNG, WebP, or GIF up to 10 MB.</p>'+
  '<button type="button" class="ghost small" id="jumpCommunityBackground">Edit background image</button></fieldset>';
}

function communityArtworkPreviewMarkup(label){
 return '<figure class="community-artwork-preview" id="communityArtworkPreview-'+label+'" hidden><figcaption>'+label[0].toUpperCase()+label.slice(1)+' preview</figcaption><img alt="Selected community '+label+'"></figure>';
}

function bindCommunityArtworkPreview(input,preview,onPreview){
 const image=preview.querySelector('img');
 let objectUrl;
 const release=()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;};
 function update(){
  const file=input.files[0];
  const valid=file&&file.size>0&&file.size<=10*1024*1024&&['image/jpeg','image/png','image/webp','image/gif'].includes(file.type);
  release();
  if(valid)objectUrl=URL.createObjectURL(file);
  if(objectUrl)image.src=objectUrl;
  else image.removeAttribute('src');
  preview.hidden=!objectUrl;
  onPreview?.(objectUrl);
 }
 input.addEventListener('change',update);
 const observer=new MutationObserver(()=>{
  if(input.isConnected)return;
  observer.disconnect();
  release();
 });
 const dialog=input.closest('dialog');
 if(dialog){observer.disconnect();dialog.addEventListener('close',release,{once:true});}
 else observer.observe($('view'),{childList:true,subtree:true});
 return update;
}

function bindCommunityAppearance(){
 const panel=$('managerCommunityAppearance');
 if(!panel)return;
 const color=$('managerThemeColor');
 const preview=panel.querySelector('.community-theme-preview');
 const palettes=panel.querySelectorAll('[data-community-accent]');
 $('openManagerAppearance').onclick=()=>{panel.scrollIntoView({block:'start'});color.focus({preventScroll:true});};
 $('jumpCommunityBackground').onclick=()=>{
  const input=$('communityBackgroundForm')?.elements.background;
  input?.focus();
  input?.scrollIntoView({block:'center'});
 };
 function updateAccent(){
  preview.style.setProperty('--preview-accent',color.value);
  palettes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.communityAccent===color.value)));
 }
 color.oninput=updateAccent;
 palettes.forEach(button=>button.onclick=()=>{color.value=button.dataset.communityAccent;updateAccent();});
 for(const label of ['Icon','Cover']){
  const input=$('manager'+label+'File'),remove=$('managerRemove'+label);
  const image=preview.querySelector('[data-appearance-image="'+label+'"]'),existing=image.getAttribute('src');
  input.addEventListener('change',()=>{if(input.files[0]&&remove)remove.checked=false;});
  const update=bindCommunityArtworkPreview(input,$('communityArtworkPreview-'+label.toLowerCase()),objectUrl=>{
   const source=objectUrl||(remove?.checked?null:existing);
   if(source)image.src=source;
   else image.removeAttribute('src');
   image.hidden=!source;
  });
  if(remove)remove.onchange=()=>{if(remove.checked)input.value='';update();};
 }
}

function communityBackgroundForm(community){
 return '<section class="card"><h3>Community background</h3><form id="communityBackgroundForm" class="manager-settings"><label class="field">Background image<input name="background" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+communityArtworkPreviewMarkup('background')+'<p class="hint">JPG, PNG, WEBP, or GIF · up to 10 MB</p><div class="card-actions"><button class="primary" type="submit" value="upload">Upload background</button>'+
 (community.background_path?'<button class="ghost" type="submit" value="remove">Remove background</button>':'')+
 '</div><p class="hint" role="status"></p></form></section>';
}

async function saveCommunityBackground(event){
 event.preventDefault();
 const form=event.currentTarget;
 if(form.dataset.saving)return;
 const community=state.activeCommunity;
 const status=form.querySelector('[role="status"]');
 const buttons=form.querySelectorAll('button');
 const remove=event.submitter?.value==='remove';
 form.dataset.saving='true';
 buttons.forEach(button=>button.disabled=true);
 try{
  let path=null;
  if(!remove){
   const file=form.elements.background.files[0];
   if(!file)throw new Error('Choose a background image.');
   checkProfileImage(file);
   const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[file.type];
   path=community.id+'/'+crypto.randomUUID()+'.'+extension;
   status.textContent='Uploading background…';
   const {error}=await sb.storage.from('community-backgrounds').upload(path,file,{contentType:file.type,cacheControl:'3600'});
   if(error)throw error;
  }
  const {error}=await sb.rpc('set_community_background',{p_community_id:community.id,p_path:path});
  if(error)throw error;
  community.background_path=path;
  const listed=state.communities.find(item=>item.id===community.id);
  if(listed)listed.background_path=path;
  if(state.page==='community'&&state.activeCommunity?.id===community.id){
   state.activeCommunity.background_path=path;
   updateCommunityBackground(state.activeCommunity);
   if(state.managerOpen&&form.isConnected)renderCommunity();
   toast(remove?'Community background removed.':'Community background saved.');
  }
 }catch(error){status.textContent=errorText(error);}
 finally{
  delete form.dataset.saving;
  buttons.forEach(button=>button.disabled=false);
 }
}

async function saveCommunitySettings(e){
 e.preventDefault();const status=$('managerSettingsStatus');if(status)status.textContent='Saving settings…';
 const community=state.activeCommunity,userId=state.user?.id;
 if(!community||!userId)return;
 const payload={icon_url:$('managerRemoveIcon')?.checked?'':community.icon_url||'',cover_url:$('managerRemoveCover')?.checked?'':community.cover_url||'',description:$('managerDescription').value.trim(),category:$('managerCategory').value.trim()||'Other',rules:$('managerRules').value.trim(),welcome_message:$('managerWelcome').value.trim(),theme_color:$('managerThemeColor').value,visibility:$('managerVisibility').value,discoverable:$('managerDiscoverable').checked,allow_test_bots:$('managerAllowTestBots').checked};
 const button=e.submitter;if(button)button.disabled=true;
 const images=[['managerIconFile','icon_url'],['managerCoverFile','cover_url']].map(([id,field])=>[$(id)?.files?.[0],field]);
 try{
  for(const [file,field] of images){
   if(!file)continue;
   checkProfileImage(file);
   if(status)status.textContent='Uploading '+(field==='icon_url'?'community icon':'community cover')+'…';
   const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
   const path=userId+'/'+community.id+'/'+field+'-'+crypto.randomUUID()+'.'+ext;
   const {error:uploadError}=await sb.storage.from('community-covers').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
   if(uploadError)throw uploadError;
   payload[field]=sb.storage.from('community-covers').getPublicUrl(path).data.publicUrl;
  }
  if(status)status.textContent='Saving community settings…';
  if(state.user?.id!==userId)return;
  const updated=await api('/communities/'+encodeURIComponent(community.id)+'/settings','PATCH',payload);
  if(state.user?.id!==userId)return;
  Object.assign(community,updated);const listed=state.communities.find(item=>item.id===community.id);
  if(listed)Object.assign(listed,updated);
  toast('Community settings saved.');
  if(state.page==='community'&&state.activeCommunity?.id===community.id){
   Object.assign(state.activeCommunity,updated);
   if(state.managerOpen)renderCommunity();
   else updateCommunitySidebar();
  }
 }catch(err){if(status)status.textContent=errorText(err);else toast(errorText(err));}
 finally{if(button&&button.isConnected)button.disabled=false;}
}
async function reviewJoinRequest(id,status){try{await api('/communities/'+encodeURIComponent(state.activeCommunity.id)+'/requests/'+encodeURIComponent(id),'PATCH',{status});toast(status==='approved'?'Member approved.':'Request declined.');await openCommunity(state.activeCommunity.id);}catch(e){toast(errorText(e));}}
let postMediaFile=null;
function postOptions(){return ($('pollOptions')?.value||'').split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean)}
function quizQuestionEditor(index){
 return '<article class="quiz-question-editor" data-quiz-question><div class="quiz-question-editor-head"><b>Question '+(index+1)+'</b><button type="button" class="ghost small" data-remove-quiz-question>Remove</button></div><label class="field">Question prompt<input data-quiz-prompt maxlength="300" required placeholder="Enter the question"></label><label class="field">Answer options (one per line)<textarea data-quiz-options rows="4" placeholder="Answer one&#10;Answer two&#10;Answer three"></textarea></label><label class="field">Correct answer<select data-quiz-correct><option value="">Add answer options first</option></select></label></article>';
}
function updateQuizQuestionOptions(card){
 const select=card?.querySelector('[data-quiz-correct]'),area=card?.querySelector('[data-quiz-options]');if(!select||!area)return;
 const options=area.value.split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean).slice(0,6),prior=select.value;
 const priorAnswer=select.selectedOptions[0]?.dataset.answer;
 select.innerHTML='<option value="">'+(options.length?'Choose the correct answer':'Add answer options first')+'</option>'+
  options.map((x,i)=>'<option value="'+i+'" data-answer="'+escapeHTML(x)+'">'+(i+1)+'. '+escapeHTML(x)+'</option>').join('');
 const matching=options.indexOf(priorAnswer);
 if(prior!==''&&matching!==-1&&matching===options.lastIndexOf(priorAnswer))select.value=String(matching);
}
function addQuizQuestion(){
 const host=$('quizQuestionBuilder');if(!host)return;
 const count=host.querySelectorAll('[data-quiz-question]').length;if(count>=20){toast('A quiz can contain up to 20 questions.');return;}
 host.insertAdjacentHTML('beforeend',quizQuestionEditor(count));
}
function readQuizQuestions(){
 const cards=Array.from(document.querySelectorAll('#quizQuestionBuilder [data-quiz-question]'));
 if(!cards.length)throw new Error('Add at least one quiz question.');
 return cards.map((card,i)=>{
  const prompt=card.querySelector('[data-quiz-prompt]')?.value.trim()||'';
  const options=(card.querySelector('[data-quiz-options]')?.value||'').split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);
  const selected=card.querySelector('[data-quiz-correct]')?.value;
  const correct=selected?Number(selected):NaN;
  if(!prompt)throw new Error('Add a prompt for question '+(i+1)+'.');
  if(options.length<2)throw new Error('Question '+(i+1)+' needs at least two answer options.');
  if(options.length>6)throw new Error('Each question can have up to six answer options.');
  if(!Number.isInteger(correct)||correct<0||correct>=options.length)throw new Error('Choose the correct answer for question '+(i+1)+'.');
  return {prompt,options,correct_index:correct};
 });
}
function updatePostComposer(){
 const type=$('postType')?.value||'blog';
 if($('pollFields'))$('pollFields').hidden=type!=='poll';
 if($('quizFields'))$('quizFields').hidden=type!=='quiz';
 if($('postImageWrap'))$('postImageWrap').hidden=false;
 if($('wikiCoverHint'))$('wikiCoverHint').hidden=type!=='wiki';
 if(type==='quiz'&&!$('quizQuestionBuilder')?.querySelector('[data-quiz-question]'))addQuizQuestion();
 $('quizFields')?.querySelectorAll('input, textarea, select, button').forEach(control=>{control.disabled=type!=='quiz';});
}
async function loadCommunityFeed(communityId){
 const path='/communities/'+encodeURIComponent(communityId)+'/posts';
 const {items=[]}=await api(path);
 const posts=await enrichCommunityFeedPosts(communityId,items);
 // The unpaged endpoint returns the first 100 posts. Continue with its 20-post pages.
 if(items.length<100)return posts;
 const byId=new Map(posts.map(post=>[post.id,post]));
 let hasMore=true;
 for(let page=100/COMMUNITY_FEED_PAGE_SIZE;hasMore;page++){
  const result=await api(path+'?page='+page);
  const olderPosts=await enrichCommunityFeedPosts(communityId,result.items||[]);
  for(const post of olderPosts){
   if(!byId.has(post.id))byId.set(post.id,post);
  }
  hasMore=result.has_more===true;
 }
 return [...byId.values()];
}
async function enrichCommunityFeedPosts(communityId,posts){
 if(!posts.length)return posts;
 try{
  const missingIds=posts.filter(post=>!post.author_id).map(post=>post.id);
  if(missingIds.length){
   const {data,error}=await sb.from('posts').select('id,author_id').eq('community_id',communityId).in('id',missingIds);
   if(error)throw error;
   const authorsByPost=new Map(data.map(post=>[post.id,post.author_id]));
   posts=posts.map(post=>post.author_id?post:{...post,author_id:authorsByPost.get(post.id)});
  }
  const comments=posts.flatMap(post=>post.comments||[]);
  const missingCommentIds=[...new Set(comments.filter(c=>!c.author_id&&c.id).map(c=>c.id))];
  const commentAuthors=new Map();
  for(let i=0;i<missingCommentIds.length;i+=150){
   const {data,error}=await sb.from('post_comments').select('id,author_id').in('id',missingCommentIds.slice(i,i+150));
   if(error){console.warn('Comment author lookup unavailable',error);continue;}
   for(const c of data||[])commentAuthors.set(c.id,c.author_id);
  }
  const ids=[...new Set([...posts.map(post=>post.author_id),...comments.map(c=>c.author_id||commentAuthors.get(c.id))].filter(Boolean))];
  if(!ids.length)return posts;
  const [local,global,attachments]=await Promise.all([
   sb.from('community_profiles').select('user_id,nickname,avatar_url').eq('community_id',communityId).in('user_id',ids),
   sb.from('profiles').select('id,username,avatar_url').in('id',ids),
   sb.from('post_comments').select('id').in('post_id',posts.map(post=>post.id)).eq('has_image',true)
  ]);
  if(attachments.error)console.warn('Post comment attachments unavailable',attachments.error);
  const attachedIds=new Set((attachments.data||[]).map(comment=>comment.id));
  const localById=new Map((local.data||[]).map(profile=>[profile.user_id,profile]));
  const globalById=new Map((global.data||[]).map(profile=>[profile.id,profile]));
  return posts.map(post=>{
   const communityProfile=localById.get(post.author_id);
   const globalProfile=globalById.get(post.author_id);
   return {...post,comments:(post.comments||[]).map(comment=>{
    const authorId=comment.author_id||commentAuthors.get(comment.id);
    const c=localById.get(authorId),g=globalById.get(authorId);
    return {...comment,author_id:authorId,has_image:attachedIds.has(comment.id),author:{...comment.author,username:c?.nickname||g?.username||comment.author?.username||comment.username||'WIRED member',avatar_url:c?.avatar_url||g?.avatar_url||comment.author?.avatar_url||comment.avatar_url||null}};
   }),
    authorName:communityProfile?.nickname||globalProfile?.username||post.username,
    authorAvatar:communityProfile?.avatar_url||globalProfile?.avatar_url||post.avatar_url};
  });
 }catch(error){
  console.warn('Community post author details unavailable',error);
  return posts;
 }
}
let communityFeedRefreshSequence=0;
let communityFeedAppliedSequence=0;
async function refreshCommunityPosts(){
 const community=state.activeCommunity;
 const userId=state.user?.id;
 if(!community||!userId||state.page!=='community')return;
 const sequence=++communityFeedRefreshSequence;
 const isCurrent=()=>state.page==='community'&&state.activeCommunity===community&&state.user?.id===userId&&sequence>=communityFeedAppliedSequence;
 let posts;
 try{posts=await loadCommunityFeed(community.id);}
 catch(error){if(isCurrent())throw error;return;}
 if(!isCurrent())return;
 communityFeedAppliedSequence=sequence;
 state.posts=posts;
 state.communityFeedError=null;
 if(!['compose','profile'].includes(state.communityTab)&&!state.managerOpen&&!$('closeLocalProfile')&&!$('backChats'))renderCommunity();
}
const pendingCommunityPosts=new Set();
const communityPostUploads=new WeakMap();
function communityPostSubmissionKey(userId,communityId){
 return userId+':'+communityId;
}
function communityImageExtension(file){
 if(!file?.size||file.size>10*1024*1024)throw new Error('Choose an image up to 10 MB.');
 const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
 if(!ext)throw new Error('Choose JPG, PNG, WEBP, or GIF images.');
 return ext;
}
function sharedFolderImage(post){
 const urls=Array.isArray(post.metadata?.media_urls)?post.metadata.media_urls:[post.metadata?.media_url];
 return urls.length===1&&typeof urls[0]==='string'&&/^https:\/\//i.test(urls[0])?urls[0]:null;
}

let sharedFolderSelection={communityId:null,userId:null,album:''};
function bindCommunitySharedFolder(panel,communityId){
 const userId=state.user.id;
 const current=()=>panel.isConnected&&state.user?.id===userId&&isCommunitySection(communityId,'gallery');
 const status=panel.querySelector('[role="status"]');
 const items=panel.querySelector('[data-gallery-items]');
 const more=panel.querySelector('[data-gallery-more]');
 const filter=panel.querySelector('[data-gallery-album]');
 if(sharedFolderSelection.communityId!==communityId||sharedFolderSelection.userId!==userId){
  sharedFolderSelection={communityId,userId,album:''};
 }
 let album=sharedFolderSelection.album,page=0,request=0,albums=[];
 async function loadAlbums(){
  const {data,error}=await sb.rpc('community_shared_folder_albums',{p_community_id:communityId});
  if(!current())return;
  if(error){toast('Could not load Shared Folder albums.');return;}
  albums=data||[];
  for(const entry of albums)filter.add(new Option(entry.name,entry.key));
  if(album&&!albums.some(entry=>entry.key===album))filter.add(new Option(album,album));
  filter.value=album;
 }

 async function load(){
  const sequence=++request;
  more.disabled=true;
  status.textContent='Loading images…';
  try{
   const size=24;
   let query=sb.from('posts').select('id,author_id,title,metadata,created_at')
    .eq('community_id',communityId).eq('kind','image').eq('removed',false);
   if(album)query=query.eq('metadata->>shared_folder_album_key',album);
   const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*size,(page+1)*size);
   if(error)throw error;
   if(!current()||sequence!==request)return;
   for(const post of data.slice(0,size)){
    const url=sharedFolderImage(post);
    if(!url)continue;
    const card=document.createElement('article');
    card.className='community-photo-tile';
    card.innerHTML='<button type="button" class="ghost" data-gallery-view><img src="'+escapeHTML(url)+'" alt="'+escapeHTML(post.title)+'" loading="lazy" decoding="async"></button><p>'+escapeHTML(post.title)+'</p>'+
     '<details><summary aria-label="Photo options for '+escapeHTML(post.title)+'">⋯</summary>'+
     (post.author_id!==userId?'<button type="button" class="ghost small" data-gallery-flag>Flag image</button>':'<button type="button" class="ghost small" data-gallery-move>Move to album</button>')+'</details>';
    card.querySelector('[data-gallery-view]').onclick=()=>openProfileReportDialog(post.title,
     '<img class="post-media" src="'+escapeHTML(url)+'" alt="'+escapeHTML(post.title)+'">');
    card.querySelector('[data-gallery-flag]')?.addEventListener('click',()=>openCommunityPostFlag(post,'Image'));
    card.querySelector('[data-gallery-move]')?.addEventListener('click',()=>openSharedFolderMove(post,communityId,userId,albums));
    items.append(card);
   }
   page++;
   more.hidden=data.length<=size;
   more.textContent='Load more';
   status.textContent=!items.childElementCount&&more.hidden?'No images in Shared Folder yet.':'';
  }catch(error){
   if(!current()||sequence!==request)return;
   status.textContent=errorText(error);
   more.hidden=false;
   more.textContent='Retry';
  }finally{if(sequence===request)more.disabled=false;}
 }
 filter.onchange=()=>{
  album=sharedFolderSelection.album=filter.value;
  page=0;
  items.replaceChildren();
  more.hidden=true;
  void load();
 };
 more.onclick=load;
 panel.querySelector('[data-gallery-upload]').onclick=()=>openSharedFolderUpload(communityId,userId,album,albums);
 void loadAlbums();
 void load();
}

function openSharedFolderMove(post,communityId,userId,albums){
 const dialog=openProfileReportDialog('Move to album',
  '<form><label class="field">Album<input name="album" list="sharedFolderMoveAlbums" maxlength="60"></label>'+
  '<datalist id="sharedFolderMoveAlbums"></datalist><p class="hint">Clear the album name to remove the image from its album.</p>'+
  '<p role="status"></p><button type="submit" class="primary">Save</button></form>');
 const form=dialog.querySelector('form');
 const names=form.querySelector('datalist');
 for(const entry of albums)names.append(new Option(entry.name,entry.name));
 form.elements.album.value=post.metadata?.shared_folder_album||'';
 const button=form.querySelector('[type="submit"]');
 const status=form.querySelector('[role="status"]');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled||state.user?.id!==userId||!isCommunitySection(communityId,'gallery'))return;
  button.disabled=true;
  status.textContent='Saving…';
  try{
   const {data,error}=await sb.rpc('move_shared_folder_image',{
    p_post_id:post.id,p_community_id:communityId,p_album:form.elements.album.value
   });
   if(error)throw error;
   dialog.close();
   if(state.user?.id!==userId)return;
   toast(data?'Image moved to album.':'Image removed from its album.');
   if(isCommunitySection(communityId,'gallery')){
    sharedFolderSelection={communityId,userId,album:data||''};
    renderCommunity();
   }
  }catch(error){if(dialog.open)status.textContent=errorText(error);}
  finally{button.disabled=false;}
 };
}

function openSharedFolderUpload(communityId,userId,album,albums){
 const dialog=openProfileReportDialog('Upload to Shared Folder',
  '<form><label class="field">Title<input name="title" required maxlength="120"></label>'+
  '<label class="field">Photo or GIF<input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif" required></label>'+
  '<label class="field">Album (optional)<input name="album" maxlength="60" list="sharedFolderAlbumNames"></label><datalist id="sharedFolderAlbumNames"></datalist>'+
  '<p role="status"></p><button type="submit" class="primary">Upload</button></form>');
 const form=dialog.querySelector('form');
 const button=form.querySelector('[type="submit"]');
 const status=form.querySelector('[role="status"]');
 const names=dialog.querySelector('datalist');
 for(const entry of albums)names.append(new Option(entry.name,entry.name));
 form.elements.album.value=albums.find(entry=>entry.key===album)?.name||album;
 let uploadedFile,uploadedUrl;
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled||state.user?.id!==userId||!isCommunitySection(communityId,'gallery'))return;
  button.disabled=true;
  status.textContent='Uploading…';
  try{
   const title=form.elements.title.value.trim();
   if(!title)throw new Error('Enter a title.');
   const file=form.elements.image.files[0],ext=communityImageExtension(file);
   if(file!==uploadedFile){
    const media=sb.storage.from('post-media'),path=userId+'/'+crypto.randomUUID()+'.'+ext;
    const {error}=await media.upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if(error)throw error;
    uploadedUrl=media.getPublicUrl(path).data.publicUrl;
    uploadedFile=file;
   }
   if(state.user?.id!==userId||!dialog.open)return;
   const albumName=form.elements.album.value.trim().replace(/\s+/g,' ');
   const albumKey=albumName.toLowerCase();
   const metadata={media_url:uploadedUrl,media_urls:[uploadedUrl]};
   if(albumName){metadata.shared_folder_album=albumName;metadata.shared_folder_album_key=albumKey;}
   await api('/communities/'+encodeURIComponent(communityId)+'/posts','POST',{title,body:'',kind:'image',metadata});
   if(isCommunitySection(communityId,'gallery')&&state.user?.id===userId)sharedFolderSelection={communityId,userId,album:albumKey};
   dialog.close();
   if(state.user?.id===userId){
    toast('Image added to Shared Folder.');
    if(state.page==='community'&&state.activeCommunity?.id===communityId){
     void refreshCommunityPosts().catch(()=>{if(isCommunitySection(communityId,'gallery'))renderCommunity();});
    }
   }
  }catch(error){if(dialog.open)status.textContent=errorText(error);}
  finally{button.disabled=false;}
 };
}

async function createPost(e){
 e.preventDefault();
 const communityId=state.activeCommunity?.id,userId=state.user?.id;
 if(!communityId||!userId)return;
 const submissionKey=communityPostSubmissionKey(userId,communityId);
 const form=e.currentTarget;
 if(pendingCommunityPosts.has(submissionKey)||form.dataset.published)return;
 const button=form.querySelector('[type="submit"]');
 const publishError=form.querySelector('[data-post-publish-error]');
 publishError.textContent='';
 pendingCommunityPosts.add(submissionKey);
 button.disabled=true;
 button.textContent='Publishing…';
 try{
  const title=$('postTitle').value.trim(),body=$('postBody').value.trim();
  const kind=$('postType').value,metadata={},files=Array.from($('postImage')?.files||[]);
  if((await loadCommunityPostTypes(communityId)).has(kind))throw new Error('This post type is disabled in this community.');
  if(!title)throw new Error('Enter a title.');
  if(files.length>5)throw new Error('You can attach up to 5 images to one post.');
  if(kind==='image'&&!files.length)throw new Error('Choose at least one image for an image post.');
  const attachments=files.map(file=>({file,ext:communityImageExtension(file)}));
  if(kind==='poll'){
   metadata.options=postOptions();
   if(metadata.options.length<2)throw new Error('Add at least two poll options.');
   if(metadata.options.length>8)throw new Error('A poll can have up to eight options.');
  }
  if(kind==='quiz')metadata.questions=readQuizQuestions();
  // Reuse completed uploads when the member retries from this composer.
  let uploads=communityPostUploads.get(form);
  if(uploads?.key!==submissionKey){
   uploads={key:submissionKey,urls:new WeakMap()};
   communityPostUploads.set(form,uploads);
  }
  const urls=[];
  const media=sb.storage.from('post-media');
  for(const {file,ext} of attachments){
   let url=uploads.urls.get(file);
   if(!url){
    const path=userId+'/'+crypto.randomUUID()+'.'+ext;
    const {error:uploadError}=await media.upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if(uploadError)throw uploadError;
    url=media.getPublicUrl(path).data.publicUrl;
    uploads.urls.set(file,url);
   }
   urls.push(url);
  }
  if(urls.length){metadata.media_urls=urls;metadata.media_url=urls[0];}
  await api('/communities/'+encodeURIComponent(communityId)+'/posts','POST',{title,body,kind,metadata});
  communityPostUploads.delete(form);
  form.dataset.published='true';
  form.dispatchEvent(new CustomEvent('community-post-published',{detail:kind}));
  toast('Your '+kind+' has been published.');
  if(state.page==='community'&&state.activeCommunity?.id===communityId&&state.user?.id===userId){
   try{
    if(state.communityTab==='compose')await openCommunitySection('latest');
    await refreshCommunityPosts();
   }
   catch(error){
    console.warn('Published post; community feed refresh failed',error);
    if(state.page==='community'&&state.activeCommunity?.id===communityId&&state.user?.id===userId&&state.communityTab==='latest'){
     state.communityFeedError=error;
     renderCommunity();
    }
   }
  }
 }catch(error){
  if(form.isConnected)publishError.textContent=errorText(error);
  else toast(errorText(error));
 }
 finally{
  pendingCommunityPosts.delete(submissionKey);
  if(state.page==='community'&&state.activeCommunity?.id===communityId&&state.user?.id===userId){
   const currentForm=$('postForm');
   if(currentForm&&!currentForm.dataset.published){
    const currentButton=currentForm.querySelector('[type="submit"]');
    currentButton.disabled=false;
    currentButton.textContent='Publish to community';
   }
  }
 }
}

const pendingPostVotes=new Set();
async function voteOnPost(id,optionIndex,button){
 const userId=state.user?.id;
 const community=state.activeCommunity;
 if(!userId||!community)return;
 const key=userId+':'+id;
 if(pendingPostVotes.has(key))return;
 pendingPostVotes.add(key);
 const options=Array.from(button.closest('.poll-options')?.querySelectorAll('[data-vote-post]:enabled')||[]);
 for(const option of options)option.disabled=true;
 const post=state.posts.find(p=>p.id===id);
 try{
  const result=await api('/posts/'+encodeURIComponent(id)+'/vote','POST',{option_index:optionIndex});
  const isQuiz=post?.kind==='quiz';
  if(isQuiz)toast(result.correct?'Correct answer!':'Not quite — try another answer.');
  if(state.user?.id===userId&&state.page==='community'&&state.activeCommunity===community){
   try{await refreshCommunityPosts();}
   catch(error){toast((isQuiz?'Answer submitted.':'Vote recorded.')+' Could not refresh the community feed: '+errorText(error));}
  }
 }catch(error){toast(errorText(error));}
 finally{
  pendingPostVotes.delete(key);
  for(const option of options)option.disabled=false;
 }
}
const pendingQuizAttempts=new Set();
function bindQuizPlay(form){
 const steps=Array.from(form.querySelectorAll('.quiz-run-question'));
 const setup=form.querySelector('[data-quiz-setup]');
 const start=form.querySelector('[data-quiz-start]');
 const modeSelect=form.querySelector('[data-quiz-mode]');
 const attemptStatus=form.querySelector('[data-quiz-attempt-status]');
 const clock=form.querySelector('[data-quiz-clock]');
 const play=form.querySelector('[data-quiz-play]');
 const back=form.querySelector('[data-quiz-back]');
 const next=form.querySelector('[data-quiz-next]');
 const submit=form.querySelector('[type="submit"]');
 let index=0;
 let seconds=0;
 let deadline=0;
 let timer;

 function stopTimer(){
  clearTimeout(timer);
  deadline=0;
 }

 function expireAttempt(){
  stopTimer();
  for(const input of form.querySelectorAll('input[type="radio"]'))input.checked=false;
  play.hidden=true;
  setup.hidden=false;
  attemptStatus.textContent='Time ran out. Start a new attempt to try again.';
  start.focus();
 }

 function checkDeadline(){
  if(!deadline||performance.now()<deadline)return true;
  expireAttempt();
  return false;
 }

 function tick(){
  if(!form.isConnected){stopTimer();return;}
  if(!checkDeadline())return;
  clock.textContent=Math.ceil((deadline-performance.now())/1000)+' seconds left';
  timer=setTimeout(tick,100);
 }

 function showQuestion(){
  stopTimer();
  steps.forEach((step,i)=>{step.hidden=i!==index;});
  form.querySelector('[data-quiz-progress]').textContent='Question '+(index+1)+' of '+steps.length;
  back.hidden=index===0||seconds>0;
  next.hidden=index===steps.length-1;
  submit.hidden=!next.hidden;
  clock.hidden=seconds===0;
  if(seconds){
   deadline=performance.now()+seconds*1000;
   tick();
  }
  const current=steps[index];
  (current.querySelector('input:checked')||current.querySelector('input'))?.focus();
 }

 start.onclick=()=>{
  const mode=modeSelect.value;
  seconds=mode==='hell'?5:mode==='timed'?10:0;
  for(const label of form.querySelectorAll('.quiz-run-option span')){
   label.style.rotate=mode==='hell'?'180deg':'';
   label.style.display=mode==='hell'?'inline-block':'';
  }
  index=0;
  attemptStatus.textContent='';
  setup.hidden=true;
  play.hidden=false;
  showQuestion();
 };
 back.onclick=()=>{if(index>0&&!seconds){index--;showQuestion();}};
 next.onclick=()=>{
  if(next.hidden||!checkDeadline())return;
  if(!steps[index].querySelector('input:checked')){
   steps[index].querySelector('input')?.reportValidity();
   return;
  }
  index++;
  showQuestion();
 };
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(play.hidden||index!==steps.length-1||!checkDeadline())return;
  stopTimer();
  clock.hidden=true;
  void submitQuiz(event,form.dataset.quizSubmit);
 });
}

async function openQuizRankings(id){
 const userId=state.user?.id;
 const dialog=openProfileReportDialog('Quiz rankings',
  '<p class="hint">Only your first attempt counts. Retakes are for practice.</p><p role="status">Loading rankings…</p><ol data-quiz-ranking-list></ol>');
 const status=dialog.querySelector('[role="status"]');
 try{
  const {data,error}=await sb.rpc('get_post_quiz_rankings',{p_post_id:id});
  if(error)throw error;
  if(!dialog.open||state.user?.id!==userId)return;
  status.textContent=data.length?'':'No ranked attempts yet.';
  const list=dialog.querySelector('[data-quiz-ranking-list]');
  for(const row of data){
   const item=document.createElement('li');
   item.textContent='#'+row.place+' · '+row.username+' · '+row.score+'/'+row.total;
   list.append(item);
  }
 }catch(error){
  if(dialog.open&&state.user?.id===userId)status.textContent=errorText(error);
 }
}

async function submitQuiz(event,id){
 event.preventDefault();
 const form=event.currentTarget;
 const userId=state.user?.id;
 const community=state.activeCommunity;
 const section=state.communityTab;
 const post=state.posts.find(p=>p.id===id);
 const questions=post?.metadata?.questions||[];
 if(!userId||!community||!questions.length)return;
 const key=userId+':'+id;
 if(pendingQuizAttempts.has(key))return;
 const answers=[];
 for(let i=0;i<questions.length;i++){
  const choice=form.querySelector('input[name="quiz-answer-'+i+'"]:checked');
  if(!choice){toast('Answer every question before submitting.');return;}
  answers.push(Number(choice.value));
 }
 const button=form.querySelector('button[type="submit"]');
 pendingQuizAttempts.add(key);
 if(button){button.disabled=true;button.textContent='Scoring…';}
 try{
  const result=await api('/posts/'+encodeURIComponent(id)+'/quiz-submit','POST',{answers});
  if(state.user?.id!==userId||state.page!=='community'||state.activeCommunity!==community)return;
  state.quizResults[id]=result;
  if(state.communityTab===section&&!state.managerOpen&&!$('closeLocalProfile')&&!$('backChats'))renderCommunity();
 }catch(error){
  if(state.user?.id===userId)toast(errorText(error));
 }finally{
  pendingQuizAttempts.delete(key);
  if(button){button.disabled=false;button.textContent='Submit quiz';}
 }
}

function openMemberModeration(panel,community,userId,name){
 const trigger=panel.querySelector('#communityMemberModeration');
 const current=()=>panel.isConnected&&state.page==='community'&&state.activeCommunity?.id===community.id;
 if(!current()||$('memberModerationDialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='memberModerationDialog';
 dialog.setAttribute('aria-labelledby','memberModerationTitle');
 dialog.innerHTML='<h2 id="memberModerationTitle">'+escapeHTML(name)+'</h2>'+
  '<form method="dialog"><button class="ghost" value="close" autofocus>Close</button></form>'+
  '<div class="member-moderation-actions"><button class="ghost" type="button" data-member-history aria-expanded="false">View moderation history</button></div>'+
  '<section id="memberModerationHistory" hidden></section>';
 let action=null;
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(!current())return;
  trigger?.focus();
  if(action==='hide-profile'||action==='restore-profile')void changeCommunityProfileVisibility(community,userId,action==='hide-profile');
  if(action==='strike')void strikeCommunityMember(community,userId);
  if(action==='ban'||action==='unban')void setMemberBanned(userId,action==='ban');
 },{once:true});
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 document.body.append(dialog);
 dialog.showModal();
 const historyButton=dialog.querySelector('[data-member-history]');
 const history=dialog.querySelector('#memberModerationHistory');
 historyButton.addEventListener('click',async()=>{
  history.hidden=!history.hidden;
  historyButton.setAttribute('aria-expanded',String(!history.hidden));
  if(history.hidden)return;
  history.textContent='Loading moderation history…';
  try{
   const {data,error}=await sb.from('moderation_actions').select('action,details,created_at')
    .eq('community_id',community.id).eq('target_user_id',userId).order('created_at',{ascending:false}).limit(100);
   if(error)throw error;
   history.innerHTML=(data||[]).map(row=>'<div class="moderation-row"><div><b>'+escapeHTML(row.action.replaceAll('_',' '))+
    '</b><p class="hint">'+escapeHTML(new Date(row.created_at).toLocaleString())+'</p><p>'+escapeHTML(row.details)+'</p></div></div>'
   ).join('')||'<p class="empty">No moderation history for this member.</p>';
  }catch(error){history.textContent=errorText(error);}
 });
 if(userId===state.user?.id)return;
 void (async()=>{
  try{
   const [membership,banStatus,visibility]=await Promise.all([
    sb.from('community_members').select('role').eq('community_id',community.id).eq('user_id',userId).maybeSingle(),
    sb.from('community_bans').select('former_role,expires_at').eq('community_id',community.id).eq('user_id',userId).maybeSingle(),
    sb.rpc('community_profile_is_hidden',{p_community_id:community.id,p_user_id:userId})
   ]);
   if(membership.error||banStatus.error||visibility.error)throw membership.error||banStatus.error||visibility.error;
   const ban=banStatus.data,banned=!!ban&&(!ban.expires_at||Date.parse(ban.expires_at)>Date.now());
   const role=banned?ban.former_role:membership.data?.role;
   if(!dialog.open||!current()||!role||role==='owner'||userId===community.owner_id||
      role==='mod'&&state.user?.id!==community.owner_id)return;
   const actions=dialog.querySelector('.member-moderation-actions');
   actions.insertAdjacentHTML('beforeend',(!banned&&communityContentPermissionEnabled('strikes')?'<button class="ghost" type="button" data-member-sanction="strike">Issue strike</button>':'')+
    (communityContentPermissionEnabled('bans')?'<button class="ghost" type="button" data-member-sanction="'+(banned?'unban':'ban')+'">'+(banned?'Lift ban':'Ban member')+'</button>':''));
   if(!banned&&communityContentPermissionEnabled('profile_moderation'))actions.insertAdjacentHTML('beforeend',visibility.data
    ? '<button type="button" class="ghost" data-member-sanction="restore-profile">Restore Profile</button>'
    : '<button type="button" class="ghost" data-member-sanction="hide-profile">Hide Profile</button>');
   actions.querySelectorAll('[data-member-sanction]').forEach(button=>button.addEventListener('click',()=>{
    action=button.dataset.memberSanction;
    dialog.close();
   }));
  }catch(error){
   if(dialog.open&&current())toast(errorText(error));
  }
 })();
}
async function changeCommunityProfileVisibility(community,userId,hide){
 const actor = state.user?.id;
 const current = () => state.page==='community'&&state.activeCommunity===community&&state.user?.id===actor;
 const reason = await wiredDialog(hide?'Reason for hiding this community profile':'Reason for restoring this community profile',{
  input:true,multiline:true,maxLength:500,danger:hide
 });
 if(reason===null||!current())return;
 if(!reason.trim()){toast('Enter a moderation reason.');return;}
 try{
  const {error}=await sb.rpc('set_community_profile_hidden',{
   p_community_id:community.id,p_user_id:userId,p_hidden:hide,p_reason:reason.trim()
  });
  if(error)throw error;
  toast(hide?'Community profile hidden.':'Community profile restored.');
  if(current()&&state.communityProfileId===userId)await openCommunityMemberProfile(userId,community.id);
 }catch(error){toast(errorText(error));}
}
async function strikeCommunityMember(community,userId){
 const reason=await wiredDialog('Reason for the strike',{input:true,multiline:true,maxLength:500,danger:true});
 if(reason===null||state.page!=='community'||state.activeCommunity?.id!==community.id)return;
 if(!reason.trim()){toast('Enter a reason to issue a strike.');return;}
 try{
  const {error}=await sb.rpc('issue_community_strike',{p_community_id:community.id,p_user_id:userId,p_reason:reason.trim()});
  if(error)throw error;
  toast('Strike recorded and member notified.');
 }catch(error){toast(errorText(error));}
}
function manageCommunityProfileTitles(badges,cid,userId,name,titles,canAssign=true) {
 const own=userId===state.user?.id;
 const dialog=openProfileReportDialog('Manage Titles',`<p>${escapeHTML(name)}</p><ul class="community-title-editor-list"></ul>${canAssign?'<form><label>New title <input name="title" maxlength="40" required></label><button type="submit" class="primary small">Add Title</button></form>':''}<p class="hint" role="status"></p>`);
 const list=dialog.querySelector('ul'),form=dialog.querySelector('form'),status=dialog.querySelector('[role="status"]');
 let busy=false;
 const table=()=>sb.from('community_profile_titles');
 const render=()=>{
  badges.innerHTML=titles.map(title=>`<li>${escapeHTML(title)}</li>`).join('');
  badges.hidden=!titles.length;
  list.innerHTML=titles.map((title,index)=>`<li><span>${escapeHTML(title)}</span>${own?`<button type="button" data-move="-1" data-index="${index}" aria-label="Move title up" ${index===0?'disabled':''}>↑</button><button type="button" data-move="1" data-index="${index}" aria-label="Move title down" ${index===titles.length-1?'disabled':''}>↓</button>`:''}<button type="button" data-remove-title="${index}">Remove</button></li>`).join('');
 };
 const reload=async()=>{const {data,error}=await table().select('title').eq('community_id',cid).eq('user_id',userId).order('display_order').order('created_at').order('title');if(error)throw error;titles.splice(0,titles.length,...data.map(row=>row.title));};
 const run=async action=>{if(busy)return;busy=true;dialog.querySelectorAll('button,input').forEach(el=>el.disabled=true);try{await action();await reload();status.textContent='Titles updated.';}catch(error){status.textContent=errorText(error);try{await reload();}catch{}}finally{busy=false;dialog.querySelectorAll('button,input').forEach(el=>el.disabled=false);render();}};
 if(form)form.onsubmit=event=>{event.preventDefault();const title=form.elements.title.value.trim();if(title)void run(async()=>{const {error}=await table().insert({community_id:cid,user_id:userId,title});if(error)throw error;form.reset();});};
 list.onclick=event=>{const b=event.target.closest('button');if(!b||busy)return;if(b.hasAttribute('data-remove-title')){const title=titles[Number(b.dataset.removeTitle)];void run(async()=>{const {error}=await table().delete().eq('community_id',cid).eq('user_id',userId).eq('title',title).select('title').single();if(error)throw error;});}else if(own&&b.hasAttribute('data-move')){const from=Number(b.dataset.index),to=from+Number(b.dataset.move);if(to<0||to>=titles.length)return;const next=[...titles];[next[from],next[to]]=[next[to],next[from]];void run(async()=>{for(let index=0;index<next.length;index++){const {error}=await table().update({display_order:index}).eq('community_id',cid).eq('user_id',userId).eq('title',next[index]).select('title').single();if(error)throw error;}});}};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.querySelector('[data-profile-report-close]').onclick=()=>{if(!busy)dialog.close();};
 render();
}

let communityProfileRequest=0;
const communityAchievementLabels={
 first_checkin:'First Check-in',
 first_post:'First Post',
 first_poll:'First Poll Vote'
};
async function showCommunityAchievements(slot,communityId,memberId,viewerId){
 try{
  const {data,error}=await sb.rpc('community_profile_achievements',{p_community:communityId,p_member:memberId});
  if(error)throw error;
  if(!slot.isConnected||state.user?.id!==viewerId||state.activeCommunity?.id!==communityId)return;
  const earned=(data||[]).filter(key=>Object.hasOwn(communityAchievementLabels,key));
  if(!earned.length)return;
  slot.innerHTML='<h3>Achievements</h3><ul class="community-profile-titles" aria-label="Earned achievements">'+
   earned.map(key=>'<li>'+escapeHTML(communityAchievementLabels[key])+'</li>').join('')+'</ul>';
  slot.hidden=false;
 }catch(error){console.warn('Community achievements unavailable',error);}
}

async function openProfileAesthetic(cid=null){
 const userId=state.user?.id;
 const page=state.page;
 if(!userId||document.querySelector('dialog[data-profile-aesthetic]'))return;
 const current=()=>state.user?.id===userId&&state.page===page&&
  (!cid||(state.activeCommunity?.id===cid&&state.communityProfileId===userId));
 const slots={...profileCosmeticSlots,chat_bubble:'Chat Bubble'};
 const slotNames=Object.keys(slots);
 const field=slot=>'equipped_'+slot+'_item_id';
 try{
  const [inventory,equipment,profile]=await Promise.all([
   sb.rpc('my_store_inventory'),
   cid?sb.from('community_profile_cosmetics').select('slot,purchase_id').eq('community_id',cid).eq('user_id',userId):null,
   cid?sb.from('community_profiles').select('cover_url,background_image_path').eq('community_id',cid).eq('user_id',userId).maybeSingle():
    sb.from('profiles').select(['cover_url','background_image_path',...slotNames.map(field)].join(',')).eq('id',userId).single()
  ]);
  if(!current()||document.querySelector('dialog[data-profile-aesthetic]'))return;
  if(inventory.error||equipment?.error||profile.error)throw inventory.error||equipment?.error||profile.error;
  let backgroundPath=profile.data?.background_image_path,coverUrl=profile.data?.cover_url;
  const purchases=inventory.data||[];
  const items=new Map(purchases.map(p=>[String(p.id),p.global_store_items]));
  state.globalStoreItems=[...new Map([...(state.globalStoreItems||[]),...items.values()].filter(Boolean).map(item=>[item.id,item])).values()];
  const equipped=cid?Object.fromEntries((equipment.data||[]).map(row=>[row.slot,String(row.purchase_id)])):
   Object.fromEntries(slotNames.map(slot=>[slot,profile.data[field(slot)]]));
  const slotPurchases=slot=>purchases.filter(p=>profileCosmeticFitsSlot(p.global_store_items,slot));
  const isEquipped=(slot,p)=>String(equipped[slot]||'')===String(cid?p.id:p.global_store_items?.id);
  const dialog=openProfileReportDialog('Customize Profile',`<p class="hint">Only this ${cid?'community':'global'} profile will change.</p><form class="wired-aesthetic-form">
   <div class="wired-aesthetic-tabs" role="group" aria-label="Customization source"><button type="button" data-aesthetic-tab="cosmetics" aria-pressed="true">My cosmetics</button><button type="button" data-aesthetic-tab="uploads" aria-pressed="false">My uploads</button></div>
   <div data-aesthetic-pane="cosmetics"><div class="wired-aesthetic-slots" role="group" aria-label="Cosmetic type">${slotNames.map((slot,index)=>`<button type="button" data-aesthetic-slot="${slot}" aria-pressed="${index===0}">${slots[slot]}</button>`).join('')}</div>
   ${slotNames.map((slot,index)=>`<section data-aesthetic-category="${slot}" ${index?'hidden':''}><h3>${slots[slot]}</h3><select name="${slot}" hidden aria-label="${slots[slot]}"><option value="">None</option>${slotPurchases(slot).map(p=>`<option value="${escapeHTML(p.id)}" ${isEquipped(slot,p)?'selected':''}>${escapeHTML(p.global_store_items.name)}</option>`).join('')}</select><div class="wired-aesthetic-grid">
   <button type="button" class="wired-aesthetic-tile" data-aesthetic-choice="" data-choice-slot="${slot}"><span class="wired-aesthetic-art wired-aesthetic-none" aria-hidden="true">⊘</span><strong>None</strong><small data-aesthetic-choice-state></small></button>
   ${slotPurchases(slot).map(p=>`<button type="button" class="wired-aesthetic-tile" data-aesthetic-choice="${escapeHTML(p.id)}" data-choice-slot="${slot}"><span class="wired-aesthetic-art">${storeItemArt(p.global_store_items)}</span><strong>${escapeHTML(p.global_store_items.name)}</strong><small data-aesthetic-choice-state></small></button>`).join('')}</div>${slotPurchases(slot).length?'':'<p class="hint">No owned cosmetics in this category yet. Browse the WIRED Store to find more.</p>'}</section>`).join('')}</div>
   <div data-aesthetic-pane="uploads" hidden><p class="hint">Choose your own artwork. Uploads save separately when you press their Save button. Equipped cosmetics take precedence.</p><section class="wired-aesthetic-upload-section"><h3>Profile banner</h3><div class="profile-aesthetic-upload" data-aesthetic-upload="banner"></div></section><section class="wired-aesthetic-upload-section"><h3>Profile background</h3><div class="profile-aesthetic-upload" data-aesthetic-upload="background"></div></section></div>
   <div class="wired-aesthetic-actions"><button type="button" class="ghost" data-aesthetic-preview>Preview on Profile</button><button type="submit" class="primary">Save Aesthetic</button></div><p role="status" aria-live="polite"></p></form>`);
  dialog.dataset.profileAesthetic='';
  dialog.style.width='min(100%, 720px)';
  const form=dialog.querySelector('form');
  const syncChoices=()=>{
   for(const tile of form.querySelectorAll('[data-aesthetic-choice]')){
    const slot=tile.dataset.choiceSlot,value=tile.dataset.aestheticChoice;
    const selected=form.elements[slot].value===value;
    const saved=value?isEquipped(slot,purchases.find(p=>String(p.id)===value)||{}):!equipped[slot];
    tile.setAttribute('aria-pressed',String(selected));
    tile.querySelector('[data-aesthetic-choice-state]').textContent=saved?(value?'Equipped':'Current'):selected?'Selected · unsaved':'';
   }
  };
  form.querySelectorAll('[data-aesthetic-tab]').forEach(button=>button.onclick=()=>{
   for(const tab of form.querySelectorAll('[data-aesthetic-tab]'))tab.setAttribute('aria-pressed',String(tab===button));
   for(const pane of form.querySelectorAll('[data-aesthetic-pane]'))pane.hidden=pane.dataset.aestheticPane!==button.dataset.aestheticTab;
  });
  form.querySelectorAll('[data-aesthetic-slot]').forEach(button=>button.onclick=()=>{
   for(const tab of form.querySelectorAll('[data-aesthetic-slot]'))tab.setAttribute('aria-pressed',String(tab===button));
   for(const pane of form.querySelectorAll('[data-aesthetic-category]'))pane.hidden=pane.dataset.aestheticCategory!==button.dataset.aestheticSlot;
  });
  form.querySelectorAll('[data-aesthetic-choice]').forEach(tile=>tile.onclick=()=>{
   if(form.querySelector('[type="submit"]').disabled)return;
   form.elements[tile.dataset.choiceSlot].value=tile.dataset.aestheticChoice;
   syncChoices();
  });
  syncChoices();
  const profileCard=()=>cid?$('view')?.querySelector('.community-local-profile-detail'):$('view')?.querySelector('.profile-unified-card');
  mountAestheticBannerEditor(form.querySelector('[data-aesthetic-upload="banner"]'),userId,cid,coverUrl,url=>{
   coverUrl=url;
   if(!cid&&state.profile)state.profile.cover_url=url;
   if(current()&&!equipped.banner){
    const cover=profileCard()?.querySelector(':scope > .profile-cover');
    if(cover)cover.outerHTML=globalProfileBannerMarkup(url);
   }
  });
  mountBackgroundEditor(form.querySelector('[data-aesthetic-upload="background"]'),userId,cid,backgroundPath,path=>{
   backgroundPath=path;
   if(current()&&!equipped.background)void paintProfileBackground(profileCard(),path);
  });
  // Local file preview does not upload or mutate the profile.
  for(const root of form.querySelectorAll('[data-aesthetic-upload]')){
   const input=root.querySelector('input[type="file"]');
   if(!input)continue;
   const preview=document.createElement('img');
   preview.className='wired-aesthetic-upload-preview';
   preview.alt='Selected image preview';
   preview.hidden=true;
   input.after(preview);
   let objectUrl=null;
   const clear=()=>{if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;preview.removeAttribute('src');preview.hidden=true;};
   input.addEventListener('change',()=>{clear();const file=input.files?.[0];if(!file||!file.type.startsWith('image/'))return;objectUrl=URL.createObjectURL(file);preview.src=objectUrl;preview.hidden=false;});
   dialog.addEventListener('close',()=>{if(!Object.hasOwn(dialog.dataset,'suspendForProfilePreview')&&!dialog.isConnected)clear();});
  }
  const previewButton=form.querySelector('[data-aesthetic-preview]');
  const button=form.querySelector('[type="submit"]');
  const close=dialog.querySelector('[data-profile-report-close]');
  dialog.addEventListener('cancel',event=>{if(button.disabled)event.preventDefault();});
  previewButton.onclick=()=>{
   if(!current())return;
   const selected=Object.fromEntries(slotNames.map(slot=>[slot,items.get(form.elements[slot].value)?.id||null]));
   if(!cid){
    openGlobalProfilePreview({cover_url:coverUrl,background_image_path:backgroundPath,
     ...Object.fromEntries(slotNames.map(slot=>[field(slot),selected[slot]]))},dialog);
    return;
   }
   const preview=openProfileReportDialog('Preview on Profile','<p class="hint">Unsaved preview · only you can see this.</p><div data-aesthetic-profile-preview></div>');
   preview.style.width='min(100%, 920px)';
   preview.style.maxWidth='calc(100% - 24px)';
   preview.querySelector('h2').id='wiredAestheticPreviewTitle';
   preview.setAttribute('aria-labelledby','wiredAestheticPreviewTitle');
   preview.querySelector('[data-profile-report-close]').textContent='Back to Aesthetic';
   const target=preview.querySelector('[data-aesthetic-profile-preview]');
   target.textContent='Loading profile…';
   void openCommunityMemberProfile(userId,cid,()=>current()&&preview.open,true,{
    host:target,cosmetics:selected,cover:coverUrl,background:backgroundPath
   }).then(opened=>{if(opened!==true&&preview.open&&!target.querySelector('section'))target.textContent='Could not load this profile preview.';});
  };
  form.onsubmit=async event=>{
   event.preventDefault();
   if(!current()||button.disabled)return;
   button.disabled=previewButton.disabled=close.disabled=true;
   const choices=new FormData(form);
   const status=form.querySelector(':scope > [role="status"]');
   status.textContent='';
   try{
    for(const slot of slotNames){
     if(!current())return;
     const purchaseId=choices.get(slot);
     const itemId=items.get(purchaseId)?.id||null;
     const next=cid?purchaseId||null:itemId;
     const previous=equipped[slot]||null;
     if(next===previous)continue;
     if(cid){
      const query=next?sb.from('community_profile_cosmetics').upsert({community_id:cid,user_id:userId,slot,purchase_id:next},{onConflict:'community_id,user_id,slot'}):
       sb.from('community_profile_cosmetics').delete().eq('community_id',cid).eq('user_id',userId).eq('slot',slot);
      const {error}=await query;
      if(error)throw error;
      equipped[slot]=next;
     }else{
      const {data,error}=await sb.rpc('set_my_profile_cosmetic',{p_item_id:next||previous,p_equip:Boolean(next)});
      if(error)throw error;
      if(state.user?.id!==userId)return;
      for(const key of slotNames){
       equipped[key]=data[key]||null;
       if(state.profile)state.profile[field(key)]=equipped[key];
      }
     }
    }
    if(!current())return;
    dialog.close();
    if(cid)await openCommunityMemberProfile(userId,cid);
    else render();
    toast(cid?'Community aesthetic saved.':'Global aesthetic saved.');
   }catch(error){status.textContent=errorText(error);syncChoices();}
   finally{button.disabled=previewButton.disabled=close.disabled=false;}
  };
 }catch(error){toast(errorText(error));}
}
async function openCommunityMemberProfile(userId,cid=state.activeCommunity?.id,stillSelected=()=>true,preview=false,draft=null){
 const community=state.activeCommunity,uid=state.user?.id;
 preview=preview&&userId===uid;
 if(!uid||!cid||community?.id!==cid||state.page!=='community')return;
 const request=draft?communityProfileRequest:++communityProfileRequest;
 const isCurrent=()=>request===communityProfileRequest&&state.page==='community'&&state.activeCommunity?.id===cid&&state.user?.id===uid&&stillSelected();
 if(userId!==uid){try{const block=await wiredBlockState(userId);if(!isCurrent())return;if(block.blockedBy){toast('This profile is unavailable.');return;}if(block.blocked){const v=$('view');v.innerHTML='<section class="card"><h2>Blocked</h2><p>You blocked this member across WIRED.</p><button type="button" class="ghost" id="communityBlockedBtn">Blocked</button></section>';v.querySelector('#communityBlockedBtn')?.addEventListener('click',()=>toggleWiredBlock(userId));return;}}catch(e){toast(errorText(e));return;}}
 if(!draft){
  state.communityProfileId=userId;
  updateCommunitySidebar();
  saveWiredRoute();
 }
 try{
  const staff=!community.is_banned&&['owner','mod'].includes(state.activeCommunityRole);
  const {data:profileHidden,error:visibilityError}=await sb.rpc('community_profile_is_hidden',{
   p_community_id:cid,p_user_id:userId
  });
  if(!isCurrent())return;
  if(visibilityError)throw visibilityError;
  if(profileHidden&&(preview||(!staff&&userId!==uid))){
   const host=draft?.host||$('view');
   host.innerHTML='<section class="card"><button type="button" class="ghost small" id="backHiddenCommunityProfile">← Back</button><h2>Community Profile Hidden</h2><p>This profile is hidden by community staff.</p></section>';
   host.querySelector('#backHiddenCommunityProfile').onclick=()=>draft?host.closest('dialog')?.close():preview?openCommunityMemberProfile(userId,cid):openCommunity(cid);
   return;
  }
  const [{data:local,error},{data:global,error:ge},{data:follows,error:fe},{data:relationships,error:re},titleRows,membership]=await Promise.all([
   sb.from('community_profiles').select('nickname,bio,avatar_url,cover_url,show_global_companion,background_image_path').eq('community_id',cid).eq('user_id',userId).maybeSingle(),
   sb.from('profiles').select('username,avatar_url,equipped_frame_item_id,is_test_bot').eq('id',userId).maybeSingle(),
   sb.from('community_profile_follows').select('follower_id,following_id').eq('community_id',cid),
   sb.from('community_relationships').select('id,requester_id,recipient_id,status,ended_by').eq('community_id',cid).in('status',['pending','accepted']).or('and(requester_id.eq.'+uid+',recipient_id.eq.'+userId+'),and(requester_id.eq.'+userId+',recipient_id.eq.'+uid+')').limit(1),
   sb.from('community_profile_titles').select('title').eq('community_id',cid).eq('user_id',userId).order('display_order').order('created_at').order('title'),
   staff ? sb.from('community_members').select('banned,banned_until').eq('community_id',cid).eq('user_id',userId).maybeSingle() : {data:null}
  ]);
  if(!isCurrent())return;
  if(error||ge||fe||re)throw error||ge||fe||re;
  const name=local?.nickname||global?.username||'Community member';
  const following=(follows||[]).some(f=>f.follower_id===uid&&f.following_id===userId);
  const followsMe=(follows||[]).some(f=>f.follower_id===userId&&f.following_id===uid);
  const friends=following&&followsMe;
  const relationship=relationships?.[0];
  const {data:activeRows,error:activeError}=await sb.from('community_relationships').select('id,requester_id,recipient_id,status').eq('community_id',cid).eq('status','accepted').or('requester_id.eq.'+uid+',recipient_id.eq.'+uid).limit(1);
  if(activeError)throw activeError;
  const myActive=activeRows?.[0],myPartner=myActive?(myActive.requester_id===uid?myActive.recipient_id:myActive.requester_id):null;
  // Use the same community follow records for button state and social counts.
  // A separate filtered request can disagree with the already loaded follow state.
  const socialRows=follows||[];
  const followerIds=new Set((socialRows||[]).filter(f=>f.following_id===userId).map(f=>f.follower_id));
  const followingIds=new Set((socialRows||[]).filter(f=>f.follower_id===userId).map(f=>f.following_id));
  const socialGroups={followers:[...followerIds],following:[...followingIds],friends:[...followerIds].filter(id=>followingIds.has(id))};
  let companion=null,companionMessage='';
  if(local?.show_global_companion){
   // Always fetch the current equipped pet instead of relying on a potentially stale profile cache.
   const {data:bonded,error:bondedError}=await sb.rpc('community_profile_global_companion',{p_community_id:cid,p_user_id:userId});
   if(!bondedError&&bonded)companion=bonded;
   else if(userId===uid){
    const {data:mine,error:mineError}=await sb.rpc('my_bonded_companion');
    if(!mineError&&mine)companion=mine;
    else companionMessage='Could not load equipped companion: '+errorText(bondedError||mineError||new Error('No companion equipped'));
   }else companionMessage='Could not load community companion: '+errorText(bondedError||new Error('No companion equipped'));
  }
  let profileCommunityPoints=state.moderationMembers.find(m=>m.user_id===userId)?.communityPoints??0;
  try{
   const totals=await api('/communities/'+encodeURIComponent(cid)+'/leaderboard?member='+encodeURIComponent(userId));
   profileCommunityPoints=Number((totals.items||[]).find(member=>member.user_id===userId)?.points)||0;
  }catch(error){console.warn('Community profile XP unavailable',error);}
  if(!isCurrent())return;
  const cosmeticResult=await sb.from('community_profile_cosmetics').select('slot,item_id').eq('community_id',cid).eq('user_id',userId);
  if(!isCurrent())return;
  if(cosmeticResult.error)throw cosmeticResult.error;
  const cosmetics=draft?.cosmetics||Object.fromEntries((cosmeticResult.data||[]).map(row=>[row.slot,row.item_id]));
  if(Object.values(cosmetics).some(id=>!(state.globalStoreItems||[]).some(item=>item.id===id))){
   const catalog=await sb.from('global_store_items').select('id,sku,name').in('id',Object.values(cosmetics));
   if(!isCurrent())return;
   if(!catalog.error)state.globalStoreItems=[...(state.globalStoreItems||[]),...(catalog.data||[])];
  }
  const theme=profileThemeClass(cosmetics.theme);
  const panel=document.createElement('section');panel.className='card profile-unified-card community-local-profile-detail '+(cosmetics.theme?'equipped-profile-theme ':'')+theme+' '+profileBackgroundClass(cosmetics.background);
  const own=userId===uid&&!preview;
  const canModerate=!preview&&!own&&['owner','mod'].includes(state.activeCommunityRole);
  const target=membership.data;
  const canManageTitles=staff&&!titleRows.error&&!!target&&!target.banned&&(!target.banned_until||Date.parse(target.banned_until)<=Date.now());
  const titles=(titleRows.data||[]).map(row=>row.title);
  const relationLabel=preview?'Become mutual community friends to request a relationship':relationship?.status==='accepted'?'In a community relationship':relationship?.status==='pending'?'Relationship request pending':myActive?'Already in a community relationship':friends?'Request relationship':'Become mutual community friends to request a relationship';
  const avatar=local?.avatar_url||global?.avatar_url;
  const cover=draft?draft.cover:local?.cover_url;
  const memberStats=[['following','Following'],['followers','Followers'],['friends','Friends']];
  const editor=own?'<details class="card community-local-profile" id="communityProfileEditor" hidden><summary>Edit community profile</summary><div id="communityLocalProfile">Loading…</div></details>':'';
  panel.innerHTML=`${profileBannerMarkup(cover,cosmetics.banner,theme)}
  <div class="profile-unified-content">
   ${profileHidden?'<p class="hint">This profile is hidden from other community members.</p>':''}
   <div class="wired-local-profile-toolbar"><button type="button" class="ghost small" id="closeLocalProfile">${preview?'Close preview':'← Back'}</button>${own?`<details class="wired-profile-actions"><summary class="ghost" aria-label="Community profile options"><span class="wired-profile-dots" aria-hidden="true">⋯</span></summary><div class="wired-profile-action-panel"><button type="button" id="communityProfileEdit">Edit Profile</button><button type="button" id="communityProfileAesthetic">Add Profile Aesthetic</button><button type="button" id="communityManageOwnTitles">Manage Titles</button><button type="button" id="communityProfilePreview">Preview Profile</button><button type="button" id="communityProfilePoints">Point Stash</button><button type="button" id="copyOwnCommunityMemberId">Copy Member ID</button><button type="button" id="communityOpenProfileSettings">Settings</button></div></details>`:profileActionsMarkup(true,canModerate,canManageTitles)}</div>
   <div class="profile-person">
    <span class="community-local-avatar-wrap">${profilePortraitMarkup(avatar,cosmetics.frame,'',userId)}${communityAvatarLevelBadge({communityPoints:profileCommunityPoints})}</span>
    <div class="wired-local-profile-identity">
    <small>${escapeHTML(community.name||"Community")}</small>${profileMemberNameMarkup({
     display_name:name,is_test_bot:global?.is_test_bot,equipped_nameplate_item_id:cosmetics.nameplate,equipped_theme_item_id:cosmetics.theme
    })}
    ${communityLevelBadge({communityPoints:profileCommunityPoints})}
    <ul class="community-profile-titles" aria-label="Community titles" ${titles.length?'':'hidden'}>${titles.map(title=>`<li>${escapeHTML(title)}</li>`).join('')}</ul>
    ${titleRows.error?'<small>Community titles could not load.</small>':''}
    </div>
   </div>
  <div class="community-social-counts wired-local-profile-stats">
   <button type="button" id="communityProfileXp" title="Open community leaderboard"><strong>${Number(profileCommunityPoints||0).toLocaleString()}</strong><span>Community XP</span></button>
   ${memberStats.map(([key,label])=>`<button type="button" data-community-social="${key}"><strong>${socialGroups[key].length}</strong><span>${label}</span></button>`).join("")}
  </div>
  <div class="wired-local-profile-body">
   <section data-community-achievements hidden></section>
   ${local?.show_global_companion?`<section class="community-companion-section">${companion?profileYokaiMarkup(companion,own,!own):`<p class="hint">${escapeHTML(companionMessage)}</p>`}</section>`:""}
   <section class="profile-about community-profile-biography"><h3>About Me</h3><p id="communityProfileBio">${escapeHTML(local?.bio||"No community biography yet.")}</p></section>
   ${own&&myPartner?`<p class="hint">In a community relationship · <button type="button" class="link" data-community-profile-partner="${escapeHTML(myPartner)}">View partner profile</button></p>`:""}
   ${own?'<details class="card" id="communityProfileSettings" hidden><summary>Settings</summary></details>':""}
   ${editor}${own?"":'<div class="card-actions"><button class="ghost small" id="communityFollowBtn">'+(following?'Unfollow community profile':'Follow community profile')+'</button><button class="ghost small" id="communityRelationshipBtn" '+(!friends||relationship||myActive?'disabled':'')+'>'+escapeHTML(relationLabel)+'</button>'+(relationship?.status==='pending'&&relationship.recipient_id===uid?'<button class="primary small" id="acceptCommunityRelationship">Accept relationship</button><button class="ghost small" id="declineCommunityRelationship">Decline</button>':'')+(relationship?.status==='pending'&&relationship.requester_id===uid?'<button class="ghost small" id="cancelCommunityRelationship">Cancel request</button>':'')+(relationship?.status==='accepted'?'<button class="ghost small" id="endCommunityRelationship">End Relationship</button>':'')+'</div>'}
   <nav class="wired-local-profile-tabs" aria-label="Profile content">
    <button type="button" data-community-profile-pane="posts">Posts</button>
    <button type="button" data-community-profile-pane="wall">Wall</button>
    ${own?'<button type="button" data-community-profile-pane="saved">Saved Posts</button>':""}
   </nav>
   <section id="communityProfilePosts"></section>
   <div id="communityProfileComments" hidden><p class="hint">Loading comments…</p></div>
  </div>
  </div>`;
  void paintProfileBackground(panel,profileBackgroundClass(cosmetics.background)?null:draft?draft.background:local?.background_image_path);
  if(!own)panel.querySelector('.wired-local-profile-body .card-actions').insertAdjacentHTML('beforeend','<button type="button" class="ghost small" id="communitySendGiftBtn">Send Gift</button>');
  const manageTitles=()=>manageCommunityProfileTitles(panel.querySelector('.community-profile-titles'),cid,userId,name,titles,canManageTitles);
  panel.querySelector('#communityManageOwnTitles')?.addEventListener('click',manageTitles);
  if(!own&&!preview)bindProfileActions(panel,{id:userId,username:name},community,canModerate?()=>openMemberModeration(panel,community,userId,name):null,canManageTitles?manageTitles:null);
  if(own){
   const menu=panel.querySelector('.wired-profile-actions');
   menu.addEventListener('click',event=>{if(event.target.closest('button'))menu.open=false;});
   menu.addEventListener('keydown',event=>{if(event.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}});
   panel.querySelector('#communityProfileAesthetic').addEventListener('click',()=>openProfileAesthetic(cid));
   panel.querySelector('#communityOpenProfileSettings').addEventListener('click',()=>{
    const settings=panel.querySelector('#communityProfileSettings');
    settings.hidden=false;settings.open=true;settings.scrollIntoView({block:'nearest'});settings.querySelector('summary')?.focus();
   });
  }
  const host=draft?.host||document.getElementById('view');
  if(!host)throw new Error('Community page is not available.');
  host.replaceChildren(panel);
  void showCommunityAchievements(panel.querySelector('[data-community-achievements]'),cid,userId,uid);
  if(own){
   bindInboundChatSettings(panel.querySelector("#communityProfileSettings"),cid);
   for(const id of ["communityProfileSettings","communityProfileEditor"]){const section=panel.querySelector("#"+id);section.addEventListener("toggle",()=>{if(!section.open)section.hidden=true;});}
  }
  let wallLoaded=false;
  let contentRequest=0;
  const postsPanel=panel.querySelector('#communityProfilePosts');
  const wall=panel.querySelector('#communityProfileComments');
  const tabs=[...panel.querySelectorAll('[data-community-profile-pane]')];
  let profileWikiEntries=[];
  const renderPane=async pane=>{
   const request=++contentRequest;
   if(!preview){
    state.communityProfilePane={cid,userId,pane};
    saveWiredRoute();
   }
   for(const tab of tabs){
    if(tab.dataset.communityProfilePane===pane)tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
   }
   wall.hidden=pane!=='wall';
   postsPanel.hidden=pane==='wall';
   if(pane==='wall'){
    if(!wallLoaded){wallLoaded=true;await renderCommunityProfileComments(panel,cid,userId,preview);}
    return;
   }
   postsPanel.innerHTML='<p class="hint" role="status">Loading posts…</p>';
   try{
    const posts=await loadCommunityFeed(cid);
    const collection=pane==='saved'?await loadCommunityPostCollections(cid):null;
    if(request!==contentRequest||!panel.isConnected)return;
    const visible=collection?communityFeedPosts('saved',posts,collection):posts.filter(post=>post.author_id===userId);
    const row=post=>`<button type="button" class="wired-local-profile-post" data-profile-post-id="${escapeHTML(post.id)}" data-profile-post-section="${pane==='saved'?'saved':post.kind==='wiki'?'wiki':'latest'}"><span>${escapeHTML(post.title||'Post')}</span><span aria-hidden="true">›</span></button>`;
    const postsOnly=visible.filter(post=>!isCommunityWiki(post));
    profileWikiEntries=visible.filter(isCommunityWiki);
    const wikiShelf=profileWikiEntries.length?'<section class="wiki-profile-shelf"><h3>Wiki Entries <span>'+profileWikiEntries.length+'</span></h3>'+
     '<div class="wiki-shelf">'+profileWikiEntries.map(wikiTileMarkup).join('')+'</div></section>':'';
    postsPanel.innerHTML=(own&&pane==='posts'?'<button type="button" class="primary small" data-community-destination="compose">＋ Create a new post</button>':'')+
     (pane==='saved'?(visible.map(post=>isCommunityWiki(post)?wikiTileMarkup(post):row(post)).join('')||'<p class="hint">No saved posts in this community.</p>'):
      wikiShelf+'<h3>Posts</h3>'+(postsOnly.map(row).join('')||'<p class="hint">No posts yet.</p>'));
    if(preview)postsPanel.querySelectorAll('button').forEach(button=>button.disabled=true);
   }catch(error){
    if(request===contentRequest&&panel.isConnected)postsPanel.textContent=errorText(error);
   }
  };
  postsPanel.addEventListener('click',async event=>{
   const wiki=event.target.closest('[data-open-wiki]');
   if(wiki){openCommunityWiki(profileWikiEntries,wiki.dataset.openWiki,()=>void renderPane(state.communityProfilePane?.pane||'posts'));return;}
   const button=event.target.closest('[data-profile-post-id]');
   if(!button)return;
   await openCommunitySection(button.dataset.profilePostSection);
   document.querySelector('[data-community-post="'+CSS.escape(button.dataset.profilePostId)+'"]')?.scrollIntoView({block:'start'});
  });
  for(const tab of tabs)tab.addEventListener('click',()=>void renderPane(tab.dataset.communityProfilePane));
  const previousPane=state.communityProfilePane;
  const initialPane=previousPane?.cid===cid&&previousPane.userId===userId&&tabs.some(tab=>tab.dataset.communityProfilePane===previousPane.pane)?previousPane.pane:'posts';
  void renderPane(initialPane);
  if(preview){
   panel.querySelectorAll('button:not(#closeLocalProfile):not([data-community-profile-pane])').forEach(button=>button.disabled=true);
   panel.querySelector('#closeLocalProfile').onclick=()=>draft?host.closest('dialog')?.close():openCommunityMemberProfile(userId,cid,()=>panel.isConnected);
   return true;
  }
  if(!own)bindBondedChallenge(panel,{id:userId,username:name},companion);
  if(own)void loadCommunityLocalProfile();
  const editProfile=event=>{
   const editor=panel.querySelector('#communityProfileEditor');
   editor.hidden=false;editor.open=true;
   editor.scrollIntoView({block:'nearest'});
   editor.querySelector(event.currentTarget.id==='communityAddBio'?'textarea':'summary')?.focus();
  };
  panel.querySelector('#communityProfileEdit')?.addEventListener('click',editProfile);
  panel.querySelector('#communityAddBio')?.addEventListener('click',editProfile);
  panel.querySelector('#communityProfilePoints')?.addEventListener('click',()=>void openPointsHistory());
  panel.querySelector('#communityProfileXp').addEventListener('click',async()=>{
   await openCommunitySection('latest');
   if(isCommunitySection(cid,'latest'))await openCommunityLeaderboard();
  });
  panel.querySelector('[data-community-profile-partner]')?.addEventListener('click',()=>openCommunityMemberProfile(myPartner));
  panel.querySelector('#communitySendGiftBtn')?.addEventListener('click',()=>openGiftShopForProfile(userId,name,cid));
  panel.querySelector('#copyOwnCommunityMemberId')?.addEventListener('click',()=>void copyMemberId(userId));
  panel.querySelector('#communityProfilePreview')?.addEventListener('click',()=>openCommunityMemberProfile(userId,cid,()=>panel.isConnected,true));
  panel.querySelector('#closeLocalProfile')?.addEventListener('click',()=>preview
   ?openCommunityMemberProfile(userId,cid,()=>panel.isConnected)
   :wiredRouteHistory.length?wiredGoBack():openCommunitySection(state.communityTab==='profile'?'latest':state.communityTab));
  panel.querySelectorAll('[data-community-social]').forEach(button=>button.addEventListener('click',async()=>{
   const group=button.dataset.communitySocial,ids=socialGroups[group]||[];
   let section=panel.querySelector('#communitySocialList');
   if(!section){section=document.createElement('section');section.id='communitySocialList';section.className='profile-social-list';panel.querySelector('.community-social-counts')?.after(section);}
   if(!ids.length){section.innerHTML='<h3>'+escapeHTML(group)+'</h3><p class="hint">No community '+escapeHTML(group)+' yet.</p>';return;}
   const {data:members,error}=await sb.from('community_profiles').select('user_id,nickname,avatar_url').eq('community_id',cid).in('user_id',ids);
   if(error){section.textContent=errorText(error);return;}
   const profiles=new Map((members||[]).map(m=>[m.user_id,m]));
   section.innerHTML='<h3>'+escapeHTML(group)+'</h3>'+ids.map(id=>{const p=profiles.get(id);return '<button type="button" class="profile-social-person" data-community-social-person="'+escapeHTML(id)+'">'+profilePageAvatar(p?.avatar_url,id)+'<b>'+escapeHTML(p?.nickname||'Community member')+'</b><span>View profile →</span></button>';}).join('');
   section.querySelectorAll('[data-community-social-person]').forEach(b=>b.addEventListener('click',()=>openCommunityMemberProfile(b.dataset.communitySocialPerson)));
  }));
  panel.querySelector('#communityFollowBtn')?.addEventListener('click',async()=>{
   try{
    await setCommunityProfileFollow(cid,uid,userId,!following);
    await openCommunityMemberProfile(userId);
   }catch(e){toast(errorText(e));}
  });
  panel.querySelector('#communityRelationshipBtn')?.addEventListener('click',async()=>{
   try{
    const {error}=await sb.from('community_relationships').insert({community_id:cid,requester_id:uid,recipient_id:userId,status:'pending'});
    if(error)throw error;toast('Community relationship request sent.');await openCommunityMemberProfile(userId);
   }catch(e){toast(errorText(e));}
  });
  for(const [buttonId,status] of [['declineCommunityRelationship','declined'],['cancelCommunityRelationship','declined'],['endCommunityRelationship','ended']]){
   panel.querySelector('#'+buttonId)?.addEventListener('click',async()=>{
    if(status==='ended'&&!await wiredDialog('End this community relationship?'))return;
    try{
     const {error}=await sb.from('community_relationships').update({status,updated_at:new Date().toISOString(),...(status==='ended'?{ended_by:uid}:{})}).eq('id',relationship.id);
     if(error)throw error;toast(status==='ended'?'Community relationship ended.':'Relationship request closed.');await openCommunityMemberProfile(userId);
    }catch(e){toast(errorText(e));}
   });
  }
  panel.querySelector('#acceptCommunityRelationship')?.addEventListener('click',async()=>{
   try{
    const {error}=await sb.from('community_relationships').update({status:'accepted',updated_at:new Date().toISOString()}).eq('id',relationship.id);
    if(error)throw error;toast('Community relationship accepted.');await openCommunityMemberProfile(userId);
   }catch(e){toast(errorText(e));}
  });
  return true;
 }catch(e){if(isCurrent()){toast(errorText(e));return false;}}
}
async function loadCommunityLocalProfile(){
 const cid=state.activeCommunity?.id,uid=state.user?.id,el=document.getElementById('communityLocalProfile');
 if(!cid||!uid||!el)return;
 try{
  const {data,error}=await sb.from('community_profiles').select('nickname,bio,avatar_url,cover_url,show_global_companion').eq('community_id',cid).eq('user_id',uid).maybeSingle();
  if(error)throw error;
  const {data:globalProfile,error:globalError}=await sb.from('profiles').select('username,avatar_url').eq('id',uid).maybeSingle();
  if(globalError)throw globalError;
  const globalName=globalProfile?.username||state.profile?.username||'Member';
  const globalAvatar=globalProfile?.avatar_url||state.profile?.avatar_url||'';
  const defaultNickname=(globalName||'Member').slice(0,40);
  if(!data){
   const {error:createError}=await sb.from('community_profiles').upsert({
    community_id:cid,user_id:uid,nickname:defaultNickname,avatar_url:globalAvatar||null,bio:''
   },{onConflict:'community_id,user_id',ignoreDuplicates:true});
   if(createError)throw createError;
  }
  const currentName=data?.nickname||defaultNickname;
  const currentAvatar=data?.avatar_url||globalAvatar;
  el.innerHTML='<div class="community-cover-editor"><label class="field">Community profile banner<input id="communityCoverUpload" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label><p class="hint">Upload a banner for this community profile only (up to 10 MB).</p></div><form id="communityLocalProfileForm"><label class="field">Community nickname<input name="nickname" maxlength="40" required value="'+escapeHTML(currentName)+'"></label><label class="field">Community biography<textarea name="bio" maxlength="2000" rows="3">'+escapeHTML(data?.bio||'')+'</textarea></label><label class="field">Community avatar URL<input name="avatar_url" type="url" placeholder="https://…" value="'+escapeHTML(currentAvatar||'')+'"></label><label class="field">Yokai companion<select name="show_global_companion" autocomplete="off"><option value="false"'+(!data?.show_global_companion?' selected':'')+'>No companion</option><option value="true"'+(data?.show_global_companion?' selected':'')+'>Show my global companion</option></select></label><p class="hint">Companions can only be changed on your global profile. This community setting only controls visibility.</p><button type="submit" class="primary small">Save Community Profile</button></form>';
  // Keep the visible community profile synchronized with fresh server data.
  async function refreshCommunityProfileDisplay(){
   const {data:fresh,error:freshError}=await sb.from('community_profiles').select('bio,show_global_companion').eq('community_id',cid).eq('user_id',uid).single();
   if(freshError)throw freshError;
   if(!el.isConnected)return;
   const detail=el.closest('.community-local-profile-detail');
   const mainBio=detail?.querySelector('#communityProfileBio');
   if(mainBio)mainBio.textContent=fresh.bio||'No community biography yet.';
   const selector=el.querySelector('select[name="show_global_companion"]');
   if(selector&&!selector.disabled){selector.value=fresh.show_global_companion?'true':'false';selector.dataset.savedValue=selector.value;}
   if(!detail)return;
   if(!fresh.show_global_companion){detail.querySelector('.community-companion-section')?.remove();return;}
   const {data:pet,error:petError}=await sb.rpc('my_bonded_companion');
   if(!detail.isConnected)return;
   let section=detail.querySelector('.community-companion-section');
   if(!section){section=document.createElement('section');section.className='community-companion-section';detail.querySelector('.community-social-counts')?.after(section);}
   section.innerHTML=''+(pet&&!petError?profileYokaiMarkup(pet,true):'<p class="hint">'+escapeHTML(petError?errorText(petError):'No global companion equipped.')+'</p>');
  }
  refreshCommunityProfileDisplay().catch(err=>console.warn('Community profile refresh failed:',err));
  // Safari can restore stale form values on refresh, overriding the server-selected option.
  const companionSelect=el.querySelector('select[name="show_global_companion"]');
  if(companionSelect){
   companionSelect.value=data?.show_global_companion===true?'true':'false';
   companionSelect.dataset.savedValue=companionSelect.value;
   companionSelect.addEventListener('change',async()=>{
    const next=companionSelect.value==='true',previous=companionSelect.dataset.savedValue;
    companionSelect.disabled=true;
    try{
     const {data:updated,error:updateError}=await sb.from('community_profiles').update({show_global_companion:next,updated_at:new Date().toISOString()}).eq('community_id',cid).eq('user_id',uid).select('show_global_companion').single();
     if(updateError)throw updateError;
     if(updated?.show_global_companion!==next)throw new Error('Companion setting was not saved.');
     companionSelect.dataset.savedValue=next?'true':'false';
     await refreshCommunityProfileDisplay();
     toast(next?'Global companion enabled for this community.':'Community companion hidden.');
     const {data:pet,error:petError}=next?await sb.rpc('my_bonded_companion'):{data:null,error:null};
     if(petError)console.warn('Community companion preview:',petError);
     const detail=document.querySelector('.community-local-profile-detail');
     if(detail){
      let section=detail.querySelector('.community-companion-section');
      if(next){
       if(!section){section=document.createElement('section');section.className='community-companion-section';const counts=detail.querySelector('.community-social-counts');if(counts)counts.after(section);}
       if(section)section.innerHTML=''+(pet?profileYokaiMarkup(pet,true):'<p class="hint">Companion unavailable. Reopen your profile to retry.</p>');
      }else section?.remove();
     }
    }catch(err){companionSelect.value=previous;toast('Could not update companion: '+errorText(err));}
    finally{if(companionSelect.isConnected)companionSelect.disabled=false;}
   });
  }
  el.querySelector('#communityCoverUpload')?.addEventListener('change',async event=>{
   const file=event.target.files?.[0];if(!file)return;
   const input=event.target;input.disabled=true;
   try{
    checkProfileImage(file);
    const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
    const path=uid+'/communities/'+cid+'/cover-'+crypto.randomUUID()+'.'+ext;
    const {error:uploadError}=await sb.storage.from('profile-media').upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
    if(uploadError)throw uploadError;
    const cover_url=sb.storage.from('profile-media').getPublicUrl(path).data.publicUrl;
    const {error:saveError}=await sb.from('community_profiles').update({cover_url,updated_at:new Date().toISOString()}).eq('community_id',cid).eq('user_id',uid);
    if(saveError)throw saveError;
    toast('Community profile banner saved.');
    await openCommunityMemberProfile(uid);
   }catch(err){toast('Could not upload community banner: '+errorText(err));}
   finally{input.disabled=false;input.value='';}
  });
  el.querySelector('form')?.addEventListener('submit',async e=>{
   e.preventDefault();const f=e.currentTarget;const nickname=f.elements.nickname.value.trim(),bio=f.elements.bio.value.trim(),avatar_url=f.elements.avatar_url.value.trim()||null;
   if(!nickname)return toast('Enter a community nickname.');
   const saveButton=f.querySelector('[type="submit"]');if(saveButton)saveButton.disabled=true;
   try{
    const {data:saved,error}=await sb.from('community_profiles').update({nickname,bio,avatar_url,updated_at:new Date().toISOString()}).eq('community_id',cid).eq('user_id',uid).select('nickname,bio,avatar_url').single();
    if(error)throw error;
    if(!saved)throw new Error('Community profile update returned no record.');
    const visibleBio=document.getElementById('communityProfileBio');
    if(visibleBio)visibleBio.textContent=saved.bio||'No community biography yet.';
    toast('Community profile saved.');
    try{await refreshCommunityProfileDisplay();}catch(refreshError){console.warn('Community preview refresh failed:',refreshError);}
    try{await openCommunityMemberProfile(uid);}catch(refreshError){console.warn('Community profile refresh failed:',refreshError);}
   }catch(err){toast('Could not save community profile: '+errorText(err));}
   finally{if(saveButton?.isConnected)saveButton.disabled=false;}
  });
 }catch(e){el.textContent='Community profile unavailable: '+errorText(e);}
}
const pendingPostReactions=new Set();
async function togglePostReaction(id,reaction,button){
 const userId=state.user?.id;
 const community=state.activeCommunity;
 if(!userId||!community)return;
 const key=JSON.stringify([userId,id,reaction]);
 if(pendingPostReactions.has(key))return;
 pendingPostReactions.add(key);
 button.disabled=true;
 try{
  const result=await api('/posts/'+encodeURIComponent(id)+'/reactions','POST',{reaction});
  if(state.user?.id!==userId||state.page!=='community'||state.activeCommunity!==community)return;
  const post=(state.posts||[]).find(p=>String(p.id)===String(id));
  if(post){
   const active=!!result.active;
   const oldActive=(post.my_reactions||[]).includes(reaction);
   post.my_reactions=active?[...new Set([...(post.my_reactions||[]),reaction])]:(post.my_reactions||[]).filter(r=>r!==reaction);
   post.reaction_counts={...(post.reaction_counts||{})};
   if(active!==oldActive)post.reaction_counts[reaction]=Math.max(0,Number(post.reaction_counts[reaction]||0)+(active?1:-1));
  }
  try{await refreshCommunityPosts();}
  catch(error){toast('Reaction saved. Could not refresh the community feed: '+errorText(error));}
 }catch(e){toast('Could not save reaction: '+errorText(e));}
 finally{pendingPostReactions.delete(key);button.disabled=false;}
}
function bindCommunityPostComments(section,post,refresh){
 if(!section)return;
 void loadProfileCommentImages(section);
 section.querySelectorAll('[data-show-reply]').forEach(button=>button.addEventListener('click',()=>{
  const form=section.querySelector('[data-reply-form="'+CSS.escape(button.dataset.showReply)+'"]');
  if(form){form.hidden=!form.hidden;if(!form.hidden)form.querySelector('textarea')?.focus();}
 }));
 section.querySelectorAll('form').forEach(form=>form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(await submitProfileComment(form,null,null,post.id)){
   try{await refresh();}
   catch(error){toast('Comment posted. Could not refresh comments: '+errorText(error));}
  }
 }));
 attachCommentActions(section,async id=>{
  const userId=state.user?.id;
  if(!userId||!await wiredDialog('Delete this comment?')||state.user?.id!==userId)return;
  try{
   const {data,error}=await sb.from('post_comments').delete().eq('id',id).eq('post_id',post.id).select('id').maybeSingle();
   if(error)throw error;
   if(!data)throw new Error('The comment is no longer available.');
   toast('Comment deleted.');
   await refresh();
  }catch(error){toast(errorText(error));}
 },(id,body,edited_at)=>{
  const comment=post.comments?.find(item=>String(item.id)===id);
  if(comment)Object.assign(comment,{body,edited_at});
 });
}

let inboxRefreshSequence=0;
function directChatIdentity(t){
 const p=t?.directPeer;
 if(!p)return '';
 return '<button type="button" data-chat-profile="'+escapeHTML(p.id)+'" style="display:flex;align-items:center;gap:10px;background:transparent;border:0;padding:0;color:inherit;text-align:left;font:inherit;cursor:pointer"><span class="wired-presence-avatar" style="width:42px;height:42px;flex-shrink:0;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#000">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="" style="width:100%;height:100%;object-fit:cover">':'W')+accountPresenceMarkup(p.id)+'</span><strong style="overflow-wrap:anywhere">'+escapeHTML(p.username)+aiBotBadge(p)+'</strong></button>';
}
function bindChatProfiles(root){root.querySelectorAll('[data-chat-profile]').forEach(b=>b.onclick=()=>state.page==='community'?openCommunityMemberProfile(b.dataset.chatProfile):openMemberProfile(b.dataset.chatProfile));}
let inboxThreadsUserId=null;
let inboxUnreadRequest=0;
async function refreshInboxUnread(){
 const userId=state.user?.id,threads=state.threads;
 if(!userId||state.page!=='chats'||state.activeThread||document.hidden||inboxThreadsUserId!==userId)return;
 const request=++inboxUnreadRequest;
 const [global]=await Promise.allSettled([
  sb.rpc('wired_global_unread_counts'),
  refreshCommunityChatUnread()
 ]);
 if(request!==inboxUnreadRequest||state.user?.id!==userId||threads!==state.threads||state.page!=='chats'||state.activeThread)return;
 if(global.status==='fulfilled'&&!global.value.error){
  const counts=new Map((global.value.data||[]).map(row=>[String(row.thread_id),Number(row.unread_count)]));
  for(const thread of threads)if(isGlobalThread(thread))thread.unreadCount=counts.get(String(thread.id))||0;
  updateWiredChatBadges();
 }
}
window.setInterval(()=>void refreshInboxUnread(),30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshInboxUnread();});
async function loadThreads({throwOnError=false}={}){
 const sequence=++inboxRefreshSequence;
 const userId=state.user?.id;
 if(!userId){inboxThreadsUserId=null;state.threads=[];return;}
 const isCurrent=()=>sequence===inboxRefreshSequence&&state.user?.id===userId;
 try{
  const [d,membership,unread]=await Promise.all([
   api("/threads?fresh="+Date.now()),
   sb.from("thread_members").select("thread_id").eq("user_id",userId).is("hidden_at",null),
   Promise.resolve().then(()=>sb.rpc("wired_global_unread_counts")).catch(error=>({error})),
   refreshCommunityChatUnread()
  ]);
  if(membership.error)throw membership.error;
  if(!isCurrent())return;
  const visible=new Set((membership.data||[]).map(m=>String(m.thread_id)));
  const locallyDeleted=state.deletedThreadIds||new Set();
  const counts=new Map(unread.error?
   (inboxThreadsUserId===userId?state.threads.map(t=>[String(t.id),t.unreadCount]):[]):
   (unread.data||[]).map(x=>[String(x.thread_id),Number(x.unread_count)]));
  if(unread.error)console.warn("Unread counts unavailable",unread.error);
  state.threads=(d.items||[]).filter(t=>visible.has(String(t.id))&&!locallyDeleted.has(String(t.id)))
   .map(t=>t.room_name?{...t,title:t.room_name}:t);
  inboxThreadsUserId=userId;
  for(const t of state.threads)t.unreadCount=counts.get(String(t.id))||0;
  updateWiredChatBadges();
  const paired=state.threads.filter(t=>t.direct_member_low===userId||t.direct_member_high===userId);
  if(paired.length){
   try{
    const peerId=t=>t.direct_member_low===userId?t.direct_member_high:t.direct_member_low;
    const ids=[...new Set(paired.map(peerId))];
    const activeThreadIds=paired.filter(t=>!t.direct_archived).map(t=>t.id);
    const scopes=[...new Set(paired.map(t=>t.community_id).filter(Boolean))];
    const [membership,profiles,localProfiles]=await Promise.all([
     activeThreadIds.length?sb.from("thread_members").select("thread_id,user_id").in("thread_id",activeThreadIds).in("user_id",ids):{data:[]},
     sb.from("profiles").select("id,username,avatar_url,is_test_bot").in("id",ids),
     scopes.length?sb.from("community_profiles").select("community_id,user_id,nickname,avatar_url").in("community_id",scopes).in("user_id",ids):{data:[]}
    ]);
    if(membership.error)throw membership.error;
    if(profiles.error)throw profiles.error;
    if(!isCurrent())return;
    const members=new Set((membership.data||[]).map(m=>m.thread_id+":"+m.user_id));
    const byId=new Map((profiles.data||[]).map(p=>[p.id,p]));
    if(localProfiles.error)console.warn("Community chat profiles unavailable",localProfiles.error);
    const byScope=new Map((localProfiles.data||[]).map(p=>[p.community_id+":"+p.user_id,p]));
    for(const thread of paired){
     const id=peerId(thread),global=byId.get(id),local=byScope.get(thread.community_id+":"+id);
     const peer=global&&{id,username:local?.nickname||global.username,avatar_url:local?.avatar_url||global.avatar_url,is_test_bot:global.is_test_bot};
     if(!isGlobalGroupThread(thread))thread.directPeer=peer;
     if(!thread.direct_archived&&!members.has(thread.id+":"+peerId(thread)))thread.rejoinPeer=peer;
    }
   }catch(err){console.warn("Chat profile lookup failed",err);}
  }
  if(!isCurrent())return;
  if(state.activeThread)updateChatRejoinButton();
  else if(state.page==="chats")render();
  else if(isCommunitySection(state.activeCommunity?.id,'chats'))renderCommunityChatList(state.activeCommunity.id);
 }catch(e){if(!isCurrent())return;console.warn("Chat inbox refresh failed",e);if(throwOnError)throw e;toast(errorText(e));}
}
async function initDirectMemberPicker(){const list=$("dmMemberChoices"),search=$("dmMemberSearch");if(!list||!search||!state.user)return;try{const {data:f,error}=await sb.from("profile_follows").select("follower_id").eq("following_id",state.user.id);if(error)throw error;const ids=[...new Set((f||[]).map(x=>x.follower_id))].filter(x=>x!==state.user.id);let members=[];for(let i=0;i<ids.length;i+=100){const {data,error}=await sb.from("profiles").select("id,username,avatar_url").in("id",ids.slice(i,i+100));if(error)throw error;members.push(...(data||[]));}members.sort((a,b)=>String(a.username).localeCompare(String(b.username)));const sent=new Set();const draw=()=>{list.innerHTML=members.filter(m=>String(m.username).toLowerCase().includes(search.value.trim().toLowerCase())).map(m=>'<div style="display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid #333"><span class="wired-presence-avatar" style="width:40px;height:40px;flex-shrink:0;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#000">'+(m.avatar_url?'<img loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover" src="'+escapeHTML(m.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(m.id)+'</span><strong style="flex:1;overflow-wrap:anywhere">'+escapeHTML(m.username)+'</strong><button type="button" class="primary small" data-dm-invite="'+escapeHTML(m.id)+'" '+(sent.has(m.id)?'disabled':'')+'>'+(sent.has(m.id)?'Invited':'Invite to chat')+'</button></div>').join('')||'<p class="hint">No matching followers.</p>';list.querySelectorAll('[data-dm-invite]').forEach(btn=>btn.onclick=async()=>{const m=members.find(x=>x.id===btn.dataset.dmInvite);btn.disabled=true;try{const d=await api('/threads/dm','POST',{username:m.username});if(d.id){state.deletedThreadIds?.delete(String(d.id));await loadThreads();await openThread(d.id);return;}sent.add(m.id);draw();toast(d.pending?'Chat request already pending.':'Chat request sent.');}catch(e){btn.disabled=false;toast(errorText(e));}});};search.oninput=draw;draw();}catch(e){list.textContent=errorText(e);}}
async function initGroupMemberPicker(){
 const list=$("groupMemberChoices"),search=$("groupMemberSearch"),form=$("groupForm");if(!list||!search||!form||!state.user)return;
 const selected=new Map();form.groupSelected=selected;
 try{const {data:f,error:fe}=await sb.from("profile_follows").select("follower_id").eq("following_id",state.user.id);if(fe)throw fe;
 const ids=[...new Set((f||[]).map(x=>x.follower_id))].filter(x=>x!==state.user.id);let members=[];
 for(let i=0;i<ids.length;i+=100){const {data,error}=await sb.from("profiles").select("id,username,avatar_url").in("id",ids.slice(i,i+100));if(error)throw error;members.push(...(data||[]));}
 members.sort((a,b)=>String(a.username).localeCompare(String(b.username)));
 const draw=()=>{const q=search.value.trim().toLowerCase();const visible=members.filter(m=>String(m.username).toLowerCase().includes(q));list.innerHTML=visible.map(m=>`<label style="display:flex;align-items:center;gap:12px;padding:10px 4px;border-bottom:1px solid #333"><span class="wired-presence-avatar" style="width:40px;height:40px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#000">${m.avatar_url?'<img loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover" src="'+escapeHTML(m.avatar_url)+'" alt="">':'W'}${accountPresenceMarkup(m.id)}</span><strong style="flex:1">${escapeHTML(m.username)}</strong><input style="width:20px;height:20px;accent-color:var(--neon-pink,#ff36b5)" type="checkbox" data-group-member="${escapeHTML(m.id)}" ${selected.has(m.id)?"checked":""}></label>`).join("")||'<p class="hint">No matching followers.</p>';list.querySelectorAll("[data-group-member]").forEach(c=>c.addEventListener("change",()=>{const m=members.find(x=>x.id===c.dataset.groupMember);if(c.checked&&selected.size<998)selected.set(m.id,m.username);else selected.delete(m.id);if(!selected.has(m.id))c.checked=false;update();}));};
 const update=()=>{$("groupSelectedCount").textContent=selected.size+" selected · "+(998-selected.size)+" available spaces";$("groupSendInvites").disabled=selected.size<2;};search.addEventListener("input",draw);draw();update();
 }catch(e){list.textContent=errorText(e);}
}
async function startGroupChat(e){e.preventDefault();const form=e.currentTarget,btn=$("groupSendInvites");try{const usernames=[...(form.groupSelected||new Map()).values()];if(usernames.length<2)throw new Error("Select at least two members.");btn.disabled=true;const d=await api("/threads/group","POST",{usernames});toast("Chat requests sent.");await loadThreads();await openThread(d.id);}catch(err){toast(errorText(err));if(btn)btn.disabled=false;}}
async function openCommunityChat(id){try{const d=await api("/communities/"+encodeURIComponent(id)+"/chat","POST",{});await loadThreads();await openThread(d.id)}catch(err){toast(errorText(err))}}
async function deleteThread(id){const thread=state.threads.find(t=>String(t.id)===String(id));const name=thread?.title||"this chat";if(!await wiredDialog("Delete "+name+" from your chat list? This only removes it from your inbox; other participants keep their copies."))return;const btn=[...document.querySelectorAll("[data-delete-thread]")].find(b=>b.dataset.deleteThread===String(id));if(btn){btn.disabled=true;btn.textContent="Deleting…";}try{const result=await api("/threads/"+encodeURIComponent(id)+"/delete","POST",{});if(result.ok!==true)throw new Error("The server did not confirm chat deletion.");
  state.deletedThreadIds??=new Set();state.deletedThreadIds.add(String(id));
  ++inboxRefreshSequence;if(state.activeThread===id){if(state.realtimeChannel){await sb.removeChannel(state.realtimeChannel);state.realtimeChannel=null;}state.activeThread=null;}state.threads=state.threads.filter(t=>String(t.id)!==String(id));if(state.page==="chats")render();const {data:membership,error:membershipError}=await sb.from("thread_members").select("hidden_at").eq("thread_id",id).eq("user_id",state.user.id).maybeSingle();if(membershipError)throw membershipError;if(!membership?.hidden_at)throw new Error("The server did not persist the chat removal. Please try again.");await loadThreads();if(state.page==="chats")render();toast("Chat removed from your inbox.");}catch(e){state.deletedThreadIds?.delete(String(id));toast(errorText(e));if(btn&&btn.isConnected){btn.disabled=false;btn.textContent="Delete";}}}
async function loadThreadMessages(thread,after,before){
 let query=sb.from('messages')
  .select('id,thread_id,author_id,body,created_at,unsent_at,edited_at,voice_path,image_path,reply_to_id,profiles!messages_author_id_fkey(username,avatar_url,is_test_bot,equipped_chat_bubble_item_id)')
  .eq('thread_id',thread).order('id',{ascending:after!=null}).limit(100);
 if(after!=null)query=query.gt('id',after);
 if(before!=null)query=query.lt('id',before);
 const {data,error}=await query;
 if(error)throw error;
 if(after==null)data.reverse();
 const messages=data.map(({profiles,...message})=>({...message,username:profiles?.username||'Member',avatar_url:profiles?.avatar_url,is_test_bot:profiles?.is_test_bot,chatBubbleItemId:profiles?.equipped_chat_bubble_item_id}));
 // Resolve chat bubble scope from the thread, not the global preference.
 if(messages.length){
  const known=state.threads.find(t=>String(t.id)===String(thread));
  let communityId=known?.community_id||null;
  if(!known||!Object.hasOwn(known,'community_id')){
   const {data:scope,error:scopeError}=await sb.from('threads').select('community_id').eq('id',thread).maybeSingle();
   if(scopeError)throw scopeError;
   communityId=scope?.community_id||null;
  }
  if(communityId){
   const authors=[...new Set(messages.map(m=>m.author_id).filter(Boolean))];
   const {data:local,error:localError}=await sb.from('community_profile_cosmetics').select('user_id,item_id').eq('community_id',communityId).eq('slot','chat_bubble').in('user_id',authors);
   if(localError)console.warn('Community bubble lookup failed',localError);
   const byAuthor=new Map((local||[]).map(row=>[row.user_id,row.item_id]));
   for(const m of messages)m.chatBubbleItemId=byAuthor.get(m.author_id)||null;
  }
 }
 const pageIds=new Set(messages.map(message=>String(message.id)));
 const replyIds=[...new Set(messages.map(message=>message.reply_to_id)
  .filter(id=>id!=null&&!pageIds.has(String(id))))];
 if(!replyIds.length)return messages;
 // Query older originals separately so a quote lookup cannot prevent the chat from opening.
 try{
  const {data:originals,error:quoteError}=await sb.from('messages')
   .select('id,body,unsent_at,voice_path,image_path,profiles!messages_author_id_fkey(username)')
   .eq('thread_id',thread).in('id',replyIds);
  if(quoteError)throw quoteError;
  const byId=new Map(originals.map(message=>[String(message.id),message]));
  for(const message of messages){
   if(byId.has(String(message.reply_to_id)))message.reply=byId.get(String(message.reply_to_id));
  }
 }catch(quoteError){console.warn('Could not load quoted messages',quoteError);}
 return messages;
}
async function markGlobalThreadRead(id){
 if(!state.user||state.activeThread!==id||document.hidden||!$('chatLog'))return;
 const last=state.messages.at(-1)?.id;if(!last)return;
 if(state.page==='community'){
  if(state.communityProfileId||state.communityTab!=='chats')return;
  const {error}=await sb.rpc('wired_mark_community_chat_read',{p_thread_id:id,p_message_id:last});
  if(error)console.warn('Community chat read update failed',error);
  else void refreshCommunityChatUnread();
  return;
 }
 if(state.page!=='chats')return;
 const {error}=await sb.from("global_notifications").update({chat_read_at:new Date().toISOString(),read_at:new Date().toISOString()}).eq("recipient_id",state.user.id).eq("thread_id",id).eq("notification_type","global_chat_message").lte("message_id",last).is("chat_read_at",null);
 if(error){console.warn("Chat read update failed",error);return;}
 const t=state.threads.find(t=>String(t.id)===String(id));if(t)t.unreadCount=0;updateWiredChatBadges();
 await loadGlobalNotifications();
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.activeThread)markGlobalThreadRead(state.activeThread);});
let wiredOlderMessages={thread:null,more:false,busy:false};
async function loadWiredOlderMessages(){
 const context=wiredOlderMessages,id=state.activeThread,first=state.messages[0]?.id;
 if(context.thread!==id||context.busy||!context.more||first==null)return;
 context.busy=true;
 const button=$('wiredOlderMessagesButton');if(button)button.disabled=true;
 try{
  const older=await loadThreadMessages(id,null,first);
  if(wiredOlderMessages!==context||state.activeThread!==id)return;
  context.more=older.length===100;
  mergeThreadMessages(older);renderThreadMessages('prepend');
 }catch(error){toast(errorText(error));}
 finally{context.busy=false;const current=$('wiredOlderMessagesButton');if(wiredOlderMessages===context&&current)current.disabled=false;}
}
let wiredThreadOpenSequence=0;
let chatReplyTarget=null;
function chatReplyLabel(message){
 if(!message||message.unsent_at)return 'Original message unavailable';
 const text=message.image_path?'Photo / GIF':message.voice_path?'Voice clip':String(message.body||'').trim().slice(0,110);
 return (message.username||message.profiles?.username||'Member')+': '+text;
}
function renderChatReplyTarget(){
 const form=$('messageBody')?.form;
 if(!form)return;
 let preview=$('chatReplyPreview');
 if(!preview){
  preview=document.createElement('div');
  preview.id='chatReplyPreview';
  preview.className='hint';
  form.before(preview);
 }
 const target=chatReplyTarget;
 preview.replaceChildren();
 preview.hidden=!target;
 if(!target)return;
 const cancel=document.createElement('button');
 cancel.type='button';
 cancel.className='ghost small';
 cancel.textContent='Cancel reply';
 cancel.onclick=()=>{chatReplyTarget=null;renderChatReplyTarget();$('messageBody')?.focus();};
 preview.append('Replying to '+chatReplyLabel(target)+' ',cancel);
}
async function jumpToChatReply(log,id){
 const thread=state.activeThread;
 while(log.isConnected&&thread===state.activeThread){
  const original=log.querySelector('[data-chat-message-id="'+CSS.escape(id)+'"]');
  if(original){original.scrollIntoView({block:'center'});original.focus({preventScroll:true});return;}
  const first=state.messages[0]?.id;
  if(!wiredOlderMessages.more||first==null||Number(first)<=Number(id))break;
  await loadWiredOlderMessages();
  if(first===state.messages[0]?.id)break;
 }
 if(log.isConnected&&thread===state.activeThread)toast('The original message is unavailable.');
}
const MESSAGE_REACTIONS={like:'👍',love:'❤️',laugh:'😂',wow:'😮',support:'🤝'};
let messageReactionCounts=new Map();
let messageReactionRequest=0;
function openChatMessageSearch(){
 const threadId=state.activeThread,userId=state.user?.id,log=$('chatLog');
 if(!threadId||!userId||!log||$('chatMessageSearch'))return;
 const dialog=document.createElement('dialog');
 dialog.id='chatMessageSearch';
 dialog.setAttribute('aria-labelledby','chatMessageSearchTitle');
 dialog.innerHTML='<h2 id="chatMessageSearchTitle">Search messages</h2>'+
  '<form><label class="field">Keyword<input type="search" required maxlength="100" autofocus></label>'+
  '<button type="submit" class="primary small">Search</button> <button type="button" class="ghost small" data-search-close>Close</button></form>'+
  '<p class="hint" role="status"></p><div data-message-search-results style="max-height:45vh;overflow:auto"></div>'+
  '<button type="button" class="ghost small" data-search-more hidden>Load more results</button>';
 const form=dialog.querySelector('form'),input=dialog.querySelector('input');
 const status=dialog.querySelector('[role="status"]'),results=dialog.querySelector('[data-message-search-results]');
 const more=dialog.querySelector('[data-search-more]');
 let keyword='',before=null,request=0;
 const current=()=>dialog.open&&log.isConnected&&state.activeThread===threadId&&state.user?.id===userId;
 async function search(append){
  if(!current())return;
  const sequence=++request;
  more.disabled=true;
  status.textContent='Searching…';
  try{
   const {data,error}=await sb.rpc('wired_search_thread_messages',{p_thread_id:threadId,p_keyword:keyword,p_before:append?before:null});
   if(!current()||sequence!==request)return;
   if(error)throw error;
   const rows=data.slice(0,25);
   for(const row of rows){
    const button=document.createElement('button');
    button.type='button';
    button.className='ghost';
    button.style.cssText='display:block;width:100%;text-align:left;margin-bottom:6px;overflow-wrap:anywhere';
    const sender=document.createElement('strong');
    sender.textContent=row.username+' · '+new Date(row.created_at).toLocaleString();
    const preview=document.createElement('div');
    preview.textContent=row.preview;
    button.append(sender,preview);
    button.onclick=()=>{if(current()){dialog.close();void jumpToChatReply(log,String(row.id));}};
    results.append(button);
   }
   before=rows.at(-1)?.id??before;
   more.hidden=data.length<=25;
   status.textContent=results.childElementCount?results.childElementCount+' results shown.':'No matching messages.';
  }catch(error){
   if(current()&&sequence===request)status.textContent=errorText(error);
  }finally{if(sequence===request)more.disabled=false;}
 }
 form.onsubmit=event=>{
  event.preventDefault();
  keyword=input.value.trim();
  before=null;
  results.replaceChildren();
  more.hidden=true;
  if(keyword)void search(false);
  else{++request;status.textContent='Enter a keyword.';}
 };
 more.onclick=()=>void search(true);
 dialog.querySelector('[data-search-close]').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}
function messageReactionsEnabled(){
 const thread=state.threads.find(item=>item.id===state.activeThread);
 if(!thread||thread.direct_archived)return false;
 if(state.page==='chats')return isGlobalThread(thread);
 const communityId=thread.community_id||thread.communityId;
 return state.page==='community'&&!!communityId&&state.activeCommunity?.id===communityId&&
  !!state.activeCommunityRole&&!state.activeCommunity.is_banned;
}
function reactionCountMarkup(id){
 const rows=messageReactionCounts.get(String(id))||[];
 return rows.map(row=>'<button type="button" class="ghost small" data-message-reaction="'+row.reaction+
  '" aria-label="'+row.reaction+', '+Number(row.total)+'" aria-pressed="'+row.mine+'">'+
  MESSAGE_REACTIONS[row.reaction]+' '+Number(row.total)+'</button>').join(' ');
}
async function refreshMessageReactions(){
 const log=$('chatLog');
 if(!log||document.hidden||!messageReactionsEnabled())return;
 const request=++messageReactionRequest;
 const ids=Array.from(log.querySelectorAll('[data-message-reaction-counts]'),strip=>strip.dataset.messageReactionCounts);
 try{
  const counts=new Map();
  for(let offset=0;offset<ids.length;offset+=100){
   const {data,error}=await sb.rpc('wired_message_reaction_counts',{p_message_ids:ids.slice(offset,offset+100)});
   if(request!==messageReactionRequest||!log.isConnected)return;
   if(error)throw error;
   for(const row of data||[]){
    if(!Object.hasOwn(MESSAGE_REACTIONS,row.reaction))continue;
    const id=String(row.message_id);
    if(!counts.has(id))counts.set(id,[]);
    counts.get(id).push(row);
   }
  }
  messageReactionCounts=counts;
  for(const strip of log.querySelectorAll('[data-message-reaction-counts]')){
   const html=reactionCountMarkup(strip.dataset.messageReactionCounts);
   if(strip.innerHTML!==html)strip.innerHTML=html;
  }
 }catch(error){console.warn('Message reactions unavailable',error);}
}
const pendingMessageReactions=new Set();
async function setMessageReaction(id,reaction,remove){
 const key=id+':'+reaction;
 if(!messageReactionsEnabled()||!Object.hasOwn(MESSAGE_REACTIONS,reaction)||pendingMessageReactions.has(key))return;
 const userId=state.user?.id;
 if(!userId)return;
 pendingMessageReactions.add(key);
 try{
  const table=sb.from('message_reactions');
  const {error}=remove?
   await table.delete().eq('message_id',id).eq('reaction',reaction).eq('user_id',userId):
   await table.insert({message_id:id,reaction});
  if(error&&error.code!=='23505')throw error;
  await refreshMessageReactions();
 }catch(error){toast(errorText(error));}
 finally{pendingMessageReactions.delete(key);}
}
window.setInterval(()=>void refreshMessageReactions(),8000);
async function openThread(id,{replaceInboxCommunityEntry=false,restoring=false}={}){
 const sequence=++wiredThreadOpenSequence;
 const userId=state.user?.id;
 try{
  const previous=state.realtimeChannel;state.realtimeChannel=null;
  if(previous)await sb.removeChannel(previous);
  if(sequence!==wiredThreadOpenSequence||state.user?.id!==userId)return;
  chatReplyTarget=null;
  state.activeThread=id;
  if(state.page==="community"){state.communityTab="chats";state.communityProfileId=null;}
  saveWiredRoute(replaceInboxCommunityEntry);
  const messages=await loadThreadMessages(id);
  const current=()=>sequence===wiredThreadOpenSequence&&state.activeThread===id&&state.user?.id===userId;
  if(!current())return;
  state.messages=messages;
  messageReactionCounts=new Map();
  ++messageReactionRequest;
  wiredOlderMessages={thread:id,more:messages.length===100,busy:false};
  renderThread();
  await markGlobalThreadRead(id);
  if(!current())return;
  let refreshing=false,requested=false;
  async function refresh(){
   requested=true;
   if(refreshing||!current())return;
   refreshing=true;
   try{
    while(requested&&current()){
     requested=false;
     const last=state.messages.at(-1)?.id||0;
     const fresh=await loadThreadMessages(id,last);
     if(!current())return;
     if(fresh.length){mergeThreadMessages(fresh);renderThreadMessages();await markGlobalThreadRead(id);}
     if(fresh.length===100)requested=true;
    }
   }catch(error){console.warn('Message refresh failed',error);}
   finally{refreshing=false;}
  }
  const filter={schema:'public',table:'messages',filter:'thread_id=eq.'+id};
  state.realtimeChannel=sb.channel('wired-thread-'+id+'-'+sequence)
   .on('postgres_changes',{event:'INSERT',...filter},payload=>{
    if(current()&&Number(payload.new.id)>Number(state.messages.at(-1)?.id||0))void refresh();
   })
   .on('postgres_changes',{event:'UPDATE',...filter},payload=>{
    if(!current())return;
    const incoming=payload.new;
    if(incoming.unsent_at){
     markThreadMessageUnsent(incoming.id,incoming.unsent_at);
    }else if(incoming.edited_at){
     const current=state.messages.find(message=>String(message.id)===String(incoming.id));
     if(current){mergeThreadMessages([{...current,...incoming}]);renderThreadMessages();}
    }
   }).subscribe(status=>{if(status==='SUBSCRIBED'&&current())void refresh();});
 }catch(error){
  if(restoring&&sequence===wiredThreadOpenSequence&&state.user?.id===userId&&state.activeThread===id&&!$('backChats')){
   state.activeThread=null;
  }
  toast(errorText(error));
 }
}
function mergeThreadMessages(messages){
 const byId=new Map(state.messages.map(message=>[String(message.id),message]));
 for(const message of messages){
  const key=String(message.id);
  const previous=byId.get(key);
  if(!previous?.unsent_at&&(!previous?.edited_at||message.unsent_at||Date.parse(message.edited_at)>=Date.parse(previous.edited_at)))byId.set(key,message);
 }
 state.messages=[...byId.values()].sort((a,b)=>Number(a.id)-Number(b.id));
}
function messageIsMine(message){
 const author=message.author_id||message.user_id||message.sender_id;
 return !!state.user&&author===state.user.id;
}
const WIRED_CHAT_STICKERS={
 'moon':['🌙','Moon'],
 'ghost':['👻','Ghost'],
 'spark':['⚡','Lightning'],
 'flame':['🔥','Flame'],
 'devil':['😈','Devil'],
 'black-heart':['🖤','Black heart']
};

let wiredYTApiPromise;
function wiredYTApi(){
 if(window.YT?.Player)return Promise.resolve(window.YT);
 if(!wiredYTApiPromise)wiredYTApiPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';
  let timer=setInterval(()=>{if(window.YT?.Player){clearInterval(timer);clearTimeout(timeout);resolve(window.YT);}},100);
  const timeout=setTimeout(()=>{clearInterval(timer);reject(new Error('YouTube player unavailable'));},15000);
  script.onerror=()=>{clearInterval(timer);clearTimeout(timeout);reject(new Error('YouTube player unavailable'));};
  document.head.append(script);
 }).catch(e=>{wiredYTApiPromise=null;throw e;});
 return wiredYTApiPromise;
}
function mountThreadMuteButton(menu){
 const thread=state.activeThread,owner=state.user?.id;
 if(!thread||!owner)return;
 const button=document.createElement('button');
 button.type='button';
 button.className='ghost small';
 menu.insertBefore(button,menu.querySelector('#leaveChatBtn'));
 bindThreadMuteButton(button,thread);
}
function bindThreadMuteButton(button,thread){
 const owner=state.user?.id;
 if(!owner)return;
 button.dataset.threadMute='';
 let muted;
 const isCurrent=()=>button.isConnected&&state.user?.id===owner;
 async function update(next){
  button.disabled=true;
  button.textContent=next===undefined?'Loading mute setting…':'Saving mute setting…';
  try{
   const {data,error}=await sb.rpc('my_thread_mute',{p_thread:thread,...(next===undefined?{}:{p_muted:next})});
   if(error)throw error;
   if(!isCurrent())return;
   muted=data;
   if(next!==undefined)toast(muted?'Conversation muted.':'Conversation unmuted.');
  }catch(error){
   if(isCurrent())toast(errorText(error));
  }finally{
   if(isCurrent()){
    button.textContent=muted===undefined?'Retry mute setting':muted?'Unmute Conversation':'Mute Conversation';
    button.disabled=false;
   }
  }
 }
 button.onclick=()=>{if(isCurrent()&&!button.disabled)void update(muted===undefined?undefined:!muted);};
 void update();
}

function wiredChatMediaMenu(){
 const actions=document.querySelector('.chat-window-actions');if(!actions)return null;
 let menu=actions.querySelector('[data-wired-media-menu]');if(menu)return menu;
 const details=document.createElement('details');details.style.cssText='position:relative;flex:none;margin-left:auto';
 const summary=document.createElement('summary');summary.textContent='•••';summary.setAttribute('aria-label','Chat options');summary.style.cssText='list-style:none;cursor:pointer;color:var(--neon-pink,#ff36b5);font-size:24px;line-height:1;padding:8px;letter-spacing:2px';
 menu=document.createElement('div');menu.dataset.wiredMediaMenu='';menu.style.cssText='position:absolute;right:0;top:100%;z-index:100;display:grid;gap:6px;min-width:155px;padding:8px;background:#000;border:1px solid var(--neon-pink,#ff36b5);border-radius:10px;box-shadow:0 6px 20px #0008';
 details.append(summary,menu);actions.append(details);
 for(const id of ['openChatMessageSearch','inviteFollowersBtn','leaveChatBtn']){const button=$(id);if(button)menu.append(button);}
 mountThreadMuteButton(menu);
 const room=state.threads.find(t=>t.id===state.activeThread);
 if(room&&['group','community'].includes(room.kind)){
  const flag=document.createElement('button');flag.type='button';flag.className='ghost small';flag.textContent='Flag chat room';flag.onclick=()=>openExtendedFlag('chat_room',room.id,'chat room');menu.append(flag);
 }
 actions.style.cssText='flex:0 0 auto;min-width:0;overflow:visible;margin-left:auto';
 const header=actions.closest('.chat-window-header'),title=header?.querySelector('.chat-window-title');
 if(header){header.style.overflow='visible';header.style.alignItems='center';}
 if(title){title.style.flex='1 1 auto';title.style.minWidth='0';}
 summary.style.display='block';summary.style.whiteSpace='nowrap';

 menu.addEventListener('click',e=>{if(e.target.closest('button'))details.open=false;});
 details.addEventListener('keydown',e=>{if(e.key==='Escape'){details.open=false;summary.focus();}});
 details.addEventListener('focusout',e=>{if(e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false;});
 return menu;
}
function mountWiredWatchParty(){
 const thread=state.activeThread,user=state.user?.id,header=document.querySelector('.chat-window-header');
 if(!thread||!user||!header||document.getElementById('wiredWatchParty'))return;
 const panel=document.createElement('section');panel.id='wiredWatchParty';panel.className='card';
 panel.innerHTML=`
  <button type="button" class="ghost small" data-watch-open>Watch Party</button>
  <div data-watch-panel hidden>
  <div class="watch-party-header">
  <div data-watch-sources role="group" aria-label="Watch Party source">
  <button type="button" class="primary" aria-pressed="true" data-watch-source-youtube>YouTube</button>
  <button type="button" class="ghost" aria-pressed="false" data-watch-source-hyperbeam>Hyperbeam</button>
  </div>
  <button type="button" class="ghost small" data-watch-options aria-expanded="true" aria-label="Watch Party options">Options ▴</button>
  <button type="button" class="ghost small" data-watch-chat-view aria-pressed="false">Chat view</button>
  <button type="button" data-watch-leave aria-label="Close Watch Party" title="Close Watch Party">×</button>
  </div>
  <div data-watch-hyperbeam hidden>
  <div data-watch-browser-setup>
  <div class="watch-party-field"><label for="wiredHyperbeamSite">Start the browser on</label>
  <select id="wiredHyperbeamSite" data-watch-browser-site><option value="hbomax">HBO Max</option><option value="hulu">Hulu</option><option value="netflix">Netflix</option><option value="peacock">Peacock</option><option value="prime">Prime Video</option><option value="tubi">Tubi</option><option value="wco">WCO TV</option><option value="search" selected>Web search</option><option value="youtube">YouTube Browser</option>
  </select>
  </div>
  <div class="watch-party-actions">
  <button type="button" class="ghost small" data-watch-browser-start>Open private browser</button> <button type="button" class="ghost small" data-watch-browser-join>Join shared browser</button>
  </div>
  <p role="status" data-watch-browser-status></p>
  </div>
  <div data-watch-browser-view hidden>
  <div data-watch-browser-options>
  <p data-watch-browser-roles hidden></p>
  <div class="watch-party-actions">
  <button type="button" class="ghost small" data-watch-browser-share>Share with chat</button>
  <details data-watch-browser-manage hidden><summary>Manage Co-hosts</summary>
  <div data-watch-browser-members>
  </div>
  <p data-watch-browser-manage-status role="status"></p>
  </details>
  </div>
  <p role="status" data-watch-browser-invite-status></p>
  </div>
  </div>
  <div data-watch-browser-shell hidden>
  <div data-watch-browser-toolbar>
  <span class="watch-party-visibility" data-watch-browser-visibility role="status" hidden></span>
  <button type="button" class="ghost small" data-watch-browser-drag aria-label="Move mini-player with the arrow keys or by dragging" hidden>Move</button>
  <button type="button" class="ghost small" data-watch-browser-size aria-expanded="true">Pop out</button>
  <button type="button" class="ghost small" data-watch-browser-play>Enable playback</button>
  <button type="button" class="ghost small" data-watch-browser-pip>Picture in Picture</button>
  <details class="watch-party-display"><summary>Display</summary>
  <div class="watch-party-display-options">
  <div class="watch-party-field"><label for="wiredHyperbeamZoom">Zoom</label> <select id="wiredHyperbeamZoom" data-watch-browser-zoom><option value="1">100%</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="1.75">175%</option><option value="2">200%</option>
  </select>
  </div><a class="ghost small" data-watch-browser-popout target="_blank" rel="noopener noreferrer" hidden>Open in new tab ↗</a> <button type="button" class="ghost small" data-watch-browser-window hidden>Open in separate window</button>
  </div>
  </details>
  </div>
  <div data-watch-browser-player style="overflow:hidden;touch-action:pan-x pan-y">
  </div>
  </div>
  </div>
  <div data-watch-youtube>
  <div data-watch-player-shell>
  <button type="button" data-watch-drag hidden aria-label="Move floating player; use arrow keys or drag" style="touch-action:none;cursor:grab;user-select:none;margin-right:6px">⠿ Drag to move</button>
  <button type="button" class="ghost small" data-watch-pop hidden aria-pressed="false">↗ Pop out</button>
  <div data-watch-video>
  </div>
  <button type="button" class="ghost small" data-watch-resume hidden>Tap to resume playback</button>
  </div>
  <p role="status" data-watch-status></p>
  <p data-watch-roles></p>
  <details data-watch-manage hidden><summary>Manage Co-hosts</summary>
  <div data-watch-members>
  </div>
  </details>
  <div class="watch-party-field"><input type="url" placeholder="YouTube link" aria-label="YouTube link" data-watch-url>
  </div>
  <div class="watch-party-actions">
  <button type="button" data-watch-add disabled>Add to Up Next</button>
  <button type="button" data-watch-start>Start party</button> <button type="button" data-watch-join>Join party</button> <button type="button" class="ghost small" data-watch-share hidden>Invite this chat</button>
  </div>
  <div data-watch-controls hidden>
  <button type="button" data-watch-play>Play</button> <button type="button" data-watch-pause>Pause</button> <span class="watch-party-seek"><input type="number" min="0" max="86400" placeholder="Seconds" aria-label="Seek seconds" data-watch-seconds>
  <button type="button" data-watch-seek>Seek</button></span> <button type="button" data-watch-skip>Skip</button> <button type="button" data-watch-end>End party</button>
  </div>
  <details data-watch-queue hidden><summary>Up Next <span data-watch-queue-count aria-hidden="true"></span></summary><ol data-watch-list style="padding-inline-start:1.6rem"></ol>
  <p data-watch-empty>No videos queued.</p>
  </details>
  </div>
  </div>
 `;
 const viewers=document.createElement('div');
 viewers.className='meta';
 viewers.hidden=true;
 viewers.setAttribute('role','status');
 viewers.style.cssText='padding:4px 12px;text-align:end';
 header.after(viewers,panel);
 const openButton=panel.querySelector('[data-watch-open]'),mediaMenu=wiredChatMediaMenu();if(mediaMenu){mediaMenu.insertBefore(openButton,mediaMenu.querySelector('#leaveChatBtn'));panel.hidden=true;}
 const q=k=>k==='open'?openButton:panel.querySelector('[data-watch-'+k+']'),status=t=>q('status').textContent=t;
 const optionsButton=q('options');
 optionsButton.onclick=()=>{
  const collapsed=panel.toggleAttribute('data-options-collapsed');
  optionsButton.setAttribute('aria-expanded',String(!collapsed));
  optionsButton.textContent=collapsed?'Options ▾':'Options ▴';
 };
 const valid=()=>panel.isConnected&&state.activeThread===thread&&state.user?.id===user;
 const restoreKey=`wired:watch-party:${user}:${thread}`;
 const layoutKey=`wired:watch-party-layout:${user}:${thread}`;
 const chat=panel.closest('.chat-window'),layoutButton=q('chat-view');
 let chatView=false;
 try{chatView=localStorage.getItem(layoutKey)==='chat';}catch{}
 function applyChatView(){
  chat.toggleAttribute('data-watch-chat-view',chatView&&!q('panel').hidden);
  layoutButton.setAttribute('aria-pressed',String(chatView));
  layoutButton.textContent=chatView?'Expand video':'Chat view';
  updateChatKeyboard();
 }
 layoutButton.onclick=()=>{
  chatView=!chatView;
  if(chatView){setPop(false);browser.dock();}
  try{localStorage.setItem(layoutKey,chatView?'chat':'expanded');}catch{}
  applyChatView();
 };
 function rememberWatchParty(){
  try{
   if(q('panel').hidden)sessionStorage.removeItem(restoreKey);
   else sessionStorage.setItem(restoreKey,q('youtube').hidden?'hyperbeam':'youtube');
  }catch{}
 }
 function setWatchPartyOpen(open){
  q('panel').hidden=!open;
  if(mediaMenu)panel.hidden=!open;
  if(!open)stop();
  applyChatView();
  rememberWatchParty();
 }
 const browser=mountWiredHyperbeam(q,thread,valid);
 const closeBrowser=browser.close;
 const shareBrowser=q('browser-share');
 shareBrowser.onclick=async()=>{
  if(!valid()||shareBrowser.disabled)return;
  const feedback=q('browser-invite-status');
  if(!browser.hasRoom()){
   feedback.textContent='Start or join a shared browser before inviting this chat.';
   return;
  }
  const privateSetup=browser.isPrivate();
  if(privateSetup&&!window.confirm('Share this browser with the chat? Make sure your video is on screen and any sign-in, account, or payment screens are closed. Once you share, chat members can see the browser.'))return;
  shareBrowser.disabled=true;
  try{
   if(privateSetup){
    feedback.textContent='Sharing the browser…';
    if(!await browser.connect('share'))return;
   }
   if(!valid())return;
   feedback.textContent='Sending invitation…';
   shareBrowser.disabled=false;
   const sent=await sendChatBody(WIRED_SHARED_BROWSER_INVITE,shareBrowser);
   if(valid())feedback.textContent=sent
    ?'Invitation posted. Chat members can tap Join Watch Party in the message.'
    :'The browser is shared. Tap Invite this chat to retry posting the invitation.';
  }catch(error){
   if(valid())feedback.textContent='Could not post the invitation: '+errorText(error);
  }finally{shareBrowser.disabled=false;}
 };
 const youtubeVisible=()=>valid()&&!q('panel').hidden&&!q('youtube').hidden;
 let player=null,ready=false,joined=false,row=null,interval=null,generation=0;
 let appMutedPlayer=null;
 function applyWatchAudio(){
  if(!ready||!player)return;
  if(!wiredAppAudioEnabled()&&!player.isMuted()){player.mute();appMutedPlayer=player;}
  else if(wiredAppAudioEnabled()&&appMutedPlayer===player){appMutedPlayer=null;player.unMute();}
 }
 panel.addEventListener('wired-app-audio-change',applyWatchAudio);
 let loadedItem=null,playedItem=null,appliedRevision=null,busy=false,reading=null,renderedQueue='',renderedMembers='';
 const canControl=()=>!!row&&(row.host_id===user||row.cohosts.includes(user));
 const titles=new Map();
 const shell=q('player-shell'),grip=q('drag');let drag=null;
 function place(x,y){const v=window.visualViewport,r=shell.getBoundingClientRect(),left=v?.offsetLeft||0,top=v?.offsetTop||0,w=v?.width||innerWidth,h=v?.height||innerHeight; shell.style.left=Math.max(left+4,Math.min(x,left+w-r.width-4))+'px';shell.style.top=Math.max(top+4,Math.min(y,top+h-r.height-4))+'px';shell.style.right='auto';shell.style.bottom='auto';}
 function clampPop(){if(shell.classList.contains('wired-watch-floating')){const r=shell.getBoundingClientRect();place(r.left,r.top);}}
 function setPop(out){
  shell.classList.toggle('wired-watch-floating',out);
  grip.hidden=!out;
  q('pop').textContent=out?'↙ Return to chat':'↗ Pop out';
  q('pop').setAttribute('aria-pressed',String(out));
  if(out){
   if(typeof shell.showPopover==='function'){
    shell.setAttribute('popover','manual');
    try{shell.showPopover();}catch{shell.removeAttribute('popover');}
   }
   clampPop();
   return;
  }
  if(shell.hasAttribute('popover')){
   if(shell.isConnected&&shell.matches(':popover-open'))shell.hidePopover();
   shell.removeAttribute('popover');
  }
  drag=null;
  for(const key of ['left','top','right','bottom'])shell.style.removeProperty(key);
 }
 grip.addEventListener('pointerdown',e=>{if(!shell.classList.contains('wired-watch-floating')||!e.isPrimary||e.button!==0)return;const r=shell.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};grip.setPointerCapture(e.pointerId);e.preventDefault();});
 grip.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y);});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(event,e=>{if(drag?.id===e.pointerId)drag=null;});
 grip.addEventListener('keydown',e=>{const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];if(!delta)return;e.preventDefault();const r=shell.getBoundingClientRect();place(r.left+delta[0],r.top+delta[1]);});
 window.addEventListener('resize',clampPop);window.visualViewport?.addEventListener('resize',clampPop);window.visualViewport?.addEventListener('scroll',clampPop);
 function close(){
  setPop(false);
  generation++;
  joined=ready=false;
  loadedItem=playedItem=appliedRevision=null;
  for(const key of ['pop','controls','resume'])q(key).hidden=true;
  try{player?.destroy();}catch{}
  player=null;
  q('video').replaceChildren();
 }
 function stop(){
  closeBrowser();
  close();
  clearInterval(interval);
  interval=null;
 }
 let viewerCountPending=false;
 async function refreshViewerCount(){
  if(viewerCountPending||!valid()||document.visibilityState!=='visible')return;
  viewerCountPending=true;
  try{
   const {data,error}=await sb.rpc('wired_watch_viewer_count',{tid:thread});
   if(!valid())return;
   viewers.hidden=!!error||data==null;
   if(!viewers.hidden){
    const label=data+' watching';
    if(viewers.textContent!==label)viewers.textContent=label;
   }
  }catch{
   if(valid())viewers.hidden=true;
  }finally{viewerCountPending=false;}
 }
 const viewerCountTimer=setInterval(refreshViewerCount,15000);
 void refreshViewerCount();
 document.addEventListener('visibilitychange',refreshViewerCount);
 let activityPending=false;
 const activityTimer=setInterval(async()=>{
  if(activityPending||!valid()||q('panel').hidden||document.visibilityState!=='visible')return;
  const provider=youtubeVisible()&&joined&&ready&&row?.playing&&player?.getPlayerState()===1
   ?'youtube':!q('hyperbeam').hidden&&browser.isStreaming()?'hyperbeam':null;
  if(!provider)return;
  activityPending=true;
  try{await sb.rpc('wired_watch_activity',{tid:thread,provider});}
  catch(error){console.debug('Watch Party XP heartbeat failed',error);}
  finally{activityPending=false;}
 },30000);
 const observer=new MutationObserver(()=>{
  if(valid())return;
  clearInterval(viewerCountTimer);
  document.removeEventListener('visibilitychange',refreshViewerCount);
  clearInterval(activityTimer);
  stop();
  observer.disconnect();
  window.removeEventListener('resize',clampPop);
  window.visualViewport?.removeEventListener('resize',clampPop);
  window.visualViewport?.removeEventListener('scroll',clampPop);
 });
 observer.observe(document.getElementById('view'),{childList:true,subtree:true});
 const action=fn=>async()=>{try{await fn();}catch(error){if(valid())status(errorText(error));}};
 const button=(label,handler)=>{
  const node=document.createElement('button');
  node.type='button';
  node.className='ghost small';
  node.textContent=label;
  node.onclick=action(handler);
  return node;
 };
 function videoTitle(id){
  if(!titles.has(id)){
   const url='https://noembed.com/embed?url='+encodeURIComponent('https://www.youtube.com/watch?v='+id);
   titles.set(id,fetch(url,{signal:AbortSignal.timeout?.(3500),referrerPolicy:'no-referrer'})
    .then(response=>response.ok?response.json():null)
    .then(data=>typeof data?.title==='string'?data.title.slice(0,300):null)
    .catch(()=>null));
  }
  return titles.get(id);
 }
 function render(){
  q('share').hidden=!row?.video_id;
  const original=row?.host_id===user,operator=canControl();
  status(row?(row.video_id?'Watch Party available':'Queue finished. Add or select a video to continue.'):'No active Watch Party');
  q('queue').hidden=!row;
  q('manage').hidden=!original;
  q('add').disabled=!row;
  q('start').disabled=!!row&&!operator;
  q('start').textContent=row?'Replace video':'Start party';
  q('join').disabled=!row?.video_id;
  q('pop').hidden=!row?.video_id&&!joined;
  q('end').hidden=!original;
  q('controls').hidden=!(joined&&operator);
  for(const key of ['play','pause','seek','skip','seconds'])q(key).disabled=!row?.video_id||!ready;
  const members=row?.members||[];
  const memberKey=JSON.stringify([original,row?.host_id,row?.cohosts,members]);
  if(memberKey!==renderedMembers){
   renderedMembers=memberKey;
   q('members').replaceChildren();
   q('roles').replaceChildren();
   for(const member of members){
    const host=member.id===row.host_id,cohost=row.cohosts.includes(member.id);
    if(host||cohost){
     const badge=document.createElement('strong');
     badge.className='meta';
     badge.textContent=member.name+' · '+(host?'Host':'Co-host');
     q('roles').append(badge,document.createTextNode(' '));
    }
    if(!original||host)continue;
    const entry=document.createElement('p');
    entry.append(document.createTextNode(member.name+' '),
     button(cohost?'Remove co-host':'Make co-host',()=>command(cohost?'revoke':'appoint',{item:member.id})));
    q('members').append(entry);
   }
   if(original&&!q('members').children.length)q('members').textContent='No other eligible chat members.';
  }

  const queue=row?.queue||[];
  const queueKey=JSON.stringify([operator,row?.current_item,queue]);
  if(queueKey===renderedQueue)return;
  renderedQueue=queueKey;
  q('list').replaceChildren();
  queue.forEach((item,index)=>{
   const active=item.id===row.current_item;
   const entry=document.createElement('li');
   entry.style.marginBlock='.4rem';
   const title=document.createElement('span');
   title.style.overflowWrap='anywhere';
   title.textContent=item.title||'YouTube video · '+item.video_id;
   if(!item.title)void videoTitle(item.video_id).then(value=>{if(value)title.textContent=value;});
   const thumbnail=document.createElement('img');
   thumbnail.src='https://i.ytimg.com/vi/'+item.video_id+'/default.jpg';
   thumbnail.alt='';
   thumbnail.loading='lazy';
   thumbnail.width=56;
   thumbnail.style.cssText='vertical-align:middle;margin-inline-end:.5rem;max-width:25%';
   const selection=operator?button('',()=>command('select',{item:item.id},true)):document.createElement('span');
   selection.style.cssText='max-width:100%;white-space:normal;text-align:start';
   selection.append(thumbnail,title);
   entry.append(selection);
   if(active){
    const badge=document.createElement('strong');
    badge.className='meta';
    badge.textContent=' · Current video';
    entry.append(badge);
   }
   if(operator){
    if(!active&&index>(row.current_item?1:0))entry.append(button('Move up',()=>command('reorder',{item:item.id,direction:-1})));
    if(!active&&index<queue.length-1)entry.append(button('Move down',()=>command('reorder',{item:item.id,direction:1})));
    entry.append(button('Remove',()=>command('remove',{item:item.id})));
   }
   q('list').append(entry);
  });
  q('empty').hidden=queue.length>0;
  q('queue-count').textContent=`(${queue.length})`;
 }
 function position(snapshot){
  const elapsed=snapshot.playing?Math.max(0,(performance.now()-snapshot.playbackAnchor)/1000):0;
  const duration=ready?player.getDuration():0;
  return Math.min(duration||86400,Number(snapshot.position_seconds)+elapsed);
 }
 function synchronize(){
  if(!ready||!joined||!row)return;
  if(!row.video_id){
   if(loadedItem)player.stopVideo();
   loadedItem=playedItem=appliedRevision=null;
   q('resume').hidden=true;
   return;
  }
  const target=position(row);
  if(loadedItem!==row.current_item){
   loadedItem=row.current_item;
   playedItem=null;
   appliedRevision=row.revision;
   q('resume').hidden=true;
   const media={videoId:row.video_id,startSeconds:Number(row.position_seconds)+(row.playing?Math.max(0,(performance.now()-row.playbackAnchor)/1000):0)};
   if(row.playing)player.loadVideoById(media);
   else player.cueVideoById(media);
   return;
  }
  const stateCode=player.getPlayerState();
  if(appliedRevision!==row.revision){
   appliedRevision=row.revision;
   q('resume').hidden=true;
   if(!row.playing){
    player.pauseVideo();
    if(Math.abs(player.getCurrentTime()-target)>.35)player.seekTo(target,true);
   }else{
    if(Math.abs(player.getCurrentTime()-target)>.35)player.seekTo(target,true);
    if(stateCode!==1)player.playVideo();
   }
  }else if(row.playing&&stateCode===1&&Math.abs(player.getCurrentTime()-target)>2.5){
   player.seekTo(target,true);
  }
 }
 async function refresh(){
  if(!youtubeVisible())return;
  if(reading)return reading;
  reading=(async()=>{
   const before=performance.now();
   const {data,error}=await sb.rpc('wired_watch_snapshot',{tid:thread});
   if(error)throw error;
   if(!youtubeVisible())return;
   row=data;
   if(row){
    const received=performance.now();
    const age=Math.max(0,Date.parse(row.server_time)-Date.parse(row.updated_at));
    row.playbackAnchor=received-age-(received-before)/2;
   }else if(joined)close();
   synchronize();
   render();
   if(ready&&canControl()&&row?.playing&&player.getPlayerState()===0)void advance();
  })();
  try{await reading;}finally{reading=null;}
 }
 async function command(operation,args={},joinAfter=false){
  if(busy||!valid())return;
  busy=true;
  try{
   const {data,error}=await sb.rpc('wired_watch_command',{tid:thread,operation,expected:row?.revision||null,...args});
   if(error)throw error;
   if(reading)await reading.catch(()=>{});
   await refresh();
   if(!data){
    status('The party changed. Try again with the updated queue.');
    return;
   }
   if(joinAfter)await join();
   return true;
  }finally{busy=false;}
 }
 const advance=action(async()=>{
  if(!canControl()||!ready||!row?.playing||loadedItem!==row.current_item||playedItem!==loadedItem||
     player.getPlayerState()!==0||player.getVideoData?.()?.video_id!==row.video_id)return;
  await command('advance');
 });
 async function join(){
  if(!row?.video_id||!youtubeVisible())return;
  if(joined){
   if(ready&&row.playing){player.seekTo(position(row),true);player.playVideo();}
   return;
  }
  joined=true;
  const token=++generation;
  try{
   const YT=await wiredYTApi();
   if(!valid()||!joined||token!==generation)return;
   const target=document.createElement('div');
   q('video').append(target);
   player=new YT.Player(target,{width:'100%',height:240,playerVars:{origin:location.origin,playsinline:1,controls:0,disablekb:1},events:{
    onReady:()=>{
     if(!valid()||token!==generation)return;
     ready=true;
     applyWatchAudio();
     q('pop').hidden=false;
     synchronize();
     render();
    },
    onStateChange:event=>{
     if(!valid()||!ready||token!==generation)return;
     if(event.data===0)void advance();
     if(event.data===1){
      if(row?.playing&&player.getVideoData?.()?.video_id===row.video_id)playedItem=loadedItem;
      q('resume').hidden=true;
      if(!row?.playing)player.pauseVideo();
     }
     if(event.data===2&&row?.playing)q('resume').hidden=false;
    },
    onAutoplayBlocked:()=>{
     if(valid()&&token===generation&&row?.playing)q('resume').hidden=false;
    },
    onError:()=>{
     if(valid()&&token===generation)status('Video unavailable for embedded playback. Choose another video or skip it.');
    }
   }});
  }catch(error){if(token===generation)close();throw error;}
 }
 const poll=action(refresh);
 function startYouTubePolling(){
  if(!youtubeVisible()||interval!==null)return;
  interval=setInterval(poll,2000);
  return refresh();
 }
 function selectSource(source){
  const youtube=source==='youtube';
  if(q('youtube').hidden===!youtube)return;
  stop();
  q('youtube').hidden=!youtube;
  q('hyperbeam').hidden=youtube;
  rememberWatchParty();
  for(const name of ['hyperbeam','youtube']){
   const button=q('source-'+name),selected=source===name;
   button.setAttribute('aria-pressed',String(selected));
   button.className=selected?'primary':'ghost';
  }
  return startYouTubePolling();
 }
 $('chatLog')?.addEventListener('click',action(async event=>{
  const invite=event.target.closest('[data-wired-join-watch]');
  if(!invite||!valid())return;
  setWatchPartyOpen(true);
  if(invite.dataset.wiredJoinWatch==='hyperbeam'){
   selectSource('hyperbeam');
   q('browser-status').scrollIntoView({block:'nearest'});
   await browser.connect('join');
   return;
  }
  await (selectSource('youtube')||startYouTubePolling()||refresh());
  if(!youtubeVisible())return;
  q('status').scrollIntoView({block:'nearest'});
  if(!row?.video_id){status('There is no active Watch Party in this chat.');return;}
  await join();
 }));
 q('share').onclick=action(async()=>{
  if(!youtubeVisible()||!row?.video_id)return;
  await sendChatBody(WIRED_YOUTUBE_PARTY_INVITE,q('share'),()=>toast('Watch Party invitation posted in chat.'));
 });
 q('source-hyperbeam').onclick=action(()=>selectSource('hyperbeam'));
 q('source-youtube').onclick=action(()=>selectSource('youtube'));
 q('open').onclick=action(()=>{
  setWatchPartyOpen(q('panel').hidden);
  if(!q('panel').hidden)return startYouTubePolling();
 });
 async function submit(operation){
  const id=wiredYouTubeId(q('url').value);
  if(!id){status('Enter a valid YouTube link.');return;}
  const label=await videoTitle(id);
  if(await command(operation,{media:id,label},operation!=='add'))q('url').value='';
 }
 q('start').onclick=action(()=>submit(row?'replace':'start'));
 q('add').onclick=action(()=>submit('add'));
 q('pop').onclick=action(async()=>{
  const opening=!shell.classList.contains('wired-watch-floating');
  setPop(opening);
  if(opening&&!joined)await join();
 });
 q('join').onclick=action(join);
 q('resume').onclick=action(join);
 q('play').onclick=action(()=>{
  const at_seconds=player.getCurrentTime();
  if(row.playing)player.playVideo();
  return command('playback',{should_play:true,at_seconds});
 });
 q('pause').onclick=action(()=>command('playback',{should_play:false,at_seconds:player.getCurrentTime()}));
 q('seek').onclick=action(()=>command('playback',{should_play:row.playing,at_seconds:Math.min(player.getDuration()||86400,Math.max(0,Number(q('seconds').value)))}));
 q('skip').onclick=action(()=>command('advance'));
 q('end').onclick=action(()=>command('end'));
 q('leave').onclick=()=>setWatchPartyOpen(false);

 const restoreWatchParty=action(async()=>{
  let source;
  try{source=sessionStorage.getItem(restoreKey);}catch{return;}
  if(!valid()||(source!=='youtube'&&source!=='hyperbeam'))return;
  setWatchPartyOpen(true);
  if(source==='hyperbeam'){
   selectSource(source);
   await browser.connect('join');
   return;
  }
  await startYouTubePolling();
  if(youtubeVisible()&&row?.video_id)await join();
 });
 void restoreWatchParty();
}
function mountWiredHyperbeam(q,thread,valid){
 const details=q('hyperbeam'),start=q('browser-start'),join=q('browser-join');
 const status=q('browser-status'),player=q('browser-player');
 const site=q('browser-site'),view=q('browser-view');
 const popout=q('browser-popout'),zoom=q('browser-zoom'),size=q('browser-size');
 const panel=details.closest('#wiredWatchParty'),chat=panel.closest('.chat-window');
 const shell=q('browser-shell'),grip=q('browser-drag'),windowButton=q('browser-window');
 const viewport=window.visualViewport;
 let drag=null,position=null;
 function place(x,y){
  const rect=shell.getBoundingClientRect();
  const left=viewport?.offsetLeft??0,top=viewport?.offsetTop??0;
  const right=left+(viewport?.width??innerWidth);
  const bottom=top+(viewport?.height??innerHeight);
  const composer=chat.querySelector('.chat-composer')?.getBoundingClientRect();
  const availableBottom=composer&&composer.top>top+rect.height+16&&composer.top<bottom?composer.top:bottom;
  shell.style.left=Math.max(left+8,Math.min(x,right-rect.width-8))+'px';
  shell.style.top=Math.max(top+8,Math.min(y,availableBottom-rect.height-8))+'px';
 }
 function clampPlayer(){
  if(shell.hasAttribute('data-floating'))place(position?.x??Infinity,position?.y??Infinity);
 }
 function setCompact(compact){
  panel.toggleAttribute('data-browser-compact',compact);
  shell.toggleAttribute('data-floating',compact);
  grip.hidden=!compact;
  size.textContent=compact?'Expand player':'Pop out';
  size.setAttribute('aria-expanded',String(!compact));
  if(compact&&typeof shell.showPopover==='function'){
   shell.setAttribute('popover','manual');
   try{shell.showPopover();}catch{shell.removeAttribute('popover');}
  }else if(shell.hasAttribute('popover')){
   if(shell.matches(':popover-open'))shell.hidePopover();
   shell.removeAttribute('popover');
  }
  if(!compact){
   drag=null;
   position=null;
   shell.style.removeProperty('left');
   shell.style.removeProperty('top');
   if(!chat.classList.contains('community-chat-window'))chat.classList.remove('chat-keyboard-open');
  }
  updateChatKeyboard();
  clampPlayer();
 }
 size.onclick=()=>{
  setCompact(!shell.hasAttribute('data-floating'));
  size.focus({preventScroll:true});
 };
 grip.onpointerdown=event=>{
  if(!event.isPrimary||event.button!==0)return;
  const rect=shell.getBoundingClientRect();
  drag={id:event.pointerId,x:event.clientX-rect.left,y:event.clientY-rect.top};
  grip.setPointerCapture(event.pointerId);
 };
 grip.onpointermove=event=>{
  if(drag?.id!==event.pointerId)return;
  position={x:event.clientX-drag.x,y:event.clientY-drag.y};
  clampPlayer();
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  grip.addEventListener(type,event=>{if(drag?.id===event.pointerId)drag=null;});
 }
 grip.onkeydown=event=>{
  const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[event.key];
  if(!delta)return;
  event.preventDefault();
  const rect=shell.getBoundingClientRect();
  position={x:rect.left+delta[0],y:rect.top+delta[1]};
  clampPlayer();
 };
 const viewportEvents=new AbortController();
 const viewportOptions={signal:viewportEvents.signal};
 window.addEventListener('resize',clampPlayer,viewportOptions);
 viewport?.addEventListener('resize',clampPlayer,viewportOptions);
 viewport?.addEventListener('scroll',clampPlayer,viewportOptions);
 function applyZoom(){
  const surface=player.firstElementChild;
  if(surface)surface.style.transform='scale('+zoom.value+')';
 }
 zoom.onchange=applyZoom;
 let pinch=null;
 function pinchDistance(touches){
  return Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
 }
 player.addEventListener('touchstart',event=>{
  if(event.touches.length!==2||!player.firstElementChild){pinch=null;return;}
  const distance=pinchDistance(event.touches);
  if(!distance)return;
  pinch={distance,scale:Number(zoom.value)};
  event.preventDefault();
  event.stopPropagation();
 },{capture:true,passive:false});
 player.addEventListener('touchmove',event=>{
  if(!pinch||event.touches.length!==2)return;
  event.preventDefault();
  event.stopPropagation();
  const scale=pinch.scale*pinchDistance(event.touches)/pinch.distance;
  zoom.value=String(Math.min(2,Math.max(1,Math.round(scale*4)/4)));
  applyZoom();
 },{capture:true,passive:false});
 for(const type of ['touchend','touchcancel'])player.addEventListener(type,()=>{pinch=null;},{capture:true});
 let request=null,expiry=null,expiresAt=0,currentUrl=null,client=null,needsReconnect=false,sessionId=null,streaming=false,setupPrivate=false;
 const roles=q('browser-roles'),manage=q('browser-manage'),members=q('browser-members');
 const manageStatus=q('browser-manage-status');
 function renderRoles(room){
  sessionId=room?.session_id||null;
  roles.replaceChildren();
  members.replaceChildren();
  setupPrivate=room?.setup_private===true;
  const visibility=q('browser-visibility');
  visibility.hidden=!room;
  visibility.toggleAttribute('data-private',setupPrivate);
  visibility.textContent=room?(setupPrivate?'Private setup':'Live in chat'):'';
  const share=q('browser-share');
  share.hidden=setupPrivate&&!room?.can_manage;
  share.textContent=setupPrivate?'Share with chat':'Invite this chat';
  start.textContent=!room?'Open private browser':setupPrivate?'Open site privately':'Open site in shared browser';
  manage.hidden=!room?.can_manage||setupPrivate;
  if(manage.hidden)manage.open=false;
  for(const member of room?.members||[]){
   if(member.role!=='member'){
    const badge=document.createElement('strong');
    badge.className='meta';
    badge.textContent=member.name+' · '+(member.role==='host'?'Host':'Co-host');
    roles.append(badge,document.createTextNode(' '));
   }
   if(!room.can_manage||member.role==='host')continue;
   const entry=document.createElement('p');
   const button=document.createElement('button');
   const appointed=member.role==='cohost';
   button.type='button';
   button.className='ghost small';
   button.textContent=appointed?'Remove co-host':'Make co-host';
   button.setAttribute('aria-label',button.textContent+' · '+member.name);
   button.onclick=async()=>{
    button.disabled=true;
    try{await connect(appointed?'revoke':'appoint',member.id);}
    finally{button.disabled=false;}
   };
   entry.append(document.createTextNode(member.name+' '),button);
   members.append(entry);
  }
  roles.hidden=!roles.children.length;
  if(!manage.hidden&&!members.children.length)members.textContent='No eligible chat members.';
 }
 function clearRoom(){
  clearTimeout(expiry);
  expiresAt=0;
  popout.removeAttribute('href');
  popout.hidden=windowButton.hidden=true;
  q('browser-invite-status').textContent='';
  manageStatus.textContent='';
  renderRoles(null);
  clearPlayer();
 }
 popout.onclick=event=>{
  if(!valid()||Date.now()>=expiresAt)event.preventDefault();
 };
 windowButton.onclick=()=>{
  if(valid()&&Date.now()<expiresAt&&popout.href){
   window.open(popout.href,'_blank','popup,width=960,height=600,noopener,noreferrer');
  }
 };
 function clearPlayer(){
  setCompact(false);
  shell.hidden=true;
  client?.destroy();
  client=null;
  needsReconnect=false;
  streaming=false;
  pinch=null;
  player.replaceChildren();
  currentUrl=null;
  view.hidden=true;
 }
 function close(){
  if(!valid())viewportEvents.abort();
  request?.abort();
  request=null;
  start.disabled=join.disabled=site.disabled=false;
  status.textContent='';
  clearRoom();
 }
 async function connect(action,member=null){
  const sharing=action==='share',switching=action==='switch';
  if(request||!valid()||((member||sharing||switching)&&!sessionId))return;
  const feedback=member?manageStatus:sharing?q('browser-invite-status'):status;
  request=new AbortController();
  const pending=request;
  const current=()=>request===pending&&valid()&&!details.hidden&&!q('panel').hidden;
  start.disabled=join.disabled=site.disabled=true;
  feedback.textContent=member?'Updating co-hosts…':sharing?'Sharing the browser…':action==='start'||switching?'Opening the browser…':'Looking for a shared browser…';
  try{
   const {data:{session}}=await sb.auth.getSession();
   if(!current())return;
   if(!session)throw new Error('Sign in to open a shared browser.');
   const timeout=setTimeout(()=>pending.abort(),32000);
   let response;
   let room;
   try{
    response=await fetch(SUPABASE_URL+'/functions/v1/wired-hyperbeam',{
     method:'POST',
     headers:{'Content-Type':'application/json',apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+session.access_token},
     body:JSON.stringify({thread,action,...(member?{member}:{}),...(member||sharing||switching?{session_id:sessionId}:{}),...(action==='start'||switching?{site:site.value}:{})}),
     signal:pending.signal
    });
    room=await response.json();
   }finally{clearTimeout(timeout);}
   if(!current())return;
   if(!response.ok)throw new Error(room.error||'Could not open the shared browser.');
   if(sharing){
    renderRoles(room);
    status.textContent='Browser shared. Chat members can now join.';
    return true;
   }
   if(member){
    renderRoles(room);
    feedback.textContent=action==='appoint'?'Co-host added.':'Co-host removed.';
    return true;
   }
   if(room.state!=='ready'){
    clearRoom();
    status.textContent={
     empty:'No shared browser is running. Select Open private browser to host.',
     private:'The host is setting up privately. You can join once they share the browser.',
     starting:'A chat member is opening the browser. Try Join shared browser again in a moment.',
     limited:'You recently started a shared browser. Wait a moment before starting another.'
    }[room.state]||'The shared browser is unavailable.';
    return;
   }
   const url=new URL(room.url);
   const deadline=room.no_deadline===true||room.expires_at===null?Infinity:Date.parse(room.expires_at);
   const remaining=deadline-Date.now();
   if(url.protocol!=='https:'||url.username||url.password||url.port||
      !url.hostname.endsWith('.hyperbeam.com')||!url.searchParams.get('token')){
    throw new Error('Hyperbeam returned an invalid shared browser link.');
   }
   if(Number.isNaN(remaining))throw new Error('WIRED could not read the shared browser deadline. Refresh and try again.');
   if(remaining<=0)throw new Error('The shared browser link has expired. Start a new shared browser.');
   expiresAt=deadline;
   renderRoles(room);
   popout.href=url.href;
   popout.hidden=windowButton.hidden=false;
   clearTimeout(expiry);
   if(Number.isFinite(remaining))expiry=setTimeout(()=>{
    clearRoom();
    if(valid())status.textContent='This shared browser session expired. Start a new one to continue.';
   },remaining);
   if(currentUrl!==url.href){
    clearPlayer();
    const {default:Hyperbeam}=await import('https://unpkg.com/@hyperbeam/web@0.0.38/dist/index.js');
    if(!current())return;
    const surface=document.createElement('div');
    surface.setAttribute('aria-label','Hyperbeam Watch Party player');
    surface.className='wired-hyperbeam-surface';
    player.replaceChildren(surface);
    applyZoom();
    const isMounted=()=>valid()&&player.firstChild===surface;
    status.textContent='Connecting the in-chat player…';
    let connection;
    try{
     connection=await Hyperbeam(surface,url.href,{
      timeout:12000,
      onConnectionStateChange:({state:connectionState})=>{
       if(!isMounted())return;
       streaming=connectionState==='playing';
       applyWiredHyperbeamAudio(surface);
       needsReconnect=connectionState==='failed';
       if(connectionState==='playing')status.textContent=setupPrivate?'Private setup. Finish signing in and close any account or payment screens before sharing.':'Shared browser connected.';
       if(connectionState==='reconnecting')status.textContent='Reconnecting the in-chat player…';
       if(connectionState==='failed')status.textContent='Connection lost. Tap Enable playback to reconnect, or use YouTube in this chat.';
      }
     });
    }catch{
     if(isMounted())clearPlayer();
     throw new Error('Hyperbeam could not connect. Try Join shared browser again, or use YouTube in this chat.');
    }
    if(!current()||!isMounted()||Date.now()>=expiresAt){connection.destroy();return;}
    client=connection;
    applyWiredHyperbeamAudio(surface);
    currentUrl=url.href;
    view.hidden=shell.hidden=false;
   }
   status.textContent=setupPrivate?'Private setup. Finish signing in and close any account or payment screens before sharing.':'Tap Enable playback if the shared browser is paused.';
   return true;
  }catch(error){
   if(current())feedback.textContent=pending.signal.aborted?'The shared browser took too long to respond. Try again.':error.message;
  }finally{
   if(request===pending){
    request=null;
    start.disabled=join.disabled=site.disabled=false;
   }
  }
 }
 q('browser-pip').onclick=async()=>{
  const video=player.firstElementChild?.shadowRoot?.querySelector('video');
  if(!valid()||!client||Date.now()>=expiresAt)return;
  if(!video||video.readyState<1||video.paused){
   toast('Enable playback before opening Picture in Picture.');
   return;
  }
  try{
   if(video.webkitSupportsPresentationMode?.('picture-in-picture')&&typeof video.webkitSetPresentationMode==='function'){
    video.webkitSetPresentationMode(video.webkitPresentationMode==='picture-in-picture'?'inline':'picture-in-picture');
   }else if(document.pictureInPictureElement===video){
    await document.exitPictureInPicture();
   }else if(document.pictureInPictureEnabled&&typeof video.requestPictureInPicture==='function'){
    await video.requestPictureInPicture();
   }else{
    toast('This browser does not allow Picture in Picture for the shared stream.');
   }
  }catch{
   toast('Picture in Picture could not open for the shared stream.');
  }
 };
 q('browser-play').onclick=async()=>{
  if(!valid()||!client)return;
  const surface=player.firstElementChild;
  const media=Array.from(surface?.shadowRoot?.querySelectorAll('video, audio')||[]);
  if(needsReconnect||!media.length){
   status.textContent='Reconnecting the in-chat player…';
   await connect('join');
   if(client&&needsReconnect)client.reconnect();
   return;
  }
  const results=await Promise.allSettled(media.map(element=>{
   if(element.tagName==='VIDEO')element.playsInline=true;
   applyWiredAppAudio(element);
   return element.play();
  }));
  if(surface!==player.firstElementChild)return;
  if(results.some(result=>result.status==='rejected')){
   status.textContent='Playback could not start. Tap Join shared browser to reconnect, or use YouTube in this chat.';
   clearPlayer();
  }else status.textContent='Shared browser connected.';
 };
 start.onclick=()=>connect(sessionId&&!setupPrivate?'switch':'start');
 join.onclick=()=>connect('join');
 return {close,connect,dock:()=>setCompact(false),isPrivate:()=>setupPrivate,hasRoom:()=>Date.now()<expiresAt,
  isStreaming:()=>streaming&&!!client&&Date.now()<expiresAt};
}
function wiredYouTubeId(value){
 try{
  const u=new URL(String(value||'').trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  const h=u.hostname.toLowerCase(),p=u.pathname.split('/').filter(Boolean);
  let id=null;
  if(h==='youtu.be'&&p.length===1)id=p[0];
  else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(h)){
   if(u.pathname==='/watch')id=u.searchParams.get('v');
   else if(p.length===2&&['shorts','live','embed'].includes(p[0]))id=p[1];
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id||'')?id:null;
 }catch{return null;}
}
function wiredYouTubeMarkup(message,buttonLabel="▶ Watch YouTube video"){
 const id=wiredYouTubeId(message.body);
 if(!id)return '';
 return '<div data-wired-youtube="'+id+'"><button type="button" class="ghost small" data-load-youtube>'+escapeHTML(buttonLabel)+'</button> <a href="https://www.youtube.com/watch?v='+id+'" target="_blank" rel="noopener noreferrer">Open on YouTube</a></div>';
}
function bindWiredYouTube(log,{playOnClick=false,autoplayProfileMusic=false}={}){
 log.querySelectorAll('[data-load-youtube]').forEach(button=>{
  button.onclick=()=>{
   const host=button.closest('[data-wired-youtube]'),id=host?.dataset.wiredYoutube;
   if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return;
   const frame=document.createElement('iframe');
   const options=new URLSearchParams();
   if(playOnClick){options.set('autoplay','1');options.set('playsinline','1');}
   if(!wiredAppAudioEnabled())options.set('mute','1');
   frame.src='https://www.youtube-nocookie.com/embed/'+id+(options.size?'?'+options.toString():'');
   frame.dataset.wiredYoutubeId=id;
   frame.title='YouTube video';frame.allow=(playOnClick?'autoplay; ':'')+'encrypted-media; picture-in-picture; fullscreen';
   frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.style.cssText='width:100%;min-width:200px;min-height:200px;aspect-ratio:16/9;border:0;';
   button.replaceWith(frame);
  };
  if(autoplayProfileMusic&&wiredAppAudioEnabled()&&button.closest('[data-profile-music]'))button.onclick();
 });
}
const WIRED_YOUTUBE_PARTY_INVITE='WIRED Watch Party invitation';
const WIRED_SHARED_BROWSER_INVITE='WIRED shared browser invitation';
const chatBubbleStyles=[
 {sku:'citrus-chat-bubble',id:'5b8cb6aa-c3c1-4d8d-85fd-4ed46f16db17',family:'citrus'},
 {sku:'emo-kitty-chat-bubble',id:'5a904a84-fb6f-48f7-ac59-937b3a83010a',family:'emo-kitty'},
 {sku:'glitched-chat-bubble',id:'a0acddfc-817d-405e-87bb-ab523209d0bf',family:'glitched'},
 {sku:'thorn-garden-chat-bubble',id:'97d56300-6487-4c56-9504-5115fa0a0703',family:'thorn-garden'}
];
function chatStickerMarkup(message){
 const body=message.body||'';
 if(body===WIRED_YOUTUBE_PARTY_INVITE){
  return '<p>Watch together in this chat</p><button type="button" class="ghost small" data-wired-join-watch="youtube">Join Watch Party</button>';
 }
 if(body===WIRED_SHARED_BROWSER_INVITE||body==='A WIRED shared browser is open in this chat. Open Watch Party → Hyperbeam → Join shared browser.'){
  return '<p>Shared Hyperbeam session in this chat</p><button type="button" class="ghost small" data-wired-join-watch="hyperbeam">Join Watch Party</button>';
 }
 const match=/^\[WIRED sticker: ([a-z-]+)\]$/.exec(message.body||'');
 const sticker=match&&Object.hasOwn(WIRED_CHAT_STICKERS,match[1])&&WIRED_CHAT_STICKERS[match[1]];
 if(!sticker){
  const text=editableTextMarkup(message);
  const family=chatBubbleStyles.find(style=>style.id===message.chatBubbleItemId)?.family;
  const bubble=family?'<div class="profile-chat-text '+family+'-chat-text">'+text+'</div>':text;
  return bubble+wiredYouTubeMarkup(message);
 }
 const [glyph,label]=sticker;
 return '<p role="img" aria-label="'+label+' sticker" style="font-size:3rem;line-height:1.2;margin:.25rem 0">'+glyph+'</p>';
}

function chatStickerPickerMarkup(){
 return '<details id="chatStickerPicker"><summary>Stickers</summary><div aria-label="Send a sticker">'+
  Object.entries(WIRED_CHAT_STICKERS).map(([id,[glyph,label]])=>
   '<button type="button" class="ghost small" data-send-sticker="'+id+'" aria-label="Send '+label+' sticker">'+glyph+'</button>'
  ).join(' ')+'</div><div><label class="field">Add custom sticker<input type="file" data-sticker-upload accept="image/jpeg,image/png,image/webp,image/gif"></label><p class="hint">JPG, PNG, WebP, or GIF up to 2 MB.</p><p role="status" data-sticker-status></p><div data-custom-stickers style="display:flex;gap:8px;flex-wrap:wrap"></div><button type="button" class="ghost small" data-sticker-more hidden>Load more</button></div></details>';
}

function bindChatStickerPicker(form){
 const picker=$('chatStickerPicker');
 const submit=form.querySelector('button[type="submit"]');
 const input=$('messageBody');
 if(picker)bindCustomChatStickers(picker,submit,input);
 picker?.querySelectorAll('[data-send-sticker]').forEach(button=>button.addEventListener('click',async()=>{
  const id=button.dataset.sendSticker;
  if(!Object.hasOwn(WIRED_CHAT_STICKERS,id)||!button.isConnected||button.disabled)return;
  button.disabled=true;
  try{
   if(await sendChatBody('[WIRED sticker: '+id+']',submit)){
    picker.open=false;
    if(input.isConnected)input.focus();
   }
  }finally{button.disabled=false;}
 }));
}

const CUSTOM_STICKER_LIMIT=2*1024*1024;
function bindCustomChatStickers(picker,submit,input){
 const user=state.user?.id,thread=state.activeThread;
 const current=()=>picker.isConnected&&state.user?.id===user&&state.activeThread===thread;
 const library=sb.storage.from('chat-stickers');
 const upload=picker.querySelector('[data-sticker-upload]');
 const status=picker.querySelector('[data-sticker-status]');
 const list=picker.querySelector('[data-custom-stickers]');
 const more=picker.querySelector('[data-sticker-more]');
 const pending=new Map();
 let busy=false,offset=0,loaded=false;

 async function load(reset=false){
  if(!current()||busy)return;
  busy=true;
  upload.disabled=more.disabled=true;
  if(reset){offset=0;list.replaceChildren();}
  status.textContent='Loading custom stickers…';
  try{
   const limit=24;
   const {data,error}=await library.list(user,{limit,offset,sortBy:{column:'created_at',order:'desc'}});
   if(error)throw error;
   if(!current())return;
   const paths=data.filter(item=>item.id).map(item=>user+'/'+item.name);
   const previews=paths.length?await library.createSignedUrls(paths,3600):{data:[]};
   if(previews.error)throw previews.error;
   if(!current())return;
   for(const preview of previews.data||[]){
    if(!preview.signedUrl)continue;
    const item=document.createElement('div');
    item.innerHTML='<button type="button" class="ghost small" aria-label="Send custom sticker"><img alt="" width="48" height="48" style="display:block;object-fit:contain" loading="lazy"></button>'+
     '<button type="button" class="ghost small" aria-label="Remove custom sticker">×</button>';
    const [send,remove]=item.querySelectorAll('button');
    send.querySelector('img').src=preview.signedUrl;
    send.onclick=()=>sendSticker(preview.path,send,remove);
    remove.onclick=async()=>{
     if(busy||!current()||!await wiredDialog('Remove this sticker from your picker?')||!current())return;
     remove.disabled=send.disabled=true;
     const {error}=await library.remove([preview.path]);
     if(!current())return;
     if(error){status.textContent=errorText(error);remove.disabled=send.disabled=false;return;}
     pending.delete(preview.path);
     await load(true);
    };
    list.append(item);
   }
   offset+=data.length;
   loaded=true;
   more.hidden=data.length<limit;
   more.textContent='Load more';
   status.textContent=list.childElementCount?'':'No custom stickers yet.';
  }catch(error){if(current()){status.textContent=errorText(error);more.hidden=false;more.textContent='Retry';}}
  finally{busy=false;upload.disabled=more.disabled=false;}
 }

 async function sendSticker(path,send,remove){
  if(!current()||submit.disabled||send.disabled||chatSlowModePreventsSend(thread))return;
  submit.disabled=send.disabled=remove.disabled=true;
  status.textContent='Sending sticker…';
  try{
   let attachment=pending.get(path);
   if(!attachment){
    const {data,error}=await library.download(path);
    if(error)throw error;
    if(!current())return;
    const ext=path.split('.').pop();
    attachment=thread+'/'+user+'/'+crypto.randomUUID()+'.'+ext;
    const contentType=Object.keys(CHAT_IMAGE_TYPES).find(type=>CHAT_IMAGE_TYPES[type]===ext);
    const result=await sb.storage.from(CHAT_IMAGE_BUCKET).upload(attachment,data,{contentType});
    if(result.error)throw result.error;
    pending.set(path,attachment);
   }
   if(!current()||chatSlowModePreventsSend(thread))return;
   const {data,error}=await sb.rpc('send_my_chat_sticker',{p_thread_id:thread,p_path:attachment});
   if(error)throw error;
   const sent=Array.isArray(data)?data[0]:data;
   if(!sent?.id)throw new Error('Could not confirm the sticker was sent.');
   pending.delete(path);
   if(!current())return;
   mergeThreadMessages([{...sent,username:state.profile?.username||'Member'}]);
   chatSlowModeMessageSent(thread);
   renderThreadMessages();
   picker.open=false;
   input.focus();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{submit.disabled=send.disabled=remove.disabled=false;void refreshChatSlowMode(thread);}
 }

 upload.onchange=async()=>{
  const file=upload.files[0];
  upload.value='';
  if(!file||!current()||busy)return;
  const ext=CHAT_IMAGE_TYPES[file.type];
  if(!ext||!file.size||file.size>CUSTOM_STICKER_LIMIT){
   status.textContent='Choose a JPG, PNG, WebP, or GIF up to 2 MB.';
   return;
  }
  busy=true;
  upload.disabled=more.disabled=true;
  status.textContent='Saving sticker…';
  try{
   const {error}=await library.upload(user+'/'+crypto.randomUUID()+'.'+ext,file,{contentType:file.type});
   if(error)throw error;
  }catch(error){if(current())status.textContent=errorText(error);return;}
  finally{busy=false;upload.disabled=more.disabled=false;}
  await load(true);
 };
 more.onclick=()=>void load();
 picker.addEventListener('toggle',()=>{if(picker.open&&!loaded)void load();});
}

function renderThreadMessages(mode){
 const log=$('chatLog');
 if(!log)return;
 const oldHeight=log.scrollHeight,oldTop=log.scrollTop;
 const atBottom=oldHeight-oldTop-log.clientHeight<80;

 const reactionsEnabled=messageReactionsEnabled();
 const playing=new Map(Array.from(log.querySelectorAll('audio[data-voice-message]'),audio=>[audio.dataset.voiceMessage,audio]));
 const images=new Map(Array.from(log.querySelectorAll('[data-chat-image]'),node=>[node.dataset.chatImage,node]));
 const youtubePlayers=new Map(Array.from(log.querySelectorAll('[data-wired-youtube] iframe'),frame=>[frame.closest('[data-chat-message-id]').dataset.chatMessageId,frame]));
 log.innerHTML=state.messages.map(message=>{
  const own=messageIsMine(message);
  const canReact=reactionsEnabled&&!message.unsent_at;
  const actions=!message.unsent_at?' tabindex="0" aria-haspopup="dialog" aria-label="Hold or press Enter for message actions." data-message-actions="'+escapeHTML(message.id)+'"':'';
  const original=message.reply_to_id?(state.messages.find(item=>String(item.id)===String(message.reply_to_id))||message.reply):null;
  const quote=message.reply_to_id&&!message.unsent_at?
   '<button type="button" class="ghost small" data-jump-chat-reply="'+escapeHTML(message.reply_to_id)+'">'+escapeHTML(chatReplyLabel(original))+'</button>':'';
  const authorId=message.author_id||message.user_id||message.sender_id;
  const authorName=escapeHTML(message.username||'Member');
  const author=authorId?'<button type="button" class="chat-message-author" data-chat-profile="'+escapeHTML(authorId)+'">'+authorName+'</button>':authorName;
  return '<article class="message-bubble'+(own?' message-own':'')+'" data-chat-message-id="'+escapeHTML(message.id)+'" '+(actions||' tabindex="-1"')+'><div class="meta">'+compactMemberAvatarMarkup(message.avatar_url,authorId,message.username)+author+aiBotBadge(message)+' · '+escapeHTML(new Date(message.created_at).toLocaleString())+'</div>'+quote+
   (message.unsent_at?'<p class="hint message-unsent">Message unsent</p>' :message.image_path?'<div class="chat-image" data-chat-image="'+escapeHTML(message.id)+'"><button type="button" class="ghost small">Load '+(message.body==='Custom sticker'?'sticker':chatImageLabel(message.image_path))+'</button></div>':message.voice_path?'<button type="button" class="ghost small" data-play-voice="'+escapeHTML(message.id)+'">▶ Play voice clip</button>':chatStickerMarkup(message))+
   (!message.unsent_at?'<button type="button" class="ghost small" data-open-chat-reply>Reply</button> ':'')+
   (!message.unsent_at?'<button type="button" class="ghost small" data-open-message-options aria-haspopup="dialog" aria-label="Message options">⋯</button> ':'')+
   (canReact?'<button type="button" class="ghost small" data-open-message-reactions>React</button> <span data-message-reaction-counts="'+escapeHTML(message.id)+'">'+reactionCountMarkup(message.id)+'</span>':'')+'</article>';
 }).join('')||'<div class="empty chat-empty">No messages yet. Say hello to start the conversation.</div>';
 for(const [id,audio] of playing){
  const button=log.querySelector('[data-play-voice="'+CSS.escape(id)+'"]');
  if(button)button.replaceWith(audio);
  else releaseVoicePlayer(audio);
 }
 for(const [id,node] of images){
  const placeholder=log.querySelector('[data-chat-image="'+CSS.escape(id)+'"]');
  if(placeholder)placeholder.replaceWith(node);
  else releaseChatImage(node);
 }
 if(wiredOlderMessages.thread===state.activeThread&&wiredOlderMessages.more){
  const older=document.createElement('button');older.type='button';older.className='ghost small';older.id='wiredOlderMessagesButton';older.textContent='Load older messages';older.disabled=wiredOlderMessages.busy;older.onclick=loadWiredOlderMessages;log.prepend(older);
 }
 for(const [id,frame] of youtubePlayers){
  const button=log.querySelector('[data-chat-message-id="'+CSS.escape(id)+'"] [data-load-youtube]');
  if(button&&frame.dataset.wiredYoutubeId===button.closest('[data-wired-youtube]').dataset.wiredYoutube)button.replaceWith(frame);
 }
 bindChatProfiles(log);
 bindWiredYouTube(log);
 if(mode==='prepend')log.scrollTop=oldTop+log.scrollHeight-oldHeight;
 else if(atBottom||mode==='bottom')log.scrollTop=log.scrollHeight;
 else log.scrollTop=oldTop;
 log.dispatchEvent(new Event('chat-images-rendered'));
 if(reactionsEnabled)void refreshMessageReactions();
}
function markThreadMessageUnsent(id,at){
 for(const item of state.messages){
  if(String(item.id)===String(id)){item.body='';item.unsent_at=at;}
  if(String(item.reply?.id)===String(id))item.reply={id,unsent_at:at};
 }
 if(String(chatReplyTarget?.id)===String(id)){chatReplyTarget=null;renderChatReplyTarget();}
 renderThreadMessages();
}
async function unsendThreadMessage(id){
 const message=state.messages.find(item=>String(item.id)===String(id));
 const thread=state.activeThread;
 if(!thread||!message||!messageIsMine(message)||message.unsent_at)return;
 if(!await wiredDialog('Unsend this message for everyone in the chat?')||state.activeThread!==thread)return;
 try{
  const {error}=await sb.rpc('unsend_my_message',{p_thread_id:thread,p_message_id:id});
  if(error)throw error;
  if(state.activeThread===thread)markThreadMessageUnsent(id,new Date().toISOString());
 }catch(error){toast(errorText(error));}
}
async function chatImageReportPreview(path){
 const {data,error}=await sb.storage.from(CHAT_IMAGE_BUCKET).download(path);
 if(error||!data)throw error||new Error('Image unavailable.');
 const url=URL.createObjectURL(data);
 try{
  const image=new Image();
  image.src=url;
  await image.decode();
  const scale=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=canvas.getContext('2d');
  context.fillStyle='#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const preview=canvas.toDataURL('image/jpeg',0.8);
  return reportScreenshotPattern.test(preview)?preview:null;
 }finally{
  URL.revokeObjectURL(url);
 }
}
function openChatMessageFlag(message){
 const id=message.id;
 const subject=message.image_path?'Image':'Message';
 const dialog = openProfileReportDialog('Flag '+subject, `
   <form>
     ${flagReasonMarkup()}
     ${flagPrivacyMarkup()}
     ${message.image_path?'<p class="hint">An image preview will be included when available. You can also provide a screenshot.</p>':''}
     ${reportScreenshotField}<p role="status"></p>
     <button type="submit" class="primary">Send Report</button>
   </form>`);
 const form = dialog.querySelector('form');
 bindFlagForm(dialog);
 const button = form.querySelector('[type="submit"]');
 const status = form.querySelector('[role="status"]');
 const reporter = state.user?.id;
 form.onsubmit = async event => {
  event.preventDefault();
  if (button.disabled || !reporter || state.user?.id !== reporter) return;
  const reason = flagReasonValue(form);
  if(!reason){status.textContent='Choose a reason for your report.';return;}
  button.disabled = true;
  status.textContent = 'Sending report…';
  try {
   let screenshot_data=await readReportScreenshot(form);
   if(!dialog.open||state.user?.id!==reporter)return;
   if(!screenshot_data&&message.image_path){
    screenshot_data=await chatImageReportPreview(message.image_path).catch(()=>null);
   }
   if(!dialog.open||state.user?.id!==reporter)return;
   const {error} = await sb.from('member_profile_reports').insert({message_id:id, reason, screenshot_data});
   if (error) throw error;
   if (dialog.open) dialog.close();
   if (state.user?.id === reporter) toast(subject+' flagged for review.');
  } catch (error) {
   if (!dialog.open || state.user?.id !== reporter) return;
   status.textContent = error.code === '23505' ? 'You already flagged this '+subject.toLowerCase()+' for review.' : errorText(error);
   button.disabled = false;
  }
 };
}

function chatCopyableText(message){
 if(!message||message.unsent_at||message.image_path||message.voice_path)return '';
 const body=String(message.body||'');
 if(/^\[WIRED sticker: [a-z-]+\]$/.test(body)||body===WIRED_YOUTUBE_PARTY_INVITE||body===WIRED_SHARED_BROWSER_INVITE)return '';
 return body.trim()?body:'';
}
async function openChatBubblePicker(){
 const thread=state.activeThread,user=state.user?.id;
 if(!thread||!user||document.querySelector('[data-chat-bubble-picker]'))return;
 const current=()=>state.activeThread===thread&&state.user?.id===user;
 try{
  const {data:scope,error:scopeError}=await sb.from('threads').select('community_id').eq('id',thread).single();
  if(scopeError)throw scopeError;
  const cid=scope.community_id;
  const [inventory,selection]=await Promise.all([
   sb.rpc('my_store_inventory'),
   cid?sb.from('community_profile_cosmetics').select('purchase_id,item_id').eq('community_id',cid).eq('user_id',user).eq('slot','chat_bubble').maybeSingle():sb.from('profiles').select('equipped_chat_bubble_item_id').eq('id',user).single()
  ]);
  if(!current()||document.querySelector('[data-chat-bubble-picker]'))return;
  if(inventory.error||selection.error)throw inventory.error||selection.error;
  const purchases=(inventory.data||[]).filter(p=>chatBubbleStyles.some(style=>style.id===p.global_store_items?.id)&&!p.global_store_items?.retired);
  const equipped=cid?selection.data?.item_id:selection.data?.equipped_chat_bubble_item_id;
  const dialog=openProfileReportDialog('Switch Chat Bubble','<p class="hint">'+(cid?'Applies only to this community.':'Applies to all global chats.')+'</p><div class="wired-aesthetic-grid"><button type="button" class="wired-aesthetic-tile" data-bubble-choice="" aria-pressed="'+String(!equipped)+'"><span class="wired-bubble-sample">Hello!</span><strong>Default</strong></button>'+purchases.map(p=>{const item=p.global_store_items,style=chatBubbleStyles.find(x=>x.id===item.id);return '<button type="button" class="wired-aesthetic-tile" data-bubble-choice="'+escapeHTML(p.id)+'" aria-pressed="'+String(item.id===equipped)+'"><span class="wired-bubble-sample profile-chat-text '+style.family+'-chat-text">Hello!</span><strong>'+escapeHTML(item.name)+'</strong><small>'+(item.id===equipped?'Equipped':'')+'</small></button>';}).join('')+'</div>'+(!purchases.length?'<p class="hint">You do not own any chat bubble cosmetics yet. Visit the Store to browse.</p>':'')+'<p role="status" aria-live="polite"></p>');
  dialog.dataset.chatBubblePicker='';
  const status=dialog.querySelector('[role="status"]');
  const controls=dialog.querySelectorAll('button');
  let saving=false;
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  dialog.querySelector('[data-profile-report-close]').onclick=()=>{if(!saving)dialog.close();};
  for(const button of dialog.querySelectorAll('[data-bubble-choice]'))button.onclick=async()=>{
   if(saving||!current())return;
   const purchase=purchases.find(p=>String(p.id)===button.dataset.bubbleChoice);
   const next=purchase?.global_store_items?.id||null;
   if(next===(equipped||null)){dialog.close();return;}
   saving=true;controls.forEach(b=>b.disabled=true);status.textContent='Saving…';
   try{
    if(cid){
     if(next){
      const {error:profileError}=await sb.from('community_profiles').upsert({community_id:cid,user_id:user,nickname:(state.profile?.username||'Member').slice(0,40)},{onConflict:'community_id,user_id',ignoreDuplicates:true});
      if(profileError)throw profileError;
      if(!current())throw new Error('Chat changed. Reopen the picker.');
      const {error}=await sb.from('community_profile_cosmetics').upsert({community_id:cid,user_id:user,slot:'chat_bubble',purchase_id:purchase.id},{onConflict:'community_id,user_id,slot'});
      if(error)throw error;
     }else{
      const {error}=await sb.from('community_profile_cosmetics').delete().eq('community_id',cid).eq('user_id',user).eq('slot','chat_bubble');if(error)throw error;
     }
    }else{
     const {error}=await sb.rpc('set_my_profile_cosmetic',{p_item_id:next||equipped,p_equip:Boolean(next)});if(error)throw error;
     if(state.user?.id===user&&state.profile)state.profile.equipped_chat_bubble_item_id=next;
    }
    if(current()){
     for(const m of state.messages)if(messageIsMine(m))m.chatBubbleItemId=next;
     renderThreadMessages();
     toast(cid?'Community chat bubble updated.':'Global chat bubble updated.');
    }
    if(dialog.open)dialog.close();
   }catch(error){status.textContent=errorText(error);}
   finally{saving=false;controls.forEach(b=>b.disabled=false);}
  };
 }catch(error){toast(errorText(error));}
}
function openMessageActions(bubble){
 const id=bubble?.dataset.messageActions,thread=state.activeThread,user=state.user?.id;
 const message=state.messages.find(item=>String(item.id)===id);
 if(!bubble?.isConnected||!message||message.unsent_at||$('messageActions'))return;
 const canReact=messageReactionsEnabled(),own=messageIsMine(message);
 const selected=new Set((messageReactionCounts.get(id)||[]).filter(row=>row.mine).map(row=>row.reaction));
 const dialog=document.createElement('dialog');
 dialog.id='messageActions';
 dialog.className='wired-message-actions';
 dialog.setAttribute('aria-labelledby','messageActionsTitle');
 dialog.innerHTML='<h2 id="messageActionsTitle">Message actions</h2><p class="wired-message-action-preview">'+escapeHTML(chatReplyLabel(message))+'</p><form method="dialog">'+
  (canReact?'<div class="wired-quick-reactions" role="group" aria-label="Quick reactions">'+Object.entries(MESSAGE_REACTIONS).map(([reaction,emoji])=>
   '<button type="submit" class="ghost" value="react:'+reaction+'" aria-label="'+reaction+'" title="'+reaction+'" aria-pressed="'+selected.has(reaction)+'">'+emoji+'</button>').join('')+'</div>':'')+
  '<div class="wired-message-action-list">'+
  ($('messageBody')?'<button type="submit" class="ghost" value="reply">Reply</button>':'')+
  (chatCopyableText(message)?'<button type="button" class="ghost" data-copy-chat-text>Copy message</button>':'')+
  (own&&!message.voice_path&&!message.image_path?'<button class="ghost" value="edit">Edit message</button>':'')+
  (own?'<button class="ghost" value="bubble">Switch Chat Bubble</button>':'')+
  (own?'<button class="ghost" value="unsend">Unsend</button>':'<button class="ghost" value="flag">Flag '+(message.image_path?'Image':'Message')+'</button>')+
  '<button class="ghost" value="cancel" autofocus>Cancel</button></div></form>';
 const current=()=>state.activeThread===thread&&state.user?.id===user;
 dialog.querySelector('[data-copy-chat-text]')?.addEventListener('click',async event=>{
  if(!current())return;
  const value=chatCopyableText(state.messages.find(item=>String(item.id)===id));
  if(!value)return;
  const button=event.currentTarget;button.disabled=true;
  try{
   await navigator.clipboard.writeText(value);
   if(current()&&dialog.open){toast('Message copied.');dialog.close('cancel');}
  }catch{
   if(!current()||!dialog.open)return;
   let field=dialog.querySelector('[data-manual-copy]');
   if(!field){
    field=document.createElement('textarea');field.readOnly=true;field.rows=3;field.dataset.manualCopy='';
    field.setAttribute('aria-label','Select and copy message text');button.after(field);
   }
   field.value=value;field.focus();field.select();
   toast('Select and copy the message.');
  }finally{button.disabled=false;}
 });
 document.body.append(dialog);
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 dialog.addEventListener('close',()=>{
  const action=dialog.returnValue;
  dialog.remove();
  if(bubble.isConnected)bubble.focus({preventScroll:true});
  if(!current())return;
  const item=state.messages.find(message=>String(message.id)===id);
  if(action==='reply'&&item&&!item.unsent_at&&$('messageBody')){
   chatReplyTarget=item;
   renderChatReplyTarget();
   $('messageBody').focus();
  }
  if(action.startsWith('react:')&&item&&!item.unsent_at){
   const reaction=action.slice(6);
   void setMessageReaction(id,reaction,selected.has(reaction));
  }
  if(action==='edit'&&item&&!item.unsent_at&&messageIsMine(item)&&!item.voice_path&&!item.image_path)void editAuthoredText('message',id,item.body);
  if(action==='bubble'&&item&&!item.unsent_at&&messageIsMine(item))void openChatBubblePicker();
  if(action==='unsend')void unsendThreadMessage(id);
  if(action==='flag'&&item&&!item.unsent_at&&!messageIsMine(item))openChatMessageFlag(item);
 },{once:true});
 dialog.showModal();
}
function attachMessageActions(log){
 attachHoldActions(log,'[data-message-actions]',openMessageActions,true);
 log.addEventListener('click',event=>{
  const quote=event.target.closest('[data-jump-chat-reply]');
  if(quote){void jumpToChatReply(log,quote.dataset.jumpChatReply);return;}
  const replyButton=event.target.closest('[data-open-chat-reply]');
  if(replyButton){
   const id=replyButton.closest('[data-chat-message-id]').dataset.chatMessageId;
   const original=state.messages.find(item=>String(item.id)===id);
   if(original&&!original.unsent_at&&$('messageBody')){
    chatReplyTarget=original;
    renderChatReplyTarget();
    $('messageBody').focus();
   }
   return;
  }
  const picker=event.target.closest('[data-open-message-reactions], [data-open-message-options]');
  if(picker){openMessageActions(picker.closest('[data-message-actions]'));return;}
  const button=event.target.closest('[data-message-reaction]');
  if(button)void setMessageReaction(button.closest('[data-message-reaction-counts]').dataset.messageReactionCounts,
   button.dataset.messageReaction,button.getAttribute('aria-pressed')==='true');
 });
}
function attachHoldActions(scope,selector,open,ignoreControls=false){
 const target=event=>ignoreControls&&event.target.closest("button,a,input,textarea,select,label")?null:event.target.closest(selector);
 let press=null;
 const cancel=()=>{
  if(press)clearTimeout(press.timer);
  press=null;
 };
 scope.addEventListener('pointerdown',event=>{
  cancel();
  if(!event.isPrimary||event.button!==0)return;
  const bubble=target(event);
  if(!bubble)return;
  press={id:event.pointerId,x:event.clientX,y:event.clientY,timer:setTimeout(()=>{
   cancel();
   if(ignoreControls)window.getSelection()?.removeAllRanges();
   open(bubble);
  },500)};
 });
 scope.addEventListener('pointermove',event=>{
  if(press&&event.pointerId===press.id&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)cancel();
 });
 for(const name of ['pointerup','pointercancel','pointerleave','scroll','dragstart'])scope.addEventListener(name,cancel);
 scope.addEventListener('contextmenu',event=>{
  const bubble=target(event);
  if(!bubble)return;
  event.preventDefault();
  cancel();
  open(bubble);
 });
 scope.addEventListener('keydown',event=>{
  const bubble=target(event);
  if(!bubble||!['Enter',' ','ContextMenu'].includes(event.key)&&!(event.shiftKey&&event.key==='F10'))return;
  event.preventDefault();
  cancel();
  open(bubble);
 });
}
const VOICE_BUCKET='chat-voice-clips';
const VOICE_FORMATS={
 'audio/webm':'webm','audio/ogg':'ogg','audio/mp4':'m4a'
};
const VOICE_LIMIT=5*1024*1024;
function releaseVoicePlayer(audio){
 audio.pause();
 URL.revokeObjectURL(audio.src);
 audio.removeAttribute('src');
}
async function playVoiceClip(button,log,thread){
 const id=button.dataset.playVoice;
 const message=state.messages.find(item=>String(item.id)===id);
 if(!message?.voice_path||message.unsent_at||state.activeThread!==thread)return;
 button.disabled=true;
 button.textContent='Loading voice clip…';
 try{
  const {data,error}=await sb.storage.from(VOICE_BUCKET).download(message.voice_path);
  if(error)throw error;
  if(!log.isConnected||state.activeThread!==thread||
    !state.messages.some(item=>String(item.id)===id&&!item.unsent_at))return;
  const target=log.querySelector('[data-play-voice="'+CSS.escape(id)+'"]');
  if(!target)return;
  const audio=document.createElement('audio');
  audio.controls=true;
  audio.preload='metadata';
  audio.setAttribute('aria-label','Voice clip');
  audio.dataset.voiceMessage=id;
  const extension=message.voice_path.split('.').pop().toLowerCase();
  const mime=Object.keys(VOICE_FORMATS).find(type=>VOICE_FORMATS[type]===extension);
  audio.src=URL.createObjectURL(mime?new Blob([data],{type:mime}):data);
  if(navigator.audioSession){try{navigator.audioSession.type='playback';}catch(e){}}
  audio.muted=false;audio.volume=1;
  applyWiredAppAudio(audio);
  audio.addEventListener('error',()=>{toast('This voice clip could not be decoded. Try recording a new clip.');},{once:true});
  target.replaceWith(audio);
  try{await audio.play();}catch(err){toast(err.name==='NotAllowedError'?'Tap play on the audio player to listen.':'Voice playback failed. Tap play to retry.');}
 }catch(error){
  if(button.isConnected){button.disabled=false;button.textContent='▶ Play voice clip';toast(errorText(error));}
 }
}
function attachVoiceRecorder(panel,log,thread){
 const record=panel.querySelector('[data-record-voice]');
 const status=panel.querySelector('[data-voice-status]');
 const preview=panel.querySelector('[data-voice-preview]');
 const player=preview.querySelector('audio');
 player.addEventListener('error',()=>{status.textContent='Audio preview could not be played. Discard and record again.';});
 const send=preview.querySelector('[data-send-voice]');
 const discard=preview.querySelector('[data-discard-voice]');
 const user=state.user?.id;
 const connected=()=>panel.isConnected&&state.activeThread===thread&&state.user?.id===user;
 let recorder=null,stream=null,timeout=null,draft=null;
 const releaseMic=()=>{
  clearTimeout(timeout);
  stream?.getTracks().forEach(track=>track.stop());
  stream=null;
 };
 const clearDraft=()=>{
  if(draft)URL.revokeObjectURL(draft.preview);
  player.pause();
  player.removeAttribute('src');
  draft=null;
  preview.hidden=true;
 };
 const observer=new MutationObserver(()=>{
  if(panel.isConnected)return;
  observer.disconnect();
  if(recorder?.state==='recording')recorder.stop();
  releaseMic();
  clearDraft();
  log.querySelectorAll('audio[data-voice-message]').forEach(releaseVoicePlayer);
 });
 observer.observe($('view'),{childList:true});
 log.addEventListener('click',event=>{
  const button=event.target.closest('[data-play-voice]');
  if(button&&!button.disabled)void playVoiceClip(button,log,thread);
 });
 if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
  record.disabled=true;
  status.textContent='Voice recording is unavailable in this browser.';
 }
 record.addEventListener('click',async()=>{
  if(recorder?.state==='recording'){
   record.disabled=true;
   recorder.stop();
   return;
  }
  record.disabled=true;
  status.textContent='Allow microphone access to record.';
  try{
   player.pause();
   if(navigator.audioSession){try{navigator.audioSession.type='play-and-record';}catch(e){}}
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!stream.getAudioTracks().some(track=>track.enabled&&track.readyState==='live'))throw new Error('No active microphone track');
   if(!connected()){releaseMic();return;}
   const preferred=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus'].find(type=>MediaRecorder.isTypeSupported(type));
   recorder=new MediaRecorder(stream,preferred?{mimeType:preferred}:undefined);
   const chunks=[];
   let failed=false;
   recorder.addEventListener('dataavailable',event=>{if(event.data.size)chunks.push(event.data);});
   recorder.addEventListener('error',()=>{
    failed=true;releaseMic();
    if(connected()){record.textContent='Record voice clip';record.disabled=false;status.textContent='Recording failed. Try again.';}
   },{once:true});
   recorder.addEventListener('stop',()=>{
    const recordedMime=recorder?.mimeType;
    releaseMic();
    recorder=null;
    if(!connected()||failed)return;
    const mime=(chunks[0]?.type||recordedMime||preferred||'').split(';')[0].toLowerCase();
    const extension=VOICE_FORMATS[mime];
    const clip=new Blob(chunks,{type:mime});
    record.textContent='Record voice clip';
    if(!extension||!clip.size||clip.size>VOICE_LIMIT){
     record.disabled=false;
     status.textContent='This recording could not be used. Try a shorter clip.';
     return;
    }
    draft={clip,preview:URL.createObjectURL(clip),path:thread+'/'+user+'/'+crypto.randomUUID()+'.'+extension,uploaded:false};
    player.muted=false;player.volume=1;
    player.src=draft.preview;player.load();
    if(navigator.audioSession){try{navigator.audioSession.type='playback';}catch(e){}}
    preview.hidden=false;
    record.disabled=false;
    status.textContent='Preview your voice clip before sending.';
   },{once:true});
   recorder.start();
   record.textContent='Stop recording';
   record.disabled=false;
   status.textContent='Recording · up to 60 seconds';
   timeout=setTimeout(()=>{
    if(recorder?.state==='recording'){record.disabled=true;recorder.stop();}
   },60000);
  }catch(error){
   releaseMic();
   if(connected()){
    record.disabled=false;
    status.textContent=error.name==='NotAllowedError'?'Microphone access was denied.':'Could not start recording.';
   }
  }
 });
 discard.addEventListener('click',()=>{
  clearDraft();
  status.textContent='';
  record.disabled=false;
 });
 send.addEventListener('click',async()=>{
  if(!draft||send.disabled||!connected()||chatSlowModePreventsSend(thread))return;
  const clip=draft;
  send.disabled=discard.disabled=true;
  status.textContent='Sending voice clip…';
  try{
   if(!clip.uploaded){
    const {error}=await sb.storage.from(VOICE_BUCKET).upload(clip.path,clip.clip,{contentType:clip.clip.type,upsert:false});
    if(error)throw error;
    clip.uploaded=true;
   }
   if(!connected())return;
   const {data,error}=await sb.rpc('send_my_voice_clip',{p_thread_id:thread,p_path:clip.path});
   if(error)throw error;
   const sent=Array.isArray(data)?data[0]:data;
   if(!sent?.id)throw new Error('Could not confirm the voice clip was sent.');
   if(connected()){
    mergeThreadMessages([{...sent,username:state.profile?.username||'Member'}]);
    chatSlowModeMessageSent(thread);
    clearDraft();
    renderThreadMessages();
    status.textContent='Voice clip sent.';
    record.disabled=false;
   }
  }catch(error){
   if(connected()){status.textContent='Could not send voice clip. '+errorText(error);send.focus();}
  }finally{send.disabled=discard.disabled=false;void refreshChatSlowMode(thread);}
 });
}
const CHAT_IMAGE_BUCKET='chat-images';
const CHAT_IMAGE_TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
const CHAT_IMAGE_LIMIT=10*1024*1024;

function chatImageLabel(path){
 return path.endsWith('.gif')?'GIF':'photo';
}
function releaseChatImage(node){
 const image=node.querySelector('img');
 if(image)URL.revokeObjectURL(image.src);
}
function attachChatImages(panel,log,thread){
 const pick=panel.querySelector('[data-pick-chat-image]');
 const input=panel.querySelector('input');
 const status=panel.querySelector('[role="status"]');
 const preview=panel.querySelector('[data-chat-image-preview]');
 const image=preview.querySelector('img');
 const send=preview.querySelector('[data-send-chat-image]');
 const discard=preview.querySelector('[data-discard-chat-image]');
 const user=state.user?.id;
 const connected=()=>panel.isConnected&&state.activeThread===thread&&state.user?.id===user;
 let draft=null;
 const clearDraft=()=>{
  if(draft)URL.revokeObjectURL(image.src);
  image.removeAttribute('src');
  draft=null;
  preview.hidden=true;
 };
 const queue=new Set();
 let activeDownloads=0;
 function enqueue(node,priority=false){
  if(!connected()||!node.isConnected)return;
  if(priority){queue.delete(node);const rest=[...queue];queue.clear();queue.add(node);rest.forEach(item=>queue.add(item));}
  else queue.add(node);
  drain();
 }
 function drain(){
  while(connected()&&activeDownloads<3&&queue.size){
   const node=queue.values().next().value;queue.delete(node);
   if(!node.isConnected)continue;
   activeDownloads++;
   void load(node).finally(()=>{activeDownloads--;drain();});
  }
 }
 const load=async node=>{
  const button=node.querySelector('button');
  const message=state.messages.find(item=>String(item.id)===node.dataset.chatImage);
  if(!connected()||!node.isConnected||!button||button.disabled||!message?.image_path||message.unsent_at)return;
  const sticker=message.body==='Custom sticker';
  const label=sticker?'sticker':chatImageLabel(message.image_path);
  button.dataset.attempted='true';
  button.disabled=true;
  button.textContent='Loading '+label+'…';
  try{
   const {data,error}=await sb.storage.from(CHAT_IMAGE_BUCKET).download(message.image_path);
   if(error)throw error;
   if(!connected()||!node.isConnected)return;
   const received=document.createElement('img');
   received.decoding='async';
   received.alt=sticker?'Custom sticker':label==='GIF'?'Animated GIF':'Photo attachment';
   if(sticker){received.style.maxWidth='144px';received.style.maxHeight='144px';received.style.objectFit='contain';}
   received.addEventListener('error',()=>{
    URL.revokeObjectURL(received.src);
    if(received.isConnected){
     button.disabled=false;
     button.textContent='Retry '+label;
     received.replaceWith(button);
    }
   },{once:true});
   const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<80;
   received.addEventListener('load',()=>{
    if(nearBottom&&received.isConnected&&log.scrollHeight-log.scrollTop-log.clientHeight<received.offsetHeight+80)log.scrollTop=log.scrollHeight;
   },{once:true});
   received.src=URL.createObjectURL(data);
   button.replaceWith(received);
  }catch(error){
   button.disabled=false;
   button.textContent='Retry '+label;
  }
 };
 const visible=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting){visible.unobserve(entry.target);enqueue(entry.target);}
  }
 },{root:log});
 log.addEventListener('chat-images-rendered',()=>{
  visible.disconnect();
  log.querySelectorAll('[data-chat-image] button:not(:disabled)').forEach(button=>{
   if(!button.dataset.attempted)visible.observe(button.parentElement);
  });
 });
 log.addEventListener('click',event=>{
  const node=event.target.closest('[data-chat-image] button')?.parentElement;
  if(node)enqueue(node,true);
 });
 const observer=new MutationObserver(()=>{
  if(panel.isConnected)return;
  observer.disconnect();
  visible.disconnect();
  queue.clear();
  clearDraft();
  log.querySelectorAll('[data-chat-image]').forEach(releaseChatImage);
 });
 observer.observe($('view'),{childList:true});
 pick.addEventListener('click',()=>input.click());
 input.addEventListener('change',()=>{
  const file=input.files[0];
  input.value='';
  if(!file)return;
  const extension=CHAT_IMAGE_TYPES[file.type];
  if(!extension||!file.size||file.size>CHAT_IMAGE_LIMIT){
   status.textContent='Choose a JPG, PNG, WebP, or GIF up to 10 MB.';
   return;
  }
  clearDraft();
  draft={file,path:thread+'/'+user+'/'+crypto.randomUUID()+'.'+extension,uploaded:false};
  image.src=URL.createObjectURL(file);
  preview.hidden=false;
  status.textContent='Preview your '+chatImageLabel(draft.path)+' before sending.';
 });
 discard.addEventListener('click',()=>{clearDraft();status.textContent='';pick.focus();});
 send.addEventListener('click',async()=>{
  if(!draft||!connected()||send.disabled||chatSlowModePreventsSend(thread))return;
  const attachment=draft;
  const label=chatImageLabel(attachment.path);
  pick.disabled=send.disabled=discard.disabled=true;
  status.textContent='Sending '+label+'…';
  try{
   if(!attachment.uploaded){
    const {error}=await sb.storage.from(CHAT_IMAGE_BUCKET).upload(attachment.path,attachment.file,{contentType:attachment.file.type});
    if(error)throw error;
    attachment.uploaded=true;
   }
   const {data,error}=await sb.rpc('send_my_chat_image',{p_thread_id:thread,p_path:attachment.path});
   if(error)throw error;
   const sent=Array.isArray(data)?data[0]:data;
   if(!sent?.id)throw new Error('Could not confirm the attachment was sent.');
   if(connected()){
    mergeThreadMessages([{...sent,username:state.profile?.username||'Member'}]);
    chatSlowModeMessageSent(thread);
    clearDraft();
    renderThreadMessages();
    status.textContent=label==='GIF'?'GIF sent.':'Photo sent.';
    pick.disabled=false;
    pick.focus();
   }
  }catch(error){
   if(connected())status.textContent='Could not send '+label+'. '+errorText(error);
  }finally{pick.disabled=send.disabled=discard.disabled=false;void refreshChatSlowMode(thread);}
 });
}
function updateChatRejoinButton(){
 const button=$("invitePeerBtn");
 if(!button)return;
 const thread=state.threads.find(t=>t.id===state.activeThread),peer=thread?.rejoinPeer;
 button.hidden=!peer;
 if(!peer){delete button.dataset.peerId;return;}
 if(button.dataset.peerId===peer.id)return;
 button.dataset.peerId=peer.id;
 button.disabled=false;
 button.textContent="Invite "+peer.username+" to chat";
 button.onclick=async()=>{
  button.disabled=true;
  try{
   const result=await api("/threads/"+encodeURIComponent(thread.id)+"/invite","POST",{user_id:peer.id});
   toast(result.pending?"Chat request already pending.":"Invitation sent. They can rejoin after accepting.");
  }catch(error){
   toast(errorText(error));
  }finally{button.disabled=false;}
 };
}
function updateChatKeyboard(){
 const viewport=window.visualViewport;
 const chat=$('view')?.querySelector('.community-chat-window, .chat-window[data-watch-chat-view], .chat-window:has(#wiredWatchParty[data-browser-compact]), .chat-window.chat-keyboard-open');
 if(!viewport||!chat)return;
 const keyboardOpen=document.activeElement===$('messageBody')&&viewport.width<=600&&
  window.innerHeight-viewport.height>100&&Math.abs(viewport.scale-1)<0.05;
 if(keyboardOpen){
  chat.style.setProperty('--chat-viewport-top',viewport.offsetTop+'px');
  chat.style.setProperty('--chat-viewport-height',viewport.height+'px');
 }
 const wasOpen=chat.classList.contains('chat-keyboard-open');
 chat.classList.toggle('chat-keyboard-open',keyboardOpen);
 if(keyboardOpen&&!wasOpen){
  const log=$('chatLog');
  if(log)log.scrollTop=log.scrollHeight;
 }
}
window.visualViewport?.addEventListener('resize',updateChatKeyboard);
window.visualViewport?.addEventListener('scroll',updateChatKeyboard);
document.addEventListener('focusin',event=>{
 if(event.target.id==='messageBody')updateChatKeyboard();
});
document.addEventListener('focusout',event=>{
 if(event.target.id==='messageBody')requestAnimationFrame(updateChatKeyboard);
});

function chatDraftKey(user,thread){return 'wired:chat-draft:'+user+':'+thread;}
function readChatDraft(key){try{return localStorage.getItem(key)||'';}catch{return '';}}
function writeChatDraft(key,value){try{if(value.trim())localStorage.setItem(key,value);else localStorage.removeItem(key);}catch(error){console.warn('Chat draft storage unavailable',error);}}
function bindChatDraft(input,user,thread){
 if(!input||!user||!thread)return;
 const key=chatDraftKey(user,thread);
 input.value=readChatDraft(key);
 input.addEventListener('input',()=>writeChatDraft(key,input.value));
}
function openCommunitySlowMode(community){
 const userId=state.user?.id;
 if(!userId)return;
 const dialog=openProfileReportDialog("Community Slow Mode",`<form class="settings-form">
  <p class="hint">Sets how often each member can send a message in each of this community’s chats.</p>
  <label class="field">Time between messages<select name="interval">
   <option value="0">Off</option><option value="5">5 seconds</option>
   <option value="10">10 seconds</option><option value="30">30 seconds</option>
  </select></label>
  <label class="field">Duration<select name="duration">
   <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option>
  </select></label>
  <button class="primary" type="submit" disabled>Save slow mode</button><p class="hint" role="status">Loading…</p>
 </form>`);
 const form=dialog.querySelector("form");
 const {interval,duration}=form.elements;
 const submit=form.querySelector('[type="submit"]');
 const status=form.querySelector('[role="status"]');
 const current=()=>dialog.open&&state.user?.id===userId&&state.activeCommunity?.id===community.id;
 const paint=data=>{
  interval.value=String(data.interval_seconds);
  duration.disabled=!data.interval_seconds;
  status.textContent=data.interval_seconds?"Active until "+new Date(data.expires_at).toLocaleTimeString():"Slow mode is off.";
 };
 interval.onchange=()=>{duration.disabled=interval.value==="0";};
 void (async()=>{
  try{
   const {data,error}=await sb.rpc("community_slow_mode_status",{p_community:community.id},{get:true});
   if(error)throw error;
   if(!current())return;
   paint(data);
   submit.disabled=false;
  }catch(error){if(current())status.textContent=errorText(error);}
 })();
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!current()||submit.disabled)return;
  submit.disabled=interval.disabled=true;
  const selected=Number(interval.value);
  const minutes=Number(duration.value);
  duration.disabled=true;
  try{
   const {data,error}=await sb.rpc("set_community_slow_mode",{p_community:community.id,p_interval_seconds:selected,p_minutes:minutes});
   if(error)throw error;
   if(current())paint(data);
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{
   if(current()){
    submit.disabled=interval.disabled=false;
    duration.disabled=interval.value==="0";
   }
  }
 };
}

function activeChatSlowMode(thread){
 const status=$("chatSlowMode");
 return status?.slowMode?.thread===thread&&status.slowMode.userId===state.user?.id?status:null;
}

function paintChatSlowMode(status){
 const data=status.slowMode;
 const now=performance.now();
 const remaining=Math.ceil((Math.min(data.readyAt,data.expiresAt)-now)/1000);
 const active=data.interval>0&&data.expiresAt>now;
 const message=!active?"":remaining>0
  ?"Slow mode · You can send again in "+remaining+"s"
  :"Slow mode · "+data.interval+"s between messages · Ready";
 if(status.textContent!==message)status.textContent=message;
 status.hidden=!active;
}

async function refreshChatSlowMode(thread){
 const status=activeChatSlowMode(thread);
 if(!status)return;
 const mode=status.slowMode;
 const request=++mode.request;
 try{
  const {data,error}=await sb.rpc("chat_slow_mode_status",{p_thread:thread},{get:true});
  if(error)throw error;
  if(activeChatSlowMode(thread)!==status||request!==mode.request)return;
  const now=performance.now();
  mode.interval=Number(data.interval_seconds);
  mode.expiresAt=now+Number(data.active_seconds)*1000;
  mode.readyAt=now+Number(data.remaining_seconds)*1000;
  paintChatSlowMode(status);
 }catch(error){console.warn("Chat slow mode status unavailable",error);}
}

function mountChatSlowMode(view,thread){
 const status=view.querySelector("#chatSlowMode");
 if(!status||!thread?.community_id||!state.user)return;
 status.slowMode={thread:thread.id,userId:state.user.id,request:0,interval:0,expiresAt:0,readyAt:0};
 void refreshChatSlowMode(thread.id);
}

function chatSlowModePreventsSend(thread){
 const mode=activeChatSlowMode(thread)?.slowMode;
 if(!mode?.interval)return false;
 const remaining=Math.ceil((Math.min(mode.readyAt,mode.expiresAt)-performance.now())/1000);
 if(remaining<=0)return false;
 toast("Slow mode is on. Try again in "+remaining+" seconds.");
 return true;
}

function chatSlowModeMessageSent(thread){
 const status=activeChatSlowMode(thread);
 if(!status)return;
 const mode=status.slowMode;
 if(mode.interval)mode.readyAt=performance.now()+mode.interval*1000;
 paintChatSlowMode(status);
}

window.setInterval(()=>{
 const status=activeChatSlowMode(state.activeThread);
 if(status)paintChatSlowMode(status);
},1000);
window.setInterval(()=>{
 if(!document.hidden)void refreshChatSlowMode(state.activeThread);
},10000);

const CHAT_ROOM_ART_BUCKET='chat-room-art';
async function mountChatRoomAppearance(windowElement,thread){
 if(!windowElement||!thread||!['community','group'].includes(thread.kind))return;
 const viewer=state.user?.id;
 const current=()=>windowElement.isConnected&&state.activeThread===thread.id&&state.user?.id===viewer;
 let appearance,images={};

 async function refresh(){
  const {data,error}=await sb.from('chat_room_appearance').select('description,cover_path,background_path').eq('thread_id',thread.id).maybeSingle();
  if(error)throw error;
  if(!current())return;
  const resolved=await resolveRoomArt([data?.cover_path,data?.background_path]);
  if(!current())return;
  appearance=data;
  images=resolved;
  const banner=windowElement.querySelector('[data-room-cover]');
  const summary=windowElement.querySelector('[data-room-description]');
  const log=windowElement.querySelector('#chatLog');
  if(images[data?.cover_path])banner.src=images[data.cover_path];
  else banner.removeAttribute('src');
  banner.hidden=!images[data?.cover_path];
  const description=data?data.description:thread.public_chat_description;
  summary.textContent=description||'';
  summary.hidden=!description;
  summary.closest('.chat-room-info').hidden=banner.hidden&&summary.hidden;
  if(images[data?.background_path]){
   log.style.setProperty('--room-artwork','url('+JSON.stringify(images[data.background_path])+')');
   log.classList.add('has-room-artwork');
  }else{
   log.style.removeProperty('--room-artwork');
   log.classList.remove('has-room-artwork');
  }
 }
 try{
  const [access]=await Promise.all([sb.rpc('can_manage_chat_room_appearance',{p_thread_id:thread.id}),refresh()]);
  if(!current()||access.error||access.data!==true)return;
  const menu=wiredChatMediaMenu();
  if(!menu)return;
  const button=document.createElement('button');
  button.type='button';button.className='ghost small';button.textContent='Room Appearance';
  button.onclick=()=>openChatRoomAppearanceEditor(thread,appearance,images,current,refresh);
  menu.append(button);
  if(thread.room_name){
   const manage=document.createElement('button');
   manage.type='button';manage.className='ghost small';manage.textContent='Manage chat room';
   manage.onclick=()=>openMemberChatRoomListing(thread,current);
   menu.append(manage);
  }
 }catch(error){if(current())console.warn('Could not load room appearance',error);}
}

function openChatRoomAppearanceEditor(thread,appearance,images,current,refresh){
 if(!current())return;
 const fields=[['cover','Banner cover'],['background','Chat background']];
 const startingDescription=(appearance?appearance.description:thread.public_chat_description)||'';
 const dialog=openProfileReportDialog('Room Appearance',
  '<form><label class="field">Room description<textarea name="description" maxlength="300" rows="3">'+escapeHTML(startingDescription)+'</textarea></label>'+
  fields.map(([key,label])=>{
   const url=images[appearance?.[key+'_path']];
   return '<label class="field">'+label+'<input type="file" name="'+key+'" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
    (url?'<figure class="community-artwork-preview"><figcaption>Current '+label.toLowerCase()+'</figcaption><img src="'+escapeHTML(url)+'" alt=""></figure><label><input type="checkbox" name="remove_'+key+'"> Remove current '+label.toLowerCase()+'</label>':'')+
    communityArtworkPreviewMarkup(key);
  }).join('')+'<p class="hint">JPG, PNG, WebP, or GIF up to 10 MB.</p><p role="status"></p><button type="submit" class="primary">Save appearance</button></form>');
 const form=dialog.querySelector('form'),button=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
 const uploaded=new WeakMap();
 const viewer=state.user.id;
 for(const [key] of fields){
  const input=form.elements[key],remove=form.elements['remove_'+key];
  const update=bindCommunityArtworkPreview(input,dialog.querySelector('#communityArtworkPreview-'+key));
  if(remove){
   input.addEventListener('change',()=>{if(input.files[0])remove.checked=false;});
   remove.onchange=()=>{if(remove.checked)input.value='';update();};
  }
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!current()||button.disabled)return;
  button.disabled=true;
  status.textContent='Saving appearance…';
  try{
   const description=form.elements.description.value.trim();
   const request={p_thread_id:thread.id,p_description:description===startingDescription&&appearance?null:description};
   const choices=fields.map(([key])=>[key,form.elements[key].files[0],form.elements['remove_'+key]?.checked]);
   for(const [key,file,remove] of choices){
    let path=null;
    if(file){
     const extension=communityImageExtension(file);
     path=uploaded.get(file);
     if(!path){
      path=thread.id+'/'+viewer+'/'+crypto.randomUUID()+'.'+extension;
      const {error}=await sb.storage.from(CHAT_ROOM_ART_BUCKET).upload(path,file,{contentType:file.type});
      if(error)throw error;
      uploaded.set(file,path);
     }
    }
    request['p_'+key+'_path']=path;
    request['p_change_'+key]=Boolean(file||remove);
   }
   if(!current()||!dialog.open)return;
   const {error}=await sb.rpc('set_chat_room_appearance',request);
   if(error)throw error;
   dialog.close();
   if(current()){
    toast('Room appearance saved.');
    await refresh();
   }
  }catch(error){
   if(dialog.open)status.textContent=errorText(error);
   else if(current())toast('Saved. Reopen the chat to refresh its appearance.');
  }finally{button.disabled=false;}
 };
}

function mountChatComposerShortcuts(view){
 const form=view.querySelector('#messageForm'),attachments=view.querySelector('.chat-attachments');
 const stickers=view.querySelector('#chatStickerPicker'),voice=view.querySelector('[data-record-voice]');
 if(!form||!attachments||!stickers||!voice||form.querySelector('[data-chat-shortcut]'))return;
 attachments.id='chatAttachmentPanel';
 const icons={
  attachments:'<path d="M12 5v14M5 12h14"/>',
  stickers:'<circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M9 9h.01M15 9h.01"/>',
  voice:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6"/>',
  send:'<path d="m4 4 17 8-17 8 4-8-4-8ZM8 12h13"/>'
 };
 const svg=key=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[key]+'</svg>';
 const button=(key,label,controls)=>{
  const el=document.createElement('button');
  el.type='button';el.className='wired-chat-shortcut';el.dataset.chatShortcut=key;
  el.setAttribute('aria-label',label);el.title=label;el.setAttribute('aria-controls',controls);
  el.innerHTML=svg(key);
  return el;
 };
 const add=button('attachments','Attachments','chatAttachmentPanel');
 const sticker=button('stickers','Stickers','chatStickerPicker');
 voice.id='chatRecordVoice';
 const mic=button('voice','Voice clips','chatVoiceTools');
 const send=form.querySelector('button[type="submit"]');
 if(!send)return;
 send.classList.add('wired-chat-send');
 send.innerHTML=svg('send');
 send.title='Send message';
 form.prepend(add,sticker,mic);
 const paint=()=>{
  add.setAttribute('aria-expanded',String(attachments.open));
  sticker.setAttribute('aria-expanded',String(attachments.open&&stickers.open));
 };
 const releaseKeyboard=()=>{if(document.activeElement===form.querySelector('textarea'))document.activeElement.blur();updateChatKeyboard();};
 add.onclick=()=>{releaseKeyboard();attachments.open=!attachments.open;if(!attachments.open)stickers.open=false;paint();};
 sticker.onclick=()=>{
  releaseKeyboard();
  if(attachments.open&&stickers.open){stickers.open=false;attachments.open=false;}
  else{attachments.open=true;stickers.open=true;stickers.querySelector('summary')?.focus({preventScroll:true});}
  paint();
 };
 mic.onclick=()=>{
  releaseKeyboard();attachments.open=true;stickers.open=false;paint();
  if(!voice.disabled)voice.focus({preventScroll:true});
  voice.scrollIntoView({block:'nearest',inline:'nearest'});
 };
 attachments.addEventListener('toggle',paint);
 stickers.addEventListener('toggle',paint);
 paint();
}
function renderThread(){updateCommunitySidebar();const v=$("view");const thread=state.threads.find(t=>t.id===state.activeThread);v.innerHTML=`<section class="chat-window${thread?.community_id?" community-chat-window":""}"><header class="chat-window-header"><button type="button" class="chat-back" id="backChats" aria-label="Back to messages">‹</button><div class="chat-window-title">${directChatIdentity(thread)||`<span class="chat-window-avatar">W</span><div><h2>${escapeHTML(thread?.room_name||thread?.public_chat_name||thread?.title||"Conversation")}</h2><p>WIRED messages</p></div>`}</div>${thread?.direct_archived?'':`<div class="chat-window-actions"><button type="button" class="chat-invite-button" id="inviteFollowersBtn">Invite ${thread?.community_id?'community ':''}followers</button><button type="button" class="ghost small" id="leaveChatBtn">Leave chat</button></div>`}</header>${thread&&['community','group'].includes(thread.kind)?'<details class="chat-room-info" hidden><summary>Room info</summary><img class="wired-chat-room-cover" data-room-cover alt="Chat room cover" hidden><p class="wired-chat-room-description" data-room-description hidden></p></details>':''}<section class="chat-invite-panel" id="inviteFollowersPanel" hidden></section>${thread?.direct_archived?'<p class="hint">Archived conversation · Read-only</p>':'<button type="button" class="chat-invite-button" id="invitePeerBtn" hidden>Invite to chat</button>'}<button type="button" class="ghost small" id="openChatMessageSearch">Search messages</button>${thread&&!thread.direct_archived&&(thread.id==='ea97b71a-f726-422d-8503-33dff77bfe41'||(isGlobalThread(thread)&&thread.directPeer?.is_test_bot))?
 '<details class="hint" open id="wiredAiReplyControls"><summary>AI chat replies'+(thread.community_id?' · enabled by default':' · optional')+'</summary><p>'+(thread.community_id?'This public bot room uses OpenAI to respond to new messages by default. Up to 24 recent eligible text messages may be processed. Disable AI replies at any time to exclude your messages.':'Enable AI replies to let the labeled bot respond to future messages. OpenAI receives up to six recent opted-in text messages. Disable at any time.')+'</p><div class="card-actions"><button type="button" class="primary small" data-ai-consent="on">'+(thread.community_id?'Re-enable AI replies':'Enable AI replies')+'</button><button type="button" class="ghost small" data-ai-consent="off">Disable AI replies</button></div><p role="status" data-ai-consent-status></p></details>':''}<div class="chat-log" id="chatLog"></div><p id="chatSlowMode" class="hint" hidden></p>${thread&&isGlobalThread(thread)&&!thread.direct_archived&&thread.directPeer?.is_test_bot?'<div id="wiredBotTyping" hidden role="status" style="color:var(--neon-pink,#ff36b5);padding:4px 12px;font-size:12px"><span aria-hidden="true" class="wired-typing-dots">● ● ●</span> <span data-typing-name></span></div>':''}${thread?.direct_archived?'':`<form id="messageForm" class="chat-composer"><textarea id="messageBody" required maxlength="4000" rows="1" placeholder="Write a message…" aria-label="Write a message"></textarea><button class="primary" type="submit" aria-label="Send message">Send</button></form><details class="chat-attachments"><summary>＋ <span>Attachments</span></summary>${chatStickerPickerMarkup()}<div class="chat-image-tools" id="chatImageTools">
 <button type="button" class="ghost small" data-pick-chat-image>Photo / GIF</button>
 <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
 <span class="hint" role="status"></span>
 <div class="chat-image-preview" data-chat-image-preview hidden>
  <img alt="Attachment preview">
  <button type="button" class="primary small" data-send-chat-image>Send attachment</button>
  <button type="button" class="ghost small" data-discard-chat-image>Discard</button>
 </div></div><div class="chat-voice-tools" id="chatVoiceTools">
 <button type="button" class="ghost small" data-record-voice>Record voice clip</button>
 <span class="hint" role="status" data-voice-status></span>
 <div class="voice-preview" data-voice-preview hidden><audio controls preload="metadata" aria-label="Voice clip preview"></audio>
 <button type="button" class="primary small" data-send-voice>Send voice clip</button>
 <button type="button" class="ghost small" data-discard-voice>Discard</button></div></div></details>`}</section>`;if(thread&&!thread.direct_archived)mountWiredWatchParty();mountWiredCallButtons(thread);mountWiredGroupMediaButton(thread);if(thread&&!thread.direct_archived)wiredChatMediaMenu();bindChatProfiles(v);$("backChats").addEventListener("click",()=>{
 if(isWiredInboxRoute(wiredRouteHistory.at(-1))){void wiredGoBack();return;}
 if(state.page==='community')void openCommunitySection('chats');
 else nav("chats",{chatSection:state.globalChatSection});
});v.querySelectorAll('[data-ai-consent]').forEach(btn=>btn.addEventListener('click',async()=>{const enable=btn.dataset.aiConsent==='on';const panel=btn.closest('#wiredAiReplyControls');const status=panel?.querySelector('[data-ai-consent-status]');if(await sendChatBody(enable?'/ai on':'/ai off',btn,()=>{if(status)status.textContent=enable?'AI replies enabled for your next messages.':'AI replies disabled for your messages.';})){if(enable)toast('AI replies enabled. Send a new message to chat.');else toast('AI replies disabled.');}}));$('openChatMessageSearch').onclick=openChatMessageSearch;updateChatRejoinButton();$("inviteFollowersBtn")?.addEventListener("click",toggleFollowerInvitePanel);$("leaveChatBtn")?.addEventListener("click",async()=>{const tid=state.activeThread,cid=thread?.community_id;if(!confirm("Leave this chat? You will no longer receive its messages."))return;const btn=$("leaveChatBtn");btn.disabled=true;try{await api("/threads/"+encodeURIComponent(tid)+"/leave","POST",{});state.activeThread=null;try{sessionStorage.removeItem("wired:lastThread");}catch(e){}await loadThreads();if(cid&&state.activeCommunity)openCommunitySection("chats");else nav("chats",{chatSection:thread?.kind==="group"?"groups":"direct"});toast("You left the chat.");}catch(e){toast(errorText(e));btn.disabled=false;}});if(!thread?.direct_archived){$("messageForm").addEventListener("submit",sendMessage);bindChatDraft($("messageBody"),state.user?.id,state.activeThread);bindChatStickerPicker($("messageForm"));attachMessageActions($('chatLog'));renderChatReplyTarget();attachVoiceRecorder($('chatVoiceTools'),$('chatLog'),state.activeThread);attachChatImages($('chatImageTools'),$('chatLog'),state.activeThread);mountChatComposerShortcuts(v);}renderThreadMessages();
 mountChatSlowMode(v,thread);
 void mountChatRoomAppearance(v.querySelector('.chat-window'),thread);
 // Keep the composer in place between pressing Send and submitting the form.
 v.querySelector('.chat-composer button[type="submit"]')?.addEventListener('pointerdown',event=>{
  if(event.currentTarget.closest('.chat-keyboard-open'))event.preventDefault();
 });
 if(thread?.community_id)updateChatKeyboard();
 else $("messageBody")?.focus();
}
async function toggleFollowerInvitePanel(){const panel=$("inviteFollowersPanel");if(!panel)return;if(!panel.hidden){panel.hidden=true;return;}panel.hidden=false;const tid=state.activeThread,communityChat=!!state.threads.find(t=>String(t.id)===String(tid))?.community_id;panel.textContent="Loading followers…";try{const d=await api("/threads/"+encodeURIComponent(tid)+"/followers");const people=d.items||[],selected=new Set();for(let i=0;i<people.length;i+=100){const {data}=await sb.from("profiles").select("id,avatar_url").in("id",people.slice(i,i+100).map(p=>p.id));for(const p of data||[]){const target=people.find(x=>x.id===p.id);if(target)target.avatar_url=p.avatar_url;}}panel.innerHTML='<div class="chat-invite-heading"><strong>Invite '+(communityChat?'community':'global')+' followers</strong><button type="button" class="chat-invite-close" id="closeFollowerInvite" aria-label="Close">×</button></div><input type="search" id="chatInviteSearch" placeholder="Search followers"><div id="chatInviteChoices" style="max-height:280px;overflow:auto"></div><p class="hint" id="chatInviteCount">0 selected</p><button type="button" class="primary" id="sendSelectedInvites" disabled>Send chat requests</button>';const sent=new Set(),draw=()=>{const q=$("chatInviteSearch").value.toLowerCase();$("chatInviteChoices").innerHTML=people.filter(p=>String(p.username).toLowerCase().includes(q)).map(p=>'<label style="display:flex;align-items:center;gap:12px;padding:10px 4px"><span class="wired-presence-avatar" style="width:36px;height:36px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#38234e">'+(p.avatar_url?'<img loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><strong style="flex:1">'+escapeHTML(p.username)+'</strong>'+(sent.has(p.id)?'Invited':'<input type="checkbox" style="width:20px;height:20px;accent-color:var(--neon-pink,#ff36b5)" data-invite-choice="'+escapeHTML(p.id)+'" '+(selected.has(p.id)?'checked':'')+'>')+'</label>').join('')||'<p class="hint">No matching followers.</p>';panel.querySelectorAll('[data-invite-choice]').forEach(c=>c.onchange=()=>{if(c.checked)selected.add(c.dataset.inviteChoice);else selected.delete(c.dataset.inviteChoice);update();});};const update=()=>{$("chatInviteCount").textContent=selected.size+" selected";$("sendSelectedInvites").disabled=!selected.size;};$("closeFollowerInvite").onclick=()=>panel.hidden=true;$("chatInviteSearch").oninput=draw;$("sendSelectedInvites").onclick=async()=>{const btn=$("sendSelectedInvites");btn.disabled=true;let count=0;for(const id of [...selected]){try{const result=await api("/threads/"+encodeURIComponent(tid)+"/invite","POST",{user_id:id});sent.add(id);selected.delete(id);if(result.pending)toast("Chat request already pending.");else count++;}catch(e){toast(errorText(e));}}if(state.activeThread!==tid||!$("chatInviteChoices"))return;draw();update();if(count)toast(count+" chat request(s) sent.");};draw();update();}catch(e){panel.textContent=errorText(e);}}
async function sendChatBody(body,button,afterSend,reply=null){
 const thread=state.activeThread;
 const userId=state.user?.id;
 if(!body||!thread||!userId||button.disabled||chatSlowModePreventsSend(thread))return false;
 button.disabled=true;
 try{
  let sent;
  if(reply){
   const {data,error}=await sb.from('messages').insert({thread_id:thread,author_id:userId,body,reply_to_id:reply.id})
    .select('id,thread_id,author_id,body,created_at,reply_to_id').single();
   if(error)throw error;
   sent={...data,reply};
  }else sent=await api(`/threads/${encodeURIComponent(thread)}/messages`,'POST',{body});
  if(state.activeThread===thread&&state.user?.id===userId){
   mergeThreadMessages([{...sent,username:state.profile?.username||'Member'}]);
    chatSlowModeMessageSent(thread);
   afterSend?.();
   renderThreadMessages();
  }
  return true;
 }catch(error){
  if(state.user?.id===userId)toast(errorText(error));
  return false;
 }finally{button.disabled=false;void refreshChatSlowMode(thread);}
}

async function sendMessage(e){
 e.preventDefault();
 const input=$('messageBody'),button=e.currentTarget.querySelector('button[type="submit"]');
 const body=input.value.trim();
 const key=chatDraftKey(state.user?.id,state.activeThread),original=input.value;
 const reply=chatReplyTarget;
 const sent=await sendChatBody(body,button,()=>{
  if(input.value===original)input.value='';
  if(chatReplyTarget===reply){chatReplyTarget=null;renderChatReplyTarget();}
 },reply);
 if(sent&&readChatDraft(key)===original)writeChatDraft(key,'');
}
function openAuth(mode="login"){const dialog=$("authDialog");if(!dialog)return;const register=mode==="register";$("authStatus").textContent="";$("loginForm").hidden=register;$("registerForm").hidden=!register;$("authTitle").textContent=register?"Create account":"Log in";if(!dialog.open){if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");}}
$("accountBtn").addEventListener("click",()=>state.user?nav("profile"):openAuth());
$("showRegister").addEventListener("click",()=>{$("loginForm").hidden=true;$("registerForm").hidden=false;$("authTitle").textContent="Create account"});
$("showLogin").addEventListener("click",()=>{$("registerForm").hidden=true;$("loginForm").hidden=false;$("authTitle").textContent="Log in"});
$("resendConfirm").addEventListener("click",async()=>{const email=$("regEmail").value.trim();if(!email||!email.includes("@")){$("authStatus").textContent="Enter your registration email address first.";return;}const {error}=await sb.auth.resend({type:"signup",email,options:{emailRedirectTo:window.location.origin+window.location.pathname}});$("authStatus").textContent=error?error.message:"If this account is awaiting confirmation, a fresh verification email has been requested. Check your inbox.";});
$("loginSubmit").addEventListener("click",async()=>{if(!$("loginAdult").checked){$("authStatus").textContent="WIRED is for adults aged 18 or older.";return;}const email=$("loginName").value.trim();if(!email.includes("@")){$("authStatus").textContent="Please sign in with the email address on your WIRED account.";return;}const {error}=await sb.auth.signInWithPassword({email,password:$("loginPassword").value});if(error){$("authStatus").textContent=error.message;return;}$("authDialog").close();toast("Welcome back to WIRED.");await refreshUser();if(!wiredMaintenancePaused())await openSharedCommunityPost().catch(error=>toast(errorText(error)))});
$("registerSubmit").addEventListener("click",async()=>{const dob=$("regDob").value;if(!$("regConfirm").checked||!dob){$("authStatus").textContent="Enter your date of birth and confirm it.";return;}const birth=new Date(dob+"T00:00:00");const cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setFullYear(cutoff.getFullYear()-18);if(birth>cutoff){$("authStatus").textContent="You must be at least 18 to join WIRED.";return;}const username=$("regUser").value.trim().toLowerCase();if(!/^[a-z0-9_]{3,20}$/.test(username)){$("authStatus").textContent="Username must be 3–20 characters (letters, numbers, underscores).";return;}const {data,error}=await sb.auth.signUp({email:$("regEmail").value.trim(),password:$("regPassword").value,options:{data:{username,date_of_birth:dob},emailRedirectTo:window.location.origin+window.location.pathname}});if(error){$("authStatus").textContent=error.message;return;}if(data.session){$("authDialog").close();toast("Your WIRED account is ready.");await refreshUser();}else{$("authStatus").textContent="Check your email for the confirmation link, then log in to WIRED.";}});
async function saveBiography(e){
 e.preventDefault();if(!state.user)return;
 const bio=$("profileBio").value.trim();const button=$("bioForm")?.querySelector('button[type="submit"]');
 if(button){button.disabled=true;button.textContent="Saving…";}
 try{
  const {error}=await sb.from("profiles").update({bio}).eq("id",state.user.id);
  if(error)throw error;
  await loadProfile();toast("Your biography has been updated.");render();
 }catch(err){toast(errorText(err));if(button){button.disabled=false;button.textContent="Save biography";}}
}
async function saveUsername(e){
 e.preventDefault();const username=$("settingsUsername").value.trim().toLowerCase();const status=$("settingsStatus");
 if(!/^[a-z0-9_]{3,20}$/.test(username)){status.textContent="Username must be 3–20 characters using letters, numbers, or underscores.";return;}
 status.textContent="Saving username…";
 const {error}=await sb.from("profiles").update({username}).eq("id",state.user.id);
 if(error){status.textContent=error.code==="23505"?"That username is already taken. Please choose another.":error.message;return;}
 await loadProfile();status.textContent="Username updated.";render();
}
async function saveEmail(e){
 e.preventDefault();const email=$("settingsEmail").value.trim();const status=$("settingsStatus");
 if(!email){status.textContent="Enter a valid email address.";return;}
 if(email.toLowerCase()===String(state.user.email||"").toLowerCase()){status.textContent="That is already your current email address.";return;}
 status.textContent="Requesting email change…";
 const {error}=await sb.auth.updateUser({email},{emailRedirectTo:window.location.origin+window.location.pathname});
 status.textContent=error?error.message:"Confirmation requested. Check your email inbox (and spam folder) and follow Supabase’s confirmation instructions. Your address may not change until confirmed.";
}
async function savePassword(e){
 e.preventDefault();const password=$("settingsPassword").value;const confirm=$("settingsPasswordConfirm").value;const status=$("settingsStatus");
 if(password.length<8){status.textContent="Use at least 8 characters for your password.";return;}
 if(password!==confirm){status.textContent="The passwords do not match.";return;}
 status.textContent="Updating password…";
 const {error}=await sb.auth.updateUser({password});
 status.textContent=error?error.message:"Password updated successfully.";
 if(!error){$("settingsPassword").value="";$("settingsPasswordConfirm").value="";}
}
async function logout(){if(state.realtimeChannel){await sb.removeChannel(state.realtimeChannel);state.realtimeChannel=null;}if(state.notificationChannel){await sb.removeChannel(state.notificationChannel);state.notificationChannel=null;}await sb.auth.signOut();state.user=null;state.profile=null;state.communities=[];state.threads=[];toast("Logged out.");nav("home")}
sb.auth.onAuthStateChange((event,session)=>{
 if(event==='INITIAL_SESSION'||(event!=='USER_UPDATED'&&state.user?.id===session?.user?.id))return;
 setTimeout(()=>{if(!wiredRestoringRoute)refreshUser().catch(error=>console.warn(error));},0);
});
const WIRED_ROUTE_KEY='wired:route:v2';
const WIRED_BACK_STACK_KEY='wired:back-stack:v1';
const WIRED_BACK_STACK_LIMIT=40;
let wiredRestoringRoute=true;
let wiredBackBusy=false;
let wiredRouteHistory=[];
let wiredLastRoute=null;
let wiredBrowserDepth=0;
let wiredBrowserHistoryReady=false;
let wiredBrowserRestore=Promise.resolve();
let wiredBrowserRestoreSequence=0;
function wiredBrowserEntry(userId,entry=history.state?.wiredRoute){
 return entry?.route?.userId===userId&&typeof entry.route.page==='string'&&
  Number.isSafeInteger(entry.depth)&&entry.depth>=0?entry:null;
}
function writeWiredBrowserRoute(route,push){
 const depth=push?wiredBrowserDepth+1:wiredBrowserDepth;
 const entry={route,depth,backStack:wiredRouteHistory};
 try{
  if(!push&&wiredBrowserHistoryReady&&JSON.stringify(history.state?.wiredRoute)===JSON.stringify(entry))return;
  const next={...history.state,wiredRoute:entry};
  if(push)history.pushState(next,'');
  else history.replaceState(next,'');
  wiredBrowserDepth=depth;
  wiredBrowserHistoryReady=true;
 }catch(error){
  wiredBrowserDepth=0;
  wiredBrowserHistoryReady=false;
  console.warn('Could not save WIRED browser history',error);
 }
}
function wiredRouteIdentity(route){
 return JSON.stringify([route.userId,route.page,route.communityId,route.communitySection,route.communityManagerOpen,route.communityLeaderboardOpen,route.communityProfileId,route.communityWikiId,route.communityProfilePane,route.communityThreadId,route.memberId,route.threadId,route.globalChatSection,route.discoveryMode,route.socialTab,route.editAccountOpen,route.storeSection,route.giftTarget,route.sanctuaryCompanionId,route.sanctuaryView]);
}
const wiredScrollPositions=new Map();
function wiredScrollKey(route){
 return JSON.stringify([wiredRouteIdentity(route),route.communityFeedPage,route.communityDirectoryPage]);
}
function rememberWiredScroll(){
 if(wiredRestoringRoute||wiredBackBusy||!wiredLastRoute)return;
 const threadId=wiredLastRoute.communityThreadId||wiredLastRoute.threadId;
 const log=threadId&&threadId===state.activeThread?$('chatLog'):null;
 const bounds=log?.getBoundingClientRect();
 const message=bounds?[...log.querySelectorAll('[data-chat-message-id]')].find(node=>node.getBoundingClientRect().bottom>bounds.top):null;
 const key=wiredScrollKey(wiredLastRoute);
 wiredScrollPositions.delete(key);
 wiredScrollPositions.set(key,{
  top:window.scrollY,
  chatTop:log?.scrollTop??null,
  messageId:message?.dataset.chatMessageId,
  messageOffset:message?message.getBoundingClientRect().top-bounds.top:0
 });
 if(wiredScrollPositions.size>100)wiredScrollPositions.delete(wiredScrollPositions.keys().next().value);
}
async function restoreWiredScroll(route){
 const position=wiredScrollPositions.get(wiredScrollKey(route));
 if(!position)return;
 const log=$('chatLog');
 const threadId=route.communityThreadId||route.threadId;
 if(log&&threadId&&state.activeThread===threadId&&position.chatTop!==null){
  const selector=position.messageId?'[data-chat-message-id="'+CSS.escape(position.messageId)+'"]':null;
  let anchor=selector?log.querySelector(selector):null;
  for(let page=0;selector&&!anchor&&wiredOlderMessages.more&&page<10;page++){
   const first=state.messages[0]?.id;
   await loadWiredOlderMessages();
   if(!log.isConnected||state.activeThread!==threadId)return;
   anchor=log.querySelector(selector);
   if(state.messages[0]?.id===first)break;
  }
  log.scrollTop=anchor?log.scrollTop+anchor.getBoundingClientRect().top-log.getBoundingClientRect().top-position.messageOffset:position.chatTop;
 }
 window.scrollTo({top:position.top,behavior:'instant'});
}
window.addEventListener('scroll',event=>{
 if(event.target===document||event.target===$('chatLog'))rememberWiredScroll();
},{capture:true,passive:true});
document.addEventListener('click',rememberWiredScroll,true);
function updateWiredBackButton(){
 const button=document.getElementById('wiredBackButton');
 if(button)button.hidden=!wiredRouteHistory.length||wiredBackBusy;
}
async function wiredGoBack(){
 if(globalProfilePreview){closeGlobalProfilePreview(true);return;}
 if(wiredBackBusy||!wiredRouteHistory.length)return;
 if(wiredBrowserHistoryReady&&wiredBrowserDepth>0){
  history.back();
  return;
 }
 const route=wiredRouteHistory.pop();
 if(route.userId!==(state.user?.id||null)){wiredRouteHistory=[];saveWiredRoute();return;}
 wiredBackBusy=true;updateWiredBackButton();
 try{if(await restoreWiredRoute(route))await restoreWiredScroll(route);else nav('home');}
 catch(error){toast(errorText(error));}
 finally{wiredLastRoute=null;wiredBackBusy=false;saveWiredRoute();updateWiredBackButton();}
}

function isWiredInboxRoute(route){
 return route?.page==='chats'&&!route.threadId&&!['direct','groups'].includes(route.globalChatSection);
}
function saveWiredRoute(replaceInboxCommunityEntry=false){
 if(wiredRestoringRoute||wiredBackBusy)return;
 const community=state.page==='community',communityProfileId=community?state.communityProfileId:null;
 const route={
  userId:state.user?.id||null,
  page:state.page,
  communityId:community?state.activeCommunity?.id:null,
  communitySection:community?state.communityTab:null,
  communityFeedPage:community&&wiredFeedPage.scope===communityFeedPageScope(state.user?.id,state.activeCommunity?.id,state.communityTab)?wiredFeedPage.page:null,
  communityDirectoryPage:community&&state.communityTab==='members'&&wiredDirectoryPage.scope===state.user?.id+':'+state.activeCommunity?.id?wiredDirectoryPage.page:null,
  communityManagerOpen:community&&state.managerOpen,
  communityLeaderboardOpen:community&&state.leaderboardOpen,
  communityProfileId,
  communityWikiId:community?$('communityWikiReader')?.dataset.wikiId:null,
  communityProfilePane:communityProfileId&&state.communityProfilePane?.userId===communityProfileId&&state.communityProfilePane.cid===state.activeCommunity?.id?state.communityProfilePane.pane:null,
  communityThreadId:community&&state.communityTab==='chats'&&!communityProfileId?state.activeThread:null,
  memberId:state.page==='member-profile'?state.viewingProfile?.id:null,
  threadId:state.page==='chats'?state.activeThread:null,
  globalChatSection:state.globalChatSection,
  discoveryMode:state.discoveryMode,
  socialTab:state.profileSocialTab,
  editAccountOpen:state.page==='profile'&&state.editAccountOpen,
  storeSection:wiredStoreSection,
  giftTarget:state.page==='store'&&wiredStoreSection==='gifts'?wiredGiftTarget:null,
  sanctuaryCompanionId:state.page==='pets'?state.yokaiListingCompanionId:null,
  sanctuaryView:state.yokaiSanctuaryView
 };
 const accountChanged=wiredLastRoute&&wiredLastRoute.userId!==route.userId;
 const changed=wiredLastRoute&&!accountChanged&&wiredRouteIdentity(wiredLastRoute)!==wiredRouteIdentity(route);
 const replace=replaceInboxCommunityEntry===true&&changed&&isWiredInboxRoute(wiredRouteHistory.at(-1))&&
  wiredLastRoute.page==='community'&&wiredLastRoute.communitySection==='chats'&&!wiredLastRoute.communityThreadId&&
  route.page==='community'&&route.communityId===wiredLastRoute.communityId&&Boolean(route.communityThreadId);
 if(accountChanged){wiredRouteHistory=[];wiredBrowserDepth=0;}
 else if(changed&&!replace){
  wiredRouteHistory.push(wiredLastRoute);
  if(wiredRouteHistory.length>WIRED_BACK_STACK_LIMIT)wiredRouteHistory.shift();
 }
 wiredLastRoute=route;updateWiredBackButton();
 writeWiredBrowserRoute(route,changed&&!replace&&wiredBrowserHistoryReady);
 try{
  sessionStorage.setItem(WIRED_ROUTE_KEY,JSON.stringify(route));
  sessionStorage.setItem(WIRED_BACK_STACK_KEY,JSON.stringify(wiredRouteHistory));
 }
 catch(error){console.warn('Could not save WIRED route',error);}
}
function validWiredBackStack(routes,userId){
 return Array.isArray(routes)?routes.filter(route=>route?.userId===userId&&typeof route.page==='string').slice(-WIRED_BACK_STACK_LIMIT):[];
}
function readWiredBackStack(userId){
 try{
  const routes=JSON.parse(sessionStorage.getItem(WIRED_BACK_STACK_KEY)||'[]');
  return validWiredBackStack(routes,userId);
 }catch(error){return [];}
}
function readWiredRoute(){
 try{
  const route=JSON.parse(sessionStorage.getItem(WIRED_ROUTE_KEY)||'null');
  if(route)return route;
  return {
   page:sessionStorage.getItem('wired:lastPage')||'home',
   communityId:sessionStorage.getItem('wired:lastCommunity'),
   communityProfileId:sessionStorage.getItem('wired:lastCommunityProfile'),
   memberId:sessionStorage.getItem('wired:openedMember'),
   globalChatSection:sessionStorage.getItem('wired:globalChatSection'),
   storeSection:sessionStorage.getItem('wired:storeSection'),
   sanctuaryView:sessionStorage.getItem('wired:sanctuaryView')
  };
 }catch(error){return {page:'home'};}
}
window.addEventListener('popstate',event=>{
 if(wiredRestoringRoute)return;
 const sequence=++wiredBrowserRestoreSequence;
 const entry=event.state?.wiredRoute;
 wiredBackBusy=true;updateWiredBackButton();
 wiredBrowserRestore=wiredBrowserRestore.then(async()=>{
  if(sequence!==wiredBrowserRestoreSequence)return;
  const userId=state.user?.id||null;
  const target=wiredBrowserEntry(userId,entry??{});
  wiredBrowserDepth=target?.depth||0;
  wiredRouteHistory=validWiredBackStack(target?.backStack,userId);
  try{
   if(target&&await restoreWiredRoute(target.route)){
    if(sequence===wiredBrowserRestoreSequence)await restoreWiredScroll(target.route);
   }else nav('home');
  }catch(error){
   toast(errorText(error));
   nav('home');
  }finally{
   if(sequence===wiredBrowserRestoreSequence){
    wiredLastRoute=null;
    wiredBackBusy=false;
    saveWiredRoute();
   }
  }
 });
});
window.addEventListener('pagehide',saveWiredRoute);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveWiredRoute();});
document.addEventListener('click',()=>queueMicrotask(saveWiredRoute),true);
async function restoreWiredRoute(route){
 if(Object.hasOwn(route,'userId')&&route.userId!==(state.user?.id||null))return false;
 if(!state.user&&['member-profile','profile-social','global-members','community','notifications','chats'].includes(route.page))return false;
 if(route.page==='member-profile'&&route.memberId){
  await openMemberProfile(route.memberId);
  return state.page==='member-profile';
 }
 if(route.page==='community'&&route.communityId){
  if(route.communityProfileId&&route.communityProfilePane)state.communityProfilePane={cid:route.communityId,userId:route.communityProfileId,pane:route.communityProfilePane};
  const section=route.communitySection||'latest';
  wiredFeedPage={scope:communityFeedPageScope(state.user.id,route.communityId,section),page:restoredCommunityPage(route.communityFeedPage)};
  if(section==='members'){
   wiredDirectoryPage={scope:state.user.id+':'+route.communityId,page:restoredCommunityPage(route.communityDirectoryPage)};
  }
  const restoreThreadId=section==='chats'&&!route.communityProfileId&&!route.communityManagerOpen?route.communityThreadId:null;
  await openCommunity(route.communityId,section,{restoreThreadId});
  if(!state.activeCommunityRole)return true;
  if(route.communityProfileId&&(section!=='profile'||route.communityProfileId!==state.user.id)){
   await openCommunityMemberProfile(route.communityProfileId,route.communityId);
  }else if(route.communityProfileId===state.user.id||section==='profile'){
   await openCommunitySection('profile');
  }else if(route.communityManagerOpen&&['owner','mod'].includes(state.activeCommunityRole)){
   await openCommunitySection('manager');
  }else if(!restoreThreadId&&['chats','notifications'].includes(section)){
   await openCommunitySection(section);
  }
  if(route.communityWikiId){
   const entries=communityFeedPosts('wiki',state.posts,state.communityPostCollections);
   const current=entries.find(post=>post.id===route.communityWikiId);
   if(current)openCommunityWiki(state.communityProfileId&&state.communityProfilePane?.pane!=='saved'?
    entries.filter(post=>post.author_id===current.author_id):entries,current.id);
  }else if(route.communityLeaderboardOpen&&!state.communityProfileId&&!state.activeThread)await openCommunityLeaderboard();
  if(section==='members'&&!route.communityProfileId&&communityDirectoryRows()===undefined){
   await refreshCommunityDirectory(state.activeCommunity,false,restoredCommunityPage(route.communityDirectoryPage));
  }
  return true;
 }
 if(route.page==='global-members'){
  state.page='global-members';
  document.querySelectorAll('.tab').forEach(tab=>tab.classList.toggle('active',tab.dataset.page==='home'));
  render();
  await loadGlobalMemberDirectory(true);
  return true;
 }
 if(route.page==='notifications'){await openNotifications();return true;}
 if(route.page==='profile-social'){
  state.page='profile-social';
  state.profileSocialTab=route.socialTab||'following';
  render();
  return true;
 }
 if(Object.hasOwn(PROFILE_PAGES,route.page)){
  if(!state.user)return false;
  nav(route.page);
  return true;
 }
 if(route.page==='chats'){
  nav('chats',{chatSection:['global','communities','direct','groups','all'].includes(route.globalChatSection)?route.globalChatSection:'all',loadChatInbox:false});
  await loadThreads();
  if(state.threads.some(thread=>thread.id===route.threadId&&isGlobalThread(thread)))await openThread(route.threadId);
  return true;
 }
 const pages=['home','discover','all-communities','your-communities','pets','store','profile','communities','people','create','bugs','features','feature-voting'];
 if(!pages.includes(route.page)||(['bugs','features'].includes(route.page)&&!wiredStaffAccess))return false;
 if(route.page==='profile')state.editAccountOpen=!!route.editAccountOpen;
 nav(route.page,{
  discoveryMode:route.discoveryMode||'',
  storeSection:['profile','yokai','gifts'].includes(route.storeSection)?route.storeSection:'home',
  giftTarget:route.giftTarget||null,
  sanctuaryCompanionId:route.sanctuaryCompanionId,
  sanctuaryView:['owned','summon','pound','exchange','duels','compendium','expeditions'].includes(route.sanctuaryView)?route.sanctuaryView:route.sanctuaryView==='duel-results'?'duels':'home'
 });
 return true;
}
async function init(){
 const route=readWiredRoute();
 if(route.communityThreadId) $('view').innerHTML='<p class="empty" role="status">Reopening your conversation…</p>';
 try{
  await refreshUser();
  if(wiredMaintenancePaused())return;
  updateCommunityNavigation();
  const userId=state.user?.id||null;
  if(!await openSharedCommunityPost()){
   const entry=wiredBrowserEntry(userId);
   if(await restoreWiredRoute(entry?.route||route)){
    if(entry){
     wiredBrowserDepth=entry.depth;
     wiredRouteHistory=validWiredBackStack(entry.backStack,userId);
    }else if(route.userId===userId)wiredRouteHistory=readWiredBackStack(userId);
   }else nav('home');
  }
 }catch(error){
  console.error('WIRED startup failed',error);
  render();
 }finally{
  wiredRestoringRoute=false;
  if(!wiredMaintenancePaused())saveWiredRoute();
 }
}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));

const wiredReleaseNotes=[
 {date:'2026-12-04',label:'December 4, 2026',entries:[
  ['Shared Folder','Open Shared Folder in a community to browse photos and GIFs. Choose an album when uploading, move your existing photos between albums, or flag an image for moderators.'],
  ['Custom chat stickers','Open Stickers in a chat to save and reuse your own JPG, PNG, WebP, or GIF stickers up to 2 MB.']
 ]},
 {date:'2026-12-03',label:'December 3, 2026',entries:[
  ['Community quizzes','Play one question at a time in Classic, Timed, or Hell Mode. The quiz rankings use your first completed attempt.'],
  ['Yokai care bonds','Care on separate days to unlock Familiar, Trusted, and Kindred. Those tiers add 2%, 4%, and 6% XP and points to care-sheet actions and skills.'],
  ['Direct chats','Find conversations by the other member’s photo and flag a message or image from its options menu.'],
  ['Your Communities','Home uses your custom community order and skips the Recent Communities list.']
 ]},
 {date:'2026-12-02',label:'December 2, 2026',entries:[
  ['Watch Party','Start a YouTube party inside a chat and post a Join Watch Party invitation. Hyperbeam offers in-chat playback, personal pinch zoom, a movable mini-player, and an optional separate window for the same room.'],
  ['Notifications','Mark Global and Community notifications as read separately. Inside a community, the button applies to that community. Pending chat requests stay visible.'],
  ['My Yokai','Sort your companions by rarity, level, or name. Feed, Train, and Rest show when they’re ready and count down while they recharge.'],
  ['AI Bot badges','Look for the AI Bot label in chats, on profiles, and in member lists.']
 ]},
 {date:'2026-11-29',label:'November 29, 2026',entries:[
  ['Yokai Hollow','Browse the Yokai Compendium by name or rarity and see each species’ growth stages.'],
  ['Duel Arena','Open Battle History to review results and round logs, or filter by bot and member duels.'],
  ['Profiles','Profile photos use circular frames, illustrated name badges fit longer names, and usernames have a 20-character limit.'],
  ['Navigation','Browser Back and Forward restore WIRED screens, including Store gift pages.'],
  ['Notifications','Load older global and community notifications while new ones arrive.']
 ]}
];

function openWiredChangelog(returnFocus){
 if(document.querySelector('dialog[open]'))return;
 const dialog=document.createElement('dialog');
 dialog.className='wired-dialog';
 dialog.setAttribute('aria-labelledby','wiredChangelogTitle');
 dialog.innerHTML='<h2 id="wiredChangelogTitle">What’s New in WIRED</h2>'+
  wiredReleaseNotes.map(release=>'<section><h3><time datetime="'+escapeHTML(release.date)+'">'+escapeHTML(release.label)+'</time></h3><ul>'+
   release.entries.map(([title,detail])=>'<li><strong>'+escapeHTML(title)+'</strong> · '+escapeHTML(detail)+'</li>').join('')+'</ul></section>').join('')+
  '<form method="dialog"><button type="submit" class="primary" autofocus>Close</button></form>';
 dialog.addEventListener('close',()=>{dialog.remove();returnFocus.focus();},{once:true});
 document.body.append(dialog);
 dialog.showModal();
}

function openCommunityInvitations(mode,community=null){
 const actor=state.user?.id;
 if(!actor || (community&&community.owner_id!==actor))return;
 const staff=mode==='staff-list', codes=mode==='code-list';
 const candidates=staff?(state.moderationMembers||[]).filter(member=>member.role==='member'&&!member.banned):[];
 const title=staff?'Manage Staff Invitations':codes?'Community Invite Codes':mode==='redeem'?'Redeem Community Invite Code':'Staff Invitations';
 const dialog=openProfileReportDialog(title,`
  ${staff||codes?'<p class="hint">Invitations expire after seven days.</p>':''}
  ${codes?'<p class="hint">Anyone with an active code can join this community.</p>':''}
  ${staff&&candidates.length?`<form><label class="field">Invite a moderator<select name="member" required>
   <option value="" selected disabled>Choose a member</option>
   ${candidates.map(member=>'<option value="'+escapeHTML(member.user_id)+'">'+escapeHTML(member.username)+'</option>').join('')}
  </select></label><button type="submit" class="primary">Send Invitation</button></form>`:''}
  ${codes?'<form><button type="submit" class="primary">Create Code</button></form>':''}
  ${mode==='redeem'?'<form><label class="field">Invite code<input name="code" required maxlength="36" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button type="submit" class="primary">Join Community</button></form>':''}
  <p role="status"></p><div data-community-invite-list></div>`);
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-community-invite-list]');
 const form=dialog.querySelector('form');
 const current=()=>dialog.open&&state.user?.id===actor&&(!community||state.activeCommunity?.id===community.id);
 let busy=false;
 const button=(action,id,label)=>'<button type="button" class="ghost small" data-invite-action="'+action+'" data-invite-id="'+escapeHTML(id)+'">'+label+'</button>';
 async function request(action,extra={}){
  const {data,error}=await sb.rpc('community_invite_action',{p_action:action,p_community:community?.id||null,...extra});
  if(error)throw error;
  return data;
 }
 async function load(){
  if(mode==='redeem'||!current())return;
  list.replaceChildren();
  status.textContent='Loading invitations…';
  const rows=await request(mode);
  if(!current())return;
  status.textContent=rows.length?'':codes?'No active invite codes.':'No pending staff invitations.';
  list.innerHTML=rows.map(row=>{
   const label=codes?'<label class="field">Invite code<input readonly value="'+escapeHTML(row.code)+'"></label>':'<strong>'+escapeHTML(row.name||'WIRED member')+'</strong>';
   const actions=staff?button('staff-cancel',row.member,'Cancel Invitation')
    :codes?button('copy',row.code,'Copy Code')+button('code-revoke',row.code,'Revoke Code')
    :button('accept',row.community,'Accept')+button('decline',row.community,'Decline');
   return '<article class="card">'+label+'<p class="hint">Expires '+escapeHTML(new Date(row.expires).toLocaleString())+'</p><div class="card-actions">'+actions+'</div></article>';
  }).join('');
 }
 async function run(action,extra){
  if(busy||!current())return;
  busy=true;
  const controls=[...dialog.querySelectorAll('form button, [data-invite-action]')];
  controls.forEach(control=>control.disabled=true);
  try{
   status.textContent='Saving…';
   const result=await request(action,extra);
   if(!current())return;
   if(action==='redeem'){
    dialog.close();
    toast('Community invite accepted.');
    await loadCommunities();
    if(state.user?.id===actor)await openCommunity(result.community);
    return;
   }
   if(action==='accept'){
    toast('Moderator invitation accepted.');
    if(state.page==='community'&&state.activeCommunity?.id===extra.p_community)await openCommunity(extra.p_community);
   }
   if(action==='staff-invite')toast('Moderator invitation sent.');
   await load();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{busy=false;controls.forEach(control=>control.disabled=false);}
 }
 if(form)form.onsubmit=event=>{
  event.preventDefault();
  if(staff)void run('staff-invite',{p_member:form.elements.member.value});
  else if(codes)void run('code-create');
  else{
   const code=form.elements.code.value.trim();
   if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(code)){
    status.textContent='Enter a valid community invite code.';
    return;
   }
   void run('redeem',{p_code:code});
  }
 };
 list.onclick=async event=>{
  const target=event.target.closest('[data-invite-action]');
  if(!target||busy||!current())return;
  const {inviteAction:action,inviteId:id}=target.dataset;
  if(action==='copy'){
   try{await navigator.clipboard.writeText(id);toast('Invite code copied.');}
   catch{const input=target.closest('article').querySelector('input');input.focus();input.select();}
   return;
  }
  const key=staff?'p_member':codes?'p_code':'p_community';
  void run(action,{[key]:id});
 };
 void load().catch(error=>{if(current())status.textContent=errorText(error);});
}

function installWiredGlobalDrawer(){
 const brand=document.querySelector('.topbar .brand');
 if(!brand||document.getElementById('wiredGlobalMenuButton'))return;
 document.body.classList.add('wired-has-global-menu');
 const button=document.createElement('button');
 button.id='wiredGlobalMenuButton';button.type='button';button.className='ghost';button.textContent='☰';button.setAttribute('aria-label','Open WIRED navigation');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
 brand.before(button);
 const back=document.createElement('button');back.id='wiredBackButton';back.type='button';back.className='ghost';back.textContent='←';back.setAttribute('aria-label','Go back');back.hidden=true;back.addEventListener('click',wiredGoBack);brand.before(back);

 const drawer=document.createElement('dialog');drawer.id='wiredGlobalMenu';drawer.setAttribute('aria-label','WIRED navigation');
 drawer.style.cssText='margin:0 auto 0 0;height:100%;max-height:100%;width:min(320px,85vw);max-width:85vw;border-radius:0;overflow:auto';
 document.body.append(drawer);
 function open(){
  if(drawer.open||document.querySelector('dialog[open]'))return;
  const pageButton=([key,label,icon])=>'<button type="button" data-wired-drawer-page="'+key+'" '+(state.page===key?'aria-current="page"':'')+'><span class="wired-drawer-icon" aria-hidden="true">'+icon+'</span>'+label+'</button>';
  const action=(attribute,label,icon)=>'<button type="button" '+attribute+'><span class="wired-drawer-icon" aria-hidden="true">'+icon+'</span>'+label+'</button>';
  const links=[['home','Global Home','⌂'],['discover','Discover','◈'],['chats','My Chats','▤'],['pets','Yokai Hollow','♢'],['store','Store','▣'],['profile','My Profile','◉']];
  const feedback=(state.user?pageButton(['feature-voting','Feature Voting','✓']):'')+(wiredStaffAccess?pageButton(['features','Add Features','+'])+pageButton(['bugs','Report a Bug','!']):'')+action('data-wired-changelog','What’s New','✧')+(state.user?action('data-wired-my-reports','My Reports','▤'):'');
  const moderation=(wiredStaffAccess?action('data-wired-flag-center','Flag Center','⚑')+action('data-wired-moderation','Moderation Dashboard','◇')+action('data-wired-escalated-posts','Escalated Post Reports','!'):'');
  const administration=(wiredMaintenance?.can_manage?action('data-wired-maintenance','Maintenance Mode','⚙'):'')+(wiredStaffAccess?action('data-rune-draft-review','Rune Draft Review','✧'):'');
  const account=state.user?action('data-wired-invites="received"','Staff Invitations','✉')+action('data-wired-invites="redeem"','Redeem Community Invite Code','+'):''; 
  const points=state.user?action('data-wired-drawer-action="headerPoints"','Points History · '+Number(state.globalStoreBalance||0).toLocaleString()+' points','◈'):'';
  drawer.innerHTML='<header class="wired-drawer-header"><button class="wired-global-menu-brand" type="button" data-wired-drawer-page="home" aria-label="WIRED — Global Home">WIRED</button><form method="dialog"><button class="ghost" aria-label="Close navigation">×</button></form></header><nav class="community-side-links wired-drawer-scroll" aria-label="Global navigation">'+wiredDrawerGroup('global','navigation','Navigation',links.map(pageButton).join(''),true)+wiredDrawerGroup('global','feedback','Feedback &amp; Updates',feedback)+wiredDrawerGroup('global','moderation','Moderation',moderation)+wiredDrawerGroup('global','administration','Administration',administration)+wiredDrawerGroup('global','account','Account',account+points)+'</nav>';
  updateWiredChatBadges();drawer.showModal();button.setAttribute('aria-expanded','true');
 }
 button.addEventListener('click',open);
 drawer.addEventListener('close',()=>button.setAttribute('aria-expanded','false'));
 drawer.addEventListener('click',event=>{
  const target=event.target.closest('[data-wired-drawer-page]');
  if(target){drawer.close();nav(target.dataset.wiredDrawerPage);return;}
  if(event.target.closest('[data-wired-maintenance]')){drawer.close();openWiredMaintenanceSettings();return;}
  if(event.target.closest('[data-wired-changelog]')){drawer.close();openWiredChangelog(button);return;}
  if(event.target.closest('[data-rune-draft-review]')){drawer.close();void openRuneDraftReview();return;}
  if(event.target.closest('[data-wired-flag-center]')){drawer.close();openFlagCenter();return;}
  if(event.target.closest('[data-wired-moderation]')){drawer.close();openMemberProfileReports();return;}
  if(event.target.closest('[data-wired-escalated-posts]')){drawer.close();openEscalatedPostReports();return;}
  if(event.target.closest('[data-wired-my-reports]')){drawer.close();openMySubmittedReports();return;}
  const invites=event.target.closest('[data-wired-invites]');
  if(invites){drawer.close();openCommunityInvitations(invites.dataset.wiredInvites);return;}
  const action=event.target.closest('[data-wired-drawer-action]');
  if(action){drawer.close();$(action.dataset.wiredDrawerAction)?.click();return;}
  if(event.target===drawer){const rect=drawer.getBoundingClientRect();if(event.clientX>rect.right)drawer.close();}
 });
 let start=null;
 document.addEventListener('touchstart',event=>{const t=event.touches[0];start=event.touches.length===1&&t?{x:t.clientX,y:t.clientY}:null;},{passive:true});
 document.addEventListener('touchend',event=>{
  const origin=start;start=null;const t=event.changedTouches[0];if(!origin||!t)return;
  const dx=t.clientX-origin.x,dy=t.clientY-origin.y;
  if(Math.abs(dy)>55)return;
  if(dx< -85){if(drawer.open)drawer.close();else if($('communityMenu')?.open)$('communityMenu').close();}
  if(origin.x<22&&dx>85&&!document.querySelector('dialog[open]')){
   if(state.page==='community'&&!$('communityMenuButton')?.hidden)$('communityMenuButton').click();else open();
  }
 },{passive:true});
 document.addEventListener('touchcancel',()=>{start=null;},{passive:true});
}
installWiredGlobalDrawer();

init().catch(e=>{console.error(e);render()});
setInterval(()=>{if(!document.hidden)void refreshWiredMaintenance();},20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshWiredMaintenance();});
async function bindCommunityEvents(cid){
 const panel=$('communityEventsPanel'),uid=state.user?.id;
 if(!panel||!uid)return;
 const list=panel.querySelector('[data-event-list]'),form=panel.querySelector('[data-event-form]');
 const current=()=>panel.isConnected&&state.activeCommunity?.id===cid&&state.user?.id===uid;
 let month=new Date();month=new Date(month.getFullYear(),month.getMonth(),1);
 let generation=0;
 const calendar=document.createElement('div');calendar.className='community-event-calendar';list.before(calendar);
 async function load(){
  const seq=++generation,from=new Date(month),until=new Date(month.getFullYear(),month.getMonth()+1,1);
  const {data,error}=await sb.from('community_events').select('id,title,description,starts_at').eq('community_id',cid).gte('starts_at',from.toISOString()).lt('starts_at',until.toISOString()).order('starts_at').limit(200);
  if(!current()||seq!==generation)return;
  if(error){list.textContent='Could not load events.';return;}
  const days=new Set((data||[]).map(e=>new Date(e.starts_at).getDate()));
  const count=new Date(from.getFullYear(),from.getMonth()+1,0).getDate();
  calendar.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between"><button class="ghost small" data-month="-1" aria-label="Previous month">‹</button><b>'+escapeHTML(from.toLocaleDateString(undefined,{month:'long',year:'numeric'}))+'</b><button class="ghost small" data-month="1" aria-label="Next month">›</button></div><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;text-align:center">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>'<small>'+d+'</small>').join('')+'<span></span>'.repeat(from.getDay())+Array.from({length:count},(_,i)=>'<span style="padding:6px 0;'+(days.has(i+1)?'border:1px solid currentColor;border-radius:5px;font-weight:bold;':'opacity:.7;')+'">'+(i+1)+(days.has(i+1)?' •':'')+'</span>').join('')+'</div>';
  const ids=(data||[]).map(e=>e.id);
  const response=ids.length?await sb.from('community_event_rsvps').select('event_id').eq('user_id',uid).in('event_id',ids):{data:[],error:null};
  if(!current()||seq!==generation)return;
  const attending=new Set((response.data||[]).map(r=>r.event_id));
  list.innerHTML=(data||[]).map(e=>'<article class="moderation-row" tabindex="-1" data-calendar-event="'+escapeHTML(e.id)+'"><div><b>'+escapeHTML(e.title)+'</b><p class="hint">'+escapeHTML(new Date(e.starts_at).toLocaleString())+'</p><p>'+escapeHTML(e.description)+'</p></div>'+(!response.error&&new Date(e.starts_at)>new Date()?'<button type="button" class="ghost small" data-rsvp="'+escapeHTML(e.id)+'" data-attending="'+(attending.has(e.id)?'yes':'no')+'">'+(attending.has(e.id)?'Withdraw RSVP':'RSVP')+'</button>':'')+(form?'<button type="button" class="ghost small" data-cancel-event="'+escapeHTML(e.id)+'">Cancel event</button>':'')+'</article>').join('')||'<p class="hint">No events this month.</p>';
 }
 panel.addEventListener('wired-reveal-event',async event=>{
  const date=new Date(event.detail.starts_at);
  month=new Date(date.getFullYear(),date.getMonth(),1);
  await load();
  if(!current())return;
  const row=list.querySelector('[data-calendar-event="'+CSS.escape(event.detail.id)+'"]');
  if(row){row.focus({preventScroll:true});row.scrollIntoView({block:'center'});}
 });
 form?.addEventListener('submit',async e=>{
  e.preventDefault();const b=form.querySelector('button');if(b.disabled||!current())return;b.disabled=true;
  try{const f=new FormData(form),date=new Date(f.get('starts'));if(!Number.isFinite(date.getTime())||date<=new Date())throw new Error('Choose a future date.');
   const {error}=await sb.from('community_events').insert({community_id:cid,title:String(f.get('title')).trim(),description:String(f.get('description')),starts_at:date.toISOString()});if(error)throw error;
   if(current()){form.reset();await load();toast('Event created.');}
  }catch(e){if(current())toast(errorText(e));}finally{b.disabled=false;}
 });
 list.addEventListener('click',async e=>{const b=e.target.closest('[data-cancel-event]');if(!b||b.disabled||!current())return;b.disabled=true;try{if(!await wiredDialog('Cancel this event?')||!current())return;const {data,error}=await sb.from('community_events').delete().eq('community_id',cid).eq('id',b.dataset.cancelEvent).select('id');if(error||!data?.length)throw error||new Error('Event not removed.');if(current())await load();}catch(e){if(current())toast(errorText(e));}finally{b.disabled=false;}});
 list.addEventListener('click',async e=>{
  const b=e.target.closest('[data-rsvp]');if(!b||b.disabled||!current())return;b.disabled=true;
  try{const id=b.dataset.rsvp;const result=b.dataset.attending==='yes'?await sb.from('community_event_rsvps').delete().eq('event_id',id).eq('user_id',uid):await sb.from('community_event_rsvps').insert({event_id:id,user_id:uid});if(result.error)throw result.error;if(current())await load();}catch(err){if(current())toast(errorText(err));}finally{b.disabled=false;}
 });
 calendar.addEventListener('click',e=>{const b=e.target.closest('[data-month]');if(!b||!current())return;month=new Date(month.getFullYear(),month.getMonth()+Number(b.dataset.month),1);void load();});
 await load();
}

{const style=document.createElement("style");style.textContent="\n.yokai-invite-switch{display:flex;align-items:center;justify-content:space-between;gap:8px;position:relative;padding:10px 4px;font-size:14px;font-weight:700;cursor:pointer;flex-wrap:wrap}.yokai-invite-switch input{position:absolute;opacity:0;width:1px;height:1px}.yokai-invite-track{display:block;position:relative;flex:none;width:56px;height:32px;border-radius:20px;background:#000;border:1px solid #a4ff24;transition:background .2s}.yokai-invite-track:after{content:\"\";position:absolute;top:4px;left:4px;width:22px;height:22px;background:white;border-radius:50%;transition:transform .2s}.yokai-invite-switch input:checked+.yokai-invite-track{background:#477800}.yokai-invite-switch input:checked+.yokai-invite-track:after{transform:translateX(24px)}.yokai-invite-switch input:focus-visible+.yokai-invite-track{outline:2px solid white;outline-offset:3px}.yokai-invite-switch input:disabled+.yokai-invite-track{opacity:.55}\n";document.head.append(style);}

async function openBondedOwnedYokai(card){const id=card.dataset.openOwnedYokai;nav("pets",{sanctuaryView:"owned"});try{await loadPetParadise();if(state.page!=="pets"||state.yokaiSanctuaryView!=="owned")return;renderPetParadise();requestAnimationFrame(()=>document.querySelector('[data-owned-yokai="'+CSS.escape(id)+'"]')?.scrollIntoView({block:"center",behavior:"smooth"}));}catch(e){toast(errorText(e));}}
document.addEventListener("click",e=>{const card=e.target.closest?.("[data-open-owned-yokai]");if(card)openBondedOwnedYokai(card);});document.addEventListener("keydown",e=>{const card=e.target.closest?.("[data-open-owned-yokai]");if(card&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openBondedOwnedYokai(card);}});

// Show only server-confirmed AI processing in the currently open conversation.
let wiredTypingBusy=false;
async function refreshWiredBotTyping(){
 const el=document.getElementById('wiredBotTyping'),tid=state.activeThread,uid=state.user?.id;
 if(!el||!tid||!uid||wiredTypingBusy||document.hidden)return;
 wiredTypingBusy=true;
 try{const {data,error}=await sb.rpc('wired_bot_typing_status',{p_thread_id:tid});
 if(!el.isConnected||state.activeThread!==tid||state.user?.id!==uid)return;
 el.hidden=!!error||typeof data!=='string'||!data;
 el.querySelector('[data-typing-name]').textContent=el.hidden?'':data+' is typing…';
 }catch{if(el.isConnected)el.hidden=true;}finally{wiredTypingBusy=false;}
}
window.setInterval(()=>void refreshWiredBotTyping(),1500);
const wiredTypingStyle=document.createElement('style');
wiredTypingStyle.textContent='@keyframes wiredTypingPulse{0%,100%{opacity:.35}50%{opacity:1}} .wired-typing-dots{display:inline-block;animation:wiredTypingPulse 1s infinite;letter-spacing:2px} @media(prefers-reduced-motion:reduce){.wired-typing-dots{animation:none}}';
document.head.append(wiredTypingStyle);

let wiredCallBusy=false,wiredCallDialog=null;
function mountWiredCallButtons(thread){
 if(!thread||thread.direct_archived||!thread.directPeer?.id||thread.directPeer.is_test_bot)return;
 const actions=wiredChatMediaMenu();if(!actions)return;
 for(const mode of ['voice','video']){
 const b=document.createElement('button');b.type='button';b.className='ghost small';b.textContent=mode==='voice'?'☎ Voice call':'▣ Video call';
 b.onclick=async()=>{b.disabled=true;try{
 const uid=state.user?.id;if(!uid||state.activeThread!==thread.id)return;
 const {data,error}=await sb.from('wired_live_calls').insert({thread_id:thread.id,caller_id:uid,callee_id:thread.directPeer.id,mode}).select().single();
 if(error)throw error;showWiredCallDialog(data,uid);
 }catch(e){toast(errorText(e));}finally{b.disabled=false;}};
 actions.insertBefore(b,actions.querySelector('[data-watch-open],#leaveChatBtn'));
 }
}
function showWiredCallDialog(call,uid){
 if(state.user?.id!==uid||wiredCallDialog?.open)return;
 const d=document.createElement('dialog');wiredCallDialog=d;d.className='card';d.style.cssText='max-width:90vw;width:360px;background:#000;color:#fff;border:1px solid var(--neon-pink,#ff36b5);border-radius:16px;padding:20px';
 const incoming=call.callee_id===uid;
 d.innerHTML='<h2></h2><p role="status"></p><div style="display:flex;gap:10px;flex-wrap:wrap"></div>';
 d.querySelector('h2').textContent=(incoming?'Incoming ':'Outgoing ')+call.mode+' call';
 const status=d.querySelector('p'),buttons=d.querySelector('div');
 status.textContent='Loading member…';
 const peer=incoming?call.caller_id:call.callee_id;
 sb.from('profiles').select('username').eq('id',peer).maybeSingle().then(({data})=>{if(d.open&&call.status==='ringing')status.textContent=data?.username||'WIRED member';}).catch(()=>{if(d.open&&call.status==='ringing')status.textContent='WIRED member';});
 let timer,busy=false,media=null;
 function startMedia(){if(media)return;media=wiredConnectMedia(call,uid,d,status,buttons,()=>void transition('ended'));}
 function close(){media?.stop();clearInterval(timer);d.close();d.remove();if(wiredCallDialog===d)wiredCallDialog=null;}
 async function transition(next){if(busy||state.user?.id!==uid)return;if(next==='ended')media?.stop();busy=true;try{
 const {data,error}=await sb.from('wired_live_calls').update({status:next}).eq('id',call.id).select('id').maybeSingle();
 if(error||!data)throw error||new Error('Call no longer available');
 if(next==='accepted'){call.status='accepted';buttons.replaceChildren();add('End call','ended');startMedia();}
 else close();
 }catch(e){status.textContent=errorText(e);}finally{busy=false;}}
 function add(label,next){const b=document.createElement('button');b.type='button';b.className=next==='accepted'?'primary':'ghost';b.textContent=label;b.onclick=()=>void transition(next);buttons.append(b);}
 if(incoming){add('Accept','accepted');add('Decline','declined');}else add('Cancel','ended');
 d.addEventListener('cancel',e=>{e.preventDefault();void transition(incoming&&call.status==='ringing'?'declined':'ended');});
 document.body.append(d);d.showModal();
 timer=setInterval(async()=>{if(busy)return;if(state.user?.id!==uid){close();return;}try{
 const {data,error}=await sb.from('wired_live_calls').select('status,expires_at').eq('id',call.id).maybeSingle();
 if(error)return;if(!data||['ended','declined'].includes(data.status)||(data.status==='ringing'&&Date.parse(data.expires_at)<=Date.now())){close();return;}
 if(data.status==='accepted'&&call.status!=='accepted'){call.status='accepted';call.status='accepted';buttons.replaceChildren();add('End call','ended');startMedia();}
 }catch{}},2000);
}
async function pollWiredIncomingCalls(){
 const uid=state.user?.id;if(!uid||wiredCallBusy||wiredCallDialog?.open)return;
 wiredCallBusy=true;try{
 const {data,error}=await sb.from('wired_live_calls').select('id,thread_id,caller_id,callee_id,mode,status,expires_at').eq('callee_id',uid).eq('status','ringing').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(1);
 if(!error&&data?.length&&state.user?.id===uid)showWiredCallDialog(data[0],uid);
 }catch{}finally{wiredCallBusy=false;}
}
setInterval(()=>void pollWiredIncomingCalls(),2500);

function wiredConnectMedia(call,uid,dialog,status,buttons,end){
 let stopped=false,pc=null,stream=null,timer=null,deadline=null,polling=false,cursor=0,queued=[],facing='user',switching=false;
 const panel=document.createElement('section');panel.style.cssText='display:grid;gap:8px;margin:12px 0';
 const remote=document.createElement(call.mode==='video'?'video':'audio'),local=document.createElement('video');
 for(const el of [remote,local]){el.autoplay=true;el.playsInline=true;el.style.cssText='width:100%;max-height:220px;background:#000;border-radius:8px';}
 local.muted=true;panel.append(remote);if(call.mode==='video')panel.append(local);buttons.before(panel);
 const controls=document.createElement('div');controls.style.cssText='display:flex;gap:8px;flex-wrap:wrap';panel.append(controls);
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='ghost small';b.textContent=label;b.onclick=fn;controls.append(b);return b;}
 function alive(){return !stopped&&dialog.open&&state.user?.id===uid;}
 function stop(){if(stopped)return;stopped=true;clearInterval(timer);clearTimeout(deadline);pc?.close();stream?.getTracks().forEach(t=>t.stop());remote.srcObject=null;local.srcObject=null;controls.replaceChildren();}
 function fail(e){if(!alive())return;status.textContent=String(e?.message||e);stop();}
 async function send(kind,payload){if(!alive())return;const {error}=await sb.from('wired_call_signals').insert({call_id:call.id,sender_id:uid,kind,payload});if(error)throw error;}
 async function poll(){if(!alive()){stop();return;}if(polling)return;polling=true;try{
 const {data,error}=await sb.from('wired_call_signals').select('id,kind,payload').eq('call_id',call.id).neq('sender_id',uid).gt('id',cursor).order('id').limit(100);
 if(error)throw error;
 for(const sig of data||[]){if(!alive())return;
 if(sig.kind==='ice'){if(pc.remoteDescription)await pc.addIceCandidate(sig.payload);else queued.push(sig.payload);}
 else if((sig.kind==='offer'&&call.callee_id===uid)||(sig.kind==='answer'&&call.caller_id===uid)){await pc.setRemoteDescription(sig.payload);for(const c of queued)await pc.addIceCandidate(c);queued=[];if(sig.kind==='offer'){await pc.setLocalDescription(await pc.createAnswer());await send('answer',pc.localDescription.toJSON());}}
 cursor=sig.id;
 }
 }catch(e){fail(e);}finally{polling=false;}}
 button('Connect media',async function(){this.disabled=true;try{
 if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('This browser does not support secure live calls.');
 status.textContent='Requesting media permission…';
 const acquired=await navigator.mediaDevices.getUserMedia({audio:true,video:call.mode==='video'?{facingMode:{ideal:facing}}:false});
 if(!alive()){acquired.getTracks().forEach(t=>t.stop());return;}stream=acquired;local.srcObject=stream;
 pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
 stream.getTracks().forEach(t=>pc.addTrack(t,stream));
 pc.ontrack=e=>{if(!alive())return;remote.srcObject=e.streams[0]||new MediaStream([e.track]);remote.play().catch(()=>{});};
 pc.onicecandidate=e=>{if(e.candidate)send('ice',e.candidate.toJSON()).catch(fail);};
 pc.onconnectionstatechange=()=>{if(!alive())return;if(pc.connectionState==='connected'){clearTimeout(deadline);status.textContent='Connected';}else if(pc.connectionState==='failed')fail(Error('Direct connection failed. This network may require a TURN relay.'));else if(pc.connectionState==='disconnected')status.textContent='Connection interrupted…';};
 controls.replaceChildren();
 button('Mute',function(){const t=stream.getAudioTracks()[0];if(t){t.enabled=!t.enabled;this.textContent=t.enabled?'Mute':'Unmute';}});
 if(call.mode==='video'){
 button('Camera off',function(){const t=stream.getVideoTracks()[0];if(t){t.enabled=!t.enabled;this.textContent=t.enabled?'Camera off':'Camera on';}});
 button('Switch camera',async function(){if(switching||!alive())return;switching=true;this.disabled=true;let next;try{const target=facing==='user'?'environment':'user';const old=stream.getVideoTracks()[0];next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{exact:target}},audio:false});if(!alive())return;const track=next.getVideoTracks()[0];track.enabled=old.enabled;await pc.getSenders().find(x=>x.track===old).replaceTrack(track);if(!alive())return;stream.removeTrack(old);old.stop();stream.addTrack(track);local.srcObject=stream;facing=target;next=null;}catch(e){if(alive())status.textContent='Camera switch unavailable';}finally{next?.getTracks().forEach(t=>t.stop());switching=false;this.disabled=false;}});
 }
 button('Enable playback',()=>remote.play().catch(()=>{status.textContent='Playback unavailable';}));
 status.textContent='Connecting directly…';deadline=setTimeout(()=>{if(pc?.connectionState!=='connected')fail(Error('Connection timed out. Try another network.'));},45000);
 timer=setInterval(()=>void poll(),1000);
 if(call.caller_id===uid){await pc.setLocalDescription(await pc.createOffer());await send('offer',pc.localDescription.toJSON());}
 await poll();
 }catch(e){fail(e);}});
 status.textContent='Accepted — tap Connect media to start.';
 return {stop};
}


function mountWiredGroupMediaButton(thread){
 if(!thread||thread.direct_archived||!['group','community'].includes(thread.kind))return;
 const menu=wiredChatMediaMenu();
 if(!menu||menu.querySelector('[data-group-media]'))return;
 const button=document.createElement('button');
 button.type='button';
 button.className='ghost small';
 button.dataset.groupMedia='';
 button.textContent='Group voice & live';
 button.onclick=()=>openWiredGroupMedia(thread.id);
 menu.prepend(button);
}

function openWiredGroupMedia(threadId){
 const uid=state.user?.id;
 if(!uid||state.activeThread!==threadId||document.querySelector('dialog[data-group-media-room]'))return;
 const dialog=document.createElement('dialog');
 dialog.className='wired-dialog';
 dialog.dataset.groupMediaRoom='';
 dialog.setAttribute('aria-label','Group voice and livestream');
 dialog.innerHTML='<h2>Group voice &amp; live</h2><p role="status">Checking for a room…</p>'+
  '<div data-room-media></div><div class="card-actions" data-room-controls></div>'+
  '<button type="button" class="ghost" data-exit-room>Close</button>';
 const status=dialog.querySelector('[role="status"]'),media=dialog.querySelector('[data-room-media]');
 const controls=dialog.querySelector('[data-room-controls]'),exit=dialog.querySelector('[data-exit-room]');
 const peers=new Map();
 let session=null,stream=null,timer=null,cursor=0,polling=false,disposed=false,hostPreview=null;
 const alive=()=>!disposed&&dialog.open&&state.user?.id===uid&&state.activeThread===threadId;
 const request=async(action,args={})=>{
  const {data,error}=await sb.rpc('chat_media_room',{p_thread:threadId,p_action:action,...args});
  if(error)throw error;
  return data;
 };
 const button=(label,action)=>{
  const control=document.createElement('button');
  control.type='button';control.className='ghost small';control.textContent=label;control.onclick=action;
  controls.append(control);return control;
 };
 const roomRequest=(action,args={})=>request(action,{p_connection:session.connection,...args});
 function dropPeer(id){
  const peer=peers.get(id);
  if(!peer)return;
  peers.delete(id);
  peer.pc.close();
  peer.player?.remove();
 }
 function cleanup(){
  if(disposed)return;
  disposed=true;
  clearInterval(timer);
  for(const id of peers.keys())dropPeer(id);
  stream?.getTracks().forEach(track=>track.stop());
  if(hostPreview)hostPreview.srcObject=null;
  if(session&&state.user?.id===uid)void roomRequest('leave').catch(()=>{});
  dialog.remove();
 }
 function addPlayer(video,label){
  const player=document.createElement(video?'video':'audio');
  player.autoplay=true;player.playsInline=true;player.controls=true;
  player.setAttribute('aria-label',label);
  player.style.cssText='display:block;width:100%;max-height:45dvh;margin:8px 0';
  media.append(player);return player;
 }
 async function signal(peer,kind,payload){
  if(alive()&&peers.get(peer.id)===peer)await roomRequest('signal',{p_peer:peer.id,p_kind:kind,p_payload:payload});
 }
 async function connect(person){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
  const peer={id:person.id,pc,ice:[],player:null};
  peers.set(person.id,peer);
  pc.onicecandidate=event=>{
   if(event.candidate)void signal(peer,'ice',event.candidate.toJSON()).catch(error=>{if(alive())status.textContent=errorText(error);});
  };
  pc.ontrack=event=>{
   if(!alive()||peers.get(peer.id)!==peer)return;
   peer.player??=addPlayer(session.mode==='live',person.name||'WIRED member');
   if(event.streams[0])peer.player.srcObject=event.streams[0];
   else{
    peer.player.srcObject??=new MediaStream();
    peer.player.srcObject.addTrack(event.track);
   }
   void peer.player.play().catch(()=>{});
  };
  pc.onconnectionstatechange=()=>{
   if(alive()&&peers.get(peer.id)===peer&&pc.connectionState==='failed'){
    status.textContent='A direct connection failed. Try another network or rejoin the room.';
   }
  };
  stream?.getTracks().forEach(track=>pc.addTrack(track,stream));
  const offers=session.mode==='live'?session.host===uid:session.connection<person.id;
  if(offers){
   await pc.setLocalDescription(await pc.createOffer());
   await signal(peer,'offer',pc.localDescription.toJSON());
  }
 }
 async function poll(){
  if(!alive()){cleanup();return;}
  if(polling)return;
  polling=true;
  try{
   const update=await roomRequest('poll',{p_cursor:cursor});
   if(!alive())return;
   if(!update){status.textContent='This room has ended.';dialog.close();return;}
   const visible=update.peers;
   const participants=session.mode==='voice'||session.host===uid?visible:visible.filter(person=>person.user===session.host);
   const ids=new Set(participants.map(person=>person.id));
   for(const id of peers.keys())if(!ids.has(id))dropPeer(id);
   for(const person of participants){
    if(!alive())return;
    if(!peers.has(person.id))await connect(person);
   }
   for(const message of update.signals){
    if(!alive())return;
    cursor=message.id;
    const peer=peers.get(message.sender);
    if(!peer)continue;
    const pc=peer.pc;
    try{
     if(message.kind==='ice'){
      if(pc.remoteDescription)await pc.addIceCandidate(message.payload);
      else peer.ice.push(message.payload);
     }else{
      await pc.setRemoteDescription(message.payload);
      for(const ice of peer.ice)await pc.addIceCandidate(ice).catch(()=>{});
      peer.ice=[];
      if(message.kind==='offer'){
       await pc.setLocalDescription(await pc.createAnswer());
       await signal(peer,'answer',pc.localDescription.toJSON());
      }
     }
    }catch(error){if(alive())status.textContent=errorText(error);}
   }
   if(!status.textContent.includes('failed'))status.textContent=session.mode==='live'?
    (session.host===uid?'Live · '+visible.length+' watching':'Watching livestream'):
    (visible.length+1)+' in voice chat';
  }catch(error){
   if(!alive())return;
   if(error?.code==='42501'){dialog.close();return;}
   status.textContent=errorText(error);
  }finally{polling=false;}
 }
 async function enter(action,mode,host){
  if(!alive()||session)return;
  const publishing=mode==='voice'||action==='start'||host===uid;
  controls.querySelectorAll('button').forEach(control=>control.disabled=true);
  try{
   if(!window.RTCPeerConnection)throw new Error('Live rooms are unavailable in this browser.');
   if(publishing){
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser cannot access your microphone or camera.');
    status.textContent='Requesting media permission…';
    stream=await navigator.mediaDevices.getUserMedia({audio:true,video:mode==='live'});
    if(!alive()){stream.getTracks().forEach(track=>track.stop());return;}
   }
   session=await request(action,{p_mode:mode});
   if(!alive()){
    if(session&&state.user?.id===uid)void roomRequest('leave').catch(()=>{});
    return;
   }
   if(!session)throw new Error('This room has ended. Reopen the menu to start another.');
   controls.replaceChildren();
   exit.textContent=session.host===uid?'End room':'Leave room';
   if(stream){
    const audio=stream.getAudioTracks()[0];
    if(audio)button('Mute mic',event=>{
     audio.enabled=!audio.enabled;
     event.currentTarget.textContent=audio.enabled?'Mute mic':'Unmute mic';
    });
    if(mode==='live'){
     hostPreview=addPlayer(true,'Your livestream preview');
     hostPreview.muted=true;hostPreview.srcObject=stream;
     const video=stream.getVideoTracks()[0];
     if(video)button('Camera off',event=>{
      video.enabled=!video.enabled;
      event.currentTarget.textContent=video.enabled?'Camera off':'Camera on';
     });
    }
   }
   timer=setInterval(()=>void poll(),1800);
   void poll();
  }catch(error){
   stream?.getTracks().forEach(track=>track.stop());
   stream=null;
   if(alive()){
    status.textContent=errorText(error);
    controls.querySelectorAll('button').forEach(control=>control.disabled=false);
   }
  }
 }
 dialog.addEventListener('close',cleanup,{once:true});
 exit.onclick=()=>dialog.close();
 document.body.append(dialog);dialog.showModal();
 void request('status').then(room=>{
  if(!alive())return;
  if(room){
   status.textContent=room.mode==='live'?'A livestream is running.':'A group voice chat is open.';
   button(room.mode==='voice'?'Join voice chat':room.host===uid?'Resume livestream':'Watch livestream',()=>void enter('join',room.mode,room.host));
  }else{
   status.textContent='Start voice chat or go live in this chat.';
   button('Start voice chat',()=>void enter('start','voice'));
   button('Start livestream',()=>void enter('start','live'));
  }
 }).catch(error=>{if(alive())status.textContent=errorText(error);});
}

// Member report history uses a narrow authenticated database lookup.
document.addEventListener('click',event=>{if(!event.target.closest('[data-my-submitted-reports]'))return;document.getElementById('communityMenu')?.close();openMySubmittedReports();});

// Report controls are delegated so rerendered comments and community headers remain usable.
document.addEventListener('click',event=>{
 const flag=event.target.closest('[data-wired-flag-kind]');
 if(flag){event.preventDefault();openExtendedFlag(flag.dataset.wiredFlagKind,flag.dataset.wiredFlagId,WIRED_FLAG_KIND_LABELS[flag.dataset.wiredFlagKind]||'content');return;}
 if(event.target.closest('[data-wired-community-flag-center]')&&state.activeCommunity){document.getElementById('communityMenu')?.close();openFlagCenter(state.activeCommunity);}
});

document.addEventListener('click',event=>{const button=event.target.closest('[data-community-post-escalate]');const community=state.activeCommunity;if(!button||!community)return;openReportEscalation('reports',button.dataset.communityPostEscalate,community,async()=>{if(state.activeCommunity?.id===community.id)await openCommunity(community.id,'moderation');});});
