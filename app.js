function communityMemberLevel(points){return Math.min(99,Math.max(1,Math.floor(Math.max(0,Number(points)||0)/100)+1));}
const COMMUNITY_RANKS=[
 {min:1,name:'Beginner',symbol:'‚óè',tier:'newblood'},
 {min:5,name:'Novice',symbol:'‚óè',tier:'initiate'},
 {min:10,name:'Decaffeinated',symbol:'‚óÜ',tier:'nightwalker'},
 {min:20,name:'Regular',symbol:'‚óÜ',tier:'phantom'},
 {min:30,name:'Contributor',symbol:'‚òÖ',tier:'sentinel'},
 {min:45,name:'Experienced',symbol:'‚òÖ',tier:'warden'},
 {min:60,name:'Veteran',symbol:'‚òÖ',tier:'ascendant'},
 {min:75,name:'Expert',symbol:'‚ú¶',tier:'legend'},
 {min:90,name:'Elite',symbol:'‚ú¶',tier:'monarch'},
 {min:99,name:'Master',symbol:'‚ú¶',tier:'sovereign'}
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
  if(!value||value.length>32){toast('Rank titles must be 1‚Äì32 characters.');return;}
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
 return '<span class="community-level-badge community-level-'+rank.tier+'" title="'+points+' community XP ¬∑ '+progress+'"><span aria-hidden="true">'+rank.symbol+'</span> Lv. '+level+' ¬∑ '+escapeHTML(rank.name)+'</span>';
}
function communityAvatarLevelBadge(member){
 const points=Math.max(0,Number(member.communityPoints)||0),level=communityMemberLevel(points),rank=communityLevelTitle(level);
 return '<span class="community-avatar-level community-avatar-level-'+rank.tier+'" title="Level '+level+' ¬∑ '+escapeHTML(rank.name)+' ¬∑ '+points+' XP" aria-label="Level '+level+', '+escapeHTML(rank.name)+'"><span class="community-avatar-level-symbol" aria-hidden="true">'+rank.symbol+'</span><span class="community-avatar-level-number">'+level+'</span></span>';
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
  const title=document.createElement('h2');title.id='wiredDialogTitle';title.textContent=input?(multiline?message:'WIRED ¬∑ Member Management'):danger?'Confirm Action':'WIRED';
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
/* WIRED website ‚Äî connected to the existing Supabase project and wired-api Edge Function. */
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
function commentAuthorMarkup(name,createdAt,userId,avatarUrl){
 const date=createdAt?new Date(createdAt):null;
 const time=date&&!Number.isNaN(date.getTime())?
  '<time datetime="'+date.toISOString()+'" title="'+escapeHTML(date.toLocaleString())+'">'+escapeHTML(date.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))+'</time>':'';
 return '<div class="profile-comment-top"><strong>'+compactMemberAvatarMarkup(avatarUrl,userId,name)+escapeHTML(name||'WIRED member')+'</strong>'+time+'</div>';
}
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
  const replyLabel=depth?'<div class="profile-reply-context">‚Ü≥ Reply to '+escapeHTML(parent?.author?.username||parent?.username||'comment')+'</div>':'';
  return '<article class="profile-comment'+(depth?' profile-comment-reply-item':'')+'" style="'+(depth?'margin-left:'+Math.min(depth*12,36)+'px;':'')+'"'+(isPost?'':' id="profile-comment-'+id+'"')+commentActionAttributes(kind,x.id,!preview&&!!state.user&&state.user.id===x.author_id,canDelete)+'>'+replyLabel+commentAuthorMarkup(x.author?.username||x.username,x.created_at,x.author_id,x.author?.avatar_url)+editableTextMarkup(x)+(x.has_image?'<img class="wired-comment-image" data-comment-image="'+escapeHTML(profileCommentImagePath(kind,x.author_id,x.id))+'" alt="Comment attachment" loading="lazy">':'')+(canComment?'<button type="button" class="profile-comment-reply" data-show-reply="'+id+'">Reply</button><form class="profile-reply-form" data-reply-form="'+id+'" hidden><textarea name="body" maxlength="'+maxLength+'" rows="2" aria-label="Write a reply" placeholder="Write a reply‚Ä¶"></textarea>'+profileCommentImagePicker()+'<div class="profile-comment-footer"><button class="primary small" type="submit">Send reply</button></div></form>':'')+'</article>';
 };
 return '<section class="profile-comments comment-section" aria-label="'+(isPost?'Post comments':'Profile comments')+'">'+commentHeading(rows.length,isPost?'h4':'h3')+(canComment?'<details class="comment-disclosure"><summary>Comment</summary><form'+composerId+' class="profile-comment-form"><label class="field"><span class="sr-only">Write a comment</span><textarea'+bodyId+' maxlength="'+maxLength+'" rows="3" placeholder="'+(isPost?'Write a comment on this post‚Ä¶':'Write a comment on this profile‚Ä¶')+'"></textarea></label>'+profileCommentImagePicker()+'<div class="profile-comment-footer"><button class="primary small" type="submit">Post comment</button></div></form></details>':'<p class="hint">'+(restricted?'This member restricts profile comments.':isPost&&state.user?'Join this community to leave a comment.':'Log in to leave a comment.')+'</p>')+'<div class="profile-comment-list">'+(ordered.length?ordered.map(({item,depth})=>renderOne(item,depth)).join(''):'<p class="empty">No comments yet.</p>')+'</div></section>';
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
 const {data:authors,error:authorError}=ids.length?await sb.from('profiles').select('id,username,avatar_url').in('id',ids):{data:[],error:null};
 if(authorError)throw authorError;
 const byId=new Map((authors||[]).map(x=>[x.id,x]));
 return (data||[]).map(x=>({...x,author:byId.get(x.author_id)||{username:'WIRED member'}}));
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
 button.textContent="Loading‚Ä¶";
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
 const body='<p class="wired-points-current">Current balance: <strong>'+Number(state.globalStoreBalance||0).toLocaleString()+' points</strong></p><div id="wiredPointsHistoryBody"><p class="hint">Loading transactions‚Ä¶</p></div>';
 overlay.innerHTML=pageHost?body:'<section class="wired-points-dialog" role="dialog" aria-modal="true" aria-labelledby="wiredPointsTitle"><div class="wired-points-dialog-head"><div><span class="pet-kicker">THE LEDGER OF FORTUNES</span><h2 id="wiredPointsTitle">Points History</h2></div><button type="button" class="ghost" data-close-points aria-label="Close points history">‚úï</button></div>'+body+'</section>';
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
  host.innerHTML='<div class="wired-points-totals"><div><span>Earned</span><strong class="points-earned">+'+earned.toLocaleString()+'</strong></div><div><span>Spent</span><strong class="points-spent">‚àí'+spent.toLocaleString()+'</strong></div></div><h3>Transaction History</h3>'+(rows.length?'<div class="wired-points-transactions">'+rows.map(x=>{const amount=Number(x.amount)||0;return '<article class="wired-points-transaction"><div><strong>'+escapeHTML(x.description||x.transaction_type||'Points activity')+'</strong><small>'+escapeHTML(new Date(x.created_at).toLocaleString())+'</small></div><b class="'+(amount>=0?'points-earned':'points-spent')+'">'+(amount>=0?'+':'‚àí')+Math.abs(amount).toLocaleString()+'</b></article>';}).join('')+'</div>':'<p class="hint">No recorded points transactions yet.</p>')+(offset>=10000?'<p class="hint">Showing the latest 10,000 transactions.</p>':'');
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
 const points=$("headerPoints");if(points){points.hidden=!state.user;points.textContent="‚óâ "+Number(state.globalStoreBalance||0).toLocaleString()+" points";}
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
   if(notice.notification_type==="event_reminder")toast(notice.details||"A community event you RSVP‚Äôd to starts soon.");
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
 view.innerHTML='<div class="section-head"><h2>Notifications</h2></div><p class="hint" role="status" data-notification-loading>Loading notifications‚Ä¶</p>';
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
  return '<button type="button" class="ghost" data-mark-notifications-read="'+scope+'" aria-label="'+label+'"'+(!selection&&hasUnread&&!busy?'':' disabled')+'>'+(busy?'Marking as read‚Ä¶':'Mark all as read')+'</button>';
 };
 const heading='<div class="section-head"><h2>'+(communityId?'Community notifications':'Notifications')+'</h2>'+(communityId?markReadButton('local',local):'')+'</div>'+
  '<div class="wired-notification-selection" data-notification-selection>'+
  (selection?'<button type="button" class="ghost" data-notification-select>Cancel</button><button type="button" class="danger" data-notification-delete disabled>Delete selected</button>':
   '<button type="button" class="ghost" data-notification-select '+(selectable.size?'':'disabled')+'>Select</button>')+'</div>';
 const renderList=(items,empty)=>'<div class="notification-list">'+(items.length?items.map(n=>{
  const who=escapeHTML(n.actor?.username||"WIRED member"),isComment=n.notification_type==="profile_comment";
  const isChat=n.notification_type==="global_chat_request",isCommunity=!!n.isCommunity,isLeave=n.notification_type==="global_chat_leave"||(isCommunity&&n.notification_type==="community_chat"&&String(n.details||"").endsWith(" has left the chat."));
  const isAdoption=n.notification_type==="global_yokai_adoption";
  const isDuel=n.notification_type==="global_duel",isFollow=n.notification_type==="new_follower";
  const duelSummary=n.details==="Duel invitation"?who+" invited you to a duel":who+" ¬∑ "+escapeHTML(n.details||"Duel update");
  const communityIcon=n.communityIcon?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.communityIcon)+'" alt="">':'W';
  const detail=n.community_id?'<span class="notification-excerpt notification-community"><span class="notification-community-icon" aria-hidden="true">'+communityIcon+'</span><span>'+escapeHTML(n.communityName)+(n.details?' ¬∑ '+escapeHTML(n.details):'')+'</span></span>':isComment&&n.comment?.body?'<span class="notification-excerpt">'+escapeHTML(n.comment.body)+'</span>':'';
  return '<div class="notification-item '+(n.read_at?'':'unread')+'"><button type="button" class="notification-open" data-notification-key="'+escapeHTML(notificationRowKey(n))+'" data-notification-id="'+escapeHTML(n.id)+'" data-notification-actor="'+escapeHTML(n.actor_id)+'" data-notification-type="'+escapeHTML(n.notification_type)+'" data-notification-comment="'+escapeHTML(n.profile_comment_id||'')+'" data-notification-community="'+escapeHTML(n.community_id||'')+'"><span class="notification-avatar wired-presence-avatar">'+(n.actor?.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.actor.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(n.actor_id)+'</span><span class="notification-copy">'+(isAdoption?'<strong>'+escapeHTML(n.details||'Yokai adoption completed.')+'</strong>':isDuel?duelSummary:'<strong>'+who+'</strong> '+(isLeave?'has left the chat':isCommunity?({'community_chat':'sent a community chat message in ','community_reply':'replied to you in ','community_mention':'mentioned you in ','community_relationship':'sent a relationship update from ','community_moderation':'sent a moderation notice from ','event_created':'posted a new event in ','event_reminder':'has an upcoming event in ','community_broadcast':'broadcast an announcement in ','community_post':'posted in '}[n.notification_type]||'updated ')+escapeHTML(n.communityName):isChat?(n.community_id?'invited you to a chat in '+escapeHTML(n.communityName):'invited you to a global chat'):n.notification_type==="global_chat_message"?'sent you a global chat message':isComment?'commented on your profile':isFollow?'started following you':'sent you a notification'))+detail+'<time>'+escapeHTML(new Date(n.created_at).toLocaleString())+'</time></span><span class="notification-kind">'+(isAdoption?'YOKAI ADOPTION':isLeave?'CHAT DEPARTURE':isCommunity?({'community_chat':'CHAT','community_reply':'REPLY','community_mention':'MENTION','community_relationship':'RELATIONSHIP','community_moderation':'MODERATION','event_created':'NEW EVENT','event_reminder':'EVENT REMINDER','community_broadcast':'ANNOUNCEMENT','community_post':'COMMUNITY'}[n.notification_type]||'COMMUNITY'):isChat?'CHAT REQUEST':n.notification_type==="global_chat_message"?'CHAT MESSAGE':isComment?'COMMENT':isDuel?'DUEL':isFollow?'FOLLOW':'UPDATE')+'</span>'+(n.read_at?'':'<i class="notification-unread-dot"></i>')+'</button>'+(isChat&&n.request_status==='pending'?'<div class="chat-request-actions"><button type="button" class="primary" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="accepted">Accept</button><button type="button" class="ghost" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="declined">Decline</button></div>':isChat?'<span class="chat-request-status">'+escapeHTML(n.request_status||'closed')+'</span>':'')+'</div>';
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
  deleteButton.textContent=selection.busy?"Deleting‚Ä¶":count?"Delete selected ("+count+")":"Delete selected";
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
    marker.textContent=selected?"‚òë":"‚òê";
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
 if(button){button.disabled=true;button.textContent=status==='accepted'?'Accepting‚Ä¶':'Declining‚Ä¶';}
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
    else renderNotifications();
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
 button.textContent="Marking as read‚Ä¶";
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
 const messages=["You've been dumped. üíî","Your subscription to this relationship has expired.","BREAKING NEWS: You've been dumped. Please remain calm."];
 const message=messages[Math.floor(Math.random()*messages.length)];
 document.getElementById("relationshipEndOverlay")?.remove();
 document.body.insertAdjacentHTML("beforeend",'<div class="relationship-end-overlay" id="relationshipEndOverlay"><section class="relationship-end-dialog" role="alertdialog" aria-modal="true" aria-labelledby="relationshipEndTitle" aria-describedby="relationshipEndMessage"><div class="relationship-end-icon" aria-hidden="true">üíî</div><p class="relationship-end-kicker">WIRED RELATIONSHIP UPDATE</p><h2 id="relationshipEndTitle">Relationship Ended</h2><p id="relationshipEndMessage">'+escapeHTML(message)+'</p><button type="button" class="primary" id="relationshipEndAccept">Accept</button></section></div>');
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
 const messages=["You've been dumped. üíî","Your subscription to this relationship has expired.","BREAKING NEWS: You've been dumped. Please remain calm."];
 const message=messages[Math.floor(Math.random()*messages.length)];
 document.getElementById('relationshipEndOverlay')?.remove();
 document.body.insertAdjacentHTML('beforeend','<div class="relationship-end-overlay" id="relationshipEndOverlay"><section class="relationship-end-dialog" role="alertdialog" aria-modal="true" aria-labelledby="relationshipEndTitle" aria-describedby="relationshipEndMessage"><div class="relationship-end-icon" aria-hidden="true">üíî</div><p class="relationship-end-kicker">WIRED COMMUNITY RELATIONSHIP UPDATE</p><h2 id="relationshipEndTitle">Relationship Ended</h2><p class="hint">Community: '+escapeHTML(communityName)+'</p><p id="relationshipEndMessage">'+escapeHTML(message)+'</p><button type="button" class="primary" id="relationshipEndAccept">Accept</button></section></div>');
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
 const portrait='<span class="relationship-partner-avatar wired-presence-avatar" style="display:inline-flex;flex:none;width:30px;height:30px;border-radius:50%;overflow:hidden;align-items:center;justify-content:center;background:#321b48;border:1px solid #a66bdd;color:#fff;vertical-align:middle">'+avatar+accountPresenceMarkup(partnerId)+'</span>';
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
 return '<section class="profile-social-section" aria-label="Social connections"><div class="profile-social-counts">'+tabs.map(([key,label])=>'<button type="button" class="profile-social-count" data-social-open="'+key+'"><strong>'+social[key].length+'</strong><span>'+label+'</span><small>View list ‚Üí</small></button>').join("")+'</div></section>';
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
 ["following","Members I‚Äôm Following"],
 ["disabled","Disabled"]
];

async function mountOnlineVisibilitySetting(host){
 const owner=state.user?.id;
 if(!owner)return;
 const form=document.createElement('form');
 form.className='settings-form';
 form.innerHTML='<label class="field">Online visibility<select name="visibility" disabled><option value="visible">Show online status</option><option value="hidden">Hide online status</option></select></label><p class="hint">Hiding your status shows your account as offline and removes you from community online lists and automatic online duel matching.</p><button type="submit" class="primary" disabled>Save visibility</button><p role="status" class="hint">Loading online visibility‚Ä¶</p>';
 host.append(form);
 const select=form.elements.visibility,save=form.querySelector('button'),status=form.querySelector('[role="status"]');
 const current=()=>form.isConnected&&state.user?.id===owner;
 async function update(visible){
  select.disabled=save.disabled=true;
  status.textContent=visible===undefined?'Loading online visibility‚Ä¶':'Saving online visibility‚Ä¶';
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
  <p class="hint" role="status">Loading chat request setting‚Ä¶</p>`;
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
  status.textContent="Saving‚Ä¶";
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
 section.innerHTML='<h3>Communities</h3><p class="hint" role="status">Loading communities‚Ä¶</p>';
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
   icon.style.cssText="width:40px;height:40px;flex:none;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#342144";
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
 return `<span><strong>${escapeHTML(label)}</strong>${detail?`<small>${escapeHTML(detail)}</small>`:""}</span><span class="wired-profile-chevron" aria-hidden="true">‚Ä∫</span>`;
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
 host.textContent="Loading linked communities‚Ä¶";
 const before=editing?null:root.querySelector('.profile-yokai-card')||root.querySelector('.profile-about');
 if(before)before.before(host);else root.append(host);
 void renderLinkedCommunities(host,profileId,editing,preview);
}
function renderProfilePage(view){
 if(!state.user){nav("home");return;}
 const page=state.page;
 if(view.firstElementChild?.dataset.profilePage===page && page!=="profile-edit")return;
 const back=["profile-menu","profile-edit"].includes(page)?"My profile":"Profile menu";
 view.innerHTML=`<section class="wired-profile-page" data-profile-page="${page}"><div class="section-head wired-profile-heading"><button type="button" class="ghost" id="profilePageBack" aria-label="Back to ${back}">‚Üê</button><h2>${PROFILE_PAGES[page]}</h2></div><div id="profilePageBody" class="card"></div></section>`;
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
  activity.textContent='Loading activity XP‚Ä¶';
  const history=document.createElement('div');
  body.append(activity,history);
  void openPointsHistory(history);
  void sb.rpc('wired_my_activity_xp').then(({data,error})=>{
   if(!activity.isConnected)return;
   if(error){activity.textContent='Could not load activity XP.';return;}
   const chat=Number(data.chat)||0,watch=Number(data.watch)||0;
   activity.textContent=`Activity XP: ${(chat+watch).toLocaleString()} ¬∑ Chat: ${chat.toLocaleString()} ¬∑ Watch Parties: ${watch.toLocaleString()}`;
  });
 }else{
  body.classList.add("wired-profile-rows");
  void loadProfilePageList(body,page,state.user.id);
 }
}
async function loadSavedProfilePosts(body,userId,offset=0){
 const pageSize=30;
 const current=()=>body.isConnected&&state.page==="profile-saved"&&state.user?.id===userId;
 body.innerHTML='<p class="hint" role="status">Loading saved posts‚Ä¶</p>';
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
 body.innerHTML='<p class="hint" role="status">Loading‚Ä¶</p>';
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
   body.innerHTML=page==="profile-communities"?'<p class="hint">You haven‚Äôt joined any communities yet.</p>':'<p class="hint">You haven‚Äôt blocked any members.</p>';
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
     icon.style.cssText="width:22px;height:22px;flex:none;display:inline-grid;place-items:center;overflow:hidden;border-radius:5px;background:#342144;font-size:12px";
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
 v.innerHTML='<button type="button" class="link" id="backToMyProfile">‚Üê Back to profile</button><div class="section-head"><h2>'+tabs.find(x=>x[0]===active)[1]+'</h2><p>'+rows.length+' '+(rows.length===1?'member':'members')+'</p></div><div class="profile-social-list">'+(rows.length?rows.map(p=>'<button type="button" class="profile-social-person" data-social-person="'+escapeHTML(p.id)+'"><span class="profile-social-avatar wired-presence-avatar">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><b>'+escapeHTML(p.username||"WIRED member")+'</b><span>View profile ‚Üí</span></button>').join(""):'<p class="empty">No '+active+' yet.</p>')+'</div>';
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
 const portrait=yokaiPortraitUrl(species,companion.pet_key,false);
 const speciesClass=String(companion.pet_key||species).toLowerCase().replace(/[^a-z0-9-]/g,"");
 return '<section class="profile-yokai-card yokai-motion yokai-'+escapeHTML(speciesClass)+'"'+(owned&&companion.id?' data-open-owned-yokai="'+escapeHTML(companion.id)+'" role="button" tabindex="0" style="cursor:pointer"':'')+'><div class="profile-yokai-art'+yokaiBackgroundClass(companion.background_sku)+'"'+yokaiBackgroundStyle(companion.background_sku)+'><img class="yokai-portrait-image" src="'+portrait+'" alt="'+escapeHTML(species)+' companion">'+yokaiAccessoryOverlay((state.petEquipment||[]).filter(x=>String(x.pet_id)===String(companion.id)),companion)+'</div><div class="profile-yokai-info"><span class="profile-yokai-kicker">‚ú¶ BONDED COMPANION</span><h3>'+escapeHTML(name)+'</h3><p>'+escapeHTML(species)+' ¬∑ Level '+Number(companion.level||1)+'</p><span class="profile-yokai-rarity">'+escapeHTML(companion.rarity||"Common")+'</span></div>'+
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
  const v=$('view');v.innerHTML='<button type="button" class="link" id="backViewedSocial">‚Üê Back to profile</button><h2>'+escapeHTML(type[0].toUpperCase()+type.slice(1))+'</h2><div class="profile-social-list">'+((data||[]).map(p=>'<button type="button" class="profile-social-person" data-social-person="'+escapeHTML(p.id)+'"><b>'+escapeHTML(p.username||'WIRED member')+'</b></button>').join('')||'<p class="hint">No members.</p>')+'</div>';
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
     <span class="${community ? 'wired-profile-dots' : 'wired-profile-lines'}" aria-hidden="true">${community ? '‚ãØ' : ''}</span>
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

function openCommunityPostFlag(post, subject='Post'){
 const reporter=state.user?.id;
 if(!reporter||!state.activeCommunityRole||post.author_id===reporter)return;
 const dialog=openProfileReportDialog("Flag "+subject,`<p>${escapeHTML(post.title||"Community post")}</p><form>
  <label class="field">What happened?<textarea name="reason" required maxlength="1500" rows="4"></textarea></label>
  ${reportScreenshotField}<p role="status"></p><button type="submit" class="primary">Send Report</button>
 </form>`);
 const form=dialog.querySelector("form");
 const status=form.querySelector('[role="status"]');
 const submit=form.querySelector('[type="submit"]');
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||state.user?.id!==reporter)return;
  const reason=form.elements.reason.value.trim();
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
     <label class="field">What happened?<textarea name="reason" maxlength="1500" required rows="4"></textarea></label>
     ${reportScreenshotField}<p role="status"></p><button type="submit" class="primary">Send Report</button>
   </form>`);
 const form = dialog.querySelector('form');
 const reporter=state.user?.id;
 const scope = form.elements.scope;
 const destination = form.querySelector('[data-report-destination]');
 const status = form.querySelector('[role="status"]');
 const updateDestination = () => {
  destination.textContent = scope.value === 'community'
   ? 'Sent to this community‚Äôs owners and moderators.'
   : 'Sent to WIRED app owners and administrators.';
 };
 scope.onchange = updateDestination;
 updateDestination();
 form.onsubmit = async event => {
  event.preventDefault();
  const reason = form.elements.reason.value.trim();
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
  <p role="status">Loading drafts‚Ä¶</p><div data-rune-drafts></div>
  <details><summary>Rune‚Äôs communities</summary>
   <p data-rune-community-status role="status"></p>
   <div data-rune-communities></div>
  </details>`);
 const communities=dialog.querySelector('[data-rune-communities]');
 const communityStatus=dialog.querySelector('[data-rune-community-status]');
 async function loadCommunities(){
  communityStatus.textContent='Loading communities‚Ä¶';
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
   toast(approve?'Rune‚Äôs draft was published.':'Rune‚Äôs draft was rejected.');
   await load();
  }catch(error){if(current())status.textContent=errorText(error);}
  finally{reviewing=false;buttons.forEach(control=>control.disabled=false);}
 });
 try{await load();}catch(error){if(current())status.textContent=errorText(error);}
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
  status.textContent = 'Loading reports‚Ä¶';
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
     <p class="hint">${escapeHTML(new Date(report.created_at).toLocaleString())}${!community && report.community ? ' ¬∑ ' + escapeHTML(report.community.name) : ''}</p>
     <p class="hint">${report.message_id != null ? 'Chat Message' : 'Member Profile'}</p>
     ${report.message_id != null ? `<blockquote class="wired-profile-report-reason">${escapeHTML(report.message_excerpt || '')}</blockquote>` : ''}
     <p class="wired-profile-report-reason">${escapeHTML(report.reason)}</p>
     ${report.message_removed_at ? `<p class="hint">Message removed ¬∑ ${escapeHTML(new Date(report.message_removed_at).toLocaleString())}</p>
     <p class="wired-profile-report-reason">${escapeHTML(report.message_removal_reason || '')}</p>` : ''}
     <div class="card-actions"><button type="button" class="ghost" data-view-reported-member="${escapeHTML(report.member_id)}">View Profile</button>
    ${report.has_screenshot ? `<button type="button" class="ghost" data-report-screenshot="${escapeHTML(report.id)}">View Screenshot</button>` : ''}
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
 const fruit = '<span class="orange-grove-fruit">üçä</span>';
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
  paintAccountPresence();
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
  await refreshBondedChallenges(viewer);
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
     const ids=[...document.querySelectorAll(accountPresenceSelector)];
     if(ids.every(badge=>accountPresenceStatuses.has(badge.dataset.accountPresence)))return;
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
 return profile?.is_test_bot===true?' <span class="pill" style="color:#dfa5ff;white-space:nowrap">AI Bot</span>':'';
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
  wiredYouTubeMarkup({body:"https://youtu.be/"+id},"‚ñ∂ Play")+'</section>';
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
   feedback.textContent='Saving‚Ä¶';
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
  status.textContent=file?"Uploading "+item+"‚Ä¶":"Removing "+item+"‚Ä¶";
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
  (profile?.id_verified?' <span class="pill">‚úì Verified</span>':'');
 return '<h3 class="wired-profile-member-name '+classes+'">'+
  (illustrated?'<span class="profile-nameplate-label">'+label+'</span>':label)+'</h3>';
}

function renderMemberProfile(p=state.viewingProfile,v=$('view'),preview=false){
 if(!p)return;
 if(p.wiredBlocked){v.innerHTML='<button type="button" class="link" id="backBlockedProfile">‚Üê Back</button><section class="card"><h2>Blocked</h2><p>You blocked this member across WIRED.</p><button type="button" class="ghost" id="profileBlockBtn">Blocked</button></section>';v.querySelector('#backBlockedProfile').onclick=()=>openProfilePage(state.profileReturnPage==='profile-blocked'?'profile-blocked':'people');v.querySelector('#profileBlockBtn')?.addEventListener('click',()=>toggleWiredBlock(p.id));return;}
 const theme=profileThemeClass(p.equipped_theme_item_id);
 const coverMarkup=profileBannerMarkup(p.cover_url,p.equipped_banner_item_id,theme,'profile-cover member-profile-cover');
 const avatar=profilePortraitMarkup(p.avatar_url,p.equipped_frame_item_id,'Profile photo',p.id);
 v.innerHTML='<div class="wired-global-profile-toolbar"><button type="button" class="link" id="backMemberProfile">‚Üê Back</button></div>'+coverMarkup+'<section class="card profile-custom-card '+(p.equipped_theme_item_id?'equipped-profile-theme ':'')+theme+' '+profileBackgroundClass(p.equipped_background_item_id)+'"><div class="wired-global-profile-card-actions">'+profileActionsMarkup(false,false,false,p)+'</div><div class="profile-person">'+avatar+'<div class="wired-member-identity">'+profileMemberNameMarkup(p)+relationshipSubtitleMarkup(p.displayRelationship,false)+'</div></div>'+relationshipMarkup(p)+profileYokaiMarkup(p.companion,false,true)+'<section class="profile-about"><h3>About Me</h3><p>'+escapeHTML(p.bio||'This member hasn‚Äôt added a biography yet.')+'</p></section>'+profileMusicMarkup(p.music_youtube_id,p.music_audio_path,p.music_video_path,p.hide_profile_audio_player)+profileCommentsMarkup(p.id,p.comments,'profile',{profile:p,preview})+'</section>';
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
 const personCard=p=>{const fr=[...state.incomingRequests,...state.outgoingRequests,...state.friends].find(x=>x.sender_id===p.id||x.recipient_id===p.id);const isFollowing=state.peopleFollowing?.has(p.id);const avatar=p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W';return '<article class="card people-card"><button class="people-person" data-person="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+avatar+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.username||'WIRED member')+'</b>'+aiBotBadge(p)+'<small>'+escapeHTML(p.bio||'WIRED member')+'</small></span></button><div class="people-actions"><button class="ghost" data-follow="'+escapeHTML(p.id)+'">'+(isFollowing?'Following':'Ôºã Follow')+'</button><button class="ghost" data-friend="'+escapeHTML(p.id)+'">'+(fr?.status==='accepted'?'Friends':fr?.status==='pending'?(fr.sender_id===state.user.id?'Requested':'Accept request'):'Add friend')+'</button></div></article>';};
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
 const background='linear-gradient(#10091970,#100919a6),url('+JSON.stringify(data.signedUrl)+') center top / cover no-repeat #100919';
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
  status.textContent=file?"Uploading background‚Ä¶":"Removing background‚Ä¶";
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
  status.textContent='Uploading banner‚Ä¶';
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
async function uploadGalleryImages(event){
 const files=Array.from(event.target.files||[]);if(!files.length)return;
 try{if((state.profileImages||[]).length+files.length>30)throw new Error("Your gallery can contain up to 30 photos.");
 for(const file of files){checkProfileImage(file);const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];
 const path=state.user.id+"/gallery-"+crypto.randomUUID()+"."+ext;
 const {error:upErr}=await sb.storage.from("profile-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(upErr)throw upErr;
 const url=sb.storage.from("profile-media").getPublicUrl(path).data.publicUrl;
 const {error}=await sb.from("profile_images").insert({user_id:state.user.id,image_url:url,storage_path:path});if(error)throw error;
 } await loadProfileGallery();toast("Photos added to your gallery!");render();
 }catch(err){toast(errorText(err));}finally{event.target.value="";}
}
async function deleteGalleryImage(id){
 const item=(state.profileImages||[]).find(x=>x.id===id);if(!item)return;if(!await wiredDialog("Remove this photo from your profile?"))return;
 try{const {error}=await sb.from("profile_images").delete().eq("id",id);if(error)throw error;
 const {error:storageError}=await sb.storage.from("profile-media").remove([item.storage_path]);if(storageError)console.warn(storageError);
 state.profileImages=state.profileImages.filter(x=>x.id!==id);toast("Photo removed.");render();}catch(err){toast(errorText(err));}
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
  if(page==='profile'){const span=button.querySelector('.community-nav-label');if(span)span.textContent=label;else{button.innerHTML='<span class="me-tab-symbol" aria-hidden="true">‚úåÔ∏é</span><span class="community-nav-label">'+label+'</span>';}}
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
 v.innerHTML='<div class="section-head"><div><h2>All Global Members</h2><p>Explore WIRED-wide profiles.</p></div></div><label class="field">Search members<input type="search" id="globalDirectorySearch" placeholder="Search by username" value="'+escapeHTML(globalDirectoryFilter.query)+'"></label><button class="ghost" id="globalMembersBack">‚Üê Back to Discover</button><div class="people-grid">'+members.map(p=>{
 const self=p.id===state.user?.id;
 const staffLabel={owner:"WIRED Owner",admin:"WIRED Administrator",moderator:"WIRED Moderator"}[p.staff_role];
 const following=state.globalMemberFollowing?.has(String(p.id));
 return '<article class="card global-member-card"><button class="discover-person-result global-member-profile" type="button" data-global-member="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.username||"WIRED member")+'</b>'+aiBotBadge(p)+(staffLabel?'<small>'+staffLabel+'</small>':'')+'<small>'+escapeHTML(p.bio||"WIRED member")+'</small></span><span class="discover-person-open">View profile ‚Üí</span></button><div class="global-member-actions">'+(self?'<span class="hint">Your profile</span>':'<button class="ghost" type="button" data-directory-follow="'+escapeHTML(p.id)+'">'+(following?'Unfollow':'Follow')+'</button><button class="ghost" type="button" data-directory-chat="'+escapeHTML(p.id)+'">Chat</button>')+'</div></article>';
 }).join("")+'</div>'+(state.user&&globalMemberDirectoryRequest?.userId===state.user.id?'<div class="empty">Loading members‚Ä¶</div>':directoryIsCurrent&&state.globalMemberHasMore?'<button class="ghost" id="globalMembersMore">Load more members</button>':members.length?'':'<div class="empty">No matching global profiles found.</div>');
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
 if(search.status==="loading"){host.innerHTML=q?'<div class="empty">Searching members‚Ä¶</div>':'<div class="empty">Loading members‚Ä¶</div>';return;}
 if(search.status==="error"){
  host.innerHTML='<div class="empty">Member search couldn‚Äôt load. <button type="button" class="ghost" id="retryDiscoverPeople">Retry</button></div>';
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
  host.insertAdjacentHTML("beforeend",'<button type="button" class="ghost" id="moreDiscoverPeople" '+(search.pending?'disabled':'')+'>'+(search.pending?'Loading‚Ä¶':search.moreError?'Retry loading more':'Load more members')+'</button>');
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
let wiredHomeSearch={userId:null,query:'',scope:'all'};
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
   <p class="hint" role="status">Loading featured communities‚Ä¶</p>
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
   <button type="button" class="ghost wired-featured-handle" aria-label="Reorder ${escapeHTML(name(id))}. Use the up and down arrow keys or drag." title="Drag to reorder">‚†ø</button>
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
  status.textContent='Saving featured communities‚Ä¶';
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
  const handle=document.createElement('button');handle.type='button';handle.className='ghost';handle.textContent='‚†ø';handle.setAttribute('aria-label','Hold and drag to reorder community; use arrow keys to move');handle.style.cssText='position:absolute;bottom:5px;right:5px;z-index:5;touch-action:none;min-width:36px;min-height:36px;padding:3px;cursor:grab';card.append(handle);
  handle.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const list=cards(),i=list.indexOf(card),j=i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);if(list[j]){grid.insertBefore(card,j<i?list[j]:list[j].nextSibling);save();handle.focus();}});
  card.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||e.target.closest('[data-open-community]'))return;
   const startX=e.clientX,startY=e.clientY,id=e.pointerId;
   drag={card,id,startX,startY,active:false,original:cards()};
   timer=setTimeout(()=>{if(!drag||drag.id!==id)return;drag.active=true;card.style.opacity='.65';card.style.outline='2px solid #ca62ff';card.setPointerCapture(id);},350);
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
 if(wiredHomeSearch.userId!==userId){
  wiredHomeSearch={userId,query:'',scope:'all'};
  state.discoverPeopleQuery='';
 }
 const existingSearch=$('wiredHomeSearch');
 const focused=Boolean(existingSearch&&document.activeElement===existingSearch);
 const selection=focused?[existingSearch.selectionStart,existingSearch.selectionEnd]:null;
 const shortcuts=pinnedCommunitiesMarkup();
 const canManageFeatured=canManageFeaturedCommunities();
 const eligibleCards=new Map(state.communities.filter(community=>eligibleFeaturedCommunity(community)&&!community.is_banned)
  .map(community=>[community.id,community]));
 const featuredCommunities=featuredCommunityList.userId===userId
  ?featuredCommunityList.ids.map(id=>eligibleCards.get(id)).filter(Boolean):[];
 const joinedCommunities=homeCommunityOrder(state.communities.filter(community=>directoryCommunityIsJoined(community,userId)),userId);
 view.innerHTML='<section class="wired-home-search" aria-label="Search WIRED"><label class="field">Search WIRED'+
  '<input type="search" id="wiredHomeSearch" placeholder="Search communities and members" value="'+escapeHTML(wiredHomeSearch.query)+'"></label>'+
  '<div class="wired-home-search-filters" role="group" aria-label="Search categories">'+[['all','All'],['communities','Communities'],['people','Members']].map(([key,label])=>
   '<button type="button" class="ghost" data-home-search-scope="'+key+'" aria-pressed="'+(wiredHomeSearch.scope===key)+'">'+label+'</button>').join('')+'</div></section>'+
  (featuredCommunities.length||canManageFeatured?'<section id="wiredHomeFeatured" aria-labelledby="wiredHomeFeaturedHeading"><div class="wired-community-section-heading"><h2 id="wiredHomeFeaturedHeading">Featured Communities</h2>'+
   (canManageFeatured?'<button type="button" class="ghost small" id="manageFeaturedCommunities">Manage Featured Communities</button>':'')+'</div>'+
   (featuredCommunities.length?communityCards(featuredCommunities):'')+'</section>':'')+
  (joinedCommunities.length||shortcuts?'<section class="wired-home-shortcuts" id="wiredHomeShortcuts" aria-labelledby="wiredHomeJoinedHeading"><h2 id="wiredHomeJoinedHeading"><button type="button" id="openYourCommunities" style="font:inherit;color:inherit;background:none;border:0;padding:0;box-shadow:none;text-align:left;cursor:pointer">Your Communities ‚Ä∫</button></h2>'+
   (joinedCommunities.length?communityCards(joinedCommunities):'')+shortcuts+'</section>':'')+
  '<div class="wired-home-discovery" id="wiredHomeDiscovery">'+
   '<section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2><button type="button" id="openDiscoverCommunities" style="font:inherit;color:inherit;background:none;border:0;padding:0;box-shadow:none;text-align:left;cursor:pointer">Discover Communities ‚Ä∫</button></h2>'+
    '<button type="button" class="ghost small" id="homeCreateCommunity">Create Community</button></div>'+
    '<div id="wiredHomeCommunityResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllCommunities">View All Communities ‚Üí</button></section>'+
   '<section id="wiredHomeMembers"><div class="wired-community-section-heading"><h2>Discover Members</h2></div>'+
    '<div id="discoverPeopleResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllGlobalMembers">View All Members ‚Üí</button></section></div>';
 const input=$('wiredHomeSearch');
 const communityResults=$('wiredHomeCommunityResults');
 function updateDiscovery(){
  const {query,scope}=wiredHomeSearch;
  const communities=scope!=='people',members=scope!=='communities';
  if($('wiredHomeFeatured'))$('wiredHomeFeatured').hidden=!canManageFeatured&&(!communities||Boolean(query.trim()));
  if($('wiredHomeShortcuts'))$('wiredHomeShortcuts').hidden=Boolean(query.trim());
  $('wiredHomeCommunities').hidden=!communities;
  $('wiredHomeMembers').hidden=!members;
  $('wiredHomeDiscovery').classList.toggle('single-column',!communities||!members);
  view.querySelectorAll('[data-home-search-scope]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.homeSearchScope===scope)));
  if(communities){
   const results=homeDiscoveryCommunities(state.communities,query,userId);
   communityResults.innerHTML=results.length?communityCards(results):
    '<p class="hint">'+(query.trim()?'No communities match your search.':'No communities to show yet.')+'</p>';
  }
  if(members){
   state.discoverPeopleQuery=query;
   renderDiscoverPeople();
  }else{
   clearTimeout(discoverPeopleSearchTimer);
   state.discoverPeopleSearch=null;
  }
 }
 input.addEventListener('input',()=>{wiredHomeSearch.query=input.value;updateDiscovery();});
 view.querySelectorAll('[data-home-search-scope]').forEach(button=>button.addEventListener('click',()=>{
  wiredHomeSearch.scope=button.dataset.homeSearchScope;
  updateDiscovery();
 }));
 $('wiredHomeDiscovery').addEventListener('click',openHomeCommunity);
 $('wiredHomeFeatured')?.addEventListener('click',openHomeCommunity);
 $('manageFeaturedCommunities')?.addEventListener('click',openFeaturedCommunitiesManager);
 bindHomeCommunityOrder($('wiredHomeShortcuts')?.querySelector('.amino-community-grid'),userId);
 $('wiredHomeShortcuts')?.addEventListener('click',openHomeCommunity);
 $('openYourCommunities')?.addEventListener('click',()=>nav('your-communities'));
 $('homeCreateCommunity').onclick=()=>nav('create');
 $('viewAllCommunities').onclick=()=>{
  if(wiredHomeSearch.query.trim())allCommunitySearch={userId,query:wiredHomeSearch.query,joinedOnly:false};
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
 updateDiscovery();
 if(focused){input.focus({preventScroll:true});if(selection[0]!=null)input.setSelectionRange(...selection);}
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
async function equipGlobalStoreItem(id){
 try{
  const {data:slot,error}=await sb.rpc('equip_my_profile_cosmetic',{p_item_id:id});
  if(error)throw error;
  await Promise.all([loadProfile(),loadGlobalStore()]);
  const field={frame:'equipped_frame_item_id',nameplate:'equipped_nameplate_item_id',theme:'equipped_theme_item_id'}[slot];
  if(!field||String(state.profile?.[field])!==String(id))throw new Error('Cosmetic selection could not be verified. Please reload.');
  toast('New '+slot+' equipped. Previous '+slot+' replaced.');
  render();
 }catch(e){toast(errorText(e));}
}
async function toggleGlobalStoreCosmetic(id,button){
 const wasUnequip=button?.textContent?.trim()==='Unequip';
 if(button){button.disabled=true;button.textContent='Updating‚Ä¶';}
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
async function unequipGlobalStoreItem(id){
 try{
  const item=(state.globalStoreItems||[]).find(x=>String(x.id)===String(id));
  if(!item)throw new Error('Cosmetic not found. Reload the store.');
  const key=String(item.sku||'')+' '+String(item.name||'');
  const slot=/frame/i.test(key)?'frame':/nameplate/i.test(key)?'nameplate':/theme/i.test(key)?'theme':null;
  if(!slot)throw new Error('This item has no profile cosmetic slot.');
  const {data,error}=await sb.rpc('unequip_my_profile_cosmetic_slot',{p_slot:slot});
  if(error)throw error;
  const field={frame:'equipped_frame_item_id',nameplate:'equipped_nameplate_item_id',theme:'equipped_theme_item_id'}[slot];
  // The authenticated RPC is the authoritative mutation. Keep the local profile
  // in sync immediately; a cached profile SELECT must not report false failure.
  if(state.profile)state.profile[field]=null;
  render();
  toast('Profile '+slot+' unequipped.');
  // Refresh inventory without overwriting the just-confirmed profile mutation.
  await Promise.all([loadGlobalStore(),loadProfile()]).catch(e=>console.warn('Cosmetic refresh failed',e));
  if(state.page==="store"||state.page==="profile")render();
 }catch(e){toast(errorText(e));}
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
 const banner=profileArtworkUrl(item,'banner');
 const citrus=type==='citrus-frame'||type==='citrus-nameplate';
 if(citrus)return '<img class="store-cosmetic-image" src="assets/profile/citrus/'+type.slice('citrus-'.length)+'.webp'+(type==='citrus-frame'?'?v=slim-1':'')+'" alt="" loading="lazy">';
 const artwork=banner||profileArtworkUrl(item,'background');
 if(artwork)return '<img class="store-cosmetic-image '+(banner?'store-cosmetic-banner':'store-cosmetic-background')+'" src="'+artwork+'" alt="" loading="lazy">';
 const kind=/frame$/.test(type)?'frame':/nameplate$/.test(type)?'nameplate':/theme$|orange-fruit$/.test(type)?'theme':/hoodie$|apparel$/.test(type)?'apparel':'generic';
 const known=['citrus-frame','citrus-nameplate','emo-kitty-frame','emo-kitty-nameplate','emo-kitty-theme','glitched-frame','glitched-nameplate','glitched-theme','thorn-garden-frame','thorn-garden-nameplate','thorn-garden-theme','black-rose-frame','black-rose-nameplate','black-rose-theme','orange-frame','orange-nameplate','orange-fruit','frostbound-frame','frostbound-nameplate','frostbound-theme','inferno-frame','inferno-nameplate','inferno-theme','moonlit-frame','shinobi-frame','shinobi-nameplate','shadow-ninja-theme','kitsune-hoodie'].includes(type);
 if(known)return storeCosmeticArt(type);
 const title=escapeHTML(item?.name||'WIRED cosmetic');
 const symbol=kind==='frame'?'‚ú¶':kind==='nameplate'?'‚óÜ':kind==='theme'?'‚óà':'‚úß';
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
 return '<span class="profile-portrait '+frame+'">'+photo+accountPresenceMarkup(userId)+'</span>';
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
 if(type==='frostbound-nameplate'||type==='inferno-nameplate')return '<div class="store-preview-nameplate '+type+'">'+(type==='frostbound-nameplate'?'‚ùÑ FROSTBOUND':'üî• INFERNO')+' <small>WIRED</small></div>';
 if(type==='frostbound-theme'||type==='inferno-theme')return '<div class="store-preview-profile '+type+'"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">A</span><div><b>anthrax</b><small>'+ (type==='frostbound-theme'?'Frostbound':'Inferno')+' profile</small></div></div></div>';
 if(type==='moonlit-frame')return '<div class="store-preview-avatar moonlit-frame"></div>';
 if(type==='shinobi-frame')return '<div class="store-preview-avatar shinobi-frame"></div>';
 if(type==='shinobi-nameplate')return '<div class="store-preview-nameplate shinobi-nameplate">‚õ© SHINOBI <small>WIRED</small></div>';
 if(type==='shadow-ninja-theme')return '<div class="store-preview-profile shadow-ninja-theme"><div class="store-preview-cover">‚òæ</div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">Âøç</span><div><b>SHADOW NINJA</b><small>Global profile</small></div></div></div>';
 if(type==='kitsune-hoodie')return '<div class="store-preview-hoodie"><div class="hoodie-ears">‚ñ≤„ÄÄ‚ñ≤</div><div class="hoodie-body">ü¶ä</div><small>KITSUNE</small></div>';
 if(type==='black-rose-frame')return '<div class="store-preview-avatar black-rose-frame"></div>';
 if(type==='black-rose-nameplate')return '<div class="store-preview-nameplate black-rose-nameplate">Black Rose</div>';
 if(type==='black-rose-theme')return '<div class="store-preview-profile black-rose-theme"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar black-rose-frame" aria-hidden="true">W</span><div><b>Black Rose</b></div></div></div>';
 if(type==='orange-frame')return '<div class="store-preview-avatar orange-fruit-frame"></div>';
 if(type==='frame')return '<div class="store-preview-avatar equipped-neon-frame"></div>';
 if(type==='orange-nameplate')return '<div class="store-preview-nameplate orange-fruit-nameplate"><span>üçÉ</span> WIRED <small>@anthrax</small><span>üçä</span></div>';
 if(type==='nameplate')return '<div class="store-preview-nameplate equipped-nameplate">WIRED <small>@anthrax</small></div>';
 if(type==='orange-fruit')return '<div class="store-preview-profile equipped-profile-theme orange-fruit-preview">'+orangeGroveBanner("store-preview-cover")+'<div class="store-preview-profile-head"><span class="store-preview-mini-avatar">üçä</span><div><b>WIRED MEMBER</b><small>Global profile</small></div></div><div class="store-preview-bio"><i></i><i></i></div></div>';
  if(type==='theme')return '<div class="store-preview-profile equipped-profile-theme"><div class="store-preview-cover"></div><div class="store-preview-profile-head"><span class="store-preview-mini-avatar">A</span><div><b class="equipped-violet-theme">anthrax</b><small>Global profile</small></div></div><div class="store-preview-bio"><i></i><i></i></div></div>';
 return '<span class="cosmetic-preview-generic">‚ú¶</span>';
}
function yokaiAccessoryOverlay(items,pet){
 const skus=new Set((items||[]).map(x=>String(x.global_store_items?.sku||x.sku||'')));
 const piece=(sku,art,style)=>skus.has(sku)?'<span title="'+escapeHTML(sku.replace(/pet-/g,'').replace(/-/g,' '))+'" style="position:absolute;'+style+';font-size:clamp(20px,5vw,34px);line-height:1;filter:drop-shadow(0 2px 6px #000);pointer-events:none">'+art+'</span>':'';
 const species=String(pet?.pet_species?.slug||pet?.pet_key||pet?.species?.slug||'').toLowerCase();
 const eclipse=''; // Eclipse Halo visual effect disabled at user's request.
 return '<span class="yokai-accessory-layer" style="position:absolute;inset:0;pointer-events:none;z-index:3">'+
 eclipse+
 piece('pet-ear-crown','üîî','top:3%;left:50%;transform:translateX(-50%)')+
 piece('pet-bunny-ears','ü¶ä','top:0;right:17%')+
 piece('pet-bow-collar','‚õìÔ∏è','bottom:28%;left:50%;transform:translateX(-50%)')+
 piece('pet-star-collar','üßø','bottom:26%;left:52%')+
 piece('pet-rubber-duck','ü™Ü','bottom:5%;right:10%')+
 piece('pet-crystal-ball','üîÆ','bottom:5%;left:8%')+
 piece('pet-cloud-bed','‚ö∞Ô∏è','bottom:0;left:35%')+
 piece('pet-mushroom-house','‚õ©Ô∏è','bottom:2%;right:2%')+'</span>';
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
 return '<article class="card store-item"><a class="yokai-background-preview" href="'+art+'" target="_blank" rel="noopener" aria-label="Preview '+escapeHTML(item.name)+'">'+image+'</a><h3>'+escapeHTML(item.name)+'</h3><p>'+escapeHTML(description)+'</p><div class="store-item-buy"><b>‚óâ '+Number(item.price_points).toLocaleString()+' points</b><button class="primary" data-store-buy="'+escapeHTML(item.id)+'" '+(owned||Number(state.globalStoreBalance)<Number(item.price_points)?'disabled':'')+'>'+(owned?'Owned':'Purchase')+'</button></div></article>';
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
  return '<article class="store-purchase-row pet-merch-inventory"><img class="yokai-background-thumb" src="'+yokaiBackgroundUrl(item.sku)+'" alt="" loading="lazy"><div><b>'+escapeHTML(item.name)+'</b><small>'+(isEquipped?'Equipped':'Owned')+'</small></div><div class="yokai-wardrobe-actions"><button type="button" class="ghost" data-yokai-background-item="'+itemId+'" '+(isEquipped?'data-unequip ':(!yokaiBackgroundTarget?'disabled':''))+'>'+(isEquipped?'Unequip':'Equip to yokai')+'</button><button type="button" class="ghost" data-store-recycle="'+escapeHTML(purchase.id)+'">Recycle ¬∑ +'+refund.toLocaleString()+' points</button></div></article>';
 }).join('');
 return '<section class="store-purchases" id="myYokaiBackgrounds" tabindex="-1"><div class="section-head"><h2>My Backgrounds</h2></div>'+picker+(rows||'<p class="empty">You haven‚Äôt purchased a background yet.</p>')+'</section>';
}
function petStoreEmoji(item){
 const sku=String(item?.sku||"");
 return ({'pet-ear-crown':'üîî','pet-bunny-ears':'ü¶ä','pet-rainbow-halo':'üåë','pet-bow-collar':'‚õìÔ∏è','pet-star-collar':'üßø','pet-rubber-duck':'ü™Ü','pet-crystal-ball':'üîÆ','pet-cloud-bed':'‚ö∞Ô∏è','pet-mushroom-house':'‚õ©Ô∏è' ,'sanctuary-bundle':'ü™¶','yokai-plushie':'üëª'})[sku]||'üïØÔ∏è';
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
 if(button){button.disabled=true;button.textContent="Equipping‚Ä¶";}
 try{const {error}=await sb.rpc("equip_pet_store_item",{p_pet_id:petId,p_item_id:itemId});if(error)throw error;await loadPetParadise();toast("Yokai merchandise equipped! ‚ú®");render();}
 catch(e){toast(errorText(e));if(button){button.disabled=false;button.textContent="Equip to yokai";}}
}
let wiredStoreSection='home';
try{const savedStoreSection=sessionStorage.getItem('wired:storeSection');if(['home','profile','yokai','gifts'].includes(savedStoreSection))wiredStoreSection=savedStoreSection;}catch(e){}
const WIRED_FRIEND_GIFTS=[
 ['coffee','‚òï','Coffee',15],['cookie','üç™','Cookie',15],['cake','üç∞','Cake',20],
 ['pizza','üçï','Pizza',20],['burger','üçî','Burger',25],['sushi','üç£','Sushi',25],
 ['cocktail','üçπ','Cocktail',25],['mocktail','üç∏','Mocktail',25],['dinner','üçΩÔ∏è','Dinner',30],
 ['flowers','üíê','Flower Bouquet',90],['roses','üåπ','Roses',90],['chocolates','üç´','Chocolate Box',90],
 ['teddy','üß∏','Teddy Bear',90],['heart','üíù','Heart Gift',90],['champagne','üçæ','Champagne',150],
 ["doughnut","üç©","Doughnut",15],
 ["ice_cream","üç¶","Ice Cream",20],
 ["cupcake","üßÅ","Cupcake",20],
 ["bubble_tea","üßã","Bubble Tea",25],
 ["ramen","üçú","Ramen",30],
 ["red_wine","üç∑","Red Wine",30],
 ["withered_rose","ü•Ä","Withered Rose",45],
 ["gothic_candle","üïØÔ∏è","Gothic Candle",60],
 ["crystal_ball","üîÆ","Crystal Ball",120],
 ["precious_gem","üíé","Precious Gem",1000],
 ["diamond_ring","üíç","Diamond Ring",1500],
 ["royal_crown","üëë","Royal Crown",3500]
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
  status.textContent="Loading wishlist‚Ä¶";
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
  heading.textContent="Recipient‚Äôs Wishlist";
  const message=document.createElement("p");
  message.className="hint";
  message.setAttribute("role","status");
  message.textContent="Loading wishlist‚Ä¶";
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
  let message=accept?'Gift accepted! Points added to your account.':'Gift rejected. Returned to sender‚Äôs gift inventory.';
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
function renderGlobalStore(){
 const v=$('view');
 if(!state.user){v.innerHTML='<div class="section-head"><h2>Global Store</h2></div><div class="card"><p>Log in to browse the WIRED-wide store and use your points.</p><button class="primary" id="storeLoginBtn">Log in</button></div>';v.querySelector('#storeLoginBtn')?.addEventListener('click',openAuth);return;}
 const showProfile=wiredStoreSection==='profile';
 const showYokai=wiredStoreSection==='yokai';
 const showGifts=wiredStoreSection==='gifts';
 const petItems=showYokai?state.globalStoreItems.filter(x=>x.category==="Yokai Backgrounds")
  .sort((a,b)=>Number(a.price_points)-Number(b.price_points)||Number(a.sort_order||0)-Number(b.sort_order||0)):[];
 const profileItems=showProfile?state.globalStoreItems.filter(x=>!String(x.category||"").startsWith("Yokai ")):[];
 const purchases=state.globalStorePurchases||[];
 const ownedItemIds=new Set(purchases.map(p=>String(p.item_id)));
 const petPurchases=showYokai?purchases.filter(p=>String(p.global_store_items?.category||"").startsWith("Yokai ")&&p.global_store_items.category!=="Yokai Backgrounds"):[];
 const backgroundPurchases=showYokai?purchases.filter(p=>p.global_store_items?.category==="Yokai Backgrounds"):[];
 const profilePurchases=showProfile?purchases.filter(p=>!String(p.global_store_items?.category||"").startsWith("Yokai ")):[];
 const petShop=petItems.length?'<section class="store-category-section"><div class="section-head"><h2>Yokai Backgrounds</h2><button type="button" class="ghost" data-open-yokai-backgrounds>My Backgrounds ‚Üì</button></div><div class="store-grid">'+petItems.map(item=>yokaiBackgroundCard(item,ownedItemIds.has(String(item.id)))).join('')+'</div></section>':'';
 const profileShop=profileItems.length?'<section class="store-category-section"><div class="section-head"><div><h2>‚ú® Profile Cosmetics</h2><p class="hint">Customize your global profile.</p></div></div><div class="store-grid">'+profileItems.map(item=>'<article class="card store-item"><div class="store-item-art store-art-'+storeCosmeticType(item)+'">'+storeItemArt(item)+'<span class="store-preview-caption">PROFILE PREVIEW</span></div><span class="pill">'+escapeHTML(item.category||'Digital item')+'</span><h3>'+escapeHTML(item.name)+'</h3><p>'+escapeHTML(item.description||'')+'</p><div class="store-item-buy"><b>‚óâ '+Number(item.price_points)+' points</b><button class="primary" data-store-buy="'+escapeHTML(item.id)+'" '+(ownedItemIds.has(String(item.id))||Number(state.globalStoreBalance)<Number(item.price_points)?'disabled':'')+'>'+(ownedItemIds.has(String(item.id))?'Owned':'Purchase')+'</button></div></article>').join('')+'</div></section>':'';
 const isYokaiItemEquipped=(itemId,petId)=>{const sku=(state.globalStoreItems||[]).find(i=>String(i.id)===String(itemId))?.sku;return (state.petEquipment||[]).some(e=>String(e.pet_id)===String(petId)&&(String(e.item_id||'')===String(itemId)||!!sku&&String(e.global_store_items?.sku||e.sku||'')===String(sku)));};
 const petInventory=showYokai?(petPurchases.length?petPurchases.map(p=>'<article class="store-purchase-row pet-merch-inventory"><span class="store-purchase-icon pet-inventory-emoji">'+petStoreEmoji({sku:p.global_store_items?.sku})+'</span><div><b>'+escapeHTML(p.global_store_items?.name||'Yokai merchandise')+'</b><small>'+escapeHTML(p.global_store_items?.description||'')+'</small>'+yokaiCompanionPicker(state.userPets||[],{name:'equip-'+p.item_id,label:'Equip to',selected:state.userPets?.[0]?.id,attributes:'data-yokai-target="'+escapeHTML(p.item_id)+'"'})+'</div><div class="yokai-wardrobe-actions"><button class="ghost" data-pet-equip-item="'+escapeHTML(p.item_id)+'" '+(!(state.userPets||[]).length||isYokaiItemEquipped(p.item_id,state.userPets[0]?.id)?'disabled':'')+'>'+(isYokaiItemEquipped(p.item_id,state.userPets[0]?.id)?'Equipped':'Equip to yokai')+'</button>'+('<button class="ghost" data-store-recycle="'+escapeHTML(p.id)+'">Recycle ¬∑ +'+Math.floor(Math.max(0,Number(p.price_points)||0)*.25)+' points</button>')+'</div></article>').join(''):'<div class="empty">Your yokai wardrobe is empty. Choose a charm or relic above!</div>'):'';
 const equippedProfileIds=new Set([state.profile?.equipped_frame_item_id,state.profile?.equipped_nameplate_item_id,state.profile?.equipped_theme_item_id,state.profile?.equipped_banner_item_id,state.profile?.equipped_background_item_id,state.profile?.equipped_chat_bubble_item_id].filter(Boolean).map(String));
 const profileInventory=showProfile?(profilePurchases.length?profilePurchases.map(p=>'<article class="store-purchase-row profile-purchase-row purchase-'+storeCosmeticType(p.global_store_items||p)+'"><span class="store-purchase-icon">'+storeItemArt(p.global_store_items||p)+'</span><div><b>'+escapeHTML(p.global_store_items?.name||'WIRED store item')+'</b><small>'+escapeHTML(p.global_store_items?.description||'')+'</small></div><button class="ghost" data-store-equip="'+escapeHTML(p.item_id)+'" '+(equippedProfileIds.has(String(p.item_id))?'aria-label="Unequip item"':'')+'>'+(equippedProfileIds.has(String(p.item_id))?'Unequip':'Equip')+'</button>'+('<button class="ghost" data-store-recycle="'+escapeHTML(p.id)+'">Recycle ¬∑ +'+Math.floor(Math.max(0,Number(p.price_points)||0)*.25)+' points</button>')+'</article>').join(''):'<div class="empty">No profile cosmetics purchased yet.</div>'):'';
 const storeHome='<div class="wired-store-choices"><button type="button" class="wired-store-choice" data-store-section="profile"><span class="wired-store-choice-icon">‚ú¶</span><strong>Profile Cosmetics</strong><small>Themes, banners, backgrounds, frames &amp; nameplates</small><span>Browse ‚Üí</span></button><button type="button" class="wired-store-choice" data-store-section="yokai"><span class="wired-store-choice-icon">‚òØ</span><strong>Yokai Backgrounds</strong><small>Spooky scenes for your companions</small><span>Browse ‚Üí</span></button><button type="button" class="wired-store-choice" data-store-section="gifts"><span class="wired-store-choice-icon">üéÅ</span><strong>Gifts</strong><small>Send gifts to any WIRED member</small><span>Browse ‚Üí</span></button></div>';
 const back='<button type="button" class="ghost wired-store-back" data-store-section="home">‚Üê All Shop Categories</button>';
 const inventoryProfile='<section class="store-purchases"><div class="section-head"><h2>‚ú® My Profile Purchases</h2><span>Your account inventory</span></div>'+profileInventory+'</section>';
 const inventoryYokai='<section class="store-purchases"><div class="section-head"><div><h2>üêæ Yokai Wardrobe</h2><span>Choose a companion to equip each item to.</span></div></div>'+petInventory+'</section>';
 const giftShop=showGifts?('<section class="card wired-gift-shop"><div class="section-head"><h2>üéÅ Gifts</h2></div><p>Purchase gifts first and save them in your gift inventory. Send gifts to any WIRED member, without following or friendship requirements. Recipients receive the gift value plus a 10% bonus when accepted.</p><form id="purchaseFriendGiftForm"><label class="field">Choose a gift<select id="giftTypeSelect" required>'+WIRED_FRIEND_GIFTS.map(g=>'<option value="'+g[0]+'">'+g[1]+' '+g[2]+' ¬∑ '+g[3]+' points</option>').join('')+'</select></label><div class="wired-gift-grid">'+WIRED_FRIEND_GIFTS.map(g=>'<button type="button" class="wired-gift-tile" data-select-gift="'+g[0]+'"><span>'+g[1]+'</span><strong>'+g[2]+'</strong><small>'+g[3]+' points</small></button>').join('')+'</div><p class="hint" id="friendGiftPrice"></p><button type="submit" class="primary">Purchase gift</button></form><details id="myGiftWishlist"><summary>My Gift Wishlist</summary><p class="hint">Members who can send you gifts can see your picks.</p><div class="wired-gift-grid" data-gift-wishes></div><p class="hint" role="status"></p></details><section class="wired-returned-gifts"><h3>üéÅ My Gift Inventory</h3><p class="hint">Purchased and rejected gifts are stored here. Sending a gift costs no additional points.</p><label class="field">Send inventory gift to member<select id="giftFriendRecipient"><option value="">Choose a recipient</option>'+(wiredGiftTarget&&!wiredGiftFriends.some(f=>f.id===wiredGiftTarget.id)?'<option value="'+escapeHTML(wiredGiftTarget.id)+'">'+escapeHTML(wiredGiftTarget.username)+' (selected profile)</option>':'')+wiredGiftFriends.map(f=>'<option value="'+escapeHTML(f.id)+'">'+escapeHTML(f.username)+'</option>').join('')+'</select></label><section id="recipientGiftWishlist" hidden></section><div class="wired-gift-grid">'+(wiredGiftInventory.map(g=>'<article class="wired-gift-tile"><span>'+escapeHTML(g.gift_emoji)+'</span><strong>'+escapeHTML(g.gift_name)+'</strong><small>Purchased for '+Number(g.base_points)+' points</small><button type="button" class="ghost" data-resend-gift="'+escapeHTML(g.id)+'">Send gift</button><button type="button" class="ghost" data-recycle-gift="'+escapeHTML(g.id)+'">Recycle ¬∑ +'+giftRecycleRefund(g).toLocaleString()+' points</button></article>').join('')||'<p class="hint">Your gift inventory is empty.</p>')+'</div></section></section>'):'';
 const contents=showProfile?back+(profileShop||'<div class="empty">No profile cosmetics available yet.</div>')+inventoryProfile:showYokai?back+(petShop||'<div class="empty">No yokai backgrounds available yet.</div>')+yokaiBackgroundInventory(backgroundPurchases)+(petPurchases.length?inventoryYokai:''):showGifts?back+giftShop:storeHome;
 v.innerHTML='<div class="store-heading"><div class="section-head"><div><span class="pill">APP-WIDE STORE</span><h2>WIRED Global Store</h2><p>Choose a shop category to browse its products.</p></div><button type="button" class="store-wallet store-wallet-history" aria-label="View points transaction history" title="View points earned and spent"><span>Your points</span><b>‚óâ '+Number(state.globalStoreBalance||0)+'</b></button></div></div>'+contents;
 v.querySelector('#purchaseFriendGiftForm')?.addEventListener('submit',purchaseFriendGift);
 if(wiredGiftTarget){const recipient=v.querySelector('#giftFriendRecipient');if(recipient)recipient.value=wiredGiftTarget.id;}
 v.querySelectorAll('[data-recycle-gift]').forEach(button=>button.addEventListener('click',()=>recycleInventoryGift(button.dataset.recycleGift,button)));
 v.querySelectorAll('[data-resend-gift]').forEach(button=>button.addEventListener('click',()=>resendReturnedGift(button.dataset.resendGift)));
 v.querySelector('#giftTypeSelect')?.addEventListener('change',updateGiftPrice);
 v.querySelectorAll('[data-select-gift]').forEach(button=>button.addEventListener('click',()=>{const select=v.querySelector('#giftTypeSelect');if(select){select.value=button.dataset.selectGift;updateGiftPrice();}v.querySelectorAll('[data-select-gift]').forEach(tile=>tile.classList.toggle('selected',tile===button));}));
 if(wiredStoreSection==='gifts'){updateGiftPrice();mountGiftWishlists(v);}
 v.querySelector('.store-wallet-history')?.addEventListener('click',()=>void openPointsHistory());
 v.querySelectorAll('[data-store-section]').forEach(b=>b.addEventListener('click',()=>{wiredStoreSection=b.dataset.storeSection;if(wiredStoreSection!=='gifts')wiredGiftTarget=null;try{sessionStorage.setItem('wired:storeSection',wiredStoreSection);}catch(e){}saveWiredRoute();if(wiredStoreSection==='gifts')Promise.all([loadGiftFriends(),loadReturnedGiftInventory()]).then(()=>{if(state.page==='store'&&wiredStoreSection==='gifts')renderGlobalStore()}).catch(e=>toast(errorText(e)));renderGlobalStore();}));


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
  e.preventDefault();const name=input.value.trim();if(!name||name.length>24){toast("Enter a name of 1‚Äì24 characters.");return;}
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
   const btn=e.currentTarget.querySelector('[type="submit"]');btn.disabled=true;btn.textContent="Saving‚Ä¶";
   const {data,error}=await sb.from("user_pets").update({nickname:name}).eq("id",petId).eq("owner_id",state.user.id).select("id");
   if(error||!data?.length){toast(errorText(error||new Error("Could not save companion name.")));btn.disabled=false;btn.textContent="Save name";return;}
   close();await loadPetParadise();render();toast("Your companion is now named "+name+"!");
  };
  overlay.querySelector("#yokaiNewNameInput").focus();
 };
 overlay.innerHTML='<div class="yokai-acquisition-box" role="dialog" aria-modal="true" aria-label="New Yokai companion"><h2>Congratulations!</h2><p>You‚Äôve befriended a '+title+'. Would you like to name your new companion?</p><div class="yokai-acquisition-actions"><button type="button" class="ghost" id="yokaiNameLater">Not now</button><button type="button" class="primary" id="yokaiNameNow">Yes, name them</button></div></div>';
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
 if(button){button.disabled=true;button.textContent="Adopting‚Ä¶";}
 let petId;
 try{
  const data=await wiredPurchaseOnce('adoption',{species_slug:slug,nickname:species.name});
  petId=data.pet_id;
 }catch(e){
  if(state.user?.id===userId)toast(errorText(e)+" Check My Yokai and your points history before retrying.");
  if(button){button.disabled=false;button.textContent=species.adoption_cost?"Adopt ¬∑ "+species.adoption_cost+" pts":"Adopt for free";}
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
const YOKAI_WHISPERS={"Kodama":["The roots remember every footstep.","The forest has been listening.","Do not wake what sleeps beneath the bark."],"Zashiki-warashi":["I heard someone breathing in the empty room.","Will you stay? The others never do.","The house remembers those who leave."],"Kappa":["The river is deeper than it looks.","Come closer. The water is lovely.","I know what waits beneath the surface."],"Kitsune":["You believe everything I tell you? How delightful.","One of my faces is telling the truth.","A secret for a secret, little mortal."],"Bakeneko":["The shadows obey me better than you do.","Did you hear the voice behind you?","I have worn many faces before this one."],"Oni":["Do not mistake patience for mercy.","I hunger for a worthy challenge.","Even mountains tremble when I wake."],"Yatagarasu":["Three paths lie ahead. Two end in darkness.","I have seen the omen already.","The sky remembers what you have forgotten."],"Tengu":["Pride is a blade. Yours is dull.","The mountain has judged you.","Earn my respect, or face the wind."],"Yuki-onna":["The snow will keep your secrets forever.","Your breath is so wonderfully fragile.","Silence is prettiest beneath the ice."],"Nurikabe":["There is no way around me.","The road behind you has vanished.","I can wait longer than you can."],"Rokurokubi":["I saw what you hid after midnight.","Your window was open last night.","There is nowhere my gaze cannot reach."],"Jorogumo":["Every thread leads back to me.","Struggle if you wish. It amuses me.","My web has room for one more secret."],"Nekomata":["The dead have excellent stories.","My second tail knows your secrets.","The candles flicker when I am pleased."],"Kasa-obake":["Did that shadow just blink?","Rain hides the loveliest screams.","Peekaboo. I was behind you all along."],"Shinigami":["Your time is borrowed.","I can hear the silence between your heartbeats.","Every name finds its way into my ledger."],"Amabie":["The tide brings a warning tonight.","Some futures should remain beneath the waves.","I have seen what the sea will claim."],"Gashadokuro":["The bones beneath the earth are restless.","I hear the living from miles away.","My hunger outlives empires."],"Ushi-oni":["The shore is no place for the careless.","The black tide rises for me.","I do not forgive trespassers."],"Onry≈ç":["Betrayal echoes beyond the grave.","I have not forgotten a single face.","Revenge is patient. So am I."],"Komainu":["The shrine is watching through my eyes.","One step closer, and be judged.","My oath was carved in stone."],"Futakuchi-onna":["One mouth smiles. The other hungers.","Did you hear my hair whisper?","There is never enough to satisfy me."],"Kamaitachi":["Too slow. The wind already cut you.","I dance where blades cannot be seen.","Hear that? The storm is laughing."],"Nurarihyon":["You seem surprised to find me here.","This house has always been mine.","Do sit. I insist."],"Sasquatch":["I have watched you from the tree line.","The wilderness keeps its own laws.","You are not alone among these trees."],"Yeti":["The mountain has no mercy.","I can smell fear through the snow.","Even the blizzard knows my name."]};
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
 return '<div class="pet-stat"><strong>Care bond ¬∑ '+milestone.label+'</strong>'+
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
  feed: "ü•© Feed",
  play: "‚öîÔ∏è Train",
  rest: "üåô Rest"
};
const pendingYokaiCare = new Set();

function yokaiCareButtonStatus(petId, action) {
  const key = petId + ":" + action;
  if(pendingYokaiCare.has(key))return {disabled:true,label:"Working‚Ä¶"};
  const remaining = yokaiRechargeLabel(state.yokaiCareRecharges?.[key]);
  return {disabled:Boolean(remaining),label:remaining ? "Ready in "+remaining.replace(/^00:/,"") : "Ready"};
}

function yokaiCareButtonsMarkup(petId) {
  return Object.entries(yokaiCareActions).map(([action,label])=>{
    const status = yokaiCareButtonStatus(petId,action);
    return '<button type="button" class="pet-action" data-pet-care="'+escapeHTML(petId)+'" data-action="'+action+'"'+(status.disabled?' disabled':'')+'>'+label+'<br><span data-care-status>'+status.label+'</span></button>';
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
      .select("points_awarded").eq("pet_id",id).eq("action_type",action)
      .order("created_at",{ascending:false}).limit(1);
    if(state.user?.id!==owner)return;
    const reward=careHistoryError?null:careHistory?.[0]?.points_awarded;
    const message=action==="feed"?"Yum! Your pet enjoyed its snack.":action==="play"?"Training complete!":"Your pet is feeling refreshed.";
    toast(message+(reward!=null&&Number.isFinite(Number(reward))?" +"+Number(reward)+" WIRED points! ‚ú®":" Points awarded to your wallet."));
  }catch(e){
    if(state.user?.id===owner)toast(errorText(e));
  }finally{
    pendingYokaiCare.delete(key);
    updateYokaiCareButtons();
  }
}
async function invokeEternalYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking eternal skill‚Ä¶";}
 try{
  const {data,error}=await sb.rpc("invoke_eternal_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"‚ú¶ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP ¬∑ +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);render();
  toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 7 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeAscendantYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking ascendant skill‚Ä¶";}
 try{
  const {data,error}=await sb.rpc("invoke_ascendant_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"‚ú¶ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP ¬∑ +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);render();
  toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 5 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeEvolvedYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking awakened skill‚Ä¶";}
 try{
  const {data,error}=await sb.rpc("invoke_evolved_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  yokaiSpeech.set(String(id),"‚ú¶ "+data.skill+" unleashed! +"+Number(data.xp||0)+" XP ¬∑ +"+Number(data.points||0)+" points");
  await Promise.all([loadPetParadise(),loadGlobalStore()]);
  render();toast(data.skill+" activated! +"+Number(data.points||0)+" points. Skill recharges in 3 hours.");
 }catch(e){await loadPetParadise().catch(()=>{});render();toast(errorText(e));}
}
async function invokeYokaiSkill(id,button){
 if(button){button.disabled=true;button.textContent="Invoking‚Ä¶";}
 try{
  const {data,error}=await sb.rpc("invoke_yokai_skill",{p_pet_id:id});
  if(error)throw error;
  const pet=(state.userPets||[]).find(p=>String(p.id)===String(id));
  const skill=data?.skill||pet?.pet_species?.ability_name||"Yokai skill";
  yokaiSpeech.set(String(id),"‚ú¶ "+skill+" unleashed! "+(data?.critical?"A rare omen magnifies its power. ":"")+"+"+Number(data?.xp||0)+" XP ¬∑ +"+Number(data?.points||0)+" points"+(data?.energy?" ¬∑ +"+data.energy+" energy":"")+(data?.happiness?" ¬∑ +"+data.happiness+" happiness":"")+(data?.fullness?" ¬∑ +"+data.fullness+" fullness":""));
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
  if(button){button.disabled=true;button.textContent="Releasing‚Ä¶";}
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
function yokaiPortraitUrl(name,slug,evolved){
  const keys=[slug,name].filter(Boolean).map(value=>String(value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,""));
  const base="./assets/yokai/";
  const gifs={
    "makuwaurinobakemono":"makuwauri no bakemono.GIF",
    "tsutsugamushi":"tsutsugamushi.GIF",
    "jinmenken":"jinmenken.GIF",
    "akamanto":"aka manto.GIF",
    "betobetosan":"betobeto-san.GIF",
    "dodomeki":"dodomeki.GIF",
    "nureonna":"nure-onna.GIF",
    "kejoro":"kejoÃÑroÃÑ.GIF",
    "kejoroÃÑ":"kejoÃÑroÃÑ.GIF",
    "keukegen":"keukegen.GIF",
    "nuppeppo":"nuppeppoÃÑ.GIF",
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
    "onryo":"onryoÃÑ.GIF",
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
    ? '<span class="yokai-test-subject"><span class="yokai-test-subject-icon" aria-hidden="true">‚ò£Ô∏é</span> <span class="yokai-test-subject-label">Test Subject</span></span>'
    : '';
}

function yokaiCompanionPortrait(pet){
 const species=pet?.pet_species||{};
 const portrait=yokaiPortraitUrl(species.name,species.slug,Number(pet?.level)>=Number(species.evolution_level||15));
 return portrait?'<img src="'+escapeHTML(portrait)+'" alt="" loading="lazy">':'<span aria-hidden="true">‚òæ</span>';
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
    ].filter(Boolean).join(' ¬∑ ');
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
const yokaiSpeciesSkillNames = {"tsutsugamushi":["Crescent Lash","Pestilent Bite","Plague Frenzy"],"makuwauri no bakemono":["Crescent Cleave","Harvest Fury","Cursed Samurai‚Äôs Wrath"],"makuwauri-no-bakemono":["Crescent Cleave","Harvest Fury","Cursed Samurai‚Äôs Wrath"],"jinmenken": ["Toxic Flatulence", "Unholy Howl", "Pestilent Miasma"], "aka manto": ["Scarlet Deception", "Curse of the Red Cloak", "Final Choice"], "aka-manto": ["Scarlet Deception", "Curse of the Red Cloak", "Final Choice"]};
const yokaiEvolutionSkillDescriptions = {
  "makuwauri no bakemono":["Sweeps its katana in a crescent arc.","Unleashes a furious series of golden slashes.","Channels its final awakening into a devastating sword strike."],
  "tsutsugamushi":["Sweeps its crescent tail at the opponent.","Delivers a venomous mandible bite.","Unleashes a frenzy of mandible and tail strikes."],
  "jinmenken": ["Releases a foul green cloud that overwhelms its opponent.", "Unleashes a chilling human-like howl.", "Engulfs its opponent in a devastating cloud of pestilent vapor."],
  "aka manto": ["Conjures deceptive crimson and blue illusions to strike from an unexpected direction.", "Unfurls its cursed mantle in a powerful wave of crimson energy.", "Unleashes the full power of its final awakening in a devastating crimson strike."],
  "betobeto-san": ["A second pair of footsteps joins its own, tracking whoever dares look back.", "The whole road goes quiet except for a single step that lands just behind you.", "It folds the road into an endless procession of footsteps, then walks out alone."],
  "kappa": ["It stirs the pond into a tight whirlpool and reels the current in with its webbed hands.", "The river bends to its will, sweeping past the banks it guards.", "It opens a path into the riverbed and sends the drowned current surging back through it."],
  "kasa-obake": ["It spins on its one foot and whips up a gust beneath its open canopy.", "It calls down a shower of phantom umbrellas that snap shut in unison.", "Its canopy opens onto a midnight storm, and every raindrop echoes with laughter."],
  "keukegen": ["Its tangled fur releases a drifting cloud that creeps into the cracks around it.", "It blankets the room in a living mat of hair that ripples with every footstep.", "It sheds its blight into the shadows, and the shadows crawl back wearing its fur."],
  "kodama": ["It calls thorny roots from the ground to close around a trespasser‚Äôs tracks.", "The forest answers its whisper, sending branches to bar every path out.", "It draws the forest through the veil in one breath, and an ancient grove rises in its wake."],
  "nurikabe": ["It raises another wall behind itself, closing a route that looked open a moment ago.", "It turns the path into a courtyard of shifting walls that answer to its will.", "It seals the horizon behind one impossible wall, then tears it open to reveal the void."],
  "yanari": ["It hammers the rafters until the whole room rattles in rhythm.", "It stamps once, and every floorboard rises in a wave from one end of the room to the other.", "It shakes the house so fiercely that the echo survives after the walls fall silent."],
  "zashiki-warashi": ["It winds up a toy that runs on stolen good luck and refuses to stop laughing.", "It turns the house into a game where the doors only open when it wins.", "It cracks its favorite toy and spills a lifetime of hoarded fortune into the room."],
  "dodomeki": ["The eyes along its arms open together and spot every hidden trinket.", "It floods the room with phantom eyes, watching every hand that moves.", "It opens its last hidden eye and sees through every disguise the living have ever worn."],
  "kejoro": ["Her hair unfurls in measured strands, tracing every movement in the room.", "She weaves her tresses into a curtain that closes around whatever she chooses to keep.", "She draws one long strand through the veil and pulls a storm of spectral hair after it."],
  "nuppeppo": ["It leaves a clinging trail of grave-cold mist as it lumbers closer.", "It gathers the mist into a swollen shape that mimics its outstretched embrace.", "It reaches through the veil and gathers the last warmth from the other side into its arms."],
  "nure-onna": ["She coils beneath the river, letting a false reflection draw eyes away from her tail.", "She winds the current into a ring and lets her reflection speak from every side.", "She parts the river‚Äôs surface like a veil, revealing a depth with no bottom."],
  "amabie": ["Its scales catch the moonlight and briefly show the shape of the next wave.", "It sings a warning that rises from every pool before the first drop falls.", "It parts a wall of black water to reveal a prophecy written in pale scales."],
  "bakeneko": ["It borrows a familiar voice and sends it purring from an empty corner.", "It casts a roomful of feline shadows, each speaking with a different borrowed voice.", "It tears open the silence and releases every voice it has ever stolen at once."],
  "kamaitachi": ["It snaps a wing-arm outward, carving two crossing trails into the wind.", "It spins into a howling vortex that flings crescent gusts in every direction.", "It strikes the air so quickly that the storm splits around a moment of perfect silence."],
  "kitsune": ["It scatters foxfire into a trail of false footprints that lead back to its den.", "It raises a ring of foxfire doubles, each one wearing a different expression.", "It burns through its own mirage and steps from the flames while the false world falls away."],
  "komainu": ["It stamps the shrine threshold and wakes the guardian light beneath the stones.", "It calls spectral shrine guardians to stand watch at every approach.", "It opens the oldest shrine gate and draws its sleeping ward into the courtyard."],
  "nekomata": ["Its two tails draw separate trails of blue gravefire that meet in midair.", "It circles the graveyard once, dancing between lanterns lit by its twin tails.", "It lifts both tails and pulls a blue blaze through the veil, lighting the graves from beneath."],
  "tengu": ["It beats its wings sharply and shapes the gust into a clean downward cut.", "It circles high above the shrine, gathering the storm before dropping through its center.", "It drives a final gale through the clouds, leaving a blade-thin opening from sky to earth."],
  "futakuchi-onna": ["Her hair lifts strand by strand as the hidden mouth whispers for another bite.", "The hidden mouth draws the room‚Äôs shadows toward it while her face remains still.", "She lets her hair fall, and the unseen mouth swallows the last echo in the room."],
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

function yokaiCareSkillDetails(pet, index) {
  const skill = yokaiCareSkills[index];
  const species = pet.pet_species || {};
  const unlock = [1, Number(species.evolution_level || 15), 45, 90][index];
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
          Invoke Skill: ${escapeHTML(name)}<small data-skill-timer ${remaining ? '' : 'hidden'}>${remaining ? 'Recharging ¬∑ ' + remaining : ''}</small>
        </button>
        <button class="pet-action yokai-care-skill-info" type="button" aria-label="Details for ${escapeHTML(name)}" data-care-skill-details="${index}">‚ìò</button>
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
      <li>20% chance to earn ${criticalXp} extra base XP. Your Yokai‚Äôs rarity XP bonus applies afterward.</li>
      <li>Restores ${restoration}, up to 100% per stat.</li>
    </ul>` : ''}
    <p>Unlocks at level ${unlock} ¬∑ ${hours}-hour cooldown</p>
    <form method="dialog"><button class="primary">Close</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  document.body.append(dialog);
  dialog.showModal();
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
  timer.textContent = remaining ? 'Recharging ¬∑ ' + remaining : '';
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
    const ownerReserve = item.mine && item.reserve_bid != null ? ' ¬∑ Minimum ' + points(item.reserve_bid) : '';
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
      escapeHTML(yokaiPortraitUrl(item.species,item.slug,false)) + '"><div><h3>' + escapeHTML(yokaiCompanionName(item.nickname,item.species)) +
      '</h3><p>' + escapeHTML(yokaiTypeName(item.species)) + ' ¬∑ Level ' + Number(item.level) + ' ¬∑ Listed by ' +
      escapeHTML(item.seller || 'WIRED member') + '</p><p>' + (free ? 'Free adoption' :
        (hasBid ? 'Highest adoption offer ¬∑ ' + points(item.bid_points) + (item.is_high_bidder ? ' (yours)' : '') : 'Opening bid ¬∑ ' + points(item.opening_bid))) +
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
    status.textContent = 'Updating Yokai Pound‚Ä¶';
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
      item.requested_rarity, 'Level ' + item.minimum_level + '+'].filter(Boolean).join(' ¬∑ ');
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
        : '<p class="hint">You don‚Äôt have a matching companion.</p>';
    return '<article class="card yokai-pound-card"><img class="yokai-portrait-image" loading="lazy" decoding="async" alt="" src="' +
      escapeHTML(yokaiPortraitUrl(item.species,item.slug,false)) + '"><div><h3>' + nickname +
      '</h3><p>' + escapeHTML(yokaiTypeName(item.species)) + ' ¬∑ Level ' + Number(item.level) + ' ¬∑ Listed by ' +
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
    status.textContent = 'Updating adoption exchanges‚Ä¶';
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
  "nurarihyon": ["Guest‚Äôs Rebuke", "cast", "jab", "#e4a9fc"],
  "onryo": ["Grudge Claw", "stalk", "swipe", "#b4a2fc"],
  "shinigami": ["Reaper‚Äôs Tap", "cast", "arc", "#a98bff"],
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
    const name = (move === 2 && fighter.skill) || custom[move - 3] || yokaiCareSkills[move - 2].name;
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
  {motion:'low', duration:660, scale:1.2, effect:'bite', color:'#a8c65a'},
  {motion:'cast', duration:1000, scale:1.45, effect:'gas', color:'#83c94b'},
  {motion:'loom', duration:870, scale:1.7, effect:'howl', color:'#b4d77a'},
  {motion:'cast', duration:1250, scale:2.05, effect:'gas', color:'#729c35'}
];
function jinmenkenParticles(stage, origin, target, effect, delay, duration, scale) {
  const count = effect === 'gas' ? Math.round(7 * scale) : effect === 'howl' ? 3 : 5;
  for(let i=0;i<count;i++){
    const p=document.createElement('span');
    p.setAttribute('aria-hidden','true');
    const gas=effect==='gas', howl=effect==='howl';
    Object.assign(p.style,{position:'absolute',pointerEvents:'none',zIndex:'5',left:origin+'px',top:gas?'52%':'42%',width:gas?'36px':howl?'32px':'6px',height:gas?'30px':howl?'32px':'6px',borderRadius:'50%',background:gas?'radial-gradient(ellipse, #b5e76c99, #548e3b66 55%, transparent 75%)':howl?'transparent':'#a5d96b',border:howl?'2px solid #b4d77a':'none'});
    stage.append(p);
    const drift=(i%5-2)*12;
    const anim=p.animate([{opacity:0,transform:'translate(-50%,-50%) scale(.35)'},{opacity:.8,transform:'translate('+((target-origin)*.65)+'px,'+(-15+drift)+'px) scale('+scale+')',offset:.55},{opacity:0,transform:'translate('+(target-origin)+'px,'+(-35+drift)+'px) scale('+(scale*1.7)+')'}],{duration:duration,delay:delay+i*35,easing:'ease-out'});
    anim.finished.then(()=>p.remove(),()=>p.remove());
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
    if(isJinmenken && move>=2) jinmenkenParticles(stage, effect==='gas' ? origin-direction*stageWidth*.07 : origin, target, effect, delay+Math.round(duration*.25), duration, scale);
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
  const portrait = yokaiPortraitUrl(fighter.species, fighter.slug, fighter.tier > 1);
  return `<div class="yokai-duel-fighter">
    <div class="yokai-duel-sprite">${portrait ? `<img src="${escapeHTML(portrait)}" alt="" loading="lazy">` : ''}</div>
    <strong>${escapeHTML(fighter.name)}</strong>
    <small>${escapeHTML(member)} ¬∑ Level ${fighter.level} ¬∑ ${escapeHTML(fighter.rarity)}</small>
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
    ${rewards.length ? `<p class="wired-gift-points">${rewards.join(' ¬∑ ')}</p>` : ''}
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
  const preview = (f,member,label) => `<div style="min-width:0;text-align:center;overflow-wrap:anywhere"><small>${label}</small>${f ? `<img src="${escapeHTML(yokaiPortraitUrl(f.species,f.slug,f.tier>1))}" alt="" style="display:block;width:100%;height:clamp(90px,30vw,160px);object-fit:contain"><strong>${escapeHTML(f.name)}</strong><div>${escapeHTML(member||"")}</div><small>Level ${Number(f.level)} ¬∑ ${escapeHTML(f.rarity||"")}</small>${Number(f.hp)>0?`<progress style="display:block;width:100%;margin-top:8px" value="${Number(f.hp)}" max="${Number(f.hp)}" aria-label="Health"></progress><small>${Number(f.hp)} / ${Number(f.hp)} HP</small>`:""}` : '<p>Matching Yokai unavailable</p>'}</div>`;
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
    controls = `<p>Round ${duel.turn}${duel.deadline ? ` ¬∑ <span data-duel-deadline="${escapeHTML(duel.deadline)}"></span>` : ""}</p>
      <p>${duel.my_move !== null ? 'Move locked in.' : 'Choose a move.'} ${duel.opponent_locked ? 'Opponent ready.' : ''}</p>
      <div class="yokai-duel-moves">${duelMoveDisplayOrder.filter(index => index <= pet.tier + 1).map(index => {
        const cooldown = index >= 2 ? Math.max(0, duel.ready[index - 2] - duel.turn) : Number(index === 0 && guardCoolingDown);
        const name = yokaiDuelMoveName(pet, index);
        return `<button class="ghost" type="button" data-duel-move="${index}" ${duel.my_move !== null || cooldown ? 'disabled' : ''}>
          ${escapeHTML(name)}${cooldown ? ` ¬∑ ${cooldown} round${cooldown === 1 ? '' : 's'}` : ''}</button>`;
      }).join('')}</div><button class="ghost" type="button" data-duel-leave>Forfeit</button>
      ${duel.is_bot?'':`<button class="ghost small" type="button" data-spectator-consent="${!duel.my_spectator_consent}" aria-pressed="${Boolean(duel.my_spectator_consent)}">${duel.my_spectator_consent?'Stop allowing spectators':'Allow spectators'}</button><p class="hint">${duel.spectators_allowed?'Spectators can watch this duel.':'Both players must allow spectators.'}</p>`}`;
  } else {
    const defeated = isYokaiDuelDefeat(duel, actor);
    const outcome = defeated ? 'You lost' : duel.winner === actor ? 'You won' : duel.opponent_fighter ? 'Draw' : 'Invitation closed';
    controls = `<p><strong>${outcome}</strong> ¬∑ ${escapeHTML(duel.reason || 'Duel ended')}</p>`;
    if (hasYokaiDuelReward(duel) || isYokaiDuelDefeat(duel, actor)) {
      controls += `<p>+${Number(duel.reward_xp ?? 0)} XP ¬∑ +${Number(duel.reward_points ?? 0)} points</p>`;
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
    return `<option value="${escapeHTML(yokai.id)}">${escapeHTML(name)} ¬∑ ${escapeHTML(yokai.rarity)}</option>`;
  }).join('');
  return `<section class="card" ${online ? 'data-duel-online' : 'data-duel-bot'}><h3>${online ? 'Challenge Online Users' : 'Challenge a Bot'}</h3>
    <p class="hint">${online ? 'Send an invitation to one online member with a Yokai of the species and level you choose.' : 'Choose any Yokai species. The bot matches your companion‚Äôs level.'}</p>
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
      if (!host) toast(duel.challenger_name + ' challenged you. Open Yokai ‚Üí Duel Arena.');
    }
    if (earnedReward) void Promise.allSettled([loadPetParadise(), loadGlobalStore()]);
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
   }else status.textContent=queued?'Searching for a member with a Yokai of the same rarity‚Ä¶':'';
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
  rows.textContent='Loading standings‚Ä¶';
  try{
   const leaders=await request('leaderboard');
   if(!current())return;
   rows.innerHTML=leaders.length?'<ol>'+leaders.map(row=>'<li><strong>'+escapeHTML(row.username)+'</strong> ¬∑ '+Number(row.score)+' rank pts ¬∑ '+Number(row.wins)+' wins / '+Number(row.matches)+' matches</li>').join('')+'</ol>':'<p>No completed ranked matches this season.</p>';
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
      (round?'<p><strong>Round '+Number(round.turn)+'</strong> ¬∑ '+move(duel.challenger_fighter,round.a)+' / '+move(duel.opponent_fighter,round.b)+'</p>':'<p>Waiting for the first round to resolve‚Ä¶</p>');
    }
   }else next=matches.length?matches.map(duel=>'<p><button type="button" class="ghost small" data-spectator-watch="'+escapeHTML(duel.id)+'">Watch '+escapeHTML(duel.challenger_name)+' vs '+escapeHTML(duel.opponent_name)+(duel.ranked?' ¬∑ Ranked':'')+'</button></p>').join(''):'<p>No live duels are open to spectators.</p>';
   const arena=panel.closest("[data-duel-arena]");
   if(arena){arena.dataset.duelSpectating=String(Boolean(selected&&matches.length));void syncDuelMusic(arena,arena.dataset.duelMusicActive==="true");}
   if(next!==markup){body.innerHTML=next;markup=next;}
   if(selected&&!matches.length)return;
  }catch(error){
   if(!current()||request!==version)return;
   body.textContent='Could not load live duels. Retrying‚Ä¶';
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
  body.textContent='Loading live duel‚Ä¶';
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
 }catch(error){status.textContent=error.name==="NotAllowedError"?"Tap Play to start duel music.":"Unable ◊≠¸Î∆ÚµÎ(ö+my◊DñG“ì∞¢ñbá&W7V«BÊW'&˜"bg&W7V«BÊW'&˜"Ê6ˆFR”“s#3SRróFá&˜r&W7V«BÊW'&˜#∞¢6ˆÁ7BWFFVC÷vóB∆ˆD6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2Ü6ˆ÷◊VÊóGîñBì∞¢ñbáWFFVBÊW'&˜"óFá&˜rWFFVBÊW'&˜#∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3””÷6ˆ∆∆V7FñˆÁ2ó∞¢ˆ&¶V7BÊ76ñv‚Ü6ˆ∆∆V7FñˆÁ2«WFFVBì∞¢ñbÇWFFVE∑GóU“ÊÜ2á˜7DñBì””◊&V÷˜fRóFˆ7BÇuFÜR˜7B7Fñˆ‚6˜V∆BÊ˜B&R6ˆÊfó&÷VB‚rì∞¢ñbá7FFRÊ6ˆ÷◊VÊóGïF"”“v6ˆ◊˜6Rrbb7FFRÊ÷ÊvW$˜V‚bb6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGï&ˆfñ∆Rríó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–ß–¶7ñÊ2gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGíÜñB«6V7Fñˆ„“v∆FW7Bró∞¢G'ó∞¢≤∂6ˆ÷◊VÊóGï&ˆfñ∆U&WVW7C∞¢≤∑vó&VEFá&VD˜VÂ6WVVÊ6S∞¢ñbá7FFRÁ&V«Fñ÷T6ÜÊÊV¬ó∑fˆñB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÁ&V«Fñ÷T6ÜÊÊV¬ì∑7FFRÁ&V«Fñ÷T6ÜÊÊV√÷ÁV∆√∑–¢7FFRÊ7FófUFá&VC÷ÁV∆√∞¢7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC÷ÁV∆√∞¢6ˆÁ7B3◊7FFRÊ6ˆ÷◊VÊóFñW2ÊfñÊBáÉ”ÁÇÊñC””÷ñBó««∂ñB∆Ê÷S¢t6ˆ÷◊VÊóGíw”∑7FFRÊ7FófT6ˆ÷◊VÊóGì÷3∑7FFRÁvS“v6ˆ÷◊VÊóGís∑G'ó∑6W76ñˆÂ7F˜&vRÁ6WDóFV“Çwvó&VC¶∆7EvRr¬v6ˆ÷◊VÊóGírì∑6W76ñˆÂ7F˜&vRÁ6WDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGír∆ñBì∑÷6F6ÇÜRó∑◊7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆S÷ÁV∆√∑7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G3÷f«6S∑7FFRÊ7FófT6ˆ÷◊VÊóGî7W&F˜#÷f«6S∑7FFRÊ¶ˆñÂ&WVW7G3’µ”∑7FFRÊ÷ÊvW$˜V„÷f«6S∞¢7FFRÊ6ˆ÷◊VÊóGïF#◊6V7Fñˆ‚”“w&ˆfñ∆Rrbdˆ&¶V7BÊÜ4˜v‚Ñ4Ù‘’T‰ïEïı4T5DîÙÂ2«6V7Fñˆ‚ì˜6V7Fñˆ„¢v∆FW7Bs∞¢WFFT6ˆ÷◊VÊóGîÊfñvFñˆ‚Çì∞¢6fUvó&VE&˜WFRÇì∞¢7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3◊∂fVGW&VC¶ÊWr÷Çí«6fVC¶ÊWr÷Çí∆∆ˆFñÊsßG'VR∆W'&˜#¶ÁV∆«”∞¢7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜#÷ÁV∆√∞¢7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊs◊G'VS∞¢7FFRÁ˜7G3’µ”∞¢7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'3’µ”∞¢7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw3’µ”∞¢7FFRÊ÷ˆFW&FñˆÂ&W˜'G3’µ”∞¢7FFRÊ÷ˆFW&Fñˆ‰7FñˆÁ3’µ”∞¢7FFRÊ÷ˆFW&Fñˆ‰&Á3’µ”∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬ÇrÁF"ríÊf˜$V6ÇÜ#”Ê"Ê6∆74∆ó7BÁ&V÷˜fRÇv7FófRríì∞¢6ˆÁ7B6ˆ∆∆V7FñˆÁ3◊7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3∞¢6ˆÁ7Bó47W'&VÁC“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷2bg7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3””÷6ˆ∆∆V7FñˆÁ3∞¢6ˆÁ7B∑&ˆ∆R∆fVGW&T66W72∆ÊfñvFñˆ‚∆7W&F˜%”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢íÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤r˜&ˆ∆Rrí¿¢6"Á'2Çv6ÂˆfVGW&Uˆ6ˆ÷◊VÊóGï˜˜7G2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶ñG“í¿¢6"Á'2Çv6ˆ÷◊VÊóGïˆÊfñvFñˆ‚r«∑ˆ6ˆ÷◊VÊóGïˆñC¶ñG“í¿¢6"Á'2Çvó5ˆ6ˆ÷◊VÊóGïˆ7W&F˜"r«∑ˆ6ˆ÷◊VÊóGïˆñC¶ñG“ê¢“ì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÊ7FófT6ˆ÷◊VÊóGî7W&F˜#÷7W&F˜"ÊFF””◊G'VS∞¢ñbÇÊfñvFñˆ‚ÊW'&˜"ñ2Ê÷ˆGV∆W3÷ÊfñvFñˆ‚ÊFF∞¢ñbÜfVGW&T66W72ÊW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí˜7BfVGW&ñÊrW&÷ó76ñˆ‚VÊfñ∆&∆Rr∆fVGW&T66W72ÊW'&˜"ì∞¢7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G3÷fVGW&T66W72ÊFF””◊G'VS∞¢7FFRÊ7FófT6ˆ÷◊VÊóGî˜vÊW#◊&ˆ∆RÊˆ˜vÊW#””◊G'VS∂2Êó5ˆ&ÊÊVC“&ˆ∆RÊó5ˆ&ÊÊVC∑7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆S◊&ˆ∆RÁ&ˆ∆W«¬ÇÜ2Ê˜vÊW%ˆñBbg7FFRÁW6W#ÚÊñC””÷2Ê˜vÊW%ˆñBìÚv˜vÊW"s¶ÁV∆¬ì∑7FFRÊ6ˆ÷◊VÊóGî6ÜV6∂ñÂ7FFS◊∂6ÜV6∂VEˆñÂ˜FˆFì¶f«6R«ˆñÁG3£«7G&V≥£”∑7FFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&C’µ”∑7FFRÊ∆VFW&&ˆ&D˜V„÷f«6S∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbbá7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G2be≤v∆FW7Br¬vfVGW&VBu“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"ííó7FFRÊ6ˆ÷◊VÊóGïF#“v˜fW'fñWrs∞¢ñbá7FFRÊ6ˆ÷◊VÊóGïF#””“v˜fW'fñWrró∑&VÊFW$6ˆ÷◊VÊóGíÇì∑vñÊF˜rÁ67&ˆ∆≈FÚá∑F˜£“ì∑–¢V«6RñbÖ≤v∆FW7Br¬vfVGW&VBr¬wvñ∂ír¬v7FófóFñW2r¬w6fVBu“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"íó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢fˆñB&Vg&W6Ñ6ˆ÷◊VÊóGî7FófóGíÜf«6Rì∞¢vóB∆ˆD6ˆ÷◊VÊóGï&ÊµFóF∆W2ÜñBì∂ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró∞¢6ˆÁ7BñÊóFñƒ6ÜV6∂ñ„◊7FFRÊ6ˆ÷◊VÊóGî6ÜV6∂ñÂ7FFS∞¢G'ó∞¢6ˆÁ7B6ÜV6∂ñ„÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤rˆ6ÜV6∂ñ‚rì∞¢ñbÜó47W'&VÁBÇíbg7FFRÊ6ˆ÷◊VÊóGî6ÜV6∂ñÂ7FFS””÷ñÊóFñƒ6ÜV6∂ñ‚ó7FFRÊ6ˆ÷◊VÊóGî6ÜV6∂ñÂ7FFS÷6ÜV6∂ñ„∞¢÷6F6ÇÜ6ÜV6∂ñ‰W'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí6ÜV6≤÷ñ‚7FGW2VÊfñ∆&∆Rr∆6ÜV6∂ñ‰W'&˜"ì∑–¢–¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W««7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G2ó∞¢G'ó∞¢6ˆÁ7B˜7G3◊7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆SˆvóB∆ˆD6ˆ÷◊VÊóGîfVVBÜñBì¶vóB∆ˆD6ˆ÷◊VÊóGîfVGW&ñÊtfVVBÜñBì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÁ˜7G3◊˜7G3∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜#÷W'&˜#∞¢–¢–¢7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊs÷f«6S∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbg7FFRÊ6ˆ÷◊VÊóGïF#””“v6ÜG2rbbvó&VD&6¥'W7íbbvó&VE&W7F˜&ñÊu&˜WFRó∞¢vóB&ˆ÷ó6RÊ∆¬Ö∂∆ˆEFá&VG2Çí«&Vg&W6Ñ6ˆ÷◊VÊóGî6ÜEVÁ&VBÇï“ì∞¢ñbÜó47W'&VÁBÇíbfó46ˆ÷◊VÊóGï6V7Fñˆ‚ÜñB¬v6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGî6ÜD∆ó7BÜñBì∞¢–¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbb7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G2ó&WGW&„∞¢fˆñB∆ˆD6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2ÜñBíÊ6F6ÇÜW'&˜#”‚á≤‚‚Ê6ˆ∆∆V7FñˆÁ2∆W'&˜'“ííÁFÜV‚á&W7V«C”Á∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ˆ&¶V7BÊ76ñv‚Ü6ˆ∆∆V7FñˆÁ2«&W7V«B«∂∆ˆFñÊs¶f«6W“ì∞¢ñbÇ≤v6ˆ◊˜6Rr¬w&ˆfñ∆Ru“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"íbb7FFRÊ÷ÊvW$˜V‚bbBÇv6∆˜6T∆ˆ6≈&ˆfñ∆RríbbBÇv&6¥6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢“ì∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró&WGW&„∞¢G'ó∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró∂ñbÖ≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ríó∂6ˆÁ7B÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤r˜&WVW7G2rì∑7FFRÊ¶ˆñÂ&WVW7G3◊ÊóFV◊7«≈µ”∂vóB∆ˆD÷ˆFW&Fñˆ‰FFÜñBì∑÷V«6W∂6ˆÁ7B∂FF¶÷V÷&W'2∆W'&˜#¶÷V÷&W'4W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ÷V÷&W'2ríÁ6V∆V7BÇwW6W%ˆñB«&ˆ∆R∆&ÊÊVB∆&ÊÊVE˜VÁFñ¬«&ˆfñ∆W2áW6W&Ê÷R∆fF%˜W&¬íríÊWÇv6ˆ÷◊VÊóGïˆñBr∆ñBíÊ˜&FW"Çv¶ˆñÊVEˆBr«∂66VÊFñÊsßG'VW“ì∂ñbÜ÷V÷&W'4W'&˜"óFá&˜r÷V÷&W'4W'&˜#∑7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'3“Ü÷V÷&W'7«≈µ“íÊ÷Ü””‚á∑W6W%ˆñC¶“ÁW6W%ˆñB«&ˆ∆S¶“Á&ˆ∆R∆&ÊÊVC¢“Ê&ÊÊVBbbÇ“Ê&ÊÊVE˜VÁFñ««∆ÊWrFFRÜ“Ê&ÊÊVE˜VÁFñ¬ìÊÊWrFFRÇíí«W6W&Ê÷S¶“Á&ˆfñ∆W3ÚÁW6W&Ê÷W«¬utï$TB÷V÷&W"r∆fF%˜W&√¶“Á&ˆfñ∆W3ÚÊfF%˜W&««∆ÁV∆«“íì∂6ˆÁ7B∂FFßv&ÊñÊw2∆W'&˜'”÷vóB6"Êg&ˆ“Çv÷ˆFW&FñˆÂ˜v&ÊñÊw2ríÁ6V∆V7BÇvñB«&V6ˆ‚∆7&VFVEˆBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆ñBíÊWÇwW6W%ˆñBr«7FFRÁW6W"ÊñBíÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉ#ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw3◊v&ÊñÊw7«≈µ”∑◊–¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí÷V÷&W"Fˆˆ«2VÊfñ∆&∆Rr∆W'&˜"ì∑–¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbg7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê∆VÊwFÇó∞¢G'ó∞¢6ˆÁ7B∂FF¶∆ˆ6«2∆W'&˜#¶∆ˆ6ƒW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇwW6W%ˆñB∆Êñ6∂Ê÷R∆fF%˜W&¬ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆ñBì∞¢ñbÜ∆ˆ6ƒW'&˜"óFá&˜r∆ˆ6ƒW'&˜#∞¢6ˆÁ7B'îñC÷ÊWr÷ÇÜ∆ˆ6«7«≈µ“íÊ÷á”Â∑ÁW6W%ˆñB«“íì∞¢7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'3◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê÷Ü””Á∞¢6ˆÁ7B∆ˆ6√÷'îñBÊvWBÜ“ÁW6W%ˆñBì∞¢&WGW&‚≤‚‚Ê“«W6W&Ê÷S¶∆ˆ6√ÚÊÊñ6∂Ê÷W«∆“ÁW6W&Ê÷R∆fF%˜W&√¶∆ˆ6√ÚÊfF%˜W&««∆“ÊfF%˜W&«”∞¢“ì∞¢÷6F6Çá&ˆfñ∆TW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGíñFVÁFóFñW2VÊfñ∆&∆Rr«&ˆfñ∆TW'&˜"ì∑–¢–¢vóB∆ˆD6ˆ÷◊VÊóGî÷V÷&W$∆WfV«2ÜñBì∞¢ñbÜó47W'&VÁBÇíbg7FFRÊ6ˆ÷◊VÊóGïF#””“v÷V÷&W'2rbf6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì””◊VÊFVfñÊVBófˆñB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íÜ2ì∞¢ñbÜó47W'&VÁBÇíbb≤v6ˆ◊˜6Rr¬w&ˆfñ∆Ru“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"íbbBÇv6∆˜6T∆ˆ6≈&ˆfñ∆RríbbBÇv&6¥6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–ß–¶gVÊ7Fñˆ‚ó46ˆ÷◊VÊóGïvñ∂íá˜7Bó∞¢&WGW&‚á˜7BÊ∂ñÊG««˜7BÁ˜7E˜GóW««˜7BÁGóRì””“wvñ∂ís∞ß–¶gVÊ7Fñˆ‚vñ∂î÷VFñá˜7Bó∞¢6ˆÁ7BW&«3‘'&íÊó4'&íá˜7BÊ÷WFFFÚÊ÷VFñ˜W&«2ì˜˜7BÊ÷WFFFÊ÷VFñ˜W&«3•∑˜7BÊ÷WFFFÚÊ÷VFñ˜W&≈”∞¢&WGW&‚W&«2Êfñ«FW"áW&√”ÁGóVˆbW&√””“w7G&ñÊrrbbıÊáGG3Û•¬ı¬ÚˆíÁFW7BáW&¬íì∞ß–¶gVÊ7Fñˆ‚vñ∂î6˜fW$÷&∑Wá˜7Bó∞¢6ˆÁ7B6˜fW#◊vñ∂î÷VFñá˜7Bï≥”∞¢&WGW&‚s«7‚6∆73“'vñ∂í÷6˜fW"#‚r≤Ü6˜fW#Ús∆ñ÷r7&3“"r∂W66TÖD‘¬Ü6˜fW"í≤r"«C“""∆ˆFñÊs“&∆ßí#‚s†¢s«7‚6∆73“'vñ∂í÷6˜fW"◊∆6VÜˆ∆FW""&ñ÷ÜñFFV„“'G'VR#Ó)jC¬˜7„‚rí≤s¬˜7„‚s∞ß–¶gVÊ7Fñˆ‚vñ∂ïFñ∆T÷&∑Wá˜7Bó∞¢&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'vñ∂í◊Fñ∆R"FF÷˜V‚◊vñ∂ì“"r∂W66TÖD‘¬á˜7BÊñBí≤r#‚r∑vñ∂î6˜fW$÷&∑Wá˜7Bí∞¢s«7G&ˆÊs‚r∂W66TÖD‘¬á˜7BÁFóF∆W«¬uVÁFóF∆VBvñ∂írí≤s¬˜7G&ˆÊs„¬ˆ'WGFˆ„‚s∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî7W&F˜'2Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt÷ÊvR7W&F˜'2r¬s«&ˆ∆S“'7FGW2#‰∆ˆFñÊr7W&F˜'>(
c¬˜„∆FóbFF÷7W&F˜"÷∆ó7C„¬ˆFóc‚rì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7W&F˜"÷∆ó7E“rì∞¢6ˆÁ7B÷V÷&W'3◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Êfñ«FW"Ü÷V÷&W#”Ê÷V÷&W"Á&ˆ∆S””“v÷V÷&W"rbb÷V÷&W"Ê&ÊÊVBì∞¢7ñÊ2gVÊ7Fñˆ‚WFFRÜ'WGFˆ‚ó∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr7W&F˜'>(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv÷ÊvUˆ6ˆ÷◊VÊóGïˆ7W&F˜'2r∆'WGFˆ„˜∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜W6W%ˆñC¶'WGFˆ‚ÊFF6WBÊ7W&F˜%W6W"«ˆVÊ&∆VC¶'WGFˆ‚ÊFF6WBÊw&ÁC””“wG'VRp¢”ß∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇFñ∆ˆrÊ˜V‚ó&WGW&„∞¢6ˆÁ7B76ñvÊVC÷ÊWr6WBÜFF«≈µ“ì∞¢∆ó7BÊñÊÊW$ÖD‘√÷÷V÷&W'2Ê÷Ü÷V÷&W#”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆#‚r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí∞¢s¬ˆ#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF÷7W&F˜"◊W6W#“"r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí≤r"FF÷w&ÁC“"r∞¢76ñvÊVBÊÜ2Ü÷V÷&W"ÁW6W%ˆñBí≤r#‚r≤Ü76ñvÊVBÊÜ2Ü÷V÷&W"ÁW6W%ˆñBìÚu&V÷˜fR7W&F˜"s¢t÷∂R7W&F˜"rí≤s¬ˆ'WGFˆ„„¬ˆFóc‚ríÊ¶ˆñ‚Çrró«¿¢s«‰ÊÚ7FófR÷V÷&W'2fñ∆&∆R„¬˜‚s∞¢7FGW2ÁFWáD6ˆÁFVÁC÷'WGFˆ„Út7W&F˜"&ˆ∆RWFFVB‚s¢rs∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢–¢∆WB'W7ì÷f«6S∞¢∆ó7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷7W&F˜"◊W6W%“rì∞¢ñbÇ'WGFˆÁ«∆'W7íó&WGW&„∞¢'W7ì◊G'VS∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∂vóBWFFRÜ'WGFˆ‚ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢fˆñBWFFRÇì∞ß–¶gVÊ7Fñˆ‚˜V‰7W&F˜%Fˆˆ«2Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt7W&F˜"Fˆˆ«2r¿¢s∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“&'WGFˆ‚"FF÷7W&F˜"◊vñ∂ìÂ&WfñWrvñ∂í7V&÷ó76ñˆÁ3¬ˆ'WGFˆ„‚r∞¢s∆É3‰f∆vvVB˜7G3¬ˆÉ3„«&ˆ∆S“'7FGW2#‰∆ˆFñÊrf∆w>(
c¬˜„∆FóbFF÷7W&F˜"÷f∆w3„¬ˆFóc‚rì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7W&F˜"÷f∆w5“rì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7W&F˜"◊vñ∂ï“ríÊˆÊ6∆ñ6≥“Çì”Á∂Fñ∆ˆrÊ6∆˜6RÇì∂˜V‰6ˆ÷◊VÊóGïvñ∂î6F∆ˆrÜ6ˆ÷◊VÊóGíì∑”∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw&WfñWuˆ6ˆ÷◊VÊóGï˜˜7Eˆf∆w2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢∆ó7BÊñÊÊW$ÖD‘√“ÜFF«≈µ“íÊ÷á&W˜'C”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬á&W˜'BÁFóF∆W«¬u˜7Brí∞¢s¬ˆ#„«‚r∂W66TÖD‘¬á&W˜'BÁ&V6ˆÁ«¬tf∆vvVB˜7Brí≤s¬˜„¬ˆFóc„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF÷7W&F˜"◊&W6ˆ«fS“"r∞¢W66TÖD‘¬á&W˜'BÊñBí≤r#Â&W6ˆ«fS¬ˆ'WGFˆ„„¬ˆFóc‚ríÊ¶ˆñ‚Çrró«¬s«‰ÊÚ˜V‚˜7Bf∆w2„¬˜‚s∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢–¢∆ó7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷7W&F˜"◊&W6ˆ«fU“rì∞¢ñbÇ'WGFˆÁ«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw&WfñWuˆ6ˆ÷◊VÊóGï˜˜7Eˆf∆w2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜&W˜'EˆñC¶'WGFˆ‚ÊFF6WBÊ7W&F˜%&W6ˆ«fW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢vóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢fˆñB∆ˆBÇíÊ6F6ÇÜW'&˜#”Á∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî6FVv˜&ñW2Ü6ˆ÷◊VÊóGí∆∂ñÊBó∞¢6ˆÁ7B7Ffc’≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró««7FFRÊ7FófT6ˆ÷◊VÊóGî7W&F˜#∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÜ∂ñÊC””“wvñ∂ísÚuvñ∂í6FVv˜&ñW2s¢t6ˆ÷◊VÊóGíF˜ñ72r¿¢s«&ˆ∆S“'7FGW2#‰∆ˆFñÊr6FVv˜&ñW>(
c¬˜„∆FóbFF÷6FVv˜'í÷6ˆÁFVÁC„¬ˆFóc‚rì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆Ü˜7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6FVv˜'í÷6ˆÁFVÁE“rì∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢6ˆÁ7B'3“Ü7Fñˆ‚∆&w3◊∑“ì”Á6"Á'2Çv6ˆ÷◊VÊóGïˆ6ˆÁFVÁEˆ6FVv˜&ñW2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«ˆ7Fñˆ„¶7Fñˆ‚¬‚‚Ê&w7“ì∞¢6ˆÁ7B˜7D˜FñˆÁ3“ÜóFV◊2ì”ÊóFV◊2Ê÷á˜7C”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬á˜7BÊñBí≤r#‚r∂W66TÖD‘¬á˜7BÁFóF∆W«¬u˜7Brí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrì∞¢∆WB'W7ì÷f«6S∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB'2Çv∆ó7Brì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B6FVv˜&ñW3÷FFÊ6FVv˜&ñW2Êfñ«FW"ÜóFV””ÊóFV“Ê∂ñÊC””÷∂ñÊBì∞¢6ˆÁ7B˜7G3◊7FFRÁ˜7G3∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢Ü˜7BÊñÊÊW$ÖD‘√“Ü6FVv˜&ñW2Ê∆VÊwFÉˆ6FVv˜&ñW2Ê÷Ü6FVv˜'ì”‚s«6V7Fñˆ‚6∆73“&6&B#„∆É3‚r∂W66TÖD‘¬Ü6FVv˜'íÊÊ÷Rí≤s¬ˆÉ3‚r∞¢Ü∂ñÊC””“wF˜ñ2sÚá˜7G2Êfñ«FW"á˜7C”ÊFFÁF˜ñ75∑˜7BÊñE”””÷6FVv˜'íÊñBíÊ÷á˜7C”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊F˜ñ2◊˜7C“"r∂W66TÖD‘¬á˜7BÊñBí≤r#‚r∂W66TÖD‘¬á˜7BÁFóF∆W«¬u˜7Brí≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrró«¬s«‰ÊÚ˜7G2ñ‚FÜó2F˜ñ2„¬˜‚rì¢rrí∞¢á7FfcÚs∆f˜&“FF÷6FVv˜'í÷7Fñˆ„“'&VÊ÷R"FF÷6FVv˜'í÷ñC“"r∂W66TÖD‘¬Ü6FVv˜'íÊñBí≤r#„∆∆&V¬6∆73“&fñV∆B#‰6FVv˜'íÊ÷S∆ñÁWBÊ÷S“&Ê÷R"&WVó&VB÷Ü∆VÊwFÉ“#CÇ"f«VS“"r∂W66TÖD‘¬Ü6FVv˜'íÊÊ÷Rí≤r#„¬ˆ∆&V√„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“'7V&÷óB#Â&VÊ÷S¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF÷FV∆WFR÷6FVv˜'ì“"r∂W66TÖD‘¬Ü6FVv˜'íÊñBí≤r#‰FV∆WFRV◊Gí6FVv˜'ì¬ˆ'WGFˆ„„¬ˆFóc„¬ˆf˜&”‚s¢rrí≤s¬˜6V7Fñˆ„‚ríÊ¶ˆñ‚Çrrì¢s«‰ÊÚ6FVv˜&ñW2ñWB„¬˜‚rí∞¢á7FfcÚs∆f˜&“FF÷6FVv˜'í÷7Fñˆ„“&7&VFR#„∆∆&V¬6∆73“&fñV∆B#‰ÊWr6FVv˜'ì∆ñÁWBÊ÷S“&Ê÷R"÷Ü∆VÊwFÉ“#CÇ"&WVó&VC„¬ˆ∆&V√„∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB#‰FB6FVv˜'ì¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rrí∞¢á7Ffbbf∂ñÊC””“wF˜ñ2rbg˜7G2Ê∆VÊwFÇbbÜ6FVv˜&ñW2Ê∆VÊwFá«ƒˆ&¶V7BÊ∂Wó2ÜFFÁF˜ñ72íÊ∆VÊwFÇì¢s∆f˜&“FF÷6FVv˜'í÷7Fñˆ„“&76ñv‚#„∆É3‰˜&vÊó¶R˜7C¬ˆÉ3„∆∆&V¬6∆73“&fñV∆B#Â˜7C«6V∆V7BÊ÷S“'˜7B"&WVó&VC‚r∑˜7D˜FñˆÁ2á˜7G2í≤s¬˜6V∆V7C„¬ˆ∆&V√‚r∞¢s∆∆&V¬6∆73“&fñV∆B#ÂF˜ñ3«6V∆V7BÊ÷S“&6FVv˜'í#„∆˜Fñˆ‚f«VS“"#‰ÊÚF˜ñ3¬ˆ˜Fñˆ„‚r∂6FVv˜&ñW2Ê÷Ü6FVv˜'ì”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬Ü6FVv˜'íÊñBí≤r#‚r∂W66TÖD‘¬Ü6FVv˜'íÊÊ÷Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí∞¢s¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRF˜ñ3¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rrì∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ÜÊvRÜ7Fñˆ‚∆&w2ó∞¢ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB'2Ü7Fñˆ‚∆&w2ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢vóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∑–¢–¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7Bf˜&”÷WfVÁBÁF&vWB∆fñV∆G3÷ÊWrf˜&‘FFÜf˜&“ì∞¢fˆñB6ÜÊvRÜf˜&“ÊFF6WBÊ6FVv˜'î7Fñˆ‚«∑ˆ∂ñÊC¶∂ñÊB«ˆÊ÷S¶fñV∆G2ÊvWBÇvÊ÷Rrí¿¢ˆ6FVv˜'ïˆñC¶f˜&“ÊFF6WBÊ6FVv˜'îñG«∆fñV∆G2ÊvWBÇv6FVv˜'író«∆ÁV∆¬«˜˜7EˆñC¶fñV∆G2ÊvWBÇw˜7Bró“ì∞¢“ì∞¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚rì∞¢ñbÇ'WGFˆÁ«∆'W7íó&WGW&„∞¢ñbÜ'WGFˆ‚ÊFF6WBÊFV∆WFT6FVv˜'íófˆñB6ÜÊvRÇvFV∆WFRr«∑ˆ6FVv˜'ïˆñC¶'WGFˆ‚ÊFF6WBÊFV∆WFT6FVv˜'ó“ì∞¢ñbÜ'WGFˆ‚ÊFF6WBÁF˜ñ5˜7Bó∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢fˆñB&WfVƒ6ˆ÷◊VÊóGï˜7BÜ6ˆ÷◊VÊóGíÊñB∆'WGFˆ‚ÊFF6WBÁF˜ñ5˜7B¬v∆FW7Br«W6W"íÊ6F6ÇÜW'&˜#”ÁFˆ7BÜW'&˜%FWáBÜW'&˜"ííì∞¢–¢“ì∞¢fˆñB∆ˆBÇíÊ6F6ÇÜW'&˜#”Á∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGïvñ∂î6F∆ˆrÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇuvñ∂í6F∆ˆrr¬s∆Fób&ˆ∆S“'7FGW2#‰∆ˆFñÊrFÜR6F∆ˆ~(
c¬ˆFóc„∆FóbFF÷6F∆ˆr÷VÁG&ñW3„¬ˆFóc‚rì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆Ü˜7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6F∆ˆr÷VÁG&ñW5“rì∞¢6ˆÁ7B6ˆ÷◊VÊóGîñC÷6ˆ÷◊VÊóGíÊñB«W6W$ñC◊7FFRÁW6W"ÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñC∞¢6ˆÁ7B7Ffc’≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró««7FFRÊ7FófT6ˆ÷◊VÊóGî7W&F˜#∞¢6ˆÁ7B&WVW7C“Ü7Fñˆ‚«˜7DñC÷ÁV∆¬∆6FVv˜'ì÷ÁV∆¬ì”Á6"Á'2Çv6ˆ÷◊VÊóGï˜vñ∂ïˆ6F∆ˆrr«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGîñB«ˆ7Fñˆ„¶7Fñˆ‚«˜˜7EˆñCß˜7DñB«ˆ6FVv˜'ì¶6FVv˜'ê¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B∑∂FF∆W'&˜'“∆6FVv˜'ï&W7V«E”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢&WVW7BÇv∆ó7Brí«6"Á'2Çv6ˆ÷◊VÊóGïˆ6ˆÁFVÁEˆ6FVv˜&ñW2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGîñG“ê¢“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜ6FVv˜'ï&W7V«BÊW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜ6FVv˜'ï&W7V«BÊW'&˜"ì∑&WGW&„∑–¢6ˆÁ7Bvñ∂î6FVv˜&ñW3÷6FVv˜'ï&W7V«BÊFFÊ6FVv˜&ñW2Êfñ«FW"Ü6FVv˜'ì”Ê6FVv˜'íÊ∂ñÊC””“wvñ∂írì∞¢ñbÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WGW&„∑–¢6ˆÁ7B˜7G3÷ÊWr÷á7FFRÁ˜7G2Êfñ«FW"Üó46ˆ÷◊VÊóGïvñ∂ííÊ÷á˜7C”Â∑˜7BÊñB«˜7E“íì∞¢6ˆÁ7B&˜w3÷FFÊfñ«FW"á&˜s”Á˜7G2ÊÜ2á&˜rÁ˜7EˆñBíì∞¢6ˆÁ7B&˜fVC◊&˜w2Êfñ«FW"á&˜s”Á&˜rÁ7FGW3””“v&˜fVBrì∞¢6ˆÁ7BVÊFñÊs◊&˜w2Êfñ«FW"á&˜s”Á&˜rÁ7FGW3””“wVÊFñÊrrì∞¢6ˆÁ7B˜v„‘'&íÊg&ˆ“á˜7G2Áf«VW2ÇííÊfñ«FW"á˜7C”Á˜7BÊWFÜ˜%ˆñC””◊W6W$ñBbb&˜w2Á6ˆ÷Rá&˜s”Á&˜rÁ˜7EˆñC””◊˜7BÊñBíì∞¢6ˆÁ7B6FVv˜&ñW3‘'&íÊg&ˆ“ÜÊWr6WBÜ&˜fVBÊ÷á&˜s”Á&˜rÊ6FVv˜'ííííÁ6˜'BÇÜ∆"ì”ÊÊ∆ˆ6∆T6ˆ◊&RÜ"íì∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢Ü˜7BÊñÊÊW$ÖD‘√“á7FfcÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷÷ÊvR◊vñ∂í÷6FVv˜&ñW3‰÷ÊvRvñ∂í6FVv˜&ñW3¬ˆ'WGFˆ„‚s¢rrí∞¢Ü6FVv˜&ñW2Ê∆VÊwFÉˆ6FVv˜&ñW2Ê÷Ü6FVv˜'ì”‚s«6V7Fñˆ„„∆É3‚r∂W66TÖD‘¬Ü6FVv˜'íí≤s¬ˆÉ3‚r∞¢&˜fVBÊfñ«FW"á&˜s”Á&˜rÊ6FVv˜'ì””÷6FVv˜'ííÊ÷á&˜s”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#‚r∑vñ∂ïFñ∆T÷&∑Wá˜7G2ÊvWBá&˜rÁ˜7EˆñBíí∞¢á7FfcÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6F∆ˆr÷7Fñˆ„“'&V÷˜fR"FF◊˜7C“"r∂W66TÖD‘¬á&˜rÁ˜7EˆñBí≤r#Â&V÷˜fRg&ˆ“6F∆ˆs¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚ríÊ¶ˆñ‚Çrrí≤s¬˜6V7Fñˆ„‚ríÊ¶ˆñ‚Çrrì¢s«‰ÊÚ&˜fVBvñ∂íVÁG&ñW2ñWB„¬˜‚rí∞¢á7FfcÚs«6V7Fñˆ„„∆É3ÂVÊFñÊr&WfñWs¬ˆÉ3‚r≤áVÊFñÊrÊ÷á&˜s”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#‚r∑vñ∂ïFñ∆T÷&∑Wá˜7G2ÊvWBá&˜rÁ˜7EˆñBíí∞¢s«7„‚r∂W66TÖD‘¬á&˜rÊ6FVv˜'íí≤s¬˜7„„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r∞¢≤v&˜fRr¬vFV6∆ñÊRu“Ê÷Ü7Fñˆ„”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6F∆ˆr÷7Fñˆ„“"r∂7Fñˆ‚≤r"FF◊˜7C“"r∂W66TÖD‘¬á&˜rÁ˜7EˆñBí≤r#‚r≤Ü7Fñˆ„””“v&˜fRsÚt&˜fRs¢tFV6∆ñÊRrí≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc„¬ˆFóc‚ríÊ¶ˆñ‚Çrró«¬s«‰ÊÚ7V&÷ó76ñˆÁ2FÚ&WfñWr„¬˜‚rí≤s¬˜6V7Fñˆ„‚s†¢VÊFñÊrÊ∆VÊwFÉÚs«‰vóFñÊr&WfñWs¢r∑VÊFñÊrÊ÷á&˜s”ÊW66TÖD‘¬á˜7G2ÊvWBá&˜rÁ˜7EˆñBíÁFóF∆RííÊ¶ˆñ‚Çr¬rí≤s¬˜‚s¢rrí∞¢Ü˜v‚Ê∆VÊwFÇbgvñ∂î6FVv˜&ñW2Ê∆VÊwFÉÚs∆f˜&”„∆É3Â7V&÷óBvñ∂ì¬ˆÉ3„∆∆&V¬6∆73“&fñV∆B#Âvñ∂íVÁG'ì«6V∆V7BÊ÷S“'˜7B"&WVó&VC‚r∞¢˜v‚Ê÷á˜7C”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬á˜7BÊñBí≤r#‚r∂W66TÖD‘¬á˜7BÁFóF∆Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí∞¢s¬˜6V∆V7C„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6FVv˜'ì«6V∆V7BÊ÷S“&6FVv˜'í"&WVó&VC‚r∞¢vñ∂î6FVv˜&ñW2Ê÷Ü6FVv˜'ì”‚s∆˜Fñˆ„‚r∂W66TÖD‘¬Ü6FVv˜'íÊÊ÷Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬˜6V∆V7C„¬ˆ∆&V√‚r∞¢s∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB#Â7V&÷óBf˜"&WfñWs¬ˆ'WGFˆ„„¬ˆf˜&”‚s†¢˜v‚Ê∆VÊwFÉÚs«Â7Ffb◊W7BFBvñ∂í6FVv˜'í&Vf˜&R÷V÷&W'26‚7V&÷óBVÁG&ñW2„¬˜‚s¢rrì∞¢–¢∆WB'W7ì÷f«6S∞¢7ñÊ2gVÊ7Fñˆ‚6ÜÊvRÜ7Fñˆ‚«˜7DñB∆6FVv˜'íó∞¢ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB&WVW7BÜ7Fñˆ‚«˜7DñB∆6FVv˜'íì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢vóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∑–¢–¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚rì∞¢ñbÇ'WGFˆÁ«∆'W7íó&WGW&„∞¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF÷÷ÊvR◊vñ∂í÷6FVv˜&ñW2ríó∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢˜V‰6ˆ÷◊VÊóGî6FVv˜&ñW2Ü6ˆ÷◊VÊóGí¬wvñ∂írì∞¢÷V«6RñbÜ'WGFˆ‚ÊFF6WBÊ6F∆ˆt7Fñˆ‚ó∞¢fˆñB6ÜÊvRÜ'WGFˆ‚ÊFF6WBÊ6F∆ˆt7Fñˆ‚∆'WGFˆ‚ÊFF6WBÁ˜7B∆ÁV∆¬ì∞¢÷V«6RñbÜ'WGFˆ‚ÊFF6WBÊ˜VÂvñ∂íó∞¢6ˆÁ7B˜7DñC÷'WGFˆ‚ÊFF6WBÊ˜VÂvñ∂ì∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢˜V‰6ˆ÷◊VÊóGïvñ∂íá7FFRÁ˜7G2Êfñ«FW"Üó46ˆ÷◊VÊóGïvñ∂íí«˜7DñB«&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2ì∞¢–¢“ì∞¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7BfñV∆G3÷ÊWrf˜&‘FFÜWfVÁBÁF&vWBì∞¢fˆñB6ÜÊvRÇw7V&÷óBr∆fñV∆G2ÊvWBÇw˜7Brí∆fñV∆G2ÊvWBÇv6FVv˜'íríì∞¢“ì∞¢fˆñB∆ˆBÇíÊ6F6ÇÜW'&˜#”Á∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGïvñ∂íÜVÁG&ñW2∆ñB∆ˆÂ˜7D6ÜÊvRó∞¢6ˆÁ7BñÊFWÉ÷VÁG&ñW2ÊfñÊDñÊFWÇá˜7C”Á˜7BÊñC””÷ñBì∞¢ñbÜñÊFWÉ””“”«¬7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W«¬BÇv6ˆ÷◊VÊóGïvñ∂ï&VFW"ríó&WGW&„∞¢6ˆÁ7B6ˆ÷◊VÊóGîñC◊7FFRÊ7FófT6ˆ÷◊VÊóGíÊñB«W6W$ñC◊7FFRÁW6W"ÊñC∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v6ˆ÷◊VÊóGïvñ∂ï&VFW"s∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvñ∂í◊&VFW"s∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v6ˆ÷◊VÊóGïvñ∂ïFóF∆Rrì∞¢∆WB6V∆V7FVC÷ñÊFWÉ∞¢∆WB6fVC÷ÁV∆√∞¢∆WB'W7ì÷f«6S∞¢gVÊ7Fñˆ‚G&rÇó∞¢6ˆÁ7B˜7C÷VÁG&ñW5∑6V∆V7FVE“«FóF∆S◊˜7BÁFóF∆W«¬uVÁFóF∆VBvñ∂ír∆∆ñ∂VC◊˜7BÊ◊ï˜&V7FñˆÁ3ÚÊñÊ6«VFW2Çv∆ñ∂Rrì∞¢Fñ∆ˆrÊFF6WBÁvñ∂îñC◊˜7BÊñC∞¢6ˆÁ7B∆ñ∂W3‘ÁV÷&W"á˜7BÁ&V7FñˆÂˆ6˜VÁG3ÚÊ∆ñ∂Ró«√∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆ÜVFW"6∆73“'vñ∂í◊&VFW"÷Êb#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í÷6∆˜6RWFˆfˆ7W3Ó(i&6≥¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í◊6Ü&SÂ6Ü&S¬ˆ'WGFˆ„‚r∂6ˆ÷◊VÊóGï˜7D7FñˆÁ2á˜7Bí≤s¬ˆÜVFW#‚r∞¢s∆Fób6∆73“'vñ∂í◊&VFW"÷6ˆÁFVÁB#„∆ÜVFW"6∆73“'vñ∂í◊&VFW"÷ÜW&Ú#‚r∑vñ∂î6˜fW$÷&∑Wá˜7Bí∞¢s∆É"ñC“&6ˆ÷◊VÊóGïvñ∂ïFóF∆R#‚r∂W66TÖD‘¬áFóF∆Rí≤s¬ˆÉ#„«‰'ír∂W66TÖD‘¬á˜7BÊWFÜ˜$Ê÷W««˜7BÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí≤s¬˜„¬ˆÜVFW#‚r∞¢s«6V7Fñˆ‚6∆73“'vñ∂í◊&VFW"÷&˜WB#„∆É3‰&˜WC¬ˆÉ3„∆Fób6∆73“'vñ∂í◊&VFW"÷&ˆGí#‚r∞¢á˜7BÊ&ˆGìÚs«‚r∂W66TÖD‘¬á˜7BÊ&ˆGíí≤s¬˜‚s¢rrí∞¢vñ∂î÷VFñá˜7BíÁ6∆ñ6RÉíÊ÷áW&√”‚s∆ñ÷r7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“%vñ∂íGF6Ü÷VÁB"∆ˆFñÊs“&∆ßí#‚ríÊ¶ˆñ‚Çrrí∞¢s¬ˆFóc„¬˜6V7Fñˆ„„∆Fób6∆73“'vñ∂í◊&VFW"÷6ˆ÷÷VÁG2#‚r∑&ˆfñ∆T6ˆ÷÷VÁG4÷&∑Wá˜7BÊWFÜ˜%ˆñB«˜7BÊ6ˆ÷÷VÁG2¬w˜7Brí≤s¬ˆFóc„¬ˆFóc‚r∞¢s∆fˆ˜FW"6∆73“'vñ∂í◊&VFW"÷7FñˆÁ2#‚r≤á˜7BÊWFÜ˜%ˆñBbg˜7BÊWFÜ˜%ˆñB”◊W6W$ñCÚs∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í÷vñgCÂ6VÊBvñgC¬ˆ'WGFˆ„‚s¢rrí∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í÷∆ñ∂R&ñ◊&W76VC“"r≤∆ñ∂VB≤r#Ó)ö∆ñ∂R+rr∂∆ñ∂W2≤s¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í◊6fRr≤á6fVCÚv&ñ◊&W76VC“"r∑6fVBÊÜ2á˜7BÊñBí≤r"s¢vFó6&∆VBrí≤s‚r∞¢á6fVCÚÊÜ2á˜7BÊñBìÚuVÁ6fRs¢u6fRrí≤s¬ˆ'WGFˆ„‚r∞¢6ˆ÷◊VÊóGï˜7DfVGW&T'WGFˆ‚á˜7Bí≤s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"GóS“&'WGFˆ‚"FF◊vñ∂í÷ÊWáBr≤á6V∆V7FVB≥„÷VÁG&ñW2Ê∆VÊwFÉÚvFó6&∆VBs¢rrí≤s‰ÊWáBVÁG'í(i#¬ˆ'WGFˆ„„¬ˆfˆ˜FW#‚s∞¢&ñÊD6ˆ÷◊VÊóGï˜7D6ˆ÷÷VÁG2ÜFñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁ&ˆfñ∆R÷6ˆ÷÷VÁG2rí«˜7B∆7ñÊ2Çì”Á∞¢6ˆÁ7B˜7G3÷vóB∆ˆD6ˆ÷◊VÊóGîfVVBÜ6ˆ÷◊VÊóGîñBì∞¢6ˆÁ7BWFFVC◊˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””◊˜7BÊñBì∞¢ñbÇFñ∆ˆrÊó46ˆÊÊV7FVG«¬WFFVBó&WGW&„∞¢˜7BÊ6ˆ÷÷VÁG3◊WFFVBÊ6ˆ÷÷VÁG3∞¢ñbÜVÁG&ñW5∑6V∆V7FVE“”◊˜7Bó&WGW&„∞¢6ˆÁ7B67&ˆ∆√÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁvñ∂í◊&VFW"÷6ˆÁFVÁBríÁ67&ˆ∆≈F˜∞¢G&rÇì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁvñ∂í◊&VFW"÷6ˆÁFVÁBríÁ67&ˆ∆≈F˜◊67&ˆ∆√∞¢“ì∞¢–¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇrÁvñ∂í◊&VFW"÷Êb'WGFˆ‚¬Ávñ∂í◊&VFW"÷7FñˆÁ2'WGFˆ‚rì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢6ˆÁ7B˜7C÷VÁG&ñW5∑6V∆V7FVE”∞¢ñbÜ'WGFˆ‚ÊFF6WBÁ˜7D6ˆ∆∆V7Fñˆ„””“vfVGW&VBró∞¢vóBFˆvv∆T6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7Fñˆ‚Ü'WGFˆ‚ì∞¢ñbÜFñ∆ˆrÊó46ˆÊÊV7FVBbfVÁG&ñW5∑6V∆V7FVE”””◊˜7Bó∞¢6ˆÁ7B67&ˆ∆√÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁvñ∂í◊&VFW"÷6ˆÁFVÁBríÁ67&ˆ∆≈F˜∞¢G&rÇì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁvñ∂í◊&VFW"÷6ˆÁFVÁBríÁ67&ˆ∆≈F˜◊67&ˆ∆√∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊˜7B÷6ˆ∆∆V7Fñˆ„“&fVGW&VB%“rìÚÊfˆ7W2Çì∞¢–¢&WGW&„∞¢–¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF÷f∆r◊˜7Bríó∂˜V‰6ˆ÷◊VÊóGï˜7Df∆rá˜7Bì∑&WGW&„∑–¢ñbÜ'WGFˆ‚ÊFF6WBÊ˜vÂ˜7D7Fñˆ‚ó∞¢˜V‰˜v‰6ˆ÷◊VÊóGï˜7D7Fñˆ‚á˜7B∆'WGFˆ‚ÊFF6WBÊ˜vÂ˜7D7Fñˆ‚∆VFóFñÊs”Á∞¢ñbÜVFóFñÊrñG&rÇì∞¢V«6RFñ∆ˆrÊ6∆˜6RÇì∞¢ˆÂ˜7D6ÜÊvSÚ‚Çì∞¢“ì∞¢&WGW&„∞¢–¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í÷6∆˜6Rríó∂Fñ∆ˆrÊ6∆˜6RÇì∑&WGW&„∑–¢ñbÜ'W7íó&WGW&„∞¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í÷ÊWáBríó∞¢6V∆V7FVB≤≥∞¢G&rÇì∞¢6fUvó&VE&˜WFRÇì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊vñ∂í÷6∆˜6U“ríÊfˆ7W2Çì∞¢&WGW&„∞¢–¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í÷vñgBríó∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢fˆñB˜V‰vñgE6Ü˜f˜%&ˆfñ∆Rá˜7BÊWFÜ˜%ˆñB«˜7BÊWFÜ˜$Ê÷W««˜7BÁW6W&Ê÷W«¬utï$TB÷V÷&W"r∆6ˆ÷◊VÊóGîñBì∞¢&WGW&„∞¢–¢'W7ì◊G'VS∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í◊6Ü&Rríó∞¢vóB6Ü&T6ˆ÷◊VÊóGï˜7BÜ6ˆ÷◊VÊóGîñB«˜7B¬wvñ∂írì∞¢÷V«6RñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í÷∆ñ∂Rríó∞¢6ˆÁ7B&Wfñ˜W3◊˜7BÊ◊ï˜&V7FñˆÁ3ÚÊñÊ6«VFW2Çv∆ñ∂Rró«∆f«6S∞¢6ˆÁ7B&W7V«C÷vóBíÇr˜˜7G2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBá˜7BÊñBí≤r˜&V7FñˆÁ2r¬uı5Br«∑&V7Fñˆ„¢v∆ñ∂Rw“ì∞¢6ˆÁ7B7FófS“&W7V«BÊ7FófS∞¢6ˆÁ7B&V7FñˆÁ3“á˜7BÊ◊ï˜&V7FñˆÁ7«≈µ“íÊfñ«FW"á&V7Fñˆ„”Á&V7Fñˆ‚”“v∆ñ∂Rrì∞¢˜7BÊ◊ï˜&V7FñˆÁ3÷7FófSı≤‚‚Á&V7FñˆÁ2¬v∆ñ∂Ru”ß&V7FñˆÁ3∞¢˜7BÁ&V7FñˆÂˆ6˜VÁG3◊≤‚‚Á˜7BÁ&V7FñˆÂˆ6˜VÁG2∆∆ñ∂S§÷FÇÊ÷ÇÉ¬ÑÁV÷&W"á˜7BÁ&V7FñˆÂˆ6˜VÁG3ÚÊ∆ñ∂Ró«√í¥ÁV÷&W"Ü7FófRí‘ÁV÷&W"á&Wfñ˜W2íó”∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ7FófRíì∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“~)ö∆ñ∂R+rr∑˜7BÁ&V7FñˆÂˆ6˜VÁG2Ê∆ñ∂S∞¢÷V«6RñbÜ'WGFˆ‚ÊÜ4GG&ñ'WFRÇvFF◊vñ∂í◊6fRríbg6fVBó∞¢6ˆÁ7BF&∆S◊6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜6fVE˜˜7G2rì∞¢6ˆÁ7Bv56fVC◊6fVBÊÜ2á˜7BÊñBì∞¢6ˆÁ7B&W7V«C◊v56fVCˆvóBF&∆RÊFV∆WFRÇíÊWÇw˜7EˆñBr«˜7BÊñBì¶vóBF&∆RÊñÁ6W'Bá∑˜7EˆñCß˜7BÊñG“ì∞¢ñbá&W7V«BÊW'&˜"bg&W7V«BÊW'&˜"Ê6ˆFR”“s#3SRróFá&˜r&W7V«BÊW'&˜#∞¢6ˆÁ7B6ˆ∆∆V7Fñˆ„◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñC˜7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3ÚÁ6fVC¶ÁV∆√∞¢f˜"Ü6ˆÁ7B∆ó7BˆbÊWr6WBÖ∑6fVB∆6ˆ∆∆V7FñˆÂ“íó∞¢ñbáv56fVBñ∆ó7CÚÊFV∆WFRá˜7BÊñBì∞¢V«6R∆ó7CÚÁ6WBá˜7BÊñB∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇíì∞¢–¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÇv56fVBíì∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC◊v56fVCÚu6fRs¢uVÁ6fRs∞¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜW'&˜"ÊÊ÷R”“t&˜'DW'&˜"róFˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢6fUvó&VE&˜WFRÇì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbb7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGïF#””“w6fVBró&VÊFW$6ˆ÷◊VÊóGíÇì∞¢“«∂ˆÊ6SßG'VW“ì∞¢G&rÇì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞¢6fUvó&VE&˜WFRÇì∞¢fˆñB∆ˆD6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2Ü6ˆ÷◊VÊóGîñBíÁFÜV‚Ü6ˆ∆∆V7Fñˆ„”Á∞¢ñbÇFñ∆ˆrÊó46ˆÊÊV7FVBó&WGW&„∞¢ñbÜ6ˆ∆∆V7Fñˆ‚ÊW'&˜"óFá&˜r6ˆ∆∆V7Fñˆ‚ÊW'&˜#∞¢6fVC÷6ˆ∆∆V7Fñˆ‚Á6fVC∞¢6ˆÁ7B'WGFˆ„÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊vñ∂í◊6fU“rì∞¢6ˆÁ7Bó56fVC◊6fVBÊÜ2ÜVÁG&ñW5∑6V∆V7FVE“ÊñBì∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜó56fVBíì∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷ó56fVCÚuVÁ6fRs¢u6fRs∞¢“íÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚Çuvñ∂í6fR7FGW2VÊfñ∆&∆Rr∆W'&˜"íì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚6Ü&T6ˆ÷◊VÊóGï˜7BÜ6ˆ÷◊VÊóGîñB«˜7B∆∂ñÊC“w˜7Bró∞¢6ˆÁ7BW&√÷ÊWrU$¬Ü∆ˆ6Fñˆ‚ÁFÜÊ÷R∆∆ˆ6Fñˆ‚Ê˜&ñvñ‚ì∞¢W&¬Á6V&6Ö&◊2Á6WBÇv6ˆ÷◊VÊóGír∆6ˆ÷◊VÊóGîñBì∞¢W&¬Á6V&6Ö&◊2Á6WBÜ∂ñÊB«˜7BÊñBì∞¢ñbÜÊfñvF˜"Á6Ü&Ró∞¢G'ó∂vóBÊfñvF˜"Á6Ü&Rá∑FóF∆Sß˜7BÁFóF∆W«¬utï$TB˜7Br«W&√ßW&¬Êá&Vg“ì∑&WGW&„∑–¢6F6ÇÜW'&˜"ó∂ñbÜW'&˜"ÊÊ÷S””“t&˜'DW'&˜"ró&WGW&„∑–¢–¢vóBÊfñvF˜"Ê6∆ó&ˆ&BÁw&óFUFWáBáW&¬Êá&Vbì∞¢Fˆ7BÜ∂ñÊC””“wvñ∂ísÚuvñ∂í∆ñÊ≤6˜ñVB‚s¢u˜7B∆ñÊ≤6˜ñVB‚rì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚˜VÂ6Ü&VD6ˆ÷◊VÊóGï˜7BÇó∞¢6ˆÁ7BW&√÷ÊWrU$¬Ü∆ˆ6Fñˆ‚Êá&Vbì∞¢6ˆÁ7B6ˆ÷◊VÊóGîñC◊W&¬Á6V&6Ö&◊2ÊvWBÇv6ˆ÷◊VÊóGírì∞¢6ˆÁ7Bvñ∂îñC◊W&¬Á6V&6Ö&◊2ÊvWBÇwvñ∂írì∞¢6ˆÁ7B˜7DñC◊vñ∂îñG««W&¬Á6V&6Ö&◊2ÊvWBÇw˜7Brì∞¢6ˆÁ7BWVñC“ıÂ≥”ñ÷e◊≥á“ÉÛ¢’≥”ñ÷e◊≥G“ó≥7“’≥”ñ÷e◊≥'“Bˆì∞¢ñbÇWVñBÁFW7BÜ6ˆ÷◊VÊóGîñG«¬rró«¬WVñBÁFW7Bá˜7DñG«¬rríó&WGW&‚f«6S∞¢ñbÇ7FFRÁW6W"ó∂˜V‰WFÇÇì∑&WGW&‚f«6S∑–¢6ˆÁ7BW6W$ñC◊7FFRÁW6W"ÊñC∞¢6ˆÁ7B&WfV∆VC÷vóB&WfVƒ6ˆ÷◊VÊóGï˜7BÜ6ˆ÷◊VÊóGîñB«˜7DñB«vñ∂îñCÚwvñ∂ís¢v∆FW7Br«W6W$ñB¬Çì”Ê∆ˆ6Fñˆ‚Êá&Vc””◊W&¬Êá&Vbì∞¢ñbá&WfV∆VBó∞¢W&¬Á6V&6Ö&◊2ÊFV∆WFRÇv6ˆ÷◊VÊóGírì∞¢W&¬Á6V&6Ö&◊2ÊFV∆WFRÇwvñ∂írì∞¢W&¬Á6V&6Ö&◊2ÊFV∆WFRÇw˜7Brì∞¢Üó7F˜'íÁ&W∆6U7FFRÜÜó7F˜'íÁ7FFR¬rr«W&¬ì∞¢–¢&WGW&‚G'VS∞ß–†¶7ñÊ2gVÊ7Fñˆ‚&WfVƒ6ˆ÷◊VÊóGï˜7BÜ6ˆ÷◊VÊóGîñB«˜7DñB«6V7Fñˆ‚«W6W$ñB«7Fñ∆ƒ7W'&VÁC“Çì”ÁG'VRó∞¢vóB˜V‰6ˆ÷◊VÊóGíÜ6ˆ÷◊VÊóGîñB«6V7Fñˆ‚ì∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñG««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”÷6ˆ÷◊VÊóGîñG«¬7Fñ∆ƒ7W'&VÁBÇíó&WGW&‚f«6S∞¢6ˆÁ7BVÁG&ñW3÷6ˆ÷◊VÊóGîfVVE˜7G2á6V7Fñˆ‚«7FFRÁ˜7G2«7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2ì∞¢6ˆÁ7BñÊFWÉ÷VÁG&ñW2ÊfñÊDñÊFWÇá˜7C”Á˜7BÊñC””◊˜7DñBì∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W«∆ñÊFWÉ√ó∞¢Fˆ7Bá6V7Fñˆ„””“wvñ∂ísÚuFÜó2vñ∂íVÁG'íó2VÊfñ∆&∆R‚s¢uFÜó2˜7Bó2VÊfñ∆&∆R‚rì∞¢÷V«6Rñbá6V7Fñˆ„””“wvñ∂író∞¢˜V‰6ˆ÷◊VÊóGïvñ∂íÜVÁG&ñW2«˜7DñBì∞¢÷V«6W∞¢vó&VDfVVEvS◊∑66˜S¶6ˆ÷◊VÊóGîfVVEvU66˜RáW6W$ñB∆6ˆ÷◊VÊóGîñB«6V7Fñˆ‚í«vS§÷FÇÊf∆ˆ˜"ÜñÊFWÇÙ4Ù‘’T‰ïEïÙdTTEıtUı4ï§Ró”∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢BÇwfñWrríÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊˜7C“"r¥552ÊW66Rá˜7DñBí≤r%“rìÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢v6VÁFW"w“ì∞¢–¢&WGW&‚G'VS∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGï˜7D7FñˆÁ2á˜7Bó∞¢ñbÇ7FFRÁW6W#ÚÊñG«¬7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró&WGW&‚rs∞¢ñbá˜7BÊWFÜ˜%ˆñB”◊7FFRÁW6W"ÊñBó&WGW&‚s∆FWFñ«26∆73“&6ˆ÷◊VÊóGí◊˜7B÷˜FñˆÁ2#„«7V÷÷'í&ñ÷∆&V√“%˜7B˜FñˆÁ2#Ó(∫Û¬˜7V÷÷'ì„∆Fób6∆73“&6ˆ÷◊VÊóGí◊˜7B÷˜Fñˆ‚÷'WGFˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷f∆r◊˜7C‰f∆r˜7C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3‚s∞¢&WGW&‚s∆FWFñ«26∆73“&6ˆ÷◊VÊóGí◊˜7B÷˜FñˆÁ2#„«7V÷÷'í&ñ÷∆&V√“%˜7B˜FñˆÁ2#Ó(∫Û¬˜7V÷÷'ì„∆Fób6∆73“&6ˆ÷◊VÊóGí◊˜7B÷˜Fñˆ‚÷'WGFˆÁ2#‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷˜v‚◊˜7B÷7Fñˆ„“&VFóB#‰VFóB˜7C¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷FV∆WFR"FF÷˜v‚◊˜7B÷7Fñˆ„“&FV∆WFR#‰FV∆WFR˜7C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3‚s∞ß–†¶gVÊ7Fñˆ‚˜V‰˜v‰6ˆ÷◊VÊóGï˜7D7Fñˆ‚á˜7B∆7Fñˆ‚∆ˆÂ7V66W72ó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGí∆WFÜ˜#◊7FFRÁW6W#ÚÊñC∞¢ñbÇ6ˆ÷◊VÊóGó«¬WFÜ˜'««˜7BÊWFÜ˜%ˆñB”÷WFÜ˜'«¬7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W«¬BÇv6ˆ÷◊VÊóGï˜7D7Fñˆ‰Fñ∆ˆrríó&WGW&„∞¢6ˆÁ7BVFóFñÊs÷7Fñˆ„””“vVFóBs∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v6ˆ÷◊VÊóGï˜7D7Fñˆ‰Fñ∆ˆrs∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷Fñ∆ˆrs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v6ˆ÷◊VÊóGï˜7D7FñˆÂFóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“&6ˆ÷◊VÊóGï˜7D7FñˆÂFóF∆R#‚r≤ÜVFóFñÊsÚtVFóB˜7Bs¢tFV∆WFR˜7CÚrí≤s¬ˆÉ#„∆f˜&”‚r∞¢ÜVFóFñÊsÚs∆∆&V¬6∆73“&fñV∆B#ÂFóF∆S∆ñÁWBÊ÷S“'FóF∆R"&WVó&VB÷Ü∆VÊwFÉ“###„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆÁFVÁC«FWáF&VÊ÷S“&&ˆGí"÷Ü∆VÊwFÉ“#"&˜w3“#b#„¬˜FWáF&V„¬ˆ∆&V√‚s†¢s«ÂFÜó2W&÷ÊVÁF«íFV∆WFW2FÜR˜7BÊBóG26ˆ÷÷VÁG2„¬˜‚rí∞¢s«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜„∆Fób6∆73“'vó&VB÷Fñ∆ˆr÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B#‰6Ê6V√¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚GóS“'7V&÷óB"6∆73“"r≤ÜVFóFñÊsÚw&ñ÷'ís¢wvó&VB÷Fñ∆ˆr÷FÊvW"rí≤r#‚r≤ÜVFóFñÊsÚu6fR6ÜÊvW2s¢tFV∆WFR˜7Brí≤s¬ˆ'WGFˆ„„¬ˆFóc„¬ˆf˜&”‚s∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí∆6Ê6V√÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“&'WGFˆ‚%“rí«7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢ñbÜVFóFñÊró∞¢f˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VS◊˜7BÁFóF∆W«¬rs∞¢f˜&“ÊV∆V÷VÁG2Ê&ˆGíÁf«VS◊˜7BÊ&ˆGó«¬rs∞¢–¢6ˆÁ7Bó47W'&VÁC“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbg7FFRÁW6W#ÚÊñC””÷WFÜ˜#∞¢6Ê6V¬ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÊFñ∆ˆrÊ6∆˜6RÇíì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆WfVÁC”Á∂ñbá7V&÷óBÊFó6&∆VBñWfVÁBÁ&WfVÁDFVfV«BÇì∑“ì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”ÊFñ∆ˆrÁ&V÷˜fRÇí«∂ˆÊ6SßG'VW“ì∞¢f˜&“ÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbá7V&÷óBÊFó6&∆VBó&WGW&„∞¢ñbÇó47W'&VÁBÇíó∂Fñ∆ˆrÊ6∆˜6RÇì∑&WGW&„∑–¢6ˆÁ7B6ÜÊvW3÷VFóFñÊs˜∑FóF∆S¶f˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VRÁG&ñ“Çí∆&ˆGì¶f˜&“ÊV∆V÷VÁG2Ê&ˆGíÁf«VRÁG&ñ“Çó”¶ÁV∆√∞¢ñbÜVFóFñÊrbb6ÜÊvW2ÁFóF∆Ró∑7FGW2ÁFWáD6ˆÁFVÁC“tVÁFW"FóF∆R‚s∑&WGW&„∑–¢7V&÷óBÊFó6&∆VC÷6Ê6V¬ÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢G'ó∞¢6ˆÁ7B˜7G3◊6"Êg&ˆ“Çw˜7G2rì∞¢6ˆÁ7B◊WFFñˆ„÷VFóFñÊs˜˜7G2ÁWFFRÜ6ÜÊvW2ìß˜7G2ÊFV∆WFRÇì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB◊WFFñˆ‚ÊWÇvñBr«˜7BÊñBíÊWÇvWFÜ˜%ˆñBr∆WFÜ˜"íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGíÊñBê¢ÊWÇw&V÷˜fVBr∆f«6RíÁ6V∆V7BÇvñBríÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇFFóFá&˜rÊWrW'&˜"ÇuFÜó2˜7Bó2ÊÚ∆ˆÊvW"fñ∆&∆R‚rì∞¢÷6F6ÇÜW'&˜"ó∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢7V&÷óBÊFó6&∆VC÷6Ê6V¬ÊFó6&∆VC÷f«6S∞¢&WGW&„∞¢–¢Fñ∆ˆrÊ6∆˜6RÇì∞¢Fˆ7BÜVFóFñÊsÚu˜7BWFFVB‚s¢u˜7BFV∆WFVB‚rì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÜVFóFñÊró∞¢ˆ&¶V7BÊ76ñv‚á˜7B∆6ÜÊvW2ì∞¢6ˆÁ7B7W'&VÁC◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””◊˜7BÊñBì∞¢ñbÜ7W'&VÁBîˆ&¶V7BÊ76ñv‚Ü7W'&VÁB∆6ÜÊvW2ì∞¢÷V«6W∞¢7FFRÁ˜7G3◊7FFRÁ˜7G2Êfñ«FW"ÜóFV””ÊóFV“ÊñB”◊˜7BÊñBì∞¢7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3ÚÁ6fVBÊFV∆WFRá˜7BÊñBì∞¢7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3ÚÊfVGW&VBÊFV∆WFRá˜7BÊñBì∞¢–¢ˆÂ7V66W73Ú‚ÜVFóFñÊrì∞¢ñbÇBÇv6∆˜6T∆ˆ6≈&ˆfñ∆RríbbBÇv&6¥6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊD6Üñ∆BÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGï˜7D÷VFñ÷&∑WáW&«2«FóF∆Ró∞¢6ˆÁ7Bñ÷vW3◊W&«2Êfñ«FW"áW&√”ÁGóVˆbW&√””“w7G&ñÊrrbbıÊáGG3Û•¬ı¬ÚˆíÁFW7BáW&¬íì∞¢ñbÇñ÷vW2Ê∆VÊwFÇó&WGW&‚rs∞¢6ˆÁ7Bfó6ñ&∆S‘÷FÇÊ÷ñ‚Üñ÷vW2Ê∆VÊwFÇ√2ì∞¢&WGW&‚s∆Fób6∆73“'vó&VB◊˜7B÷ñ÷vW2vó&VB◊˜7B÷ñ÷vW2“r∑fó6ñ&∆R≤r"FF◊˜7B÷ñ÷vW3“"r∂W66TÖD‘¬Ñ•4Ù‚Á7G&ñÊvñgíÜñ÷vW2íí≤r"FF÷ñ÷vR◊FóF∆S“"r∂W66TÖD‘¬áFóF∆W«¬u˜7Bñ÷vW2rí≤r#‚r∞¢ñ÷vW2Á6∆ñ6RÉ«fó6ñ&∆RíÊ÷ÇáW&¬∆ñÊFWÇì”Á∞¢6ˆÁ7B&V÷ñÊñÊs÷ñÊFWÉ””◊fó6ñ&∆R”ˆñ÷vW2Ê∆VÊwFÇ◊fó6ñ&∆S£∞¢&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷˜V‚◊˜7B÷ñ÷vS“"r∂ñÊFWÇ≤r"&ñ÷∆&V√“$˜V‚ñ÷vRr≤ÜñÊFWÇ≥í≤rˆbr∂ñ÷vW2Ê∆VÊwFÇ≤r#‚r∞¢s∆ñ÷rFV6ˆFñÊs“&7ñÊ2"7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“""∆ˆFñÊs“&∆ßí#‚r∞¢á&V÷ñÊñÊsÚs«7‚6∆73“'vó&VB◊˜7B÷ñ÷vR÷6˜VÁB"&ñ÷ÜñFFV„“'G'VR#‚≤r∑&V÷ñÊñÊr≤s¬˜7„‚s¢rrí≤s¬ˆ'WGFˆ„‚s∞¢“íÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s∞ß–†¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BG&ñvvW#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚◊˜7B÷ñ÷vU“rì∞¢6ˆÁ7Bv∆∆W'ì◊G&ñvvW#ÚÊ6∆˜6W7BÇu∂FF◊˜7B÷ñ÷vW5“rì∞¢ñbÇv∆∆W'íó&WGW&„∞¢6ˆÁ7BW&«3‘•4Ù‚Á'6RÜv∆∆W'íÊFF6WBÁ˜7Dñ÷vW2ì∞¢∆WBñÊFWÉ‘ÁV÷&W"áG&ñvvW"ÊFF6WBÊ˜VÂ˜7Dñ÷vRì∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÜv∆∆W'íÊFF6WBÊñ÷vUFóF∆R¿¢s∆Fób6∆73“'vó&VB◊˜7B÷ñ÷vR◊fñWvW"#„∆ñ÷r«C“""G&vv&∆S“&f«6R#„¬ˆFóc‚r∞¢áW&«2Ê∆VÊwFÉ„Ús∆Fób6∆73“'vó&VB◊˜7B÷ñ÷vR÷6ˆÁG&ˆ«2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷ñ÷vR◊&Wfñ˜W3Â&Wfñ˜W3¬ˆ'WGFˆ„„«7‚&ˆ∆S“'7FGW2#„¬˜7„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷ñ÷vR÷ÊWáC‰ÊWáC¬ˆ'WGFˆ„„¬ˆFóc‚s¢rríì∞¢Fñ∆ˆrÊ6∆74∆ó7BÊFBÇwvó&VB◊˜7B÷ñ÷vR÷Fñ∆ˆrrì∞¢6ˆÁ7BfñWvW#÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÁvó&VB◊˜7B÷ñ÷vR◊fñWvW"rí∆ñ÷vS◊fñWvW"ÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢6ˆÁ7B&Wfñ˜W3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷ñ÷vR◊&Wfñ˜W5“rí∆ÊWáC÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷ñ÷vR÷ÊWáE“rì∞¢gVÊ7Fñˆ‚6Ü˜rÇó∞¢ñ÷vRÁ7&3◊W&«5∂ñÊFWÖ”∞¢ñ÷vRÊ«C“u˜7Bñ÷vRr≤ÜñÊFWÇ≥í≤rˆbr∑W&«2Ê∆VÊwFÉ∞¢ñbá&Wfñ˜W2ó∂Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“ríÁFWáD6ˆÁFVÁC“ÜñÊFWÇ≥í≤rÚr∑W&«2Ê∆VÊwFÉ∑–¢–¢gVÊ7Fñˆ‚7FWÜFV«Fó∞¢6ˆÁ7BF&vWC÷ñÊFWÇ∂FV«F∞¢ñbáF&vWC„”bgF&vWC«W&«2Ê∆VÊwFÇó∂ñÊFWÉ◊F&vWC∑6Ü˜rÇì∑–¢–¢ñbá&Wfñ˜W2ó∞¢&Wfñ˜W2ÊˆÊ6∆ñ6≥“Çì”Á7FWÇ”ì∞¢ÊWáBÊˆÊ6∆ñ6≥“Çì”Á7FWÉì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆∂Wì”Á∞¢ñbÜ∂WíÊ∂Wì””“t'&˜t∆VgBw«∆∂WíÊ∂Wì””“t'&˜u&ñváBró∞¢∂WíÁ&WfVÁDFVfV«BÇì∑7FWÜ∂WíÊ∂Wì””“t'&˜t∆VgBsÚ”£ì∞¢–¢“ì∞¢∆WB7vóS∞¢fñWvW"ÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r«ˆñÁFW#”Á∞¢ñbÇˆñÁFW"Êó5&ñ÷'ó««ˆñÁFW"ÁˆñÁFW%GóS””“v÷˜W6Rró&WGW&„∞¢7vóS◊∂ñCßˆñÁFW"ÁˆñÁFW$ñB«ÉßˆñÁFW"Ê6∆ñVÁEÇ«ìßˆñÁFW"Ê6∆ñVÁEó”∞¢fñWvW"Á6WEˆñÁFW$6GW&RáˆñÁFW"ÁˆñÁFW$ñBì∞¢“ì∞¢fñWvW"ÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW'Wr«ˆñÁFW#”Á∞¢ñbá7vóSÚÊñB”◊ˆñÁFW"ÁˆñÁFW$ñBó&WGW&„∞¢6ˆÁ7BGÉ◊ˆñÁFW"Ê6∆ñVÁEÇ◊7vóRÁÇ∆Gì◊ˆñÁFW"Ê6∆ñVÁEí◊7vóRÁì∞¢7vóS÷ÁV∆√∞¢ñbÑ÷FÇÊ'2ÜGÇì„CRbd÷FÇÊ'2ÜGÇì‰÷FÇÊ'2ÜGííó7FWÜGÉ√Û¢”ì∞¢“ì∞¢fñWvW"ÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&6Ê6V¬r¬Çì”Á∑7vóS÷ÁV∆√∑“ì∞¢–¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∂ñbáG&ñvvW"Êó46ˆÊÊV7FVBóG&ñvvW"Êfˆ7W2Çì∑“«∂ˆÊ6SßG'VW“ì∞¢6Ü˜rÇì∞ß“ì∞†¶gVÊ7Fñˆ‚&VÊFW%˜7D6&Báó∞¢6ˆÁ7B˜FñˆÁ3‘'&íÊó4'&íáÊ÷WFFFÚÊ˜FñˆÁ2ì˜Ê÷WFFFÊ˜FñˆÁ3•µ“«f˜FW3“áÁf˜FUˆ6˜VÁG7«≈µ“í«F˜F√◊f˜FW2Á&VGV6RÇÜ∆‚ì”Ê∂‚√ì∞¢6ˆÁ7B÷VFñW&«3‘'&íÊó4'&íáÊ÷WFFFÚÊ÷VFñ˜W&«2ì˜Ê÷WFFFÊ÷VFñ˜W&«3¢áÊ÷WFFFÚÊ÷VFñ˜W&√ı∑Ê÷WFFFÊ÷VFñ˜W&≈”•µ“ì∞¢6ˆÁ7B÷VFñ÷ó46ˆ÷◊VÊóGïvñ∂íáì˜vñ∂ïFñ∆T÷&∑Wáì¶6ˆ÷◊VÊóGï˜7D÷VFñ÷&∑WÜ÷VFñW&«2«ÁFóF∆Rì∞¢∆WBñÁFW&7FófS“rs∞¢ñbáÊ∂ñÊC””“wˆ∆¬ró∞¢ñÁFW&7FófS“s∆Fób6∆73“'ˆ∆¬÷˜FñˆÁ2#‚r∂˜FñˆÁ2Ê÷ÇÜÚ∆íì”Á∂6ˆÁ7B„◊f˜FW5∂ï◊«√«W&6VÁC◊F˜F√Ù÷FÇÁ&˜VÊBÜ‚˜F˜F¬£ì£∑&WGW&‚s∆'WGFˆ‚6∆73“'ˆ∆¬÷˜Fñˆ‚r≤áÊ◊ï˜f˜FS””÷ìÚw6V∆V7FVBs¢rrí≤r"FF◊f˜FR◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r"FF◊f˜FR÷˜Fñˆ„“"r∂í≤r#„«7„‚r∂W66TÖD‘¬ÜÚí≤s¬˜7„„«7‚6∆73“'ˆ∆¬◊&W7V«B#‚r∂‚≤r+rr∑W&6VÁB≤rS¬˜7„„«7‚6∆73“'ˆ∆¬÷&""7Gñ∆S“'vñGFÉ¢r∑W&6VÁB≤rR#„¬˜7„„¬ˆ'WGFˆ„‚s∑“íÊ¶ˆñ‚Çrrí≤s¬ˆFóc„«6∆73“&ÜñÁB#‚r≤áÊ◊ï˜f˜FS””÷ÁV∆√Úuf˜FRFÚ6VR6ˆ÷◊VÊóGí&W7V«G2s¢uñ˜W"f˜FRó2&V6˜&FVB+rr∑F˜F¬≤rf˜FRá2írí≤s¬˜‚s∞¢÷V«6RñbáÊ∂ñÊC””“wVó¢rbd'&íÊó4'&íáÊ÷WFFFÚÁVW7FñˆÁ2íó∞¢6ˆÁ7BVW7FñˆÁ3◊Ê÷WFFFÁVW7FñˆÁ2«&W7V«C◊7FFRÁVó•&W7V«G3ÚÂ∑ÊñE”∞¢ñbá&W7V«Bó∞¢6ˆÁ7B&˜w3◊VW7FñˆÁ2Ê÷Çá∆íì”Á∂6ˆÁ7B#◊&W7V«BÁ&W7V«G3ÚÂ∂ï◊««∑“∆6˜'&V7EFWáC◊Ê˜FñˆÁ3ÚÂ∑"Ê6˜'&V7EˆñÊFWÖ◊«¬uVÊfñ∆&∆Rs∑&WGW&‚s∆'Fñ6∆R6∆73“'Vó¢◊&W7V«B◊VW7Fñˆ‚#„∆#‚r≤Üí≥í≤r‚r∂W66TÖD‘¬áÁ&ˆ◊Bí≤s¬ˆ#„«6∆73“"r≤á"Ê6˜'&V7CÚwVó¢÷Á7vW"÷6˜'&V7Bs¢wVó¢÷Á7vW"◊w&ˆÊrrí≤r#‚r≤á"Ê6˜'&V7CÚ~)…26˜'&V7Bs¢~)…RñÊ6˜'&V7Brí≤r+r6˜'&V7BÁ7vW#¢r∂W66TÖD‘¬Ü6˜'&V7EFWáBí≤s¬˜„¬ˆ'Fñ6∆S‚s∑“íÊ¶ˆñ‚Çrrì∞¢ñÁFW&7FófS“s«6V7Fñˆ‚6∆73“'Vó¢◊&W7V«G2#„∆Fób6∆73“'Vó¢◊66˜&R#„«7„ÂîıU"44ı$S¬˜7„„«7G&ˆÊs‚r¥ÁV÷&W"á&W7V«BÁ66˜&Rí≤rÚr¥ÁV÷&W"á&W7V«BÁF˜F¬í≤s¬˜7G&ˆÊs„«6÷∆√‚r¥÷FÇÁ&˜VÊBÑÁV÷&W"á&W7V«BÁ66˜&RíÙ÷FÇÊ÷ÇÉƒÁV÷&W"á&W7V«BÁF˜F¬íí£í≤rR6˜'&V7C¬˜6÷∆√„¬ˆFóc‚r∑&˜w2≤s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊Vó¢◊&WF∂S“"r∂W66TÖD‘¬áÊñBí≤r#Â&WF∂RVó£¬ˆ'WGFˆ„„¬˜6V7Fñˆ„‚s∞¢÷V«6W∞¢ñÁFW&7FófS“s∆f˜&“6∆73“'Vó¢◊'V‚÷f˜&“"FF◊Vó¢◊7V&÷óC“"r∂W66TÖD‘¬áÊñBí≤r#„∆FóbFF◊Vó¢◊6WGW„∆∆&V¬6∆73“&fñV∆B#Â∆í÷ˆFS«6V∆V7BFF◊Vó¢÷÷ˆFS„∆˜Fñˆ‚f«VS“&6∆76ñ2#‰6∆76ñ2+rÊÚFñ÷W#¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'Fñ÷VB#ÂFñ÷VB+r6V6ˆÊG2W"VW7Fñˆ„¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&ÜV∆¬#‰ÜV∆¬÷ˆFR+rR6V6ˆÊG2ÊBf∆óVBÁ7vW'3¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„«FF◊Vó¢÷GFV◊B◊7FGW2&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF◊Vó¢◊7F'CÂ7F'BVó£¬ˆ'WGFˆ„„¬ˆFóc„∆FóbFF◊Vó¢◊∆íÜñFFV„„«FF◊Vó¢◊&ˆw&W72&ˆ∆S“'7FGW2#„¬˜„«FF◊Vó¢÷6∆ˆ6≤&ˆ∆S“'Fñ÷W""ÜñFFV„„¬˜„∆ˆ¬6∆73“'Vó¢◊'V‚◊VW7FñˆÁ2#‚r∑VW7FñˆÁ2Ê÷Çá∆íì”‚s∆∆í6∆73“'Vó¢◊'V‚◊VW7Fñˆ‚#„∆#‚r∂W66TÖD‘¬áÁ&ˆ◊Bí≤s¬ˆ#„∆Fób6∆73“'Vó¢◊'V‚÷˜FñˆÁ2#‚r≤áÊ˜FñˆÁ7«≈µ“íÊ÷ÇÜ˜Fñˆ‚∆¢ì”‚s∆∆&V¬6∆73“'Vó¢◊'V‚÷˜Fñˆ‚#„∆ñÁWBGóS“'&FñÚ"Ê÷S“'Vó¢÷Á7vW"“r∂í≤r"f«VS“"r∂¢≤r"&WVó&VC„«7„‚r∂W66TÖD‘¬Ü˜Fñˆ‚í≤s¬˜7„„¬ˆ∆&V√‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc„¬ˆ∆ì‚ríÊ¶ˆñ‚Çrrí≤s¬ˆˆ√„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF◊Vó¢÷&6≥‰&6≥¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF◊Vó¢÷ÊWáC‰ÊWáC¬ˆ'WGFˆ„‚∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB#Â7V&÷óBVó£¬ˆ'WGFˆ„„¬ˆFóc„¬ˆf˜&”‚s∞¢–¢ñÁFW&7FófR≥“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊Vó¢◊&Ê∂ñÊw3“"r∂W66TÖD‘¬áÊñBí≤r#ÂVó¢&Ê∂ñÊw3¬ˆ'WGFˆ„‚s∞¢÷V«6RñbáÊ∂ñÊC””“wVó¢ró∞¢ñÁFW&7FófS“s∆Fób6∆73“'ˆ∆¬÷˜FñˆÁ2#‚r∂˜FñˆÁ2Ê÷ÇÜÚ∆íì”‚s∆'WGFˆ‚6∆73“'ˆ∆¬÷˜Fñˆ‚r≤áÊ◊ï˜f˜FS””÷ìÚw6V∆V7FVBs¢rrí≤r"FF◊f˜FR◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r"FF◊f˜FR÷˜Fñˆ„“"r∂í≤r#„«7„‚r∂W66TÖD‘¬ÜÚí≤s¬˜7„„¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc„«6∆73“&ÜñÁB#‰∆Vv7íVó¢+r6Üˆ˜6R‚Á7vW#¬˜‚s∞¢–¢6ˆÁ7Bñ6ˆÁ3◊∂∆ñ∂S¢	˘“r∆∆˜fS¢~)⁄N˚àÚr∆∆VvÉ¢	˘à"r«v˜s¢	˘ä‚r«7W˜'C¢	˙I“w”∞¢6ˆÁ7B&V7FñˆÁ3‘ˆ&¶V7BÊ∂Wó2Üñ6ˆÁ2íÊ÷á#”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"&ñ÷∆&V√“%&V7Br∑"≤r"6∆73“'&V7Fñˆ‚r≤áÊ◊ï˜&V7FñˆÁ3ÚÊñÊ6«VFW2á"ìÚw6V∆V7FVBs¢rrí≤r"FF◊&V7B◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r"FF◊&V7Fñˆ„“"r∑"≤r#‚r∂ñ6ˆÁ5∑%“≤rr≤áÁ&V7FñˆÂˆ6˜VÁG3ÚÂ∑%◊«√í≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrì∞¢6ˆÁ7B6ˆ∆∆V7FñˆÁ3◊7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3∞¢6ˆÁ7B7FñˆÁ3“s∆Fób6∆73“&6ˆ÷◊VÊóGí◊˜7B÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6Ü&R÷6ˆ÷◊VÊóGí◊˜7CÂ6Ü&R˜7C¬ˆ'WGFˆ„‚r∞¢Ü6ˆ∆∆V7FñˆÁ2bb6ˆ∆∆V7FñˆÁ2Ê∆ˆFñÊrbb6ˆ∆∆V7FñˆÁ2ÊW'&˜#¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊˜7B÷6ˆ∆∆V7Fñˆ„“'6fVB"FF◊˜7B÷ñC“"r∂W66TÖD‘¬áÊñBí≤r"&ñ◊&W76VC“"r∂6ˆ∆∆V7FñˆÁ2Á6fVBÊÜ2áÊñBí≤r#‚r≤Ü6ˆ∆∆V7FñˆÁ2Á6fVBÊÜ2áÊñBìÚuVÁ6fRs¢u6fR˜7Brí≤s¬ˆ'WGFˆ„‚r∞¢6ˆ÷◊VÊóGï˜7DfVGW&T'WGFˆ‚áì¢rrí≤s¬ˆFóc‚s∞¢6ˆÁ7BÊ÷S÷W66TÖD‘¬áÊWFÜ˜$Ê÷W««ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rì∞¢6ˆÁ7BfF#“s«7‚6∆73“'˜7B÷WFÜ˜"÷fF"vó&VB◊&W6VÊ6R÷fF"#‚r≤áÊWFÜ˜$fF#¢s∆ñ÷r7&3“"r∂W66TÖD‘¬áÊWFÜ˜$fF"í≤r"«C“""∆ˆFñÊs“&∆ßí#‚s¢urrí∂66˜VÁE&W6VÊ6T÷&∑WáÊWFÜ˜%ˆñBí≤s¬˜7„‚s∞¢6ˆÁ7BñFVÁFóGì÷fF"≤s«7‚6∆73“'vó&VB◊˜7B÷WFÜ˜"÷6˜í#„«7G&ˆÊs‚r∂Ê÷R≤s¬˜7G&ˆÊs„«6÷∆√‚r∂W66TÖD‘¬ÜÊWrFFRáÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬˜6÷∆√„¬˜7„‚s∞¢6ˆÁ7BWFÜ˜#◊ÊWFÜ˜%ˆñC¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'˜7B÷WFÜ˜""FF◊&ˆfñ∆R÷ñC“"r∂W66TÖD‘¬áÊWFÜ˜%ˆñBí≤r#‚r∂ñFVÁFóGí≤s¬ˆ'WGFˆ„‚s†¢s«7‚6∆73“'˜7B÷WFÜ˜"#‚r∂ñFVÁFóGí≤s¬˜7„‚s∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B˜7B"FF÷6ˆ÷◊VÊóGí◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r#„∆Fób6∆73“'˜7B÷WFÜ˜"◊&˜r#‚r∂WFÜ˜"≤áÊñE˜fW&ñfñVCÚs«7‚6∆73“&ÜñÁB#Ó)…2fW&ñfñVC¬˜7„‚s¢rrí∂6ˆ÷◊VÊóGï˜7D7FñˆÁ2áí≤s¬ˆFóc‚r≤Üó46ˆ÷◊VÊóGïvñ∂íáìÚrs¢s∆É26∆73“'vó&VB◊˜7B◊FóF∆R#‚r∂W66TÖD‘¬áÁFóF∆W«¬u˜7Brí≤s¬ˆÉ3‚r≤áÊ&ˆGìÚs«6∆73“'vó&VB◊˜7B÷&ˆGí#‚r∂W66TÖD‘¬áÊ&ˆGíí≤s¬˜‚s¢rríí∂÷VFñ∂ñÁFW&7FófR≤s∆Fób6∆73“'˜7B◊&V7FñˆÁ2#‚r∑&V7FñˆÁ2≤s¬ˆFóc‚r∂7FñˆÁ2∑&ˆfñ∆T6ˆ÷÷VÁG4÷&∑WáÊWFÜ˜%ˆñB«Ê6ˆ÷÷VÁG2¬w˜7Brí≤s¬ˆ'Fñ6∆S‚s∞ß–¶∆WB6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C÷ÁV∆√∞¶∆WB6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7C÷ÁV∆√∞†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çó∞¢6ˆÁ7B&W7V«C÷6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C∞¢&WGW&‚&W7V«Bbg&W7V«BÊ6ˆ÷◊VÊóGîñC””◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñBbg&W7V«BÁW6W$ñC””◊7FFRÁW6W#ÚÊñC˜&W7V«BÁ&˜w3ßVÊFVfñÊVC∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîFó&V7F˜'îˆÊ∆ñÊT÷&∑Wá&˜w2∆∆WfV«2ó∞¢6ˆÁ7BˆÊ∆ñÊS◊&˜w2Êfñ«FW"Ü÷V÷&W#”Ê÷V÷&W"ÊˆÊ∆ñÊRì∞¢&WGW&‚s«7G&ˆÊr6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷ˆÊ∆ñÊR÷6˜VÁB#„«7‚6∆73“'vó&VB÷ˆÊ∆ñÊR÷F˜B"&ñ÷ÜñFFV„“'G'VR#„¬˜7„‚÷V÷&W'2ˆÊ∆ñÊRÇr∂ˆÊ∆ñÊRÊ∆VÊwFÇ≤rì¬˜7G&ˆÊs‚r∞¢ÜˆÊ∆ñÊRÊ∆VÊwFÉÚs∆Fób6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷ˆÊ∆ñÊR÷∆ó7B#‚r∂ˆÊ∆ñÊRÊ÷Ü÷V÷&W#”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷Fó&V7F˜'í◊&ˆfñ∆S“"r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí≤r#‚r∂6ˆ÷◊VÊóGîfF%vóFÑ&FvRÜ÷V÷&W"ÊfF%˜W&¬«≤‚‚Ê÷V÷&W"¬‚‚Ê∆WfV«2ÊvWBÜ÷V÷&W"ÁW6W%ˆñBí«W6W%ˆñC¶÷V÷&W"ÁW6W%ˆñG“í∞¢s«7‚6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷Ê÷R#‚r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí∂î&˜D&FvRÜ÷V÷&W"í≤s¬˜7„„¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s†¢s«6∆73“&ÜñÁB#‰ÊÚ÷V÷&W'2&RˆÊ∆ñÊR„¬˜‚rì∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîFó&V7F˜'î÷&∑WÇó∞¢6ˆÁ7B&˜w3÷6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì∞¢ñbá&˜w3””◊VÊFVfñÊVBó&WGW&‚s«6∆73“&V◊Gí"&ˆ∆S“'7FGW2#‰∆ˆFñÊr6ˆ÷◊VÊóGí÷V÷&W'>(
c¬˜‚s∞¢ñbá&˜w3””÷ÁV∆¬ó&WGW&‚s∆Fób6∆73“&V◊Gí#„«‰6˜V∆BÊ˜B∆ˆB6ˆ÷◊VÊóGí÷V÷&W'2„¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷Fó&V7F˜'í◊&WG'ìÂ&WG'ì¬ˆ'WGFˆ„„¬ˆFóc‚s∞¢6ˆÁ7B∆WfV«3÷ÊWr÷á7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê÷Ü÷V÷&W#”Â∂÷V÷&W"ÁW6W%ˆñB∆÷V÷&W%“íì∞¢6ˆÁ7B∆VFW'3◊&˜w2Êfñ«FW"Ü÷V÷&W#”Â≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2Ü÷V÷&W"Á&ˆ∆RííÁ6˜'BÇÜ∆"ì”‰ÁV÷&W"Ü"Á&ˆ∆S””“v˜vÊW"rí‘ÁV÷&W"ÜÁ&ˆ∆S””“v˜vÊW"ríì∞¢6ˆÁ7B&V6VÁC◊&˜w2Êfñ«FW"Ü÷V÷&W#”Ê÷V÷&W"ÊˆÂ˜vRì∞¢6ˆÁ7B∑vR∆÷V÷&W$6˜VÁB«&V6VÁD6˜VÁG”÷6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C∞¢6ˆÁ7B∆7C‘÷FÇÊ÷ÇÉƒ÷FÇÊ6Vñ¬á&V6VÁD6˜VÁBÛ3í”ì∞¢6ˆÁ7BvñÊs÷∆7CÚs∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷Fó&V7F˜'í◊vS“'&Wb"r≤ávS”””ÚvFó6&∆VBs¢rrí≤sÓ(i&Wfñ˜W3¬ˆ'WGFˆ„„«7„ÂvRr≤ávR≥í≤rˆbr≤Ü∆7B≥í≤s¬˜7„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷Fó&V7F˜'í◊vS“&ÊWáB"r≤ávS””÷∆7CÚvFó6&∆VBs¢rrí≤s‰ÊWáB(i#¬ˆ'WGFˆ„„¬ˆFóc‚s¢rs∞†¢6ˆÁ7Bw&˜W“Ü∆&V¬∆÷V÷&W'2ì”Ê÷V÷&W'2Ê∆VÊwFÉÚs∆É3‚r∂∆&V¬≤s¬ˆÉ3„«V√‚r∂÷V÷&W'2Ê÷Ü÷V÷&W#”Á∞¢6ˆÁ7BñC÷W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí∆Ê÷S÷W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rì∞¢6ˆÁ7B&ˆ∆S÷÷V÷&W"Á&ˆ∆S””“v˜vÊW"sÚt˜vÊW"s¶÷V÷&W"Á&ˆ∆S””“v÷ˆBsÚt÷ˆFW&F˜"s¢rs∞¢&WGW&‚s∆∆ì„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í◊&ˆfñ∆R"FF÷Fó&V7F˜'í◊&ˆfñ∆S“"r∂ñB≤r#‚r∞¢6ˆ÷◊VÊóGîfF%vóFÑ&FvRÜ÷V÷&W"ÊfF%˜W&¬«≤‚‚Ê÷V÷&W"¬‚‚Ê∆WfV«2ÊvWBÜ÷V÷&W"ÁW6W%ˆñBí«W6W%ˆñC¶÷V÷&W"ÁW6W%ˆñG“í∞¢s«7‚6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷Ê÷R#„«7G&ˆÊs‚r∂Ê÷R≤s¬˜7G&ˆÊs‚r∂î&˜D&FvRÜ÷V÷&W"í≤á&ˆ∆SÚs«6÷∆√‚r∑&ˆ∆R≤s¬˜6÷∆√‚s¢rrí≤s¬˜7„„¬ˆ'WGFˆ„‚r∞¢Ü÷V÷&W"ÁW6W%ˆñC””◊7FFRÁW6W"ÊñCÚrs¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷fˆ∆∆˜r"FF÷Fó&V7F˜'í÷fˆ∆∆˜s“"r∂ñB≤r#‚r∞¢Ü÷V÷&W"Êfˆ∆∆˜vñÊsÚuVÊfˆ∆∆˜rs¢tfˆ∆∆˜rrí≤s¬ˆ'WGFˆ„‚rí≤s¬ˆ∆ì‚s∞¢“íÊ¶ˆñ‚Çrrí≤s¬˜V√‚s¢rs∞¢&WGW&‚s∆FWFñ«26∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í÷7FófóGí"˜V„„«7V÷÷'ìÂvÜ˛(	ó2ˆÊ∆ñÊS¬˜7V÷÷'ì‚r∞¢s∆FóbFF÷Fó&V7F˜'í÷ˆÊ∆ñÊS‚r∂6ˆ÷◊VÊóGîFó&V7F˜'îˆÊ∆ñÊT÷&∑Wá&˜w2∆∆WfV«2í≤s¬ˆFóc„¬ˆFWFñ«3‚r∞¢s∆É#‰∆¬÷V÷&W'2Çr∂÷V÷&W$6˜VÁB≤rì¬ˆÉ#‚r∂w&˜WÇt∆VFW'2r∆∆VFW'2í∂w&˜WÇu&V6VÁF«í¶ˆñÊVBr«&V6VÁBí∑vñÊr∞¢á&˜w2Ê∆VÊwFÉÚrs¢s«6∆73“&ÜñÁB#‰ÊÚ÷V÷&W'2ñWB„¬˜‚rì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íÜ6ˆ÷◊VÊóGí«W&ñˆFñ3÷f«6R«&WVW7FVEvRó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñG«¬7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W««7FFRÊ6ˆ÷◊VÊóGïF"”“v÷V÷&W'2w««7FFRÊ÷ÊvW$˜V‚ó&WGW&„∞¢6ˆÁ7B7W'&VÁC÷6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì””◊VÊFVfñÊVCˆÁV∆√¶6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C∞¢ñbáW&ñˆFñ2bf6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7CÚÊ6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbf6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7BÁW6W$ñC””◊W6W$ñBó&WGW&„∞¢6ˆÁ7B&WVW7C◊∂6ˆ÷◊VÊóGí«W6W$ñG”∞¢6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7C◊&WVW7C∞¢∆WBFF∆W'&˜#∞¢G'ó∞¢á∂FF∆W'&˜'”÷vóB6"Á'2ÇvvWEˆ6ˆ÷◊VÊóGïˆ÷V÷&W%ˆFó&V7F˜'ï˜vRr«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜vSß&WVW7FVEvSÛˆ7W'&VÁCÚÁvSÛÛ“íì∞¢÷6F6ÇÜfñ«W&Ró∂W'&˜#÷fñ«W&S∑–¢ñbÇW'&˜"bd'&íÊó4'&íÜFFÚÁ&˜w2íbf6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7C””◊&WVW7Bó∞¢6ˆÁ7BñG3’≤‚‚ÊÊWr6WBÜFFÁ&˜w2Ê÷Ü÷V÷&W#”Ê÷V÷&W"ÁW6W%ˆñBíÊfñ«FW"Ñ&ˆˆ∆V‚íï”∞¢6ˆÁ7B&F6ÜW3‘'&íÊg&ˆ“á∂∆VÊwFÉ§÷FÇÊ6Vñ¬ÜñG2Ê∆VÊwFÇÛó“¬ÖÚ∆ñÊFWÇì”ÊñG2Á6∆ñ6RÜñÊFWÇ£¬ÜñÊFWÇ≥í£íì∞¢6ˆÁ7B&W7V«G3÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÜ&F6ÜW2Ê÷Ü7ñÊ2&F6É”Á∞¢6ˆÁ7B∂FFß&ˆfñ∆W2∆W'&˜#ß&ˆfñ∆TW'&˜'”÷vóB6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇvñB∆ó5˜FW7Eˆ&˜BríÊñ‚ÇvñBr∆&F6Çì∞¢ñbá&ˆfñ∆TW'&˜"óFá&˜r&ˆfñ∆TW'&˜#∞¢&WGW&‚&ˆfñ∆W7«≈µ”∞¢“íì∞¢6ˆÁ7Bf∆w3÷ÊWr÷á&W7V«G2Êf∆D÷á&W7V«C”Á&W7V«BÁ7FGW3””“vgV∆fñ∆∆VBs˜&W7V«BÁf«VRÊ÷á&ˆfñ∆S”Â∑&ˆfñ∆RÊñB«&ˆfñ∆RÊó5˜FW7Eˆ&˜E“ì•µ“íì∞¢6ˆÁ7B&Wfñ˜W4f∆w3÷ÊWr÷ÇÜ7W'&VÁCÚÁ&˜w7«≈µ“íÊ÷Ü÷V÷&W#”Â∂÷V÷&W"ÁW6W%ˆñB∆÷V÷&W"Êó5˜FW7Eˆ&˜E“íì∞¢FFÁ&˜w3÷FFÁ&˜w2Ê÷Ü÷V÷&W#”‚á≤‚‚Ê÷V÷&W"∆ó5˜FW7Eˆ&˜C¶f∆w2ÊvWBÜ÷V÷&W"ÁW6W%ˆñBìÛ˜&Wfñ˜W4f∆w2ÊvWBÜ÷V÷&W"ÁW6W%ˆñBìÛˆf«6W“íì∞¢–¢ñbÜ6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7B”◊&WVW7Bó&WGW&„∞¢6ˆ÷◊VÊóGîFó&V7F˜'ï&WVW7C÷ÁV∆√∞¢ñbá7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGó««7FFRÁW6W#ÚÊñB”◊W6W$ñG««7FFRÊ6ˆ÷◊VÊóGïF"”“v÷V÷&W'2w««7FFRÊ÷ÊvW$˜V‚ó&WGW&„∞¢6ˆÁ7BFó&V7F˜'ì“BÇv6ˆ÷◊VÊóGî÷V÷&W$Fó&V7F˜'írì∞¢ñbÇFó&V7F˜'íó&WGW&„∞¢6ˆÁ7B&Wfñ˜W3÷6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì∞¢6ˆÁ7B&˜w3“W'&˜"bd'&íÊó4'&íÜFFÚÁ&˜w2ìˆFFÁ&˜w3¶ÁV∆√∞¢ñbÇ&˜w2bg&Wfñ˜W2ó∞¢ñbÇW&ñˆFñ2óFˆ7BÇt6˜V∆BÊ˜B∆ˆB6ˆ÷◊VÊóGí÷V÷&W'2‚G'ívñ‚‚rì∞¢&WGW&„∞¢–¢6ˆÁ7B&W7V«C◊∂6ˆ÷◊VÊóGîñC¶6ˆ÷◊VÊóGíÊñB«W6W$ñB«&˜w2«vS¶FFÚÁvSÛÛ∆÷V÷&W$6˜VÁC¶FFÚÊ÷V÷&W%ˆ6˜VÁCÛÛ«&V6VÁD6˜VÁC¶FFÚÁ&V6VÁEˆ6˜VÁCÛÛ”∞¢ñbáW&ñˆFñ2bg&Wfñ˜W2bg&˜w2ó∞¢ÚÚ&W6W'fRñ‚÷f∆ñváBfˆ∆∆˜r7FñˆÁ2ÊB∂Wñ&ˆ&Bfˆ7W2GW&ñÊr&W6VÊ6RWFFW2‡¢6ˆÁ7B&Wfñ˜W4'îñC÷ÊWr÷á&Wfñ˜W2Ê÷Ü÷V÷&W#”Â∂÷V÷&W"ÁW6W%ˆñB∆÷V÷&W%“íì∞¢6ˆÁ7BWFFVC◊&˜w2Ê÷Ü÷V÷&W#”‚á≤‚‚Ê÷V÷&W"∆fˆ∆∆˜vñÊsß&Wfñ˜W4'îñBÊvWBÜ÷V÷&W"ÁW6W%ˆñBìÚÊfˆ∆∆˜vñÊsÛˆ÷V÷&W"Êfˆ∆∆˜vñÊw“íì∞¢6ˆÁ7B&˜7FW$6ÜÊvVC◊&W7V«BÁvR”÷7W'&VÁCÚÁvW««&W7V«BÊ÷V÷&W$6˜VÁB”÷7W'&VÁCÚÊ÷V÷&W$6˜VÁG««&W7V«BÁ&V6VÁD6˜VÁB”÷7W'&VÁCÚÁ&V6VÁD6˜VÁG««WFFVBÊ∆VÊwFÇ”◊&Wfñ˜W2Ê∆VÊwFá««WFFVBÁ6ˆ÷RÇÜ÷V÷&W"∆ñÊFWÇì”Á∞¢6ˆÁ7Bˆ∆C◊&Wfñ˜W5∂ñÊFWÖ”∞¢&WGW&‚ˆ∆G«≈≤wW6W%ˆñBr¬w&ˆ∆Rr¬wW6W&Ê÷Rr¬vfF%˜W&¬r¬vˆÂ˜vRr¬vó5˜FW7Eˆ&˜Br¬vˆÊ∆ñÊRu“Á6ˆ÷RÜ∂Wì”Ê÷V÷&W%∂∂Wï“”÷ˆ∆E∂∂Wï“ì∞¢“ì∞¢6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C◊≤‚‚Á&W7V«B«&˜w3ßWFFVG”∞¢ñbá&˜7FW$6ÜÊvVBó∂Fó&V7F˜'íÊñÊÊW$ÖD‘√÷6ˆ÷◊VÊóGîFó&V7F˜'î÷&∑WÇì∑&WGW&„∑–¢6ˆÁ7BÜ˜7C÷Fó&V7F˜'íÁVW'ï6V∆V7F˜"Çu∂FF÷Fó&V7F˜'í÷ˆÊ∆ñÊU“rì∞¢ñbÜÜ˜7BbbÜ˜7BÊ6ˆÁFñÁ2ÜFˆ7V÷VÁBÊ7FófTV∆V÷VÁBíó∞¢6ˆÁ7B∆WfV«3÷ÊWr÷á7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê÷Ü÷V÷&W#”Â∂÷V÷&W"ÁW6W%ˆñB∆÷V÷&W%“íì∞¢6ˆÁ7B÷&∑W÷6ˆ÷◊VÊóGîFó&V7F˜'îˆÊ∆ñÊT÷&∑WáWFFVB∆∆WfV«2ì∞¢ñbÜÜ˜7BÊFF6WBÁ&VÊFW&VD÷&∑W”÷÷&∑Wó∂Ü˜7BÊñÊÊW$ÖD‘√÷÷&∑W∂Ü˜7BÊFF6WBÁ&VÊFW&VD÷&∑W÷÷&∑W∑–¢–¢&WGW&„∞¢–¢6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«C◊&W7V«C∞¢Fó&V7F˜'íÊñÊÊW$ÖD‘√÷6ˆ÷◊VÊóGîFó&V7F˜'î÷&∑WÇì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚6WD6ˆ÷◊VÊóGï&ˆfñ∆Tfˆ∆∆˜rÜ6ˆ÷◊VÊóGîñB«W6W$ñB∆÷V÷&W$ñB∆fˆ∆∆˜vñÊró∞¢6ˆÁ7BVW'ì◊6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆfˆ∆∆˜w2rì∞¢6ˆÁ7B∂W'&˜'”÷fˆ∆∆˜vñÊs¢vóBVW'íÁW6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGîñB∆fˆ∆∆˜vW%ˆñCßW6W$ñB∆fˆ∆∆˜vñÊuˆñC¶÷V÷&W$ñG“¿¢∂ˆ‰6ˆÊf∆ñ7C¢v6ˆ÷◊VÊóGïˆñB∆fˆ∆∆˜vW%ˆñB∆fˆ∆∆˜vñÊuˆñBr∆ñvÊ˜&TGW∆ñ6FW3ßG'VW“ì†¢vóBVW'íÊFV∆WFRÇíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊWÇvfˆ∆∆˜vW%ˆñBr«W6W$ñBíÊWÇvfˆ∆∆˜vñÊuˆñBr∆÷V÷&W$ñBì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞ß–†¶7ñÊ2gVÊ7Fñˆ‚ÜÊF∆T6ˆ÷◊VÊóGîFó&V7F˜'î6∆ñ6≤ÜWfVÁB∆6ˆ÷◊VÊóGíó∞¢6ˆÁ7BvW#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷Fó&V7F˜'í◊vU“rì∞¢ñbávW"bbvW"ÊFó6&∆VBó∞¢6ˆÁ7BvS÷6ˆ÷◊VÊóGîFó&V7F˜'ï&W7V«BÁvR≤ávW"ÊFF6WBÊFó&V7F˜'ïvS””“vÊWáBsÛ¢”ì∞¢vW"ÊFó6&∆VC◊G'VS∞¢G'ó∂vóB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íÜ6ˆ÷◊VÊóGí∆f«6R«vRì∑–¢fñÊ∆«ó∂ñbávW"Êó46ˆÊÊV7FVBóvW"ÊFó6&∆VC÷f«6S∑–¢&WGW&„∞¢–†¢6ˆÁ7B&ˆfñ∆S÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷Fó&V7F˜'í◊&ˆfñ∆U“rì∞¢ñbá&ˆfñ∆Ró∑fˆñB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆Rá&ˆfñ∆RÊFF6WBÊFó&V7F˜'ï&ˆfñ∆Rì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷Fó&V7F˜'í◊&WG'ï“ríó∑fˆñB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íÜ6ˆ÷◊VÊóGíì∑&WGW&„∑–¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷Fó&V7F˜'í÷fˆ∆∆˜u“rì∞¢6ˆÁ7B÷V÷&W#÷'WGFˆ‚bf6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2ÇìÚÊfñÊBá&˜s”Á&˜rÁW6W%ˆñC””÷'WGFˆ‚ÊFF6WBÊFó&V7F˜'îfˆ∆∆˜rì∞¢ñbÇ÷V÷&W'«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢6ˆÁ7Bfˆ∆∆˜vñÊs“÷V÷&W"Êfˆ∆∆˜vñÊs∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢vóB6WD6ˆ÷◊VÊóGï&ˆfñ∆Tfˆ∆∆˜rÜ6ˆ÷◊VÊóGíÊñB«7FFRÁW6W"ÊñB∆÷V÷&W"ÁW6W%ˆñB∆fˆ∆∆˜vñÊrì∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGíó&WGW&„∞¢6ˆÁ7B7W'&VÁD÷V÷&W#÷6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2ÇìÚÊfñÊBá&˜s”Á&˜rÁW6W%ˆñC””÷÷V÷&W"ÁW6W%ˆñBì∞¢ñbÜ7W'&VÁD÷V÷&W"ñ7W'&VÁD÷V÷&W"Êfˆ∆∆˜vñÊs÷fˆ∆∆˜vñÊs∞¢6ˆÁ7B7W'&VÁD'WGFˆ„‘'&íÊg&ˆ“ÇBÇv6ˆ÷◊VÊóGî÷V÷&W$Fó&V7F˜'írìÚÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷Fó&V7F˜'í÷fˆ∆∆˜u“ró«≈µ“ê¢ÊfñÊBÜ6ÊFñFFS”Ê6ÊFñFFRÊFF6WBÊFó&V7F˜'îfˆ∆∆˜s””÷÷V÷&W"ÁW6W%ˆñBì∞¢ñbÜ7W'&VÁD'WGFˆ‚ñ7W'&VÁD'WGFˆ‚ÁFWáD6ˆÁFVÁC÷fˆ∆∆˜vñÊsÚuVÊfˆ∆∆˜rs¢tfˆ∆∆˜rs∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–ß–†¶∆WB6ˆ÷◊VÊóGî7FófóGï&WVW7C÷ÁV∆√∞¶∆WB6ˆ÷◊VÊóGî7FófóGï&W7V«C÷ÁV∆√∞†¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ˆ÷◊VÊóGî7FófóGíáW&ñˆFñ3◊G'VRó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñG«¬6ˆ÷◊VÊóGìÚÊñG««7FFRÁvR”“v6ˆ÷◊VÊóGíw«∆Fˆ7V÷VÁBÊÜñFFV‚ó&WGW&„∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbg7FFRÊ6ˆ÷◊VÊóGïF"”“v˜fW'fñWrró&WGW&„∞¢ñbÜ6ˆ÷◊VÊóGî7FófóGï&WVW7CÚÊ6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbf6ˆ÷◊VÊóGî7FófóGï&WVW7BÁW6W$ñC””◊W6W$ñBó&WGW&„∞¢6ˆÁ7B&WVW7C◊∂6ˆ÷◊VÊóGí«W6W$ñG”∞¢6ˆ÷◊VÊóGî7FófóGï&WVW7C◊&WVW7C∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2ÇvvWEˆ6ˆ÷◊VÊóGïˆ7FófóGír«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñG“ì∞¢ñbÜ6ˆ÷◊VÊóGî7FófóGï&WVW7B”◊&WVW7G««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGó««7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢6ˆ÷◊VÊóGî7FófóGï&W7V«C◊∂6ˆ÷◊VÊóGí«W6W$ñB∆FF¶W'&˜#ˆÁV∆√¶FF”∞¢ñbÜW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí7FófóGíVÊfñ∆&∆Rr∆W'&˜"ì∞¢WFFT6ˆ÷◊VÊóGî7FófóGîFó7∆íÜ6ˆ÷◊VÊóGíì∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íÜ6ˆ÷◊VÊóGí«W&ñˆFñ2ì∞¢÷fñÊ∆«ó∞¢ñbÜ6ˆ÷◊VÊóGî7FófóGï&WVW7C””◊&WVW7Bñ6ˆ÷◊VÊóGî7FófóGï&WVW7C÷ÁV∆√∞¢–ß–†¶gVÊ7Fñˆ‚WFFT6ˆ÷◊VÊóGî7FófóGîFó7∆íÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BˆÊ∆ñÊS“BÇv6ˆ÷◊VÊóGîˆÊ∆ñÊT6˜VÁBrí∆7FófóGì“BÇv6ˆ÷◊VÊóGî7FófóGî∆&V¬rí∆÷WFW#“BÇv6ˆ÷◊VÊóGî7FófóGî÷WFW"rì∞¢ñbÇˆÊ∆ñÊW«¬7FófóGó«¬÷WFW"ó&WGW&„∞¢6ˆÁ7B&W7V«C÷6ˆ÷◊VÊóGî7FófóGï&W7V«CÚÊ6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbf6ˆ÷◊VÊóGî7FófóGï&W7V«BÁW6W$ñC””◊7FFRÁW6W#ÚÊñCˆ6ˆ÷◊VÊóGî7FófóGï&W7V«C¶ÁV∆√∞¢ñbÇ&W7V«Bó&WGW&„∞¢ñbÇ&W7V«BÊFFó∞¢ˆÊ∆ñÊRÁFWáD6ˆÁFVÁC“tˆÊ∆ñÊR6˜VÁBVÊfñ∆&∆Rs∞¢7FófóGíÁFWáD6ˆÁFVÁC“t7FófóGíVÊfñ∆&∆Rs∞¢÷WFW"ÊÜñFFV„◊G'VS∞¢&WGW&„∞¢–¢6ˆÁ7B∂ˆÊ∆ñÊS¶6˜VÁB∆7FófU˜FˆFì¶7FófW”◊&W7V«BÊFF∞¢6ˆÁ7B∆WfV√÷7FófS„”SÛ3¶7FófS„”SÛ#¶7FófS„”Û£∞¢ˆÊ∆ñÊRÁFWáD6ˆÁFVÁC÷6˜VÁBÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rr≤Ü6˜VÁC”””Úv÷V÷&W"s¢v÷V÷&W'2rí≤rˆÊ∆ñÊRs∞¢7FófóGíÁFWáD6ˆÁFVÁC’≤uVñWBr¬t∆˜rr¬t÷ˆFW&FRr¬tÜñvÇu’∂∆WfV≈“≤r7FófóGí+rr∂7FófRÁFÙ∆ˆ6∆U7G&ñÊrÇí≤r7FófRñ‚FÜR7B#BÜ˜W'2s∞¢÷WFW"Áf«VS÷∆WfV√∞¢÷WFW"ÊÜñFFV„÷f«6S∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGî7FófóGî÷&∑WÇó∞¢&WGW&‚s∆Fób6∆73“&6&Bvó&VB÷6ˆ÷◊VÊóGí÷˜fW'fñWr◊7FG2#„∆Fóc„«7‚6∆73“'vó&VB÷ˆÊ∆ñÊR÷F˜B"&ñ÷ÜñFFV„“'G'VR#„¬˜7„„«7G&ˆÊrñC“&6ˆ÷◊VÊóGîˆÊ∆ñÊT6˜VÁB"&ˆ∆S“'7FGW2#‰6ÜV6∂ñÊrvÜÚó2ˆÊ∆ñÊ^(
c¬˜7G&ˆÊs„¬ˆFóc‚r∞¢s∆Fóc„«7G&ˆÊrñC“&6ˆ÷◊VÊóGî7FófóGî∆&V¬#‰6ÜV6∂ñÊr7FófóGû(
c¬˜7G&ˆÊs„∆÷WFW"ñC“&6ˆ÷◊VÊóGî7FófóGî÷WFW""÷ñ„“#"÷É“#2"f«VS“#"&ñ÷∆&V√“$6ˆ÷◊VÊóGí7FófóGí∆WfV¬"ÜñFFV„„¬ˆ÷WFW#„¬ˆFóc„¬ˆFóc‚s∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîÊfñvFñˆÂF'2Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7B÷ˆGV∆W3÷6ˆ÷◊VÊóGî÷ˆGV∆W2Ü6ˆ÷◊VÊóGíì∞¢&WGW&‚∞¢≤v∆FW7Br¬t∆FW7Bu“¿¢‚‚‚Ü÷ˆGV∆W2ÊñÊ6«VFW2ÇvfVGW&VBrìıµ≤vfVGW&VBr¬tfVGW&VBu’”•µ“í¿¢≤v6ÜG2r¬t6ÜG2u“¿¢‚‚‚Ü÷ˆGV∆W2ÊñÊ6«VFW2ÇvWfVÁG2rìıµ≤vWfVÁG2r¬t6∆VÊF"u’”•µ“í¿¢‚‚Â≤wvñ∂ír¬v7FófóFñW2u“Êfñ«FW"Ü∂Wì”Ê÷ˆGV∆W2ÊñÊ6«VFW2Ü∂WíííÊ÷Ü∂Wì”Â∂∂Wíƒ4Ù‘’T‰ïEïı4T5DîÙÂ5∂∂Wï’≥’“í¿¢≤vv∆∆W'ír¬u6Ü&VBfˆ∆FW"u“≈≤w6fVBr¬u6fVBu“≈≤w&ˆfñ∆Rr¬t◊í&ˆfñ∆Ru–¢”∞ß–†¶gVÊ7Fñˆ‚ñÊÊVD6ˆ÷◊VÊóGîÊÊ˜VÊ6V÷VÁG2Çó∞¢6ˆÁ7B6ˆ∆∆V7FñˆÁ3◊7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3∞¢ñbá7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊw««7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜'«¬6ˆ∆∆V7FñˆÁ7«∆6ˆ∆∆V7FñˆÁ2Ê∆ˆFñÊw«∆6ˆ∆∆V7FñˆÁ2ÊW'&˜"ó&WGW&‚µ”∞¢&WGW&‚6ˆ÷◊VÊóGîfVVE˜7G2ÇvfVGW&VBr«7FFRÁ˜7G2∆6ˆ∆∆V7FñˆÁ2ì∞ß–¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGî˜fW'fñWtÊÊ˜VÊ6V÷VÁG2Çó∞¢6ˆÁ7BñÁ3◊ñÊÊVD6ˆ÷◊VÊóGîÊÊ˜VÊ6V÷VÁG2Çì∞¢ñbÇñÁ2Ê∆VÊwFÇó&WGW&‚rs∞¢&WGW&‚s«6V7Fñˆ‚6∆73“&6&B"&ñ÷∆&V∆∆VF'ì“&6ˆ÷◊VÊóGî˜fW'fñWuñÁ2#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É"ñC“&6ˆ÷◊VÊóGî˜fW'fñWuñÁ2#ÂñÊÊVBÊÊ˜VÊ6V÷VÁG3¬ˆÉ#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“&fVGW&VB#ÂfñWrÊÊ˜VÊ6V÷VÁG3¬ˆ'WGFˆ„„¬ˆFóc„«V√‚r∞¢ñÁ2Á6∆ñ6RÉ√RíÊ÷á˜7C”‚s∆∆ì‚r∂W66TÖD‘¬á˜7BÁFóF∆W«¬uVÁFóF∆VB˜7Brí≤s¬ˆ∆ì‚ríÊ¶ˆñ‚Çrrí≤s¬˜V√„¬˜6V7Fñˆ„‚s∞ß–†¶gVÊ7Fñˆ‚&VÊFW$6ˆ÷◊VÊóGî˜fW'fñWrÜ6ˆ÷◊VÊóGí«fñWr∆¶ˆñÊVBó∞¢6ˆÁ7B7Fñˆ„÷6ˆ÷◊VÊóGíÊó5ˆ&ÊÊVCÚuñ˜R&R&ÊÊVBg&ˆ“FÜó26ˆ÷◊VÊóGí‚p¢¶¶ˆñÊVCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"ñC“&6ˆ÷◊VÊóGî˜fW'fñWtVÁFW"#‰VÁFW"6ˆ÷◊VÊóGì¬ˆ'WGFˆ„‚p¢¶6ˆ÷◊VÊóGíÊ¶ˆñÂ˜&WVW7E˜7FGW3””“wVÊFñÊrsÚuñ˜W"¶ˆñ‚&WVW7Bó2vóFñÊrf˜"&˜f¬‚p¢¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"ñC“&6ˆ÷◊VÊóGî˜fW'fñWt¶ˆñ‚#‚r≤Ü6ˆ÷◊VÊóGíÁfó6ñ&ñ∆óGì””“w&ófFRsÚu&WVW7BFÚ¶ˆñ‚s¢t¶ˆñ‚6ˆ÷◊VÊóGírí≤s¬ˆ'WGFˆ„‚s∞¢fñWrÊñÊÊW$ÖD‘√“s«6V7Fñˆ‚6∆73“'vó&VB÷6ˆ÷◊VÊóGí÷˜fW'fñWr#‚r∂6ˆ÷◊VÊóGîÜVFW$÷&∑WÜ6ˆ÷◊VÊóGí∆¶ˆñÊVB∆ÁV∆¬í∞¢6ˆ÷◊VÊóGî7FófóGî÷&∑WÇí∞¢Ü¶ˆñÊVBbb6ˆ÷◊VÊóGíÊó5ˆ&ÊÊVCˆ6ˆ÷◊VÊóGî˜fW'fñWtÊÊ˜VÊ6V÷VÁG2Çì¢rrí∞¢s∆Fób6∆73“'vó&VB÷6ˆ÷◊VÊóGí÷˜fW'fñWr÷7Fñˆ‚#‚r∂7Fñˆ‚∂6ˆ÷◊VÊóGïñ‰÷&∑WÜ6ˆ÷◊VÊóGí«7FFRÁW6W#ÚÊñBí∞¢Ç¶ˆñÊVBbg7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G3Ús∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGî˜fW'fñWtfVGW&R#‰÷ÊvRfVGW&VB˜7G3¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚r∞¢s∆'Fñ6∆R6∆73“&6&B#„∆É#‰FW67&óFñˆ„¬ˆÉ#„«6∆73“'vó&VB÷6ˆ÷◊VÊóGí÷FW67&óFñˆ‚#‚r∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊFW67&óFñˆ„ÚÁG&ñ“Çó«¬uFÜó26ˆ÷◊VÊóGíÜ6Ó(	óBFFVBFW67&óFñˆ‚ñWB‚rí≤s¬˜„¬ˆ'Fñ6∆S„¬˜6V7Fñˆ„‚s∞¢BÇv&6¥Fó66˜fW"rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ávó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÉ˜vó&VDvÙ&6≤Çì¶ÊbÇv∆¬÷6ˆ÷◊VÊóFñW2ríì∞¢BÇv6ˆ÷◊VÊóGî˜fW'fñWtfVGW&RrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv∆FW7Bríì∞¢BÇv6ˆ÷◊VÊóGî˜fW'fñWtVÁFW"rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚ÇvfVGW&VBríì∞¢BÇv6ˆ÷◊VÊóGî˜fW'fñWt¶ˆñ‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Ê¶ˆñ‰6ˆ÷◊VÊóGíÜ6ˆ÷◊VÊóGíÊñB∆WfVÁBÊ7W'&VÁEF&vWBíì∞¢WFFT6ˆ÷◊VÊóGî7FófóGîFó7∆íÜ6ˆ÷◊VÊóGíì∞ß–†ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”ÁfˆñB&Vg&W6Ñ6ˆ÷◊VÊóGî7FófóGíÇí√3ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Ñ6ˆ÷◊VÊóGî7FófóGíÇì∑“ì∞†¶6ˆÁ7B4Ù‘’T‰ïEïÙdTTEıtUı4ï§S”#∞¶∆WBvó&VDfVVEvS◊∑66˜S¢rr«vS£”∞¶6ˆÁ7B6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ3÷ÊWr÷Çì∞¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîfVVE67&ˆ∆ƒ∂WíÇó∞¢ñbá7FFRÁvR”“v6ˆ÷◊VÊóGíw«¬7FFRÁW6W#ÚÊñG«¬7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆W««7FFRÊ÷ÊvW$˜VÁ«¬≤v∆FW7Br¬vfVGW&VBr¬wvñ∂ír¬v7FófóFñW2r¬w6fVBu“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"íó&WGW&‚rs∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑7FFRÁW6W"ÊñB«7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«7FFRÊ6ˆ÷◊VÊóGïF"«vó&VDfVVEvRÁvU“ì∞ß–¶gVÊ7Fñˆ‚&V÷V÷&W$6ˆ÷◊VÊóGîfVVE67&ˆ∆¬Çó∞¢6ˆÁ7B∂Wì÷6ˆ÷◊VÊóGîfVVE67&ˆ∆ƒ∂WíÇí«fñWs“BÇwfñWrrì∞¢ñbÇ∂Wó««fñWsÚÊFF6WBÊfVVE67&ˆ∆ƒ∂Wí”÷∂Wó««7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊw«¬fñWrÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊˜7E“¬Ávñ∂í÷∆ñ'&'íríó&WGW&„∞¢6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRÜ∂Wíì∂6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2Á6WBÜ∂Wí«vñÊF˜rÁ67&ˆ∆≈íì∞¢ñbÜ6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2Á6ó¶S„ñ6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRÜ6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2Ê∂Wó2ÇíÊÊWáBÇíÁf«VRì∞ß–¶gVÊ7Fñˆ‚&W7F˜&T6ˆ÷◊VÊóGîfVVE67&ˆ∆¬Çó∞¢6ˆÁ7B∂Wì÷6ˆ÷◊VÊóGîfVVE67&ˆ∆ƒ∂WíÇí«fñWs“BÇwfñWrrì∞¢ñbÇ∂Wó««fñWsÚÊFF6WBÊfVVE67&ˆ∆ƒ∂Wí”÷∂Wó««7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊw«¬fñWrÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊˜7E“¬Ávñ∂í÷∆ñ'&'íríó&WGW&„∞¢6ˆÁ7BF˜÷6ˆ÷◊VÊóGîfVVE67&ˆ∆≈˜6óFñˆÁ2ÊvWBÜ∂Wíì∞¢ñbÑÁV÷&W"Êó4fñÊóFRáF˜íóvñÊF˜rÁ67&ˆ∆≈FÚá∑F˜∆&VÜfñ˜#¢vñÁ7FÁBw“ì∞ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r«&V÷V÷&W$6ˆ÷◊VÊóGîfVVE67&ˆ∆¬«∑76ófSßG'VW“ì∞¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîfVVEvU66˜RáW6W$ñB∆6ˆ÷◊VÊóGîñB«6V7Fñˆ‚ó∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑W6W$ñB∆6ˆ÷◊VÊóGîñB«6V7FñˆÂ“ì∞ß–¶gVÊ7Fñˆ‚&W7F˜&VD6ˆ÷◊VÊóGïvRáf«VRó∞¢&WGW&‚ÁV÷&W"Êó56fTñÁFVvW"áf«VRíbgf«VS„”˜f«VS£∞ß–¶6ˆÁ7B4Ù‘’T‰ïEïıı5EÙ4ÑÙî4U3’∞¢≤wV&∆ñ2÷6ÜBr¬uV&∆ñ26ÜG&ˆˆ“r¬~)àÚu“≈≤vñ÷vRr¬tñ÷vRr¬~)jru“≈≤wVó¢r¬uVó¢r¬~)…2u“≈≤wVW7Fñˆ‚r¬uVW7Fñˆ‚r¬sÚu“¿¢≤wˆ∆¬r¬uˆ∆¬r¬~)jRu“≈≤wvñ∂ír¬uvñ∂íVÁG'ír¬~)xru“≈≤v&∆ˆrr¬t&∆ˆrr¬~)»‚u“≈≤vG&gG2r¬tG&gG2r¬~)jBu“≈≤w7F˜'ír¬u7F˜'ír¬~) bu–•”∞¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGï˜7Eñ6∂W$÷&∑WÇó∞¢&WGW&‚s«6V7Fñˆ‚6∆73“&6&Bvó&VB◊˜7B◊ñ6∂W""ñC“&6ˆ÷◊VÊóGï˜7Eñ6∂W"#„∆É3‰7&VFRñ‚FÜó26ˆ÷◊VÊóGì¬ˆÉ3„∆Fób6∆73“'vó&VB◊˜7B÷6Üˆñ6W2#‚r∞¢4Ù‘’T‰ïEïıı5EÙ4ÑÙî4U2Ê÷ÇÖ∂∂ñÊB∆∆&V¬∆ñ6ˆÂ“ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊˜7B÷6Üˆñ6S“"r∂∂ñÊB≤r#„«7‚&ñ÷ÜñFFV„“'G'VR#‚r∂ñ6ˆ‚≤s¬˜7„‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí∞¢s¬ˆFóc„∆FóbñC“&6ˆ÷◊VÊóGîG&gD∆ó7B"ÜñFFV„„¬ˆFóc„¬˜6V7Fñˆ„‚s∞ß–¶∆WBvó&VDG&gD÷VFñD#∞¶gVÊ7Fñˆ‚G&gD÷VFñD"Çó∞¢ñbÇvó&VDG&gD÷VFñD"óvó&VDG&gD÷VFñD#÷ÊWr&ˆ÷ó6RÇá&W6ˆ«fR«&V¶V7Bì”Á∞¢6ˆÁ7B&WVW7C÷ñÊFWÜVDD"Ê˜V‚Çwvó&VB◊˜7B÷G&gB÷÷VFñr√ì∞¢&WVW7BÊˆÁWw&FVÊVVFVC“Çì”Á&WVW7BÁ&W7V«BÊ7&VFTˆ&¶V7E7F˜&RÇvñ÷vW2rì∞¢&WVW7BÊˆÁ7V66W73“Çì”Á&W6ˆ«fRá&WVW7BÁ&W7V«Bì∞¢&WVW7BÊˆÊW'&˜#“Çì”Á&V¶V7Bá&WVW7BÊW'&˜"ì∞¢“íÊ6F6ÇÜW'&˜#”Á∑vó&VDG&gD÷VFñD#÷ÁV∆√∑Fá&˜rW'&˜#∑“ì∞¢&WGW&‚vó&VDG&gD÷VFñD#∞ß–¶7ñÊ2gVÊ7Fñˆ‚G&gD÷VFñÜ∂Wí∆fñ∆W2ó∞¢6ˆÁ7BF#÷vóBG&gD÷VFñD"Çì∞¢&WGW&‚ÊWr&ˆ÷ó6RÇá&W6ˆ«fR«&V¶V7Bì”Á∞¢6ˆÁ7BGÉ÷F"ÁG&Á67Fñˆ‚Çvñ÷vW2r∆fñ∆W3””◊VÊFVfñÊVCÚw&VFˆÊ«ís¢w&VGw&óFRrí«7F˜&S◊GÇÊˆ&¶V7E7F˜&RÇvñ÷vW2rì∞¢6ˆÁ7B&W÷fñ∆W3””◊VÊFVfñÊVC˜7F˜&RÊvWBÜ∂Wíì¶fñ∆W2Ê∆VÊwFÉ˜7F˜&RÁWBÜfñ∆W2∆∂Wíìß7F˜&RÊFV∆WFRÜ∂Wíì∞¢GÇÊˆÊ6ˆ◊∆WFS“Çì”Á&W6ˆ«fRá&WÁ&W7V«Bì∑GÇÊˆÊW'&˜#“Çì”Á&V¶V7BáGÇÊW'&˜"ì∑GÇÊˆÊ&˜'C“Çì”Á&V¶V7BáGÇÊW'&˜"ì∞¢“ì∞ß–¶gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGï˜7Eñ6∂W"Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7Bñ6∂W#“BÇv6ˆ÷◊VÊóGï˜7Eñ6∂W"rí∆VFóF˜#“BÇv6ˆ÷◊VÊóGï˜7DVFóF˜"rì∞¢ñbÇñ6∂W'«¬VFóF˜"ó&WGW&„∞¢6ˆÁ7B∂Wì“wvó&VC¶6ˆ÷◊VÊóGí÷G&gG3¢r∑7FFRÁW6W"ÊñB≤s¢r∂6ˆ÷◊VÊóGíÊñC∞¢6ˆÁ7B&W7V÷T∂Wì÷∂Wí≤s¶7FófRs∞¢6ˆÁ7BfñV∆G3’≤w˜7EFóF∆Rr¬w˜7D&ˆGír¬wˆ∆ƒ˜FñˆÁ2u”∞¢6ˆÁ7BVó§fñV∆G3’≤u∂FF◊Vó¢◊&ˆ◊E“r¬u∂FF◊Vó¢÷˜FñˆÁ5“r¬u∂FF◊Vó¢÷6˜'&V7E“u”∞¢6ˆÁ7B'Vñ∆FW#“BÇwVó•VW7Fñˆ‰'Vñ∆FW"rí∆G&gD∆ó7C“BÇv6ˆ÷◊VÊóGîG&gD∆ó7Brì∞¢∆WB7FófTG&gC÷ÁV∆¬∆÷VFñ6WVVÊ6S”∞¢6ˆÁ7B÷VFñ∂Wì÷∂ñÊC”Ê∂Wí≤s¢r∂∂ñÊC∞¢gVÊ7Fñˆ‚&VDG&gG2Çó∞¢G'ó∑&WGW&‚•4Ù‚Á'6RÜ∆ˆ6≈7F˜&vRÊvWDóFV“Ü∂Wíó«¬w∑“ró««∑”∑–¢6F6á∑&WGW&‚∑”∑–¢–¢gVÊ7Fñˆ‚WFFTG&gD6˜VÁBÇó∞¢6ˆÁ7B'WGFˆ„◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊˜7B÷6Üˆñ6S“&G&gG2%“rì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢∆WB6˜VÁC÷'WGFˆ‚ÁVW'ï6V∆V7F˜"Çu∂FF÷G&gB÷6˜VÁE“rì∞¢ñbÇ6˜VÁBó∂6˜VÁC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6÷∆¬rì∂6˜VÁBÊFF6WBÊG&gD6˜VÁC“rs∂6˜VÁBÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∂6ˆ∆˜#¢6FfVfc∂fˆÁB◊vVñváC£s∂÷&vñ‚◊F˜£GÇs∂'WGFˆ‚ÊVÊBÜ6˜VÁBì∑–¢6ˆÁ7BF˜F√‘ˆ&¶V7BÊ∂Wó2á&VDG&gG2ÇííÊ∆VÊwFÉ∞¢6˜VÁBÁFWáD6ˆÁFVÁC◊F˜F¬≤r6fVBs∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tG&gG2¬r∑F˜F¬≤r6fVBrì∞¢–¢WFFTG&gD6˜VÁBÇì∞¢7ñÊ2gVÊ7Fñˆ‚6Ü˜tVFóF˜"Ü∂ñÊB∆G&gBó∞¢6ˆÁ7B6WVVÊ6S“≤∂÷VFñ6WVVÊ6S∞¢ñbÜVFóF˜"ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÊFó6&∆VBó&WGW&„∞¢G&gC÷G&gG««&VDG&gG2Çï∂∂ñÊE”∞¢ñbÜG&gBñ7FófTG&gC◊∂∂ñÊB«6Ê6Ü˜C§•4Ù‚Á7G&ñÊvñgíÜG&gBó”∞¢V«6R7FófTG&gC÷ÁV∆√∞¢fñV∆G2Êf˜$V6ÇÜñC”Á≤BÜñBíÁf«VS“rs∑“ì∞¢'Vñ∆FW"Á&W∆6T6Üñ∆G&V‚Çì∞¢BÇw˜7Dñ÷vRríÁf«VS“rs∞¢BÇw˜7Dñ÷vU&WfñWrríÁ&W∆6T6Üñ∆G&V‚Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷G&gCÚu6fVBG&gB&W7F˜&VB‚s¢rs∞¢G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“á&W7V÷T∂Wí∆∂ñÊBì∑÷6F6á∑–¢BÇw˜7EGóRríÁf«VS÷∂ñÊC∞¢BÇv6ˆ÷◊VÊóGï˜7DVFóF˜%FóF∆RríÁFWáD6ˆÁFVÁC‘4Ù‘’T‰ïEïıı5EÙ4ÑÙî4U2ÊfñÊBÜ6Üˆñ6S”Ê6Üˆñ6U≥”””÷∂ñÊBï≥”∞¢ñ6∂W"ÊÜñFFV„◊G'VS∞¢VFóF˜"ÊÜñFFV„÷f«6S∞¢ñbÜG&gBó∞¢BÇw˜7Dñ÷vRríÁf«VS“rs∞¢BÇw˜7Dñ÷vU&WfñWrríÁ&W∆6T6Üñ∆G&V‚Çì∞¢fñV∆G2Êf˜$V6ÇÜñC”Á≤BÜñBíÁf«VS÷G&gE∂ñE◊«¬rs∑“ì∞¢'Vñ∆FW"Á&W∆6T6Üñ∆G&V‚Çì∞¢f˜"Ü6ˆÁ7Bf«VW2ˆbG&gBÁVW7FñˆÁ7«≈µ“ó∞¢FEVó•VW7Fñˆ‚Çì∞¢6ˆÁ7B6&C÷'Vñ∆FW"Ê∆7DV∆V÷VÁD6Üñ∆C∞¢6&BÁVW'ï6V∆V7F˜"áVó§fñV∆G5≥“íÁf«VS◊f«VW5≥”∞¢6&BÁVW'ï6V∆V7F˜"áVó§fñV∆G5≥“íÁf«VS◊f«VW5≥”∞¢WFFUVó•VW7Fñˆ‰˜FñˆÁ2Ü6&Bì∞¢6&BÁVW'ï6V∆V7F˜"áVó§fñV∆G5≥%“íÁf«VS◊f«VW5≥%”∞¢–¢–¢WFFU˜7D6ˆ◊˜6W"Çì∞¢BÇw˜7EFóF∆RríÊfˆ7W2Çì∞¢6ˆÁ7BñÁWC“BÇw˜7Dñ÷vRrí«7V&÷óC÷VFóF˜"ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢ñÁWBÊFó6&∆VC◊G'VS∑7V&÷óBÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7Bfñ∆W3÷vóBG&gD÷VFñÜ÷VFñ∂WíÜ∂ñÊBíì∞¢ñbá6WVVÊ6R”÷÷VFñ6WVVÊ6W«¬VFóF˜"Êó46ˆÊÊV7FVG«∆VFóF˜"ÊÜñFFV‚ó&WGW&„∞¢ñbÜfñ∆W3ÚÊ∆VÊwFÇó∞¢6ˆÁ7BG&Á6fW#÷ÊWrFFG&Á6fW"Çì∞¢fñ∆W2Êf˜$V6ÇÜfñ∆S”ÁG&Á6fW"ÊóFV◊2ÊFBÜfñ∆Ríì∞¢ñÁWBÊfñ∆W3◊G&Á6fW"Êfñ∆W3∞¢BÇw˜7Dñ÷vU&WfñWrríÁFWáD6ˆÁFVÁC÷fñ∆W2Ê÷Üfñ∆S”Êfñ∆RÊÊ÷RíÊ¶ˆñ‚Çr+rrì∞¢–¢÷6F6ÇÜW'&˜"ó∂ñbá6WVVÊ6S””÷÷VFñ6WVVÊ6RbfVFóF˜"Êó46ˆÊÊV7FVBó7FGW2ÁFWáD6ˆÁFVÁC“u6fVBñ÷vW26˜V∆BÊ˜B&R&W7F˜&VB‚s∑–¢fñÊ∆«ó∂ñbá6WVVÊ6S””÷÷VFñ6WVVÊ6RbfVFóF˜"Êó46ˆÊÊV7FVBó∂ñÁWBÊFó6&∆VC÷f«6S∑7V&÷óBÊFó6&∆VC÷f«6S∑◊–¢–¢gVÊ7Fñˆ‚6Ü˜tG&gD∆ó7BÇó∞¢WFFTG&gD6˜VÁBÇì∞¢6ˆÁ7BG&gG3◊&VDG&gG2Çì∞¢6ˆÁ7B&˜w3‘4Ù‘’T‰ïEïıı5EÙ4ÑÙî4U2Êfñ«FW"ÇÖ∑GóU“ì”ÊG&gG5∑GóU“íÊ÷ÇÖ∑GóR∆∆&V≈“ì”Á∞¢6ˆÁ7BFóF∆S÷W66TÖD‘¬ÜG&gG5∑GóU“Á˜7EFóF∆W«∆∆&V¬≤rG&gBrì∞¢6ˆÁ7B&WfñWs÷W66TÖD‘¬Ö7G&ñÊrÜG&gG5∑GóU“Á˜7D&ˆGó«¬rríÁ6∆ñ6RÉ√cíì∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B"7Gñ∆S“&÷&vñ„£Ç∑FFñÊs£'Ç#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∑FWáB÷∆ñv„¶∆VgC∑vÜóFR◊76S¶Ê˜&÷¬"FF÷˜V‚÷6ˆ÷◊VÊóGí÷G&gC“"r∑GóR≤r#„«6÷∆¬6∆73“&ÜñÁB#‚r∂W66TÖD‘¬Ü∆&V¬í≤s¬˜6÷∆√„«7G&ˆÊr7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∂÷&vñ„£WÇ#‚r∑FóF∆R≤s¬˜7G&ˆÊs‚r≤á&WfñWsÚs«7‚7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∂˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∑&WfñWr≤s¬˜7„‚s¢rrí≤s«6÷∆¬7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∂÷&vñ‚◊F˜£áÇ#‰6ˆÁFñÁVRVFóFñÊr(i#¬˜6÷∆√„¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷FV∆WFR÷6ˆ÷◊VÊóGí÷G&gC“"r∑GóR≤r"&ñ÷∆&V√“$FV∆WFRG&gC¢r∑FóF∆R≤r#‰FV∆WFS¬ˆ'WGFˆ„„¬ˆ'Fñ6∆S‚s∞¢“ì∞¢G&gD∆ó7BÊñÊÊW$ÖD‘√“s∆ÉC‰G&gG2ˆ‚FÜó2FWfñ6S¬ˆÉC‚r≤á&˜w2Ê¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ6fVBG&gG2ñWB„¬˜‚rì∞¢G&gD∆ó7BÊÜñFFV„÷f«6S∞¢G&gD∆ó7BÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Br∆&VÜfñ˜#¢w6÷ˆ˜FÇw“ì∞¢6ˆÁ7Bfˆ7W5F&vWC÷G&gD∆ó7BÁVW'ï6V∆V7F˜"Çv'WGFˆ‚ró««ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊˜7B÷6Üˆñ6S“&G&gG2%“rì∞¢fˆ7W5F&vWCÚÊfˆ7W2Çì∞¢–¢ñ6∂W"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7BFV∆WFT∂ñÊC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷FV∆WFR÷6ˆ÷◊VÊóGí÷G&gE“rìÚÊFF6WBÊFV∆WFT6ˆ÷◊VÊóGîG&gC∞¢ñbÜFV∆WFT∂ñÊBó∞¢6ˆÁ7B6Ê6Ü˜C‘•4Ù‚Á7G&ñÊvñgíá&VDG&gG2Çï∂FV∆WFT∂ñÊE“ì∞¢ñbÇ6Ê6Ü˜G«¬vóBvó&VDFñ∆ˆrÇtFV∆WFRFÜó26fVBG&gBg&ˆ“FÜó2FWfñ6SÚró«¬ñ6∂W"Êó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7BG&gG3◊&VDG&gG2Çì∞¢ñbÑ•4Ù‚Á7G&ñÊvñgíÜG&gG5∂FV∆WFT∂ñÊE“í”◊6Ê6Ü˜Bó&WGW&„∞¢FV∆WFRG&gG5∂FV∆WFT∂ñÊE”∞¢G'ó∞¢∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∂Wíƒ•4Ù‚Á7G&ñÊvñgíÜG&gG2íì∞¢vóBG&gD÷VFñÜ÷VFñ∂WíÜFV∆WFT∂ñÊBí≈µ“íÊ6F6ÇÜ6ˆÁ6ˆ∆RÁv&‚ì∞¢6Ü˜tG&gD∆ó7BÇì∞¢Fˆ7BÇtG&gBFV∆WFVB‚rì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢&WGW&„∞¢–¢6ˆÁ7BG&gD∂ñÊC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚÷6ˆ÷◊VÊóGí÷G&gE“rìÚÊFF6WBÊ˜V‰6ˆ÷◊VÊóGîG&gC∞¢ñbÜG&gD∂ñÊBó∞¢6ˆÁ7BG&gC◊&VDG&gG2Çï∂G&gD∂ñÊE”∞¢ñbÜG&gBó6Ü˜tVFóF˜"ÜG&gD∂ñÊB∆G&gBì∞¢&WGW&„∞¢–¢6ˆÁ7B∂ñÊC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊˜7B÷6Üˆñ6U“rìÚÊFF6WBÁ˜7D6Üˆñ6S∞¢ñbÇ∂ñÊBó&WGW&„∞¢ñbÜ∂ñÊC””“wV&∆ñ2÷6ÜBró∂˜V‰7&VFT÷V÷&W$6ÜE&ˆˆ“Ü6ˆ÷◊VÊóGíÊñBì∑&WGW&„∑–¢ñbÜ∂ñÊB”“vG&gG2ró∑6Ü˜tVFóF˜"Ü∂ñÊBì∑&WGW&„∑–¢6Ü˜tG&gD∆ó7BÇì∞¢“ì∞¢BÇv6ÜÊvT6ˆ÷◊VÊóGï˜7EGóRríÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢G'ó∂∆ˆ6≈7F˜&vRÁ&V÷˜fTóFV“á&W7V÷T∂Wíì∑÷6F6á∑–¢÷VFñ6WVVÊ6R≤≥∞¢VFóF˜"ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÊFó6&∆VC÷f«6S∞¢BÇw˜7Dñ÷vRríÊFó6&∆VC÷f«6S∞¢VFóF˜"ÊÜñFFV„◊G'VS∞¢G&gD∆ó7BÊÜñFFV„◊G'VS∞¢ñ6∂W"ÊÜñFFV„÷f«6S∞¢ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊˜7B÷6Üˆñ6S“"r≤BÇw˜7EGóRríÁf«VR≤r%“ríÊfˆ7W2Çì∞¢“ì∞¢BÇw˜7Df˜&“ríÊFDWfVÁD∆ó7FVÊW"Çv6ˆ÷◊VÊóGí◊˜7B◊V&∆ó6ÜVBr∆WfVÁC”Á∞¢6ˆÁ7B∂ñÊC÷WfVÁBÊFWFñ√∞¢ñbÜ7FófTG&gCÚÊ∂ñÊB”÷∂ñÊBó&WGW&„∞¢6ˆÁ7BG&gG3◊&VDG&gG2Çì∞¢ñbÑ•4Ù‚Á7G&ñÊvñgíÜG&gG5∂∂ñÊE“í”÷7FófTG&gBÁ6Ê6Ü˜Bó&WGW&„∞¢FV∆WFRG&gG5∂∂ñÊE”∞¢fˆñBG&gD÷VFñÜ÷VFñ∂WíÜ∂ñÊBí≈µ“íÊ6F6ÇÜ6ˆÁ6ˆ∆RÁv&‚ì∞¢G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∂Wíƒ•4Ù‚Á7G&ñÊvñgíÜG&gG2íì∂ñbÜ∆ˆ6≈7F˜&vRÊvWDóFV“á&W7V÷T∂Wíì””÷∂ñÊBñ∆ˆ6≈7F˜&vRÁ&V÷˜fTóFV“á&W7V÷T∂Wíì∑÷6F6á∑–¢“ì∞¢6ˆÁ7Bf˜&”“BÇw˜7Df˜&“rì∞¢6ˆÁ7B7FGW3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∞¢7FGW2Ê6∆74Ê÷S“vÜñÁBs∑7FGW2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬w7FGW2rì∞¢BÇw6fT6ˆ÷◊VÊóGï˜7DG&gBríÊgFW"á7FGW2ì∞¢gVÊ7Fñˆ‚6fTG&gBÜ÷ÁV√÷f«6Ró∞¢ñbÇf˜&“Êó46ˆÊÊV7FVG«∆VFóF˜"ÊÜñFFVÁ«∆f˜&“ÊFF6WBÁV&∆ó6ÜVG«∆VFóF˜"ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÊFó6&∆VBó&WGW&„∞¢6ˆÁ7B∂ñÊC“BÇw˜7EGóRríÁf«VR∆G&gG3◊&VDG&gG2Çì∞¢6ˆÁ7BG&gC‘ˆ&¶V7BÊg&ˆ‘VÁG&ñW2ÜfñV∆G2Ê÷ÜñC”Â∂ñB¬BÜñBíÁf«VU“íì∞¢G&gBÁVW7FñˆÁ3÷∂ñÊC””“wVó¢sÙ'&íÊg&ˆ“Ü'Vñ∆FW"Ê6Üñ∆G&V‚∆6&C”ÁVó§fñV∆G2Ê÷á6V∆V7F˜#”Ê6&BÁVW'ï6V∆V7F˜"á6V∆V7F˜"íÁf«VRíì•µ”∞¢ñbÇ÷ÁV¬bbfñV∆G2Á6ˆ÷RÜñC”ÊG&gE∂ñE“ÁG&ñ“ÇííbbG&gBÁVW7FñˆÁ2Á6ˆ÷Rá”ÁÁ6ˆ÷Rác”Áb”“rrííbb7FófTG&gBbbBÇw˜7Dñ÷vRríÊfñ∆W2Ê∆VÊwFÇó&WGW&„∞¢G&gG5∂∂ñÊE”÷G&gC∞¢G'ó∞¢∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∂Wíƒ•4Ù‚Á7G&ñÊvñgíÜG&gG2íì∞¢7FófTG&gC◊∂∂ñÊB«6Ê6Ü˜C§•4Ù‚Á7G&ñÊvñgíÜG&gBó”∞¢WFFTG&gD6˜VÁBÇì∞¢7FGW2ÁFWáD6ˆÁFVÁC“tG&gB6fVBˆ‚FÜó2FWfñ6R‚s∞¢ñbÜ÷ÁV¬óFˆ7Bá7FGW2ÁFWáD6ˆÁFVÁBì∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC“tG&gB6˜V∆BÊ˜B&R6fVB‚s∂ñbÜ÷ÁV¬óFˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢–¢f˜&“ÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr¬Çì”Á∑6fTG&gBÇì∂ñbÇBÇw˜7EGóRríÁf«VS””“wVó¢róVWVT÷ñ7&˜F6≤ÇÇì”Á6fTG&gBÇíì∑“ì∞¢f˜&“ÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr∆WfVÁC”Á∞¢6fTG&gBÇì∞¢ñbÜWfVÁBÁF&vWBÊñB”“w˜7Dñ÷vRró&WGW&„∞¢6ˆÁ7B∂ñÊC“BÇw˜7EGóRríÁf«VR∆fñ∆W3‘'&íÊg&ˆ“ÜWfVÁBÁF&vWBÊfñ∆W2í«6WVVÊ6S÷÷VFñ6WVVÊ6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊrG&gBñ÷vW>(
bs∞¢fˆñBG&gD÷VFñÜ÷VFñ∂WíÜ∂ñÊBí∆fñ∆W2íÁFÜV‚ÇÇì”Á∞¢ñbá6WVVÊ6S””÷÷VFñ6WVVÊ6RbfVFóF˜"Êó46ˆÊÊV7FVBó7FGW2ÁFWáD6ˆÁFVÁC“tG&gBÊBñ÷vW26fVBˆ‚FÜó2FWfñ6R‚s∞¢“íÊ6F6ÇÇÇì”Á∂ñbá6WVVÊ6S””÷÷VFñ6WVVÊ6RbfVFóF˜"Êó46ˆÊÊV7FVBó7FGW2ÁFWáD6ˆÁFVÁC“tñ÷vW26˜V∆BÊ˜B&R6fVBˆ‚FÜó2FWfñ6R‚s∑“ì∞¢“ì∞¢f˜&“ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇr6FEVó•VW7Fñˆ‚≈∂FF◊&V÷˜fR◊Vó¢◊VW7FñˆÂ“ríóVWVT÷ñ7&˜F6≤ÇÇì”Á6fTG&gBÇíì∞¢“ì∞¢BÇw6fT6ˆ÷◊VÊóGï˜7DG&gBríÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á6fTG&gBáG'VRíì∞¢G'ó∞¢6ˆÁ7B&W7V÷S÷∆ˆ6≈7F˜&vRÊvWDóFV“á&W7V÷T∂Wíì∞¢ñbá&W7V÷Rbg&VDG&gG2Çï∑&W7V÷U“bd4Ù‘’T‰ïEïıı5EÙ4ÑÙî4U2Á6ˆ÷RÇÖ∂∂ñÊE“ì”Ê∂ñÊC””◊&W7V÷Ríó6Ü˜tVFóF˜"á&W7V÷R«&VDG&gG2Çï∑&W7V÷U“ì∞¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚ÇtG&gB&W7F˜&Rfñ∆VBr∆W'&˜"ì∑–ß–†¶gVÊ7Fñˆ‚&VÊFW$6ˆ÷◊VÊóGíÇó∞¢&V÷V÷&W$6ˆ÷◊VÊóGîfVVE67&ˆ∆¬Çì∞¢WFFT6ˆ÷◊VÊóGï6ñFV&"Çì∞¢6ˆÁ7Bv∆ˆ&ƒÜW&Û÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çr6‚ÊÜW&Úrì∂ñbÜv∆ˆ&ƒÜW&Úñv∆ˆ&ƒÜW&ÚÊÜñFFV„◊G'VS∞¢6ˆÁ7B3◊7FFRÊ7FófT6ˆ÷◊VÊóGí«c“BÇwfñWrrí∆¶ˆñÊVC“7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆R∆÷ÊvW#’≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rì∞¢ñbá7FFRÊ6ˆ÷◊VÊóGïF#””“v˜fW'fñWrró∑&VÊFW$6ˆ÷◊VÊóGî˜fW'fñWrÜ2«b∆¶ˆñÊVBì∑&WGW&„∑–¢6ˆÁ7BfVGW&ñÊtˆÊ«ì“¶ˆñÊVBbg7FFRÊ6‰fVGW&T6ˆ÷◊VÊóGï˜7G3∞¢6ˆÁ7B7FófUF#◊7FFRÊ6ˆ÷◊VÊóGïF'«¬v∆FW7Bs∞¢6ˆÁ7B˜7D6&C÷fVGW&ñÊtˆÊ«ìˆ6ˆ÷◊VÊóGîfVGW&ñÊt6&Cß&VÊFW%˜7D6&C∞¢∆WBáF÷√“rs∞†¢ñbá7FFRÊ∆VFW&&ˆ&D˜V‚ó∂áF÷¬≥“s«6V7Fñˆ‚6∆73“&6&B6ˆ÷◊VÊóGí÷∆VFW&&ˆ&B◊ÊV¬#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É#‰6ˆ÷◊VÊóGí∆VFW&&ˆ&C¬ˆÉ#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6∆˜6T6ˆ÷◊VÊóGî∆VFW&&ˆ&B#‰6∆˜6S¬ˆ'WGFˆ„„¬ˆFóc‚r≤á7FFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&BÊ∆VÊwFÉ˜7FFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&BÊ÷ÇÜ“∆íì”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆#‚2r≤Üí≥í≤rr∂W66TÖD‘¬Ü“ÁW6W&Ê÷Rí≤s¬ˆ#„«7„‚r∂6ˆ÷◊VÊóGî∆WfVƒ&FvRá∂6ˆ÷◊VÊóGïˆñÁG3¶“ÁˆñÁG7“í≤r+rr¥ÁV÷&W"Ü“ÁˆñÁG2í≤rÖ+rr¥ÁV÷&W"Ü“Ê6ÜV6∂ñÁ2í≤r6ÜV6≤÷ñÁ3¬˜7„„¬ˆFóc‚ríÊ¶ˆñ‚Çrrì¢s«6∆73“&ÜñÁB#‰ÊÚ6ÜV6≤÷ñÁ2ñWB‚&RFÜRfó'7Bˆ‚FÜR∆VFW&&ˆ&B¬˜‚rí≤s¬˜6V7Fñˆ„‚s∑–¢ñbÇ¶ˆñÊVBbf2Á'V∆W2ñáF÷¬≥“s∆'Fñ6∆R6∆73“&6&B#„∆É3‰6ˆ÷◊VÊóGí'V∆W3¬ˆÉ3„«‚r∂W66TÖD‘¬Ü2Á'V∆W2í≤s¬˜„¬ˆ'Fñ6∆S‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“v∆FW7Brbf2ÁvV∆6ˆ÷Uˆ÷W76vRñáF÷¬≥“s∆'Fñ6∆R6∆73“&6&B#„∆É3ÂvV∆6ˆ÷S¬ˆÉ3„«‚r∂W66TÖD‘¬Ü2ÁvV∆6ˆ÷Uˆ÷W76vRí≤s¬˜„¬ˆ'Fñ6∆S‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“v6ˆ◊˜6Rró∞¢6ˆÁ7BV&∆ó6ÜñÊs◊VÊFñÊt6ˆ÷◊VÊóGï˜7G2ÊÜ2Ü6ˆ÷◊VÊóGï˜7E7V&÷ó76ñˆ‰∂Wíá7FFRÁW6W"ÊñB∆2ÊñBíì∞¢áF÷¬≥÷6ˆ÷◊VÊóGï˜7Eñ6∂W$÷&∑WÇí≤s∆Fób6∆73“&6&Bf˜&“÷6&B"ñC“&6ˆ÷◊VÊóGï˜7DVFóF˜""ÜñFFV„„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É2ñC“&6ˆ÷◊VÊóGï˜7DVFóF˜%FóF∆R#„¬ˆÉ3„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6ÜÊvT6ˆ÷◊VÊóGï˜7EGóR#Â˜7BGóW3¬ˆ'WGFˆ„„¬ˆFóc„∆f˜&“ñC“'˜7Df˜&“#„∆ñÁWBGóS“&ÜñFFV‚"ñC“'˜7EGóR"f«VS“&&∆ˆr#„∆∆&V¬6∆73“&fñV∆B#ÂFóF∆S∆ñÁWBñC“'˜7EFóF∆R"&WVó&VB÷Ü∆VÊwFÉ“##"∆6VÜˆ∆FW#“$vófRñ˜W"˜7BFóF∆R#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆÁFVÁC«FWáF&VñC“'˜7D&ˆGí"÷Ü∆VÊwFÉ“#"∆6VÜˆ∆FW#“%6Ü&RvóFÇñ˜W"6ˆ÷◊VÊóGí#„¬˜FWáF&V„¬ˆ∆&V√„«6∆73“&ÜñÁB"ñC“'vñ∂î6˜fW$ÜñÁB"ÜñFFV„ÂFÜRfó'7Bñ÷vR&V6ˆ÷W2FÜRvñ∂í6˜fW"‚˜FÜW"ñ÷vW2V"VÊFW"&˜WB„¬˜„∆FóbñC“'ˆ∆ƒfñV∆G2"ÜñFFV„„∆∆&V¬6∆73“&fñV∆B#Âˆ∆¬˜FñˆÁ2ÜˆÊRW"∆ñÊRì«FWáF&VñC“'ˆ∆ƒ˜FñˆÁ2"&˜w3“#B"∆6VÜˆ∆FW#“$˜Fñˆ‚ˆÊRb3¥˜Fñˆ‚GvÚb3¥˜Fñˆ‚Fá&VR#„¬˜FWáF&V„¬ˆ∆&V√„¬ˆFóc„∆FóbñC“'Vó§fñV∆G2"ÜñFFV„„∆Fób6∆73“'Vó¢÷'Vñ∆FW"÷ñÁG&Ú#„∆#‰'Vñ∆B◊V«Fí◊VW7Fñˆ‚Vó£¬ˆ#„«6∆73“&ÜñÁB#‰FBWFÚ#VW7FñˆÁ2¬V6ÇvóFÇ.(	3bÁ7vW'2‚6˜'&V7BÁ7vW'27Fí&ófFRVÁFñ¬÷V÷&W"7V&÷óG2„¬˜„¬ˆFóc„∆FóbñC“'Vó•VW7Fñˆ‰'Vñ∆FW"#„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&FEVó•VW7Fñˆ‚#Ó˚»≤FBVW7Fñˆ„¬ˆ'WGFˆ„„¬ˆFóc„∆FóbñC“'˜7Dñ÷vUw&#„∆∆&V¬6∆73“&fñV∆B#‰FBñ÷vW2Ü˜FñˆÊ¬ì∆ñÁWBñC“'˜7Dñ÷vR"GóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb"◊V«Fó∆S„¬ˆ∆&V√„«6∆73“&ÜñÁB#‰GF6ÇWFÚRñ÷vW2+r•r¬‰r¬tT%¬˜"tîb+rWFÚ‘"V6É¬˜„∆FóbñC“'˜7Dñ÷vU&WfñWr"6∆73“'˜7B÷ñ÷vR◊&WfñWr#„¬ˆFóc„¬ˆFóc„«6∆73“&ÜñÁB"&ˆ∆S“&∆W'B"FF◊˜7B◊V&∆ó6Ç÷W'&˜#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í"r≤áV&∆ó6ÜñÊsÚvFó6&∆VBs¢rrí≤s‚r≤áV&∆ó6ÜñÊsÚuV&∆ó6ÜñÊ~(
bs¢uV&∆ó6ÇFÚ6ˆ÷◊VÊóGírí≤s¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“'6fT6ˆ÷◊VÊóGï˜7DG&gB#Â6fRG&gC¬ˆ'WGFˆ„„¬ˆf˜&”„¬ˆFóc‚s∑–¢V«6RñbÇ¶ˆñÊVBbf2Êó5ˆ&ÊÊVBñáF÷¬≥“s«6∆73“&V◊Gí#Âñ˜R&R&ÊÊVBg&ˆ“FÜó26ˆ÷◊VÊóGí„¬˜‚s∞¢V«6RñbÇ¶ˆñÊVBbf2Ê¶ˆñÂ˜&WVW7E˜7FGW3””“wVÊFñÊrrñáF÷¬≥“s∆Fób6∆73“&V◊Gí#Âñ˜W"&WVW7BFÚ¶ˆñ‚ó2vóFñÊrf˜"&˜f¬„¬ˆFóc‚s∞¢V«6RñbÇ¶ˆñÊVBñáF÷¬≥“s∆'WGFˆ‚6∆73“'&ñ÷'í"ñC“&¶ˆñ‰g&ˆ‘6ˆ÷◊VÊóGí#‚r≤Ü2Áfó6ñ&ñ∆óGì””“w&ófFRsÚu&WVW7BFÚ¶ˆñ‚s¢t¶ˆñ‚FÜó26ˆ÷◊VÊóGírí≤s¬ˆ'WGFˆ„‚s∞¢ñbÜ÷ÊvW"ó∞¢ñbá7FFRÊ÷ÊvW$˜V‚ó∞¢áF÷¬≥“s«6V7Fñˆ‚6∆73“&÷ÊvW"◊ÊV¬#„∆Fób6∆73“&÷ÊvW"÷ÜVFñÊr#„∆Fóc„«7‚6∆73“&WñV'&˜r#Âtï$TB4Ù‘’T‰ïEíDÙÙ≈3¬˜7„„∆É#‰6ˆ÷◊VÊóGí÷ÊvW#¬ˆÉ#„«6∆73“&◊WFVB#‰÷ÊvRFÜR∆ˆˆ≤¬ñFVÁFóGí¬ÊB6WGFñÊw2ˆbñ˜W"6ˆ÷◊VÊóGí„¬˜„¬ˆFóc„∆'WGFˆ‚6∆73“&vÜ˜7B"ñC“&6∆˜6T6ˆ÷◊VÊóGî÷ÊvW"#‰&6≤FÚ6ˆ÷◊VÊóGì¬ˆ'WGFˆ„„¬ˆFóc„∆Fób6∆73“&÷ÊvW"÷w&ñB#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&÷ÊvW"◊Fñ∆RvÜ˜7B"ñC“&˜V‰÷ÊvW$V&Ê6R#„«7‚6∆73“&÷ÊvW"÷ñ6ˆ‚"&ñ÷ÜñFFV„“'G'VR#Ó) c¬˜7„„∆#‰V&Ê6S¬ˆ#„«6÷∆√Â∆WGFR¬ñ6ˆ‚¬6˜fW"¬ÊB&6∂w&˜VÊC¬˜6÷∆√„¬ˆ'WGFˆ„„∆'Fñ6∆R6∆73“&÷ÊvW"◊Fñ∆R#„«7‚6∆73“&÷ÊvW"÷ñ6ˆ‚#Ó)ãs¬˜7„„∆#‰6ˆ÷◊VÊóGíFWFñ«3¬ˆ#„«6÷∆√‰FW67&óFñˆ‚¬6FVv˜'í¬'V∆W2ÊBvV∆6ˆ÷S¬˜6÷∆√„¬ˆ'Fñ6∆S„∆'Fñ6∆R6∆73“&÷ÊvW"◊Fñ∆R#„«7‚6∆73“&÷ÊvW"÷ñ6ˆ‚#Ó(…c¬˜7„„∆#‰Fó66˜fW'ì¬ˆ#„«6÷∆√Âfó6ñ&ñ∆óGíñ‚tï$TBFó66˜fW'ì¬˜6÷∆√„¬ˆ'Fñ6∆S„∆'Fñ6∆R6∆73“&÷ÊvW"◊Fñ∆R#„«7‚6∆73“&÷ÊvW"÷ñ6ˆ‚#Ó)ôì¬˜7„„∆#‰÷ˆFW&Fñˆ„¬ˆ#„«6÷∆√Â&WfñWr÷V÷&W"&WVW7G2&V∆˜s¬˜6÷∆√„¬ˆ'Fñ6∆S„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGï7Ffe7FFó7Fñ72#‰6ˆ÷◊VÊóGí7FFó7Fñ73¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGî÷V÷&W$7FófóGí#‰÷V÷&W"7FófóGì¬ˆ'WGFˆ„‚r≤Ü2Ê˜vÊW%ˆñC””◊7FFRÁW6W#ÚÊñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGî˜vÊW'6ÜóÜÊFˆfb#ÂG&Á6fW"˜vÊW'6Üó¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&÷ÊvT6ˆ÷◊VÊóGï7FfdñÁfóFW2#Â7FfbñÁfóFFñˆÁ3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&÷ÊvT6ˆ÷◊VÊóGîñÁfóFT6ˆFW2#‰6ˆ÷◊VÊóGíñÁfóFR6ˆFW3¬ˆ'WGFˆ„‚s¢rrí≤s∆f˜&“ñC“&÷ÊvW%6WGFñÊw4f˜&“"6∆73“&÷ÊvW"◊6WGFñÊw2#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰6ˆ÷◊VÊóGí6WGFñÊw3¬ˆÉ3„«7‚6∆73“'ñ∆¬#‚r∂W66TÖD‘¬á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rí≤s¬˜7„„¬ˆFóc„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGíÊ÷S∆ñÁWBf«VS“"r∂W66TÖD‘¬Ü2ÊÊ÷W«¬rrí≤r"Fó6&∆VB&ñ÷FW67&ñ&VF'ì“&÷ÊvW$Ê÷TÜñÁB#„¬ˆ∆&V√„«6∆73“&ÜñÁB"ñC“&÷ÊvW$Ê÷TÜñÁB#‰6ˆ÷◊VÊóGí&VÊ÷ñÊrvñ∆¬&RFFVBñ‚∆FW"÷ÊvW"WFFR„¬˜‚r∂6ˆ÷◊VÊóGîV&Ê6T÷&∑WÜ2í≤s∆∆&V¬6∆73“&fñV∆B#‰FW67&óFñˆ„«FWáF&VñC“&÷ÊvW$FW67&óFñˆ‚"÷Ü∆VÊwFÉ“#S#‚r∂W66TÖD‘¬Ü2ÊFW67&óFñˆÁ«¬rrí≤s¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6FVv˜'ì∆ñÁWBñC“&÷ÊvW$6FVv˜'í"÷Ü∆VÊwFÉ“#C"f«VS“"r∂W66TÖD‘¬Ü2Ê6FVv˜'ó«¬rrí≤r#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGí'V∆W3«FWáF&VñC“&÷ÊvW%'V∆W2"÷Ü∆VÊwFÉ“#3#‚r∂W66TÖD‘¬Ü2Á'V∆W7«¬rrí≤s¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#ÂvV∆6ˆ÷R÷W76vS«FWáF&VñC“&÷ÊvW%vV∆6ˆ÷R"÷Ü∆VÊwFÉ“##‚r∂W66TÖD‘¬Ü2ÁvV∆6ˆ÷Uˆ÷W76vW«¬rrí≤s¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGífó6ñ&ñ∆óGì«6V∆V7BñC“&÷ÊvW%fó6ñ&ñ∆óGí#„∆˜Fñˆ‚f«VS“'V&∆ñ2"r≤Ü2Áfó6ñ&ñ∆óGì””“wV&∆ñ2sÚw6V∆V7FVBs¢rrí≤sÂV&∆ñ3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'&ófFR"r≤Ü2Áfó6ñ&ñ∆óGì””“w&ófFRsÚw6V∆V7FVBs¢rrí≤sÂ&ófFS¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„∆∆&V¬6∆73“&÷ÊvW"÷6ÜV6≤#„∆ñÁWBñC“&÷ÊvW$Fó66˜fW&&∆R"GóS“&6ÜV6∂&˜Ç"r≤Ü2ÊFó66˜fW&&∆R”÷f«6SÚv6ÜV6∂VBs¢rrí≤s‚6Ü˜rFÜó26ˆ÷◊VÊóGíñ‚Fó66˜fW'ì¬ˆ∆&V√„∆∆&V¬6∆73“&÷ÊvW"÷6ÜV6≤#„∆ñÁWBñC“&÷ÊvW$∆∆˜uFW7D&˜G2"GóS“&6ÜV6∂&˜Ç"r≤Ü2Ê∆∆˜u˜FW7Eˆ&˜G3””◊G'VSÚv6ÜV6∂VBs¢rrí≤s‚∆∆˜rFW7B&˜G3¬ˆ∆&V√„«6∆73“&ÜñÁB#ÂW&÷óB6∆V&«í∆&V∆VBtï$TBFW7B&˜G2FÚ'Fñ6óFRVÊFW"WÜó7FñÊr6ˆ÷◊VÊóGí'V∆W2„¬˜„∆'WGFˆ‚6∆73“'&ñ÷'í#Â6fR6ˆ÷◊VÊóGí6WGFñÊw3¬ˆ'WGFˆ„„«6∆73“&ÜñÁB"ñC“&÷ÊvW%6WGFñÊw57FGW2"&ñ÷∆ófS“'ˆ∆óFR#„¬˜„¬ˆf˜&”„¬˜6V7Fñˆ„‚s∞¢–¢ñbá7FFRÊ÷ÊvW$˜V‚ó∞¢áF÷¬≥÷6ˆ÷◊VÊóGî&6∂w&˜VÊDf˜&“Ü2ì∞¢ñbÜ2Ê˜vÊW%ˆñC””◊7FFRÁW6W#ÚÊñBñáF÷¬≥“s«6V7Fñˆ‚6∆73“&6&B#„∆É3‰6ˆ÷◊VÊóGíÊfñvFñˆ„¬ˆÉ3„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&÷ÊvT6ˆ÷◊VÊóGîñFVÁFóGí#‰VFóBÊ÷RÊBFv∆ñÊS¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&÷ÊvT6ˆ÷◊VÊóGî7W&F˜'2#‰÷ÊvR7W&F˜'3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&÷ÊvT6ˆ÷◊VÊóGî÷ˆGV∆W2#‰7W7Fˆ÷ó¶RÊfñvFñˆ„¬ˆ'WGFˆ„„¬ˆFóc„¬˜6V7Fñˆ„‚s∞¢áF÷¬≥“s«6V7Fñˆ‚6∆73“&6&B#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰6ˆ÷◊VÊóGí&Ê≤FóF∆W3¬ˆÉ3„¬ˆFóc„«6∆73“&ÜñÁB#Â&VÊ÷RV6Ç∆WfV¬&ÊvRFÚfóBñ˜W"6ˆ÷◊VÊóGíFÜV÷R‚∆WfV«2ÊBÖ&WVó&V÷VÁG27FíFÜR6÷R„¬˜„∆f˜&“ñC“&6ˆ÷◊VÊóGï&Ê¥f˜&“"6∆73“&÷ÊvW"◊6WGFñÊw2#‚r¥4Ù‘’T‰ïEïı$‰µ2Ê÷á&Ê≥”‚s∆∆&V¬6∆73“&fñV∆B#‰∆WfV«2r∑&Ê≤Ê÷ñ‚≤~(	2r≤Ñ4Ù‘’T‰ïEïı$‰µ2ÊfñÊBÜÊWáC”ÊÊWáBÊ÷ñ„Á&Ê≤Ê÷ñ‚ìÚÊ÷ñ‚”«√ìíí≤s∆ñÁWBñC“&6ˆ÷◊VÊóGï&ÊµFóF∆Rr∑&Ê≤Ê÷ñ‚≤r"÷Ü∆VÊwFÉ“#3""&WVó&VBf«VS“"r∂W66TÖD‘¬á7FFRÊ6ˆ÷◊VÊóGï&ÊµFóF∆W3ÚÂ∑&Ê≤Ê÷ñÂ◊««&Ê≤ÊÊ÷Rí≤r#„¬ˆ∆&V√‚ríÊ¶ˆñ‚Çrrí≤s∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fR&Ê≤FóF∆W3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“'&W6WD6ˆ÷◊VÊóGï&Ê∑2#Â&W7F˜&RFVfV«G3¬ˆ'WGFˆ„„¬ˆFóc„¬ˆf˜&”„¬˜6V7Fñˆ„‚s∞¢–¢ñbá7FFRÊ÷ÊvW$˜V‚ó∂áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É#‰¶ˆñ‚&WVW7G2Çr∑7FFRÊ¶ˆñÂ&WVW7G2Ê∆VÊwFÇ≤rì¬ˆÉ#„¬ˆFóc‚s∂ñbá7FFRÊ¶ˆñÂ&WVW7G2Ê∆VÊwFÇó∂áF÷¬≥◊7FFRÊ¶ˆñÂ&WVW7G2Ê÷á#”‚s∆'Fñ6∆R6∆73“&6&B#„∆#‚r∂W66TÖD‘¬á"ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí≤s¬ˆ#„«6∆73“&◊WFVB#Â&WVW7FVBr∂ÊWrFFRá"Ê7&VFVEˆBíÁFÙ∆ˆ6∆TFFU7G&ñÊrÇí≤s¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚6∆73“'&ñ÷'í6÷∆¬"FF÷&˜fR◊&WVW7C“"r∂W66TÖD‘¬á"ÊñBí≤r#‰&˜fS¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“&vÜ˜7B"FF÷FV6∆ñÊR◊&WVW7C“"r∂W66TÖD‘¬á"ÊñBí≤r#‰FV6∆ñÊS¬ˆ'WGFˆ„„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrrì∑÷V«6RáF÷¬≥“s∆Fób6∆73“&V◊Gí#‰ÊÚVÊFñÊr¶ˆñ‚&WVW7G2„¬ˆFóc‚s∑–¢–¢ñbÜ÷ÊvW"bg7FFRÊ÷ÊvW$˜V‚ó∞¢áF÷¬≥“s«6V7Fñˆ‚6∆73“&÷ÊvW"◊ÊV¬÷ˆFW&Fñˆ‚◊ÊV¬#„∆Fób6∆73“&÷ÊvW"÷ÜVFñÊr#„∆Fóc„«7‚6∆73“&WñV'&˜r#‰4Ù‘’T‰ïEí4dUEì¬˜7„„∆É"ñC“&6ˆ÷◊VÊóGî÷ˆFW&Fñˆ‰ÜVFñÊr"F&ñÊFWÉ“"”#‰÷ˆFW&Fñˆ‚Fˆˆ«3¬ˆÉ#„«6∆73“&◊WFVB#‰÷ÊvR÷V÷&W'2¬&WfñWr&W˜'G2¬ÊB&V÷˜fR˜7G2FÜB'&V≤ñ˜W"'V∆W2„¬˜„¬ˆFóc„¬ˆFóc‚s∞¢áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰÷V÷&W'2Çr∑7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê∆VÊwFÇ≤rì¬ˆÉ3„¬ˆFóc‚s∞¢áF÷¬≥◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê÷Ü””‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fób6∆73“&÷V÷&W"÷ñFVÁFóGí#‚r∂6ˆ÷◊VÊóGîfF%vóFÑ&FvRÜ“ÊfF%˜W&¬∆“í≤s∆'WGFˆ‚6∆73“'&ˆfñ∆R÷÷V÷&W"÷∆ñÊ≤"GóS“&'WGFˆ‚"FF◊&ˆfñ∆R÷ñC“"r∂W66TÖD‘¬Ü“ÁW6W%ˆñBí≤r#‚r∂W66TÖD‘¬Ü“ÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí≤s¬ˆ'WGFˆ„‚r∂6ˆ÷◊VÊóGî∆WfVƒ&FvRÜ“í≤s«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬Ü“Á&ˆ∆S””“v÷ˆBsÚt∆VFW"s¶“Á&ˆ∆W«¬v÷V÷&W"rí≤Ü“Ê&ÊÊVCÚr+r&ÊÊVBs¢rrí≤s¬˜„¬ˆFóc„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r≤Ü“Á&ˆ∆R”“v˜vÊW"sÚs∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷V÷&W"◊&ˆ∆S“"r∂W66TÖD‘¬Ü“ÁW6W%ˆñBí≤r"FF÷ÊWáB◊&ˆ∆S“"r≤Ü“Á&ˆ∆S””“v÷ˆBsÚv÷V÷&W"s¢v÷ˆBrí≤r#‚r≤Ü“Á&ˆ∆S””“v÷ˆBsÚu&V÷˜fR∆VFW"s¢t÷∂R∆VFW"rí≤s¬ˆ'WGFˆ„‚r≤Ü“ÁW6W%ˆñB”◊7FFRÁW6W#ÚÊñBbbÜ“Á&ˆ∆R”“v÷ˆBw«∆2Ê˜vÊW%ˆñC””◊7FFRÁW6W#ÚÊñBìÚs∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷V÷&W"÷&„“"r∂W66TÖD‘¬Ü“ÁW6W%ˆñBí≤r"FF÷&ÊÊVC“"r≤Ü“Ê&ÊÊVCÚwG'VRs¢vf«6Rrí≤r#‚r≤Ü“Ê&ÊÊVCÚuVÊ&‚s¢uFV◊˜&'íÚW&÷ÊVÁB&‚rí≤s¬ˆ'WGFˆ„‚s¢rrí≤s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷V÷&W"◊v&ÊñÊs“"r∂W66TÖD‘¬Ü“ÁW6W%ˆñBí≤r#‰ó77VRv&ÊñÊs¬ˆ'WGFˆ„‚s¢s«7‚6∆73“'ñ∆¬#‰˜vÊW#¬˜7„‚rí≤s¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí#‰ÊÚ÷V÷&W'2f˜VÊB„¬ˆFóc‚s∞¢6ˆÁ7B&Á3◊7FFRÊ÷ˆFW&Fñˆ‰&Á7«≈µ”∞¢áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰&ÊÊVB÷V÷&W'2Çr∂&Á2Ê∆VÊwFÇ≤rì¬ˆÉ3„¬ˆFóc‚s∞¢áF÷¬≥÷&Á2Ê÷Ü&„”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ˆfñ∆R÷÷V÷&W"÷∆ñÊ≤"FF◊&ˆfñ∆R÷ñC“"r∂W66TÖD‘¬Ü&‚ÁW6W%ˆñBí≤r#‚r∂W66TÖD‘¬Ü&‚Á&ˆfñ∆W3ÚÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí≤s¬ˆ'WGFˆ„„«6∆73“&ÜñÁB#‚r≤Ü&‚ÊWáó&W5ˆCÚuVÁFñ¬r∂W66TÖD‘¬ÜÊWrFFRÜ&‚ÊWáó&W5ˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíì¢uW&÷ÊVÁB&‚rí≤s¬˜„¬ˆFóc‚r∞¢Ü&‚Êf˜&÷W%˜&ˆ∆R”“v÷ˆBw«∆2Ê˜vÊW%ˆñC””◊7FFRÁW6W#ÚÊñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷÷V÷&W"÷&„“"r∂W66TÖD‘¬Ü&‚ÁW6W%ˆñBí≤r"FF÷&ÊÊVC“'G'VR#‰∆ñgB&„¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&V◊Gí#‰ÊÚ7FófR&Á2„¬˜‚s∞¢áF÷¬≥“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGî÷V÷&W%&W˜'G2#‰6ˆ÷◊VÊóGí&W˜'G3¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGï6∆˜t÷ˆFR#Â6∆˜r÷ˆFS¬ˆ'WGFˆ„‚s∞¢áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰˜V‚&W˜'G2Çr∑7FFRÊ÷ˆFW&FñˆÂ&W˜'G2Ê∆VÊwFÇ≤rì¬ˆÉ3„¬ˆFóc‚s∞¢áF÷¬≥◊7FFRÊ÷ˆFW&FñˆÂ&W˜'G2Ê÷á#”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬á"Á&V6ˆÁ«¬u&W˜'FVB6ˆÁFVÁBrí≤s¬ˆ#„«6∆73“&ÜñÁB#Â˜7B+rr∂W66TÖD‘¬á"ÁF&vWEˆñBí≤s¬˜„¬ˆFóc„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r≤á"ÊÜ5˜67&VVÁ6Ü˜CÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&W˜'B◊67&VVÁ6Ü˜C“"r∂W66TÖD‘¬á"ÊñBí≤r#ÂfñWr67&VVÁ6Ü˜C¬ˆ'WGFˆ„‚s¢rrí≤s∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF◊&W˜'B◊&W6ˆ«fS“"r∂W66TÖD‘¬á"ÊñBí≤r#Â&W6ˆ«fS¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“'&ñ÷'í6÷∆¬"FF◊&W˜'B◊&V÷˜fS“"r∂W66TÖD‘¬á"ÊñBí≤r"FF◊&W˜'B◊˜7C“"r∂W66TÖD‘¬á"ÁF&vWEˆñBí≤r#Â&V÷˜fR˜7C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí#‰ÊÚ˜V‚&W˜'G2f˜"FÜó26ˆ÷◊VÊóGí„¬ˆFóc‚s∞¢áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰6ˆ÷◊VÊóGí˜7G2+r÷ˆFW&Fñˆ„¬ˆÉ3„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6ˆ÷◊VÊóGîÜñFFVÂ˜7G2#‰ÜñFFV‚˜7G3¬ˆ'WGFˆ„„¬ˆFóc‚s∞¢áF÷¬≥◊7FFRÁ˜7G2Ê÷á”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬áÁFóF∆W«¬u˜7Brí≤s¬ˆ#„«6∆73“&ÜñÁB#‰'ír∂W66TÖD‘¬áÁW6W&Ê÷W«¬utï$TB÷V÷&W"rí≤s¬˜„¬ˆFóc„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r≤Ü2Ê˜vÊW%ˆñC””◊7FFRÁW6W#ÚÊñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷'&ˆF67B÷6ˆ÷◊VÊóGí◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r#‰'&ˆF67C¬ˆ'WGFˆ„‚s¢rrí≤s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷ÜñFR÷6ˆ÷◊VÊóGí◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r#‰ÜñFR˜7C¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷ˆFW&FR◊&V÷˜fR◊˜7C“"r∂W66TÖD‘¬áÊñBí≤r#Â&V÷˜fR˜7C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí#‰ÊÚ˜7G2FÚ÷ˆFW&FR„¬ˆFóc‚s∞¢áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰÷ˆFW&F˜"7FófóGí∆ˆs¬ˆÉ3„¬ˆFóc‚s∂áF÷¬≥◊7FFRÊ÷ˆFW&Fñˆ‰7FñˆÁ2Ê÷Ü”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬ÜÊ7Fñˆ‚Á&W∆6T∆¬ÇuÚr¬rríí≤s¬ˆ#„«6∆73“&ÜñÁB#‚r∂ÊWrFFRÜÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇí≤s¬˜„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬ÜÊFWFñ«7«¬rrí≤s¬˜„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí#‰ÊÚ÷ˆFW&Fñˆ‚7FófóGíñWB„¬ˆFóc‚s∂áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‰÷V÷&W"v&ÊñÊw3¬ˆÉ3„¬ˆFóc‚s∂áF÷¬≥◊7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw2Ê÷ás”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#Âv&ÊñÊs¬ˆ#„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬árÁ&V6ˆ‚í≤r+rr∂ÊWrFFRárÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇí≤s¬˜„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí#‰ÊÚv&ÊñÊw2ó77VVB„¬ˆFóc‚s∂áF÷¬≥“s¬˜6V7Fñˆ„‚s∞¢–¢ñbÜ¶ˆñÊVBbf7FófUF#””“v∆FW7Brbg7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw2Ê∆VÊwFÇbb÷ÊvW"ó∂áF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É#Âñ˜W"6ˆ÷◊VÊóGív&ÊñÊw3¬ˆÉ#„¬ˆFóc‚s∂áF÷¬≥◊7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw2Ê÷ás”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‰÷ˆFW&F˜"v&ÊñÊs¬ˆ#„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬árÁ&V6ˆ‚í≤r+rr∂ÊWrFFRárÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇí≤s¬˜„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrrì∑–¢ñbÇÜ¶ˆñÊVG«∆fVGW&ñÊtˆÊ«ííbb7FFRÊ÷ÊvW$˜V‚be≤v∆FW7Br¬vfVGW&VBr¬wvñ∂ír¬v7FófóFñW2r¬w6fVBu“ÊñÊ6«VFW2Ü7FófUF"íó∞¢6ˆÁ7B≤«FóF∆R∆V◊Gï”‘4Ù‘’T‰ïEïı4T5DîÙÂ5∂7FófUF%”∞¢6ˆÁ7B6ˆ∆∆V7FñˆÁ3◊7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ3∞¢6ˆÁ7BñÊÊVC÷7FófUF#””“v∆FW7Bs˜ñÊÊVD6ˆ÷◊VÊóGîÊÊ˜VÊ6V÷VÁG2Çì•µ”∞¢6ˆÁ7BñÊÊVDñG3÷ÊWr6WBáñÊÊVBÊ÷á˜7C”Á˜7BÊñBíì∞¢6ˆÁ7B˜7G3÷6ˆ÷◊VÊóGîfVVE˜7G2Ü7FófUF"«7FFRÁ˜7G2∆6ˆ∆∆V7FñˆÁ2íÊfñ«FW"á˜7C”‚ñÊÊVDñG2ÊÜ2á˜7BÊñBíì∞¢6ˆÁ7B66˜S÷6ˆ÷◊VÊóGîfVVEvU66˜Rá7FFRÁW6W#ÚÊñB∆2ÊñB∆7FófUF"ì∞¢ñbávó&VDfVVEvRÁ66˜R”◊66˜Róvó&VDfVVEvS◊∑66˜R«vS£”∞¢6ˆÁ7B6ó¶S‘4Ù‘’T‰ïEïÙdTTEıtUı4ï§R∆∆7C‘÷FÇÊ÷ÇÉƒ÷FÇÊ6Vñ¬á˜7G2Ê∆VÊwFÇ˜6ó¶Rí”ì∞¢ ¢áF÷¬≥“s∆Fób6∆73“'vó&VB÷fVVB÷ÜVFñÊrvó&VB÷6ˆ÷◊VÊóGí◊6V7Fñˆ‚÷ÜVFñÊr#„∆É#‚r∑FóF∆R≤s¬ˆÉ#„¬ˆFóc‚s∞¢ñbáñÊÊVBÊ∆VÊwFÇñáF÷¬≥“s«6V7Fñˆ‚6∆73“&6ˆ÷◊VÊóGí◊ñÊÊVB◊˜7G2"&ñ÷∆&V√“%ñÊÊVBÊÊ˜VÊ6V÷VÁG2#„∆Fób6∆73“'vó&VB÷6ˆ÷◊VÊóGí◊6V7Fñˆ‚÷ÜVFñÊr#„∆É3ÂñÊÊVBÊÊ˜VÊ6V÷VÁG3¬ˆÉ3„¬ˆFóc‚r∑ñÊÊVBÊ÷á˜7D6&BíÊ¶ˆñ‚Çrrí≤s¬˜6V7Fñˆ„‚s∞¢ñbÜ¶ˆñÊVBbf7FófUF#””“v∆FW7BrñáF÷¬≥“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&˜V‰6ˆ÷◊VÊóGïF˜ñ72#‰'&˜w6RF˜ñ73¬ˆ'WGFˆ„‚s∞¢ñbÜ¶ˆñÊVBbf7FófUF#””“wvñ∂írñáF÷¬≥“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&˜V‰6ˆ÷◊VÊóGïvñ∂î6F∆ˆr#‰'&˜w6Rvñ∂í6F∆ˆs¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B6ˆ∆∆V7Fñˆ‰fVVC’≤w6fVBr¬vfVGW&VBu“ÊñÊ6«VFW2Ü7FófUF"ì∞¢ñbá7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜'«∆6ˆ∆∆V7Fñˆ‰fVVBbf6ˆ∆∆V7FñˆÁ2ÊW'&˜"ó∞¢áF÷¬≥“s∆Fób6∆73“&V◊Gí#„«‰6˜V∆BÊ˜B∆ˆBFÜó2fVVB„¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“'&WG'î6ˆ÷◊VÊóGîfVVB#Â&WG'ì¬ˆ'WGFˆ„„¬ˆFóc‚s∞¢÷V«6Rñbá7FFRÊ6ˆ÷◊VÊóGîfVVD∆ˆFñÊw«∆6ˆ∆∆V7Fñˆ‰fVVBbf6ˆ∆∆V7FñˆÁ2Ê∆ˆFñÊró∞¢áF÷¬≥“s∆Fób&ˆ∆S“'7FGW2"&ñ÷∆&V√“$∆ˆFñÊr˜7G2#„«6∆73“&ÜñÁB#‰∆ˆFñÊr˜7G>(
c¬˜‚r¥'&íÊg&ˆ“á∂∆VÊwFÉ£7“¬Çì”‚s∆'Fñ6∆R6∆73“&6&B˜7B"&ñ÷ÜñFFV„“'G'VR#„∆Fób7Gñ∆S“&ÜVñváC£'É∑vñGFÉ£3RS∂&6∂w&˜VÊC¶7W'&VÁD6ˆ∆˜#∂˜6óGì¢„#∂&˜&FW"◊&FóW3£GÉ∂÷&vñ‚÷&˜GFˆ”£gÇ#„¬ˆFóc„∆Fób7Gñ∆S“&ÜVñváC£áÉ∑vñGFÉ£sS∂&6∂w&˜VÊC¶7W'&VÁD6ˆ∆˜#∂˜6óGì¢„#∂&˜&FW"◊&FóW3£GÉ∂÷&vñ‚÷&˜GFˆ”£'Ç#„¬ˆFóc„∆Fób7Gñ∆S“&ÜVñváC£'É∑vñGFÉ£ìS∂&6∂w&˜VÊC¶7W'&VÁD6ˆ∆˜#∂˜6óGì¢„É∂&˜&FW"◊&FóW3£GÇ#„¬ˆFóc„¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s∞¢÷V«6W∞¢vó&VDfVVEvRÁvS‘÷FÇÊ÷ñ‚Ü∆7B«vó&VDfVVEvRÁvRì∞¢6ˆÁ7BvS◊vó&VDfVVEvRÁvR«fó6ñ&∆S◊˜7G2Á6∆ñ6RávRß6ó¶R¬ávR≥íß6ó¶Rì∞¢áF÷¬≥“áfó6ñ&∆RÊ∆VÊwFÇbf7FófUF#””“wvñ∂ísÚs∆Fób6∆73“'vñ∂í÷∆ñ'&'í#‚r∑fó6ñ&∆RÊ÷ávñ∂ïFñ∆T÷&∑WíÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s†¢fó6ñ&∆RÊ∆VÊwFÉÚs∆Fób6∆73“&6ˆ÷◊VÊóGí÷fVVB◊˜7G2#‚r∑fó6ñ&∆RÊ÷á˜7D6&BíÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s¢rró«¬áñÊÊVBÊ∆VÊwFÉÚrs¢s∆Fób6∆73“&V◊Gí#‚r∂V◊Gí≤s¬ˆFóc‚rì∞¢ñbÜ∆7BñáF÷¬≥“s∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷fVVB◊vS“'&Wb"r≤ávS”””ÚvFó6&∆VBs¢rrí≤sÓ(i&Wfñ˜W3¬ˆ'WGFˆ„„«7„ÂvRr≤ávR≥í≤rˆbr≤Ü∆7B≥í≤s¬˜7„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷fVVB◊vS“&ÊWáB"r≤ávS””÷∆7CÚvFó6&∆VBs¢rrí≤s‰ÊWáB(i#¬ˆ'WGFˆ„„¬ˆFóc‚s∞¢–¢–¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“vwVñFV∆ñÊW2ró∞¢áF÷¬≥“s«6V7Fñˆ‚6∆73“'vó&VB÷wVñFV∆ñÊW2#„∆É#‰6ˆ÷◊VÊóGíwVñFV∆ñÊW3¬ˆÉ#„«‚r∂W66TÖD‘¬Ü2Á'V∆W7«¬t&R&W7V7FgV¬¬7Fíˆ‚F˜ñ2¬ÊBÜV«∂VWFÜó26ˆ÷◊VÊóGívV∆6ˆ÷ñÊrf˜"WfW'ñˆÊR‚rí≤s¬˜„¬˜6V7Fñˆ„‚s∞¢–¢6ˆÁ7B÷V÷&W$Fó&V7F˜'ì÷¶ˆñÊVBbf7FófUF#””“v÷V÷&W'2rbb7FFRÊ÷ÊvW$˜V„Ús«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGî÷V÷&W$Fó&V7F˜'í"6∆73“&6ˆ÷◊VÊóGí÷Fó&V7F˜'í"&ñ÷∆&V√“$6ˆ÷◊VÊóGí÷V÷&W'2#‚r∂6ˆ÷◊VÊóGîFó&V7F˜'î÷&∑WÇí≤s¬˜6V7Fñˆ„‚s¢rs∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“vWfVÁG2rñáF÷¬≥“s«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGîWfVÁG5ÊV¬#„∆É#‰6ˆ÷◊VÊóGíWfVÁG3¬ˆÉ#„∆FóbFF÷WfVÁB÷∆ó7B&ˆ∆S“'7FGW2#‰∆ˆFñÊrWfVÁG>(
c¬ˆFóc‚r≤Ü÷ÊvW#Ús∆f˜&“FF÷WfVÁB÷f˜&”„∆∆&V¬6∆73“&fñV∆B#‰WfVÁBFóF∆S∆ñÁWBÊ÷S“'FóF∆R"&WVó&VB÷Ü∆VÊwFÉ“###„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰FW67&óFñˆ„«FWáF&VÊ÷S“&FW67&óFñˆ‚"÷Ü∆VÊwFÉ“#3#„¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰FFRÊBFñ÷RÜ∆ˆ6¬ì∆ñÁWBÊ÷S“'7F'G2"GóS“&FFWFñ÷R÷∆ˆ6¬"&WVó&VC„¬ˆ∆&V√„∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB#‰7&VFRWfVÁC¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rrí≤s¬˜6V7Fñˆ„‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“w6WGFñÊw2ró∞¢áF÷¬≥“s«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGî÷V÷&W%6WGFñÊw2#„∆É#‰6ˆ÷◊VÊóGí6WGFñÊw3¬ˆÉ#„¬˜6V7Fñˆ„‚s∞¢–¢6ˆÁ7B6ˆ÷◊VÊóGîÜVFW#÷6ˆ÷◊VÊóGîÜVFW$÷&∑WÜ2∆¶ˆñÊVB«7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Ê∆VÊwFÇì∞¢6ˆÁ7BfVVEfó6ñ&∆S÷¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚be≤v∆FW7Br¬vfVGW&VBr¬v7FófóFñW2r¬w6fVBr¬wvñ∂ír¬vv∆∆W'íu“ÊñÊ6«VFW2Ü7FófUF"ì∞¢6ˆÁ7BFˆˆ∆&#÷¶ˆñÊVCÚs∆Êb6∆73“'vó&VB÷6ˆ÷◊VÊóGí◊Fˆˆ«2"&ñ÷∆&V√“$6ˆ÷◊VÊóGí6Ü˜'F7WG2#„∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“&˜fW'fñWr#Ó(i˜fW'fñWs¬ˆ'WGFˆ„„∆Fóc„∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“'ˆñÁG2#ÂˆñÁG3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“'7F˜&R#Â7F˜&S¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“&Ê˜Fñfñ6FñˆÁ2#‰Ê˜Fñfñ6FñˆÁ2«7‚6∆73“&Ê˜Fñfñ6Fñˆ‚÷6˜VÁB"FF÷6ˆ÷◊VÊóGí◊VÁ&VBÜñFFV„„¬˜7„„¬ˆ'WGFˆ„„¬ˆFóc„¬ˆÊc‚s¢rs∞¢6ˆÁ7B6ÜV6∂ñ„◊7FFRÊ6ˆ÷◊VÊóGî6ÜV6∂ñÂ7FFSÚÊ6ÜV6∂VEˆñÂ˜FˆFì∞¢6ˆÁ7BfVVD7FñˆÁ3÷fVVEfó6ñ&∆Rbf7FófUF#””“v∆FW7BsÚs∆Fób6∆73“'vó&VB÷6ˆ÷◊VÊóGí÷fVVB÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6ˆ÷◊VÊóGî∆VFW&&ˆ&D'F‚#‰∆VFW&&ˆ&C¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"ñC“&6ˆ÷◊VÊóGî6ÜV6∂ñ‰'F‚"r≤Ü6ÜV6∂ñ„ÚvFó6&∆VBs¢rrí≤s‚r≤Ü6ÜV6∂ñ„Út6ÜV6∂VBñ‚FˆFís¢t6ÜV6≤ñ‚rí≤s¬ˆ'WGFˆ„„¬ˆFóc‚s¢rs∞¢ñbÜfVVEfó6ñ&∆Rbf7FófUF#””“vˆÊ∆ñÊRrñáF÷¬≥“s«6V7Fñˆ„„∆É#‰÷V÷&W'2ˆÊ∆ñÊS¬ˆÉ#‚r∂6ˆ÷◊VÊóGî7FófóGî÷&∑WÇí≤s∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“&÷V÷&W'2#ÂfñWr÷V÷&W"Fó&V7F˜'ì¬ˆ'WGFˆ„„¬˜6V7Fñˆ„‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“vv∆∆W'írñáF÷¬≥“s«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGï6Ü&VDfˆ∆FW"#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É#Â6Ü&VBfˆ∆FW#¬ˆÉ#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF÷v∆∆W'í◊W∆ˆCÂW∆ˆBÜ˜FÚ˜"tîc¬ˆ'WGFˆ„„¬ˆFóc„∆∆&V¬6∆73“&fñV∆B#‰∆'V”«6V∆V7BFF÷v∆∆W'í÷∆'V”„∆˜Fñˆ‚f«VS“"#‰∆¬Ü˜F˜3¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„«&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷v∆∆W'í÷óFV◊27Gñ∆S“&Fó7∆ì¶w&ñC∂w&ñB◊FV◊∆FR÷6ˆ«V÷Á3ß&WVBÜWFÚ÷fñ∆¬∆÷ñÊ÷ÇÜ÷ñ‚ÉCWÇ√Rí√g"íì∂v£'Ç#„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷v∆∆W'í÷÷˜&RÜñFFV„‰∆ˆB÷˜&S¬ˆ'WGFˆ„„¬˜6V7Fñˆ„‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“v6ÜG2rñáF÷¬≥“s«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGî6ÜD∆ó7B#„¬˜6V7Fñˆ„‚s∞¢ñbÜ¶ˆñÊVBbb7FFRÊ÷ÊvW$˜V‚bf7FófUF#””“vÊ˜Fñfñ6FñˆÁ2rñáF÷¬≥“s«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGîÊ˜Fñfñ6Fñˆ‰∆ó7B#„¬˜6V7Fñˆ„‚s∞¢bÊñÊÊW$ÖD‘√“ÜfVGW&ñÊtˆÊ«ì˜Fˆˆ∆&"∂6ˆ÷◊VÊóGîÜVFW#¢rrí∂fVVD7FñˆÁ2≤ÜfVGW&ñÊtˆÊ«ì¢s∆Êb6∆73“'vó&VB÷6ˆ÷◊VÊóGí÷fVVB◊F'2"&ñ÷∆&V√“$6ˆ÷◊VÊóGí˜7G2#‚rµ≤v˜fW'fñWrr¬v∆FW7Br¬vfVGW&VBu“Ê÷áF#”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“"r∑F"≤r"r≤áF#””÷7FófUF#Úv&ñ÷7W'&VÁC“'vR"s¢rrí≤s‚r¥4Ù‘’T‰ïEïı4T5DîÙÂ5∑F%’≥“≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆÊc‚s¢rrí≤s∆Fób6∆73“&6ˆ÷◊VÊóGí÷÷ñ‚#‚r∂áF÷¬∂÷V÷&W$Fó&V7F˜'í≤s¬ˆFóc‚s∞¢bÊFF6WBÊfVVE67&ˆ∆ƒ∂Wì÷6ˆ÷◊VÊóGîfVVE67&ˆ∆ƒ∂WíÇì∞¢&W7F˜&T6ˆ÷◊VÊóGîfVVE67&ˆ∆¬Çì∞¢ñbÇBÇv6ˆ÷◊VÊóGï6Ü&VDfˆ∆FW"ríñ&ñÊD6ˆ÷◊VÊóGï6Ü&VDfˆ∆FW"ÇBÇv6ˆ÷◊VÊóGï6Ü&VDfˆ∆FW"rí∆2ÊñBì∞¢ñbÇBÇv6ˆ÷◊VÊóGîWfVÁG5ÊV¬ríófˆñB&ñÊD6ˆ÷◊VÊóGîWfVÁG2Ü2ÊñBì∞¢ñbÇBÇv6ˆ÷◊VÊóGî÷V÷&W%6WGFñÊw2ríófˆñB÷˜VÁDñÊ&˜VÊD6ÜE6WGFñÊw2ÇBÇv6ˆ÷◊VÊóGî÷V÷&W%6WGFñÊw2rí∆2ÊñBì∞¢BÇv6ˆ÷◊VÊóGî÷V÷&W$Fó&V7F˜'írìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”ÁfˆñBÜÊF∆T6ˆ÷◊VÊóGîFó&V7F˜'î6∆ñ6≤ÜWfVÁB∆2íì∞¢WFFTÊ˜Fñfñ6Fñˆ‰&V∆¬Çì∞¢ñbÜ7FófUF#””“vˆÊ∆ñÊRróWFFT6ˆ÷◊VÊóGî7FófóGîFó7∆íÜ2ì∞¢6ˆÁ7B6V∆V7FVEF#◊bÁVW'ï6V∆V7F˜"ÇrÁvó&VB÷6ˆ÷◊VÊóGí÷fVVB◊F'2∂&ñ÷7W'&VÁC“'vR%“rì∞¢ñbá6V∆V7FVEF"ó6V∆V7FVEF"Á&VÁDV∆V÷VÁBÁ67&ˆ∆ƒ∆VgC‘÷FÇÊ÷ÇÉ«6V∆V7FVEF"Êˆfg6WD∆VgB◊6V∆V7FVEF"Á&VÁDV∆V÷VÁBÊˆfg6WD∆VgB”"ì∞¢ñbÇBÇv6ˆ÷◊VÊóGî6ÜD∆ó7Bríó&VÊFW$6ˆ÷◊VÊóGî6ÜD∆ó7BÜ2ÊñBì∞¢ñbÇBÇv6ˆ÷◊VÊóGîÊ˜Fñfñ6Fñˆ‰∆ó7Bríó&VÊFW$6ˆ÷◊VÊóGîÊ˜Fñfñ6FñˆÁ2Çì∞¢BÇw&WG'î6ˆ÷◊VÊóGîfVVBrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGíÜ2ÊñB«7FFRÊ6ˆ÷◊VÊóGïF"íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷fVVB◊vU“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢ñbÜ'WGFˆ‚ÊFó6&∆VG««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷2ó&WGW&„∞¢vó&VDfVVEvRÁvS‘÷FÇÊ÷ÇÉ«vó&VDfVVEvRÁvR≤Ü'WGFˆ‚ÊFF6WBÊfVVEvS””“vÊWáBsÛ¢”íì∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∑bÁVW'ï6V∆V7F˜"ÇrÁvó&VB÷fVVB÷ÜVFñÊrrìÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢w7F'Bw“ì∞¢“íì∞†¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷˜V‚◊vñ∂ï“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢˜V‰6ˆ÷◊VÊóGïvñ∂íÜ6ˆ÷◊VÊóGîfVVE˜7G2Çwvñ∂ír«7FFRÁ˜7G2«7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2í∆'WGFˆ‚ÊFF6WBÊ˜VÂvñ∂íì∞¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊˜7B÷6ˆ∆∆V7FñˆÂ“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁFˆvv∆T6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7Fñˆ‚Ü'WGFˆ‚ííì∞¢BÇv6ˆ÷◊VÊóGïF$6ÜBrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî6ÜBÜ2ÊñBíì∞¢BÇv6ˆ÷◊VÊóGî6ÜV6∂ñ‰'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆FÙ6ˆ÷◊VÊóGî6ÜV6∂ñ‚ì∞¢BÇv6ˆ÷◊VÊóGî∆VFW&&ˆ&D'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆˜V‰6ˆ÷◊VÊóGî∆VFW&&ˆ&Bì∞¢&ñÊD6ˆ÷◊VÊóGîV&Ê6RÇì∞¢6ˆÁ7B&6∂w&˜VÊDf˜&”“BÇv6ˆ÷◊VÊóGî&6∂w&˜VÊDf˜&“rì∞¢ñbÜ&6∂w&˜VÊDf˜&“ó∞¢&ñÊD6ˆ÷◊VÊóGî'Gv˜&µ&WfñWrÜ&6∂w&˜VÊDf˜&“ÊV∆V÷VÁG2Ê&6∂w&˜VÊB¬BÇv6ˆ÷◊VÊóGî'Gv˜&µ&WfñWr÷&6∂w&˜VÊBríì∞¢&6∂w&˜VÊDf˜&“ÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr«6fT6ˆ÷◊VÊóGî&6∂w&˜VÊBì∞¢–¢BÇv6∆˜6T6ˆ÷◊VÊóGî∆VFW&&ˆ&BrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∑7FFRÊ∆VFW&&ˆ&D˜V„÷f«6S∑6fUvó&VE&˜WFRÇì∑&VÊFW$6ˆ÷◊VÊóGíÇó“ì∞¢BÇv&6¥Fó66˜fW"rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ávó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÉ˜vó&VDvÙ&6≤Çì¶ÊbÇv∆¬÷6ˆ÷◊VÊóFñW2ríì≤BÇv6∆˜6T6ˆ÷◊VÊóGî÷ÊvW"rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∑7FFRÊ÷ÊvW$˜V„÷f«6S∑&VÊFW$6ˆ÷◊VÊóGíÇó“ì≤BÇv÷ÊvW%6WGFñÊw4f˜&“rìÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr«6fT6ˆ÷◊VÊóGï6WGFñÊw2ì≤BÇv6ˆ÷◊VÊóGï&Ê¥f˜&“rìÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr«6fT6ˆ÷◊VÊóGï&ÊµFóF∆W2ì≤BÇw&W6WD6ˆ÷◊VÊóGï&Ê∑2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«&W6WD6ˆ÷◊VÊóGï&ÊµFóF∆W2ì≤BÇv¶ˆñ‰g&ˆ‘6ˆ÷◊VÊóGírìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Ê¶ˆñ‰6ˆ÷◊VÊóGíÜ2ÊñB∆WfVÁBÊ7W'&VÁEF&vWBíì≤BÇv6ˆ÷◊VÊóGî6ÜD'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî6ÜBÜ2ÊñBíì≤BÇw˜7Df˜&“rìÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7&VFU˜7Bì∞¢&ñÊD6ˆ÷◊VÊóGï˜7Eñ6∂W"Ü2ì≤BÇvFEVó•VW7Fñˆ‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆FEVó•VW7Fñˆ‚ì≤BÇwVó•VW7Fñˆ‰'Vñ∆FW"rìÚÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr∆S”Á∂ñbÜRÁF&vWBÊ÷F6ÜW2Çu∂FF◊Vó¢÷˜FñˆÁ5“ríóWFFUVó•VW7Fñˆ‰˜FñˆÁ2ÜRÁF&vWBÊ6∆˜6W7BÇu∂FF◊Vó¢◊VW7FñˆÂ“ríì∑“ì≤BÇwVó•VW7Fñˆ‰'Vñ∆FW"rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆S”Á∂6ˆÁ7B#÷RÁF&vWBÊ6∆˜6W7BÇu∂FF◊&V÷˜fR◊Vó¢◊VW7FñˆÂ“rì∂ñbÇ"ó&WGW&„∂6ˆÁ7BÜ˜7C“BÇwVó•VW7Fñˆ‰'Vñ∆FW"rì∂"Ê6∆˜6W7BÇu∂FF◊Vó¢◊VW7FñˆÂ“rìÚÁ&V÷˜fRÇì¥'&íÊg&ˆ“ÜÜ˜7BÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊Vó¢◊VW7FñˆÂ“rííÊf˜$V6ÇÇÜ6&B∆íì”Á∂6ˆÁ7BÜVFñÊs÷6&BÁVW'ï6V∆V7F˜"ÇrÁVó¢◊VW7Fñˆ‚÷VFóF˜"÷ÜVB"rì∂ñbÜÜVFñÊrñÜVFñÊrÁFWáD6ˆÁFVÁC“uVW7Fñˆ‚r≤Üí≥ì∑“ì∑“ì≤BÇw˜7Dñ÷vRrìÚÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr∆S”Á∂6ˆÁ7BÜ˜7C“BÇw˜7Dñ÷vU&WfñWrrì∂ñbÇÜ˜7Bó&WGW&„∂6ˆÁ7Bfñ∆W3‘'&íÊg&ˆ“ÜRÁF&vWBÊfñ∆W7«≈µ“ì∂Ü˜7BÊñÊÊW$ÖD‘√÷fñ∆W2Á6∆ñ6RÉ√RíÊ÷Üc”‚s«7„‚r∂W66TÖD‘¬ÜbÊÊ÷Rí≤s¬˜7„‚ríÊ¶ˆñ‚Çr+rrì∑“ì∑WFFU˜7D6ˆ◊˜6W"Çì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊f˜FR◊˜7E“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Áf˜FTˆÂ˜7BÜ"ÊFF6WBÁf˜FU˜7BƒÁV÷&W"Ü"ÊFF6WBÁf˜FT˜Fñˆ‚í∆"ííì∑bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊Vó¢◊7V&÷óE“ríÊf˜$V6ÇÜ&ñÊEVó•∆íì∑bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊Vó¢◊&Ê∂ñÊw5“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜VÂVó•&Ê∂ñÊw2Ü'WGFˆ‚ÊFF6WBÁVó•&Ê∂ñÊw2ííì∑bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊Vó¢◊&WF∂U“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∂FV∆WFR7FFRÁVó•&W7V«G5∂"ÊFF6WBÁVó•&WF∂U”∑&VÊFW$6ˆ÷◊VÊóGíÇì∑“íì∞¢∆ˆD6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆RÇì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊&V7B◊˜7E“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁFˆvv∆U˜7E&V7Fñˆ‚Ü"ÊFF6WBÁ&V7E˜7B∆"ÊFF6WBÁ&V7Fñˆ‚∆"ííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊˜7E“∂FF÷f∆r◊˜7E“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷6ˆ÷◊VÊóGí◊˜7E“ríÊFF6WBÊ6ˆ÷◊VÊóGï˜7Bì∞¢ñbá˜7Bñ˜V‰6ˆ÷◊VÊóGï˜7Df∆rá˜7Bì∞¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊˜7E“∂FF÷˜v‚◊˜7B÷7FñˆÂ“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷6ˆ÷◊VÊóGí◊˜7E“ríÊFF6WBÊ6ˆ÷◊VÊóGï˜7Bì∞¢ñbá˜7Bñ˜V‰˜v‰6ˆ÷◊VÊóGï˜7D7Fñˆ‚á˜7B∆'WGFˆ‚ÊFF6WBÊ˜vÂ˜7D7Fñˆ‚ì∞¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6Ü&R÷6ˆ÷◊VÊóGí◊˜7E“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷6ˆ÷◊VÊóGí◊˜7E“ríÊFF6WBÊ6ˆ÷◊VÊóGï˜7Bì∞¢ñbá˜7BófˆñB6Ü&T6ˆ÷◊VÊóGï˜7BÜ2ÊñB«˜7B∆ó46ˆ÷◊VÊóGïvñ∂íá˜7BìÚwvñ∂ís¢w˜7BríÊ6F6ÇÜW'&˜#”ÁFˆ7BÜW'&˜%FWáBÜW'&˜"ííì∞¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊˜7E“ríÊf˜$V6ÇÜ6&C”Á∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷6&BÊFF6WBÊ6ˆ÷◊VÊóGï˜7Bì∞¢ñbá˜7Bñ&ñÊD6ˆ÷◊VÊóGï˜7D6ˆ÷÷VÁG2Ü6&BÁVW'ï6V∆V7F˜"ÇrÁ&ˆfñ∆R÷6ˆ÷÷VÁG2rí«˜7B«&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2ì∞¢“ì∞¢bÁVW'ï6V∆V7F˜"Çr6˜V‰◊î6ˆ÷◊VÊóGï&ˆfñ∆RrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆Rá7FFRÁW6W"ÊñBíì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊&ˆfñ∆R÷ñE“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RÜ"ÊFF6WBÁ&ˆfñ∆TñBííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"◊&ˆ∆U“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á6WD÷V÷&W%&ˆ∆RÜ"ÊFF6WBÊ÷V÷&W%&ˆ∆R∆"ÊFF6WBÊÊWáE&ˆ∆Rííì∞¢ñbá7FFRÊ7FófT6ˆ÷◊VÊóGî˜vÊW"bg7FFRÊ÷ÊvW$˜V‚ó∞¢6ˆÁ7BÜ˜7C◊bÁVW'ï6V∆V7F˜"ÇrÊ÷ÊvW"◊ÊV¬rì∞¢ñbÜÜ˜7Bó∂6ˆÁ7Bñ÷÷VFñFS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂ñ÷÷VFñFRÁGóS“v'WGFˆ‚s∂ñ÷÷VFñFRÊ6∆74Ê÷S“vvÜ˜7Bs∂ñ÷÷VFñFRÁFWáD6ˆÁFVÁC“t&‚˜vÊW"ñ÷÷VFñFV«ís∂Ü˜7BÊVÊD6Üñ∆BÜñ÷÷VFñFRì∂ñ÷÷VFñFRÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂6ˆÁ7B6ñC◊7FFRÊ7FófT6ˆ÷◊VÊóGíÊñC∂6ˆÁ7B&V6ˆ„÷vóBvó&VDFñ∆ˆrÇuW&÷ÊVÁF«í&‚FÜR7W'&VÁB˜vÊW"ñ÷÷VFñFV«í¬∆VfñÊr˜vÊW'6Üóf6ÁCÚVÁFW"FÜR&V6ˆ„¢r«∂ñÁWCßG'VR∆FÊvW#ßG'VW“ì∂ñbÇ&V6ˆ„ÚÁG&ñ“Çíó&WGW&„∑G'ó∂6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çvˆ˜vÊW%ˆ&Âˆ6ˆ÷◊VÊóGïˆ˜vÊW"r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«˜&V6ˆ„ß&V6ˆ‚ÁG&ñ“Çó“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑7FFRÊ7FófT6ˆ÷◊VÊóGíÊ˜vÊW%ˆñC÷ÁV∆√∂6ˆÁ7B∆ˆ6√◊7FFRÊ6ˆ÷◊VÊóFñW2ÊfñÊBáÉ”ÁÇÊñC””÷6ñBì∂ñbÜ∆ˆ6¬ñ∆ˆ6¬Ê˜vÊW%ˆñC÷ÁV∆√∑Fˆ7BÇt˜vÊW"&ÊÊVBñ÷÷VFñFV«í‚rì∂vóB˜V‰6ˆ÷◊VÊóGíÜ6ñBì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊”∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7Bs∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“uG&Á6fW"Ú76ñv‚˜vÊW'6Üós∂Ü˜7BÊVÊD6Üñ∆BÜ'WGFˆ‚ì∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂6ˆÁ7B6ñC◊7FFRÊ7FófT6ˆ÷◊VÊóGíÊñC∂6ˆÁ7Bˆ∆C◊7FFRÊ7FófT6ˆ÷◊VÊóGíÊ˜vÊW%ˆñC∂6ˆÁ7B6ÊFñFFW3“á7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'7«≈µ“íÊfñ«FW"Ü””Ê“Á&ˆ∆R”“v˜vÊW"rbf“ÁW6W%ˆñB”÷ˆ∆Bbb“Ê&ÊÊVBì∂ñbÇ6ÊFñFFW2Ê∆VÊwFÇó&WGW&‚Fˆ7BÇtÊÚV∆ñvñ&∆R&W∆6V÷VÁB÷V÷&W'2‚rì∂6ˆÁ7B˜fW&∆ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂˜fW&∆íÊ6∆74Ê÷S“wñˆ∂í÷7Vó6óFñˆ‚÷˜fW&∆ís∂6ˆÁ7B&˜É÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂&˜ÇÊ6∆74Ê÷S“wñˆ∂í÷7Vó6óFñˆ‚÷&˜Çs∂˜fW&∆íÊVÊD6Üñ∆BÜ&˜Çì∂&˜ÇÊñÊÊW$ÖD‘√“s∆É#‰&‚bG&Á6fW"˜vÊW'6Üó¬ˆÉ#„∆f˜&”„∆∆&V√‰ÊWr˜vÊW#«6V∆V7B&WVó&VC„¬˜6V∆V7C„¬ˆ∆&V√„∆∆&V√‰&‚&V6ˆ„«FWáF&V&WVó&VB÷Ü∆VÊwFÉ“#S#„¬˜FWáF&V„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰6ˆÊfó&“W&÷ÊVÁB&‚ÊBG&Á6fW#¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B#‰6Ê6V√¬ˆ'WGFˆ„„¬ˆf˜&”‚s∂6ˆÁ7Bf˜&”÷&˜ÇÁVW'ï6V∆V7F˜"Çvf˜&“rí«6V∆V7C÷f˜&“ÁVW'ï6V∆V7F˜"Çw6V∆V7Brì∂ñbÇˆ∆Bó∂&˜ÇÁVW'ï6V∆V7F˜"ÇvÉ"ríÁFWáD6ˆÁFVÁC“t76ñv‚ÊWr˜vÊW"s∂f˜&“ÁVW'ï6V∆V7F˜"ÇwFWáF&VríÁ&WVó&VC÷f«6S∂f˜&“ÁVW'ï6V∆V7F˜"ÇwFWáF&VríÊ6∆˜6W7BÇv∆&V¬ríÊÜñFFV„◊G'VS∂f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÁFWáD6ˆÁFVÁC“t76ñv‚˜vÊW"s∑÷f˜"Ü6ˆÁ7B“ˆb6ÊFñFFW2ó∂6ˆÁ7B˜C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv˜Fñˆ‚rì∂˜BÁf«VS÷“ÁW6W%ˆñC∂˜BÁFWáD6ˆÁFVÁC÷“ÁW6W&Ê÷S∑6V∆V7BÊVÊD6Üñ∆BÜ˜Bì∑÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“&'WGFˆ‚%“ríÊˆÊ6∆ñ6≥“Çì”Ê˜fW&∆íÁ&V÷˜fRÇì∂f˜&“ÊˆÁ7V&÷óC÷7ñÊ2S”Á∂RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B'F„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∂'F‚ÊFó6&∆VC◊G'VS∑G'ó∂6ˆÁ7B∂W'&˜'”÷ˆ∆CˆvóB6"Á'2Çvˆ˜vÊW%˜G&Á6fW%ˆÊEˆ&‚r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«ˆÊWuˆ˜vÊW#ß6V∆V7BÁf«VR«˜&V6ˆ„¶f˜&“ÁVW'ï6V∆V7F˜"ÇwFWáF&VríÁf«VRÁG&ñ“Çó“ì¶vóB6"Á'2Çvˆ˜vÊW%ˆ76ñvÂ˜f6ÁEˆ6ˆ÷◊VÊóGír«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«ˆÊWuˆ˜vÊW#ß6V∆V7BÁf«VW“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∂˜fW&∆íÁ&V÷˜fRÇì∑Fˆ7BÜˆ∆CÚt˜vÊW'6ÜóG&Á6fW'&VBÊBf˜&÷W"˜vÊW"&ÊÊVB‚s¢tÊWr˜vÊW"76ñvÊVB‚rì∂vóB˜V‰6ˆ÷◊VÊóGíÜ6ñBì∑÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íì∂'F‚ÊFó6&∆VC÷f«6S∑◊”∂Fˆ7V÷VÁBÊ&ˆGíÊVÊD6Üñ∆BÜ˜fW&∆íì∑”∞¢–¢–¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"÷&Â“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á6WD÷V÷&W$&ÊÊVBÜ"ÊFF6WBÊ÷V÷&W$&‚∆"ÊFF6WBÊ&ÊÊVB”“wG'VRrííì∑bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"◊v&ÊñÊu“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∂6ˆÁ7B&V6ˆ„÷vóBvó&VDFñ∆ˆrÇtVÁFW"FÜR&V6ˆ‚f˜"FÜó2÷V÷&W"v&ÊñÊs¢r«∂ñÁWCßG'VR∆FÊvW#¶f«6W“ì∂ñbá&V6ˆ„ÚÁG&ñ“ÇíóG'ó∂vóBó77VT÷V÷&W%v&ÊñÊrÜ"ÊFF6WBÊ÷V÷&W%v&ÊñÊr«&V6ˆ‚ÁG&ñ“Çíó÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíó◊“íì∞¢BÇv6ˆ÷◊VÊóGî÷V÷&W%&W˜'G2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰÷V÷&W%&ˆfñ∆U&W˜'G2Ü2íì∞¢BÇv6ˆ÷◊VÊóGï6∆˜t÷ˆFRrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGï6∆˜t÷ˆFRÜ2íì∞¢BÇv˜V‰6ˆ÷◊VÊóGïF˜ñ72rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî6FVv˜&ñW2Ü2¬wF˜ñ2ríì∞¢BÇv˜V‰6ˆ÷◊VÊóGïvñ∂î6F∆ˆrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGïvñ∂î6F∆ˆrÜ2íì∞¢BÇv÷ÊvT6ˆ÷◊VÊóGî7W&F˜'2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî7W&F˜'2Ü2íì∞¢BÇv÷ÊvT6ˆ÷◊VÊóGîñFVÁFóGírìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGîñFVÁFóGíÜ2íì∞¢BÇv÷ÊvT6ˆ÷◊VÊóGî÷ˆGV∆W2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷ˆGV∆W2Ü2íì∞¢BÇv6ˆ÷◊VÊóGï7Ffe7FFó7Fñ72rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGï7Ffe7FFó7Fñ72Ü2íì∞¢BÇv6ˆ÷◊VÊóGî÷V÷&W$7FófóGírìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W$7FófóGíÜ2íì∞¢BÇv6ˆ÷◊VÊóGî˜vÊW'6ÜóÜÊFˆfbrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî˜vÊW'6ÜóÜÊFˆfbÜ2íì∞¢BÇv÷ÊvT6ˆ÷◊VÊóGï7FfdñÁfóFW2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2Çw7Ffb÷∆ó7Br∆2íì∞¢BÇv÷ÊvT6ˆ÷◊VÊóGîñÁfóFT6ˆFW2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2Çv6ˆFR÷∆ó7Br∆2íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊&W˜'B◊67&VVÁ6Ü˜E“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁfˆñBfñWu&W˜'E67&VVÁ6Ü˜BÜ'WGFˆ‚¬w&W˜'G2rííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊&W˜'B◊&W6ˆ«fU“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á&W6ˆ«fT6ˆ÷◊VÊóGï&W˜'BÜ"ÊFF6WBÁ&W˜'E&W6ˆ«fRííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊&W˜'B◊&V÷˜fU“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á&V÷˜fU&W˜'FVE˜7BÜ"ÊFF6WBÁ&W˜'E&V÷˜fR∆"ÊFF6WBÁ&W˜'E˜7Bííì∞¢BÇv6ˆ÷◊VÊóGîÜñFFVÂ˜7G2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰ÜñFFV‰6ˆ÷◊VÊóGï˜7G2Ü2íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷'&ˆF67B÷6ˆ÷◊VÊóGí◊˜7E“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢ñbÇBÇv6ˆ÷◊VÊóGî'&ˆF67DFñ∆ˆrríó&WGW&„∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷'WGFˆ‚ÊFF6WBÊ'&ˆF67D6ˆ÷◊VÊóGï˜7Bì∞¢ñbÇ˜7Bó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt'&ˆF67BÊÊ˜VÊ6V÷VÁBr¿¢s«Â6VÊB‚ñ‚÷Ê˜Fñfñ6Fñˆ‚∆ñÊ∂ñÊrFÚ«7G&ˆÊs‚r∂W66TÖD‘¬á˜7BÁFóF∆W«¬wFÜó2˜7Brí≤s¬˜7G&ˆÊs‚f˜"V∆ñvñ&∆R6ˆ÷◊VÊóGí÷V÷&W'3Û¬˜‚r∞¢s∆f˜&”„«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊB'&ˆF67C¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢Fñ∆ˆrÊñC“v6ˆ÷◊VÊóGî'&ˆF67DFñ∆ˆrs∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí«6VÊC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rí«7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbá6VÊBÊFó6&∆VBó&WGW&„∞¢6VÊBÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv'&ˆF67Eˆ6ˆ÷◊VÊóGï˜˜7Br«∑ˆ6ˆ÷◊VÊóGïˆñC¶2ÊñB«˜˜7EˆñCß˜7BÊñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢Fˆ7BÇt'&ˆF67B6VÁBFÚr¥ÁV÷&W"ÜFFí≤rr≤ÑÁV÷&W"ÜFFì”””Úv÷V÷&W"‚s¢v÷V÷&W'2‚ríì∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∑6VÊBÊFó6&∆VC÷f«6S∑–¢”∞¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷ÜñFR÷6ˆ÷◊VÊóGí◊˜7E“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbÜ'WGFˆ‚ÊFó6&∆VBí&WGW&„∞¢'WGFˆ‚ÊFó6&∆VB“G'VS∞¢G'ó∂vóB6ÜÊvT6ˆ÷◊VÊóGï˜7Efó6ñ&ñ∆óGíÜ2∆'WGFˆ‚ÊFF6WBÊÜñFT6ˆ÷◊VÊóGï˜7B¬vÜñFRrì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VB“f«6S∑–¢“íì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷ˆFW&FR◊&V÷˜fR◊˜7E“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê÷ˆFW&FU&V÷˜fU˜7BÜ"ÊFF6WBÊ÷ˆFW&FU&V÷˜fU˜7Bííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷&˜fR◊&WVW7E“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á&WfñWt¶ˆñÂ&WVW7BÜ"ÊFF6WBÊ&˜fU&WVW7B¬v&˜fVBrííì∞¢bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷FV6∆ñÊR◊&WVW7E“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á&WfñWt¶ˆñÂ&WVW7BÜ"ÊFF6WBÊFV6∆ñÊU&WVW7B¬vFV6∆ñÊVBrííì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî˜vÊW'6ÜóÜÊFˆfbÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7B˜vÊW$ñB“7FFRÁW6W#ÚÊñC∞¢ñbÇ˜vÊW$ñB«¬6ˆ÷◊VÊóGíÊ˜vÊW%ˆñB”“˜vÊW$ñB«¬7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”“6ˆ÷◊VÊóGíÊñBí&WGW&„∞¢6ˆÁ7B6ÊFñFFW2“á7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2«¬µ“íÊfñ«FW"Ü÷V÷&W"”‡¢≤v÷V÷&W"r¬v÷ˆBu“ÊñÊ6«VFW2Ü÷V÷&W"Á&ˆ∆Ríbb÷V÷&W"ÁW6W%ˆñB”“˜vÊW$ñBbb÷V÷&W"Ê&ÊÊVBì∞¢6ˆÁ7BFñ∆ˆr“˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇuG&Á6fW"6ˆ÷◊VÊóGí˜vÊW'6Üór¬6ÊFñFFW2Ê∆VÊwFÇÚ ¢«Âñ˜^(	ñ∆¬&V6ˆ÷R&VwV∆"÷V÷&W"‚FÜRW'6ˆ‚ñ˜R6V∆V7Bvñ∆¬&V6VófR˜vÊW"W&÷ó76ñˆÁ2ñ÷÷VFñFV«í„¬˜‡¢∆f˜&”‡¢∆∆&V¬6∆73“&fñV∆B#‰ÊWr˜vÊW#«6V∆V7BÊ÷S“&˜vÊW""&WVó&VC‡¢∆˜Fñˆ‚f«VS“""6V∆V7FVBFó6&∆VC‰6Üˆ˜6R÷V÷&W#¬ˆ˜Fñˆ„‡¢G∂6ÊFñFFW2Ê÷Ü÷V÷&W"”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí≤r#‚r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrró–¢¬˜6V∆V7C„¬ˆ∆&V√‡¢«&ˆ∆S“'7FGW2#„¬˜‡¢∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#ÂG&Á6fW"˜vÊW'6Üó¬ˆ'WGFˆ„‡¢¬ˆf˜&”Ê¢s«‰ÊÚV∆ñvñ&∆R÷V÷&W'2&Rfñ∆&∆R„¬˜‚rì∞¢6ˆÁ7Bf˜&““Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢ñbÇf˜&“í&WGW&„∞¢6ˆÁ7B'WGFˆ‚“f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW2“f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢f˜&“ÊˆÁ7V&÷óB“7ñÊ2WfVÁB”‚∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VB«¬7FFRÁW6W#ÚÊñB”“˜vÊW$ñB«¬7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”“6ˆ÷◊VÊóGíÊñBí&WGW&„∞¢'WGFˆ‚ÊFó6&∆VB“G'VS∞¢G'í∞¢6ˆÁ7B∂W'&˜'““vóB6"Á'2ÇvÜÊFˆfeˆ6ˆ÷◊VÊóGïˆ˜vÊW'6Üór¬∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB¬ˆÊWuˆ˜vÊW#¶f˜&“ÊV∆V÷VÁG2Ê˜vÊW"Áf«VP¢“ì∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢“6F6ÇÜW'&˜"í∞¢7FGW2ÁFWáD6ˆÁFVÁB“W'&˜%FWáBÜW'&˜"ì∞¢'WGFˆ‚ÊFó6&∆VB“f«6S∞¢&WGW&„∞¢–¢ñbÜFñ∆ˆrÊ˜V‚íFñ∆ˆrÊ6∆˜6RÇì∞¢ñbá7FFRÁW6W#ÚÊñB”“˜vÊW$ñB«¬7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”“6ˆ÷◊VÊóGíÊñBí&WGW&„∞¢7FFRÊ÷ÊvW$˜V‚“f«6S∞¢Fˆ7BÇt6ˆ÷◊VÊóGí˜vÊW'6ÜóG&Á6fW'&VB‚rì∞¢vóB˜V‰6ˆ÷◊VÊóGíÜ6ˆ÷◊VÊóGíÊñBì∞¢”∞ß–†¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî÷V÷&W$7FófóGíÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñB«¬7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”÷6ˆ÷◊VÊóGíÊñBó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt÷V÷&W"7FófóGír∆ ¢∆∆&V¬6∆73“&fñV∆B#‰7FófóGíW&ñˆC«6V∆V7BFF÷7FófóGí÷Fó3‡¢∆˜Fñˆ‚f«VS“#r#‰∆7BrFó3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#3#‰∆7B3Fó3¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢«&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷7FófóGí÷∆ó7C„¬ˆFóc‡¢∆Fób6∆73“&6&B÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷7FófóGí◊&WbÜñFFV„Â&Wfñ˜W3¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷7FófóGí÷ÊWáBÜñFFV„‰ÊWáC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷7FófóGí◊&WG'íÜñFFV„Â&WG'ì¬ˆ'WGFˆ„‡¢¬ˆFócÊì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7FófóGí÷∆ó7E“rì∞¢6ˆÁ7BFó3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7FófóGí÷Fó5“rì∞¢6ˆÁ7B&Wc÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7FófóGí◊&We“rì∞¢6ˆÁ7BÊWáC÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7FófóGí÷ÊWáE“rì∞¢6ˆÁ7B&WG'ì÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷7FófóGí◊&WG'ï“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñC∞¢∆WBvS”∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢Fó2ÊFó6&∆VC◊G'VS∞¢&WbÊÜñFFV„÷ÊWáBÊÜñFFV„◊&WG'íÊÜñFFV„◊G'VS∞¢∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr÷V÷&W"7FófóGû(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGïˆ÷V÷&W%ˆ7FófóGír«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«ˆFó3§ÁV÷&W"ÜFó2Áf«VRí«˜vSßvP¢“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢7FGW2ÁFWáD6ˆÁFVÁC÷FFÊ∆VÊwFÉÚuvRr≤ávR≥ì¢tÊÚ÷V÷&W'2ˆ‚FÜó2vR‚s∞¢ÊWáBÊÜñFFV„÷FFÊ∆VÊwFÉ√”#∞¢∆ó7BÊñÊÊW$ÖD‘√÷FFÁ6∆ñ6RÉ√#íÊ÷Ü÷V÷&W#”Ê∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc‡¢«7G&ˆÊs‚G∂W66TÖD‘¬Ü÷V÷&W"ÊÊ÷W«¬utï$TB÷V÷&W"ró”¬˜7G&ˆÊs‡¢«6∆73“&ÜñÁB#‰¶ˆñÊVBG∂W66TÖD‘¬ÜÊWrFFRÜ÷V÷&W"Ê¶ˆñÊVBíÁFÙ∆ˆ6∆TFFU7G&ñÊrÇíó”¬˜‡¢«‚G¥ÁV÷&W"Ü÷V÷&W"Á˜7G2íÁFÙ∆ˆ6∆U7G&ñÊrÇó“˜7G2+rG¥ÁV÷&W"Ü÷V÷&W"Ê6ˆ÷÷VÁG2íÁFÙ∆ˆ6∆U7G&ñÊrÇó“˜7B6ˆ÷÷VÁG2+rG¥ÁV÷&W"Ü÷V÷&W"Ê6ÜV6∂ñÁ2íÁFÙ∆ˆ6∆U7G&ñÊrÇó“6ÜV6≤÷ñÁ3¬˜‡¢¬ˆFóc„¬ˆ'Fñ6∆SÊíÊ¶ˆñ‚Çrrì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ7W'&VÁBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WG'íÊÜñFFV„÷f«6S∑–¢÷fñÊ∆«ó∞¢ñbÜ7W'&VÁBÇíó∑&WbÊÜñFFV„◊vS”””∂Fó2ÊFó6&∆VC÷f«6S∑–¢–¢–¢Fó2ÊˆÊ6ÜÊvS“Çì”Á∑vS”∑fˆñB∆ˆBÇì∑”∞¢&WbÊˆÊ6∆ñ6≥“Çì”Á∑vR“”∑fˆñB∆ˆBÇì∑”∞¢ÊWáBÊˆÊ6∆ñ6≥“Çì”Á∑vR≤≥∑fˆñB∆ˆBÇì∑”∞¢&WG'íÊˆÊ6∆ñ6≥“Çì”ÁfˆñB∆ˆBÇì∞¢fˆñB∆ˆBÇì∞ß–†¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGï7Ffe7FFó7Fñ72Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7BW6W$ñB“7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñB«¬7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”“6ˆ÷◊VÊóGíÊñBí&WGW&„∞¢6ˆÁ7BFñ∆ˆr“˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt6ˆ÷◊VÊóGí7FFó7Fñ72r¬ ¢«6∆73“&ÜñÁB#‚G∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊÊ÷R«¬t6ˆ÷◊VÊóGíró”¬˜‡¢«&ˆ∆S“'7FGW2#„¬˜‡¢∆F¬FF÷6ˆ÷◊VÊóGí◊7FG2ÜñFFV„„¬ˆF√‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF◊&WG'í◊7FG2ÜñFFV„Â&WG'ì¬ˆ'WGFˆ„Êì∞¢6ˆÁ7B7FGW2“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B7FG2“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊7FG5“rì∞¢6ˆÁ7B&WG'í“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&WG'í◊7FG5“rì∞¢6ˆÁ7Bó47W'&VÁB“Çí”‚Fñ∆ˆrÊ˜V‚bb7FFRÁW6W#ÚÊñB””“W6W$ñBbb7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB””“6ˆ÷◊VÊóGíÊñC∞¢6ˆÁ7B÷WG&ñ72“∞¢≤v÷V÷&W'2r¬t7W'&VÁB÷V÷&W'2u“¿¢≤w&V6VÁD¶ˆñÁ2r¬t7W'&VÁB÷V÷&W'2vÜÚ¶ˆñÊVBñ‚FÜR∆7BrFó2u“¿¢≤w&V6VÁE˜7G2r¬u˜7G2V&∆ó6ÜVBñ‚FÜR∆7BrFó2u“¿¢≤w&V6VÁDWFÜ˜'2r¬uVÊóVRWFÜ˜'2ñ‚FÜR∆7BrFó2u–¢”∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢ñbÇó47W'&VÁBÇíí&WGW&„∞¢&WG'íÊÜñFFV‚“G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁB“t∆ˆFñÊr7FFó7Fñ7>(
bs∞¢G'í∞¢6ˆÁ7B∂FF∆W'&˜'““vóB6"Á'2Çv6ˆ÷◊VÊóGï˜7Ffe˜7FFó7Fñ72r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñG“ì∞¢ñbÇó47W'&VÁBÇíí&WGW&„∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢7FG2ÊñÊÊW$ÖD‘¬“÷WG&ñ72Ê÷ÇÖ∂∂Wí∆∆&V≈“í”‚s∆GC‚r∂∆&V¬≤s¬ˆGC„∆FC‚r¥ÁV÷&W"ÜFF∂∂Wï“íÁFÙ∆ˆ6∆U7G&ñÊrÇí≤s¬ˆFC‚ríÊ¶ˆñ‚Çrrì∞¢7FG2ÊÜñFFV‚“f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁB“rs∞¢“6F6ÇÜW'&˜"í∞¢ñbÇó47W'&VÁBÇíí&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁB“W'&˜%FWáBÜW'&˜"ì∞¢&WG'íÊÜñFFV‚“f«6S∞¢–¢–¢&WG'íÊˆÊ6∆ñ6≤“Çí”‚fˆñB∆ˆBÇì∞¢fˆñB∆ˆBÇì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚∆ˆD÷ˆFW&Fñˆ‰FFÜ6ˆ÷◊VÊóGîñB∆ó47W'&VÁC“Çì”Á7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBó∞¢6ˆÁ7B∂FF¶÷V÷&W'2∆W'&˜#¶÷V÷&W$W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ÷V÷&W'2ríÁ6V∆V7BÇwW6W%ˆñB«&ˆ∆R∆&ÊÊVB∆&ÊÊVE˜VÁFñ¬«&ˆfñ∆W2áW6W&Ê÷R∆fF%˜W&¬íríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊ˜&FW"Çv¶ˆñÊVEˆBr«∂66VÊFñÊsßG'VW“ì∞¢ñbÜ÷V÷&W$W'&˜"óFá&˜r÷V÷&W$W'&˜#∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'3“Ü÷V÷&W'7«≈µ“íÊ÷Ü””‚á∑W6W%ˆñC¶“ÁW6W%ˆñB«&ˆ∆S¶“Á&ˆ∆R∆&ÊÊVC¢“Ê&ÊÊVBbbÇ“Ê&ÊÊVE˜VÁFñ««∆ÊWrFFRÜ“Ê&ÊÊVE˜VÁFñ¬ìÊÊWrFFRÇíí∆&ÊÊVE˜VÁFñ√¶“Ê&ÊÊVE˜VÁFñ¬«W6W&Ê÷S¶“Á&ˆfñ∆W3ÚÁW6W&Ê÷W«¬utï$TB÷V÷&W"r∆fF%˜W&√¶“Á&ˆfñ∆W3ÚÊfF%˜W&««∆ÁV∆«“íì∂6ˆÁ7B∑v&ÊñÊw2∆7FñˆÁ5”÷vóB&ˆ÷ó6RÊ∆¬Ö∑6"Êg&ˆ“Çv÷ˆFW&FñˆÂ˜v&ÊñÊw2ríÁ6V∆V7BÇvñB«W6W%ˆñB«&V6ˆ‚∆7&VFVEˆBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉ3í«6"Êg&ˆ“Çv÷ˆFW&FñˆÂˆ7FñˆÁ2ríÁ6V∆V7BÇvñB∆7F˜%ˆñB«F&vWE˜W6W%ˆñB∆7Fñˆ‚∆FWFñ«2∆7&VFVEˆBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉCï“ì∂ñbáv&ÊñÊw2ÊW'&˜"óFá&˜rv&ÊñÊw2ÊW'&˜#∂ñbÜ7FñˆÁ2ÊW'&˜"óFá&˜r7FñˆÁ2ÊW'&˜#∂ñbÇó47W'&VÁBÇíó&WGW&„∑7FFRÊ÷ˆFW&FñˆÂv&ÊñÊw3◊v&ÊñÊw2ÊFF«≈µ”∑7FFRÊ÷ˆFW&Fñˆ‰7FñˆÁ3÷7FñˆÁ2ÊFF«≈µ”∞¢6ˆÁ7B∂FF¶&Á2∆W'&˜#¶&‰W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ&Á2ríÁ6V∆V7BÇwW6W%ˆñB∆f˜&÷W%˜&ˆ∆R∆Wáó&W5ˆB«&ˆfñ∆W26ˆ÷◊VÊóGïˆ&Á5˜W6W%ˆñEˆf∂WíáW6W&Ê÷Rírê¢ÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊ˜"ÇvWáó&W5ˆBÊó2ÊÁV∆¬∆Wáó&W5ˆBÊwB‚r∂ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇíì∞¢ñbÜ&‰W'&˜"óFá&˜r&‰W'&˜#∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÊ÷ˆFW&Fñˆ‰&Á3÷&Á7«≈µ”∞¢6ˆÁ7B˜7DñG3“á7FFRÁ˜7G7«≈µ“íÊ÷á”ÁÊñBì∞¢ñbÇ˜7DñG2Ê∆VÊwFÇó∑7FFRÊ÷ˆFW&FñˆÂ&W˜'G3’µ”∑&WGW&„∑–¢6ˆÁ7B∂FFß&W˜'G2∆W'&˜#ß&W˜'DW'&˜'”÷vóB6"Êg&ˆ“Çw&W˜'G2ríÁ6V∆V7BÇvñB«F&vWEˆñB«&V6ˆ‚«7FGW2∆7&VFVEˆB∆Ü5˜67&VVÁ6Ü˜BríÊWÇwF&vWE˜GóRr¬w˜7BríÊWÇw7FGW2r¬v˜V‚ríÊñ‚ÇwF&vWEˆñBr«˜7DñG2Ê÷Ö7G&ñÊríì∞¢ñbá&W˜'DW'&˜"óFá&˜r&W˜'DW'&˜#∞¢ñbÜó47W'&VÁBÇíó7FFRÊ÷ˆFW&FñˆÂ&W˜'G3◊&W˜'G7«≈µ”∞ß–¶7ñÊ2gVÊ7Fñˆ‚∆ˆt÷ˆFW&Fñˆ‰7Fñˆ‚Ü7Fñˆ‚«F&vWEW6W$ñC÷ÁV∆¬∆FWFñ«3“rró∂6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv÷ˆFW&FñˆÂˆ7FñˆÁ2ríÊñÁ6W'Bá∂6ˆ÷◊VÊóGïˆñCß7FFRÊ7FófT6ˆ÷◊VÊóGíÊñB∆7F˜%ˆñCß7FFRÁW6W"ÊñB«F&vWE˜W6W%ˆñCßF&vWEW6W$ñB∆7Fñˆ‚∆FWFñ«7“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑÷7ñÊ2gVÊ7Fñˆ‚ó77VT÷V÷&W%v&ÊñÊráW6W$ñB«&V6ˆ‚ó∂6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv÷ˆFW&FñˆÂ˜v&ÊñÊw2ríÊñÁ6W'Bá∂6ˆ÷◊VÊóGïˆñCß7FFRÊ7FófT6ˆ÷◊VÊóGíÊñB«W6W%ˆñCßW6W$ñB∆÷ˆFW&F˜%ˆñCß7FFRÁW6W"ÊñB«&V6ˆÁ“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∂vóB∆ˆt÷ˆFW&Fñˆ‰7Fñˆ‚Çvó77VU˜v&ÊñÊrr«W6W$ñB«&V6ˆ‚ì∑Fˆ7BÇuv&ÊñÊró77VVB‚rì∂vóB˜V‰6ˆ÷◊VÊóGíá7FFRÊ7FófT6ˆ÷◊VÊóGíÊñBì∑÷7ñÊ2gVÊ7Fñˆ‚6WD÷V÷&W%&ˆ∆RáW6W$ñB«&ˆ∆Ró∞¢6ˆÁ7B6ñC◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC∞¢6ˆÁ7B'WGFˆ„‘'&íÊg&ˆ“ÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"◊&ˆ∆U“rííÊfñÊBÜ#”Ê"ÊFF6WBÊ÷V÷&W%&ˆ∆S””◊W6W$ñBì∞¢ñbÜ'WGFˆ‚ñ'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ÷V÷&W'2ríÁWFFRá∑&ˆ∆W“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÁ6V∆V7BÇwW6W%ˆñB«&ˆ∆RríÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇFF«∆FFÁ&ˆ∆R”◊&ˆ∆RóFá&˜rÊWrW'&˜"Çt÷ˆFW&F˜"6ÜÊvRv2Ê˜B6fVB‚6ÜV6≤ñ˜W"6ˆ÷◊VÊóGíW&÷ó76ñˆÁ2‚rì∞¢6ˆÁ7B÷V÷&W#◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2ÊfñÊBÜ””Ê“ÁW6W%ˆñC””◊W6W$ñBì∞¢ñbÜ÷V÷&W"ñ÷V÷&W"Á&ˆ∆S÷FFÁ&ˆ∆S∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"◊&ˆ∆U“ríÊf˜$V6ÇÜ#”Á∞¢ñbÜ"ÊFF6WBÊ÷V÷&W%&ˆ∆R”◊W6W$ñBó&WGW&„∞¢"ÊFF6WBÊÊWáE&ˆ∆S◊&ˆ∆S””“v÷ˆBsÚv÷V÷&W"s¢v÷ˆBs∞¢"ÁFWáD6ˆÁFVÁC◊&ˆ∆S””“v÷ˆBsÚu&V÷˜fR∆VFW"s¢t÷∂R∆VFW"s∞¢“ì∞¢G'ó∂vóB∆ˆt÷ˆFW&Fñˆ‰7Fñˆ‚á&ˆ∆S””“v÷ˆBsÚw&ˆ÷˜FUˆ÷ˆFW&F˜"s¢w&V÷˜fUˆ÷ˆFW&F˜"r«W6W$ñB¬u&ˆ∆R6ÜÊvVBFÚr∑&ˆ∆Rì∑÷6F6ÇÜ∆ˆtW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt÷ˆFW&F˜"6ÜÊvR6fVC≤VFóB∆ˆrfñ∆VBr∆∆ˆtW'&˜"ì∑–¢Fˆ7Bá&ˆ∆S””“v÷ˆBsÚt÷ˆFW&F˜"FFVB‚s¢t÷ˆFW&F˜"&ˆ∆R&V÷˜fVB‚rì∞¢vóB˜V‰6ˆ÷◊VÊóGíÜ6ñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–¢fñÊ∆«ó∂ñbÜ'WGFˆ„ÚÊó46ˆÊÊV7FVBñ'WGFˆ‚ÊFó6&∆VC÷f«6S∑–ß–¶7ñÊ2gVÊ7Fñˆ‚6WD÷V÷&W$&ÊÊVBáW6W$ñB∆&ÊÊVBó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢ñbÇ6ˆ÷◊VÊóGíó&WGW&„∞¢∆WBVÁFñ√÷ÁV∆√∞¢ñbÜ&ÊÊVBó∞¢6ˆÁ7B6Üˆñ6S÷vóBvó&VDFñ∆ˆrÇt&‚GW&Fñˆ‚ñ‚Ü˜W'2‚VÁFW"f˜"W&÷ÊVÁB&‚‚r«∂ñÁWCßG'VR∆FVfV«Ef«VS¢s#Br∆FÊvW#¶f«6W“ì∞¢ñbÜ6Üˆñ6S””÷ÁV∆¬ó&WGW&„∞¢6ˆÁ7BÜ˜W'3‘ÁV÷&W"Ü6Üˆñ6Rì∞¢ñbÇ6Üˆñ6RÁG&ñ“Çó«¬ÁV÷&W"Êó4fñÊóFRÜÜ˜W'2ó«∆Ü˜W'3√«∆Ü˜W'3„Éscó∑Fˆ7BÇtVÁFW"FÚÉscÜ˜W'2‚rì∑&WGW&„∑–¢ñbÜÜ˜W'3„óVÁFñ√÷ÊWrFFRÑFFRÊÊ˜rÇí∂Ü˜W'2£3cíÁFÙï4ı7G&ñÊrÇì∞¢–¢6ˆÁ7B&V6ˆ„÷vóBvó&VDFñ∆ˆrÜ&ÊÊVCÚu&V6ˆ‚f˜"FÜR&‚s¢u&V6ˆ‚f˜"∆ñgFñÊrFÜR&‚r«∞¢ñÁWCßG'VR∆◊V«Fñ∆ñÊSßG'VR∆÷Ñ∆VÊwFÉ£S∆FÊvW#¶&ÊÊV@¢“ì∞¢ñbá&V6ˆ„””÷ÁV∆«««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGíó&WGW&„∞¢ñbÇ&V6ˆ‚ÁG&ñ“Çíó∑Fˆ7BÇtVÁFW"&V6ˆ‚FÚ&V6˜&BFÜó27Fñˆ‚‚rì∑&WGW&„∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ6ˆ÷◊VÊóGïˆ÷V÷&W%ˆ&‚r«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜W6W%ˆñCßW6W$ñB«ˆ&ÊÊVC¶&ÊÊVB«ˆ&ÊÊVE˜VÁFñ√ßVÁFñ¬«˜&V6ˆ„ß&V6ˆ‚ÁG&ñ“Çê¢“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fˆ7BÜ&ÊÊVCÚt÷V÷&W"&ÊÊVB‚s¢t÷V÷&W"VÊ&ÊÊVB‚rì∞¢6ˆÁ7Bó47W'&VÁC“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbg7FFRÊ÷ÊvW$˜V„∞¢ñbÜó47W'&VÁBÇíó∞¢7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'3◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2Êfñ«FW"ÜóFV””ÊóFV“ÁW6W%ˆñB”◊W6W$ñBì∞¢ñbÇ&ÊÊVBó7FFRÊ÷ˆFW&Fñˆ‰&Á3“á7FFRÊ÷ˆFW&Fñˆ‰&Á7«≈µ“íÊfñ«FW"ÜóFV””ÊóFV“ÁW6W%ˆñB”◊W6W$ñBì∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢vóB∆ˆD÷ˆFW&Fñˆ‰FFÜ6ˆ÷◊VÊóGíÊñB∆ó47W'&VÁBíÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚Çt÷ˆFW&Fñˆ‚Üó7F˜'í&Vg&W6Çfñ∆VBr∆W'&˜"íì∞¢ñbÜó47W'&VÁBÇíó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚&W6ˆ«fT6ˆ÷◊VÊóGï&W˜'Bá&W˜'DñBó∞¢G'ó∂6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çw&W˜'G2ríÁWFFRá∑7FGW3¢w&W6ˆ«fVBw“íÊWÇvñBr«&W˜'DñBì∂ñbÜW'&˜"óFá&˜rW'&˜#∂vóB∆ˆt÷ˆFW&Fñˆ‰7Fñˆ‚Çw&W6ˆ«fU˜&W˜'Br∆ÁV∆¬¬u&W˜'Br∑&W˜'DñB≤r&W6ˆ«fVBrì∑Fˆ7BÇu&W˜'B&W6ˆ«fVB‚rì∂vóB˜V‰6ˆ÷◊VÊóGíá7FFRÊ7FófT6ˆ÷◊VÊóGíÊñBì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚&V÷˜fU&W˜'FVE˜7Bá&W˜'DñB«˜7DñBó∞¢vóB÷ˆFW&FU&V÷˜fU˜7Bá˜7DñB«&W˜'DñBì∞ß–¶7ñÊ2gVÊ7Fñˆ‚6ÜÊvT6ˆ÷◊VÊóGï˜7Efó6ñ&ñ∆óGíÜ6ˆ÷◊VÊóGí¬˜7DñB¬7Fñˆ‚ó∞¢6ˆÁ7Bó47W'&VÁB“Çí”‚7FFRÁvR””“v6ˆ÷◊VÊóGírbb7FFRÊ7FófT6ˆ÷◊VÊóGí””“6ˆ÷◊VÊóGì∞¢6ˆÁ7BÜñFñÊr“7Fñˆ‚””“vÜñFRs∞¢6ˆÁ7B&V6ˆ‚“vóBvó&VDFñ∆ˆrÜÜñFñÊrÚu&V6ˆ‚f˜"ÜñFñÊrFÜó2˜7Br¢u&V6ˆ‚f˜"&W7F˜&ñÊrFÜó2˜7Br¬∞¢ñÁWCßG'VR¬◊V«Fñ∆ñÊSßG'VR¬÷Ñ∆VÊwFÉ£S¬FÊvW#¶ÜñFñÊp¢“ì∞¢ñbá&V6ˆ‚””“ÁV∆¬«¬ó47W'&VÁBÇíí&WGW&‚f«6S∞¢ñbÇ&V6ˆ‚ÁG&ñ“Çíó∑Fˆ7BÇtVÁFW"÷ˆFW&Fñˆ‚&V6ˆ‚‚rì∑&WGW&‚f«6S∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'““vóB6"Á'2Çv6ˆ÷◊VÊóGï˜˜7E˜fó6ñ&ñ∆óGír¬∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB¬ˆ7Fñˆ„¶7Fñˆ‚¬˜˜7EˆñCß˜7DñB¬˜&V6ˆ„ß&V6ˆ‚ÁG&ñ“Çê¢“ì∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑&WGW&‚f«6S∑–¢Fˆ7BÜÜñFñÊrÚu˜7BÜñFFV‚‚r¢u˜7B&W7F˜&VB‚rì∞¢ñbÜó47W'&VÁBÇíó∞¢ñbÜÜñFñÊrí7FFRÁ˜7G2“7FFRÁ˜7G2Êfñ«FW"á˜7B”‚7G&ñÊrá˜7BÊñBí”“˜7DñBì∞¢G'ó∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2Çì∞¢ñbÜó47W'&VÁBÇíbb7FFRÊ÷ÊvW$˜V‚ívóB∆ˆD÷ˆFW&Fñˆ‰FFÜ6ˆ÷◊VÊóGíÊñB∆ó47W'&VÁBì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÇuFÜR6ÜÊvRv26fVB‚r≤W'&˜%FWáBÜW'&˜"íì∑–¢ñbÜó47W'&VÁBÇíbb7FFRÊ÷ÊvW$˜V‚í&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢&WGW&‚G'VS∞ß–†¶gVÊ7Fñˆ‚˜V‰ÜñFFV‰6ˆ÷◊VÊóGï˜7G2Ü6ˆ÷◊VÊóGíó∞¢6ˆÁ7BW6W$ñB“7FFRÁW6W#ÚÊñC∞¢6ˆÁ7BFñ∆ˆr“˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇtÜñFFV‚6ˆ÷◊VÊóGí˜7G2r¬s«&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷ÜñFFV‚◊˜7G3„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF◊&WG'í÷ÜñFFV‚ÜñFFV„Â&WG'ì¬ˆ'WGFˆ„‚rì∞¢6ˆÁ7B7FGW2“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B∆ó7B“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷ÜñFFV‚◊˜7G5“rì∞¢6ˆÁ7B&WG'í“Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&WG'í÷ÜñFFVÂ“rì∞¢6ˆÁ7B7W'&VÁB“Çí”‚Fñ∆ˆrÊ˜V‚bb7FFRÁW6W#ÚÊñB””“W6W$ñBbb7FFRÊ7FófT6ˆ÷◊VÊóGí””“6ˆ÷◊VÊóGì∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢ñbÇ7W'&VÁBÇíí&WGW&„∞¢&WG'íÊÜñFFV‚“G'VS∞¢∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∞¢7FGW2ÁFWáD6ˆÁFVÁB“t∆ˆFñÊrÜñFFV‚˜7G>(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'““vóB6"Á'2Çv6ˆ÷◊VÊóGï˜˜7E˜fó6ñ&ñ∆óGír«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«ˆ7Fñˆ„¢v∆ó7Bw“ì∞¢ñbÇ7W'&VÁBÇíí&WGW&„∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢7FGW2ÁFWáD6ˆÁFVÁB“FFÊ∆VÊwFÇÚrr¢tÊÚÜñFFV‚˜7G2‚s∞¢∆ó7BÊñÊÊW$ÖD‘¬“FFÊ÷á˜7B”‚∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„«7G&ˆÊs‚G∂W66TÖD‘¬á˜7BÁFóF∆R«¬u˜7Bró”¬˜7G&ˆÊs‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&W7F˜&R÷6ˆ÷◊VÊóGí◊˜7C“"G∂W66TÖD‘¬á˜7BÊñBó“#Â&W7F˜&R˜7C¬ˆ'WGFˆ„„¬ˆ'Fñ6∆SÊíÊ¶ˆñ‚Çrrì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÇ7W'&VÁBÇíí&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁB“W'&˜%FWáBÜW'&˜"ì∞¢&WG'íÊÜñFFV‚“f«6S∞¢–¢–¢&WG'íÊˆÊ6∆ñ6≤“Çí”‚fˆñB∆ˆBÇì∞¢∆ó7BÊˆÊ6∆ñ6≤“7ñÊ2WfVÁB”‚∞¢6ˆÁ7B'WGFˆ‚“WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊&W7F˜&R÷6ˆ÷◊VÊóGí◊˜7E“rì∞¢ñbÇ'WGFˆ‚«¬'WGFˆ‚ÊFó6&∆VB«¬7W'&VÁBÇíí&WGW&„∞¢6ˆÁ7B'WGFˆÁ2“∆ó7BÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚rì∞¢'WGFˆÁ2Êf˜$V6ÇÜ6ˆÁG&ˆ¬”‚6ˆÁG&ˆ¬ÊFó6&∆VB“G'VRì∞¢G'ó∞¢ñbÜvóB6ÜÊvT6ˆ÷◊VÊóGï˜7Efó6ñ&ñ∆óGíÜ6ˆ÷◊VÊóGí∆'WGFˆ‚ÊFF6WBÁ&W7F˜&T6ˆ÷◊VÊóGï˜7B¬w&W7F˜&RríívóB∆ˆBÇì∞¢÷fñÊ∆«ó∞¢'WGFˆÁ2Êf˜$V6ÇÜ6ˆÁG&ˆ¬”‚6ˆÁG&ˆ¬ÊFó6&∆VB“f«6Rì∞¢–¢”∞¢fˆñB∆ˆBÇì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚÷ˆFW&FU&V÷˜fU˜7Bá˜7DñB«&W˜'DñC÷ÁV∆¬ó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢ñbÇ6ˆ÷◊VÊóGó«¬vóBvó&VDFñ∆ˆrÇu&V÷˜fRFÜó2˜7Bg&ˆ“FÜR6ˆ÷◊VÊóGìÚríó&WGW&„∞¢ñbá7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGíó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çv÷ˆFW&FU˜&V÷˜fUˆ6ˆ÷◊VÊóGï˜˜7Br«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜˜7EˆñCß˜7DñB«˜&W˜'EˆñCß&W˜'Dñ@¢“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fˆ7Bá&W˜'DñCÚu˜7B&V÷˜fVBÊB&W˜'B&W6ˆ«fVB‚s¢u˜7B&V÷˜fVB‚rì∞¢6ˆÁ7Bó47W'&VÁC“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢7FFRÁ˜7G3◊7FFRÁ˜7G2Êfñ«FW"á˜7C”Á˜7BÊñB”◊˜7DñBì∞¢7FFRÊ÷ˆFW&FñˆÂ&W˜'G3◊7FFRÊ÷ˆFW&FñˆÂ&W˜'G2Êfñ«FW"á&W˜'C”Á&W˜'BÁF&vWEˆñB”◊˜7DñBì∞¢6ˆÁ7B÷ÊvW$ó4˜V„“Çì”Êó47W'&VÁBÇíbg7FFRÊ÷ÊvW$˜V„∞¢ñbÜ÷ÊvW$ó4˜V‚Çíó∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢vóB∆ˆD÷ˆFW&Fñˆ‰FFÜ6ˆ÷◊VÊóGíÊñB∆÷ÊvW$ó4˜V‚íÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚Çt÷ˆFW&Fñˆ‚∆ˆr&Vg&W6Çfñ∆VBr∆W'&˜"íì∞¢ñbÜ÷ÊvW$ó4˜V‚Çíó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶∆WB6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7C÷ÁV∆√∞¶gVÊ7Fñˆ‚WFFT6ˆ÷◊VÊóGî&6∂w&˜VÊBÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BFÉ÷6ˆ÷◊VÊóGìÚÊó5ˆ&ÊÊVCˆÁV∆√¶6ˆ÷◊VÊóGìÚÊ&6∂w&˜VÊE˜FÉ∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇFá«¬W6W$ñBó∞¢6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7C÷ÁV∆√∞¢Fˆ7V÷VÁBÊ&ˆGíÊ6∆74∆ó7BÁ&V÷˜fRÇwvó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBrì∞¢Fˆ7V÷VÁBÊ&ˆGíÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBrì∞¢&WGW&„∞¢–¢ñbÜ6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7CÚÁFÉ””◊FÇbf6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7BÁW6W$ñC””◊W6W$ñBó&WGW&„∞¢6ˆÁ7B&WVW7C◊∑FÇ«W6W$ñG”∞¢6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7C◊&WVW7C∞¢Fˆ7V÷VÁBÊ&ˆGíÊ6∆74∆ó7BÁ&V÷˜fRÇwvó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBrì∞¢Fˆ7V÷VÁBÊ&ˆGíÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBrì∞¢6"Á7F˜&vRÊg&ˆ“Çv6ˆ÷◊VÊóGí÷&6∂w&˜VÊG2ríÊ7&VFU6ñvÊVEW&¬áFÇ√3cíÁFÜV‚Çá∂FF∆W'&˜'“ì”Á∞¢ñbÜ6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7B”◊&WVW7Bó&WGW&„∞¢ñbÜW'&˜"ó∂6ˆ÷◊VÊóGî&6∂w&˜VÊE&WVW7C÷ÁV∆√∑&WGW&„∑–¢Fˆ7V÷VÁBÊ&ˆGíÁ7Gñ∆RÁ6WE&˜W'GíÇr“◊vó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBr¬wW&¬Çr¥•4Ù‚Á7G&ñÊvñgíÜFFÁ6ñvÊVEW&¬í≤rírì∞¢Fˆ7V÷VÁBÊ&ˆGíÊ6∆74∆ó7BÊFBÇwvó&VB÷6ˆ÷◊VÊóGí÷&6∂w&˜VÊBrì∞¢“ì∞ß–†¶6ˆÁ7B6ˆ÷◊VÊóGî66VÁE&W6WG3’∞¢≤ufñˆ∆WBr¬r6ÉV&SRu“≈≤t7&ñ◊6ˆ‚r¬r6F3Cìf"u“≈≤t÷&W"r¬r6SÜC62u“¿¢≤tV÷W&∆Br¬r36fSÉu“≈≤uFV¬r¬r33f#f3Ru“≈≤u6∆FRr¬r3ÉSìF#ru–•”∞¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîV&Ê6T÷&∑WÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7B6ˆ∆˜#÷6ˆ÷◊VÊóGî66VÁBÜ6ˆ÷◊VÊóGíì∞¢6ˆÁ7Bñ÷vW3’µ≤tñ6ˆ‚r¬vñ6ˆÂ˜W&¬u“≈≤t6˜fW"r¬v6˜fW%˜W&¬u’”∞¢&WGW&‚s∆fñV∆G6WBñC“&÷ÊvW$6ˆ÷◊VÊóGîV&Ê6R"6∆73“&6ˆ÷◊VÊóGí÷V&Ê6R#„∆∆VvVÊC‰6ˆ÷◊VÊóGíV&Ê6S¬ˆ∆VvVÊC‚r∞¢s∆Fób6∆73“&6ˆ÷◊VÊóGí÷V&Ê6R◊&WfñWr"7Gñ∆S“"“◊&WfñWr÷66VÁC¢r∂6ˆ∆˜"≤r#„∆ñ÷rFF÷V&Ê6R÷ñ÷vS“$6˜fW""6∆73“&6ˆ÷◊VÊóGí÷V&Ê6R÷6˜fW""«C“""r≤Ü6ˆ÷◊VÊóGíÊ6˜fW%˜W&√Úw7&3“"r∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊ6˜fW%˜W&¬í≤r"s¢vÜñFFV‚rí≤s‚r∞¢s∆Fóc„∆ñ÷rFF÷V&Ê6R÷ñ÷vS“$ñ6ˆ‚"«C“""r≤Ü6ˆ÷◊VÊóGíÊñ6ˆÂ˜W&√Úw7&3“"r∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊñ6ˆÂ˜W&¬í≤r"s¢vÜñFFV‚rí≤s„«7G&ˆÊs‚r∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊÊ÷W«¬t6ˆ÷◊VÊóGírí≤s¬˜7G&ˆÊs„¬ˆFóc‚r∞¢s«7‚6∆73“&6ˆ÷◊VÊóGí÷V&Ê6R◊&WfñWr◊F"#‰∆FW7C¬˜7„„¬ˆFóc‚r∞¢s∆Fób6∆73“&6ˆ÷◊VÊóGí◊∆WGFR"&ˆ∆S“&w&˜W"&ñ÷∆&V√“$66VÁB&W6WG2#‚r∂6ˆ÷◊VÊóGî66VÁE&W6WG2Ê÷ÇÖ∂Ê÷R«f«VU“ì”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆ÷◊VÊóGí÷66VÁC“"r∑f«VR≤r"&ñ◊&W76VC“"r≤Ü6ˆ∆˜"ÁFÙ∆˜vW$66RÇì””◊f«VRí≤r#„«7‚7Gñ∆S“&&6∂w&˜VÊC¢r∑f«VR≤r"&ñ÷ÜñFFV„“'G'VR#„¬˜7„‚r∂Ê÷R≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚r∞¢s∆∆&V¬6∆73“&fñV∆B÷ÊvW"÷6ˆ∆˜"÷fñV∆B#‰7W7Fˆ“66VÁB6ˆ∆˜#∆ñÁWBñC“&÷ÊvW%FÜV÷T6ˆ∆˜""GóS“&6ˆ∆˜""f«VS“"r∂6ˆ∆˜"≤r#„¬ˆ∆&V√‚r∞¢ñ÷vW2Ê÷ÇÖ∂∆&V¬∆∂Wï“ì”‚s∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGír∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s∆ñÁWBñC“&÷ÊvW"r∂∆&V¬≤tfñ∆R"GóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√‚r∞¢6ˆ÷◊VÊóGî'Gv˜&µ&WfñWt÷&∑WÜ∆&V¬ÁFÙ∆˜vW$66RÇíí≤Ü6ˆ÷◊VÊóGï∂∂Wï”Ús∆∆&V¬6∆73“&÷ÊvW"÷6ÜV6≤#„∆ñÁWBGóS“&6ÜV6∂&˜Ç"ñC“&÷ÊvW%&V÷˜fRr∂∆&V¬≤r#‚&V÷˜fR7W'&VÁBr∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s¬ˆ∆&V√‚s¢rrííÊ¶ˆñ‚Çrrí∞¢s«6∆73“&ÜñÁB#‰•r¬‰r¬vV%¬˜"tîbWFÚ‘"„¬˜‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&ßV◊6ˆ÷◊VÊóGî&6∂w&˜VÊB#‰VFóB&6∂w&˜VÊBñ÷vS¬ˆ'WGFˆ„„¬ˆfñV∆G6WC‚s∞ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGî'Gv˜&µ&WfñWt÷&∑WÜ∆&V¬ó∞¢&WGW&‚s∆fñwW&R6∆73“&6ˆ÷◊VÊóGí÷'Gv˜&≤◊&WfñWr"ñC“&6ˆ÷◊VÊóGî'Gv˜&µ&WfñWr“r∂∆&V¬≤r"ÜñFFV„„∆fñv6Fñˆ„‚r∂∆&V≈≥“ÁFıWW$66RÇí∂∆&V¬Á6∆ñ6RÉí≤r&WfñWs¬ˆfñv6Fñˆ„„∆ñ÷r«C“%6V∆V7FVB6ˆ÷◊VÊóGír∂∆&V¬≤r#„¬ˆfñwW&S‚s∞ß–†¶gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGî'Gv˜&µ&WfñWrÜñÁWB«&WfñWr∆ˆÂ&WfñWró∞¢6ˆÁ7Bñ÷vS◊&WfñWrÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢∆WBˆ&¶V7EW&√∞¢6ˆÁ7B&V∆V6S“Çì”Á∂ñbÜˆ&¶V7EW&¬ïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬Üˆ&¶V7EW&¬ì∂ˆ&¶V7EW&√÷ÁV∆√∑”∞¢gVÊ7Fñˆ‚WFFRÇó∞¢6ˆÁ7Bfñ∆S÷ñÁWBÊfñ∆W5≥”∞¢6ˆÁ7Bf∆ñC÷fñ∆Rbffñ∆RÁ6ó¶S„bffñ∆RÁ6ó¶S√”£#B£#Bbe≤vñ÷vRˆßVrr¬vñ÷vR˜Êrr¬vñ÷vR˜vV'r¬vñ÷vRˆvñbu“ÊñÊ6«VFW2Üfñ∆RÁGóRì∞¢&V∆V6RÇì∞¢ñbáf∆ñBñˆ&¶V7EW&√’U$¬Ê7&VFTˆ&¶V7EU$¬Üfñ∆Rì∞¢ñbÜˆ&¶V7EW&¬ññ÷vRÁ7&3÷ˆ&¶V7EW&√∞¢V«6Rñ÷vRÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢&WfñWrÊÜñFFV„“ˆ&¶V7EW&√∞¢ˆÂ&WfñWsÚ‚Üˆ&¶V7EW&¬ì∞¢–¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr«WFFRì∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbÜñÁWBÊó46ˆÊÊV7FVBó&WGW&„∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢&V∆V6RÇì∞¢“ì∞¢6ˆÁ7BFñ∆ˆs÷ñÁWBÊ6∆˜6W7BÇvFñ∆ˆrrì∞¢ñbÜFñ∆ˆró∂ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∂Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr«&V∆V6R«∂ˆÊ6SßG'VW“ì∑–¢V«6Rˆ'6W'fW"Êˆ'6W'fRÇBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VR«7V'G&VSßG'VW“ì∞¢&WGW&‚WFFS∞ß–†¶gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGîV&Ê6RÇó∞¢6ˆÁ7BÊV√“BÇv÷ÊvW$6ˆ÷◊VÊóGîV&Ê6Rrì∞¢ñbÇÊV¬ó&WGW&„∞¢6ˆÁ7B6ˆ∆˜#“BÇv÷ÊvW%FÜV÷T6ˆ∆˜"rì∞¢6ˆÁ7B&WfñWs◊ÊV¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷V&Ê6R◊&WfñWrrì∞¢6ˆÁ7B∆WGFW3◊ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí÷66VÁE“rì∞¢BÇv˜V‰÷ÊvW$V&Ê6RríÊˆÊ6∆ñ6≥“Çì”Á∑ÊV¬Á67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢w7F'Bw“ì∂6ˆ∆˜"Êfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∑”∞¢BÇvßV◊6ˆ÷◊VÊóGî&6∂w&˜VÊBríÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7BñÁWC“BÇv6ˆ÷◊VÊóGî&6∂w&˜VÊDf˜&“rìÚÊV∆V÷VÁG2Ê&6∂w&˜VÊC∞¢ñÁWCÚÊfˆ7W2Çì∞¢ñÁWCÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢v6VÁFW"w“ì∞¢”∞¢gVÊ7Fñˆ‚WFFT66VÁBÇó∞¢&WfñWrÁ7Gñ∆RÁ6WE&˜W'GíÇr“◊&WfñWr÷66VÁBr∆6ˆ∆˜"Áf«VRì∞¢∆WGFW2Êf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ'WGFˆ‚ÊFF6WBÊ6ˆ÷◊VÊóGî66VÁC””÷6ˆ∆˜"Áf«VRííì∞¢–¢6ˆ∆˜"ÊˆÊñÁWC◊WFFT66VÁC∞¢∆WGFW2Êf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂6ˆ∆˜"Áf«VS÷'WGFˆ‚ÊFF6WBÊ6ˆ÷◊VÊóGî66VÁC∑WFFT66VÁBÇì∑“ì∞¢f˜"Ü6ˆÁ7B∆&V¬ˆb≤tñ6ˆ‚r¬t6˜fW"u“ó∞¢6ˆÁ7BñÁWC“BÇv÷ÊvW"r∂∆&V¬≤tfñ∆Rrí«&V÷˜fS“BÇv÷ÊvW%&V÷˜fRr∂∆&V¬ì∞¢6ˆÁ7Bñ÷vS◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷V&Ê6R÷ñ÷vS“"r∂∆&V¬≤r%“rí∆WÜó7FñÊs÷ñ÷vRÊvWDGG&ñ'WFRÇw7&2rì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∂ñbÜñÁWBÊfñ∆W5≥“bg&V÷˜fRó&V÷˜fRÊ6ÜV6∂VC÷f«6S∑“ì∞¢6ˆÁ7BWFFS÷&ñÊD6ˆ÷◊VÊóGî'Gv˜&µ&WfñWrÜñÁWB¬BÇv6ˆ÷◊VÊóGî'Gv˜&µ&WfñWr“r∂∆&V¬ÁFÙ∆˜vW$66RÇíí∆ˆ&¶V7EW&√”Á∞¢6ˆÁ7B6˜W&6S÷ˆ&¶V7EW&««¬á&V÷˜fSÚÊ6ÜV6∂VCˆÁV∆√¶WÜó7FñÊrì∞¢ñbá6˜W&6Rññ÷vRÁ7&3◊6˜W&6S∞¢V«6Rñ÷vRÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢ñ÷vRÊÜñFFV„“6˜W&6S∞¢“ì∞¢ñbá&V÷˜fRó&V÷˜fRÊˆÊ6ÜÊvS“Çì”Á∂ñbá&V÷˜fRÊ6ÜV6∂VBññÁWBÁf«VS“rs∑WFFRÇì∑”∞¢–ß–†¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGî&6∂w&˜VÊDf˜&“Ü6ˆ÷◊VÊóGíó∞¢&WGW&‚s«6V7Fñˆ‚6∆73“&6&B#„∆É3‰6ˆ÷◊VÊóGí&6∂w&˜VÊC¬ˆÉ3„∆f˜&“ñC“&6ˆ÷◊VÊóGî&6∂w&˜VÊDf˜&“"6∆73“&÷ÊvW"◊6WGFñÊw2#„∆∆&V¬6∆73“&fñV∆B#‰&6∂w&˜VÊBñ÷vS∆ñÁWBÊ÷S“&&6∂w&˜VÊB"GóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√‚r∂6ˆ÷◊VÊóGî'Gv˜&µ&WfñWt÷&∑WÇv&6∂w&˜VÊBrí≤s«6∆73“&ÜñÁB#‰•r¬‰r¬tT%¬˜"tîb+rWFÚ‘#¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB"f«VS“'W∆ˆB#ÂW∆ˆB&6∂w&˜VÊC¬ˆ'WGFˆ„‚r∞¢Ü6ˆ÷◊VÊóGíÊ&6∂w&˜VÊE˜FÉÚs∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“'7V&÷óB"f«VS“'&V÷˜fR#Â&V÷˜fR&6∂w&˜VÊC¬ˆ'WGFˆ„‚s¢rrí∞¢s¬ˆFóc„«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜„¬ˆf˜&”„¬˜6V7Fñˆ„‚s∞ß–†¶7ñÊ2gVÊ7Fñˆ‚6fT6ˆ÷◊VÊóGî&6∂w&˜VÊBÜWfVÁBó∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7Bf˜&”÷WfVÁBÊ7W'&VÁEF&vWC∞¢ñbÜf˜&“ÊFF6WBÁ6fñÊró&WGW&„∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B'WGFˆÁ3÷f˜&“ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚rì∞¢6ˆÁ7B&V÷˜fS÷WfVÁBÁ7V&÷óGFW#ÚÁf«VS””“w&V÷˜fRs∞¢f˜&“ÊFF6WBÁ6fñÊs“wG'VRs∞¢'WGFˆÁ2Êf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFó6&∆VC◊G'VRì∞¢G'ó∞¢∆WBFÉ÷ÁV∆√∞¢ñbÇ&V÷˜fRó∞¢6ˆÁ7Bfñ∆S÷f˜&“ÊV∆V÷VÁG2Ê&6∂w&˜VÊBÊfñ∆W5≥”∞¢ñbÇfñ∆RóFá&˜rÊWrW'&˜"Çt6Üˆ˜6R&6∂w&˜VÊBñ÷vR‚rì∞¢6ÜV6µ&ˆfñ∆Tñ÷vRÜfñ∆Rì∞¢6ˆÁ7BWáFVÁ6ñˆ„◊≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw’∂fñ∆RÁGóU”∞¢FÉ÷6ˆ÷◊VÊóGíÊñB≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ„∞¢7FGW2ÁFWáD6ˆÁFVÁC“uW∆ˆFñÊr&6∂w&˜VÊN(
bs∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Çv6ˆ÷◊VÊóGí÷&6∂w&˜VÊG2ríÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóR∆66ÜT6ˆÁG&ˆ√¢s3cw“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢–¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ6ˆ÷◊VÊóGïˆ&6∂w&˜VÊBr«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜FÉßFá“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆ÷◊VÊóGíÊ&6∂w&˜VÊE˜FÉ◊FÉ∞¢6ˆÁ7B∆ó7FVC◊7FFRÊ6ˆ÷◊VÊóFñW2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷6ˆ÷◊VÊóGíÊñBì∞¢ñbÜ∆ó7FVBñ∆ó7FVBÊ&6∂w&˜VÊE˜FÉ◊FÉ∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBó∞¢7FFRÊ7FófT6ˆ÷◊VÊóGíÊ&6∂w&˜VÊE˜FÉ◊FÉ∞¢WFFT6ˆ÷◊VÊóGî&6∂w&˜VÊBá7FFRÊ7FófT6ˆ÷◊VÊóGíì∞¢ñbá7FFRÊ÷ÊvW$˜V‚bff˜&“Êó46ˆÊÊV7FVBó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢Fˆ7Bá&V÷˜fSÚt6ˆ÷◊VÊóGí&6∂w&˜VÊB&V÷˜fVB‚s¢t6ˆ÷◊VÊóGí&6∂w&˜VÊB6fVB‚rì∞¢–¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∞¢FV∆WFRf˜&“ÊFF6WBÁ6fñÊs∞¢'WGFˆÁ2Êf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFó6&∆VC÷f«6Rì∞¢–ß–†¶7ñÊ2gVÊ7Fñˆ‚6fT6ˆ÷◊VÊóGï6WGFñÊw2ÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B7FGW3“BÇv÷ÊvW%6WGFñÊw57FGW2rì∂ñbá7FGW2ó7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊr6WGFñÊw>(
bs∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGí«W6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇ6ˆ÷◊VÊóGó«¬W6W$ñBó&WGW&„∞¢6ˆÁ7Bñ∆ˆC◊∂ñ6ˆÂ˜W&√¢BÇv÷ÊvW%&V÷˜fTñ6ˆ‚rìÚÊ6ÜV6∂VCÚrs¶6ˆ÷◊VÊóGíÊñ6ˆÂ˜W&««¬rr∆6˜fW%˜W&√¢BÇv÷ÊvW%&V÷˜fT6˜fW"rìÚÊ6ÜV6∂VCÚrs¶6ˆ÷◊VÊóGíÊ6˜fW%˜W&««¬rr∆FW67&óFñˆ„¢BÇv÷ÊvW$FW67&óFñˆ‚ríÁf«VRÁG&ñ“Çí∆6FVv˜'ì¢BÇv÷ÊvW$6FVv˜'íríÁf«VRÁG&ñ“Çó«¬t˜FÜW"r«'V∆W3¢BÇv÷ÊvW%'V∆W2ríÁf«VRÁG&ñ“Çí«vV∆6ˆ÷Uˆ÷W76vS¢BÇv÷ÊvW%vV∆6ˆ÷RríÁf«VRÁG&ñ“Çí«FÜV÷Uˆ6ˆ∆˜#¢BÇv÷ÊvW%FÜV÷T6ˆ∆˜"ríÁf«VR«fó6ñ&ñ∆óGì¢BÇv÷ÊvW%fó6ñ&ñ∆óGíríÁf«VR∆Fó66˜fW&&∆S¢BÇv÷ÊvW$Fó66˜fW&&∆RríÊ6ÜV6∂VB∆∆∆˜u˜FW7Eˆ&˜G3¢BÇv÷ÊvW$∆∆˜uFW7D&˜G2ríÊ6ÜV6∂VG”∞¢6ˆÁ7B'WGFˆ„÷RÁ7V&÷óGFW#∂ñbÜ'WGFˆ‚ñ'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢6ˆÁ7Bñ÷vW3’µ≤v÷ÊvW$ñ6ˆ‰fñ∆Rr¬vñ6ˆÂ˜W&¬u“≈≤v÷ÊvW$6˜fW$fñ∆Rr¬v6˜fW%˜W&¬u’“Ê÷ÇÖ∂ñB∆fñV∆E“ì”Â≤BÜñBìÚÊfñ∆W3ÚÂ≥“∆fñV∆E“ì∞¢G'ó∞¢f˜"Ü6ˆÁ7B∂fñ∆R∆fñV∆E“ˆbñ÷vW2ó∞¢ñbÇfñ∆Rñ6ˆÁFñÁVS∞¢6ÜV6µ&ˆfñ∆Tñ÷vRÜfñ∆Rì∞¢ñbá7FGW2ó7FGW2ÁFWáD6ˆÁFVÁC“uW∆ˆFñÊrr≤ÜfñV∆C””“vñ6ˆÂ˜W&¬sÚv6ˆ÷◊VÊóGíñ6ˆ‚s¢v6ˆ÷◊VÊóGí6˜fW"rí≤~(
bs∞¢6ˆÁ7BWáC“á≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw“ï∂fñ∆RÁGóU”∞¢6ˆÁ7BFÉ◊W6W$ñB≤rÚr∂6ˆ÷◊VÊóGíÊñB≤rÚr∂fñV∆B≤r“r∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B∂W'&˜#ßW∆ˆDW'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Çv6ˆ÷◊VÊóGí÷6˜fW'2ríÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóR«W6W'C¶f«6R∆66ÜT6ˆÁG&ˆ√¢s3cw“ì∞¢ñbáW∆ˆDW'&˜"óFá&˜rW∆ˆDW'&˜#∞¢ñ∆ˆE∂fñV∆E”◊6"Á7F˜&vRÊg&ˆ“Çv6ˆ÷◊VÊóGí÷6˜fW'2ríÊvWEV&∆ñ5W&¬áFÇíÊFFÁV&∆ñ5W&√∞¢–¢ñbá7FGW2ó7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊr6ˆ÷◊VÊóGí6WGFñÊw>(
bs∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢6ˆÁ7BWFFVC÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ6ˆ÷◊VÊóGíÊñBí≤r˜6WGFñÊw2r¬uD4Çr«ñ∆ˆBì∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢ˆ&¶V7BÊ76ñv‚Ü6ˆ÷◊VÊóGí«WFFVBì∂6ˆÁ7B∆ó7FVC◊7FFRÊ6ˆ÷◊VÊóFñW2ÊfñÊBÜóFV””ÊóFV“ÊñC””÷6ˆ÷◊VÊóGíÊñBì∞¢ñbÜ∆ó7FVBîˆ&¶V7BÊ76ñv‚Ü∆ó7FVB«WFFVBì∞¢Fˆ7BÇt6ˆ÷◊VÊóGí6WGFñÊw26fVB‚rì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBó∞¢ˆ&¶V7BÊ76ñv‚á7FFRÊ7FófT6ˆ÷◊VÊóGí«WFFVBì∞¢ñbá7FFRÊ÷ÊvW$˜V‚ó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢V«6RWFFT6ˆ÷◊VÊóGï6ñFV&"Çì∞¢–¢÷6F6ÇÜW'"ó∂ñbá7FGW2ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'"ì∂V«6RFˆ7BÜW'&˜%FWáBÜW'"íì∑–¢fñÊ∆«ó∂ñbÜ'WGFˆ‚bf'WGFˆ‚Êó46ˆÊÊV7FVBñ'WGFˆ‚ÊFó6&∆VC÷f«6S∑–ß–¶7ñÊ2gVÊ7Fñˆ‚&WfñWt¶ˆñÂ&WVW7BÜñB«7FGW2ó∑G'ó∂vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBá7FFRÊ7FófT6ˆ÷◊VÊóGíÊñBí≤r˜&WVW7G2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí¬uD4Çr«∑7FGW7“ì∑Fˆ7Bá7FGW3””“v&˜fVBsÚt÷V÷&W"&˜fVB‚s¢u&WVW7BFV6∆ñÊVB‚rì∂vóB˜V‰6ˆ÷◊VÊóGíá7FFRÊ7FófT6ˆ÷◊VÊóGíÊñBì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊–¶∆WB˜7D÷VFñfñ∆S÷ÁV∆√∞¶gVÊ7Fñˆ‚˜7D˜FñˆÁ2Çó∑&WGW&‚ÇBÇwˆ∆ƒ˜FñˆÁ2rìÚÁf«VW«¬rríÁ7∆óBÖ7G&ñÊrÊg&ˆ‘6Ü$6ˆFRÉííÊ÷áÉ”ÁÇÁG&ñ“ÇííÊfñ«FW"Ñ&ˆˆ∆V‚ó–¶gVÊ7Fñˆ‚Vó•VW7Fñˆ‰VFóF˜"ÜñÊFWÇó∞¢&WGW&‚s∆'Fñ6∆R6∆73“'Vó¢◊VW7Fñˆ‚÷VFóF˜""FF◊Vó¢◊VW7Fñˆ„„∆Fób6∆73“'Vó¢◊VW7Fñˆ‚÷VFóF˜"÷ÜVB#„∆#ÂVW7Fñˆ‚r≤ÜñÊFWÇ≥í≤s¬ˆ#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&V÷˜fR◊Vó¢◊VW7Fñˆ„Â&V÷˜fS¬ˆ'WGFˆ„„¬ˆFóc„∆∆&V¬6∆73“&fñV∆B#ÂVW7Fñˆ‚&ˆ◊C∆ñÁWBFF◊Vó¢◊&ˆ◊B÷Ü∆VÊwFÉ“#3"&WVó&VB∆6VÜˆ∆FW#“$VÁFW"FÜRVW7Fñˆ‚#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰Á7vW"˜FñˆÁ2ÜˆÊRW"∆ñÊRì«FWáF&VFF◊Vó¢÷˜FñˆÁ2&˜w3“#B"∆6VÜˆ∆FW#“$Á7vW"ˆÊRb3¥Á7vW"GvÚb3¥Á7vW"Fá&VR#„¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6˜'&V7BÁ7vW#«6V∆V7BFF◊Vó¢÷6˜'&V7C„∆˜Fñˆ‚f«VS“"#‰FBÁ7vW"˜FñˆÁ2fó'7C¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„¬ˆ'Fñ6∆S‚s∞ß–¶gVÊ7Fñˆ‚WFFUVó•VW7Fñˆ‰˜FñˆÁ2Ü6&Bó∞¢6ˆÁ7B6V∆V7C÷6&CÚÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷6˜'&V7E“rí∆&V÷6&CÚÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷˜FñˆÁ5“rì∂ñbÇ6V∆V7G«¬&Vó&WGW&„∞¢6ˆÁ7B˜FñˆÁ3÷&VÁf«VRÁ7∆óBÖ7G&ñÊrÊg&ˆ‘6Ü$6ˆFRÉííÊ÷áÉ”ÁÇÁG&ñ“ÇííÊfñ«FW"Ñ&ˆˆ∆V‚íÁ6∆ñ6RÉ√bí«&ñ˜#◊6V∆V7BÁf«VS∞¢6ˆÁ7B&ñ˜$Á7vW#◊6V∆V7BÁ6V∆V7FVD˜FñˆÁ5≥”ÚÊFF6WBÊÁ7vW#∞¢6V∆V7BÊñÊÊW$ÖD‘√“s∆˜Fñˆ‚f«VS“"#‚r≤Ü˜FñˆÁ2Ê∆VÊwFÉÚt6Üˆ˜6RFÜR6˜'&V7BÁ7vW"s¢tFBÁ7vW"˜FñˆÁ2fó'7Brí≤s¬ˆ˜Fñˆ„‚r∞¢˜FñˆÁ2Ê÷ÇáÇ∆íì”‚s∆˜Fñˆ‚f«VS“"r∂í≤r"FF÷Á7vW#“"r∂W66TÖD‘¬áÇí≤r#‚r≤Üí≥í≤r‚r∂W66TÖD‘¬áÇí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrì∞¢6ˆÁ7B÷F6ÜñÊs÷˜FñˆÁ2ÊñÊFWÑˆbá&ñ˜$Á7vW"ì∞¢ñbá&ñ˜"”“rrbf÷F6ÜñÊr”“”bf÷F6ÜñÊs””÷˜FñˆÁ2Ê∆7DñÊFWÑˆbá&ñ˜$Á7vW"íó6V∆V7BÁf«VS’7G&ñÊrÜ÷F6ÜñÊrì∞ß–¶gVÊ7Fñˆ‚FEVó•VW7Fñˆ‚Çó∞¢6ˆÁ7BÜ˜7C“BÇwVó•VW7Fñˆ‰'Vñ∆FW"rì∂ñbÇÜ˜7Bó&WGW&„∞¢6ˆÁ7B6˜VÁC÷Ü˜7BÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊Vó¢◊VW7FñˆÂ“ríÊ∆VÊwFÉ∂ñbÜ6˜VÁC„”#ó∑Fˆ7BÇtVó¢6‚6ˆÁFñ‚WFÚ#VW7FñˆÁ2‚rì∑&WGW&„∑–¢Ü˜7BÊñÁ6W'DF¶6VÁDÖD‘¬Çv&Vf˜&VVÊBr«Vó•VW7Fñˆ‰VFóF˜"Ü6˜VÁBíì∞ß–¶gVÊ7Fñˆ‚&VEVó•VW7FñˆÁ2Çó∞¢6ˆÁ7B6&G3‘'&íÊg&ˆ“ÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬Çr7Vó•VW7Fñˆ‰'Vñ∆FW"∂FF◊Vó¢◊VW7FñˆÂ“ríì∞¢ñbÇ6&G2Ê∆VÊwFÇóFá&˜rÊWrW'&˜"ÇtFBB∆V7BˆÊRVó¢VW7Fñˆ‚‚rì∞¢&WGW&‚6&G2Ê÷ÇÜ6&B∆íì”Á∞¢6ˆÁ7B&ˆ◊C÷6&BÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊&ˆ◊E“rìÚÁf«VRÁG&ñ“Çó«¬rs∞¢6ˆÁ7B˜FñˆÁ3“Ü6&BÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷˜FñˆÁ5“rìÚÁf«VW«¬rríÁ7∆óBÖ7G&ñÊrÊg&ˆ‘6Ü$6ˆFRÉííÊ÷áÉ”ÁÇÁG&ñ“ÇííÊfñ«FW"Ñ&ˆˆ∆V‚ì∞¢6ˆÁ7B6V∆V7FVC÷6&BÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷6˜'&V7E“rìÚÁf«VS∞¢6ˆÁ7B6˜'&V7C◊6V∆V7FVCÙÁV÷&W"á6V∆V7FVBì§Ê„∞¢ñbÇ&ˆ◊BóFá&˜rÊWrW'&˜"ÇtFB&ˆ◊Bf˜"VW7Fñˆ‚r≤Üí≥í≤r‚rì∞¢ñbÜ˜FñˆÁ2Ê∆VÊwFÉ√"óFá&˜rÊWrW'&˜"ÇuVW7Fñˆ‚r≤Üí≥í≤rÊVVG2B∆V7BGvÚÁ7vW"˜FñˆÁ2‚rì∞¢ñbÜ˜FñˆÁ2Ê∆VÊwFÉ„bóFá&˜rÊWrW'&˜"ÇtV6ÇVW7Fñˆ‚6‚ÜfRWFÚ6óÇÁ7vW"˜FñˆÁ2‚rì∞¢ñbÇÁV÷&W"Êó4ñÁFVvW"Ü6˜'&V7Bó«∆6˜'&V7C√«∆6˜'&V7C„÷˜FñˆÁ2Ê∆VÊwFÇóFá&˜rÊWrW'&˜"Çt6Üˆ˜6RFÜR6˜'&V7BÁ7vW"f˜"VW7Fñˆ‚r≤Üí≥í≤r‚rì∞¢&WGW&‚∑&ˆ◊B∆˜FñˆÁ2∆6˜'&V7EˆñÊFWÉ¶6˜'&V7G”∞¢“ì∞ß–¶gVÊ7Fñˆ‚WFFU˜7D6ˆ◊˜6W"Çó∞¢6ˆÁ7BGóS“BÇw˜7EGóRrìÚÁf«VW«¬v&∆ˆrs∞¢ñbÇBÇwˆ∆ƒfñV∆G2rííBÇwˆ∆ƒfñV∆G2ríÊÜñFFV„◊GóR”“wˆ∆¬s∞¢ñbÇBÇwVó§fñV∆G2rííBÇwVó§fñV∆G2ríÊÜñFFV„◊GóR”“wVó¢s∞¢ñbÇBÇw˜7Dñ÷vUw&rííBÇw˜7Dñ÷vUw&ríÊÜñFFV„÷f«6S∞¢ñbÇBÇwvñ∂î6˜fW$ÜñÁBrííBÇwvñ∂î6˜fW$ÜñÁBríÊÜñFFV„◊GóR”“wvñ∂ís∞¢ñbáGóS””“wVó¢rbbBÇwVó•VW7Fñˆ‰'Vñ∆FW"rìÚÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊VW7FñˆÂ“ríñFEVó•VW7Fñˆ‚Çì∞¢BÇwVó§fñV∆G2rìÚÁVW'ï6V∆V7F˜$∆¬ÇvñÁWB¬FWáF&V¬6V∆V7B¬'WGFˆ‚ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Á∂6ˆÁG&ˆ¬ÊFó6&∆VC◊GóR”“wVó¢s∑“ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚∆ˆD6ˆ÷◊VÊóGîfVVBÜ6ˆ÷◊VÊóGîñBó∞¢6ˆÁ7B&W7V«C÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ6ˆ÷◊VÊóGîñBí≤r˜˜7G2rì∞¢∆WB˜7G3◊&W7V«BÊóFV◊7«≈µ”∞¢ñbÇ˜7G2Ê∆VÊwFÇó&WGW&‚˜7G3∞¢G'ó∞¢6ˆÁ7B÷ó76ñÊtñG3◊˜7G2Êfñ«FW"á˜7C”‚˜7BÊWFÜ˜%ˆñBíÊ÷á˜7C”Á˜7BÊñBì∞¢ñbÜ÷ó76ñÊtñG2Ê∆VÊwFÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çw˜7G2ríÁ6V∆V7BÇvñB∆WFÜ˜%ˆñBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊñ‚ÇvñBr∆÷ó76ñÊtñG2ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7BWFÜ˜'4'ï˜7C÷ÊWr÷ÜFFÊ÷á˜7C”Â∑˜7BÊñB«˜7BÊWFÜ˜%ˆñE“íì∞¢˜7G3◊˜7G2Ê÷á˜7C”Á˜7BÊWFÜ˜%ˆñC˜˜7Cß≤‚‚Á˜7B∆WFÜ˜%ˆñC¶WFÜ˜'4'ï˜7BÊvWBá˜7BÊñBó“ì∞¢–¢6ˆÁ7BñG3’≤‚‚ÊÊWr6WBá˜7G2Ê÷á˜7C”Á˜7BÊWFÜ˜%ˆñBíÊfñ«FW"Ñ&ˆˆ∆V‚íï”∞¢ñbÇñG2Ê∆VÊwFÇó&WGW&‚˜7G3∞¢6ˆÁ7B∂∆ˆ6¬∆v∆ˆ&¬∆GF6Ü÷VÁG5”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇwW6W%ˆñB∆Êñ6∂Ê÷R∆fF%˜W&¬ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊñ‚ÇwW6W%ˆñBr∆ñG2í¿¢6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇvñB«W6W&Ê÷R∆fF%˜W&¬ríÊñ‚ÇvñBr∆ñG2í¿¢6"Êg&ˆ“Çw˜7Eˆ6ˆ÷÷VÁG2ríÁ6V∆V7BÇvñBríÊñ‚Çw˜7EˆñBr«˜7G2Ê÷á˜7C”Á˜7BÊñBííÊWÇvÜ5ˆñ÷vRr«G'VRê¢“ì∞¢ñbÜGF6Ü÷VÁG2ÊW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Çu˜7B6ˆ÷÷VÁBGF6Ü÷VÁG2VÊfñ∆&∆Rr∆GF6Ü÷VÁG2ÊW'&˜"ì∞¢6ˆÁ7BGF6ÜVDñG3÷ÊWr6WBÇÜGF6Ü÷VÁG2ÊFF«≈µ“íÊ÷Ü6ˆ÷÷VÁC”Ê6ˆ÷÷VÁBÊñBíì∞¢6ˆÁ7B∆ˆ6ƒ'îñC÷ÊWr÷ÇÜ∆ˆ6¬ÊFF«≈µ“íÊ÷á&ˆfñ∆S”Â∑&ˆfñ∆RÁW6W%ˆñB«&ˆfñ∆U“íì∞¢6ˆÁ7Bv∆ˆ&ƒ'îñC÷ÊWr÷ÇÜv∆ˆ&¬ÊFF«≈µ“íÊ÷á&ˆfñ∆S”Â∑&ˆfñ∆RÊñB«&ˆfñ∆U“íì∞¢&WGW&‚˜7G2Ê÷á˜7C”Á∞¢6ˆÁ7B6ˆ÷◊VÊóGï&ˆfñ∆S÷∆ˆ6ƒ'îñBÊvWBá˜7BÊWFÜ˜%ˆñBì∞¢6ˆÁ7Bv∆ˆ&≈&ˆfñ∆S÷v∆ˆ&ƒ'îñBÊvWBá˜7BÊWFÜ˜%ˆñBì∞¢&WGW&‚≤‚‚Á˜7B∆6ˆ÷÷VÁG3¢á˜7BÊ6ˆ÷÷VÁG7«≈µ“íÊ÷Ü6ˆ÷÷VÁC”‚á≤‚‚Ê6ˆ÷÷VÁB∆Ü5ˆñ÷vS¶GF6ÜVDñG2ÊÜ2Ü6ˆ÷÷VÁBÊñBó“íí¿¢WFÜ˜$Ê÷S¶6ˆ÷◊VÊóGï&ˆfñ∆SÚÊÊñ6∂Ê÷W«∆v∆ˆ&≈&ˆfñ∆SÚÁW6W&Ê÷W««˜7BÁW6W&Ê÷R¿¢WFÜ˜$fF#¶6ˆ÷◊VÊóGï&ˆfñ∆SÚÊfF%˜W&««∆v∆ˆ&≈&ˆfñ∆SÚÊfF%˜W&«««˜7BÊfF%˜W&«”∞¢“ì∞¢÷6F6ÇÜW'&˜"ó∞¢6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí˜7BWFÜ˜"FWFñ«2VÊfñ∆&∆Rr∆W'&˜"ì∞¢&WGW&‚˜7G3∞¢–ß–¶∆WB6ˆ÷◊VÊóGîfVVE&Vg&W6Ö6WVVÊ6S”∞¶∆WB6ˆ÷◊VÊóGîfVVD∆ñVE6WVVÊ6S”∞¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2Çó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇ6ˆ÷◊VÊóGó«¬W6W$ñG««7FFRÁvR”“v6ˆ÷◊VÊóGíró&WGW&„∞¢6ˆÁ7B6WVVÊ6S“≤∂6ˆ÷◊VÊóGîfVVE&Vg&W6Ö6WVVÊ6S∞¢6ˆÁ7Bó47W'&VÁC“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg6WVVÊ6S„÷6ˆ÷◊VÊóGîfVVD∆ñVE6WVVÊ6S∞¢∆WB˜7G3∞¢G'ó∑˜7G3÷vóB∆ˆD6ˆ÷◊VÊóGîfVVBÜ6ˆ÷◊VÊóGíÊñBì∑–¢6F6ÇÜW'&˜"ó∂ñbÜó47W'&VÁBÇíóFá&˜rW'&˜#∑&WGW&„∑–¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢6ˆ÷◊VÊóGîfVVD∆ñVE6WVVÊ6S◊6WVVÊ6S∞¢7FFRÁ˜7G3◊˜7G3∞¢7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜#÷ÁV∆√∞¢ñbÇ≤v6ˆ◊˜6Rr¬w&ˆfñ∆Ru“ÊñÊ6«VFW2á7FFRÊ6ˆ÷◊VÊóGïF"íbb7FFRÊ÷ÊvW$˜V‚bbBÇv6∆˜6T∆ˆ6≈&ˆfñ∆RríbbBÇv&6¥6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGíÇì∞ß–¶6ˆÁ7BVÊFñÊt6ˆ÷◊VÊóGï˜7G3÷ÊWr6WBÇì∞¶6ˆÁ7B6ˆ÷◊VÊóGï˜7EW∆ˆG3÷ÊWrvV¥÷Çì∞¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGï˜7E7V&÷ó76ñˆ‰∂WíáW6W$ñB∆6ˆ÷◊VÊóGîñBó∞¢&WGW&‚W6W$ñB≤s¢r∂6ˆ÷◊VÊóGîñC∞ß–¶gVÊ7Fñˆ‚6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Ró∞¢ñbÇfñ∆SÚÁ6ó¶W«∆fñ∆RÁ6ó¶S„£#B£#BóFá&˜rÊWrW'&˜"Çt6Üˆ˜6R‚ñ÷vRWFÚ‘"‚rì∞¢6ˆÁ7BWáC“á≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw“ï∂fñ∆RÁGóU”∞¢ñbÇWáBóFá&˜rÊWrW'&˜"Çt6Üˆ˜6R•r¬‰r¬tT%¬˜"tîbñ÷vW2‚rì∞¢&WGW&‚WáC∞ß–¶gVÊ7Fñˆ‚6Ü&VDfˆ∆FW$ñ÷vRá˜7Bó∞¢6ˆÁ7BW&«3‘'&íÊó4'&íá˜7BÊ÷WFFFÚÊ÷VFñ˜W&«2ì˜˜7BÊ÷WFFFÊ÷VFñ˜W&«3•∑˜7BÊ÷WFFFÚÊ÷VFñ˜W&≈”∞¢&WGW&‚W&«2Ê∆VÊwFÉ”””bgGóVˆbW&«5≥”””“w7G&ñÊrrbbıÊáGG3•¬ı¬ÚˆíÁFW7BáW&«5≥“ì˜W&«5≥”¶ÁV∆√∞ß–†¶∆WB6Ü&VDfˆ∆FW%6V∆V7Fñˆ„◊∂6ˆ÷◊VÊóGîñC¶ÁV∆¬«W6W$ñC¶ÁV∆¬∆∆'V”¢rw”∞¶gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGï6Ü&VDfˆ∆FW"áÊV¬∆6ˆ÷◊VÊóGîñBó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W"ÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBbfó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'írì∞¢6ˆÁ7B7FGW3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7BóFV◊3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í÷óFV◊5“rì∞¢6ˆÁ7B÷˜&S◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í÷÷˜&U“rì∞¢6ˆÁ7Bfñ«FW#◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í÷∆'V’“rì∞¢ñbá6Ü&VDfˆ∆FW%6V∆V7Fñˆ‚Ê6ˆ÷◊VÊóGîñB”÷6ˆ÷◊VÊóGîñG««6Ü&VDfˆ∆FW%6V∆V7Fñˆ‚ÁW6W$ñB”◊W6W$ñBó∞¢6Ü&VDfˆ∆FW%6V∆V7Fñˆ„◊∂6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V”¢rw”∞¢–¢∆WB∆'V”◊6Ü&VDfˆ∆FW%6V∆V7Fñˆ‚Ê∆'V“«vS”«&WVW7C”∆∆'V◊3’µ”∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆD∆'V◊2Çó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGï˜6Ü&VEˆfˆ∆FW%ˆ∆'V◊2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGîñG“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜW'&˜"ó∑Fˆ7BÇt6˜V∆BÊ˜B∆ˆB6Ü&VBfˆ∆FW"∆'V◊2‚rì∑&WGW&„∑–¢∆'V◊3÷FF«≈µ”∞¢f˜"Ü6ˆÁ7BVÁG'íˆb∆'V◊2ñfñ«FW"ÊFBÜÊWr˜Fñˆ‚ÜVÁG'íÊÊ÷R∆VÁG'íÊ∂Wííì∞¢ñbÜ∆'V“bb∆'V◊2Á6ˆ÷RÜVÁG'ì”ÊVÁG'íÊ∂Wì””÷∆'V“íñfñ«FW"ÊFBÜÊWr˜Fñˆ‚Ü∆'V“∆∆'V“íì∞¢fñ«FW"Áf«VS÷∆'V”∞¢–†¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B6WVVÊ6S“≤∑&WVW7C∞¢÷˜&RÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrñ÷vW>(
bs∞¢G'ó∞¢6ˆÁ7B6ó¶S”#C∞¢∆WBVW'ì◊6"Êg&ˆ“Çw˜7G2ríÁ6V∆V7BÇvñB∆WFÜ˜%ˆñB«FóF∆R∆÷WFFF∆7&VFVEˆBrê¢ÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGîñBíÊWÇv∂ñÊBr¬vñ÷vRríÊWÇw&V÷˜fVBr∆f«6Rì∞¢ñbÜ∆'V“óVW'ì◊VW'íÊWÇv÷WFFF”„Á6Ü&VEˆfˆ∆FW%ˆ∆'V’ˆ∂Wír∆∆'V“ì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóBVW'íÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ˜&FW"ÇvñBr«∂66VÊFñÊs¶f«6W“íÁ&ÊvRávRß6ó¶R¬ávR≥íß6ó¶Rì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇó««6WVVÊ6R”◊&WVW7Bó&WGW&„∞¢f˜"Ü6ˆÁ7B˜7BˆbFFÁ6∆ñ6RÉ«6ó¶Ríó∞¢6ˆÁ7BW&√◊6Ü&VDfˆ∆FW$ñ÷vRá˜7Bì∞¢ñbÇW&¬ñ6ˆÁFñÁVS∞¢6ˆÁ7B6&C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'Fñ6∆Rrì∞¢6&BÊ6∆74Ê÷S“v6&Bs∞¢6&BÊñÊÊW$ÖD‘√“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷v∆∆W'í◊fñWr7Gñ∆S“'FFñÊs£∑vñGFÉ£R#„∆ñ÷r6∆73“'˜7B÷÷VFñ"7Gñ∆S“'vñGFÉ£S∂7V7B◊&FñÛ£∂ˆ&¶V7B÷fóC¶6˜fW#∂÷&vñ„£"7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“"r∂W66TÖD‘¬á˜7BÁFóF∆Rí≤r"∆ˆFñÊs“&∆ßí"FV6ˆFñÊs“&7ñÊ2#„¬ˆ'WGFˆ„„«‚r∂W66TÖD‘¬á˜7BÁFóF∆Rí≤s¬˜‚r∞¢á˜7BÊWFÜ˜%ˆñB”◊W6W$ñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷v∆∆W'í÷f∆s‰f∆rñ÷vS¬ˆ'WGFˆ„‚s¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷v∆∆W'í÷÷˜fS‰÷˜fRFÚ∆'V”¬ˆ'WGFˆ„‚rì∞¢6&BÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í◊fñWu“ríÊˆÊ6∆ñ6≥“Çì”Ê˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrá˜7BÁFóF∆R¿¢s∆ñ÷r6∆73“'˜7B÷÷VFñ"7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“"r∂W66TÖD‘¬á˜7BÁFóF∆Rí≤r#‚rì∞¢6&BÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í÷f∆u“rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGï˜7Df∆rá˜7B¬tñ÷vRríì∞¢6&BÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í÷÷˜fU“rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜VÂ6Ü&VDfˆ∆FW$÷˜fRá˜7B∆6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V◊2íì∞¢óFV◊2ÊVÊBÜ6&Bì∞¢–¢vR≤≥∞¢÷˜&RÊÜñFFV„÷FFÊ∆VÊwFÉ√◊6ó¶S∞¢÷˜&RÁFWáD6ˆÁFVÁC“t∆ˆB÷˜&Rs∞¢7FGW2ÁFWáD6ˆÁFVÁC“óFV◊2Ê6Üñ∆DV∆V÷VÁD6˜VÁBbf÷˜&RÊÜñFFV„ÚtÊÚñ÷vW2ñ‚6Ü&VBfˆ∆FW"ñWB‚s¢rs∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÇ7W'&VÁBÇó««6WVVÊ6R”◊&WVW7Bó&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢÷˜&RÊÜñFFV„÷f«6S∞¢÷˜&RÁFWáD6ˆÁFVÁC“u&WG'ís∞¢÷fñÊ∆«ó∂ñbá6WVVÊ6S””◊&WVW7Bñ÷˜&RÊFó6&∆VC÷f«6S∑–¢–¢fñ«FW"ÊˆÊ6ÜÊvS“Çì”Á∞¢∆'V”◊6Ü&VDfˆ∆FW%6V∆V7Fñˆ‚Ê∆'V”÷fñ«FW"Áf«VS∞¢vS”∞¢óFV◊2Á&W∆6T6Üñ∆G&V‚Çì∞¢÷˜&RÊÜñFFV„◊G'VS∞¢fˆñB∆ˆBÇì∞¢”∞¢÷˜&RÊˆÊ6∆ñ6≥÷∆ˆC∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷v∆∆W'í◊W∆ˆE“ríÊˆÊ6∆ñ6≥“Çì”Ê˜VÂ6Ü&VDfˆ∆FW%W∆ˆBÜ6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V“∆∆'V◊2ì∞¢fˆñB∆ˆD∆'V◊2Çì∞¢fˆñB∆ˆBÇì∞ß–†¶gVÊ7Fñˆ‚˜VÂ6Ü&VDfˆ∆FW$÷˜fRá˜7B∆6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V◊2ó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt÷˜fRFÚ∆'V“r¿¢s∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰∆'V”∆ñÁWBÊ÷S“&∆'V“"∆ó7C“'6Ü&VDfˆ∆FW$÷˜fT∆'V◊2"÷Ü∆VÊwFÉ“#c#„¬ˆ∆&V√‚r∞¢s∆FF∆ó7BñC“'6Ü&VDfˆ∆FW$÷˜fT∆'V◊2#„¬ˆFF∆ó7C„«6∆73“&ÜñÁB#‰6∆V"FÜR∆'V“Ê÷RFÚ&V÷˜fRFÜRñ÷vRg&ˆ“óG2∆'V“„¬˜‚r∞¢s«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fS¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7BÊ÷W3÷f˜&“ÁVW'ï6V∆V7F˜"ÇvFF∆ó7Brì∞¢f˜"Ü6ˆÁ7BVÁG'íˆb∆'V◊2ñÊ÷W2ÊVÊBÜÊWr˜Fñˆ‚ÜVÁG'íÊÊ÷R∆VÁG'íÊÊ÷Ríì∞¢f˜&“ÊV∆V÷VÁG2Ê∆'V“Áf«VS◊˜7BÊ÷WFFFÚÁ6Ü&VEˆfˆ∆FW%ˆ∆'V◊«¬rs∞¢6ˆÁ7B'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VG««7FFRÁW6W#ÚÊñB”◊W6W$ñG«¬ó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'íríó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv÷˜fU˜6Ü&VEˆfˆ∆FW%ˆñ÷vRr«∞¢˜˜7EˆñCß˜7BÊñB«ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGîñB«ˆ∆'V”¶f˜&“ÊV∆V÷VÁG2Ê∆'V“Áf«VP¢“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢Fˆ7BÜFFÚtñ÷vR÷˜fVBFÚ∆'V“‚s¢tñ÷vR&V÷˜fVBg&ˆ“óG2∆'V“‚rì∞¢ñbÜó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'íríó∞¢6Ü&VDfˆ∆FW%6V∆V7Fñˆ„◊∂6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V”¶FF«¬rw”∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜFñ∆ˆrÊ˜V‚ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–†¶gVÊ7Fñˆ‚˜VÂ6Ü&VDfˆ∆FW%W∆ˆBÜ6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V“∆∆'V◊2ó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇuW∆ˆBFÚ6Ü&VBfˆ∆FW"r¿¢s∆f˜&”„∆∆&V¬6∆73“&fñV∆B#ÂFóF∆S∆ñÁWBÊ÷S“'FóF∆R"&WVó&VB÷Ü∆VÊwFÉ“###„¬ˆ∆&V√‚r∞¢s∆∆&V¬6∆73“&fñV∆B#ÂÜ˜FÚ˜"tîc∆ñÁWBGóS“&fñ∆R"Ê÷S“&ñ÷vR"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb"&WVó&VC„¬ˆ∆&V√‚r∞¢s∆∆&V¬6∆73“&fñV∆B#‰∆'V“Ü˜FñˆÊ¬ì∆ñÁWBÊ÷S“&∆'V“"÷Ü∆VÊwFÉ“#c"∆ó7C“'6Ü&VDfˆ∆FW$∆'V‘Ê÷W2#„¬ˆ∆&V√„∆FF∆ó7BñC“'6Ü&VDfˆ∆FW$∆'V‘Ê÷W2#„¬ˆFF∆ó7C‚r∞¢s«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#ÂW∆ˆC¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7B'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7BÊ÷W3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇvFF∆ó7Brì∞¢f˜"Ü6ˆÁ7BVÁG'íˆb∆'V◊2ñÊ÷W2ÊVÊBÜÊWr˜Fñˆ‚ÜVÁG'íÊÊ÷R∆VÁG'íÊÊ÷Ríì∞¢f˜&“ÊV∆V÷VÁG2Ê∆'V“Áf«VS÷∆'V◊2ÊfñÊBÜVÁG'ì”ÊVÁG'íÊ∂Wì””÷∆'V“ìÚÊÊ÷W«∆∆'V”∞¢∆WBW∆ˆFVDfñ∆R«W∆ˆFVEW&√∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VG««7FFRÁW6W#ÚÊñB”◊W6W$ñG«¬ó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'íríó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“uW∆ˆFñÊ~(
bs∞¢G'ó∞¢6ˆÁ7BFóF∆S÷f˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VRÁG&ñ“Çì∞¢ñbÇFóF∆RóFá&˜rÊWrW'&˜"ÇtVÁFW"FóF∆R‚rì∞¢6ˆÁ7Bfñ∆S÷f˜&“ÊV∆V÷VÁG2Êñ÷vRÊfñ∆W5≥“∆WáC÷6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Rì∞¢ñbÜfñ∆R”◊W∆ˆFVDfñ∆Ró∞¢6ˆÁ7B÷VFñ◊6"Á7F˜&vRÊg&ˆ“Çw˜7B÷÷VFñrí«FÉ◊W6W$ñB≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B∂W'&˜'”÷vóB÷VFñÁW∆ˆBáFÇ∆fñ∆R«∂66ÜT6ˆÁG&ˆ√¢s3cr«W6W'C¶f«6R∆6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢W∆ˆFVEW&√÷÷VFñÊvWEV&∆ñ5W&¬áFÇíÊFFÁV&∆ñ5W&√∞¢W∆ˆFVDfñ∆S÷fñ∆S∞¢–¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñG«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∞¢6ˆÁ7B∆'V‘Ê÷S÷f˜&“ÊV∆V÷VÁG2Ê∆'V“Áf«VRÁG&ñ“ÇíÁ&W∆6RÇı«2≤ˆr¬rrì∞¢6ˆÁ7B∆'V‘∂Wì÷∆'V‘Ê÷RÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7B÷WFFF◊∂÷VFñ˜W&√ßW∆ˆFVEW&¬∆÷VFñ˜W&«3•∑W∆ˆFVEW&≈◊”∞¢ñbÜ∆'V‘Ê÷Ró∂÷WFFFÁ6Ü&VEˆfˆ∆FW%ˆ∆'V”÷∆'V‘Ê÷S∂÷WFFFÁ6Ü&VEˆfˆ∆FW%ˆ∆'V’ˆ∂Wì÷∆'V‘∂Wì∑–¢vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ6ˆ÷◊VÊóGîñBí≤r˜˜7G2r¬uı5Br«∑FóF∆R∆&ˆGì¢rr∆∂ñÊC¢vñ÷vRr∆÷WFFF“ì∞¢ñbÜó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'íríbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó6Ü&VDfˆ∆FW%6V∆V7Fñˆ„◊∂6ˆ÷◊VÊóGîñB«W6W$ñB∆∆'V”¶∆'V‘∂Wó”∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢Fˆ7BÇtñ÷vRFFVBFÚ6Ü&VBfˆ∆FW"‚rì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBó∞¢fˆñB&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2ÇíÊ6F6ÇÇÇì”Á∂ñbÜó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ˆ÷◊VÊóGîñB¬vv∆∆W'íríó&VÊFW$6ˆ÷◊VÊóGíÇì∑“ì∞¢–¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜFñ∆ˆrÊ˜V‚ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–†¶7ñÊ2gVÊ7Fñˆ‚7&VFU˜7BÜRó∞¢RÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7B6ˆ÷◊VÊóGîñC◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«W6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇ6ˆ÷◊VÊóGîñG«¬W6W$ñBó&WGW&„∞¢6ˆÁ7B7V&÷ó76ñˆ‰∂Wì÷6ˆ÷◊VÊóGï˜7E7V&÷ó76ñˆ‰∂WíáW6W$ñB∆6ˆ÷◊VÊóGîñBì∞¢6ˆÁ7Bf˜&”÷RÊ7W'&VÁEF&vWC∞¢ñbáVÊFñÊt6ˆ÷◊VÊóGï˜7G2ÊÜ2á7V&÷ó76ñˆ‰∂Wíó«∆f˜&“ÊFF6WBÁV&∆ó6ÜVBó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7BV&∆ó6ÑW'&˜#÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊˜7B◊V&∆ó6Ç÷W'&˜%“rì∞¢V&∆ó6ÑW'&˜"ÁFWáD6ˆÁFVÁC“rs∞¢VÊFñÊt6ˆ÷◊VÊóGï˜7G2ÊFBá7V&÷ó76ñˆ‰∂Wíì∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“uV&∆ó6ÜñÊ~(
bs∞¢G'ó∞¢6ˆÁ7BFóF∆S“BÇw˜7EFóF∆RríÁf«VRÁG&ñ“Çí∆&ˆGì“BÇw˜7D&ˆGíríÁf«VRÁG&ñ“Çì∞¢6ˆÁ7B∂ñÊC“BÇw˜7EGóRríÁf«VR∆÷WFFF◊∑“∆fñ∆W3‘'&íÊg&ˆ“ÇBÇw˜7Dñ÷vRrìÚÊfñ∆W7«≈µ“ì∞¢ñbÇFóF∆RóFá&˜rÊWrW'&˜"ÇtVÁFW"FóF∆R‚rì∞¢ñbÜfñ∆W2Ê∆VÊwFÉ„RóFá&˜rÊWrW'&˜"Çuñ˜R6‚GF6ÇWFÚRñ÷vW2FÚˆÊR˜7B‚rì∞¢ñbÜ∂ñÊC””“vñ÷vRrbbfñ∆W2Ê∆VÊwFÇóFá&˜rÊWrW'&˜"Çt6Üˆ˜6RB∆V7BˆÊRñ÷vRf˜"‚ñ÷vR˜7B‚rì∞¢6ˆÁ7BGF6Ü÷VÁG3÷fñ∆W2Ê÷Üfñ∆S”‚á∂fñ∆R∆WáC¶6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Ró“íì∞¢ñbÜ∂ñÊC””“wˆ∆¬ró∞¢÷WFFFÊ˜FñˆÁ3◊˜7D˜FñˆÁ2Çì∞¢ñbÜ÷WFFFÊ˜FñˆÁ2Ê∆VÊwFÉ√"óFá&˜rÊWrW'&˜"ÇtFBB∆V7BGvÚˆ∆¬˜FñˆÁ2‚rì∞¢ñbÜ÷WFFFÊ˜FñˆÁ2Ê∆VÊwFÉ„ÇóFá&˜rÊWrW'&˜"Çtˆ∆¬6‚ÜfRWFÚVñváB˜FñˆÁ2‚rì∞¢–¢ñbÜ∂ñÊC””“wVó¢rñ÷WFFFÁVW7FñˆÁ3◊&VEVó•VW7FñˆÁ2Çì∞¢ÚÚ&WW6R6ˆ◊∆WFVBW∆ˆG2vÜV‚FÜR÷V÷&W"&WG&ñW2g&ˆ“FÜó26ˆ◊˜6W"‡¢∆WBW∆ˆG3÷6ˆ÷◊VÊóGï˜7EW∆ˆG2ÊvWBÜf˜&“ì∞¢ñbáW∆ˆG3ÚÊ∂Wí”◊7V&÷ó76ñˆ‰∂Wíó∞¢W∆ˆG3◊∂∂Wìß7V&÷ó76ñˆ‰∂Wí«W&«3¶ÊWrvV¥÷Çó”∞¢6ˆ÷◊VÊóGï˜7EW∆ˆG2Á6WBÜf˜&“«W∆ˆG2ì∞¢–¢6ˆÁ7BW&«3’µ”∞¢6ˆÁ7B÷VFñ◊6"Á7F˜&vRÊg&ˆ“Çw˜7B÷÷VFñrì∞¢f˜"Ü6ˆÁ7B∂fñ∆R∆WáG“ˆbGF6Ü÷VÁG2ó∞¢∆WBW&√◊W∆ˆG2ÁW&«2ÊvWBÜfñ∆Rì∞¢ñbÇW&¬ó∞¢6ˆÁ7BFÉ◊W6W$ñB≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B∂W'&˜#ßW∆ˆDW'&˜'”÷vóB÷VFñÁW∆ˆBáFÇ∆fñ∆R«∂66ÜT6ˆÁG&ˆ√¢s3cr«W6W'C¶f«6R∆6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbáW∆ˆDW'&˜"óFá&˜rW∆ˆDW'&˜#∞¢W&√÷÷VFñÊvWEV&∆ñ5W&¬áFÇíÊFFÁV&∆ñ5W&√∞¢W∆ˆG2ÁW&«2Á6WBÜfñ∆R«W&¬ì∞¢–¢W&«2ÁW6ÇáW&¬ì∞¢–¢ñbáW&«2Ê∆VÊwFÇó∂÷WFFFÊ÷VFñ˜W&«3◊W&«3∂÷WFFFÊ÷VFñ˜W&√◊W&«5≥”∑–¢vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ6ˆ÷◊VÊóGîñBí≤r˜˜7G2r¬uı5Br«∑FóF∆R∆&ˆGí∆∂ñÊB∆÷WFFF“ì∞¢6ˆ÷◊VÊóGï˜7EW∆ˆG2ÊFV∆WFRÜf˜&“ì∞¢f˜&“ÊFF6WBÁV&∆ó6ÜVC“wG'VRs∞¢f˜&“ÊFó7F6ÑWfVÁBÜÊWr7W7Fˆ‘WfVÁBÇv6ˆ÷◊VÊóGí◊˜7B◊V&∆ó6ÜVBr«∂FWFñ√¶∂ñÊG“íì∞¢Fˆ7BÇuñ˜W"r∂∂ñÊB≤rÜ2&VV‚V&∆ó6ÜVB‚rì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢G'ó∞¢ñbá7FFRÊ6ˆ÷◊VÊóGïF#””“v6ˆ◊˜6RrñvóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv∆FW7Brì∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2Çì∞¢–¢6F6ÇÜW'&˜"ó∞¢6ˆÁ6ˆ∆RÁv&‚ÇuV&∆ó6ÜVB˜7C≤6ˆ÷◊VÊóGífVVB&Vg&W6Çfñ∆VBr∆W'&˜"ì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÊ6ˆ÷◊VÊóGïF#””“v∆FW7Bró∞¢7FFRÊ6ˆ÷◊VÊóGîfVVDW'&˜#÷W'&˜#∞¢&VÊFW$6ˆ÷◊VÊóGíÇì∞¢–¢–¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜf˜&“Êó46ˆÊÊV7FVBóV&∆ó6ÑW'&˜"ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢V«6RFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢–¢fñÊ∆«ó∞¢VÊFñÊt6ˆ÷◊VÊóGï˜7G2ÊFV∆WFRá7V&÷ó76ñˆ‰∂Wíì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢6ˆÁ7B7W'&VÁDf˜&”“BÇw˜7Df˜&“rì∞¢ñbÜ7W'&VÁDf˜&“bb7W'&VÁDf˜&“ÊFF6WBÁV&∆ó6ÜVBó∞¢6ˆÁ7B7W'&VÁD'WGFˆ„÷7W'&VÁDf˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢7W'&VÁD'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢7W'&VÁD'WGFˆ‚ÁFWáD6ˆÁFVÁC“uV&∆ó6ÇFÚ6ˆ÷◊VÊóGís∞¢–¢–¢–ß–†¶6ˆÁ7BVÊFñÊu˜7Ef˜FW3÷ÊWr6WBÇì∞¶7ñÊ2gVÊ7Fñˆ‚f˜FTˆÂ˜7BÜñB∆˜Fñˆ‰ñÊFWÇ∆'WGFˆ‚ó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢ñbÇW6W$ñG«¬6ˆ÷◊VÊóGíó&WGW&„∞¢6ˆÁ7B∂Wì◊W6W$ñB≤s¢r∂ñC∞¢ñbáVÊFñÊu˜7Ef˜FW2ÊÜ2Ü∂Wííó&WGW&„∞¢VÊFñÊu˜7Ef˜FW2ÊFBÜ∂Wíì∞¢6ˆÁ7B˜FñˆÁ3‘'&íÊg&ˆ“Ü'WGFˆ‚Ê6∆˜6W7BÇrÁˆ∆¬÷˜FñˆÁ2rìÚÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊f˜FR◊˜7E”¶VÊ&∆VBró«≈µ“ì∞¢f˜"Ü6ˆÁ7B˜Fñˆ‚ˆb˜FñˆÁ2ñ˜Fñˆ‚ÊFó6&∆VC◊G'VS∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBá”ÁÊñC””÷ñBì∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóBíÇr˜˜7G2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤r˜f˜FRr¬uı5Br«∂˜FñˆÂˆñÊFWÉ¶˜Fñˆ‰ñÊFWá“ì∞¢6ˆÁ7Bó5Vó£◊˜7CÚÊ∂ñÊC””“wVó¢s∞¢ñbÜó5Vó¢óFˆ7Bá&W7V«BÊ6˜'&V7CÚt6˜'&V7BÁ7vW"s¢tÊ˜BVóFR(	BG'íÊ˜FÜW"Á7vW"‚rì∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíó∞¢G'ó∂vóB&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2Çì∑–¢6F6ÇÜW'&˜"ó∑Fˆ7BÇÜó5Vó£ÚtÁ7vW"7V&÷óGFVB‚s¢uf˜FR&V6˜&FVB‚rí≤r6˜V∆BÊ˜B&Vg&W6ÇFÜR6ˆ÷◊VÊóGífVVC¢r∂W'&˜%FWáBÜW'&˜"íì∑–¢–¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∞¢VÊFñÊu˜7Ef˜FW2ÊFV∆WFRÜ∂Wíì∞¢f˜"Ü6ˆÁ7B˜Fñˆ‚ˆb˜FñˆÁ2ñ˜Fñˆ‚ÊFó6&∆VC÷f«6S∞¢–ß–¶6ˆÁ7BVÊFñÊuVó§GFV◊G3÷ÊWr6WBÇì∞¶gVÊ7Fñˆ‚&ñÊEVó•∆íÜf˜&“ó∞¢6ˆÁ7B7FW3‘'&íÊg&ˆ“Üf˜&“ÁVW'ï6V∆V7F˜$∆¬ÇrÁVó¢◊'V‚◊VW7Fñˆ‚ríì∞¢6ˆÁ7B6WGW÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊6WGW“rì∞¢6ˆÁ7B7F'C÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊7F'E“rì∞¢6ˆÁ7B÷ˆFU6V∆V7C÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷÷ˆFU“rì∞¢6ˆÁ7BGFV◊E7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷GFV◊B◊7FGW5“rì∞¢6ˆÁ7B6∆ˆ6≥÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷6∆ˆ6µ“rì∞¢6ˆÁ7B∆ì÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊∆ï“rì∞¢6ˆÁ7B&6≥÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷&6µ“rì∞¢6ˆÁ7BÊWáC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢÷ÊWáE“rì∞¢6ˆÁ7B7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢∆WBñÊFWÉ”∞¢∆WB6V6ˆÊG3”∞¢∆WBFVF∆ñÊS”∞¢∆WBFñ÷W#∞†¢gVÊ7Fñˆ‚7F˜Fñ÷W"Çó∞¢6∆V%Fñ÷V˜WBáFñ÷W"ì∞¢FVF∆ñÊS”∞¢–†¢gVÊ7Fñˆ‚Wáó&TGFV◊BÇó∞¢7F˜Fñ÷W"Çì∞¢f˜"Ü6ˆÁ7BñÁWBˆbf˜&“ÁVW'ï6V∆V7F˜$∆¬ÇvñÁWE∑GóS“'&FñÚ%“ríññÁWBÊ6ÜV6∂VC÷f«6S∞¢∆íÊÜñFFV„◊G'VS∞¢6WGWÊÜñFFV„÷f«6S∞¢GFV◊E7FGW2ÁFWáD6ˆÁFVÁC“uFñ÷R&‚˜WB‚7F'BÊWrGFV◊BFÚG'ívñ‚‚s∞¢7F'BÊfˆ7W2Çì∞¢–†¢gVÊ7Fñˆ‚6ÜV6¥FVF∆ñÊRÇó∞¢ñbÇFVF∆ñÊW««W&f˜&÷Ê6RÊÊ˜rÇì∆FVF∆ñÊRó&WGW&‚G'VS∞¢Wáó&TGFV◊BÇì∞¢&WGW&‚f«6S∞¢–†¢gVÊ7Fñˆ‚Fñ6≤Çó∞¢ñbÇf˜&“Êó46ˆÊÊV7FVBó∑7F˜Fñ÷W"Çì∑&WGW&„∑–¢ñbÇ6ÜV6¥FVF∆ñÊRÇíó&WGW&„∞¢6∆ˆ6≤ÁFWáD6ˆÁFVÁC‘÷FÇÊ6Vñ¬ÇÜFVF∆ñÊR◊W&f˜&÷Ê6RÊÊ˜rÇííÛí≤r6V6ˆÊG2∆VgBs∞¢Fñ÷W#◊6WEFñ÷V˜WBáFñ6≤√ì∞¢–†¢gVÊ7Fñˆ‚6Ü˜uVW7Fñˆ‚Çó∞¢7F˜Fñ÷W"Çì∞¢7FW2Êf˜$V6ÇÇá7FW∆íì”Á∑7FWÊÜñFFV„÷í”÷ñÊFWÉ∑“ì∞¢f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊&ˆw&W75“ríÁFWáD6ˆÁFVÁC“uVW7Fñˆ‚r≤ÜñÊFWÇ≥í≤rˆbr∑7FW2Ê∆VÊwFÉ∞¢&6≤ÊÜñFFV„÷ñÊFWÉ”””««6V6ˆÊG3„∞¢ÊWáBÊÜñFFV„÷ñÊFWÉ””◊7FW2Ê∆VÊwFÇ”∞¢7V&÷óBÊÜñFFV„“ÊWáBÊÜñFFV„∞¢6∆ˆ6≤ÊÜñFFV„◊6V6ˆÊG3”””∞¢ñbá6V6ˆÊG2ó∞¢FVF∆ñÊS◊W&f˜&÷Ê6RÊÊ˜rÇí∑6V6ˆÊG2£∞¢Fñ6≤Çì∞¢–¢6ˆÁ7B7W'&VÁC◊7FW5∂ñÊFWÖ”∞¢Ü7W'&VÁBÁVW'ï6V∆V7F˜"ÇvñÁWC¶6ÜV6∂VBró«∆7W'&VÁBÁVW'ï6V∆V7F˜"ÇvñÁWBríìÚÊfˆ7W2Çì∞¢–†¢7F'BÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7B÷ˆFS÷÷ˆFU6V∆V7BÁf«VS∞¢6V6ˆÊG3÷÷ˆFS””“vÜV∆¬sÛS¶÷ˆFS””“wFñ÷VBsÛ£∞¢f˜"Ü6ˆÁ7B∆&V¬ˆbf˜&“ÁVW'ï6V∆V7F˜$∆¬ÇrÁVó¢◊'V‚÷˜Fñˆ‚7‚ríó∞¢∆&V¬Á7Gñ∆RÁ&˜FFS÷÷ˆFS””“vÜV∆¬sÚsÉFVrs¢rs∞¢∆&V¬Á7Gñ∆RÊFó7∆ì÷÷ˆFS””“vÜV∆¬sÚvñÊ∆ñÊR÷&∆ˆ6≤s¢rs∞¢–¢ñÊFWÉ”∞¢GFV◊E7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢6WGWÊÜñFFV„◊G'VS∞¢∆íÊÜñFFV„÷f«6S∞¢6Ü˜uVW7Fñˆ‚Çì∞¢”∞¢&6≤ÊˆÊ6∆ñ6≥“Çì”Á∂ñbÜñÊFWÉ„bb6V6ˆÊG2ó∂ñÊFWÇ“”∑6Ü˜uVW7Fñˆ‚Çì∑◊”∞¢ÊWáBÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbÜÊWáBÊÜñFFVÁ«¬6ÜV6¥FVF∆ñÊRÇíó&WGW&„∞¢ñbÇ7FW5∂ñÊFWÖ“ÁVW'ï6V∆V7F˜"ÇvñÁWC¶6ÜV6∂VBríó∞¢7FW5∂ñÊFWÖ“ÁVW'ï6V∆V7F˜"ÇvñÁWBrìÚÁ&W˜'Ef∆ñFóGíÇì∞¢&WGW&„∞¢–¢ñÊFWÇ≤≥∞¢6Ü˜uVW7Fñˆ‚Çì∞¢”∞¢f˜&“ÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbá∆íÊÜñFFVÁ«∆ñÊFWÇ”◊7FW2Ê∆VÊwFÇ”«¬6ÜV6¥FVF∆ñÊRÇíó&WGW&„∞¢7F˜Fñ÷W"Çì∞¢6∆ˆ6≤ÊÜñFFV„◊G'VS∞¢fˆñB7V&÷óEVó¢ÜWfVÁB∆f˜&“ÊFF6WBÁVó•7V&÷óBì∞¢“ì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚˜VÂVó•&Ê∂ñÊw2ÜñBó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇuVó¢&Ê∂ñÊw2r¿¢s«6∆73“&ÜñÁB#‰ˆÊ«íñ˜W"fó'7BGFV◊B6˜VÁG2‚&WF∂W2&Rf˜"&7Fñ6R„¬˜„«&ˆ∆S“'7FGW2#‰∆ˆFñÊr&Ê∂ñÊw>(
c¬˜„∆ˆ¬FF◊Vó¢◊&Ê∂ñÊr÷∆ó7C„¬ˆˆ√‚rì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2ÇvvWE˜˜7E˜Vó•˜&Ê∂ñÊw2r«∑˜˜7EˆñC¶ñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇFñ∆ˆrÊ˜VÁ««7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁC÷FFÊ∆VÊwFÉÚrs¢tÊÚ&Ê∂VBGFV◊G2ñWB‚s∞¢6ˆÁ7B∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊Vó¢◊&Ê∂ñÊr÷∆ó7E“rì∞¢f˜"Ü6ˆÁ7B&˜rˆbFFó∞¢6ˆÁ7BóFV”÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆írì∞¢óFV“ÁFWáD6ˆÁFVÁC“r2r∑&˜rÁ∆6R≤r+rr∑&˜rÁW6W&Ê÷R≤r+rr∑&˜rÁ66˜&R≤rÚr∑&˜rÁF˜F√∞¢∆ó7BÊVÊBÜóFV“ì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊W6W$ñBó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢–ß–†¶7ñÊ2gVÊ7Fñˆ‚7V&÷óEVó¢ÜWfVÁB∆ñBó∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7Bf˜&”÷WfVÁBÊ7W'&VÁEF&vWC∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢6ˆÁ7B6V7Fñˆ„◊7FFRÊ6ˆ÷◊VÊóGïF#∞¢6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBá”ÁÊñC””÷ñBì∞¢6ˆÁ7BVW7FñˆÁ3◊˜7CÚÊ÷WFFFÚÁVW7FñˆÁ7«≈µ”∞¢ñbÇW6W$ñG«¬6ˆ÷◊VÊóGó«¬VW7FñˆÁ2Ê∆VÊwFÇó&WGW&„∞¢6ˆÁ7B∂Wì◊W6W$ñB≤s¢r∂ñC∞¢ñbáVÊFñÊuVó§GFV◊G2ÊÜ2Ü∂Wííó&WGW&„∞¢6ˆÁ7BÁ7vW'3’µ”∞¢f˜"Ü∆WBì”∂ì«VW7FñˆÁ2Ê∆VÊwFÉ∂í≤≤ó∞¢6ˆÁ7B6Üˆñ6S÷f˜&“ÁVW'ï6V∆V7F˜"ÇvñÁWE∂Ê÷S“'Vó¢÷Á7vW"“r∂í≤r%”¶6ÜV6∂VBrì∞¢ñbÇ6Üˆñ6Ró∑Fˆ7BÇtÁ7vW"WfW'íVW7Fñˆ‚&Vf˜&R7V&÷óGFñÊr‚rì∑&WGW&„∑–¢Á7vW'2ÁW6ÇÑÁV÷&W"Ü6Üˆñ6RÁf«VRíì∞¢–¢6ˆÁ7B'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢VÊFñÊuVó§GFV◊G2ÊFBÜ∂Wíì∞¢ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“u66˜&ñÊ~(
bs∑–¢G'ó∞¢6ˆÁ7B&W7V«C÷vóBíÇr˜˜7G2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤r˜Vó¢◊7V&÷óBr¬uı5Br«∂Á7vW'7“ì∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñG««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGíó&WGW&„∞¢7FFRÁVó•&W7V«G5∂ñE”◊&W7V«C∞¢ñbá7FFRÊ6ˆ÷◊VÊóGïF#””◊6V7Fñˆ‚bb7FFRÊ÷ÊvW$˜V‚bbBÇv6∆˜6T∆ˆ6≈&ˆfñ∆RríbbBÇv&6¥6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGíÇì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W$ñBóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢÷fñÊ∆«ó∞¢VÊFñÊuVó§GFV◊G2ÊFV∆WFRÜ∂Wíì∞¢ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“u7V&÷óBVó¢s∑–¢–ß–†¶gVÊ7Fñˆ‚˜V‰÷V÷&W$÷ˆFW&Fñˆ‚áÊV¬∆6ˆ÷◊VÊóGí«W6W$ñB∆Ê÷Ró∞¢6ˆÁ7BG&ñvvW#◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî÷V÷&W$÷ˆFW&Fñˆ‚rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñC∞¢ñbÇ7W'&VÁBÇó«¬BÇv÷V÷&W$÷ˆFW&Fñˆ‰Fñ∆ˆrríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v÷V÷&W$÷ˆFW&Fñˆ‰Fñ∆ˆrs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v÷V÷&W$÷ˆFW&FñˆÂFóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“&÷V÷&W$÷ˆFW&FñˆÂFóF∆R#‚r∂W66TÖD‘¬ÜÊ÷Rí≤s¬ˆÉ#‚r∞¢s∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&6∆˜6R"WFˆfˆ7W3‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”‚r∞¢s∆Fób6∆73“&÷V÷&W"÷÷ˆFW&Fñˆ‚÷7FñˆÁ2#„∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“&'WGFˆ‚"FF÷÷V÷&W"÷Üó7F˜'í&ñ÷WáÊFVC“&f«6R#ÂfñWr÷ˆFW&Fñˆ‚Üó7F˜'ì¬ˆ'WGFˆ„„¬ˆFóc‚r∞¢s«6V7Fñˆ‚ñC“&÷V÷&W$÷ˆFW&Fñˆ‰Üó7F˜'í"ÜñFFV„„¬˜6V7Fñˆ„‚s∞¢∆WB7Fñˆ„÷ÁV∆√∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢G&ñvvW#ÚÊfˆ7W2Çì∞¢ñbÜ7Fñˆ„””“vÜñFR◊&ˆfñ∆Rw«∆7Fñˆ„””“w&W7F˜&R◊&ˆfñ∆RrófˆñB6ÜÊvT6ˆ÷◊VÊóGï&ˆfñ∆Ufó6ñ&ñ∆óGíÜ6ˆ÷◊VÊóGí«W6W$ñB∆7Fñˆ„””“vÜñFR◊&ˆfñ∆Rrì∞¢ñbÜ7Fñˆ„””“w7G&ñ∂RrófˆñB7G&ñ∂T6ˆ÷◊VÊóGî÷V÷&W"Ü6ˆ÷◊VÊóGí«W6W$ñBì∞¢ñbÜ7Fñˆ„””“v&‚w«∆7Fñˆ„””“wVÊ&‚rófˆñB6WD÷V÷&W$&ÊÊVBáW6W$ñB∆7Fñˆ„””“v&‚rì∞¢“«∂ˆÊ6SßG'VW“ì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÁF&vWC””÷Fñ∆ˆrñFñ∆ˆrÊ6∆˜6RÇì∑“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞¢6ˆÁ7BÜó7F˜'î'WGFˆ„÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷÷V÷&W"÷Üó7F˜'ï“rì∞¢6ˆÁ7BÜó7F˜'ì÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çr6÷V÷&W$÷ˆFW&Fñˆ‰Üó7F˜'írì∞¢Üó7F˜'î'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢Üó7F˜'íÊÜñFFV„“Üó7F˜'íÊÜñFFV„∞¢Üó7F˜'î'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇÜó7F˜'íÊÜñFFV‚íì∞¢ñbÜÜó7F˜'íÊÜñFFV‚ó&WGW&„∞¢Üó7F˜'íÁFWáD6ˆÁFVÁC“t∆ˆFñÊr÷ˆFW&Fñˆ‚Üó7F˜'û(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv÷ˆFW&FñˆÂˆ7FñˆÁ2ríÁ6V∆V7BÇv7Fñˆ‚∆FWFñ«2∆7&VFVEˆBrê¢ÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGíÊñBíÊWÇwF&vWE˜W6W%ˆñBr«W6W$ñBíÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Üó7F˜'íÊñÊÊW$ÖD‘√“ÜFF«≈µ“íÊ÷á&˜s”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬á&˜rÊ7Fñˆ‚Á&W∆6T∆¬ÇuÚr¬rríí∞¢s¬ˆ#„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬ÜÊWrFFRá&˜rÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬˜„«‚r∂W66TÖD‘¬á&˜rÊFWFñ«2í≤s¬˜„¬ˆFóc„¬ˆFóc‚p¢íÊ¶ˆñ‚Çrró«¬s«6∆73“&V◊Gí#‰ÊÚ÷ˆFW&Fñˆ‚Üó7F˜'íf˜"FÜó2÷V÷&W"„¬˜‚s∞¢÷6F6ÇÜW'&˜"ó∂Üó7F˜'íÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢“ì∞¢ñbáW6W$ñC””◊7FFRÁW6W#ÚÊñBó&WGW&„∞¢fˆñBÜ7ñÊ2Çì”Á∞¢G'ó∞¢6ˆÁ7B∂÷V÷&W'6Üó∆&Â7FGW2«fó6ñ&ñ∆óGï”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ÷V÷&W'2ríÁ6V∆V7BÇw&ˆ∆RríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGíÊñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇí¿¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ&Á2ríÁ6V∆V7BÇvf˜&÷W%˜&ˆ∆R∆Wáó&W5ˆBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ˆ÷◊VÊóGíÊñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇí¿¢6"Á'2Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆó5ˆÜñFFV‚r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜W6W%ˆñCßW6W$ñG“ê¢“ì∞¢ñbÜ÷V÷&W'6ÜóÊW'&˜'«∆&Â7FGW2ÊW'&˜'««fó6ñ&ñ∆óGíÊW'&˜"óFá&˜r÷V÷&W'6ÜóÊW'&˜'«∆&Â7FGW2ÊW'&˜'««fó6ñ&ñ∆óGíÊW'&˜#∞¢6ˆÁ7B&„÷&Â7FGW2ÊFF∆&ÊÊVC“&‚bbÇ&‚ÊWáó&W5ˆG«ƒFFRÁ'6RÜ&‚ÊWáó&W5ˆBì‰FFRÊÊ˜rÇíì∞¢6ˆÁ7B&ˆ∆S÷&ÊÊVCˆ&‚Êf˜&÷W%˜&ˆ∆S¶÷V÷&W'6ÜóÊFFÚÁ&ˆ∆S∞¢ñbÇFñ∆ˆrÊ˜VÁ«¬7W'&VÁBÇó«¬&ˆ∆W««&ˆ∆S””“v˜vÊW"w««W6W$ñC””÷6ˆ÷◊VÊóGíÊ˜vÊW%ˆñG«¿¢&ˆ∆S””“v÷ˆBrbg7FFRÁW6W#ÚÊñB”÷6ˆ÷◊VÊóGíÊ˜vÊW%ˆñBó&WGW&„∞¢6ˆÁ7B7FñˆÁ3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇrÊ÷V÷&W"÷÷ˆFW&Fñˆ‚÷7FñˆÁ2rì∞¢7FñˆÁ2ÊñÁ6W'DF¶6VÁDÖD‘¬Çv&Vf˜&VVÊBr¬Ü&ÊÊVCÚrs¢s∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“&'WGFˆ‚"FF÷÷V÷&W"◊6Ê7Fñˆ„“'7G&ñ∂R#‰ó77VR7G&ñ∂S¬ˆ'WGFˆ„‚rí∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B"GóS“&'WGFˆ‚"FF÷÷V÷&W"◊6Ê7Fñˆ„“"r≤Ü&ÊÊVCÚwVÊ&‚s¢v&‚rí≤r#‚r≤Ü&ÊÊVCÚt∆ñgB&‚s¢t&‚÷V÷&W"rí≤s¬ˆ'WGFˆ„‚rì∞¢ñbÇ&ÊÊVBñ7FñˆÁ2ÊñÁ6W'DF¶6VÁDÖD‘¬Çv&Vf˜&VVÊBr«fó6ñ&ñ∆óGíÊFF¢Ús∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷÷V÷&W"◊6Ê7Fñˆ„“'&W7F˜&R◊&ˆfñ∆R#Â&W7F˜&R&ˆfñ∆S¬ˆ'WGFˆ„‚p¢¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷÷V÷&W"◊6Ê7Fñˆ„“&ÜñFR◊&ˆfñ∆R#‰ÜñFR&ˆfñ∆S¬ˆ'WGFˆ„‚rì∞¢7FñˆÁ2ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷V÷&W"◊6Ê7FñˆÂ“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢7Fñˆ„÷'WGFˆ‚ÊFF6WBÊ÷V÷&W%6Ê7Fñˆ„∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢“íì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜFñ∆ˆrÊ˜V‚bf7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢–¢“íÇì∞ß–¶7ñÊ2gVÊ7Fñˆ‚6ÜÊvT6ˆ÷◊VÊóGï&ˆfñ∆Ufó6ñ&ñ∆óGíÜ6ˆ÷◊VÊóGí«W6W$ñB∆ÜñFRó∞¢6ˆÁ7B7F˜"“7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B7W'&VÁB“Çí”‚7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGì””÷6ˆ÷◊VÊóGíbg7FFRÁW6W#ÚÊñC””÷7F˜#∞¢6ˆÁ7B&V6ˆ‚“vóBvó&VDFñ∆ˆrÜÜñFSÚu&V6ˆ‚f˜"ÜñFñÊrFÜó26ˆ÷◊VÊóGí&ˆfñ∆Rs¢u&V6ˆ‚f˜"&W7F˜&ñÊrFÜó26ˆ÷◊VÊóGí&ˆfñ∆Rr«∞¢ñÁWCßG'VR∆◊V«Fñ∆ñÊSßG'VR∆÷Ñ∆VÊwFÉ£S∆FÊvW#¶ÜñFP¢“ì∞¢ñbá&V6ˆ„””÷ÁV∆««¬7W'&VÁBÇíó&WGW&„∞¢ñbÇ&V6ˆ‚ÁG&ñ“Çíó∑Fˆ7BÇtVÁFW"÷ˆFW&Fñˆ‚&V6ˆ‚‚rì∑&WGW&„∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ6ˆ÷◊VÊóGï˜&ˆfñ∆UˆÜñFFV‚r«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜W6W%ˆñCßW6W$ñB«ˆÜñFFV„¶ÜñFR«˜&V6ˆ„ß&V6ˆ‚ÁG&ñ“Çê¢“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fˆ7BÜÜñFSÚt6ˆ÷◊VÊóGí&ˆfñ∆RÜñFFV‚‚s¢t6ˆ÷◊VÊóGí&ˆfñ∆R&W7F˜&VB‚rì∞¢ñbÜ7W'&VÁBÇíbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC””◊W6W$ñBñvóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ˆ÷◊VÊóGíÊñBì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚7G&ñ∂T6ˆ÷◊VÊóGî÷V÷&W"Ü6ˆ÷◊VÊóGí«W6W$ñBó∞¢6ˆÁ7B&V6ˆ„÷vóBvó&VDFñ∆ˆrÇu&V6ˆ‚f˜"FÜR7G&ñ∂Rr«∂ñÁWCßG'VR∆◊V«Fñ∆ñÊSßG'VR∆÷Ñ∆VÊwFÉ£S∆FÊvW#ßG'VW“ì∞¢ñbá&V6ˆ„””÷ÁV∆«««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”÷6ˆ÷◊VÊóGíÊñBó&WGW&„∞¢ñbÇ&V6ˆ‚ÁG&ñ“Çíó∑Fˆ7BÇtVÁFW"&V6ˆ‚FÚó77VR7G&ñ∂R‚rì∑&WGW&„∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çvó77VUˆ6ˆ÷◊VÊóGï˜7G&ñ∂Rr«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ˆ÷◊VÊóGíÊñB«˜W6W%ˆñCßW6W$ñB«˜&V6ˆ„ß&V6ˆ‚ÁG&ñ“Çó“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fˆ7BÇu7G&ñ∂R&V6˜&FVBÊB÷V÷&W"Ê˜FñfñVB‚rì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶gVÊ7Fñˆ‚÷ÊvT6ˆ÷◊VÊóGï&ˆfñ∆UFóF∆W2Ü&FvW2∆6ñB«W6W$ñB∆Ê÷R«FóF∆W2∆6‰76ñv„◊G'VRí∞¢6ˆÁ7B˜v„◊W6W$ñC””◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt÷ÊvRFóF∆W2r∆«‚G∂W66TÖD‘¬ÜÊ÷Ró”¬˜„«V¬6∆73“&6ˆ÷◊VÊóGí◊FóF∆R÷VFóF˜"÷∆ó7B#„¬˜V√‚G∂6‰76ñv„Ús∆f˜&”„∆∆&V√‰ÊWrFóF∆R∆ñÁWBÊ÷S“'FóF∆R"÷Ü∆VÊwFÉ“#C"&WVó&VC„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í6÷∆¬#‰FBFóF∆S¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rw”«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜Êì∞¢6ˆÁ7B∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇwV¬rí∆f˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí«7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢∆WB'W7ì÷f«6S∞¢6ˆÁ7BF&∆S“Çì”Á6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆U˜FóF∆W2rì∞¢6ˆÁ7B&VÊFW#“Çì”Á∞¢&FvW2ÊñÊÊW$ÖD‘√◊FóF∆W2Ê÷áFóF∆S”Ê∆∆ì‚G∂W66TÖD‘¬áFóF∆Ró”¬ˆ∆ìÊíÊ¶ˆñ‚Çrrì∞¢&FvW2ÊÜñFFV„“FóF∆W2Ê∆VÊwFÉ∞¢∆ó7BÊñÊÊW$ÖD‘√◊FóF∆W2Ê÷ÇáFóF∆R∆ñÊFWÇì”Ê∆∆ì„«7„‚G∂W66TÖD‘¬áFóF∆Ró”¬˜7„‚G∂˜v„ˆ∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷÷˜fS“"”"FF÷ñÊFWÉ“"G∂ñÊFWá“"&ñ÷∆&V√“$÷˜fRFóF∆RW"G∂ñÊFWÉ”””ÚvFó6&∆VBs¢rw”Ó(i¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷÷˜fS“#"FF÷ñÊFWÉ“"G∂ñÊFWá“"&ñ÷∆&V√“$÷˜fRFóF∆RF˜v‚"G∂ñÊFWÉ””◊FóF∆W2Ê∆VÊwFÇ”ÚvFó6&∆VBs¢rw”Ó(i3¬ˆ'WGFˆ„Ê¢rw”∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊&V÷˜fR◊FóF∆S“"G∂ñÊFWá“#Â&V÷˜fS¬ˆ'WGFˆ„„¬ˆ∆ìÊíÊ¶ˆñ‚Çrrì∞¢”∞¢6ˆÁ7B&V∆ˆC÷7ñÊ2Çì”Á∂6ˆÁ7B∂FF∆W'&˜'”÷vóBF&∆RÇíÁ6V∆V7BÇwFóF∆RríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ˜&FW"ÇvFó7∆ïˆ˜&FW"ríÊ˜&FW"Çv7&VFVEˆBríÊ˜&FW"ÇwFóF∆Rrì∂ñbÜW'&˜"óFá&˜rW'&˜#∑FóF∆W2Á7∆ñ6RÉ«FóF∆W2Ê∆VÊwFÇ¬‚‚ÊFFÊ÷á&˜s”Á&˜rÁFóF∆Ríì∑”∞¢6ˆÁ7B'V„÷7ñÊ27Fñˆ„”Á∂ñbÜ'W7íó&WGW&„∂'W7ì◊G'VS∂Fñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚∆ñÁWBríÊf˜$V6ÇÜV√”ÊV¬ÊFó6&∆VC◊G'VRì∑G'ó∂vóB7Fñˆ‚Çì∂vóB&V∆ˆBÇì∑7FGW2ÁFWáD6ˆÁFVÁC“uFóF∆W2WFFVB‚s∑÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑G'ó∂vóB&V∆ˆBÇì∑÷6F6á∑◊÷fñÊ∆«ó∂'W7ì÷f«6S∂Fñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚∆ñÁWBríÊf˜$V6ÇÜV√”ÊV¬ÊFó6&∆VC÷f«6Rì∑&VÊFW"Çì∑◊”∞¢ñbÜf˜&“ñf˜&“ÊˆÁ7V&÷óC÷WfVÁC”Á∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6ˆÁ7BFóF∆S÷f˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VRÁG&ñ“Çì∂ñbáFóF∆RófˆñB'V‚Ü7ñÊ2Çì”Á∂6ˆÁ7B∂W'&˜'”÷vóBF&∆RÇíÊñÁ6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«W6W%ˆñCßW6W$ñB«FóF∆W“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∂f˜&“Á&W6WBÇì∑“ì∑”∞¢∆ó7BÊˆÊ6∆ñ6≥÷WfVÁC”Á∂6ˆÁ7B#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚rì∂ñbÇ'«∆'W7íó&WGW&„∂ñbÜ"ÊÜ4GG&ñ'WFRÇvFF◊&V÷˜fR◊FóF∆Rríó∂6ˆÁ7BFóF∆S◊FóF∆W5¥ÁV÷&W"Ü"ÊFF6WBÁ&V÷˜fUFóF∆Rï”∑fˆñB'V‚Ü7ñÊ2Çì”Á∂6ˆÁ7B∂W'&˜'”÷vóBF&∆RÇíÊFV∆WFRÇíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊWÇwFóF∆Rr«FóF∆RíÁ6V∆V7BÇwFóF∆RríÁ6ñÊv∆RÇì∂ñbÜW'&˜"óFá&˜rW'&˜#∑“ì∑÷V«6RñbÜ˜v‚bf"ÊÜ4GG&ñ'WFRÇvFF÷÷˜fRríó∂6ˆÁ7Bg&ˆ”‘ÁV÷&W"Ü"ÊFF6WBÊñÊFWÇí«FÛ÷g&ˆ“¥ÁV÷&W"Ü"ÊFF6WBÊ÷˜fRì∂ñbáFÛ√««FÛ„◊FóF∆W2Ê∆VÊwFÇó&WGW&„∂6ˆÁ7BÊWáC’≤‚‚ÁFóF∆W5”µ∂ÊWáE∂g&ˆ’“∆ÊWáE∑Fı’”’∂ÊWáE∑Fı“∆ÊWáE∂g&ˆ’’”∑fˆñB'V‚Ü7ñÊ2Çì”Á∂f˜"Ü∆WBñÊFWÉ”∂ñÊFWÉ∆ÊWáBÊ∆VÊwFÉ∂ñÊFWÇ≤≤ó∂6ˆÁ7B∂W'&˜'”÷vóBF&∆RÇíÁWFFRá∂Fó7∆ïˆ˜&FW#¶ñÊFWá“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊWÇwFóF∆Rr∆ÊWáE∂ñÊFWÖ“íÁ6V∆V7BÇwFóF∆RríÁ6ñÊv∆RÇì∂ñbÜW'&˜"óFá&˜rW'&˜#∑◊“ì∑◊”∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆WfVÁC”Á∂ñbÜ'W7íñWfVÁBÁ&WfVÁDFVfV«BÇì∑“ì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆfñ∆R◊&W˜'B÷6∆˜6U“ríÊˆÊ6∆ñ6≥“Çì”Á∂ñbÇ'W7íñFñ∆ˆrÊ6∆˜6RÇì∑”∞¢&VÊFW"Çì∞ß–†¶∆WB6ˆ÷◊VÊóGï&ˆfñ∆U&WVW7C”∞¶6ˆÁ7B6ˆ÷◊VÊóGî6ÜñWfV÷VÁD∆&V«3◊∞¢fó'7Eˆ6ÜV6∂ñ„¢tfó'7B6ÜV6≤÷ñ‚r¿¢fó'7E˜˜7C¢tfó'7B˜7Br¿¢fó'7E˜ˆ∆√¢tfó'7Bˆ∆¬f˜FRpß”∞¶7ñÊ2gVÊ7Fñˆ‚6Ü˜t6ˆ÷◊VÊóGî6ÜñWfV÷VÁG2á6∆˜B∆6ˆ÷◊VÊóGîñB∆÷V÷&W$ñB«fñWvW$ñBó∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6ÜñWfV÷VÁG2r«∑ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGîñB«ˆ÷V÷&W#¶÷V÷&W$ñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ6∆˜BÊó46ˆÊÊV7FVG««7FFRÁW6W#ÚÊñB”◊fñWvW$ñG««7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB”÷6ˆ÷◊VÊóGîñBó&WGW&„∞¢6ˆÁ7BV&ÊVC“ÜFF«≈µ“íÊfñ«FW"Ü∂Wì”‰ˆ&¶V7BÊÜ4˜v‚Ü6ˆ÷◊VÊóGî6ÜñWfV÷VÁD∆&V«2∆∂Wííì∞¢ñbÇV&ÊVBÊ∆VÊwFÇó&WGW&„∞¢6∆˜BÊñÊÊW$ÖD‘√“s∆É3‰6ÜñWfV÷VÁG3¬ˆÉ3„«V¬6∆73“&6ˆ÷◊VÊóGí◊&ˆfñ∆R◊FóF∆W2"&ñ÷∆&V√“$V&ÊVB6ÜñWfV÷VÁG2#‚r∞¢V&ÊVBÊ÷Ü∂Wì”‚s∆∆ì‚r∂W66TÖD‘¬Ü6ˆ÷◊VÊóGî6ÜñWfV÷VÁD∆&V«5∂∂Wï“í≤s¬ˆ∆ì‚ríÊ¶ˆñ‚Çrrí≤s¬˜V√‚s∞¢6∆˜BÊÜñFFV„÷f«6S∞¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí6ÜñWfV÷VÁG2VÊfñ∆&∆Rr∆W'&˜"ì∑–ß–†¶7ñÊ2gVÊ7Fñˆ‚˜VÂ&ˆfñ∆TW7FÜWFñ2Ü6ñC÷ÁV∆¬ó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7BvS◊7FFRÁvS∞¢ñbÇW6W$ñG«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF◊&ˆfñ∆R÷W7FÜWFñ5“ríó&WGW&„∞¢6ˆÁ7B7W'&VÁC“Çì”Á7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÁvS””◊vRb`¢Ç6ñG«¬á7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC””◊W6W$ñBíì∞¢6ˆÁ7B6∆˜G3÷6ñC˜&ˆfñ∆T6˜6÷WFñ56∆˜G3ß≤‚‚Á&ˆfñ∆T6˜6÷WFñ56∆˜G2∆6ÜEˆ'V&&∆S¢t6ÜB'V&&∆Rw”∞¢6ˆÁ7B6∆˜DÊ÷W3‘ˆ&¶V7BÊ∂Wó2á6∆˜G2ì∞¢6ˆÁ7BfñV∆C◊6∆˜C”‚vWVóVEÚr∑6∆˜B≤uˆóFV’ˆñBs∞¢G'ó∞¢6ˆÁ7B∂ñÁfVÁF˜'í∆WVó÷VÁB«&ˆfñ∆U”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢6"Á'2Çv◊ï˜7F˜&UˆñÁfVÁF˜'írí¿¢6ñC˜6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÁ6V∆V7BÇw6∆˜B«W&6Ü6UˆñBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBì¶ÁV∆¬¿¢6ñC˜6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇv6˜fW%˜W&¬∆&6∂w&˜VÊEˆñ÷vU˜FÇríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇì†¢6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÖ≤v6˜fW%˜W&¬r¬v&6∂w&˜VÊEˆñ÷vU˜FÇr¬‚‚Á6∆˜DÊ÷W2Ê÷ÜfñV∆Bï“Ê¶ˆñ‚Çr¬rííÊWÇvñBr«W6W$ñBíÁ6ñÊv∆RÇê¢“ì∞¢ñbÇ7W'&VÁBÇó«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF◊&ˆfñ∆R÷W7FÜWFñ5“ríó&WGW&„∞¢ñbÜñÁfVÁF˜'íÊW'&˜'«∆WVó÷VÁCÚÊW'&˜'««&ˆfñ∆RÊW'&˜"óFá&˜rñÁfVÁF˜'íÊW'&˜'«∆WVó÷VÁCÚÊW'&˜'««&ˆfñ∆RÊW'&˜#∞¢∆WB&6∂w&˜VÊEFÉ◊&ˆfñ∆RÊFFÚÊ&6∂w&˜VÊEˆñ÷vU˜FÇ∆6˜fW%W&√◊&ˆfñ∆RÊFFÚÊ6˜fW%˜W&√∞¢6ˆÁ7BW&6Ü6W3÷ñÁfVÁF˜'íÊFF«≈µ”∞¢6ˆÁ7BóFV◊3÷ÊWr÷áW&6Ü6W2Ê÷á”Âµ7G&ñÊráÊñBí«Êv∆ˆ&≈˜7F˜&UˆóFV◊5“íì∞¢7FFRÊv∆ˆ&≈7F˜&TóFV◊3’≤‚‚ÊÊWr÷Ö≤‚‚‚á7FFRÊv∆ˆ&≈7F˜&TóFV◊7«≈µ“í¬‚‚ÊóFV◊2Áf«VW2Çï“Êfñ«FW"Ñ&ˆˆ∆V‚íÊ÷ÜóFV””Â∂óFV“ÊñB∆óFV’“ííÁf«VW2Çï”∞¢6ˆÁ7BWVóVC÷6ñCÙˆ&¶V7BÊg&ˆ‘VÁG&ñW2ÇÜWVó÷VÁBÊFF«≈µ“íÊ÷á&˜s”Â∑&˜rÁ6∆˜B≈7G&ñÊrá&˜rÁW&6Ü6UˆñBï“íì†¢ˆ&¶V7BÊg&ˆ‘VÁG&ñW2á6∆˜DÊ÷W2Ê÷á6∆˜C”Â∑6∆˜B«&ˆfñ∆RÊFF∂fñV∆Bá6∆˜Bï’“íì∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇtFB&ˆfñ∆RW7FÜWFñ2r∆«‰ˆÊ«íFÜó2G∂6ñCÚv6ˆ÷◊VÊóGís¢vv∆ˆ&¬w“&ˆfñ∆Rvñ∆¬6ÜÊvR„¬˜„∆f˜&”‚G∑6∆˜DÊ÷W2Ê÷á6∆˜C”Ê∆∆&V√‚G∑6∆˜G5∑6∆˜E◊”«6V∆V7BÊ÷S“"G∑6∆˜G“#„∆˜Fñˆ‚f«VS“"#‰ÊˆÊS¬ˆ˜Fñˆ„‚G∑W&6Ü6W2Êfñ«FW"á”Á&ˆfñ∆T6˜6÷WFñ4fóG56∆˜BáÊv∆ˆ&≈˜7F˜&UˆóFV◊2«6∆˜BííÊ÷á”Ê∆˜Fñˆ‚f«VS“"G∂W66TÖD‘¬áÊñBó“"G∂WVóVE∑6∆˜E”””“Ü6ñCı7G&ñÊráÊñBìßÊv∆ˆ&≈˜7F˜&UˆóFV◊2ÊñBìÚw6V∆V7FVBs¢rw”‚G∂W66TÖD‘¬áÊv∆ˆ&≈˜7F˜&UˆóFV◊2ÊÊ÷Ró”¬ˆ˜Fñˆ„ÊíÊ¶ˆñ‚Çrró”¬˜6V∆V7C„¬ˆ∆&V√‚Gµ≤v&ÊÊW"r¬v&6∂w&˜VÊBu“ÊñÊ6«VFW2á6∆˜Bìˆ∆Fób6∆73“'&ˆfñ∆R÷W7FÜWFñ2◊W∆ˆB"FF÷W7FÜWFñ2◊W∆ˆC“"G∑6∆˜G“#„¬ˆFócÊ¢rw÷íÊ¶ˆñ‚Çrró”∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷W7FÜWFñ2◊&WfñWsÂ&WfñWrˆ‚&ˆfñ∆S¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRW7FÜWFñ3¬ˆ'WGFˆ„„«&ˆ∆S“'7FGW2#„¬˜„¬ˆf˜&”Êì∞¢Fñ∆ˆrÊFF6WBÁ&ˆfñ∆TW7FÜWFñ3“rs∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7B&ˆfñ∆T6&C“Çì”Ê6ñCÚBÇwfñWrrìÚÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷∆ˆ6¬◊&ˆfñ∆R÷FWFñ¬rì¢BÇwfñWrrìÚÁVW'ï6V∆V7F˜"ÇrÁ&ˆfñ∆R◊VÊñfñVB÷6&Brì∞¢÷˜VÁDW7FÜWFñ4&ÊÊW$VFóF˜"Üf˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷W7FÜWFñ2◊W∆ˆC“&&ÊÊW"%“rí«W6W$ñB∆6ñB∆6˜fW%W&¬«W&√”Á∞¢6˜fW%W&√◊W&√∞¢ñbÇ6ñBbg7FFRÁ&ˆfñ∆Ró7FFRÁ&ˆfñ∆RÊ6˜fW%˜W&√◊W&√∞¢ñbÜ7W'&VÁBÇíbbWVóVBÊ&ÊÊW"ó∞¢6ˆÁ7B6˜fW#◊&ˆfñ∆T6&BÇìÚÁVW'ï6V∆V7F˜"Çsß66˜R‚Á&ˆfñ∆R÷6˜fW"rì∞¢ñbÜ6˜fW"ñ6˜fW"Ê˜WFW$ÖD‘√÷v∆ˆ&≈&ˆfñ∆T&ÊÊW$÷&∑WáW&¬ì∞¢–¢“ì∞¢÷˜VÁD&6∂w&˜VÊDVFóF˜"Üf˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷W7FÜWFñ2◊W∆ˆC“&&6∂w&˜VÊB%“rí«W6W$ñB∆6ñB∆&6∂w&˜VÊEFÇ«FÉ”Á∞¢&6∂w&˜VÊEFÉ◊FÉ∞¢ñbÜ7W'&VÁBÇíbbWVóVBÊ&6∂w&˜VÊBófˆñBñÁE&ˆfñ∆T&6∂w&˜VÊBá&ˆfñ∆T6&BÇí«FÇì∞¢“ì∞¢6ˆÁ7B&WfñWt'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷W7FÜWFñ2◊&WfñWu“rì∞¢6ˆÁ7B'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B6∆˜6S÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆfñ∆R◊&W˜'B÷6∆˜6U“rì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆WfVÁC”Á∂ñbÜ'WGFˆ‚ÊFó6&∆VBñWfVÁBÁ&WfVÁDFVfV«BÇì∑“ì∞¢&WfñWt'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B6V∆V7FVC‘ˆ&¶V7BÊg&ˆ‘VÁG&ñW2á6∆˜DÊ÷W2Ê÷á6∆˜C”Â∑6∆˜B∆óFV◊2ÊvWBÜf˜&“ÊV∆V÷VÁG5∑6∆˜E“Áf«VRìÚÊñG«∆ÁV∆≈“íì∞¢ñbÇ6ñBó∞¢˜V‰v∆ˆ&≈&ˆfñ∆U&WfñWrá∂6˜fW%˜W&√¶6˜fW%W&¬∆&6∂w&˜VÊEˆñ÷vU˜FÉ¶&6∂w&˜VÊEFÇ¿¢‚‚‰ˆ&¶V7BÊg&ˆ‘VÁG&ñW2á6∆˜DÊ÷W2Ê÷á6∆˜C”Â∂fñV∆Bá6∆˜Bí«6V∆V7FVE∑6∆˜E’“íó“∆Fñ∆ˆrì∞¢&WGW&„∞¢–¢6ˆÁ7B&WfñWs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&WfñWrˆ‚&ˆfñ∆Rr¬s«6∆73“&ÜñÁB#ÂVÁ6fVB&WfñWr+rˆÊ«íñ˜R6‚6VRFÜó2„¬˜„∆FóbFF÷W7FÜWFñ2◊&ˆfñ∆R◊&WfñWs„¬ˆFóc‚rì∞¢&WfñWrÁ7Gñ∆RÁvñGFÉ“v÷ñ‚ÉR¬ì#Çís∞¢&WfñWrÁ7Gñ∆RÊ÷ÖvñGFÉ“v6∆2ÉR“#GÇís∞¢&WfñWrÁVW'ï6V∆V7F˜"ÇvÉ"ríÊñC“wvó&VDW7FÜWFñ5&WfñWuFóF∆Rs∞¢&WfñWrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬wvó&VDW7FÜWFñ5&WfñWuFóF∆Rrì∞¢&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆfñ∆R◊&W˜'B÷6∆˜6U“ríÁFWáD6ˆÁFVÁC“t&6≤FÚW7FÜWFñ2s∞¢6ˆÁ7BF&vWC◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷W7FÜWFñ2◊&ˆfñ∆R◊&WfñWu“rì∞¢F&vWBÁFWáD6ˆÁFVÁC“t∆ˆFñÊr&ˆfñ∆^(
bs∞¢fˆñB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñB¬Çì”Ê7W'&VÁBÇíbg&WfñWrÊ˜V‚«G'VR«∞¢Ü˜7CßF&vWB∆6˜6÷WFñ73ß6V∆V7FVB∆6˜fW#¶6˜fW%W&¬∆&6∂w&˜VÊC¶&6∂w&˜VÊEFÄ¢“íÁFÜV‚Ü˜VÊVC”Á∂ñbÜ˜VÊVB”◊G'VRbg&WfñWrÊ˜V‚bbF&vWBÁVW'ï6V∆V7F˜"Çw6V7Fñˆ‚ríóF&vWBÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B∆ˆBFÜó2&ˆfñ∆R&WfñWr‚s∑“ì∞¢”∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ7W'&VÁBÇó«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊&WfñWt'WGFˆ‚ÊFó6&∆VC÷6∆˜6RÊFó6&∆VC◊G'VS∞¢6ˆÁ7B6Üˆñ6W3÷ÊWrf˜&‘FFÜf˜&“ì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çsß66˜R‚∑&ˆ∆S“'7FGW2%“rì∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢G'ó∞¢f˜"Ü6ˆÁ7B6∆˜Bˆb6∆˜DÊ÷W2ó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BW&6Ü6TñC÷6Üˆñ6W2ÊvWBá6∆˜Bì∞¢6ˆÁ7BóFV‘ñC÷óFV◊2ÊvWBáW&6Ü6TñBìÚÊñG«∆ÁV∆√∞¢6ˆÁ7BÊWáC÷6ñC˜W&6Ü6TñG«∆ÁV∆√¶óFV‘ñC∞¢6ˆÁ7B&Wfñ˜W3÷WVóVE∑6∆˜E◊«∆ÁV∆√∞¢ñbÜÊWáC””◊&Wfñ˜W2ñ6ˆÁFñÁVS∞¢ñbÜ6ñBó∞¢6ˆÁ7BVW'ì÷ÊWáC˜6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÁW6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«W6W%ˆñCßW6W$ñB«6∆˜B«W&6Ü6UˆñC¶ÊWáG“«∂ˆ‰6ˆÊf∆ñ7C¢v6ˆ÷◊VÊóGïˆñB«W6W%ˆñB«6∆˜Bw“ì†¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÊFV∆WFRÇíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊWÇw6∆˜Br«6∆˜Bì∞¢6ˆÁ7B∂W'&˜'”÷vóBVW'ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢WVóVE∑6∆˜E”÷ÊWáC∞¢÷V«6W∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6WEˆ◊ï˜&ˆfñ∆Uˆ6˜6÷WFñ2r«∑ˆóFV’ˆñC¶ÊWáG««&Wfñ˜W2«ˆWVó§&ˆˆ∆V‚ÜÊWáBó“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢f˜"Ü6ˆÁ7B∂Wíˆb6∆˜DÊ÷W2ó∞¢WVóVE∂∂Wï”÷FF∂∂Wï◊«∆ÁV∆√∞¢ñbá7FFRÁ&ˆfñ∆Ró7FFRÁ&ˆfñ∆U∂fñV∆BÜ∂Wíï”÷WVóVE∂∂Wï”∞¢–¢–¢–¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢ñbÜ6ñBñvóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñBì∞¢V«6R&VÊFW"Çì∞¢Fˆ7BÜ6ñCÚt6ˆ÷◊VÊóGíW7FÜWFñ26fVB‚s¢tv∆ˆ&¬W7FÜWFñ26fVB‚rì∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC◊&WfñWt'WGFˆ‚ÊFó6&∆VC÷6∆˜6RÊFó6&∆VC÷f«6S∑–¢”∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñC◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«7Fñ∆≈6V∆V7FVC“Çì”ÁG'VR«&WfñWs÷f«6R∆G&gC÷ÁV∆¬ó∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGí«VñC◊7FFRÁW6W#ÚÊñC∞¢&WfñWs◊&WfñWrbgW6W$ñC””◊VñC∞¢ñbÇVñG«¬6ñG«∆6ˆ÷◊VÊóGìÚÊñB”÷6ñG««7FFRÁvR”“v6ˆ÷◊VÊóGíró&WGW&„∞¢6ˆÁ7B&WVW7C÷G&gCˆ6ˆ÷◊VÊóGï&ˆfñ∆U&WVW7C¢≤∂6ˆ÷◊VÊóGï&ˆfñ∆U&WVW7C∞¢6ˆÁ7Bó47W'&VÁC“Çì”Á&WVW7C””÷6ˆ÷◊VÊóGï&ˆfñ∆U&WVW7Bbg7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ñBbg7FFRÁW6W#ÚÊñC””◊VñBbg7Fñ∆≈6V∆V7FVBÇì∞¢ñbáW6W$ñB”◊VñBó∑G'ó∂6ˆÁ7B&∆ˆ6≥÷vóBvó&VD&∆ˆ6µ7FFRáW6W$ñBì∂ñbÇó47W'&VÁBÇíó&WGW&„∂ñbÜ&∆ˆ6≤Ê&∆ˆ6∂VD'íó∑Fˆ7BÇuFÜó2&ˆfñ∆Ró2VÊfñ∆&∆R‚rì∑&WGW&„∑÷ñbÜ&∆ˆ6≤Ê&∆ˆ6∂VBó∂6ˆÁ7Bc“BÇwfñWrrì∑bÊñÊÊW$ÖD‘√“s«6V7Fñˆ‚6∆73“&6&B#„∆É#‰&∆ˆ6∂VC¬ˆÉ#„«Âñ˜R&∆ˆ6∂VBFÜó2÷V÷&W"7&˜72tï$TB„¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"ñC“&6ˆ÷◊VÊóGî&∆ˆ6∂VD'F‚#‰&∆ˆ6∂VC¬ˆ'WGFˆ„„¬˜6V7Fñˆ„‚s∑bÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî&∆ˆ6∂VD'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁFˆvv∆Uvó&VD&∆ˆ6≤áW6W$ñBíì∑&WGW&„∑◊÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑&WGW&„∑◊–¢ñbÇG&gBó∞¢7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC◊W6W$ñC∞¢WFFT6ˆ÷◊VÊóGï6ñFV&"Çì∞¢6fUvó&VE&˜WFRÇì∞¢–¢G'ó∞¢6ˆÁ7B7Ffc“6ˆ÷◊VÊóGíÊó5ˆ&ÊÊVBbe≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rì∞¢6ˆÁ7B∂FFß&ˆfñ∆TÜñFFV‚∆W'&˜#ßfó6ñ&ñ∆óGîW'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆó5ˆÜñFFV‚r«∞¢ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«˜W6W%ˆñCßW6W$ñ@¢“ì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbáfó6ñ&ñ∆óGîW'&˜"óFá&˜rfó6ñ&ñ∆óGîW'&˜#∞¢ñbá&ˆfñ∆TÜñFFV‚bbá&WfñWw«¬Ç7FfbbgW6W$ñB”◊VñBííó∞¢6ˆÁ7BÜ˜7C÷G&gCÚÊÜ˜7G«¬BÇwfñWrrì∞¢Ü˜7BÊñÊÊW$ÖD‘√“s«6V7Fñˆ‚6∆73“&6&B#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&&6¥ÜñFFV‰6ˆ÷◊VÊóGï&ˆfñ∆R#Ó(i&6≥¬ˆ'WGFˆ„„∆É#‰6ˆ÷◊VÊóGí&ˆfñ∆RÜñFFV„¬ˆÉ#„«ÂFÜó2&ˆfñ∆Ró2ÜñFFV‚'í6ˆ÷◊VÊóGí7Ffb„¬˜„¬˜6V7Fñˆ„‚s∞¢Ü˜7BÁVW'ï6V∆V7F˜"Çr6&6¥ÜñFFV‰6ˆ÷◊VÊóGï&ˆfñ∆RríÊˆÊ6∆ñ6≥“Çì”ÊG&gCˆÜ˜7BÊ6∆˜6W7BÇvFñ∆ˆrrìÚÊ6∆˜6RÇìß&WfñWsˆ˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñBì¶˜V‰6ˆ÷◊VÊóGíÜ6ñBì∞¢&WGW&„∞¢–¢6ˆÁ7B∑∂FF¶∆ˆ6¬∆W'&˜'“«∂FF¶v∆ˆ&¬∆W'&˜#¶vW“«∂FF¶fˆ∆∆˜w2∆W'&˜#¶fW“«∂FFß&V∆FñˆÁ6Üó2∆W'&˜#ß&W“«FóF∆U&˜w2∆÷V÷&W'6Üó”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇvÊñ6∂Ê÷R∆&ñÚ∆fF%˜W&¬∆6˜fW%˜W&¬«6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚∆&6∂w&˜VÊEˆñ÷vU˜FÇríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇí¿¢6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷R∆fF%˜W&¬∆WVóVEˆg&÷UˆóFV’ˆñB∆ó5˜FW7Eˆ&˜BríÊWÇvñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇí¿¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆfˆ∆∆˜w2ríÁ6V∆V7BÇvfˆ∆∆˜vW%ˆñB∆fˆ∆∆˜vñÊuˆñBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBí¿¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&V∆FñˆÁ6Üó2ríÁ6V∆V7BÇvñB«&WVW7FW%ˆñB«&V6óñVÁEˆñB«7FGW2∆VÊFVEˆ'íríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊñ‚Çw7FGW2r≈≤wVÊFñÊrr¬v66WFVBu“íÊ˜"ÇvÊBá&WVW7FW%ˆñBÊW‚r∑VñB≤r«&V6óñVÁEˆñBÊW‚r∑W6W$ñB≤rí∆ÊBá&WVW7FW%ˆñBÊW‚r∑W6W$ñB≤r«&V6óñVÁEˆñBÊW‚r∑VñB≤ríríÊ∆ñ÷óBÉí¿¢6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆U˜FóF∆W2ríÁ6V∆V7BÇwFóF∆RríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ˜&FW"ÇvFó7∆ïˆ˜&FW"ríÊ˜&FW"Çv7&VFVEˆBríÊ˜&FW"ÇwFóF∆Rrí¿¢7FfbÚ6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆ÷V÷&W'2ríÁ6V∆V7BÇv&ÊÊVB∆&ÊÊVE˜VÁFñ¬ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇí¢∂FF¶ÁV∆«–¢“ì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÜW'&˜'«∆vW«∆fW««&RóFá&˜rW'&˜'«∆vW«∆fW««&S∞¢6ˆÁ7BÊ÷S÷∆ˆ6√ÚÊÊñ6∂Ê÷W«∆v∆ˆ&√ÚÁW6W&Ê÷W«¬t6ˆ÷◊VÊóGí÷V÷&W"s∞¢6ˆÁ7Bfˆ∆∆˜vñÊs“Üfˆ∆∆˜w7«≈µ“íÁ6ˆ÷RÜc”ÊbÊfˆ∆∆˜vW%ˆñC””◊VñBbfbÊfˆ∆∆˜vñÊuˆñC””◊W6W$ñBì∞¢6ˆÁ7Bfˆ∆∆˜w4÷S“Üfˆ∆∆˜w7«≈µ“íÁ6ˆ÷RÜc”ÊbÊfˆ∆∆˜vW%ˆñC””◊W6W$ñBbfbÊfˆ∆∆˜vñÊuˆñC””◊VñBì∞¢6ˆÁ7Bg&ñVÊG3÷fˆ∆∆˜vñÊrbffˆ∆∆˜w4÷S∞¢6ˆÁ7B&V∆FñˆÁ6Üó◊&V∆FñˆÁ6Üó3ÚÂ≥”∞¢6ˆÁ7B∂FF¶7FófU&˜w2∆W'&˜#¶7FófTW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&V∆FñˆÁ6Üó2ríÁ6V∆V7BÇvñB«&WVW7FW%ˆñB«&V6óñVÁEˆñB«7FGW2ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇw7FGW2r¬v66WFVBríÊ˜"Çw&WVW7FW%ˆñBÊW‚r∑VñB≤r«&V6óñVÁEˆñBÊW‚r∑VñBíÊ∆ñ÷óBÉì∞¢ñbÜ7FófTW'&˜"óFá&˜r7FófTW'&˜#∞¢6ˆÁ7B◊î7FófS÷7FófU&˜w3ÚÂ≥“∆◊ï'FÊW#÷◊î7FófSÚÜ◊î7FófRÁ&WVW7FW%ˆñC””◊VñCˆ◊î7FófRÁ&V6óñVÁEˆñC¶◊î7FófRÁ&WVW7FW%ˆñBì¶ÁV∆√∞¢ÚÚW6RFÜR6÷R6ˆ÷◊VÊóGífˆ∆∆˜r&V6˜&G2f˜"'WGFˆ‚7FFRÊB6ˆ6ñ¬6˜VÁG2‡¢ÚÚ6W&FRfñ«FW&VB&WVW7B6‚Fó6w&VRvóFÇFÜR«&VGí∆ˆFVBfˆ∆∆˜r7FFR‡¢6ˆÁ7B6ˆ6ñ≈&˜w3÷fˆ∆∆˜w7«≈µ”∞¢6ˆÁ7Bfˆ∆∆˜vW$ñG3÷ÊWr6WBÇá6ˆ6ñ≈&˜w7«≈µ“íÊfñ«FW"Üc”ÊbÊfˆ∆∆˜vñÊuˆñC””◊W6W$ñBíÊ÷Üc”ÊbÊfˆ∆∆˜vW%ˆñBíì∞¢6ˆÁ7Bfˆ∆∆˜vñÊtñG3÷ÊWr6WBÇá6ˆ6ñ≈&˜w7«≈µ“íÊfñ«FW"Üc”ÊbÊfˆ∆∆˜vW%ˆñC””◊W6W$ñBíÊ÷Üc”ÊbÊfˆ∆∆˜vñÊuˆñBíì∞¢6ˆÁ7B6ˆ6ñƒw&˜W3◊∂fˆ∆∆˜vW'3•≤‚‚Êfˆ∆∆˜vW$ñG5“∆fˆ∆∆˜vñÊs•≤‚‚Êfˆ∆∆˜vñÊtñG5“∆g&ñVÊG3•≤‚‚Êfˆ∆∆˜vW$ñG5“Êfñ«FW"ÜñC”Êfˆ∆∆˜vñÊtñG2ÊÜ2ÜñBíó”∞¢∆WB6ˆ◊Êñˆ„÷ÁV∆¬∆6ˆ◊Êñˆ‰÷W76vS“rs∞¢ñbÜ∆ˆ6√ÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚ó∞¢ÚÚ«vó2fWF6ÇFÜR7W'&VÁBWVóVBWBñÁ7FVBˆb&V«ññÊrˆ‚˜FVÁFñ∆«í7F∆R&ˆfñ∆R66ÜR‡¢6ˆÁ7B∂FF¶&ˆÊFVB∆W'&˜#¶&ˆÊFVDW'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«˜W6W%ˆñCßW6W$ñG“ì∞¢ñbÇ&ˆÊFVDW'&˜"bf&ˆÊFVBñ6ˆ◊Êñˆ„÷&ˆÊFVC∞¢V«6RñbáW6W$ñC””◊VñBó∞¢6ˆÁ7B∂FF¶÷ñÊR∆W'&˜#¶÷ñÊTW'&˜'”÷vóB6"Á'2Çv◊ïˆ&ˆÊFVEˆ6ˆ◊Êñˆ‚rì∞¢ñbÇ÷ñÊTW'&˜"bf÷ñÊRñ6ˆ◊Êñˆ„÷÷ñÊS∞¢V«6R6ˆ◊Êñˆ‰÷W76vS“t6˜V∆BÊ˜B∆ˆBWVóVB6ˆ◊Êñˆ„¢r∂W'&˜%FWáBÜ&ˆÊFVDW'&˜'«∆÷ñÊTW'&˜'«∆ÊWrW'&˜"ÇtÊÚ6ˆ◊Êñˆ‚WVóVBríì∞¢÷V«6R6ˆ◊Êñˆ‰÷W76vS“t6˜V∆BÊ˜B∆ˆB6ˆ÷◊VÊóGí6ˆ◊Êñˆ„¢r∂W'&˜%FWáBÜ&ˆÊFVDW'&˜'«∆ÊWrW'&˜"ÇtÊÚ6ˆ◊Êñˆ‚WVóVBríì∞¢–¢∆WB&ˆfñ∆T6ˆ÷◊VÊóGïˆñÁG3◊7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'2ÊfñÊBÜ””Ê“ÁW6W%ˆñC””◊W6W$ñBìÚÊ6ˆ÷◊VÊóGïˆñÁG3ÛÛ∞¢G'ó∞¢6ˆÁ7BF˜F«3÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ6ñBí≤rˆ∆VFW&&ˆ&Cˆ÷V÷&W#“r∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáW6W$ñBíì∞¢&ˆfñ∆T6ˆ÷◊VÊóGïˆñÁG3‘ÁV÷&W"ÇáF˜F«2ÊóFV◊7«≈µ“íÊfñÊBÜ÷V÷&W#”Ê÷V÷&W"ÁW6W%ˆñC””◊W6W$ñBìÚÁˆñÁG2ó«√∞¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí&ˆfñ∆RÖVÊfñ∆&∆Rr∆W'&˜"ì∑–¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B6˜6÷WFñ5&W7V«C÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÁ6V∆V7BÇw6∆˜B∆óFV’ˆñBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W$ñBì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÜ6˜6÷WFñ5&W7V«BÊW'&˜"óFá&˜r6˜6÷WFñ5&W7V«BÊW'&˜#∞¢6ˆÁ7B6˜6÷WFñ73÷G&gCÚÊ6˜6÷WFñ77«ƒˆ&¶V7BÊg&ˆ‘VÁG&ñW2ÇÜ6˜6÷WFñ5&W7V«BÊFF«≈µ“íÊ÷á&˜s”Â∑&˜rÁ6∆˜B«&˜rÊóFV’ˆñE“íì∞¢ñbÑˆ&¶V7BÁf«VW2Ü6˜6÷WFñ72íÁ6ˆ÷RÜñC”‚á7FFRÊv∆ˆ&≈7F˜&TóFV◊7«≈µ“íÁ6ˆ÷RÜóFV””ÊóFV“ÊñC””÷ñBííó∞¢6ˆÁ7B6F∆ˆs÷vóB6"Êg&ˆ“Çvv∆ˆ&≈˜7F˜&UˆóFV◊2ríÁ6V∆V7BÇvñB«6∑R∆Ê÷RríÊñ‚ÇvñBrƒˆ&¶V7BÁf«VW2Ü6˜6÷WFñ72íì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÇ6F∆ˆrÊW'&˜"ó7FFRÊv∆ˆ&≈7F˜&TóFV◊3’≤‚‚‚á7FFRÊv∆ˆ&≈7F˜&TóFV◊7«≈µ“í¬‚‚‚Ü6F∆ˆrÊFF«≈µ“ï”∞¢–¢6ˆÁ7BFÜV÷S◊&ˆfñ∆UFÜV÷T6∆72Ü6˜6÷WFñ72ÁFÜV÷Rì∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬Ê6∆74Ê÷S“v6&B&ˆfñ∆R◊VÊñfñVB÷6&B6ˆ÷◊VÊóGí÷∆ˆ6¬◊&ˆfñ∆R÷FWFñ¬r≤Ü6˜6÷WFñ72ÁFÜV÷SÚvWVóVB◊&ˆfñ∆R◊FÜV÷Rs¢rrí∑FÜV÷R≤rr∑&ˆfñ∆T&6∂w&˜VÊD6∆72Ü6˜6÷WFñ72Ê&6∂w&˜VÊBì∞¢6ˆÁ7B˜v„◊W6W$ñC””◊VñBbb&WfñWs∞¢6ˆÁ7B6‰÷ˆFW&FS“&WfñWrbb˜v‚be≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rì∞¢6ˆÁ7BF&vWC÷÷V÷&W'6ÜóÊFF∞¢6ˆÁ7B6‰÷ÊvUFóF∆W3◊7FfbbbFóF∆U&˜w2ÊW'&˜"bbF&vWBbbF&vWBÊ&ÊÊVBbbÇF&vWBÊ&ÊÊVE˜VÁFñ««ƒFFRÁ'6RáF&vWBÊ&ÊÊVE˜VÁFñ¬ì√‘FFRÊÊ˜rÇíì∞¢6ˆÁ7BFóF∆W3“áFóF∆U&˜w2ÊFF«≈µ“íÊ÷á&˜s”Á&˜rÁFóF∆Rì∞¢6ˆÁ7B&V∆Fñˆ‰∆&V√◊&WfñWsÚt&V6ˆ÷R◊WGV¬6ˆ÷◊VÊóGíg&ñVÊG2FÚ&WVW7B&V∆FñˆÁ6Üósß&V∆FñˆÁ6ÜóÚÁ7FGW3””“v66WFVBsÚtñ‚6ˆ÷◊VÊóGí&V∆FñˆÁ6Üósß&V∆FñˆÁ6ÜóÚÁ7FGW3””“wVÊFñÊrsÚu&V∆FñˆÁ6Üó&WVW7BVÊFñÊrs¶◊î7FófSÚt«&VGíñ‚6ˆ÷◊VÊóGí&V∆FñˆÁ6Üós¶g&ñVÊG3Úu&WVW7B&V∆FñˆÁ6Üós¢t&V6ˆ÷R◊WGV¬6ˆ÷◊VÊóGíg&ñVÊG2FÚ&WVW7B&V∆FñˆÁ6Üós∞¢6ˆÁ7BfF#÷∆ˆ6√ÚÊfF%˜W&««∆v∆ˆ&√ÚÊfF%˜W&√∞¢6ˆÁ7B6˜fW#÷G&gCˆG&gBÊ6˜fW#¶∆ˆ6√ÚÊ6˜fW%˜W&√∞¢6ˆÁ7B÷V÷&W%7FG3’µ≤vfˆ∆∆˜vñÊrr¬tfˆ∆∆˜vñÊru“≈≤vfˆ∆∆˜vW'2r¬tfˆ∆∆˜vW'2u“≈≤vg&ñVÊG2r¬tg&ñVÊG2u’”∞¢6ˆÁ7BVFóF˜#÷˜v„Ús∆FWFñ«26∆73“&6&B6ˆ÷◊VÊóGí÷∆ˆ6¬◊&ˆfñ∆R"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆TVFóF˜""ÜñFFV„„«7V÷÷'ì‰VFóB6ˆ÷◊VÊóGí&ˆfñ∆S¬˜7V÷÷'ì„∆FóbñC“&6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆R#‰∆ˆFñÊ~(
c¬ˆFóc„¬ˆFWFñ«3‚s¢rs∞¢ÊV¬ÊñÊÊW$ÖD‘√÷G∑&ˆfñ∆T&ÊÊW$÷&∑WÜ6˜fW"∆6˜6÷WFñ72Ê&ÊÊW"«FÜV÷Ró–¢∆Fób6∆73“'&ˆfñ∆R◊VÊñfñVB÷6ˆÁFVÁB#‡¢G∑&ˆfñ∆TÜñFFV„Ús«6∆73“&ÜñÁB#ÂFÜó2&ˆfñ∆Ró2ÜñFFV‚g&ˆ“˜FÜW"6ˆ÷◊VÊóGí÷V÷&W'2„¬˜‚s¢rw–¢∆Fób6∆73“'vó&VB÷∆ˆ6¬◊&ˆfñ∆R◊Fˆˆ∆&"#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6∆˜6T∆ˆ6≈&ˆfñ∆R#‚G∑&WfñWsÚt6∆˜6R&WfñWrs¢~(i&6≤w”¬ˆ'WGFˆ„‚G∂˜v„ˆ∆FWFñ«26∆73“'vó&VB◊&ˆfñ∆R÷7FñˆÁ2#„«7V÷÷'í6∆73“&vÜ˜7B"&ñ÷∆&V√“$6ˆ÷◊VÊóGí&ˆfñ∆R˜FñˆÁ2#„«7‚6∆73“'vó&VB◊&ˆfñ∆R÷F˜G2"&ñ÷ÜñFFV„“'G'VR#Ó(∫Û¬˜7„„¬˜7V÷÷'ì„∆Fób6∆73“'vó&VB◊&ˆfñ∆R÷7Fñˆ‚◊ÊV¬#„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆TVFóB#‰VFóB&ˆfñ∆S¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆TW7FÜWFñ2#‰FB&ˆfñ∆RW7FÜWFñ3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGî÷ÊvT˜vÂFóF∆W2#‰÷ÊvRFóF∆W3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆U&WfñWr#Â&WfñWr&ˆfñ∆S¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆UˆñÁG2#ÂˆñÁB7F6É¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6˜î˜v‰6ˆ÷◊VÊóGî÷V÷&W$ñB#‰6˜í÷V÷&W"îC¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGî˜VÂ&ˆfñ∆U6WGFñÊw2#Â6WGFñÊw3¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3Êß&ˆfñ∆T7FñˆÁ4÷&∑WáG'VR∆6‰÷ˆFW&FR∆6‰÷ÊvUFóF∆W2ó”¬ˆFóc‡¢∆Fób6∆73“'&ˆfñ∆R◊W'6ˆ‚#‡¢«7‚6∆73“&6ˆ÷◊VÊóGí÷∆ˆ6¬÷fF"◊w&#‚G∑&ˆfñ∆U˜'G&óD÷&∑WÜfF"∆6˜6÷WFñ72Êg&÷R¬rr«W6W$ñBó“G∂6ˆ÷◊VÊóGîfF$∆WfVƒ&FvRá∂6ˆ÷◊VÊóGïˆñÁG3ß&ˆfñ∆T6ˆ÷◊VÊóGïˆñÁG7“ó”¬˜7„‡¢∆Fób6∆73“'vó&VB÷∆ˆ6¬◊&ˆfñ∆R÷ñFVÁFóGí#‡¢«6÷∆√‚G∂W66TÖD‘¬Ü6ˆ÷◊VÊóGíÊÊ÷W«¬$6ˆ÷◊VÊóGí"ó”¬˜6÷∆√‚G∑&ˆfñ∆T÷V÷&W$Ê÷T÷&∑Wá∞¢Fó7∆ïˆÊ÷S¶Ê÷R∆ó5˜FW7Eˆ&˜C¶v∆ˆ&√ÚÊó5˜FW7Eˆ&˜B∆WVóVEˆÊ÷W∆FUˆóFV’ˆñC¶6˜6÷WFñ72ÊÊ÷W∆FR∆WVóVE˜FÜV÷UˆóFV’ˆñC¶6˜6÷WFñ72ÁFÜV÷P¢“ó–¢G∂6ˆ÷◊VÊóGî∆WfVƒ&FvRá∂6ˆ÷◊VÊóGïˆñÁG3ß&ˆfñ∆T6ˆ÷◊VÊóGïˆñÁG7“ó–¢«V¬6∆73“&6ˆ÷◊VÊóGí◊&ˆfñ∆R◊FóF∆W2"&ñ÷∆&V√“$6ˆ÷◊VÊóGíFóF∆W2"G∑FóF∆W2Ê∆VÊwFÉÚrs¢vÜñFFV‚w”‚G∑FóF∆W2Ê÷áFóF∆S”Ê∆∆ì‚G∂W66TÖD‘¬áFóF∆Ró”¬ˆ∆ìÊíÊ¶ˆñ‚Çrró”¬˜V√‡¢G∑FóF∆U&˜w2ÊW'&˜#Ús«6÷∆√‰6ˆ÷◊VÊóGíFóF∆W26˜V∆BÊ˜B∆ˆB„¬˜6÷∆√‚s¢rw–¢¬ˆFóc‡¢¬ˆFóc‡¢∆Fób6∆73“&6ˆ÷◊VÊóGí◊6ˆ6ñ¬÷6˜VÁG2vó&VB÷∆ˆ6¬◊&ˆfñ∆R◊7FG2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆Uá"FóF∆S“$˜V‚6ˆ÷◊VÊóGí∆VFW&&ˆ&B#„«7G&ˆÊs‚G¥ÁV÷&W"á&ˆfñ∆T6ˆ÷◊VÊóGïˆñÁG7«√íÁFÙ∆ˆ6∆U7G&ñÊrÇó”¬˜7G&ˆÊs„«7„‰6ˆ÷◊VÊóGíÖ¬˜7„„¬ˆ'WGFˆ„‡¢G∂÷V÷&W%7FG2Ê÷ÇÖ∂∂Wí∆∆&V≈“ì”Ê∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí◊6ˆ6ñ√“"G∂∂Wó“#„«7G&ˆÊs‚G∑6ˆ6ñƒw&˜W5∂∂Wï“Ê∆VÊwFá”¬˜7G&ˆÊs„«7„‚G∂∆&V«”¬˜7„„¬ˆ'WGFˆ„ÊíÊ¶ˆñ‚Ç""ó–¢¬ˆFóc‡¢∆Fób6∆73“'vó&VB÷∆ˆ6¬◊&ˆfñ∆R÷&ˆGí#‡¢«6V7Fñˆ‚FF÷6ˆ÷◊VÊóGí÷6ÜñWfV÷VÁG2ÜñFFV„„¬˜6V7Fñˆ„‡¢G∂∆ˆ6√ÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„ˆ«6V7Fñˆ‚6∆73“&6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚#‚G∂6ˆ◊Êñˆ„˜&ˆfñ∆Uñˆ∂î÷&∑WÜ6ˆ◊Êñˆ‚∆˜v‚¬˜v‚ì¶«6∆73“&ÜñÁB#‚G∂W66TÖD‘¬Ü6ˆ◊Êñˆ‰÷W76vRó”¬˜Ê”¬˜6V7Fñˆ„Ê¢"'–¢«6V7Fñˆ‚6∆73“'&ˆfñ∆R÷&˜WB6ˆ÷◊VÊóGí◊&ˆfñ∆R÷&ñˆw&áí#„∆É3‰&˜WB÷S¬ˆÉ3„«ñC“&6ˆ÷◊VÊóGï&ˆfñ∆T&ñÚ#‚G∂W66TÖD‘¬Ü∆ˆ6√ÚÊ&ñ˜«¬$ÊÚ6ˆ÷◊VÊóGí&ñˆw&áíñWB‚"ó”¬˜„¬˜6V7Fñˆ„‡¢G∂˜v‚bf◊ï'FÊW#ˆ«6∆73“&ÜñÁB#‰ñ‚6ˆ÷◊VÊóGí&V∆FñˆÁ6Üó+r∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&∆ñÊ≤"FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊'FÊW#“"G∂W66TÖD‘¬Ü◊ï'FÊW"ó“#ÂfñWr'FÊW"&ˆfñ∆S¬ˆ'WGFˆ„„¬˜Ê¢"'–¢G∂˜v„Ús∆FWFñ«26∆73“&6&B"ñC“&6ˆ÷◊VÊóGï&ˆfñ∆U6WGFñÊw2"ÜñFFV„„«7V÷÷'ìÂ6WGFñÊw3¬˜7V÷÷'ì„¬ˆFWFñ«3‚s¢"'–¢G∂VFóF˜'“G∂˜v„Ú"#¢s∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"ñC“&6ˆ÷◊VÊóGîfˆ∆∆˜t'F‚#‚r≤Üfˆ∆∆˜vñÊsÚuVÊfˆ∆∆˜r6ˆ÷◊VÊóGí&ˆfñ∆Rs¢tfˆ∆∆˜r6ˆ÷◊VÊóGí&ˆfñ∆Rrí≤s¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"ñC“&6ˆ÷◊VÊóGï&V∆FñˆÁ6Üó'F‚"r≤Çg&ñVÊG7««&V∆FñˆÁ6Üó«∆◊î7FófSÚvFó6&∆VBs¢rrí≤s‚r∂W66TÖD‘¬á&V∆Fñˆ‰∆&V¬í≤s¬ˆ'WGFˆ„‚r≤á&V∆FñˆÁ6ÜóÚÁ7FGW3””“wVÊFñÊrrbg&V∆FñˆÁ6ÜóÁ&V6óñVÁEˆñC””◊VñCÚs∆'WGFˆ‚6∆73“'&ñ÷'í6÷∆¬"ñC“&66WD6ˆ÷◊VÊóGï&V∆FñˆÁ6Üó#‰66WB&V∆FñˆÁ6Üó¬ˆ'WGFˆ„„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"ñC“&FV6∆ñÊT6ˆ÷◊VÊóGï&V∆FñˆÁ6Üó#‰FV6∆ñÊS¬ˆ'WGFˆ„‚s¢rrí≤á&V∆FñˆÁ6ÜóÚÁ7FGW3””“wVÊFñÊrrbg&V∆FñˆÁ6ÜóÁ&WVW7FW%ˆñC””◊VñCÚs∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"ñC“&6Ê6Vƒ6ˆ÷◊VÊóGï&V∆FñˆÁ6Üó#‰6Ê6V¬&WVW7C¬ˆ'WGFˆ„‚s¢rrí≤á&V∆FñˆÁ6ÜóÚÁ7FGW3””“v66WFVBsÚs∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"ñC“&VÊD6ˆ÷◊VÊóGï&V∆FñˆÁ6Üó#‰VÊB&V∆FñˆÁ6Üó¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚w–¢∆Êb6∆73“'vó&VB÷∆ˆ6¬◊&ˆfñ∆R◊F'2"&ñ÷∆&V√“%&ˆfñ∆R6ˆÁFVÁB#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊ÊS“'˜7G2#Â˜7G3¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊ÊS“'v∆¬#Âv∆√¬ˆ'WGFˆ„‡¢G∂˜v„Ús∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊ÊS“'6fVB#Â6fVB˜7G3¬ˆ'WGFˆ„‚s¢"'–¢¬ˆÊc‡¢«6V7Fñˆ‚ñC“&6ˆ÷◊VÊóGï&ˆfñ∆U˜7G2#„¬˜6V7Fñˆ„‡¢∆FóbñC“&6ˆ÷◊VÊóGï&ˆfñ∆T6ˆ÷÷VÁG2"ÜñFFV„„«6∆73“&ÜñÁB#‰∆ˆFñÊr6ˆ÷÷VÁG>(
c¬˜„¬ˆFóc‡¢¬ˆFóc‡¢¬ˆFócÊ∞¢fˆñBñÁE&ˆfñ∆T&6∂w&˜VÊBáÊV¬«&ˆfñ∆T&6∂w&˜VÊD6∆72Ü6˜6÷WFñ72Ê&6∂w&˜VÊBìˆÁV∆√¶G&gCˆG&gBÊ&6∂w&˜VÊC¶∆ˆ6√ÚÊ&6∂w&˜VÊEˆñ÷vU˜FÇì∞¢ñbÇ˜v‚óÊV¬ÁVW'ï6V∆V7F˜"ÇrÁvó&VB÷∆ˆ6¬◊&ˆfñ∆R÷&ˆGíÊ6&B÷7FñˆÁ2ríÊñÁ6W'DF¶6VÁDÖD‘¬Çv&Vf˜&VVÊBr¬s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&6ˆ÷◊VÊóGï6VÊDvñgD'F‚#Â6VÊBvñgC¬ˆ'WGFˆ„‚rì∞¢6ˆÁ7B÷ÊvUFóF∆W3“Çì”Ê÷ÊvT6ˆ÷◊VÊóGï&ˆfñ∆UFóF∆W2áÊV¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí◊&ˆfñ∆R◊FóF∆W2rí∆6ñB«W6W$ñB∆Ê÷R«FóF∆W2∆6‰÷ÊvUFóF∆W2ì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî÷ÊvT˜vÂFóF∆W2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆÷ÊvUFóF∆W2ì∞¢ñbÇ˜v‚bb&WfñWrñ&ñÊE&ˆfñ∆T7FñˆÁ2áÊV¬«∂ñCßW6W$ñB«W6W&Ê÷S¶Ê÷W“∆6ˆ÷◊VÊóGí∆6‰÷ˆFW&FSÚÇì”Ê˜V‰÷V÷&W$÷ˆFW&Fñˆ‚áÊV¬∆6ˆ÷◊VÊóGí«W6W$ñB∆Ê÷Rì¶ÁV∆¬∆6‰÷ÊvUFóF∆W3ˆ÷ÊvUFóF∆W3¶ÁV∆¬ì∞¢ñbÜ˜v‚ó∞¢6ˆÁ7B÷VÁS◊ÊV¬ÁVW'ï6V∆V7F˜"ÇrÁvó&VB◊&ˆfñ∆R÷7FñˆÁ2rì∞¢÷VÁRÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚ríñ÷VÁRÊ˜V„÷f«6S∑“ì∞¢÷VÁRÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∂ñbÜWfVÁBÊ∂Wì””“tW66Rró∂÷VÁRÊ˜V„÷f«6S∂÷VÁRÁVW'ï6V∆V7F˜"Çw7V÷÷'íríÊfˆ7W2Çì∑◊“ì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆TW7FÜWFñ2ríÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜VÂ&ˆfñ∆TW7FÜWFñ2Ü6ñBíì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî˜VÂ&ˆfñ∆U6WGFñÊw2ríÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6ˆÁ7B6WGFñÊw3◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆U6WGFñÊw2rì∞¢6WGFñÊw2ÊÜñFFV„÷f«6S∑6WGFñÊw2Ê˜V„◊G'VS∑6WGFñÊw2Á67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∑6WGFñÊw2ÁVW'ï6V∆V7F˜"Çw7V÷÷'írìÚÊfˆ7W2Çì∞¢“ì∞¢–¢6ˆÁ7BÜ˜7C÷G&gCÚÊÜ˜7G«∆Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwfñWrrì∞¢ñbÇÜ˜7BóFá&˜rÊWrW'&˜"Çt6ˆ÷◊VÊóGívRó2Ê˜Bfñ∆&∆R‚rì∞¢Ü˜7BÁ&W∆6T6Üñ∆G&V‚áÊV¬ì∞¢fˆñB6Ü˜t6ˆ÷◊VÊóGî6ÜñWfV÷VÁG2áÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí÷6ÜñWfV÷VÁG5“rí∆6ñB«W6W$ñB«VñBì∞¢ñbÜ˜v‚ó∞¢&ñÊDñÊ&˜VÊD6ÜE6WGFñÊw2áÊV¬ÁVW'ï6V∆V7F˜"Ç"66ˆ÷◊VÊóGï&ˆfñ∆U6WGFñÊw2"í∆6ñBì∞¢f˜"Ü6ˆÁ7BñBˆb≤&6ˆ÷◊VÊóGï&ˆfñ∆U6WGFñÊw2"¬&6ˆ÷◊VÊóGï&ˆfñ∆TVFóF˜"%“ó∂6ˆÁ7B6V7Fñˆ„◊ÊV¬ÁVW'ï6V∆V7F˜"Ç"2"∂ñBì∑6V7Fñˆ‚ÊFDWfVÁD∆ó7FVÊW"Ç'Fˆvv∆R"¬Çì”Á∂ñbÇ6V7Fñˆ‚Ê˜V‚ó6V7Fñˆ‚ÊÜñFFV„◊G'VS∑“ì∑–¢–¢∆WBv∆ƒ∆ˆFVC÷f«6S∞¢∆WB6ˆÁFVÁE&WVW7C”∞¢6ˆÁ7B˜7G5ÊV√◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆U˜7G2rì∞¢6ˆÁ7Bv∆√◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆T6ˆ÷÷VÁG2rì∞¢6ˆÁ7BF'3’≤‚‚ÁÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊ÊU“rï”∞¢∆WB&ˆfñ∆Uvñ∂îVÁG&ñW3’µ”∞¢6ˆÁ7B&VÊFW%ÊS÷7ñÊ2ÊS”Á∞¢6ˆÁ7B&WVW7C“≤∂6ˆÁFVÁE&WVW7C∞¢ñbÇ&WfñWró∞¢7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS◊∂6ñB«W6W$ñB«ÊW”∞¢6fUvó&VE&˜WFRÇì∞¢–¢f˜"Ü6ˆÁ7BF"ˆbF'2ó∞¢ñbáF"ÊFF6WBÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS””◊ÊRóF"Á6WDGG&ñ'WFRÇv&ñ÷7W'&VÁBr¬wvRrì∞¢V«6RF"Á&V÷˜fTGG&ñ'WFRÇv&ñ÷7W'&VÁBrì∞¢–¢v∆¬ÊÜñFFV„◊ÊR”“wv∆¬s∞¢˜7G5ÊV¬ÊÜñFFV„◊ÊS””“wv∆¬s∞¢ñbáÊS””“wv∆¬ró∞¢ñbÇv∆ƒ∆ˆFVBó∑v∆ƒ∆ˆFVC◊G'VS∂vóB&VÊFW$6ˆ÷◊VÊóGï&ˆfñ∆T6ˆ÷÷VÁG2áÊV¬∆6ñB«W6W$ñB«&WfñWrì∑–¢&WGW&„∞¢–¢˜7G5ÊV¬ÊñÊÊW$ÖD‘√“s«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#‰∆ˆFñÊr˜7G>(
c¬˜‚s∞¢G'ó∞¢6ˆÁ7B˜7G3÷vóB∆ˆD6ˆ÷◊VÊóGîfVVBÜ6ñBì∞¢6ˆÁ7B6ˆ∆∆V7Fñˆ„◊ÊS””“w6fVBsˆvóB∆ˆD6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2Ü6ñBì¶ÁV∆√∞¢ñbá&WVW7B”÷6ˆÁFVÁE&WVW7G«¬ÊV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7Bfó6ñ&∆S÷6ˆ∆∆V7Fñˆ„ˆ6ˆ÷◊VÊóGîfVVE˜7G2Çw6fVBr«˜7G2∆6ˆ∆∆V7Fñˆ‚ìß˜7G2Êfñ«FW"á˜7C”Á˜7BÊWFÜ˜%ˆñC””◊W6W$ñBì∞¢6ˆÁ7B&˜s◊˜7C”Ê∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'vó&VB÷∆ˆ6¬◊&ˆfñ∆R◊˜7B"FF◊&ˆfñ∆R◊˜7B÷ñC“"G∂W66TÖD‘¬á˜7BÊñBó“"FF◊&ˆfñ∆R◊˜7B◊6V7Fñˆ„“"G∑ÊS””“w6fVBsÚw6fVBsß˜7BÊ∂ñÊC””“wvñ∂ísÚwvñ∂ís¢v∆FW7Bw“#„«7„‚G∂W66TÖD‘¬á˜7BÁFóF∆W«¬u˜7Bró”¬˜7„„«7‚&ñ÷ÜñFFV„“'G'VR#Ó(£¬˜7„„¬ˆ'WGFˆ„Ê∞¢6ˆÁ7B˜7G4ˆÊ«ì◊fó6ñ&∆RÊfñ«FW"á˜7C”‚ó46ˆ÷◊VÊóGïvñ∂íá˜7Bíì∞¢&ˆfñ∆Uvñ∂îVÁG&ñW3◊fó6ñ&∆RÊfñ«FW"Üó46ˆ÷◊VÊóGïvñ∂íì∞¢6ˆÁ7Bvñ∂ï6ÜV∆c◊&ˆfñ∆Uvñ∂îVÁG&ñW2Ê∆VÊwFÉÚs«6V7Fñˆ‚6∆73“'vñ∂í◊&ˆfñ∆R◊6ÜV∆b#„∆É3Âvñ∂íVÁG&ñW2«7„‚r∑&ˆfñ∆Uvñ∂îVÁG&ñW2Ê∆VÊwFÇ≤s¬˜7„„¬ˆÉ3‚r∞¢s∆Fób6∆73“'vñ∂í◊6ÜV∆b#‚r∑&ˆfñ∆Uvñ∂îVÁG&ñW2Ê÷ávñ∂ïFñ∆T÷&∑WíÊ¶ˆñ‚Çrrí≤s¬ˆFóc„¬˜6V7Fñˆ„‚s¢rs∞¢˜7G5ÊV¬ÊñÊÊW$ÖD‘√“Ü˜v‚bgÊS””“w˜7G2sÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF÷6ˆ÷◊VÊóGí÷FW7FñÊFñˆ„“&6ˆ◊˜6R#Ó˚»≤7&VFRÊWr˜7C¬ˆ'WGFˆ„‚s¢rrí∞¢áÊS””“w6fVBsÚáfó6ñ&∆RÊ÷á˜7C”Êó46ˆ÷◊VÊóGïvñ∂íá˜7Bì˜vñ∂ïFñ∆T÷&∑Wá˜7Bìß&˜rá˜7BííÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ6fVB˜7G2ñ‚FÜó26ˆ÷◊VÊóGí„¬˜‚rì†¢vñ∂ï6ÜV∆b≤s∆É3Â˜7G3¬ˆÉ3‚r≤á˜7G4ˆÊ«íÊ÷á&˜ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ˜7G2ñWB„¬˜‚ríì∞¢ñbá&WfñWró˜7G5ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFó6&∆VC◊G'VRì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbá&WVW7C””÷6ˆÁFVÁE&WVW7BbgÊV¬Êó46ˆÊÊV7FVBó˜7G5ÊV¬ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢–¢”∞¢˜7G5ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7Bvñ∂ì÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚◊vñ∂ï“rì∞¢ñbávñ∂íó∂˜V‰6ˆ÷◊VÊóGïvñ∂íá&ˆfñ∆Uvñ∂îVÁG&ñW2«vñ∂íÊFF6WBÊ˜VÂvñ∂í¬Çì”ÁfˆñB&VÊFW%ÊRá7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊSÚÁÊW«¬w˜7G2ríì∑&WGW&„∑–¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊&ˆfñ∆R◊˜7B÷ñE“rì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Ü'WGFˆ‚ÊFF6WBÁ&ˆfñ∆U˜7E6V7Fñˆ‚ì∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊˜7C“"r¥552ÊW66RÜ'WGFˆ‚ÊFF6WBÁ&ˆfñ∆U˜7DñBí≤r%“rìÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢w7F'Bw“ì∞¢“ì∞¢f˜"Ü6ˆÁ7BF"ˆbF'2óF"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁfˆñB&VÊFW%ÊRáF"ÊFF6WBÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRíì∞¢6ˆÁ7B&Wfñ˜W5ÊS◊7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS∞¢6ˆÁ7BñÊóFñ≈ÊS◊&Wfñ˜W5ÊSÚÊ6ñC””÷6ñBbg&Wfñ˜W5ÊRÁW6W$ñC””◊W6W$ñBbgF'2Á6ˆ÷RáF#”ÁF"ÊFF6WBÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS””◊&Wfñ˜W5ÊRÁÊRì˜&Wfñ˜W5ÊRÁÊS¢w˜7G2s∞¢fˆñB&VÊFW%ÊRÜñÊóFñ≈ÊRì∞¢ñbá&WfñWró∞¢ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ„¶Ê˜BÇ66∆˜6T∆ˆ6≈&ˆfñ∆Rì¶Ê˜BÖ∂FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊ÊU“íríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFó6&∆VC◊G'VRì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66∆˜6T∆ˆ6≈&ˆfñ∆RríÊˆÊ6∆ñ6≥“Çì”ÊG&gCˆÜ˜7BÊ6∆˜6W7BÇvFñ∆ˆrrìÚÊ6∆˜6RÇì¶˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñB¬Çì”ÁÊV¬Êó46ˆÊÊV7FVBì∞¢&WGW&‚G'VS∞¢–¢ñbÇ˜v‚ñ&ñÊD&ˆÊFVD6Ü∆∆VÊvRáÊV¬«∂ñCßW6W$ñB«W6W&Ê÷S¶Ê÷W“∆6ˆ◊Êñˆ‚ì∞¢ñbÜ˜v‚ófˆñB∆ˆD6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆RÇì∞¢6ˆÁ7BVFóE&ˆfñ∆S÷WfVÁC”Á∞¢6ˆÁ7BVFóF˜#◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆TVFóF˜"rì∞¢VFóF˜"ÊÜñFFV„÷f«6S∂VFóF˜"Ê˜V„◊G'VS∞¢VFóF˜"Á67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∞¢VFóF˜"ÁVW'ï6V∆V7F˜"ÜWfVÁBÊ7W'&VÁEF&vWBÊñC””“v6ˆ÷◊VÊóGîFD&ñÚsÚwFWáF&Vs¢w7V÷÷'írìÚÊfˆ7W2Çì∞¢”∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆TVFóBrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆VFóE&ˆfñ∆Rì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGîFD&ñÚrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆VFóE&ˆfñ∆Rì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆UˆñÁG2rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁfˆñB˜VÂˆñÁG4Üó7F˜'íÇíì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆UáríÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv∆FW7Brì∞¢ñbÜó46ˆ÷◊VÊóGï6V7Fñˆ‚Ü6ñB¬v∆FW7BríñvóB˜V‰6ˆ÷◊VÊóGî∆VFW&&ˆ&BÇì∞¢“ì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí◊&ˆfñ∆R◊'FÊW%“rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RÜ◊ï'FÊW"íì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï6VÊDvñgD'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰vñgE6Ü˜f˜%&ˆfñ∆RáW6W$ñB∆Ê÷R∆6ñBíì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66˜î˜v‰6ˆ÷◊VÊóGî÷V÷&W$ñBrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁfˆñB6˜î÷V÷&W$ñBáW6W$ñBíì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆U&WfñWrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñB¬Çì”ÁÊV¬Êó46ˆÊÊV7FVB«G'VRíì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66∆˜6T∆ˆ6≈&ˆfñ∆RrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á&WfñWp¢ˆ˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñB∆6ñB¬Çì”ÁÊV¬Êó46ˆÊÊV7FVBê¢ßvó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÉ˜vó&VDvÙ&6≤Çì¶˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚á7FFRÊ6ˆ÷◊VÊóGïF#””“w&ˆfñ∆RsÚv∆FW7Bsß7FFRÊ6ˆ÷◊VÊóGïF"íì∞¢ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊6ˆ6ñ≈“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢6ˆÁ7Bw&˜W÷'WGFˆ‚ÊFF6WBÊ6ˆ÷◊VÊóGï6ˆ6ñ¬∆ñG3◊6ˆ6ñƒw&˜W5∂w&˜W◊«≈µ”∞¢∆WB6V7Fñˆ„◊ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï6ˆ6ñƒ∆ó7Brì∞¢ñbÇ6V7Fñˆ‚ó∑6V7Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑6V7Fñˆ‚ÊñC“v6ˆ÷◊VÊóGï6ˆ6ñƒ∆ó7Bs∑6V7Fñˆ‚Ê6∆74Ê÷S“w&ˆfñ∆R◊6ˆ6ñ¬÷∆ó7Bs∑ÊV¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí◊6ˆ6ñ¬÷6˜VÁG2rìÚÊgFW"á6V7Fñˆ‚ì∑–¢ñbÇñG2Ê∆VÊwFÇó∑6V7Fñˆ‚ÊñÊÊW$ÖD‘√“s∆É3‚r∂W66TÖD‘¬Üw&˜Wí≤s¬ˆÉ3„«6∆73“&ÜñÁB#‰ÊÚ6ˆ÷◊VÊóGír∂W66TÖD‘¬Üw&˜Wí≤rñWB„¬˜‚s∑&WGW&„∑–¢6ˆÁ7B∂FF¶÷V÷&W'2∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇwW6W%ˆñB∆Êñ6∂Ê÷R∆fF%˜W&¬ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊñ‚ÇwW6W%ˆñBr∆ñG2ì∞¢ñbÜW'&˜"ó∑6V7Fñˆ‚ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WGW&„∑–¢6ˆÁ7B&ˆfñ∆W3÷ÊWr÷ÇÜ÷V÷&W'7«≈µ“íÊ÷Ü””Â∂“ÁW6W%ˆñB∆’“íì∞¢6V7Fñˆ‚ÊñÊÊW$ÖD‘√“s∆É3‚r∂W66TÖD‘¬Üw&˜Wí≤s¬ˆÉ3‚r∂ñG2Ê÷ÜñC”Á∂6ˆÁ7B◊&ˆfñ∆W2ÊvWBÜñBì∑&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ˆfñ∆R◊6ˆ6ñ¬◊W'6ˆ‚"FF÷6ˆ÷◊VÊóGí◊6ˆ6ñ¬◊W'6ˆ„“"r∂W66TÖD‘¬ÜñBí≤r#‚r∑&ˆfñ∆UvTfF"áÚÊfF%˜W&¬∆ñBí≤s∆#‚r∂W66TÖD‘¬áÚÊÊñ6∂Ê÷W«¬t6ˆ÷◊VÊóGí÷V÷&W"rí≤s¬ˆ#„«7„ÂfñWr&ˆfñ∆R(i#¬˜7„„¬ˆ'WGFˆ„‚s∑“íÊ¶ˆñ‚Çrrì∞¢6V7Fñˆ‚ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ˆ÷◊VÊóGí◊6ˆ6ñ¬◊W'6ˆÂ“ríÊf˜$V6ÇÜ#”Ê"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Ê˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RÜ"ÊFF6WBÊ6ˆ÷◊VÊóGï6ˆ6ñ≈W'6ˆ‚ííì∞¢“íì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGîfˆ∆∆˜t'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢G'ó∞¢vóB6WD6ˆ÷◊VÊóGï&ˆfñ∆Tfˆ∆∆˜rÜ6ñB«VñB«W6W$ñB¬fˆ∆∆˜vñÊrì∞¢vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–¢“ì∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&V∆FñˆÁ6Üó'F‚rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&V∆FñˆÁ6Üó2ríÊñÁ6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«&WVW7FW%ˆñCßVñB«&V6óñVÁEˆñCßW6W$ñB«7FGW3¢wVÊFñÊrw“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∑Fˆ7BÇt6ˆ÷◊VÊóGí&V∆FñˆÁ6Üó&WVW7B6VÁB‚rì∂vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–¢“ì∞¢f˜"Ü6ˆÁ7B∂'WGFˆ‰ñB«7FGW5“ˆbµ≤vFV6∆ñÊT6ˆ÷◊VÊóGï&V∆FñˆÁ6Üór¬vFV6∆ñÊVBu“≈≤v6Ê6Vƒ6ˆ÷◊VÊóGï&V∆FñˆÁ6Üór¬vFV6∆ñÊVBu“≈≤vVÊD6ˆ÷◊VÊóGï&V∆FñˆÁ6Üór¬vVÊFVBu’“ó∞¢ÊV¬ÁVW'ï6V∆V7F˜"Çr2r∂'WGFˆ‰ñBìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbá7FGW3””“vVÊFVBrbbvóBvó&VDFñ∆ˆrÇtVÊBFÜó26ˆ÷◊VÊóGí&V∆FñˆÁ6ÜóÚríó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&V∆FñˆÁ6Üó2ríÁWFFRá∑7FGW2«WFFVEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇí¬‚‚‚á7FGW3””“vVÊFVBs˜∂VÊFVEˆ'ìßVñG”ß∑“ó“íÊWÇvñBr«&V∆FñˆÁ6ÜóÊñBì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∑Fˆ7Bá7FGW3””“vVÊFVBsÚt6ˆ÷◊VÊóGí&V∆FñˆÁ6ÜóVÊFVB‚s¢u&V∆FñˆÁ6Üó&WVW7B6∆˜6VB‚rì∂vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–¢“ì∞¢–¢ÊV¬ÁVW'ï6V∆V7F˜"Çr666WD6ˆ÷◊VÊóGï&V∆FñˆÁ6ÜórìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&V∆FñˆÁ6Üó2ríÁWFFRá∑7FGW3¢v66WFVBr«WFFVEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇvñBr«&V∆FñˆÁ6ÜóÊñBì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∑Fˆ7BÇt6ˆ÷◊VÊóGí&V∆FñˆÁ6Üó66WFVB‚rì∂vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáW6W$ñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑–¢“ì∞¢&WGW&‚G'VS∞¢÷6F6ÇÜRó∂ñbÜó47W'&VÁBÇíó∑Fˆ7BÜW'&˜%FWáBÜRíì∑&WGW&‚f«6S∑◊–ß–¶7ñÊ2gVÊ7Fñˆ‚∆ˆD6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆RÇó∞¢6ˆÁ7B6ñC◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«VñC◊7FFRÁW6W#ÚÊñB∆V√÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇv6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆Rrì∞¢ñbÇ6ñG«¬VñG«¬V¬ó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇvÊñ6∂Ê÷R∆&ñÚ∆fF%˜W&¬∆6˜fW%˜W&¬«6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«VñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B∂FF¶v∆ˆ&≈&ˆfñ∆R∆W'&˜#¶v∆ˆ&ƒW'&˜'”÷vóB6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷R∆fF%˜W&¬ríÊWÇvñBr«VñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜv∆ˆ&ƒW'&˜"óFá&˜rv∆ˆ&ƒW'&˜#∞¢6ˆÁ7Bv∆ˆ&ƒÊ÷S÷v∆ˆ&≈&ˆfñ∆SÚÁW6W&Ê÷W««7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"s∞¢6ˆÁ7Bv∆ˆ&ƒfF#÷v∆ˆ&≈&ˆfñ∆SÚÊfF%˜W&«««7FFRÁ&ˆfñ∆SÚÊfF%˜W&««¬rs∞¢6ˆÁ7BFVfV«DÊñ6∂Ê÷S“Üv∆ˆ&ƒÊ÷W«¬t÷V÷&W"ríÁ6∆ñ6RÉ√Cì∞¢ñbÇFFó∞¢6ˆÁ7B∂W'&˜#¶7&VFTW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁW6W'Bá∞¢6ˆ÷◊VÊóGïˆñC¶6ñB«W6W%ˆñCßVñB∆Êñ6∂Ê÷S¶FVfV«DÊñ6∂Ê÷R∆fF%˜W&√¶v∆ˆ&ƒfF'«∆ÁV∆¬∆&ñÛ¢rp¢“«∂ˆ‰6ˆÊf∆ñ7C¢v6ˆ÷◊VÊóGïˆñB«W6W%ˆñBr∆ñvÊ˜&TGW∆ñ6FW3ßG'VW“ì∞¢ñbÜ7&VFTW'&˜"óFá&˜r7&VFTW'&˜#∞¢–¢6ˆÁ7B7W'&VÁDÊ÷S÷FFÚÊÊñ6∂Ê÷W«∆FVfV«DÊñ6∂Ê÷S∞¢6ˆÁ7B7W'&VÁDfF#÷FFÚÊfF%˜W&««∆v∆ˆ&ƒfF#∞¢V¬ÊñÊÊW$ÖD‘√“s∆Fób6∆73“&6ˆ÷◊VÊóGí÷6˜fW"÷VFóF˜"#„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGí&ˆfñ∆R&ÊÊW#∆ñÁWBñC“&6ˆ÷◊VÊóGî6˜fW%W∆ˆB"GóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√„«6∆73“&ÜñÁB#ÂW∆ˆB&ÊÊW"f˜"FÜó26ˆ÷◊VÊóGí&ˆfñ∆RˆÊ«íáWFÚ‘"í„¬˜„¬ˆFóc„∆f˜&“ñC“&6ˆ÷◊VÊóGî∆ˆ6≈&ˆfñ∆Tf˜&“#„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGíÊñ6∂Ê÷S∆ñÁWBÊ÷S“&Êñ6∂Ê÷R"÷Ü∆VÊwFÉ“#C"&WVó&VBf«VS“"r∂W66TÖD‘¬Ü7W'&VÁDÊ÷Rí≤r#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGí&ñˆw&áì«FWáF&VÊ÷S“&&ñÚ"÷Ü∆VÊwFÉ“##"&˜w3“#2#‚r∂W66TÖD‘¬ÜFFÚÊ&ñ˜«¬rrí≤s¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6ˆ÷◊VÊóGífF"U$√∆ñÁWBÊ÷S“&fF%˜W&¬"GóS“'W&¬"∆6VÜˆ∆FW#“&áGG3¢Ú˛(
b"f«VS“"r∂W66TÖD‘¬Ü7W'&VÁDfF'«¬rrí≤r#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#Âñˆ∂í6ˆ◊Êñˆ„«6V∆V7BÊ÷S“'6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚"WFˆ6ˆ◊∆WFS“&ˆfb#„∆˜Fñˆ‚f«VS“&f«6R"r≤ÇFFÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„Úr6V∆V7FVBs¢rrí≤s‰ÊÚ6ˆ◊Êñˆ„¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'G'VR"r≤ÜFFÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„Úr6V∆V7FVBs¢rrí≤sÂ6Ü˜r◊ív∆ˆ&¬6ˆ◊Êñˆ„¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„«6∆73“&ÜñÁB#‰6ˆ◊ÊñˆÁ26‚ˆÊ«í&R6ÜÊvVBˆ‚ñ˜W"v∆ˆ&¬&ˆfñ∆R‚FÜó26ˆ÷◊VÊóGí6WGFñÊrˆÊ«í6ˆÁG&ˆ«2fó6ñ&ñ∆óGí„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í6÷∆¬#Â6fR6ˆ÷◊VÊóGí&ˆfñ∆S¬ˆ'WGFˆ„„¬ˆf˜&”‚s∞¢ÚÚ∂VWFÜRfó6ñ&∆R6ˆ÷◊VÊóGí&ˆfñ∆R7ñÊ6á&ˆÊó¶VBvóFÇg&W6Ç6W'fW"FF‡¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ˆ÷◊VÊóGï&ˆfñ∆TFó7∆íÇó∞¢6ˆÁ7B∂FF¶g&W6Ç∆W'&˜#¶g&W6ÑW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁ6V∆V7BÇv&ñÚ«6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚ríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«VñBíÁ6ñÊv∆RÇì∞¢ñbÜg&W6ÑW'&˜"óFá&˜rg&W6ÑW'&˜#∞¢ñbÇV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7BFWFñ√÷V¬Ê6∆˜6W7BÇrÊ6ˆ÷◊VÊóGí÷∆ˆ6¬◊&ˆfñ∆R÷FWFñ¬rì∞¢6ˆÁ7B÷ñ‰&ñÛ÷FWFñ√ÚÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGï&ˆfñ∆T&ñÚrì∞¢ñbÜ÷ñ‰&ñÚñ÷ñ‰&ñÚÁFWáD6ˆÁFVÁC÷g&W6ÇÊ&ñ˜«¬tÊÚ6ˆ÷◊VÊóGí&ñˆw&áíñWB‚s∞¢6ˆÁ7B6V∆V7F˜#÷V¬ÁVW'ï6V∆V7F˜"Çw6V∆V7E∂Ê÷S“'6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚%“rì∞¢ñbá6V∆V7F˜"bb6V∆V7F˜"ÊFó6&∆VBó∑6V∆V7F˜"Áf«VS÷g&W6ÇÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„ÚwG'VRs¢vf«6Rs∑6V∆V7F˜"ÊFF6WBÁ6fVEf«VS◊6V∆V7F˜"Áf«VS∑–¢ñbÇFWFñ¬ó&WGW&„∞¢ñbÇg&W6ÇÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚ó∂FWFñ¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚rìÚÁ&V÷˜fRÇì∑&WGW&„∑–¢6ˆÁ7B∂FFßWB∆W'&˜#ßWDW'&˜'”÷vóB6"Á'2Çv◊ïˆ&ˆÊFVEˆ6ˆ◊Êñˆ‚rì∞¢ñbÇFWFñ¬Êó46ˆÊÊV7FVBó&WGW&„∞¢∆WB6V7Fñˆ„÷FWFñ¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚rì∞¢ñbÇ6V7Fñˆ‚ó∑6V7Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑6V7Fñˆ‚Ê6∆74Ê÷S“v6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚s∂FWFñ¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí◊6ˆ6ñ¬÷6˜VÁG2rìÚÊgFW"á6V7Fñˆ‚ì∑–¢6V7Fñˆ‚ÊñÊÊW$ÖD‘√“rr≤áWBbbWDW'&˜#˜&ˆfñ∆Uñˆ∂î÷&∑WáWB«G'VRì¢s«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬áWDW'&˜#ˆW'&˜%FWáBáWDW'&˜"ì¢tÊÚv∆ˆ&¬6ˆ◊Êñˆ‚WVóVB‚rí≤s¬˜‚rì∞¢–¢&Vg&W6Ñ6ˆ÷◊VÊóGï&ˆfñ∆TFó7∆íÇíÊ6F6ÇÜW'#”Ê6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí&ˆfñ∆R&Vg&W6Çfñ∆VC¢r∆W'"íì∞¢ÚÚ6f&í6‚&W7F˜&R7F∆Rf˜&“f«VW2ˆ‚&Vg&W6Ç¬˜fW'&ñFñÊrFÜR6W'fW"◊6V∆V7FVB˜Fñˆ‚‡¢6ˆÁ7B6ˆ◊ÊñˆÂ6V∆V7C÷V¬ÁVW'ï6V∆V7F˜"Çw6V∆V7E∂Ê÷S“'6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚%“rì∞¢ñbÜ6ˆ◊ÊñˆÂ6V∆V7Bó∞¢6ˆ◊ÊñˆÂ6V∆V7BÁf«VS÷FFÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„””◊G'VSÚwG'VRs¢vf«6Rs∞¢6ˆ◊ÊñˆÂ6V∆V7BÊFF6WBÁ6fVEf«VS÷6ˆ◊ÊñˆÂ6V∆V7BÁf«VS∞¢6ˆ◊ÊñˆÂ6V∆V7BÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr∆7ñÊ2Çì”Á∞¢6ˆÁ7BÊWáC÷6ˆ◊ÊñˆÂ6V∆V7BÁf«VS””“wG'VRr«&Wfñ˜W3÷6ˆ◊ÊñˆÂ6V∆V7BÊFF6WBÁ6fVEf«VS∞¢6ˆ◊ÊñˆÂ6V∆V7BÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FFßWFFVB∆W'&˜#ßWFFTW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁWFFRá∑6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ„¶ÊWáB«WFFVEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«VñBíÁ6V∆V7BÇw6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚ríÁ6ñÊv∆RÇì∞¢ñbáWFFTW'&˜"óFá&˜rWFFTW'&˜#∞¢ñbáWFFVCÚÁ6Ü˜uˆv∆ˆ&≈ˆ6ˆ◊Êñˆ‚”÷ÊWáBóFá&˜rÊWrW'&˜"Çt6ˆ◊Êñˆ‚6WGFñÊrv2Ê˜B6fVB‚rì∞¢6ˆ◊ÊñˆÂ6V∆V7BÊFF6WBÁ6fVEf«VS÷ÊWáCÚwG'VRs¢vf«6Rs∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGï&ˆfñ∆TFó7∆íÇì∞¢Fˆ7BÜÊWáCÚtv∆ˆ&¬6ˆ◊Êñˆ‚VÊ&∆VBf˜"FÜó26ˆ÷◊VÊóGí‚s¢t6ˆ÷◊VÊóGí6ˆ◊Êñˆ‚ÜñFFV‚‚rì∞¢6ˆÁ7B∂FFßWB∆W'&˜#ßWDW'&˜'”÷ÊWáCˆvóB6"Á'2Çv◊ïˆ&ˆÊFVEˆ6ˆ◊Êñˆ‚rìß∂FF¶ÁV∆¬∆W'&˜#¶ÁV∆«”∞¢ñbáWDW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí6ˆ◊Êñˆ‚&WfñWs¢r«WDW'&˜"ì∞¢6ˆÁ7BFWFñ√÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷∆ˆ6¬◊&ˆfñ∆R÷FWFñ¬rì∞¢ñbÜFWFñ¬ó∞¢∆WB6V7Fñˆ„÷FWFñ¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚rì∞¢ñbÜÊWáBó∞¢ñbÇ6V7Fñˆ‚ó∑6V7Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑6V7Fñˆ‚Ê6∆74Ê÷S“v6ˆ÷◊VÊóGí÷6ˆ◊Êñˆ‚◊6V7Fñˆ‚s∂6ˆÁ7B6˜VÁG3÷FWFñ¬ÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí◊6ˆ6ñ¬÷6˜VÁG2rì∂ñbÜ6˜VÁG2ñ6˜VÁG2ÊgFW"á6V7Fñˆ‚ì∑–¢ñbá6V7Fñˆ‚ó6V7Fñˆ‚ÊñÊÊW$ÖD‘√“rr≤áWC˜&ˆfñ∆Uñˆ∂î÷&∑WáWB«G'VRì¢s«6∆73“&ÜñÁB#‰6ˆ◊Êñˆ‚VÊfñ∆&∆R‚&V˜V‚ñ˜W"&ˆfñ∆RFÚ&WG'í„¬˜‚rì∞¢÷V«6R6V7Fñˆ„ÚÁ&V÷˜fRÇì∞¢–¢÷6F6ÇÜW'"ó∂6ˆ◊ÊñˆÂ6V∆V7BÁf«VS◊&Wfñ˜W3∑Fˆ7BÇt6˜V∆BÊ˜BWFFR6ˆ◊Êñˆ„¢r∂W'&˜%FWáBÜW'"íì∑–¢fñÊ∆«ó∂ñbÜ6ˆ◊ÊñˆÂ6V∆V7BÊó46ˆÊÊV7FVBñ6ˆ◊ÊñˆÂ6V∆V7BÊFó6&∆VC÷f«6S∑–¢“ì∞¢–¢V¬ÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî6˜fW%W∆ˆBrìÚÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7Bfñ∆S÷WfVÁBÁF&vWBÊfñ∆W3ÚÂ≥”∂ñbÇfñ∆Ró&WGW&„∞¢6ˆÁ7BñÁWC÷WfVÁBÁF&vWC∂ñÁWBÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ÜV6µ&ˆfñ∆Tñ÷vRÜfñ∆Rì∞¢6ˆÁ7BWáC“á≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw“ï∂fñ∆RÁGóU”∞¢6ˆÁ7BFÉ◊VñB≤rˆ6ˆ÷◊VÊóFñW2Úr∂6ñB≤rˆ6˜fW"“r∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B∂W'&˜#ßW∆ˆDW'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Çw&ˆfñ∆R÷÷VFñríÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóR∆66ÜT6ˆÁG&ˆ√¢s3cr«W6W'C¶f«6W“ì∞¢ñbáW∆ˆDW'&˜"óFá&˜rW∆ˆDW'&˜#∞¢6ˆÁ7B6˜fW%˜W&√◊6"Á7F˜&vRÊg&ˆ“Çw&ˆfñ∆R÷÷VFñríÊvWEV&∆ñ5W&¬áFÇíÊFFÁV&∆ñ5W&√∞¢6ˆÁ7B∂W'&˜#ß6fTW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁWFFRá∂6˜fW%˜W&¬«WFFVEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«VñBì∞¢ñbá6fTW'&˜"óFá&˜r6fTW'&˜#∞¢Fˆ7BÇt6ˆ÷◊VÊóGí&ˆfñ∆R&ÊÊW"6fVB‚rì∞¢vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáVñBì∞¢÷6F6ÇÜW'"ó∑Fˆ7BÇt6˜V∆BÊ˜BW∆ˆB6ˆ÷◊VÊóGí&ÊÊW#¢r∂W'&˜%FWáBÜW'"íì∑–¢fñÊ∆«ó∂ñÁWBÊFó6&∆VC÷f«6S∂ñÁWBÁf«VS“rs∑–¢“ì∞¢V¬ÁVW'ï6V∆V7F˜"Çvf˜&“rìÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2S”Á∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7Bc÷RÊ7W'&VÁEF&vWC∂6ˆÁ7BÊñ6∂Ê÷S÷bÊV∆V÷VÁG2ÊÊñ6∂Ê÷RÁf«VRÁG&ñ“Çí∆&ñÛ÷bÊV∆V÷VÁG2Ê&ñÚÁf«VRÁG&ñ“Çí∆fF%˜W&√÷bÊV∆V÷VÁG2ÊfF%˜W&¬Áf«VRÁG&ñ“Çó«∆ÁV∆√∞¢ñbÇÊñ6∂Ê÷Ró&WGW&‚Fˆ7BÇtVÁFW"6ˆ÷◊VÊóGíÊñ6∂Ê÷R‚rì∞¢6ˆÁ7B6fT'WGFˆ„÷bÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∂ñbá6fT'WGFˆ‚ó6fT'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FFß6fVB∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁWFFRá∂Êñ6∂Ê÷R∆&ñÚ∆fF%˜W&¬«WFFVEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«VñBíÁ6V∆V7BÇvÊñ6∂Ê÷R∆&ñÚ∆fF%˜W&¬ríÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ6fVBóFá&˜rÊWrW'&˜"Çt6ˆ÷◊VÊóGí&ˆfñ∆RWFFR&WGW&ÊVBÊÚ&V6˜&B‚rì∞¢6ˆÁ7Bfó6ñ&∆T&ñÛ÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇv6ˆ÷◊VÊóGï&ˆfñ∆T&ñÚrì∞¢ñbáfó6ñ&∆T&ñÚófó6ñ&∆T&ñÚÁFWáD6ˆÁFVÁC◊6fVBÊ&ñ˜«¬tÊÚ6ˆ÷◊VÊóGí&ñˆw&áíñWB‚s∞¢Fˆ7BÇt6ˆ÷◊VÊóGí&ˆfñ∆R6fVB‚rì∞¢G'ó∂vóB&Vg&W6Ñ6ˆ÷◊VÊóGï&ˆfñ∆TFó7∆íÇì∑÷6F6Çá&Vg&W6ÑW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí&WfñWr&Vg&W6Çfñ∆VC¢r«&Vg&W6ÑW'&˜"ì∑–¢G'ó∂vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RáVñBì∑÷6F6Çá&Vg&W6ÑW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí&ˆfñ∆R&Vg&W6Çfñ∆VC¢r«&Vg&W6ÑW'&˜"ì∑–¢÷6F6ÇÜW'"ó∑Fˆ7BÇt6˜V∆BÊ˜B6fR6ˆ÷◊VÊóGí&ˆfñ∆S¢r∂W'&˜%FWáBÜW'"íì∑–¢fñÊ∆«ó∂ñbá6fT'WGFˆ„ÚÊó46ˆÊÊV7FVBó6fT'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢÷6F6ÇÜRó∂V¬ÁFWáD6ˆÁFVÁC“t6ˆ÷◊VÊóGí&ˆfñ∆RVÊfñ∆&∆S¢r∂W'&˜%FWáBÜRì∑–ß–¶6ˆÁ7BVÊFñÊu˜7E&V7FñˆÁ3÷ÊWr6WBÇì∞¶7ñÊ2gVÊ7Fñˆ‚Fˆvv∆U˜7E&V7Fñˆ‚ÜñB«&V7Fñˆ‚∆'WGFˆ‚ó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∞¢ñbÇW6W$ñG«¬6ˆ÷◊VÊóGíó&WGW&„∞¢6ˆÁ7B∂Wì‘•4Ù‚Á7G&ñÊvñgíÖ∑W6W$ñB∆ñB«&V7FñˆÂ“ì∞¢ñbáVÊFñÊu˜7E&V7FñˆÁ2ÊÜ2Ü∂Wííó&WGW&„∞¢VÊFñÊu˜7E&V7FñˆÁ2ÊFBÜ∂Wíì∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóBíÇr˜˜7G2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤r˜&V7FñˆÁ2r¬uı5Br«∑&V7FñˆÁ“ì∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W$ñG««7FFRÁvR”“v6ˆ÷◊VÊóGíw««7FFRÊ7FófT6ˆ÷◊VÊóGí”÷6ˆ÷◊VÊóGíó&WGW&„∞¢6ˆÁ7B˜7C“á7FFRÁ˜7G7«≈µ“íÊfñÊBá”Â7G&ñÊráÊñBì””’7G&ñÊrÜñBíì∞¢ñbá˜7Bó∞¢6ˆÁ7B7FófS“&W7V«BÊ7FófS∞¢6ˆÁ7Bˆ∆D7FófS“á˜7BÊ◊ï˜&V7FñˆÁ7«≈µ“íÊñÊ6«VFW2á&V7Fñˆ‚ì∞¢˜7BÊ◊ï˜&V7FñˆÁ3÷7FófSı≤‚‚ÊÊWr6WBÖ≤‚‚‚á˜7BÊ◊ï˜&V7FñˆÁ7«≈µ“í«&V7FñˆÂ“ï”¢á˜7BÊ◊ï˜&V7FñˆÁ7«≈µ“íÊfñ«FW"á#”Á"”◊&V7Fñˆ‚ì∞¢˜7BÁ&V7FñˆÂˆ6˜VÁG3◊≤‚‚‚á˜7BÁ&V7FñˆÂˆ6˜VÁG7««∑“ó”∞¢ñbÜ7FófR”÷ˆ∆D7FófRó˜7BÁ&V7FñˆÂˆ6˜VÁG5∑&V7FñˆÂ”‘÷FÇÊ÷ÇÉƒÁV÷&W"á˜7BÁ&V7FñˆÂˆ6˜VÁG5∑&V7FñˆÂ◊«√í≤Ü7FófSÛ¢”íì∞¢–¢G'ó∂vóB&Vg&W6Ñ6ˆ÷◊VÊóGï˜7G2Çì∑–¢6F6ÇÜW'&˜"ó∑Fˆ7BÇu&V7Fñˆ‚6fVB‚6˜V∆BÊ˜B&Vg&W6ÇFÜR6ˆ÷◊VÊóGífVVC¢r∂W'&˜%FWáBÜW'&˜"íì∑–¢÷6F6ÇÜRó∑Fˆ7BÇt6˜V∆BÊ˜B6fR&V7Fñˆ„¢r∂W'&˜%FWáBÜRíì∑–¢fñÊ∆«ó∑VÊFñÊu˜7E&V7FñˆÁ2ÊFV∆WFRÜ∂Wíì∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–ß–¶gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGï˜7D6ˆ÷÷VÁG2á6V7Fñˆ‚«˜7B«&Vg&W6Çó∞¢ñbÇ6V7Fñˆ‚ó&WGW&„∞¢fˆñB∆ˆE&ˆfñ∆T6ˆ÷÷VÁDñ÷vW2á6V7Fñˆ‚ì∞¢6V7Fñˆ‚ÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6Ü˜r◊&W«ï“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6ˆÁ7Bf˜&”◊6V7Fñˆ‚ÁVW'ï6V∆V7F˜"Çu∂FF◊&W«í÷f˜&”“"r¥552ÊW66RÜ'WGFˆ‚ÊFF6WBÁ6Ü˜u&W«íí≤r%“rì∞¢ñbÜf˜&“ó∂f˜&“ÊÜñFFV„“f˜&“ÊÜñFFV„∂ñbÇf˜&“ÊÜñFFV‚ñf˜&“ÁVW'ï6V∆V7F˜"ÇwFWáF&VrìÚÊfˆ7W2Çì∑–¢“íì∞¢6V7Fñˆ‚ÁVW'ï6V∆V7F˜$∆¬Çvf˜&“ríÊf˜$V6ÇÜf˜&””Êf˜&“ÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜvóB7V&÷óE&ˆfñ∆T6ˆ÷÷VÁBÜf˜&“∆ÁV∆¬∆ÁV∆¬«˜7BÊñBíó∞¢G'ó∂vóB&Vg&W6ÇÇì∑–¢6F6ÇÜW'&˜"ó∑Fˆ7BÇt6ˆ÷÷VÁB˜7FVB‚6˜V∆BÊ˜B&Vg&W6Ç6ˆ÷÷VÁG3¢r∂W'&˜%FWáBÜW'&˜"íì∑–¢–¢“íì∞¢GF6Ñ6ˆ÷÷VÁD7FñˆÁ2á6V7Fñˆ‚∆7ñÊ2ñC”Á∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñG«¬vóBvó&VDFñ∆ˆrÇtFV∆WFRFÜó26ˆ÷÷VÁCÚró««7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çw˜7Eˆ6ˆ÷÷VÁG2ríÊFV∆WFRÇíÊWÇvñBr∆ñBíÊWÇw˜7EˆñBr«˜7BÊñBíÁ6V∆V7BÇvñBríÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇFFóFá&˜rÊWrW'&˜"ÇuFÜR6ˆ÷÷VÁBó2ÊÚ∆ˆÊvW"fñ∆&∆R‚rì∞¢Fˆ7BÇt6ˆ÷÷VÁBFV∆WFVB‚rì∞¢vóB&Vg&W6ÇÇì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢“¬ÜñB∆&ˆGí∆VFóFVEˆBì”Á∞¢6ˆÁ7B6ˆ÷÷VÁC◊˜7BÊ6ˆ÷÷VÁG3ÚÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÜ6ˆ÷÷VÁBîˆ&¶V7BÊ76ñv‚Ü6ˆ÷÷VÁB«∂&ˆGí∆VFóFVEˆG“ì∞¢“ì∞ß–†¶∆WBñÊ&˜Ö&Vg&W6Ö6WVVÊ6S”∞¶gVÊ7Fñˆ‚Fó&V7D6ÜDñFVÁFóGíáBó∞¢6ˆÁ7B◊CÚÊFó&V7EVW#∞¢ñbÇó&WGW&‚rs∞¢&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷6ÜB◊&ˆfñ∆S“"r∂W66TÖD‘¬áÊñBí≤r"7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£É∂&6∂w&˜VÊCßG&Á7&VÁC∂&˜&FW#£∑FFñÊs£∂6ˆ∆˜#¶ñÊÜW&óC∑FWáB÷∆ñv„¶∆VgC∂fˆÁC¶ñÊÜW&óC∂7W'6˜#ßˆñÁFW"#„«7‚6∆73“'vó&VB◊&W6VÊ6R÷fF""7Gñ∆S“'vñGFÉ£C'É∂ÜVñváC£C'É∂f∆WÇ◊6á&ñÊ≥£∂&˜&FW"◊&FóW3£SS∂˜fW&f∆˜s¶ÜñFFV„∂Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂&6∂w&˜VÊC¢3#ÉÉ6R#‚r≤áÊfF%˜W&√Ús∆ñ÷r∆ˆFñÊs“&∆ßí"FV6ˆFñÊs“&7ñÊ2"7&3“"r∂W66TÖD‘¬áÊfF%˜W&¬í≤r"«C“""7Gñ∆S“'vñGFÉ£S∂ÜVñváC£S∂ˆ&¶V7B÷fóC¶6˜fW"#‚s¢urrí∂66˜VÁE&W6VÊ6T÷&∑WáÊñBí≤s¬˜7„„«7G&ˆÊr7Gñ∆S“&˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∂W66TÖD‘¬áÁW6W&Ê÷Rí∂î&˜D&FvRáí≤s¬˜7G&ˆÊs„¬ˆ'WGFˆ„‚s∞ß–¶gVÊ7Fñˆ‚&ñÊD6ÜE&ˆfñ∆W2á&ˆ˜Bó∑&ˆ˜BÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB◊&ˆfñ∆U“ríÊf˜$V6ÇÜ#”Ê"ÊˆÊ6∆ñ6≥“Çì”Á7FFRÁvS””“v6ˆ÷◊VÊóGísˆ˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆RÜ"ÊFF6WBÊ6ÜE&ˆfñ∆Rì¶˜V‰÷V÷&W%&ˆfñ∆RÜ"ÊFF6WBÊ6ÜE&ˆfñ∆Ríì∑–¶∆WBñÊ&˜ÖFá&VG5W6W$ñC÷ÁV∆√∞¶∆WBñÊ&˜ÖVÁ&VE&WVW7C”∞¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÑñÊ&˜ÖVÁ&VBÇó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñB«Fá&VG3◊7FFRÁFá&VG3∞¢ñbÇW6W$ñG««7FFRÁvR”“v6ÜG2w««7FFRÊ7FófUFá&VG«∆Fˆ7V÷VÁBÊÜñFFVÁ«∆ñÊ&˜ÖFá&VG5W6W$ñB”◊W6W$ñBó&WGW&„∞¢6ˆÁ7B&WVW7C“≤∂ñÊ&˜ÖVÁ&VE&WVW7C∞¢6ˆÁ7B∂v∆ˆ&≈”÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÖ∞¢6"Á'2Çwvó&VEˆv∆ˆ&≈˜VÁ&VEˆ6˜VÁG2rí¿¢&Vg&W6Ñ6ˆ÷◊VÊóGî6ÜEVÁ&VBÇê¢“ì∞¢ñbá&WVW7B”÷ñÊ&˜ÖVÁ&VE&WVW7G««7FFRÁW6W#ÚÊñB”◊W6W$ñG««Fá&VG2”◊7FFRÁFá&VG7««7FFRÁvR”“v6ÜG2w««7FFRÊ7FófUFá&VBó&WGW&„∞¢ñbÜv∆ˆ&¬Á7FGW3””“vgV∆fñ∆∆VBrbbv∆ˆ&¬Áf«VRÊW'&˜"ó∞¢6ˆÁ7B6˜VÁG3÷ÊWr÷ÇÜv∆ˆ&¬Áf«VRÊFF«≈µ“íÊ÷á&˜s”Âµ7G&ñÊrá&˜rÁFá&VEˆñBíƒÁV÷&W"á&˜rÁVÁ&VEˆ6˜VÁBï“íì∞¢f˜"Ü6ˆÁ7BFá&VBˆbFá&VG2ññbÜó4v∆ˆ&≈Fá&VBáFá&VBíóFá&VBÁVÁ&VD6˜VÁC÷6˜VÁG2ÊvWBÖ7G&ñÊráFá&VBÊñBíó«√∞¢WFFUvó&VD6ÜD&FvW2Çì∞¢–ß–ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”ÁfˆñB&Vg&W6ÑñÊ&˜ÖVÁ&VBÇí√3ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6ÑñÊ&˜ÖVÁ&VBÇì∑“ì∞¶7ñÊ2gVÊ7Fñˆ‚∆ˆEFá&VG2Çó∞¢6ˆÁ7B6WVVÊ6S“≤∂ñÊ&˜Ö&Vg&W6Ö6WVVÊ6S∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñBó∂ñÊ&˜ÖFá&VG5W6W$ñC÷ÁV∆√∑7FFRÁFá&VG3’µ”∑&WGW&„∑–¢6ˆÁ7Bó47W'&VÁC“Çì”Á6WVVÊ6S””÷ñÊ&˜Ö&Vg&W6Ö6WVVÊ6Rbg7FFRÁW6W#ÚÊñC””◊W6W$ñC∞¢G'ó∞¢6ˆÁ7B∂B∆÷V÷&W'6Üó«VÁ&VE”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢íÇ"˜Fá&VG3ˆg&W6É“"¥FFRÊÊ˜rÇíí¿¢6"Êg&ˆ“Ç'Fá&VEˆ÷V÷&W'2"íÁ6V∆V7BÇ'Fá&VEˆñB"íÊWÇ'W6W%ˆñB"«W6W$ñBíÊó2Ç&ÜñFFVÂˆB"∆ÁV∆¬í¿¢&ˆ÷ó6RÁ&W6ˆ«fRÇíÁFÜV‚ÇÇì”Á6"Á'2Ç'vó&VEˆv∆ˆ&≈˜VÁ&VEˆ6˜VÁG2"ííÊ6F6ÇÜW'&˜#”‚á∂W'&˜'“íí¿¢&Vg&W6Ñ6ˆ÷◊VÊóGî6ÜEVÁ&VBÇê¢“ì∞¢ñbÜ÷V÷&W'6ÜóÊW'&˜"óFá&˜r÷V÷&W'6ÜóÊW'&˜#∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢6ˆÁ7Bfó6ñ&∆S÷ÊWr6WBÇÜ÷V÷&W'6ÜóÊFF«≈µ“íÊ÷Ü””Â7G&ñÊrÜ“ÁFá&VEˆñBííì∞¢6ˆÁ7B∆ˆ6∆«îFV∆WFVC◊7FFRÊFV∆WFVEFá&VDñG7«∆ÊWr6WBÇì∞¢6ˆÁ7B6˜VÁG3÷ÊWr÷áVÁ&VBÊW'&˜#¢ÜñÊ&˜ÖFá&VG5W6W$ñC””◊W6W$ñC˜7FFRÁFá&VG2Ê÷áC”Âµ7G&ñÊráBÊñBí«BÁVÁ&VD6˜VÁE“ì•µ“ì†¢áVÁ&VBÊFF«≈µ“íÊ÷áÉ”Âµ7G&ñÊráÇÁFá&VEˆñBíƒÁV÷&W"áÇÁVÁ&VEˆ6˜VÁBï“íì∞¢ñbáVÁ&VBÊW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Ç%VÁ&VB6˜VÁG2VÊfñ∆&∆R"«VÁ&VBÊW'&˜"ì∞¢7FFRÁFá&VG3“ÜBÊóFV◊7«≈µ“íÊfñ«FW"áC”Áfó6ñ&∆RÊÜ2Ö7G&ñÊráBÊñBííbb∆ˆ6∆«îFV∆WFVBÊÜ2Ö7G&ñÊráBÊñBííê¢Ê÷áC”ÁBÁ&ˆˆ’ˆÊ÷S˜≤‚‚ÁB«FóF∆SßBÁ&ˆˆ’ˆÊ÷W”ßBì∞¢ñÊ&˜ÖFá&VG5W6W$ñC◊W6W$ñC∞¢f˜"Ü6ˆÁ7BBˆb7FFRÁFá&VG2óBÁVÁ&VD6˜VÁC÷6˜VÁG2ÊvWBÖ7G&ñÊráBÊñBíó«√∞¢WFFUvó&VD6ÜD&FvW2Çì∞¢6ˆÁ7Bó&VC◊7FFRÁFá&VG2Êfñ«FW"áC”ÁBÊFó&V7Eˆ÷V÷&W%ˆ∆˜s””◊W6W$ñG««BÊFó&V7Eˆ÷V÷&W%ˆÜñvÉ””◊W6W$ñBì∞¢ñbáó&VBÊ∆VÊwFÇó∞¢G'ó∞¢6ˆÁ7BVW$ñC◊C”ÁBÊFó&V7Eˆ÷V÷&W%ˆ∆˜s””◊W6W$ñC˜BÊFó&V7Eˆ÷V÷&W%ˆÜñvÉßBÊFó&V7Eˆ÷V÷&W%ˆ∆˜s∞¢6ˆÁ7BñG3’≤‚‚ÊÊWr6WBáó&VBÊ÷áVW$ñBíï”∞¢6ˆÁ7B7FófUFá&VDñG3◊ó&VBÊfñ«FW"áC”‚BÊFó&V7Eˆ&6ÜófVBíÊ÷áC”ÁBÊñBì∞¢6ˆÁ7B66˜W3’≤‚‚ÊÊWr6WBáó&VBÊ÷áC”ÁBÊ6ˆ÷◊VÊóGïˆñBíÊfñ«FW"Ñ&ˆˆ∆V‚íï”∞¢6ˆÁ7B∂÷V÷&W'6Üó«&ˆfñ∆W2∆∆ˆ6≈&ˆfñ∆W5”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢7FófUFá&VDñG2Ê∆VÊwFÉ˜6"Êg&ˆ“Ç'Fá&VEˆ÷V÷&W'2"íÁ6V∆V7BÇ'Fá&VEˆñB«W6W%ˆñB"íÊñ‚Ç'Fá&VEˆñB"∆7FófUFá&VDñG2íÊñ‚Ç'W6W%ˆñB"∆ñG2ìß∂FF•µ◊“¿¢6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁ6V∆V7BÇ&ñB«W6W&Ê÷R∆fF%˜W&¬∆ó5˜FW7Eˆ&˜B"íÊñ‚Ç&ñB"∆ñG2í¿¢66˜W2Ê∆VÊwFÉ˜6"Êg&ˆ“Ç&6ˆ÷◊VÊóGï˜&ˆfñ∆W2"íÁ6V∆V7BÇ&6ˆ÷◊VÊóGïˆñB«W6W%ˆñB∆Êñ6∂Ê÷R∆fF%˜W&¬"íÊñ‚Ç&6ˆ÷◊VÊóGïˆñB"«66˜W2íÊñ‚Ç'W6W%ˆñB"∆ñG2ìß∂FF•µ◊–¢“ì∞¢ñbÜ÷V÷&W'6ÜóÊW'&˜"óFá&˜r÷V÷&W'6ÜóÊW'&˜#∞¢ñbá&ˆfñ∆W2ÊW'&˜"óFá&˜r&ˆfñ∆W2ÊW'&˜#∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B÷V÷&W'3÷ÊWr6WBÇÜ÷V÷&W'6ÜóÊFF«≈µ“íÊ÷Ü””Ê“ÁFá&VEˆñB≤#¢"∂“ÁW6W%ˆñBíì∞¢6ˆÁ7B'îñC÷ÊWr÷Çá&ˆfñ∆W2ÊFF«≈µ“íÊ÷á”Â∑ÊñB«“íì∞¢ñbÜ∆ˆ6≈&ˆfñ∆W2ÊW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Ç$6ˆ÷◊VÊóGí6ÜB&ˆfñ∆W2VÊfñ∆&∆R"∆∆ˆ6≈&ˆfñ∆W2ÊW'&˜"ì∞¢6ˆÁ7B'ï66˜S÷ÊWr÷ÇÜ∆ˆ6≈&ˆfñ∆W2ÊFF«≈µ“íÊ÷á”Â∑Ê6ˆ÷◊VÊóGïˆñB≤#¢"∑ÁW6W%ˆñB«“íì∞¢f˜"Ü6ˆÁ7BFá&VBˆbó&VBó∞¢6ˆÁ7BñC◊VW$ñBáFá&VBí∆v∆ˆ&√÷'îñBÊvWBÜñBí∆∆ˆ6√÷'ï66˜RÊvWBáFá&VBÊ6ˆ÷◊VÊóGïˆñB≤#¢"∂ñBì∞¢6ˆÁ7BVW#÷v∆ˆ&¬bg∂ñB«W6W&Ê÷S¶∆ˆ6√ÚÊÊñ6∂Ê÷W«∆v∆ˆ&¬ÁW6W&Ê÷R∆fF%˜W&√¶∆ˆ6√ÚÊfF%˜W&««∆v∆ˆ&¬ÊfF%˜W&¬∆ó5˜FW7Eˆ&˜C¶v∆ˆ&¬Êó5˜FW7Eˆ&˜G”∞¢ñbÇó4v∆ˆ&ƒw&˜WFá&VBáFá&VBíóFá&VBÊFó&V7EVW#◊VW#∞¢ñbÇFá&VBÊFó&V7Eˆ&6ÜófVBbb÷V÷&W'2ÊÜ2áFá&VBÊñB≤#¢"∑VW$ñBáFá&VBííóFá&VBÁ&V¶ˆñÂVW#◊VW#∞¢–¢÷6F6ÇÜW'"ó∂6ˆÁ6ˆ∆RÁv&‚Ç$6ÜB&ˆfñ∆R∆ˆˆ∑Wfñ∆VB"∆W'"ì∑–¢–¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbá7FFRÊ7FófUFá&VBóWFFT6ÜE&V¶ˆñ‰'WGFˆ‚Çì∞¢V«6Rñbá7FFRÁvS””“&6ÜG2"ó&VÊFW"Çì∞¢V«6RñbÜó46ˆ÷◊VÊóGï6V7Fñˆ‚á7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB¬v6ÜG2ríó&VÊFW$6ˆ÷◊VÊóGî6ÜD∆ó7Bá7FFRÊ7FófT6ˆ÷◊VÊóGíÊñBì∞¢÷6F6ÇÜRó∂ñbÇó47W'&VÁBÇíó&WGW&„∂6ˆÁ6ˆ∆RÁv&‚Ç$6ÜBñÊ&˜Ç&Vg&W6Çfñ∆VB"∆Rì∑Fˆ7BÜW'&˜%FWáBÜRíì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚7F'DD“ÜRó∂RÁ&WfVÁDFVfV«BÇì∑G'ó∂6ˆÁ7BC÷vóBíÇ"˜Fá&VG2ˆF“"¬%ı5B"«∑W6W&Ê÷S¢BÇ&F’W6W&Ê÷R"íÁf«VRÁG&ñ“Çó“ì∂vóB∆ˆEFá&VG2Çì∂vóB˜VÂFá&VBÜBÊñBó÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íó◊–¶7ñÊ2gVÊ7Fñˆ‚ñÊóDFó&V7D÷V÷&W%ñ6∂W"Çó∂6ˆÁ7B∆ó7C“BÇ&F‘÷V÷&W$6Üˆñ6W2"í«6V&6É“BÇ&F‘÷V÷&W%6V&6Ç"ì∂ñbÇ∆ó7G«¬6V&6á«¬7FFRÁW6W"ó&WGW&„∑G'ó∂6ˆÁ7B∂FF¶b∆W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆Uˆfˆ∆∆˜w2"íÁ6V∆V7BÇ&fˆ∆∆˜vW%ˆñB"íÊWÇ&fˆ∆∆˜vñÊuˆñB"«7FFRÁW6W"ÊñBì∂ñbÜW'&˜"óFá&˜rW'&˜#∂6ˆÁ7BñG3’≤‚‚ÊÊWr6WBÇÜg«≈µ“íÊ÷áÉ”ÁÇÊfˆ∆∆˜vW%ˆñBíï“Êfñ«FW"áÉ”ÁÇ”◊7FFRÁW6W"ÊñBì∂∆WB÷V÷&W'3’µ”∂f˜"Ü∆WBì”∂ì∆ñG2Ê∆VÊwFÉ∂í≥”ó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁ6V∆V7BÇ&ñB«W6W&Ê÷R∆fF%˜W&¬"íÊñ‚Ç&ñB"∆ñG2Á6∆ñ6RÜí∆í≥íì∂ñbÜW'&˜"óFá&˜rW'&˜#∂÷V÷&W'2ÁW6ÇÇ‚‚‚ÜFF«≈µ“íì∑÷÷V÷&W'2Á6˜'BÇÜ∆"ì”Â7G&ñÊrÜÁW6W&Ê÷RíÊ∆ˆ6∆T6ˆ◊&RÖ7G&ñÊrÜ"ÁW6W&Ê÷Rííì∂6ˆÁ7B6VÁC÷ÊWr6WBÇì∂6ˆÁ7BG&s“Çì”Á∂∆ó7BÊñÊÊW$ÖD‘√÷÷V÷&W'2Êfñ«FW"Ü””Â7G&ñÊrÜ“ÁW6W&Ê÷RíÁFÙ∆˜vW$66RÇíÊñÊ6«VFW2á6V&6ÇÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇíííÊ÷Ü””‚s∆Fób7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£É∑FFñÊs£ÇGÉ∂&˜&FW"÷&˜GFˆ”£Ç6ˆ∆ñB33É#3FR#„«7‚6∆73“'vó&VB◊&W6VÊ6R÷fF""7Gñ∆S“'vñGFÉ£CÉ∂ÜVñváC£CÉ∂f∆WÇ◊6á&ñÊ≥£∂&˜&FW"◊&FóW3£SS∂˜fW&f∆˜s¶ÜñFFV„∂Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂&6∂w&˜VÊC¢3#ÉÉ6R#‚r≤Ü“ÊfF%˜W&√Ús∆ñ÷r∆ˆFñÊs“&∆ßí"FV6ˆFñÊs“&7ñÊ2"7Gñ∆S“'vñGFÉ£S∂ÜVñváC£S∂ˆ&¶V7B÷fóC¶6˜fW""7&3“"r∂W66TÖD‘¬Ü“ÊfF%˜W&¬í≤r"«C“"#‚s¢urrí∂66˜VÁE&W6VÊ6T÷&∑WÜ“ÊñBí≤s¬˜7„„«7G&ˆÊr7Gñ∆S“&f∆WÉ£∂˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∂W66TÖD‘¬Ü“ÁW6W&Ê÷Rí≤s¬˜7G&ˆÊs„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF÷F“÷ñÁfóFS“"r∂W66TÖD‘¬Ü“ÊñBí≤r"r≤á6VÁBÊÜ2Ü“ÊñBìÚvFó6&∆VBs¢rrí≤s‚r≤á6VÁBÊÜ2Ü“ÊñBìÚtñÁfóFVBs¢tñÁfóFRFÚ6ÜBrí≤s¬ˆ'WGFˆ„„¬ˆFóc‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ÷F6ÜñÊrfˆ∆∆˜vW'2„¬˜‚s∂∆ó7BÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷F“÷ñÁfóFU“ríÊf˜$V6ÇÜ'F„”Ê'F‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂6ˆÁ7B”÷÷V÷&W'2ÊfñÊBáÉ”ÁÇÊñC””÷'F‚ÊFF6WBÊF‘ñÁfóFRì∂'F‚ÊFó6&∆VC◊G'VS∑G'ó∂6ˆÁ7BC÷vóBíÇr˜Fá&VG2ˆF“r¬uı5Br«∑W6W&Ê÷S¶“ÁW6W&Ê÷W“ì∂ñbÜBÊñBó∑7FFRÊFV∆WFVEFá&VDñG3ÚÊFV∆WFRÖ7G&ñÊrÜBÊñBíì∂vóB∆ˆEFá&VG2Çì∂vóB˜VÂFá&VBÜBÊñBì∑&WGW&„∑◊6VÁBÊFBÜ“ÊñBì∂G&rÇì∑Fˆ7BÜBÁVÊFñÊsÚt6ÜB&WVW7B«&VGíVÊFñÊr‚s¢t6ÜB&WVW7B6VÁB‚rì∑÷6F6ÇÜRó∂'F‚ÊFó6&∆VC÷f«6S∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊“ì∑”∑6V&6ÇÊˆÊñÁWC÷G&s∂G&rÇì∑÷6F6ÇÜRó∂∆ó7BÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜRì∑◊–¶7ñÊ2gVÊ7Fñˆ‚ñÊóDw&˜W÷V÷&W%ñ6∂W"Çó∞¢6ˆÁ7B∆ó7C“BÇ&w&˜W÷V÷&W$6Üˆñ6W2"í«6V&6É“BÇ&w&˜W÷V÷&W%6V&6Ç"í∆f˜&”“BÇ&w&˜Wf˜&“"ì∂ñbÇ∆ó7G«¬6V&6á«¬f˜&◊«¬7FFRÁW6W"ó&WGW&„∞¢6ˆÁ7B6V∆V7FVC÷ÊWr÷Çì∂f˜&“Êw&˜W6V∆V7FVC◊6V∆V7FVC∞¢G'ó∂6ˆÁ7B∂FF¶b∆W'&˜#¶fW”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆Uˆfˆ∆∆˜w2"íÁ6V∆V7BÇ&fˆ∆∆˜vW%ˆñB"íÊWÇ&fˆ∆∆˜vñÊuˆñB"«7FFRÁW6W"ÊñBì∂ñbÜfRóFá&˜rfS∞¢6ˆÁ7BñG3’≤‚‚ÊÊWr6WBÇÜg«≈µ“íÊ÷áÉ”ÁÇÊfˆ∆∆˜vW%ˆñBíï“Êfñ«FW"áÉ”ÁÇ”◊7FFRÁW6W"ÊñBì∂∆WB÷V÷&W'3’µ”∞¢f˜"Ü∆WBì”∂ì∆ñG2Ê∆VÊwFÉ∂í≥”ó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁ6V∆V7BÇ&ñB«W6W&Ê÷R∆fF%˜W&¬"íÊñ‚Ç&ñB"∆ñG2Á6∆ñ6RÜí∆í≥íì∂ñbÜW'&˜"óFá&˜rW'&˜#∂÷V÷&W'2ÁW6ÇÇ‚‚‚ÜFF«≈µ“íì∑–¢÷V÷&W'2Á6˜'BÇÜ∆"ì”Â7G&ñÊrÜÁW6W&Ê÷RíÊ∆ˆ6∆T6ˆ◊&RÖ7G&ñÊrÜ"ÁW6W&Ê÷Rííì∞¢6ˆÁ7BG&s“Çì”Á∂6ˆÁ7B◊6V&6ÇÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂6ˆÁ7Bfó6ñ&∆S÷÷V÷&W'2Êfñ«FW"Ü””Â7G&ñÊrÜ“ÁW6W&Ê÷RíÁFÙ∆˜vW$66RÇíÊñÊ6«VFW2áíì∂∆ó7BÊñÊÊW$ÖD‘√◊fó6ñ&∆RÊ÷Ü””Ê∆∆&V¬7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£'É∑FFñÊs£ÇGÉ∂&˜&FW"÷&˜GFˆ”£Ç6ˆ∆ñB33É#3FR#„«7‚6∆73“'vó&VB◊&W6VÊ6R÷fF""7Gñ∆S“'vñGFÉ£CÉ∂ÜVñváC£CÉ∂&˜&FW"◊&FóW3£SS∂˜fW&f∆˜s¶ÜñFFV„∂Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂&6∂w&˜VÊC¢3#ÉÉ6R#‚G∂“ÊfF%˜W&√Ús∆ñ÷r∆ˆFñÊs“&∆ßí"FV6ˆFñÊs“&7ñÊ2"7Gñ∆S“'vñGFÉ£S∂ÜVñváC£S∂ˆ&¶V7B÷fóC¶6˜fW""7&3“"r∂W66TÖD‘¬Ü“ÊfF%˜W&¬í≤r"«C“"#‚s¢urw“G∂66˜VÁE&W6VÊ6T÷&∑WÜ“ÊñBó”¬˜7„„«7G&ˆÊr7Gñ∆S“&f∆WÉ£#‚G∂W66TÖD‘¬Ü“ÁW6W&Ê÷Ró”¬˜7G&ˆÊs„∆ñÁWB7Gñ∆S“'vñGFÉ£#É∂ÜVñváC£#É∂66VÁB÷6ˆ∆˜#¢6ÉSVcr"GóS“&6ÜV6∂&˜Ç"FF÷w&˜W÷÷V÷&W#“"G∂W66TÖD‘¬Ü“ÊñBó“"G∑6V∆V7FVBÊÜ2Ü“ÊñBìÚ&6ÜV6∂VB#¢"'”„¬ˆ∆&V√ÊíÊ¶ˆñ‚Ç""ó«¬s«6∆73“&ÜñÁB#‰ÊÚ÷F6ÜñÊrfˆ∆∆˜vW'2„¬˜‚s∂∆ó7BÁVW'ï6V∆V7F˜$∆¬Ç%∂FF÷w&˜W÷÷V÷&W%“"íÊf˜$V6ÇÜ3”Ê2ÊFDWfVÁD∆ó7FVÊW"Ç&6ÜÊvR"¬Çì”Á∂6ˆÁ7B”÷÷V÷&W'2ÊfñÊBáÉ”ÁÇÊñC””÷2ÊFF6WBÊw&˜W÷V÷&W"ì∂ñbÜ2Ê6ÜV6∂VBbg6V∆V7FVBÁ6ó¶S√ììÇó6V∆V7FVBÁ6WBÜ“ÊñB∆“ÁW6W&Ê÷Rì∂V«6R6V∆V7FVBÊFV∆WFRÜ“ÊñBì∂ñbÇ6V∆V7FVBÊÜ2Ü“ÊñBíñ2Ê6ÜV6∂VC÷f«6S∑WFFRÇì∑“íì∑”∞¢6ˆÁ7BWFFS“Çì”Á≤BÇ&w&˜W6V∆V7FVD6˜VÁB"íÁFWáD6ˆÁFVÁC◊6V∆V7FVBÁ6ó¶R≤"6V∆V7FVB+r"≤ÉììÇ◊6V∆V7FVBÁ6ó¶Rí≤"fñ∆&∆R76W2#≤BÇ&w&˜W6VÊDñÁfóFW2"íÊFó6&∆VC◊6V∆V7FVBÁ6ó¶S√#∑”∑6V&6ÇÊFDWfVÁD∆ó7FVÊW"Ç&ñÁWB"∆G&rì∂G&rÇì∑WFFRÇì∞¢÷6F6ÇÜRó∂∆ó7BÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜRì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚7F'Dw&˜W6ÜBÜRó∂RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7Bf˜&”÷RÊ7W'&VÁEF&vWB∆'F„“BÇ&w&˜W6VÊDñÁfóFW2"ì∑G'ó∂6ˆÁ7BW6W&Ê÷W3’≤‚‚‚Üf˜&“Êw&˜W6V∆V7FVG«∆ÊWr÷ÇííÁf«VW2Çï”∂ñbáW6W&Ê÷W2Ê∆VÊwFÉ√"óFá&˜rÊWrW'&˜"Ç%6V∆V7BB∆V7BGvÚ÷V÷&W'2‚"ì∂'F‚ÊFó6&∆VC◊G'VS∂6ˆÁ7BC÷vóBíÇ"˜Fá&VG2ˆw&˜W"¬%ı5B"«∑W6W&Ê÷W7“ì∑Fˆ7BÇ$6ÜB&WVW7G26VÁB‚"ì∂vóB∆ˆEFá&VG2Çì∂vóB˜VÂFá&VBÜBÊñBì∑÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íì∂ñbÜ'F‚ñ'F‚ÊFó6&∆VC÷f«6S∑◊–¶7ñÊ2gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGî6ÜBÜñBó∑G'ó∂6ˆÁ7BC÷vóBíÇ"ˆ6ˆ÷◊VÊóFñW2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤"ˆ6ÜB"¬%ı5B"«∑“ì∂vóB∆ˆEFá&VG2Çì∂vóB˜VÂFá&VBÜBÊñBó÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íó◊–¶7ñÊ2gVÊ7Fñˆ‚FV∆WFUFá&VBÜñBó∂6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”Â7G&ñÊráBÊñBì””’7G&ñÊrÜñBíì∂6ˆÁ7BÊ÷S◊Fá&VCÚÁFóF∆W«¬'FÜó26ÜB#∂ñbÇvóBvó&VDFñ∆ˆrÇ$FV∆WFR"∂Ê÷R≤"g&ˆ“ñ˜W"6ÜB∆ó7CÚFÜó2ˆÊ«í&V÷˜fW2óBg&ˆ“ñ˜W"ñÊ&˜É≤˜FÜW"'Fñ6óÁG2∂VWFÜVó"6˜ñW2‚"íó&WGW&„∂6ˆÁ7B'F„’≤‚‚ÊFˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬Ç%∂FF÷FV∆WFR◊Fá&VE“"ï“ÊfñÊBÜ#”Ê"ÊFF6WBÊFV∆WFUFá&VC””’7G&ñÊrÜñBíì∂ñbÜ'F‚ó∂'F‚ÊFó6&∆VC◊G'VS∂'F‚ÁFWáD6ˆÁFVÁC“$FV∆WFñÊ~(
b#∑◊G'ó∂6ˆÁ7B&W7V«C÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜñBí≤"ˆFV∆WFR"¬%ı5B"«∑“ì∂ñbá&W7V«BÊˆ≤”◊G'VRóFá&˜rÊWrW'&˜"Ç%FÜR6W'fW"FñBÊ˜B6ˆÊfó&“6ÜBFV∆WFñˆ‚‚"ì∞¢7FFRÊFV∆WFVEFá&VDñG3ÛÛ÷ÊWr6WBÇì∑7FFRÊFV∆WFVEFá&VDñG2ÊFBÖ7G&ñÊrÜñBíì∞¢≤∂ñÊ&˜Ö&Vg&W6Ö6WVVÊ6S∂ñbá7FFRÊ7FófUFá&VC””÷ñBó∂ñbá7FFRÁ&V«Fñ÷T6ÜÊÊV¬ó∂vóB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÁ&V«Fñ÷T6ÜÊÊV¬ì∑7FFRÁ&V«Fñ÷T6ÜÊÊV√÷ÁV∆√∑◊7FFRÊ7FófUFá&VC÷ÁV∆√∑◊7FFRÁFá&VG3◊7FFRÁFá&VG2Êfñ«FW"áC”Â7G&ñÊráBÊñBí”’7G&ñÊrÜñBíì∂ñbá7FFRÁvS””“&6ÜG2"ó&VÊFW"Çì∂6ˆÁ7B∂FF¶÷V÷&W'6Üó∆W'&˜#¶÷V÷&W'6ÜóW'&˜'”÷vóB6"Êg&ˆ“Ç'Fá&VEˆ÷V÷&W'2"íÁ6V∆V7BÇ&ÜñFFVÂˆB"íÊWÇ'Fá&VEˆñB"∆ñBíÊWÇ'W6W%ˆñB"«7FFRÁW6W"ÊñBíÊ÷ñ&U6ñÊv∆RÇì∂ñbÜ÷V÷&W'6ÜóW'&˜"óFá&˜r÷V÷&W'6ÜóW'&˜#∂ñbÇ÷V÷&W'6ÜóÚÊÜñFFVÂˆBóFá&˜rÊWrW'&˜"Ç%FÜR6W'fW"FñBÊ˜BW'6ó7BFÜR6ÜB&V÷˜f¬‚∆V6RG'ívñ‚‚"ì∂vóB∆ˆEFá&VG2Çì∂ñbá7FFRÁvS””“&6ÜG2"ó&VÊFW"Çì∑Fˆ7BÇ$6ÜB&V÷˜fVBg&ˆ“ñ˜W"ñÊ&˜Ç‚"ì∑÷6F6ÇÜRó∑7FFRÊFV∆WFVEFá&VDñG3ÚÊFV∆WFRÖ7G&ñÊrÜñBíì∑Fˆ7BÜW'&˜%FWáBÜRíì∂ñbÜ'F‚bf'F‚Êó46ˆÊÊV7FVBó∂'F‚ÊFó6&∆VC÷f«6S∂'F‚ÁFWáD6ˆÁFVÁC“$FV∆WFR#∑◊◊–¶7ñÊ2gVÊ7Fñˆ‚∆ˆEFá&VD÷W76vW2áFá&VB∆gFW"∆&Vf˜&Ró∞¢∆WBVW'ì◊6"Êg&ˆ“Çv÷W76vW2rê¢Á6V∆V7BÇvñB«Fá&VEˆñB∆WFÜ˜%ˆñB∆&ˆGí∆7&VFVEˆB«VÁ6VÁEˆB∆VFóFVEˆB«fˆñ6U˜FÇ∆ñ÷vU˜FÇ«&W«ï˜FıˆñB«&ˆfñ∆W2÷W76vW5ˆWFÜ˜%ˆñEˆf∂WíáW6W&Ê÷R∆fF%˜W&¬∆ó5˜FW7Eˆ&˜B∆WVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñBírê¢ÊWÇwFá&VEˆñBr«Fá&VBíÊ˜&FW"ÇvñBr«∂66VÊFñÊs¶gFW"÷ÁV∆«“íÊ∆ñ÷óBÉì∞¢ñbÜgFW"÷ÁV∆¬óVW'ì◊VW'íÊwBÇvñBr∆gFW"ì∞¢ñbÜ&Vf˜&R÷ÁV∆¬óVW'ì◊VW'íÊ«BÇvñBr∆&Vf˜&Rì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóBVW'ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜgFW#”÷ÁV∆¬ñFFÁ&WfW'6RÇì∞¢6ˆÁ7B÷W76vW3÷FFÊ÷Çá∑&ˆfñ∆W2¬‚‚Ê÷W76vW“ì”‚á≤‚‚Ê÷W76vR«W6W&Ê÷Sß&ˆfñ∆W3ÚÁW6W&Ê÷W«¬t÷V÷&W"r∆fF%˜W&√ß&ˆfñ∆W3ÚÊfF%˜W&¬∆ó5˜FW7Eˆ&˜Cß&ˆfñ∆W3ÚÊó5˜FW7Eˆ&˜B∆6ÜD'V&&∆TóFV‘ñCß&ˆfñ∆W3ÚÊWVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñG“íì∞¢6ˆÁ7BvTñG3÷ÊWr6WBÜ÷W76vW2Ê÷Ü÷W76vS”Â7G&ñÊrÜ÷W76vRÊñBííì∞¢6ˆÁ7B&W«îñG3’≤‚‚ÊÊWr6WBÜ÷W76vW2Ê÷Ü÷W76vS”Ê÷W76vRÁ&W«ï˜FıˆñBê¢Êfñ«FW"ÜñC”ÊñB÷ÁV∆¬bbvTñG2ÊÜ2Ö7G&ñÊrÜñBíííï”∞¢ñbÇ&W«îñG2Ê∆VÊwFÇó&WGW&‚÷W76vW3∞¢ÚÚVW'íˆ∆FW"˜&ñvñÊ«26W&FV«í6ÚV˜FR∆ˆˆ∑W6ÊÊ˜B&WfVÁBFÜR6ÜBg&ˆ“˜VÊñÊr‡¢G'ó∞¢6ˆÁ7B∂FF¶˜&ñvñÊ«2∆W'&˜#ßV˜FTW'&˜'”÷vóB6"Êg&ˆ“Çv÷W76vW2rê¢Á6V∆V7BÇvñB∆&ˆGí«VÁ6VÁEˆB«fˆñ6U˜FÇ∆ñ÷vU˜FÇ«&ˆfñ∆W2÷W76vW5ˆWFÜ˜%ˆñEˆf∂WíáW6W&Ê÷Rírê¢ÊWÇwFá&VEˆñBr«Fá&VBíÊñ‚ÇvñBr«&W«îñG2ì∞¢ñbáV˜FTW'&˜"óFá&˜rV˜FTW'&˜#∞¢6ˆÁ7B'îñC÷ÊWr÷Ü˜&ñvñÊ«2Ê÷Ü÷W76vS”Âµ7G&ñÊrÜ÷W76vRÊñBí∆÷W76vU“íì∞¢f˜"Ü6ˆÁ7B÷W76vRˆb÷W76vW2ó∞¢ñbÜ'îñBÊÜ2Ö7G&ñÊrÜ÷W76vRÁ&W«ï˜FıˆñBííñ÷W76vRÁ&W«ì÷'îñBÊvWBÖ7G&ñÊrÜ÷W76vRÁ&W«ï˜FıˆñBíì∞¢–¢÷6F6ÇáV˜FTW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B∆ˆBV˜FVB÷W76vW2r«V˜FTW'&˜"ì∑–¢&WGW&‚÷W76vW3∞ß–¶7ñÊ2gVÊ7Fñˆ‚÷&¥v∆ˆ&≈Fá&VE&VBÜñBó∞¢ñbÇ7FFRÁW6W'««7FFRÊ7FófUFá&VB”÷ñG«∆Fˆ7V÷VÁBÊÜñFFVÁ«¬BÇv6ÜD∆ˆrríó&WGW&„∞¢6ˆÁ7B∆7C◊7FFRÊ÷W76vW2ÊBÇ”ìÚÊñC∂ñbÇ∆7Bó&WGW&„∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGíró∞¢ñbá7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñG««7FFRÊ6ˆ÷◊VÊóGïF"”“v6ÜG2ró&WGW&„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çwvó&VEˆ÷&µˆ6ˆ÷◊VÊóGïˆ6ÜE˜&VBr«∑˜Fá&VEˆñC¶ñB«ˆ÷W76vUˆñC¶∆7G“ì∞¢ñbÜW'&˜"ñ6ˆÁ6ˆ∆RÁv&‚Çt6ˆ÷◊VÊóGí6ÜB&VBWFFRfñ∆VBr∆W'&˜"ì∞¢V«6RfˆñB&Vg&W6Ñ6ˆ÷◊VÊóGî6ÜEVÁ&VBÇì∞¢&WGW&„∞¢–¢ñbá7FFRÁvR”“v6ÜG2ró&WGW&„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Ç&v∆ˆ&≈ˆÊ˜Fñfñ6FñˆÁ2"íÁWFFRá∂6ÜE˜&VEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇí«&VEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇ'&V6óñVÁEˆñB"«7FFRÁW6W"ÊñBíÊWÇ'Fá&VEˆñB"∆ñBíÊWÇ&Ê˜Fñfñ6FñˆÂ˜GóR"¬&v∆ˆ&≈ˆ6ÜEˆ÷W76vR"íÊ«FRÇ&÷W76vUˆñB"∆∆7BíÊó2Ç&6ÜE˜&VEˆB"∆ÁV∆¬ì∞¢ñbÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Ç$6ÜB&VBWFFRfñ∆VB"∆W'&˜"ì∑&WGW&„∑–¢6ˆÁ7BC◊7FFRÁFá&VG2ÊfñÊBáC”Â7G&ñÊráBÊñBì””’7G&ñÊrÜñBíì∂ñbáBóBÁVÁ&VD6˜VÁC”∑WFFUvó&VD6ÜD&FvW2Çì∞¢vóB∆ˆDv∆ˆ&ƒÊ˜Fñfñ6FñˆÁ2Çì∞ß–¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Ç'fó6ñ&ñ∆óGñ6ÜÊvR"¬Çì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚bg7FFRÊ7FófUFá&VBñ÷&¥v∆ˆ&≈Fá&VE&VBá7FFRÊ7FófUFá&VBì∑“ì∞¶∆WBvó&VDˆ∆FW$÷W76vW3◊∑Fá&VC¶ÁV∆¬∆÷˜&S¶f«6R∆'W7ì¶f«6W”∞¶7ñÊ2gVÊ7Fñˆ‚∆ˆEvó&VDˆ∆FW$÷W76vW2Çó∞¢6ˆÁ7B6ˆÁFWáC◊vó&VDˆ∆FW$÷W76vW2∆ñC◊7FFRÊ7FófUFá&VB∆fó'7C◊7FFRÊ÷W76vW5≥”ÚÊñC∞¢ñbÜ6ˆÁFWáBÁFá&VB”÷ñG«∆6ˆÁFWáBÊ'W7ó«¬6ˆÁFWáBÊ÷˜&W«∆fó'7C”÷ÁV∆¬ó&WGW&„∞¢6ˆÁFWáBÊ'W7ì◊G'VS∞¢6ˆÁ7B'WGFˆ„“BÇwvó&VDˆ∆FW$÷W76vW4'WGFˆ‚rì∂ñbÜ'WGFˆ‚ñ'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7Bˆ∆FW#÷vóB∆ˆEFá&VD÷W76vW2ÜñB∆ÁV∆¬∆fó'7Bì∞¢ñbávó&VDˆ∆FW$÷W76vW2”÷6ˆÁFWáG««7FFRÊ7FófUFá&VB”÷ñBó&WGW&„∞¢6ˆÁFWáBÊ÷˜&S÷ˆ∆FW"Ê∆VÊwFÉ”””∞¢÷W&vUFá&VD÷W76vW2Üˆ∆FW"ì∑&VÊFW%Fá&VD÷W76vW2Çw&WVÊBrì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂6ˆÁFWáBÊ'W7ì÷f«6S∂6ˆÁ7B7W'&VÁC“BÇwvó&VDˆ∆FW$÷W76vW4'WGFˆ‚rì∂ñbávó&VDˆ∆FW$÷W76vW3””÷6ˆÁFWáBbf7W'&VÁBñ7W'&VÁBÊFó6&∆VC÷f«6S∑–ß–¶∆WBvó&VEFá&VD˜VÂ6WVVÊ6S”∞¶∆WB6ÜE&W«ïF&vWC÷ÁV∆√∞¶gVÊ7Fñˆ‚6ÜE&W«î∆&V¬Ü÷W76vRó∞¢ñbÇ÷W76vW«∆÷W76vRÁVÁ6VÁEˆBó&WGW&‚t˜&ñvñÊ¬÷W76vRVÊfñ∆&∆Rs∞¢6ˆÁ7BFWáC÷÷W76vRÊñ÷vU˜FÉÚuÜ˜FÚÚtîbs¶÷W76vRÁfˆñ6U˜FÉÚufˆñ6R6∆ós•7G&ñÊrÜ÷W76vRÊ&ˆGó«¬rríÁG&ñ“ÇíÁ6∆ñ6RÉ√ì∞¢&WGW&‚Ü÷W76vRÁW6W&Ê÷W«∆÷W76vRÁ&ˆfñ∆W3ÚÁW6W&Ê÷W«¬t÷V÷&W"rí≤s¢r∑FWáC∞ß–¶gVÊ7Fñˆ‚&VÊFW$6ÜE&W«ïF&vWBÇó∞¢6ˆÁ7Bf˜&”“BÇv÷W76vT&ˆGírìÚÊf˜&”∞¢ñbÇf˜&“ó&WGW&„∞¢∆WB&WfñWs“BÇv6ÜE&W«ï&WfñWrrì∞¢ñbÇ&WfñWró∞¢&WfñWs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢&WfñWrÊñC“v6ÜE&W«ï&WfñWrs∞¢&WfñWrÊ6∆74Ê÷S“vÜñÁBs∞¢f˜&“Ê&Vf˜&Rá&WfñWrì∞¢–¢6ˆÁ7BF&vWC÷6ÜE&W«ïF&vWC∞¢&WfñWrÁ&W∆6T6Üñ∆G&V‚Çì∞¢&WfñWrÊÜñFFV„“F&vWC∞¢ñbÇF&vWBó&WGW&„∞¢6ˆÁ7B6Ê6V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6Ê6V¬ÁGóS“v'WGFˆ‚s∞¢6Ê6V¬Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢6Ê6V¬ÁFWáD6ˆÁFVÁC“t6Ê6V¬&W«ís∞¢6Ê6V¬ÊˆÊ6∆ñ6≥“Çì”Á∂6ÜE&W«ïF&vWC÷ÁV∆√∑&VÊFW$6ÜE&W«ïF&vWBÇì≤BÇv÷W76vT&ˆGírìÚÊfˆ7W2Çì∑”∞¢&WfñWrÊVÊBÇu&W«ññÊrFÚr∂6ÜE&W«î∆&V¬áF&vWBí≤rr∆6Ê6V¬ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚ßV◊FÙ6ÜE&W«íÜ∆ˆr∆ñBó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VC∞¢vÜñ∆RÜ∆ˆrÊó46ˆÊÊV7FVBbgFá&VC””◊7FFRÊ7FófUFá&VBó∞¢6ˆÁ7B˜&ñvñÊ√÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbÜ˜&ñvñÊ¬ó∂˜&ñvñÊ¬Á67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢v6VÁFW"w“ì∂˜&ñvñÊ¬Êfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∑&WGW&„∑–¢6ˆÁ7Bfó'7C◊7FFRÊ÷W76vW5≥”ÚÊñC∞¢ñbÇvó&VDˆ∆FW$÷W76vW2Ê÷˜&W«∆fó'7C”÷ÁV∆««ƒÁV÷&W"Üfó'7Bì√‘ÁV÷&W"ÜñBíñ'&V≥∞¢vóB∆ˆEvó&VDˆ∆FW$÷W76vW2Çì∞¢ñbÜfó'7C””◊7FFRÊ÷W76vW5≥”ÚÊñBñ'&V≥∞¢–¢ñbÜ∆ˆrÊó46ˆÊÊV7FVBbgFá&VC””◊7FFRÊ7FófUFá&VBóFˆ7BÇuFÜR˜&ñvñÊ¬÷W76vRó2VÊfñ∆&∆R‚rì∞ß–¶6ˆÁ7B‘U54tUı$T5DîÙÂ3◊∂∆ñ∂S¢	˘“r∆∆˜fS¢~)⁄N˚àÚr∆∆VvÉ¢	˘à"r«v˜s¢	˘ä‚r«7W˜'C¢	˙I“w”∞¶∆WB÷W76vU&V7Fñˆ‰6˜VÁG3÷ÊWr÷Çì∞¶∆WB÷W76vU&V7FñˆÂ&WVW7C”∞¶gVÊ7Fñˆ‚˜V‰6ÜD÷W76vU6V&6ÇÇó∞¢6ˆÁ7BFá&VDñC◊7FFRÊ7FófUFá&VB«W6W$ñC◊7FFRÁW6W#ÚÊñB∆∆ˆs“BÇv6ÜD∆ˆrrì∞¢ñbÇFá&VDñG«¬W6W$ñG«¬∆ˆw«¬BÇv6ÜD÷W76vU6V&6Çríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v6ÜD÷W76vU6V&6Çs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v6ÜD÷W76vU6V&6ÖFóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“&6ÜD÷W76vU6V&6ÖFóF∆R#Â6V&6Ç÷W76vW3¬ˆÉ#‚r∞¢s∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰∂Wóv˜&C∆ñÁWBGóS“'6V&6Ç"&WVó&VB÷Ü∆VÊwFÉ“#"WFˆfˆ7W3„¬ˆ∆&V√‚r∞¢s∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í6÷∆¬#Â6V&6É¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6V&6Ç÷6∆˜6S‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”‚r∞¢s«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷÷W76vR◊6V&6Ç◊&W7V«G27Gñ∆S“&÷Ç÷ÜVñváC£CWfÉ∂˜fW&f∆˜s¶WFÚ#„¬ˆFóc‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6V&6Ç÷÷˜&RÜñFFV„‰∆ˆB÷˜&R&W7V«G3¬ˆ'WGFˆ„‚s∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí∆ñÁWC÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇvñÁWBrì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí«&W7V«G3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷÷W76vR◊6V&6Ç◊&W7V«G5“rì∞¢6ˆÁ7B÷˜&S÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊6V&6Ç÷÷˜&U“rì∞¢∆WB∂Wóv˜&C“rr∆&Vf˜&S÷ÁV∆¬«&WVW7C”∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bf∆ˆrÊó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VDñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñC∞¢7ñÊ2gVÊ7Fñˆ‚6V&6ÇÜVÊBó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B6WVVÊ6S“≤∑&WVW7C∞¢÷˜&RÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6V&6ÜñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜6V&6Ö˜Fá&VEˆ÷W76vW2r«∑˜Fá&VEˆñCßFá&VDñB«ˆ∂Wóv˜&C¶∂Wóv˜&B«ˆ&Vf˜&S¶VÊCˆ&Vf˜&S¶ÁV∆«“ì∞¢ñbÇ7W'&VÁBÇó««6WVVÊ6R”◊&WVW7Bó&WGW&„∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B&˜w3÷FFÁ6∆ñ6RÉ√#Rì∞¢f˜"Ü6ˆÁ7B&˜rˆb&˜w2ó∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7Bs∞¢'WGFˆ‚Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∑FWáB÷∆ñv„¶∆VgC∂÷&vñ‚÷&˜GFˆ”£gÉ∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∞¢6ˆÁ7B6VÊFW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢6VÊFW"ÁFWáD6ˆÁFVÁC◊&˜rÁW6W&Ê÷R≤r+rr∂ÊWrFFRá&˜rÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇì∞¢6ˆÁ7B&WfñWs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢&WfñWrÁFWáD6ˆÁFVÁC◊&˜rÁ&WfñWs∞¢'WGFˆ‚ÊVÊBá6VÊFW"«&WfñWrì∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂ñbÜ7W'&VÁBÇíó∂Fñ∆ˆrÊ6∆˜6RÇì∑fˆñBßV◊FÙ6ÜE&W«íÜ∆ˆr≈7G&ñÊrá&˜rÊñBíì∑◊”∞¢&W7V«G2ÊVÊBÜ'WGFˆ‚ì∞¢–¢&Vf˜&S◊&˜w2ÊBÇ”ìÚÊñCÛˆ&Vf˜&S∞¢÷˜&RÊÜñFFV„÷FFÊ∆VÊwFÉ√”#S∞¢7FGW2ÁFWáD6ˆÁFVÁC◊&W7V«G2Ê6Üñ∆DV∆V÷VÁD6˜VÁC˜&W7V«G2Ê6Üñ∆DV∆V÷VÁD6˜VÁB≤r&W7V«G26Ü˜v‚‚s¢tÊÚ÷F6ÜñÊr÷W76vW2‚s∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ7W'&VÁBÇíbg6WVVÊ6S””◊&WVW7Bó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∂ñbá6WVVÊ6S””◊&WVW7Bñ÷˜&RÊFó6&∆VC÷f«6S∑–¢–¢f˜&“ÊˆÁ7V&÷óC÷WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢∂Wóv˜&C÷ñÁWBÁf«VRÁG&ñ“Çì∞¢&Vf˜&S÷ÁV∆√∞¢&W7V«G2Á&W∆6T6Üñ∆G&V‚Çì∞¢÷˜&RÊÜñFFV„◊G'VS∞¢ñbÜ∂Wóv˜&BófˆñB6V&6ÇÜf«6Rì∞¢V«6W≤≤∑&WVW7C∑7FGW2ÁFWáD6ˆÁFVÁC“tVÁFW"∂Wóv˜&B‚s∑–¢”∞¢÷˜&RÊˆÊ6∆ñ6≥“Çì”ÁfˆñB6V&6ÇáG'VRì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊6V&6Ç÷6∆˜6U“ríÊˆÊ6∆ñ6≥“Çì”ÊFñ∆ˆrÊ6∆˜6RÇì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”ÊFñ∆ˆrÁ&V÷˜fRÇí«∂ˆÊ6SßG'VW“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–¶gVÊ7Fñˆ‚÷W76vU&V7FñˆÁ4VÊ&∆VBÇó∞¢6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBÜóFV””ÊóFV“ÊñC””◊7FFRÊ7FófUFá&VBì∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVBó&WGW&‚f«6S∞¢ñbá7FFRÁvS””“v6ÜG2ró&WGW&‚ó4v∆ˆ&≈Fá&VBáFá&VBì∞¢6ˆÁ7B6ˆ÷◊VÊóGîñC◊Fá&VBÊ6ˆ÷◊VÊóGïˆñG««Fá&VBÊ6ˆ÷◊VÊóGîñC∞¢&WGW&‚7FFRÁvS””“v6ˆ÷◊VÊóGírbb6ˆ÷◊VÊóGîñBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBb`¢7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Rbb7FFRÊ7FófT6ˆ÷◊VÊóGíÊó5ˆ&ÊÊVC∞ß–¶gVÊ7Fñˆ‚&V7Fñˆ‰6˜VÁD÷&∑WÜñBó∞¢6ˆÁ7B&˜w3÷÷W76vU&V7Fñˆ‰6˜VÁG2ÊvWBÖ7G&ñÊrÜñBíó«≈µ”∞¢&WGW&‚&˜w2Ê÷á&˜s”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷÷W76vR◊&V7Fñˆ„“"r∑&˜rÁ&V7Fñˆ‚∞¢r"&ñ÷∆&V√“"r∑&˜rÁ&V7Fñˆ‚≤r¬r¥ÁV÷&W"á&˜rÁF˜F¬í≤r"&ñ◊&W76VC“"r∑&˜rÊ÷ñÊR≤r#‚r∞¢‘U54tUı$T5DîÙÂ5∑&˜rÁ&V7FñˆÂ“≤rr¥ÁV÷&W"á&˜rÁF˜F¬í≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrì∞ß–¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ÷W76vU&V7FñˆÁ2Çó∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢ñbÇ∆ˆw«∆Fˆ7V÷VÁBÊÜñFFVÁ«¬÷W76vU&V7FñˆÁ4VÊ&∆VBÇíó&WGW&„∞¢6ˆÁ7B&WVW7C“≤∂÷W76vU&V7FñˆÂ&WVW7C∞¢6ˆÁ7BñG3‘'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG5“rí«7G&ó”Á7G&óÊFF6WBÊ÷W76vU&V7Fñˆ‰6˜VÁG2ì∞¢G'ó∞¢6ˆÁ7B6˜VÁG3÷ÊWr÷Çì∞¢f˜"Ü∆WBˆfg6WC”∂ˆfg6WC∆ñG2Ê∆VÊwFÉ∂ˆfg6WB≥”ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VEˆ÷W76vU˜&V7FñˆÂˆ6˜VÁG2r«∑ˆ÷W76vUˆñG3¶ñG2Á6∆ñ6RÜˆfg6WB∆ˆfg6WB≥ó“ì∞¢ñbá&WVW7B”÷÷W76vU&V7FñˆÂ&WVW7G«¬∆ˆrÊó46ˆÊÊV7FVBó&WGW&„∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢f˜"Ü6ˆÁ7B&˜rˆbFF«≈µ“ó∞¢ñbÇˆ&¶V7BÊÜ4˜v‚Ñ‘U54tUı$T5DîÙÂ2«&˜rÁ&V7Fñˆ‚íñ6ˆÁFñÁVS∞¢6ˆÁ7BñC’7G&ñÊrá&˜rÊ÷W76vUˆñBì∞¢ñbÇ6˜VÁG2ÊÜ2ÜñBíñ6˜VÁG2Á6WBÜñB≈µ“ì∞¢6˜VÁG2ÊvWBÜñBíÁW6Çá&˜rì∞¢–¢–¢÷W76vU&V7Fñˆ‰6˜VÁG3÷6˜VÁG3∞¢f˜"Ü6ˆÁ7B7G&óˆb∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG5“ríó∞¢6ˆÁ7BáF÷√◊&V7Fñˆ‰6˜VÁD÷&∑Wá7G&óÊFF6WBÊ÷W76vU&V7Fñˆ‰6˜VÁG2ì∞¢ñbá7G&óÊñÊÊW$ÖD‘¬”÷áF÷¬ó7G&óÊñÊÊW$ÖD‘√÷áF÷√∞¢–¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt÷W76vR&V7FñˆÁ2VÊfñ∆&∆Rr∆W'&˜"ì∑–ß–¶6ˆÁ7BVÊFñÊt÷W76vU&V7FñˆÁ3÷ÊWr6WBÇì∞¶7ñÊ2gVÊ7Fñˆ‚6WD÷W76vU&V7Fñˆ‚ÜñB«&V7Fñˆ‚«&V÷˜fRó∞¢6ˆÁ7B∂Wì÷ñB≤s¢r∑&V7Fñˆ„∞¢ñbÇ÷W76vU&V7FñˆÁ4VÊ&∆VBÇó«¬ˆ&¶V7BÊÜ4˜v‚Ñ‘U54tUı$T5DîÙÂ2«&V7Fñˆ‚ó««VÊFñÊt÷W76vU&V7FñˆÁ2ÊÜ2Ü∂Wííó&WGW&„∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñBó&WGW&„∞¢VÊFñÊt÷W76vU&V7FñˆÁ2ÊFBÜ∂Wíì∞¢G'ó∞¢6ˆÁ7BF&∆S◊6"Êg&ˆ“Çv÷W76vU˜&V7FñˆÁ2rì∞¢6ˆÁ7B∂W'&˜'”◊&V÷˜fS¢vóBF&∆RÊFV∆WFRÇíÊWÇv÷W76vUˆñBr∆ñBíÊWÇw&V7Fñˆ‚r«&V7Fñˆ‚íÊWÇwW6W%ˆñBr«W6W$ñBì†¢vóBF&∆RÊñÁ6W'Bá∂÷W76vUˆñC¶ñB«&V7FñˆÁ“ì∞¢ñbÜW'&˜"bfW'&˜"Ê6ˆFR”“s#3SRróFá&˜rW'&˜#∞¢vóB&Vg&W6Ñ÷W76vU&V7FñˆÁ2Çì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∑VÊFñÊt÷W76vU&V7FñˆÁ2ÊFV∆WFRÜ∂Wíì∑–ß–ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”ÁfˆñB&Vg&W6Ñ÷W76vU&V7FñˆÁ2Çí√Éì∞¶7ñÊ2gVÊ7Fñˆ‚˜VÂFá&VBÜñB«∑&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'ì÷f«6W”◊∑“ó∞¢6ˆÁ7B6WVVÊ6S“≤∑vó&VEFá&VD˜VÂ6WVVÊ6S∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢G'ó∞¢6ˆÁ7B&Wfñ˜W3◊7FFRÁ&V«Fñ÷T6ÜÊÊV√∑7FFRÁ&V«Fñ÷T6ÜÊÊV√÷ÁV∆√∞¢ñbá&Wfñ˜W2ñvóB6"Á&V÷˜fT6ÜÊÊV¬á&Wfñ˜W2ì∞¢ñbá6WVVÊ6R”◊vó&VEFá&VD˜VÂ6WVVÊ6W««7FFRÁW6W#ÚÊñB”◊W6W$ñBó&WGW&„∞¢6ÜE&W«ïF&vWC÷ÁV∆√∞¢7FFRÊ7FófUFá&VC÷ñC∞¢ñbá7FFRÁvS””“&6ˆ÷◊VÊóGí"ó∑7FFRÊ6ˆ÷◊VÊóGïF#“&6ÜG2#∑7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC÷ÁV∆√∑–¢6fUvó&VE&˜WFRá&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'íì∞¢6ˆÁ7B÷W76vW3÷vóB∆ˆEFá&VD÷W76vW2ÜñBì∞¢6ˆÁ7B7W'&VÁC“Çì”Á6WVVÊ6S””◊vó&VEFá&VD˜VÂ6WVVÊ6Rbg7FFRÊ7FófUFá&VC””÷ñBbg7FFRÁW6W#ÚÊñC””◊W6W$ñC∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢7FFRÊ÷W76vW3÷÷W76vW3∞¢÷W76vU&V7Fñˆ‰6˜VÁG3÷ÊWr÷Çì∞¢≤∂÷W76vU&V7FñˆÂ&WVW7C∞¢vó&VDˆ∆FW$÷W76vW3◊∑Fá&VC¶ñB∆÷˜&S¶÷W76vW2Ê∆VÊwFÉ”””∆'W7ì¶f«6W”∞¢&VÊFW%Fá&VBÇì∞¢vóB÷&¥v∆ˆ&≈Fá&VE&VBÜñBì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢∆WB&Vg&W6ÜñÊs÷f«6R«&WVW7FVC÷f«6S∞¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢&WVW7FVC◊G'VS∞¢ñbá&Vg&W6ÜñÊw«¬7W'&VÁBÇíó&WGW&„∞¢&Vg&W6ÜñÊs◊G'VS∞¢G'ó∞¢vÜñ∆Rá&WVW7FVBbf7W'&VÁBÇíó∞¢&WVW7FVC÷f«6S∞¢6ˆÁ7B∆7C◊7FFRÊ÷W76vW2ÊBÇ”ìÚÊñG«√∞¢6ˆÁ7Bg&W6É÷vóB∆ˆEFá&VD÷W76vW2ÜñB∆∆7Bì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜg&W6ÇÊ∆VÊwFÇó∂÷W&vUFá&VD÷W76vW2Üg&W6Çì∑&VÊFW%Fá&VD÷W76vW2Çì∂vóB÷&¥v∆ˆ&≈Fá&VE&VBÜñBì∑–¢ñbÜg&W6ÇÊ∆VÊwFÉ”””ó&WVW7FVC◊G'VS∞¢–¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt÷W76vR&Vg&W6Çfñ∆VBr∆W'&˜"ì∑–¢fñÊ∆«ó∑&Vg&W6ÜñÊs÷f«6S∑–¢–¢6ˆÁ7Bfñ«FW#◊∑66ÜV÷¢wV&∆ñ2r«F&∆S¢v÷W76vW2r∆fñ«FW#¢wFá&VEˆñC÷W‚r∂ñG”∞¢7FFRÁ&V«Fñ÷T6ÜÊÊV√◊6"Ê6ÜÊÊV¬Çwvó&VB◊Fá&VB“r∂ñB≤r“r∑6WVVÊ6Rê¢Êˆ‚Çw˜7Fw&W5ˆ6ÜÊvW2r«∂WfVÁC¢tîÂ4U%Br¬‚‚Êfñ«FW'“«ñ∆ˆC”Á∞¢ñbÜ7W'&VÁBÇíbdÁV÷&W"áñ∆ˆBÊÊWrÊñBì‰ÁV÷&W"á7FFRÊ÷W76vW2ÊBÇ”ìÚÊñG«√íófˆñB&Vg&W6ÇÇì∞¢“ê¢Êˆ‚Çw˜7Fw&W5ˆ6ÜÊvW2r«∂WfVÁC¢uUDDRr¬‚‚Êfñ«FW'“«ñ∆ˆC”Á∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BñÊ6ˆ÷ñÊs◊ñ∆ˆBÊÊWs∞¢ñbÜñÊ6ˆ÷ñÊrÁVÁ6VÁEˆBó∞¢÷&µFá&VD÷W76vUVÁ6VÁBÜñÊ6ˆ÷ñÊrÊñB∆ñÊ6ˆ÷ñÊrÁVÁ6VÁEˆBì∞¢÷V«6RñbÜñÊ6ˆ÷ñÊrÊVFóFVEˆBó∞¢6ˆÁ7B7W'&VÁC◊7FFRÊ÷W76vW2ÊfñÊBÜ÷W76vS”Â7G&ñÊrÜ÷W76vRÊñBì””’7G&ñÊrÜñÊ6ˆ÷ñÊrÊñBíì∞¢ñbÜ7W'&VÁBó∂÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Ê7W'&VÁB¬‚‚ÊñÊ6ˆ÷ñÊw’“ì∑&VÊFW%Fá&VD÷W76vW2Çì∑–¢–¢“íÁ7V'67&ñ&Rá7FGW3”Á∂ñbá7FGW3””“u5T%45$î$TBrbf7W'&VÁBÇíófˆñB&Vg&W6ÇÇì∑“ì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶gVÊ7Fñˆ‚÷W&vUFá&VD÷W76vW2Ü÷W76vW2ó∞¢6ˆÁ7B'îñC÷ÊWr÷á7FFRÊ÷W76vW2Ê÷Ü÷W76vS”Âµ7G&ñÊrÜ÷W76vRÊñBí∆÷W76vU“íì∞¢f˜"Ü6ˆÁ7B÷W76vRˆb÷W76vW2ó∞¢6ˆÁ7B∂Wì’7G&ñÊrÜ÷W76vRÊñBì∞¢6ˆÁ7B&Wfñ˜W3÷'îñBÊvWBÜ∂Wíì∞¢ñbÇ&Wfñ˜W3ÚÁVÁ6VÁEˆBbbÇ&Wfñ˜W3ÚÊVFóFVEˆG«∆÷W76vRÁVÁ6VÁEˆG«ƒFFRÁ'6RÜ÷W76vRÊVFóFVEˆBì„‘FFRÁ'6Rá&Wfñ˜W2ÊVFóFVEˆBííñ'îñBÁ6WBÜ∂Wí∆÷W76vRì∞¢–¢7FFRÊ÷W76vW3’≤‚‚Ê'îñBÁf«VW2Çï“Á6˜'BÇÜ∆"ì”‰ÁV÷&W"ÜÊñBí‘ÁV÷&W"Ü"ÊñBíì∞ß–¶gVÊ7Fñˆ‚÷W76vTó4÷ñÊRÜ÷W76vRó∞¢6ˆÁ7BWFÜ˜#÷÷W76vRÊWFÜ˜%ˆñG«∆÷W76vRÁW6W%ˆñG«∆÷W76vRÁ6VÊFW%ˆñC∞¢&WGW&‚7FFRÁW6W"bfWFÜ˜#””◊7FFRÁW6W"ÊñC∞ß–¶6ˆÁ7Btï$TEÙ4ÑEı5Dî4¥U%3◊∞¢v÷ˆˆ‚s•≤	¯…ír¬t÷ˆˆ‚u“¿¢vvÜ˜7Bs•≤	˘≤r¬tvÜ˜7Bu“¿¢w7&≤s•≤~)™r¬t∆ñváFÊñÊru“¿¢vf∆÷Rs•≤	˘JRr¬tf∆÷Ru“¿¢vFWfñ¬s•≤	˘àÇr¬tFWfñ¬u“¿¢v&∆6≤÷ÜV'Bs•≤	˘jBr¬t&∆6≤ÜV'Bu–ß”∞†¶∆WBvó&VEïDï&ˆ÷ó6S∞¶gVÊ7Fñˆ‚vó&VEïDíÇó∞¢ñbávñÊF˜rÂïCÚÂ∆ñW"ó&WGW&‚&ˆ÷ó6RÁ&W6ˆ«fRávñÊF˜rÂïBì∞¢ñbÇvó&VEïDï&ˆ÷ó6Róvó&VEïDï&ˆ÷ó6S÷ÊWr&ˆ÷ó6RÇá&W6ˆ«fR«&V¶V7Bì”Á∞¢6ˆÁ7B67&óC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw67&óBrì∑67&óBÁ7&3“váGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“ˆñg&÷Uˆís∞¢∆WBFñ÷W#◊6WDñÁFW'f¬ÇÇì”Á∂ñbávñÊF˜rÂïCÚÂ∆ñW"ó∂6∆V$ñÁFW'f¬áFñ÷W"ì∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∑&W6ˆ«fRávñÊF˜rÂïBì∑◊“√ì∞¢6ˆÁ7BFñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”Á∂6∆V$ñÁFW'f¬áFñ÷W"ì∑&V¶V7BÜÊWrW'&˜"Çuñ˜UGV&R∆ñW"VÊfñ∆&∆Rríì∑“√Sì∞¢67&óBÊˆÊW'&˜#“Çì”Á∂6∆V$ñÁFW'f¬áFñ÷W"ì∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∑&V¶V7BÜÊWrW'&˜"Çuñ˜UGV&R∆ñW"VÊfñ∆&∆Rríì∑”∞¢Fˆ7V÷VÁBÊÜVBÊVÊBá67&óBì∞¢“íÊ6F6ÇÜS”Á∑vó&VEïDï&ˆ÷ó6S÷ÁV∆√∑Fá&˜rS∑“ì∞¢&WGW&‚vó&VEïDï&ˆ÷ó6S∞ß–¶gVÊ7Fñˆ‚÷˜VÁEFá&VD◊WFT'WGFˆ‚Ü÷VÁRó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VB∆˜vÊW#◊7FFRÁW6W#ÚÊñC∞¢ñbÇFá&VG«¬˜vÊW"ó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢÷VÁRÊñÁ6W'D&Vf˜&RÜ'WGFˆ‚∆÷VÁRÁVW'ï6V∆V7F˜"Çr6∆VfT6ÜD'F‚ríì∞¢&ñÊEFá&VD◊WFT'WGFˆ‚Ü'WGFˆ‚«Fá&VBì∞ß–¶gVÊ7Fñˆ‚&ñÊEFá&VD◊WFT'WGFˆ‚Ü'WGFˆ‚«Fá&VBó∞¢6ˆÁ7B˜vÊW#◊7FFRÁW6W#ÚÊñC∞¢ñbÇ˜vÊW"ó&WGW&„∞¢'WGFˆ‚ÊFF6WBÁFá&VD◊WFS“rs∞¢∆WB◊WFVC∞¢6ˆÁ7Bó47W'&VÁC“Çì”Ê'WGFˆ‚Êó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””÷˜vÊW#∞¢7ñÊ2gVÊ7Fñˆ‚WFFRÜÊWáBó∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷ÊWáC””◊VÊFVfñÊVCÚt∆ˆFñÊr◊WFR6WGFñÊ~(
bs¢u6fñÊr◊WFR6WGFñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv◊ï˜Fá&VEˆ◊WFRr«∑˜Fá&VCßFá&VB¬‚‚‚ÜÊWáC””◊VÊFVfñÊVC˜∑”ß∑ˆ◊WFVC¶ÊWáG“ó“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢◊WFVC÷FF∞¢ñbÜÊWáB”◊VÊFVfñÊVBóFˆ7BÜ◊WFVCÚt6ˆÁfW'6Fñˆ‚◊WFVB‚s¢t6ˆÁfW'6Fñˆ‚VÊ◊WFVB‚rì∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜó47W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢÷fñÊ∆«ó∞¢ñbÜó47W'&VÁBÇíó∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷◊WFVC””◊VÊFVfñÊVCÚu&WG'í◊WFR6WGFñÊrs¶◊WFVCÚuVÊ◊WFR6ˆÁfW'6Fñˆ‚s¢t◊WFR6ˆÁfW'6Fñˆ‚s∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢–¢–¢–¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂ñbÜó47W'&VÁBÇíbb'WGFˆ‚ÊFó6&∆VBófˆñBWFFRÜ◊WFVC””◊VÊFVfñÊVC˜VÊFVfñÊVC¢◊WFVBì∑”∞¢fˆñBWFFRÇì∞ß–†¶gVÊ7Fñˆ‚vó&VD6ÜD÷VFñ÷VÁRÇó∞¢6ˆÁ7B7FñˆÁ3÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r÷7FñˆÁ2rì∂ñbÇ7FñˆÁ2ó&WGW&‚ÁV∆√∞¢∆WB÷VÁS÷7FñˆÁ2ÁVW'ï6V∆V7F˜"Çu∂FF◊vó&VB÷÷VFñ÷÷VÁU“rì∂ñbÜ÷VÁRó&WGW&‚÷VÁS∞¢6ˆÁ7BFWFñ«3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFWFñ«2rì∂FWFñ«2Á7Gñ∆RÊ775FWáC“w˜6óFñˆ„ß&V∆FófS∂f∆WÉ¶ÊˆÊS∂÷&vñ‚÷∆VgC¶WFÚs∞¢6ˆÁ7B7V÷÷'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7V÷÷'írì∑7V÷÷'íÁFWáD6ˆÁFVÁC“~(
.(
.(
"s∑7V÷÷'íÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t6ÜB÷VFñ˜FñˆÁ2rì∑7V÷÷'íÁ7Gñ∆RÊ775FWáC“v∆ó7B◊7Gñ∆S¶ÊˆÊS∂7W'6˜#ßˆñÁFW#∂6ˆ∆˜#¢63ÉFf3∂fˆÁB◊6ó¶S£#GÉ∂∆ñÊR÷ÜVñváC£∑FFñÊs£áÉ∂∆WGFW"◊76ñÊs£'Çs∞¢÷VÁS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂÷VÁRÊFF6WBÁvó&VD÷VFñ÷VÁS“rs∂÷VÁRÁ7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶'6ˆ«WFS∑&ñváC£∑F˜£S∑¢÷ñÊFWÉ£∂Fó7∆ì¶w&ñC∂v£gÉ∂÷ñ‚◊vñGFÉ£SWÉ∑FFñÊs£áÉ∂&6∂w&˜VÊC¢3É#c∂&˜&FW#£Ç6ˆ∆ñB6ÉSVcs∂&˜&FW"◊&FóW3£É∂&˜Ç◊6ÜF˜s£gÇ#Ç3Çs∞¢FWFñ«2ÊVÊBá7V÷÷'í∆÷VÁRì∂7FñˆÁ2ÊVÊBÜFWFñ«2ì∞¢f˜"Ü6ˆÁ7BñBˆb≤vñÁfóFTfˆ∆∆˜vW'4'F‚r¬v∆VfT6ÜD'F‚u“ó∂6ˆÁ7B'WGFˆ„÷7FñˆÁ2ÁVW'ï6V∆V7F˜"Çr2r∂ñBì∂ñbÜ'WGFˆ‚ñ÷VÁRÊVÊBÜ'WGFˆ‚ì∑–¢÷˜VÁEFá&VD◊WFT'WGFˆ‚Ü÷VÁRì∞¢7FñˆÁ2Á7Gñ∆RÊ775FWáC“vf∆WÉ£WFÛ∂÷ñ‚◊vñGFÉ£∂˜fW&f∆˜sßfó6ñ&∆S∂÷&vñ‚÷∆VgC¶WFÚs∞¢6ˆÁ7BÜVFW#÷7FñˆÁ2Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜r÷ÜVFW"rí«FóF∆S÷ÜVFW#ÚÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r◊FóF∆Rrì∞¢ñbÜÜVFW"ó∂ÜVFW"Á7Gñ∆RÊ˜fW&f∆˜s“wfó6ñ&∆Rs∂ÜVFW"Á7Gñ∆RÊ∆ñv‰óFV◊3“v6VÁFW"s∑–¢ñbáFóF∆Ró∑FóF∆RÁ7Gñ∆RÊf∆WÉ“sWFÚs∑FóF∆RÁ7Gñ∆RÊ÷ñÂvñGFÉ“ss∑–¢7V÷÷'íÁ7Gñ∆RÊFó7∆ì“v&∆ˆ6≤s∑7V÷÷'íÁ7Gñ∆RÁvÜóFU76S“vÊ˜w&s∞†¢÷VÁRÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆S”Á∂ñbÜRÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚ríñFWFñ«2Ê˜V„÷f«6S∑“ì∞¢FWFñ«2ÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆S”Á∂ñbÜRÊ∂Wì””“tW66Rró∂FWFñ«2Ê˜V„÷f«6S∑7V÷÷'íÊfˆ7W2Çì∑◊“ì∞¢FWFñ«2ÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6˜WBr∆S”Á∂ñbÜRÁ&V∆FVEF&vWBbbFWFñ«2Ê6ˆÁFñÁ2ÜRÁ&V∆FVEF&vWBíñFWFñ«2Ê˜V„÷f«6S∑“ì∞¢&WGW&‚÷VÁS∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VEvF6Ö'GíÇó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VB«W6W#◊7FFRÁW6W#ÚÊñB∆ÜVFW#÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r÷ÜVFW"rì∞¢ñbÇFá&VG«¬W6W'«¬ÜVFW'«∆Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VEvF6Ö'Gíríó&WGW&„∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬ÊñC“wvó&VEvF6Ö'Gís∑ÊV¬Ê6∆74Ê÷S“v6&Bs∞¢ÊV¬ÊñÊÊW$ÖD‘√÷ ¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷˜V„ÂvF6Ç'Gì¬ˆ'WGFˆ„‡¢∆FóbFF◊vF6Ç◊ÊV¬ÜñFFV„‡¢∆Fób6∆73“'vF6Ç◊'Gí÷ÜVFW"#‡¢∆FóbFF◊vF6Ç◊6˜W&6W2&ˆ∆S“&w&˜W"&ñ÷∆&V√“%vF6Ç'Gí6˜W&6R#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"&ñ◊&W76VC“'G'VR"FF◊vF6Ç◊6˜W&6R◊ñ˜WGV&SÂñ˜UGV&S¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"&ñ◊&W76VC“&f«6R"FF◊vF6Ç◊6˜W&6R÷áóW&&V”‰áóW&&V”¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷˜FñˆÁ2&ñ÷WáÊFVC“'G'VR#‰ÜñFR˜FñˆÁ2)kC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷6ÜB◊fñWr&ñ◊&W76VC“&f«6R#‰6ÜBfñWs¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷∆VfR&ñ÷∆&V√“$6∆˜6RvF6Ç'Gí"FóF∆S“$6∆˜6RvF6Ç'Gí#Ï9s¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷áóW&&V“ÜñFFV„‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊6WGW‡¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆∆&V¬f˜#“'vó&VDáóW&&V’6óFR#Â7F'BFÜR'&˜w6W"ˆ„¬ˆ∆&V√‡¢«6V∆V7BñC“'vó&VDáóW&&V’6óFR"FF◊vF6Ç÷'&˜w6W"◊6óFS„∆˜Fñˆ‚f«VS“&Ü&ˆ÷Ç#‰Ñ$Ú÷É¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&áV«R#‰áV«S¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&ÊWFf∆óÇ#‰ÊWFf∆óÉ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'V6ˆ6≤#ÂV6ˆ6≥¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'&ñ÷R#Â&ñ÷RfñFVÛ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'GV&í#ÂGV&ì¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'v6Ú#Ât4ÚEc¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'6V&6Ç"6V∆V7FVCÂvV"6V&6É¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'ñ˜WGV&R#Âñ˜UGV&R'&˜w6W#¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C‡¢¬ˆFóc‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊7F'C‰˜V‚&ófFR'&˜w6W#¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷¶ˆñ„‰¶ˆñ‚6Ü&VB'&˜w6W#¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç÷'&˜w6W"◊7FGW3„¬˜‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊fñWrÜñFFV„‡¢∆FóbFF◊vF6Ç÷'&˜w6W"÷˜FñˆÁ3‡¢«FF◊vF6Ç÷'&˜w6W"◊&ˆ∆W2ÜñFFV„„¬˜‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊6Ü&SÂ6Ü&RvóFÇ6ÜC¬ˆ'WGFˆ„‡¢∆FWFñ«2FF◊vF6Ç÷'&˜w6W"÷÷ÊvRÜñFFV„„«7V÷÷'ì‰÷ÊvR6Ú÷Ü˜7G3¬˜7V÷÷'ì‡¢∆FóbFF◊vF6Ç÷'&˜w6W"÷÷V÷&W'3‡¢¬ˆFóc‡¢«FF◊vF6Ç÷'&˜w6W"÷÷ÊvR◊7FGW2&ˆ∆S“'7FGW2#„¬˜‡¢¬ˆFWFñ«3‡¢¬ˆFóc‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç÷'&˜w6W"÷ñÁfóFR◊7FGW3„¬˜‡¢¬ˆFóc‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊6ÜV∆¬ÜñFFV„‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊Fˆˆ∆&#‡¢«7‚6∆73“'vF6Ç◊'Gí◊fó6ñ&ñ∆óGí"FF◊vF6Ç÷'&˜w6W"◊fó6ñ&ñ∆óGí&ˆ∆S“'7FGW2"ÜñFFV„„¬˜7„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷G&r&ñ÷∆&V√“$÷˜fR÷ñÊí◊∆ñW"vóFÇFÜR'&˜r∂Wó2˜"'íG&vvñÊr"ÜñFFV„‰÷˜fS¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊6ó¶R&ñ÷WáÊFVC“'G'VR#Â˜˜WC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊∆ì‰VÊ&∆R∆ñ&6≥¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊óÂñ7GW&Rñ‚ñ7GW&S¬ˆ'WGFˆ„‡¢∆FWFñ«26∆73“'vF6Ç◊'Gí÷Fó7∆í#„«7V÷÷'ì‰Fó7∆ì¬˜7V÷÷'ì‡¢∆Fób6∆73“'vF6Ç◊'Gí÷Fó7∆í÷˜FñˆÁ2#‡¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆∆&V¬f˜#“'vó&VDáóW&&V’¶ˆˆ“#Â¶ˆˆ”¬ˆ∆&V√‚«6V∆V7BñC“'vó&VDáóW&&V’¶ˆˆ“"FF◊vF6Ç÷'&˜w6W"◊¶ˆˆ”„∆˜Fñˆ‚f«VS“##„S¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„#R#„#RS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„R#„SS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„sR#„sRS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#"#„#S¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C‡¢¬ˆFóc„∆6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊˜˜WBF&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W""ÜñFFV„‰˜V‚ñ‚ÊWrF"(is¬ˆ‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊vñÊF˜rÜñFFV„‰˜V‚ñ‚6W&FRvñÊF˜s¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢¬ˆFWFñ«3‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊∆ñW"7Gñ∆S“&˜fW&f∆˜s¶ÜñFFV„∑F˜V6Ç÷7Fñˆ„ß‚◊Ç‚◊í#‡¢¬ˆFóc‡¢¬ˆFóc‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç◊ñ˜WGV&S‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç◊7FGW3„¬˜‡¢«FF◊vF6Ç◊&ˆ∆W3„¬˜‡¢∆FWFñ«2FF◊vF6Ç÷÷ÊvRÜñFFV„„«7V÷÷'ì‰÷ÊvR6Ú÷Ü˜7G3¬˜7V÷÷'ì‡¢∆FóbFF◊vF6Ç÷÷V÷&W'3‡¢¬ˆFóc‡¢¬ˆFWFñ«3‡¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆ñÁWBGóS“'W&¬"∆6VÜˆ∆FW#“%ñ˜UGV&R∆ñÊ≤"&ñ÷∆&V√“%ñ˜UGV&R∆ñÊ≤"FF◊vF6Ç◊W&√‡¢¬ˆFóc‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷FBFó6&∆VC‰FBFÚWÊWáC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊7F'CÂ7F'B'Gì¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷¶ˆñ„‰¶ˆñ‚'Gì¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊6Ü&RÜñFFV„‰ñÁfóFRFÜó26ÜC¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç◊∆ñW"◊6ÜV∆√‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷G&rÜñFFV‚&ñ÷∆&V√“$÷˜fRf∆ˆFñÊr∆ñW#≤W6R'&˜r∂Wó2˜"G&r"7Gñ∆S“'F˜V6Ç÷7Fñˆ„¶ÊˆÊS∂7W'6˜#¶w&#∑W6W"◊6V∆V7C¶ÊˆÊS∂÷&vñ‚◊&ñváC£gÇ#Ó*ÚG&rFÚ÷˜fS¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊˜ÜñFFV‚&ñ◊&W76VC“&f«6R#Ó(ir˜˜WC¬ˆ'WGFˆ„‡¢∆FóbFF◊vF6Ç◊fñFVÛ‡¢¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&W7V÷RÜñFFV„ÂFFÚ&W7V÷R∆ñ&6≥¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷6ˆÁG&ˆ«2ÜñFFV„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊∆ìÂ∆ì¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊W6SÂW6S¬ˆ'WGFˆ„‚«7‚6∆73“'vF6Ç◊'Gí◊6VV≤#„∆ñÁWBGóS“&ÁV÷&W""÷ñ„“#"÷É“#ÉcC"∆6VÜˆ∆FW#“%6V6ˆÊG2"&ñ÷∆&V√“%6VV≤6V6ˆÊG2"FF◊vF6Ç◊6V6ˆÊG3‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊6VV≥Â6VV≥¬ˆ'WGFˆ„„¬˜7„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊6∂óÂ6∂ó¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷VÊC‰VÊB'Gì¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢«6V7Fñˆ‚FF◊vF6Ç◊VWVRÜñFFV„„∆É3ÂWÊWáC¬ˆÉ3„∆ˆ¬FF◊vF6Ç÷∆ó7B7Gñ∆S“'FFñÊr÷ñÊ∆ñÊR◊7F'C£„g&V“#„¬ˆˆ√‡¢«FF◊vF6Ç÷V◊Gì‰ÊÚfñFV˜2VWVVB„¬˜‡¢¬˜6V7Fñˆ„‡¢¬ˆFóc‡¢¬ˆFóc‡¢∞¢6ˆÁ7BfñWvW'3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢fñWvW'2Ê6∆74Ê÷S“v÷WFs∞¢fñWvW'2ÊÜñFFV„◊G'VS∞¢fñWvW'2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬w7FGW2rì∞¢fñWvW'2Á7Gñ∆RÊ775FWáC“wFFñÊs£GÇ'É∑FWáB÷∆ñv„¶VÊBs∞¢ÜVFW"ÊgFW"áfñWvW'2«ÊV¬ì∞¢6ˆÁ7B˜V‰'WGFˆ„◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷˜VÂ“rí∆÷VFñ÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∂ñbÜ÷VFñ÷VÁRó∂÷VFñ÷VÁRÊñÁ6W'D&Vf˜&RÜ˜V‰'WGFˆ‚∆÷VFñ÷VÁRÁVW'ï6V∆V7F˜"Çr6∆VfT6ÜD'F‚ríì∑ÊV¬ÊÜñFFV„◊G'VS∑–¢6ˆÁ7B÷≥”Ê≥””“v˜V‚sˆ˜V‰'WGFˆ„ßÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç“r∂≤≤u“rí«7FGW3◊C”ÁÇw7FGW2ríÁFWáD6ˆÁFVÁC◊C∞¢6ˆÁ7B˜FñˆÁ4'WGFˆ„◊Çv˜FñˆÁ2rì∞¢˜FñˆÁ4'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7B6ˆ∆∆6VC◊ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷˜FñˆÁ2÷6ˆ∆∆6VBrì∞¢˜FñˆÁ4'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇ6ˆ∆∆6VBíì∞¢˜FñˆÁ4'WGFˆ‚ÁFWáD6ˆÁFVÁC÷6ˆ∆∆6VCÚuvF6Ç'Gí˜FñˆÁ2)k‚s¢tÜñFR˜FñˆÁ2)kBs∞¢”∞¢6ˆÁ7Bf∆ñC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢6ˆÁ7B&W7F˜&T∂Wì÷vó&VCßvF6Ç◊'Gì¢G∑W6W'”¢G∑Fá&VG÷∞¢6ˆÁ7B∆ñ˜WD∂Wì÷vó&VCßvF6Ç◊'Gí÷∆ñ˜WC¢G∑W6W'”¢G∑Fá&VG÷∞¢6ˆÁ7B6ÜC◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrí∆∆ñ˜WD'WGFˆ„◊Çv6ÜB◊fñWrrì∞¢∆WB6ÜEfñWs÷f«6S∞¢G'ó∂6ÜEfñWs÷∆ˆ6≈7F˜&vRÊvWDóFV“Ü∆ñ˜WD∂Wíì””“v6ÜBs∑÷6F6á∑–¢gVÊ7Fñˆ‚«î6ÜEfñWrÇó∞¢6ÜBÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç÷6ÜB◊fñWrr∆6ÜEfñWrbbÇwÊV¬ríÊÜñFFV‚ì∞¢∆ñ˜WD'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ6ÜEfñWríì∞¢∆ñ˜WD'WGFˆ‚ÁFWáD6ˆÁFVÁC÷6ÜEfñWsÚtWáÊBfñFVÚs¢t6ÜBfñWrs∞¢WFFT6ÜD∂Wñ&ˆ&BÇì∞¢–¢∆ñ˜WD'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢6ÜEfñWs“6ÜEfñWs∞¢ñbÜ6ÜEfñWró∑6WE˜Üf«6Rì∂'&˜w6W"ÊFˆ6≤Çì∑–¢G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∆ñ˜WD∂Wí∆6ÜEfñWsÚv6ÜBs¢vWáÊFVBrì∑÷6F6á∑–¢«î6ÜEfñWrÇì∞¢”∞¢gVÊ7Fñˆ‚&V÷V÷&W%vF6Ö'GíÇó∞¢G'ó∞¢ñbáÇwÊV¬ríÊÜñFFV‚ó6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∞¢V«6R6W76ñˆÂ7F˜&vRÁ6WDóFV“á&W7F˜&T∂Wí«Çwñ˜WGV&RríÊÜñFFV„ÚváóW&&V“s¢wñ˜WGV&Rrì∞¢÷6F6á∑–¢–¢gVÊ7Fñˆ‚6WEvF6Ö'Gî˜V‚Ü˜V‚ó∞¢ÇwÊV¬ríÊÜñFFV„“˜V„∞¢ñbÜ÷VFñ÷VÁRóÊV¬ÊÜñFFV„“˜V„∞¢ñbÇ˜V‚ó7F˜Çì∞¢«î6ÜEfñWrÇì∞¢&V÷V÷&W%vF6Ö'GíÇì∞¢–¢6ˆÁ7B'&˜w6W#÷÷˜VÁEvó&VDáóW&&V“á«Fá&VB«f∆ñBì∞¢6ˆÁ7B6∆˜6T'&˜w6W#÷'&˜w6W"Ê6∆˜6S∞¢6ˆÁ7B6Ü&T'&˜w6W#◊Çv'&˜w6W"◊6Ü&Rrì∞¢6Ü&T'&˜w6W"ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇf∆ñBÇó««6Ü&T'&˜w6W"ÊFó6&∆VBó&WGW&„∞¢6ˆÁ7BfVVF&6≥◊Çv'&˜w6W"÷ñÁfóFR◊7FGW2rì∞¢ñbÇ'&˜w6W"ÊÜ5&ˆˆ“Çíó∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u7F'B˜"¶ˆñ‚6Ü&VB'&˜w6W"&Vf˜&RñÁfóFñÊrFÜó26ÜB‚s∞¢&WGW&„∞¢–¢6ˆÁ7B&ófFU6WGW÷'&˜w6W"Êó5&ófFRÇì∞¢ñbá&ófFU6WGWbbvñÊF˜rÊ6ˆÊfó&“Çu6Ü&RFÜó2'&˜w6W"vóFÇFÜR6ÜCÚ÷∂R7W&Rñ˜W"fñFVÚó2ˆ‚67&VV‚ÊBÁí6ñv‚÷ñ‚¬66˜VÁB¬˜"ñ÷VÁB67&VVÁ2&R6∆˜6VB‚ˆÊ6Rñ˜R6Ü&R¬6ÜB÷V÷&W'26‚6VRFÜR'&˜w6W"‚ríó&WGW&„∞¢6Ü&T'&˜w6W"ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbá&ófFU6WGWó∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u6Ü&ñÊrFÜR'&˜w6W.(
bs∞¢ñbÇvóB'&˜w6W"Ê6ˆÊÊV7BÇw6Ü&Rríó&WGW&„∞¢–¢ñbÇf∆ñBÇíó&WGW&„∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u6VÊFñÊrñÁfóFFñˆÓ(
bs∞¢6Ü&T'&˜w6W"ÊFó6&∆VC÷f«6S∞¢6ˆÁ7B6VÁC÷vóB6VÊD6ÜD&ˆGíÖtï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDR«6Ü&T'&˜w6W"ì∞¢ñbáf∆ñBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC◊6VÁ@¢ÚtñÁfóFFñˆ‚˜7FVB‚6ÜB÷V÷&W'26‚F¶ˆñ‚vF6Ç'Gíñ‚FÜR÷W76vR‚p¢¢uFÜR'&˜w6W"ó26Ü&VB‚FñÁfóFRFÜó26ÜBFÚ&WG'í˜7FñÊrFÜRñÁfóFFñˆ‚‚s∞¢÷6F6ÇÜW'&˜"ó∞¢ñbáf∆ñBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B˜7BFÜRñÁfóFFñˆ„¢r∂W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∑6Ü&T'&˜w6W"ÊFó6&∆VC÷f«6S∑–¢”∞¢6ˆÁ7Bñ˜WGV&Ufó6ñ&∆S“Çì”Áf∆ñBÇíbbÇwÊV¬ríÊÜñFFV‚bbÇwñ˜WGV&RríÊÜñFFV„∞¢∆WB∆ñW#÷ÁV∆¬«&VGì÷f«6R∆¶ˆñÊVC÷f«6R«&˜s÷ÁV∆¬∆ñÁFW'f√÷ÁV∆¬∆vVÊW&Fñˆ„”∞¢∆WB◊WFVE∆ñW#÷ÁV∆√∞¢gVÊ7Fñˆ‚«ïvF6ÑVFñÚÇó∞¢ñbÇ&VGó«¬∆ñW"ó&WGW&„∞¢ñbÇvó&VDVFñÙVÊ&∆VBÇíbb∆ñW"Êó4◊WFVBÇíó∑∆ñW"Ê◊WFRÇì∂◊WFVE∆ñW#◊∆ñW#∑–¢V«6Rñbávó&VDVFñÙVÊ&∆VBÇíbf◊WFVE∆ñW#””◊∆ñW"ó∂◊WFVE∆ñW#÷ÁV∆√∑∆ñW"ÁV‰◊WFRÇì∑–¢–¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷÷VFñÚ÷6ÜÊvRr∆«ïvF6ÑVFñÚì∞¢∆WB∆ˆFVDóFV”÷ÁV∆¬«∆ñVDóFV”÷ÁV∆¬∆∆ñVE&Wfó6ñˆ„÷ÁV∆¬∆'W7ì÷f«6R«&VFñÊs÷ÁV∆¬«&VÊFW&VEVWVS“rr«&VÊFW&VD÷V÷&W'3“rs∞¢6ˆÁ7B6‰6ˆÁG&ˆ√“Çì”‚&˜rbbá&˜rÊÜ˜7EˆñC””◊W6W'««&˜rÊ6ˆÜ˜7G2ÊñÊ6«VFW2áW6W"íì∞¢6ˆÁ7BFóF∆W3÷ÊWr÷Çì∞¢6ˆÁ7B6ÜV∆√◊Çw∆ñW"◊6ÜV∆¬rí∆w&ó◊ÇvG&rrì∂∆WBG&s÷ÁV∆√∞¢gVÊ7Fñˆ‚∆6RáÇ«íó∂6ˆÁ7Bc◊vñÊF˜rÁfó7V≈fñWw˜'B«#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇí∆∆VgC◊cÚÊˆfg6WD∆VgG«√«F˜◊cÚÊˆfg6WEF˜«√«s◊cÚÁvñGFá«∆ñÊÊW%vñGFÇ∆É◊cÚÊÜVñváG«∆ñÊÊW$ÜVñváC≤6ÜV∆¬Á7Gñ∆RÊ∆VgC‘÷FÇÊ÷ÇÜ∆VgB≥Bƒ÷FÇÊ÷ñ‚áÇ∆∆VgB∑r◊"ÁvñGFÇ”Bíí≤wÇs∑6ÜV∆¬Á7Gñ∆RÁF˜‘÷FÇÊ÷ÇáF˜≥Bƒ÷FÇÊ÷ñ‚áí«F˜∂Ç◊"ÊÜVñváB”Bíí≤wÇs∑6ÜV∆¬Á7Gñ∆RÁ&ñváC“vWFÚs∑6ÜV∆¬Á7Gñ∆RÊ&˜GFˆ”“vWFÚs∑–¢gVÊ7Fñˆ‚6∆◊˜Çó∂ñbá6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrríó∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∑∆6Rá"Ê∆VgB«"ÁF˜ì∑◊–¢gVÊ7Fñˆ‚6WE˜Ü˜WBó∞¢6ÜV∆¬Ê6∆74∆ó7BÁFˆvv∆RÇwvó&VB◊vF6Ç÷f∆ˆFñÊrr∆˜WBì∞¢w&óÊÜñFFV„“˜WC∞¢Çw˜ríÁFWáD6ˆÁFVÁC÷˜WCÚ~(ií&WGW&‚FÚ6ÜBs¢~(ir˜˜WBs∞¢Çw˜ríÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ˜WBíì∞¢ñbÜ˜WBó∞¢ñbáGóVˆb6ÜV∆¬Á6Ü˜u˜˜fW#””“vgVÊ7Fñˆ‚ró∞¢6ÜV∆¬Á6WDGG&ñ'WFRÇw˜˜fW"r¬v÷ÁV¬rì∞¢G'ó∑6ÜV∆¬Á6Ü˜u˜˜fW"Çì∑÷6F6á∑6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∑–¢–¢6∆◊˜Çì∞¢&WGW&„∞¢–¢ñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇw˜˜fW"ríó∞¢ñbá6ÜV∆¬Êó46ˆÊÊV7FVBbg6ÜV∆¬Ê÷F6ÜW2Çsß˜˜fW"÷˜V‚ríó6ÜV∆¬ÊÜñFU˜˜fW"Çì∞¢6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∞¢–¢G&s÷ÁV∆√∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤v∆VgBr¬wF˜r¬w&ñváBr¬v&˜GFˆ“u“ó6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÜ∂Wíì∞¢–¢w&óÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆S”Á∂ñbÇ6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrró«¬RÊó5&ñ÷'ó«∆RÊ'WGFˆ‚””ó&WGW&„∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂G&s◊∂ñC¶RÁˆñÁFW$ñB«É¶RÊ6∆ñVÁEÇ◊"Ê∆VgB«ì¶RÊ6∆ñVÁEí◊"ÁF˜”∂w&óÁ6WEˆñÁFW$6GW&RÜRÁˆñÁFW$ñBì∂RÁ&WfVÁDFVfV«BÇì∑“ì∞¢w&óÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&÷˜fRr∆S”Á∂ñbÜG&sÚÊñC””÷RÁˆñÁFW$ñBó∆6RÜRÊ6∆ñVÁEÇ÷G&rÁÇ∆RÊ6∆ñVÁEí÷G&rÁíì∑“ì∞¢f˜"Ü6ˆÁ7BWfVÁBˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ñw&óÊFDWfVÁD∆ó7FVÊW"ÜWfVÁB∆S”Á∂ñbÜG&sÚÊñC””÷RÁˆñÁFW$ñBñG&s÷ÁV∆√∑“ì∞¢w&óÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆S”Á∂6ˆÁ7BFV«F◊¥'&˜t∆VgC•≤”#√“ƒ'&˜u&ñváC•≥#√“ƒ'&˜uW•≥¬”#“ƒ'&˜tF˜v„•≥√#◊’∂RÊ∂Wï”∂ñbÇFV«Fó&WGW&„∂RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∑∆6Rá"Ê∆VgB∂FV«F≥“«"ÁF˜∂FV«F≥“ì∑“ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∑vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∑vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊˜ì∞¢gVÊ7Fñˆ‚6∆˜6RÇó∞¢6WE˜Üf«6Rì∞¢vVÊW&Fñˆ‚≤≥∞¢¶ˆñÊVC◊&VGì÷f«6S∞¢∆ˆFVDóFV”◊∆ñVDóFV”÷∆ñVE&Wfó6ñˆ„÷ÁV∆√∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤w˜r¬v6ˆÁG&ˆ«2r¬w&W7V÷Ru“óÜ∂WííÊÜñFFV„◊G'VS∞¢G'ó∑∆ñW#ÚÊFW7G&˜íÇì∑÷6F6á∑–¢∆ñW#÷ÁV∆√∞¢ÇwfñFVÚríÁ&W∆6T6Üñ∆G&V‚Çì∞¢–¢gVÊ7Fñˆ‚7F˜Çó∞¢6∆˜6T'&˜w6W"Çì∞¢6∆˜6RÇì∞¢6∆V$ñÁFW'f¬ÜñÁFW'f¬ì∞¢ñÁFW'f√÷ÁV∆√∞¢–¢∆WBfñWvW$6˜VÁEVÊFñÊs÷f«6S∞¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÖfñWvW$6˜VÁBÇó∞¢ñbáfñWvW$6˜VÁEVÊFñÊw«¬f∆ñBÇó«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rró&WGW&„∞¢fñWvW$6˜VÁEVÊFñÊs◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Ö˜fñWvW%ˆ6˜VÁBr«∑FñCßFá&VG“ì∞¢ñbÇf∆ñBÇíó&WGW&„∞¢fñWvW'2ÊÜñFFV„“W'&˜'«∆FF”÷ÁV∆√∞¢ñbÇfñWvW'2ÊÜñFFV‚ó∞¢6ˆÁ7B∆&V√÷FF≤rvF6ÜñÊrs∞¢ñbáfñWvW'2ÁFWáD6ˆÁFVÁB”÷∆&V¬ófñWvW'2ÁFWáD6ˆÁFVÁC÷∆&V√∞¢–¢÷6F6á∞¢ñbáf∆ñBÇíófñWvW'2ÊÜñFFV„◊G'VS∞¢÷fñÊ∆«ó∑fñWvW$6˜VÁEVÊFñÊs÷f«6S∑–¢–¢6ˆÁ7BfñWvW$6˜VÁEFñ÷W#◊6WDñÁFW'f¬á&Vg&W6ÖfñWvW$6˜VÁB√Sì∞¢fˆñB&Vg&W6ÖfñWvW$6˜VÁBÇì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&Vg&W6ÖfñWvW$6˜VÁBì∞¢∆WB7FófóGïVÊFñÊs÷f«6S∞¢6ˆÁ7B7FófóGïFñ÷W#◊6WDñÁFW'f¬Ü7ñÊ2Çì”Á∞¢ñbÜ7FófóGïVÊFñÊw«¬f∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rró&WGW&„∞¢6ˆÁ7B&˜fñFW#◊ñ˜WGV&Ufó6ñ&∆RÇíbf¶ˆñÊVBbg&VGíbg&˜sÚÁ∆ññÊrbg∆ñW#ÚÊvWE∆ñW%7FFRÇì”””¢Úwñ˜WGV&Rs¢ÇváóW&&V“ríÊÜñFFV‚bf'&˜w6W"Êó57G&V÷ñÊrÇìÚváóW&&V“s¶ÁV∆√∞¢ñbÇ&˜fñFW"ó&WGW&„∞¢7FófóGïVÊFñÊs◊G'VS∞¢G'ó∂vóB6"Á'2Çwvó&VE˜vF6Öˆ7FófóGír«∑FñCßFá&VB«&˜fñFW'“ì∑–¢6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÊFV'VrÇuvF6Ç'GíÖÜV'F&VBfñ∆VBr∆W'&˜"ì∑–¢fñÊ∆«ó∂7FófóGïVÊFñÊs÷f«6S∑–¢“√3ì∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáf∆ñBÇíó&WGW&„∞¢6∆V$ñÁFW'f¬áfñWvW$6˜VÁEFñ÷W"ì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&Vg&W6ÖfñWvW$6˜VÁBì∞¢6∆V$ñÁFW'f¬Ü7FófóGïFñ÷W"ì∞¢7F˜Çì∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊˜ì∞¢“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÜFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VR«7V'G&VSßG'VW“ì∞¢6ˆÁ7B7Fñˆ„÷f„”Ê7ñÊ2Çì”Á∑G'ó∂vóBf‚Çì∑÷6F6ÇÜW'&˜"ó∂ñbáf∆ñBÇíó7FGW2ÜW'&˜%FWáBÜW'&˜"íì∑◊”∞¢6ˆÁ7B'WGFˆ„“Ü∆&V¬∆ÜÊF∆W"ì”Á∞¢6ˆÁ7BÊˆFS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢ÊˆFRÁGóS“v'WGFˆ‚s∞¢ÊˆFRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢ÊˆFRÁFWáD6ˆÁFVÁC÷∆&V√∞¢ÊˆFRÊˆÊ6∆ñ6≥÷7Fñˆ‚ÜÜÊF∆W"ì∞¢&WGW&‚ÊˆFS∞¢”∞¢gVÊ7Fñˆ‚fñFVıFóF∆RÜñBó∞¢ñbÇFóF∆W2ÊÜ2ÜñBíó∞¢6ˆÁ7BW&√“váGG3¢ÚˆÊˆV÷&VBÊ6ˆ“ˆV÷&VC˜W&√“r∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÇváGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“˜vF6É˜c“r∂ñBì∞¢FóF∆W2Á6WBÜñB∆fWF6ÇáW&¬«∑6ñvÊ√§&˜'E6ñvÊ¬ÁFñ÷V˜WCÚ‚É3Sí«&VfW'&W%ˆ∆ñ7ì¢vÊÚ◊&VfW'&W"w“ê¢ÁFÜV‚á&W7ˆÁ6S”Á&W7ˆÁ6RÊˆ≥˜&W7ˆÁ6RÊß6ˆ‚Çì¶ÁV∆¬ê¢ÁFÜV‚ÜFF”ÁGóVˆbFFÚÁFóF∆S””“w7G&ñÊrsˆFFÁFóF∆RÁ6∆ñ6RÉ√3ì¶ÁV∆¬ê¢Ê6F6ÇÇÇì”ÊÁV∆¬íì∞¢–¢&WGW&‚FóF∆W2ÊvWBÜñBì∞¢–¢gVÊ7Fñˆ‚&VÊFW"Çó∞¢Çw6Ü&RríÊÜñFFV„“&˜sÚÁfñFVıˆñC∞¢6ˆÁ7B˜&ñvñÊ√◊&˜sÚÊÜ˜7EˆñC””◊W6W"∆˜W&F˜#÷6‰6ˆÁG&ˆ¬Çì∞¢7FGW2á&˜sÚá&˜rÁfñFVıˆñCÚuvF6Ç'Gífñ∆&∆Rs¢uVWVRfñÊó6ÜVB‚FB˜"6V∆V7BfñFVÚFÚ6ˆÁFñÁVR‚rì¢tÊÚ7FófRvF6Ç'Gírì∞¢ÇwVWVRríÊÜñFFV„“&˜s∞¢Çv÷ÊvRríÊÜñFFV„“˜&ñvñÊ√∞¢ÇvFBríÊFó6&∆VC“&˜s∞¢Çw7F'BríÊFó6&∆VC“&˜rbb˜W&F˜#∞¢Çw7F'BríÁFWáD6ˆÁFVÁC◊&˜sÚu&W∆6RfñFVÚs¢u7F'B'Gís∞¢Çv¶ˆñ‚ríÊFó6&∆VC“&˜sÚÁfñFVıˆñC∞¢Çw˜ríÊÜñFFV„“&˜sÚÁfñFVıˆñBbb¶ˆñÊVC∞¢ÇvVÊBríÊÜñFFV„“˜&ñvñÊ√∞¢Çv6ˆÁG&ˆ«2ríÊÜñFFV„“Ü¶ˆñÊVBbf˜W&F˜"ì∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤w∆ír¬wW6Rr¬w6VV≤r¬w6∂ór¬w6V6ˆÊG2u“óÜ∂WííÊFó6&∆VC“&˜sÚÁfñFVıˆñG«¬&VGì∞¢6ˆÁ7B÷V÷&W'3◊&˜sÚÊ÷V÷&W'7«≈µ”∞¢6ˆÁ7B÷V÷&W$∂Wì‘•4Ù‚Á7G&ñÊvñgíÖ∂˜&ñvñÊ¬«&˜sÚÊÜ˜7EˆñB«&˜sÚÊ6ˆÜ˜7G2∆÷V÷&W'5“ì∞¢ñbÜ÷V÷&W$∂Wí”◊&VÊFW&VD÷V÷&W'2ó∞¢&VÊFW&VD÷V÷&W'3÷÷V÷&W$∂Wì∞¢Çv÷V÷&W'2ríÁ&W∆6T6Üñ∆G&V‚Çì∞¢Çw&ˆ∆W2ríÁ&W∆6T6Üñ∆G&V‚Çì∞¢f˜"Ü6ˆÁ7B÷V÷&W"ˆb÷V÷&W'2ó∞¢6ˆÁ7BÜ˜7C÷÷V÷&W"ÊñC””◊&˜rÊÜ˜7EˆñB∆6ˆÜ˜7C◊&˜rÊ6ˆÜ˜7G2ÊñÊ6«VFW2Ü÷V÷&W"ÊñBì∞¢ñbÜÜ˜7G«∆6ˆÜ˜7Bó∞¢6ˆÁ7B&FvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢&FvRÊ6∆74Ê÷S“v÷WFs∞¢&FvRÁFWáD6ˆÁFVÁC÷÷V÷&W"ÊÊ÷R≤r+rr≤ÜÜ˜7CÚtÜ˜7Bs¢t6Ú÷Ü˜7Brì∞¢Çw&ˆ∆W2ríÊVÊBÜ&FvR∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇrríì∞¢–¢ñbÇ˜&ñvñÊ««∆Ü˜7Bñ6ˆÁFñÁVS∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∞¢VÁG'íÊVÊBÜFˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÜ÷V÷&W"ÊÊ÷R≤rrí¿¢'WGFˆ‚Ü6ˆÜ˜7CÚu&V÷˜fR6Ú÷Ü˜7Bs¢t÷∂R6Ú÷Ü˜7Br¬Çì”Ê6ˆ÷÷ÊBÜ6ˆÜ˜7CÚw&Wfˆ∂Rs¢vˆñÁBr«∂óFV”¶÷V÷&W"ÊñG“ííì∞¢Çv÷V÷&W'2ríÊVÊBÜVÁG'íì∞¢–¢ñbÜ˜&ñvñÊ¬bbÇv÷V÷&W'2ríÊ6Üñ∆G&V‚Ê∆VÊwFÇóÇv÷V÷&W'2ríÁFWáD6ˆÁFVÁC“tÊÚ˜FÜW"V∆ñvñ&∆R6ÜB÷V÷&W'2‚s∞¢–†¢6ˆÁ7BVWVS◊&˜sÚÁVWVW«≈µ”∞¢6ˆÁ7BVWVT∂Wì‘•4Ù‚Á7G&ñÊvñgíÖ∂˜W&F˜"«&˜sÚÊ7W'&VÁEˆóFV“«VWVU“ì∞¢ñbáVWVT∂Wì””◊&VÊFW&VEVWVRó&WGW&„∞¢&VÊFW&VEVWVS◊VWVT∂Wì∞¢Çv∆ó7BríÁ&W∆6T6Üñ∆G&V‚Çì∞¢VWVRÊf˜$V6ÇÇÜóFV“∆ñÊFWÇì”Á∞¢6ˆÁ7B7FófS÷óFV“ÊñC””◊&˜rÊ7W'&VÁEˆóFV”∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆írì∞¢VÁG'íÁ7Gñ∆RÊ÷&vñ‰&∆ˆ6≥“r„G&V“s∞¢6ˆÁ7BFóF∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∞¢FóF∆RÁ7Gñ∆RÊ˜fW&f∆˜uw&“vÁóvÜW&Rs∞¢FóF∆RÁFWáD6ˆÁFVÁC÷óFV“ÁFóF∆W«¬uñ˜UGV&RfñFVÚ+rr∂óFV“ÁfñFVıˆñC∞¢ñbÇóFV“ÁFóF∆RófˆñBfñFVıFóF∆RÜóFV“ÁfñFVıˆñBíÁFÜV‚áf«VS”Á∂ñbáf«VRóFóF∆RÁFWáD6ˆÁFVÁC◊f«VS∑“ì∞¢6ˆÁ7BFáV÷&Êñ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñ÷rrì∞¢FáV÷&Êñ¬Á7&3“váGG3¢ÚˆíÁóFñ÷rÊ6ˆ“˜fíÚr∂óFV“ÁfñFVıˆñB≤rˆFVfV«BÊßrs∞¢FáV÷&Êñ¬Ê«C“rs∞¢FáV÷&Êñ¬Ê∆ˆFñÊs“v∆ßís∞¢FáV÷&Êñ¬ÁvñGFÉ”Sc∞¢FáV÷&Êñ¬Á7Gñ∆RÊ775FWáC“wfW'Fñ6¬÷∆ñv„¶÷ñFF∆S∂÷&vñ‚÷ñÊ∆ñÊR÷VÊC¢„W&V”∂÷Ç◊vñGFÉ£#RRs∞¢6ˆÁ7B6V∆V7Fñˆ„÷˜W&F˜#ˆ'WGFˆ‚Çrr¬Çì”Ê6ˆ÷÷ÊBÇw6V∆V7Br«∂óFV”¶óFV“ÊñG“«G'VRíì¶Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∞¢6V∆V7Fñˆ‚Á7Gñ∆RÊ775FWáC“v÷Ç◊vñGFÉ£S∑vÜóFR◊76S¶Ê˜&÷√∑FWáB÷∆ñv„ß7F'Bs∞¢6V∆V7Fñˆ‚ÊVÊBáFáV÷&Êñ¬«FóF∆Rì∞¢VÁG'íÊVÊBá6V∆V7Fñˆ‚ì∞¢ñbÜ7FófRó∞¢6ˆÁ7B&FvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢&FvRÊ6∆74Ê÷S“v÷WFs∞¢&FvRÁFWáD6ˆÁFVÁC“r+r7W'&VÁBfñFVÚs∞¢VÁG'íÊVÊBÜ&FvRì∞¢–¢ñbÜ˜W&F˜"ó∞¢ñbÇ7FófRbfñÊFWÉ‚á&˜rÊ7W'&VÁEˆóFV”Û£íñVÁG'íÊVÊBÜ'WGFˆ‚Çt÷˜fRWr¬Çì”Ê6ˆ÷÷ÊBÇw&V˜&FW"r«∂óFV”¶óFV“ÊñB∆Fó&V7Fñˆ„¢”“ííì∞¢ñbÇ7FófRbfñÊFWÉ«VWVRÊ∆VÊwFÇ”ñVÁG'íÊVÊBÜ'WGFˆ‚Çt÷˜fRF˜v‚r¬Çì”Ê6ˆ÷÷ÊBÇw&V˜&FW"r«∂óFV”¶óFV“ÊñB∆Fó&V7Fñˆ„£“ííì∞¢VÁG'íÊVÊBÜ'WGFˆ‚Çu&V÷˜fRr¬Çì”Ê6ˆ÷÷ÊBÇw&V÷˜fRr«∂óFV”¶óFV“ÊñG“ííì∞¢–¢Çv∆ó7BríÊVÊBÜVÁG'íì∞¢“ì∞¢ÇvV◊GíríÊÜñFFV„◊VWVRÊ∆VÊwFÉ„∞¢–¢gVÊ7Fñˆ‚˜6óFñˆ‚á6Ê6Ü˜Bó∞¢6ˆÁ7BV∆6VC◊6Ê6Ü˜BÁ∆ññÊsÙ÷FÇÊ÷ÇÉ¬áW&f˜&÷Ê6RÊÊ˜rÇí◊6Ê6Ü˜BÁ∆ñ&6¥Ê6Ü˜"íÛì£∞¢6ˆÁ7BGW&Fñˆ„◊&VGì˜∆ñW"ÊvWDGW&Fñˆ‚Çì£∞¢&WGW&‚÷FÇÊ÷ñ‚ÜGW&FñˆÁ«√ÉcCƒÁV÷&W"á6Ê6Ü˜BÁ˜6óFñˆÂ˜6V6ˆÊG2í∂V∆6VBì∞¢–¢gVÊ7Fñˆ‚7ñÊ6á&ˆÊó¶RÇó∞¢ñbÇ&VGó«¬¶ˆñÊVG«¬&˜ró&WGW&„∞¢ñbÇ&˜rÁfñFVıˆñBó∞¢ñbÜ∆ˆFVDóFV“ó∆ñW"Á7F˜fñFVÚÇì∞¢∆ˆFVDóFV”◊∆ñVDóFV”÷∆ñVE&Wfó6ñˆ„÷ÁV∆√∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢&WGW&„∞¢–¢6ˆÁ7BF&vWC◊˜6óFñˆ‚á&˜rì∞¢ñbÜ∆ˆFVDóFV“”◊&˜rÊ7W'&VÁEˆóFV“ó∞¢∆ˆFVDóFV”◊&˜rÊ7W'&VÁEˆóFV”∞¢∆ñVDóFV”÷ÁV∆√∞¢∆ñVE&Wfó6ñˆ„◊&˜rÁ&Wfó6ñˆ„∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢6ˆÁ7B÷VFñ◊∑fñFVÙñCß&˜rÁfñFVıˆñB«7F'E6V6ˆÊG3§ÁV÷&W"á&˜rÁ˜6óFñˆÂ˜6V6ˆÊG2í≤á&˜rÁ∆ññÊsÙ÷FÇÊ÷ÇÉ¬áW&f˜&÷Ê6RÊÊ˜rÇí◊&˜rÁ∆ñ&6¥Ê6Ü˜"íÛì£ó”∞¢ñbá&˜rÁ∆ññÊró∆ñW"Ê∆ˆEfñFVÙ'îñBÜ÷VFñì∞¢V«6R∆ñW"Ê7VUfñFVÙ'îñBÜ÷VFñì∞¢&WGW&„∞¢–¢6ˆÁ7B7FFT6ˆFS◊∆ñW"ÊvWE∆ñW%7FFRÇì∞¢ñbÜ∆ñVE&Wfó6ñˆ‚”◊&˜rÁ&Wfó6ñˆ‚ó∞¢∆ñVE&Wfó6ñˆ„◊&˜rÁ&Wfó6ñˆ„∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢ñbÇ&˜rÁ∆ññÊró∞¢∆ñW"ÁW6UfñFVÚÇì∞¢ñbÑ÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì‚„3Ró∆ñW"Á6VVµFÚáF&vWB«G'VRì∞¢÷V«6W∞¢ñbÑ÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì‚„3Ró∆ñW"Á6VVµFÚáF&vWB«G'VRì∞¢ñbá7FFT6ˆFR””ó∆ñW"Á∆ïfñFVÚÇì∞¢–¢÷V«6Rñbá&˜rÁ∆ññÊrbg7FFT6ˆFS”””bd÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì„"„Ró∞¢∆ñW"Á6VVµFÚáF&vWB«G'VRì∞¢–¢–¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbá&VFñÊró&WGW&‚&VFñÊs∞¢&VFñÊs“Ü7ñÊ2Çì”Á∞¢6ˆÁ7B&Vf˜&S◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Ö˜6Ê6Ü˜Br«∑FñCßFá&VG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢&˜s÷FF∞¢ñbá&˜ró∞¢6ˆÁ7B&V6VófVC◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7BvS‘÷FÇÊ÷ÇÉƒFFRÁ'6Rá&˜rÁ6W'fW%˜Fñ÷Rí‘FFRÁ'6Rá&˜rÁWFFVEˆBíì∞¢&˜rÁ∆ñ&6¥Ê6Ü˜#◊&V6VófVB÷vR“á&V6VófVB÷&Vf˜&RíÛ#∞¢÷V«6RñbÜ¶ˆñÊVBñ6∆˜6RÇì∞¢7ñÊ6á&ˆÊó¶RÇì∞¢&VÊFW"Çì∞¢ñbá&VGíbf6‰6ˆÁG&ˆ¬Çíbg&˜sÚÁ∆ññÊrbg∆ñW"ÊvWE∆ñW%7FFRÇì”””ófˆñBGfÊ6RÇì∞¢“íÇì∞¢G'ó∂vóB&VFñÊs∑÷fñÊ∆«ó∑&VFñÊs÷ÁV∆√∑–¢–¢7ñÊ2gVÊ7Fñˆ‚6ˆ÷÷ÊBÜ˜W&Fñˆ‚∆&w3◊∑“∆¶ˆñ‰gFW#÷f«6Ró∞¢ñbÜ'W7ó«¬f∆ñBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Öˆ6ˆ÷÷ÊBr«∑FñCßFá&VB∆˜W&Fñˆ‚∆WáV7FVCß&˜sÚÁ&Wfó6ñˆÁ«∆ÁV∆¬¬‚‚Ê&w7“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá&VFñÊrñvóB&VFñÊrÊ6F6ÇÇÇì”Á∑“ì∞¢vóB&Vg&W6ÇÇì∞¢ñbÇFFó∞¢7FGW2ÇuFÜR'Gí6ÜÊvVB‚G'ívñ‚vóFÇFÜRWFFVBVWVR‚rì∞¢&WGW&„∞¢–¢ñbÜ¶ˆñ‰gFW"ñvóB¶ˆñ‚Çì∞¢&WGW&‚G'VS∞¢÷fñÊ∆«ó∂'W7ì÷f«6S∑–¢–¢6ˆÁ7BGfÊ6S÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbÇ6‰6ˆÁG&ˆ¬Çó«¬&VGó«¬&˜sÚÁ∆ññÊw«∆∆ˆFVDóFV“”◊&˜rÊ7W'&VÁEˆóFV◊««∆ñVDóFV“”÷∆ˆFVDóFV◊«¿¢∆ñW"ÊvWE∆ñW%7FFRÇí””««∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñB”◊&˜rÁfñFVıˆñBó&WGW&„∞¢vóB6ˆ÷÷ÊBÇvGfÊ6Rrì∞¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚¶ˆñ‚Çó∞¢ñbÇ&˜sÚÁfñFVıˆñG«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbÜ¶ˆñÊVBó∞¢ñbá&VGíbg&˜rÁ∆ññÊró∑∆ñW"Á6VVµFÚá˜6óFñˆ‚á&˜rí«G'VRì∑∆ñW"Á∆ïfñFVÚÇì∑–¢&WGW&„∞¢–¢¶ˆñÊVC◊G'VS∞¢6ˆÁ7BFˆ∂V„“≤∂vVÊW&Fñˆ„∞¢G'ó∞¢6ˆÁ7BïC÷vóBvó&VEïDíÇì∞¢ñbÇf∆ñBÇó«¬¶ˆñÊVG««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢6ˆÁ7BF&vWC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢ÇwfñFVÚríÊVÊBáF&vWBì∞¢∆ñW#÷ÊWrïBÂ∆ñW"áF&vWB«∑vñGFÉ¢sRr∆ÜVñváC£#C«∆ñW%f'3ß∂˜&ñvñ„¶∆ˆ6Fñˆ‚Ê˜&ñvñ‚«∆ó6ñÊ∆ñÊS£∆6ˆÁG&ˆ«3£∆Fó6&∆V∂#£“∆WfVÁG3ß∞¢ˆÂ&VGì¢Çì”Á∞¢ñbÇf∆ñBÇó««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢&VGì◊G'VS∞¢«ïvF6ÑVFñÚÇì∞¢Çw˜ríÊÜñFFV„÷f«6S∞¢7ñÊ6á&ˆÊó¶RÇì∞¢&VÊFW"Çì∞¢“¿¢ˆÂ7FFT6ÜÊvS¶WfVÁC”Á∞¢ñbÇf∆ñBÇó«¬&VGó««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢ñbÜWfVÁBÊFF”””ófˆñBGfÊ6RÇì∞¢ñbÜWfVÁBÊFF”””ó∞¢ñbá&˜sÚÁ∆ññÊrbg∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊&˜rÁfñFVıˆñBó∆ñVDóFV”÷∆ˆFVDóFV”∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢ñbÇ&˜sÚÁ∆ññÊró∆ñW"ÁW6UfñFVÚÇì∞¢–¢ñbÜWfVÁBÊFF”””"bg&˜sÚÁ∆ññÊróÇw&W7V÷RríÊÜñFFV„÷f«6S∞¢“¿¢ˆ‰WF˜∆î&∆ˆ6∂VC¢Çì”Á∞¢ñbáf∆ñBÇíbgFˆ∂V„””÷vVÊW&Fñˆ‚bg&˜sÚÁ∆ññÊróÇw&W7V÷RríÊÜñFFV„÷f«6S∞¢“¿¢ˆ‰W'&˜#¢Çì”Á∞¢ñbáf∆ñBÇíbgFˆ∂V„””÷vVÊW&Fñˆ‚ó7FGW2ÇufñFVÚVÊfñ∆&∆Rf˜"V÷&VFFVB∆ñ&6≤‚6Üˆ˜6RÊ˜FÜW"fñFVÚ˜"6∂óóB‚rì∞¢–¢◊“ì∞¢÷6F6ÇÜW'&˜"ó∂ñbáFˆ∂V„””÷vVÊW&Fñˆ‚ñ6∆˜6RÇì∑Fá&˜rW'&˜#∑–¢–¢6ˆÁ7Bˆ∆√÷7Fñˆ‚á&Vg&W6Çì∞¢gVÊ7Fñˆ‚7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«∆ñÁFW'f¬”÷ÁV∆¬ó&WGW&„∞¢ñÁFW'f√◊6WDñÁFW'f¬áˆ∆¬√#ì∞¢&WGW&‚&Vg&W6ÇÇì∞¢–¢gVÊ7Fñˆ‚6V∆V7E6˜W&6Rá6˜W&6Ró∞¢6ˆÁ7Bñ˜WGV&S◊6˜W&6S””“wñ˜WGV&Rs∞¢ñbáÇwñ˜WGV&RríÊÜñFFV„””“ñ˜WGV&Ró&WGW&„∞¢7F˜Çì∞¢Çwñ˜WGV&RríÊÜñFFV„“ñ˜WGV&S∞¢ÇváóW&&V“ríÊÜñFFV„◊ñ˜WGV&S∞¢&V÷V÷&W%vF6Ö'GíÇì∞¢f˜"Ü6ˆÁ7BÊ÷Rˆb≤váóW&&V“r¬wñ˜WGV&Ru“ó∞¢6ˆÁ7B'WGFˆ„◊Çw6˜W&6R“r∂Ê÷Rí«6V∆V7FVC◊6˜W&6S””÷Ê÷S∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrá6V∆V7FVBíì∞¢'WGFˆ‚Ê6∆74Ê÷S◊6V∆V7FVCÚw&ñ÷'ís¢vvÜ˜7Bs∞¢–¢&WGW&‚7F'Eñ˜UGV&Uˆ∆∆ñÊrÇì∞¢–¢BÇv6ÜD∆ˆrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7Fñˆ‚Ü7ñÊ2WfVÁC”Á∞¢6ˆÁ7BñÁfóFS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷¶ˆñ‚◊vF6Ö“rì∞¢ñbÇñÁfóFW«¬f∆ñBÇíó&WGW&„∞¢6WEvF6Ö'Gî˜V‚áG'VRì∞¢ñbÜñÁfóFRÊFF6WBÁvó&VD¶ˆñÂvF6É””“váóW&&V“ró∞¢6V∆V7E6˜W&6RÇváóW&&V“rì∞¢Çv'&˜w6W"◊7FGW2ríÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∞¢vóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&„∞¢–¢vóBá6V∆V7E6˜W&6RÇwñ˜WGV&Rró««7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó««&Vg&W6ÇÇíì∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢Çw7FGW2ríÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∞¢ñbÇ&˜sÚÁfñFVıˆñBó∑7FGW2ÇuFÜW&Ró2ÊÚ7FófRvF6Ç'Gíñ‚FÜó26ÜB‚rì∑&WGW&„∑–¢vóB¶ˆñ‚Çì∞¢“íì∞¢Çw6Ü&RríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«¬&˜sÚÁfñFVıˆñBó&WGW&„∞¢vóB6VÊD6ÜD&ˆGíÖtï$TEıîıUET$Uı%EïÙîÂdïDR«Çw6Ü&Rrí¬Çì”ÁFˆ7BÇuvF6Ç'GíñÁfóFFñˆ‚˜7FVBñ‚6ÜB‚ríì∞¢“ì∞¢Çw6˜W&6R÷áóW&&V“ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á6V∆V7E6˜W&6RÇváóW&&V“ríì∞¢Çw6˜W&6R◊ñ˜WGV&RríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á6V∆V7E6˜W&6RÇwñ˜WGV&Rríì∞¢Çv˜V‚ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á∞¢6WEvF6Ö'Gî˜V‚áÇwÊV¬ríÊÜñFFV‚ì∞¢ñbÇÇwÊV¬ríÊÜñFFV‚ó&WGW&‚7F'Eñ˜UGV&Uˆ∆∆ñÊrÇì∞¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚7V&÷óBÜ˜W&Fñˆ‚ó∞¢6ˆÁ7BñC◊vó&VEñ˜UGV&TñBáÇwW&¬ríÁf«VRì∞¢ñbÇñBó∑7FGW2ÇtVÁFW"f∆ñBñ˜UGV&R∆ñÊ≤‚rì∑&WGW&„∑–¢6ˆÁ7B∆&V√÷vóBfñFVıFóF∆RÜñBì∞¢ñbÜvóB6ˆ÷÷ÊBÜ˜W&Fñˆ‚«∂÷VFñ¶ñB∆∆&V«“∆˜W&Fñˆ‚”“vFBríóÇwW&¬ríÁf«VS“rs∞¢–¢Çw7F'BríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á7V&÷óBá&˜sÚw&W∆6Rs¢w7F'Bríì∞¢ÇvFBríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á7V&÷óBÇvFBríì∞¢Çw˜ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢6ˆÁ7B˜VÊñÊs“6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrrì∞¢6WE˜Ü˜VÊñÊrì∞¢ñbÜ˜VÊñÊrbb¶ˆñÊVBñvóB¶ˆñ‚Çì∞¢“ì∞¢Çv¶ˆñ‚ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü¶ˆñ‚ì∞¢Çw&W7V÷RríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü¶ˆñ‚ì∞¢Çw∆íríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á∞¢6ˆÁ7BE˜6V6ˆÊG3◊∆ñW"ÊvWD7W'&VÁEFñ÷RÇì∞¢ñbá&˜rÁ∆ññÊró∆ñW"Á∆ïfñFVÚÇì∞¢&WGW&‚6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ìßG'VR∆E˜6V6ˆÊG7“ì∞¢“ì∞¢ÇwW6RríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ì¶f«6R∆E˜6V6ˆÊG3ß∆ñW"ÊvWD7W'&VÁEFñ÷RÇó“íì∞¢Çw6VV≤ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ìß&˜rÁ∆ññÊr∆E˜6V6ˆÊG3§÷FÇÊ÷ñ‚á∆ñW"ÊvWDGW&Fñˆ‚Çó«√ÉcCƒ÷FÇÊ÷ÇÉƒÁV÷&W"áÇw6V6ˆÊG2ríÁf«VRííó“íì∞¢Çw6∂óríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇvGfÊ6Rríì∞¢ÇvVÊBríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇvVÊBríì∞¢Çv∆VfRríÊˆÊ6∆ñ6≥“Çì”Á6WEvF6Ö'Gî˜V‚Üf«6Rì∞†¢6ˆÁ7B&W7F˜&UvF6Ö'Gì÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢∆WB6˜W&6S∞¢G'ó∑6˜W&6S◊6W76ñˆÂ7F˜&vRÊvWDóFV“á&W7F˜&T∂Wíì∑÷6F6á∑&WGW&„∑–¢ñbÇf∆ñBÇó«¬á6˜W&6R”“wñ˜WGV&Rrbg6˜W&6R”“váóW&&V“ríó&WGW&„∞¢6WEvF6Ö'Gî˜V‚áG'VRì∞¢ñbá6˜W&6S””“váóW&&V“ró∞¢6V∆V7E6˜W&6Rá6˜W&6Rì∞¢vóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&„∞¢–¢vóB7F'Eñ˜UGV&Uˆ∆∆ñÊrÇì∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíbg&˜sÚÁfñFVıˆñBñvóB¶ˆñ‚Çì∞¢“ì∞¢fˆñB&W7F˜&UvF6Ö'GíÇì∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VDáóW&&V“á«Fá&VB«f∆ñBó∞¢6ˆÁ7BFWFñ«3◊ÇváóW&&V“rí«7F'C◊Çv'&˜w6W"◊7F'Brí∆¶ˆñ„◊Çv'&˜w6W"÷¶ˆñ‚rì∞¢6ˆÁ7B7FGW3◊Çv'&˜w6W"◊7FGW2rí«∆ñW#◊Çv'&˜w6W"◊∆ñW"rì∞¢6ˆÁ7B6óFS◊Çv'&˜w6W"◊6óFRrí«fñWs◊Çv'&˜w6W"◊fñWrrì∞¢6ˆÁ7B˜˜WC◊Çv'&˜w6W"◊˜˜WBrí«¶ˆˆ”◊Çv'&˜w6W"◊¶ˆˆ“rí«6ó¶S◊Çv'&˜w6W"◊6ó¶Rrì∞¢6ˆÁ7BÊV√÷FWFñ«2Ê6∆˜6W7BÇr7vó&VEvF6Ö'Gírí∆6ÜC◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrì∞¢6ˆÁ7B6ÜV∆√◊Çv'&˜w6W"◊6ÜV∆¬rí∆w&ó◊Çv'&˜w6W"÷G&rrí«vñÊF˜t'WGFˆ„◊Çv'&˜w6W"◊vñÊF˜rrì∞¢6ˆÁ7BfñWw˜'C◊vñÊF˜rÁfó7V≈fñWw˜'C∞¢∆WBG&s÷ÁV∆¬«˜6óFñˆ„÷ÁV∆√∞¢gVÊ7Fñˆ‚∆6RáÇ«íó∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B∆VgC◊fñWw˜'CÚÊˆfg6WD∆VgCÛÛ«F˜◊fñWw˜'CÚÊˆfg6WEF˜ÛÛ∞¢6ˆÁ7B&ñváC÷∆VgB≤áfñWw˜'CÚÁvñGFÉÛˆñÊÊW%vñGFÇì∞¢6ˆÁ7B&˜GFˆ”◊F˜≤áfñWw˜'CÚÊÜVñváCÛˆñÊÊW$ÜVñváBì∞¢6ˆÁ7B6ˆ◊˜6W#÷6ÜBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷6ˆ◊˜6W"rìÚÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7Bfñ∆&∆T&˜GFˆ”÷6ˆ◊˜6W"bf6ˆ◊˜6W"ÁF˜ÁF˜∑&V7BÊÜVñváB≥bbf6ˆ◊˜6W"ÁF˜∆&˜GFˆ”ˆ6ˆ◊˜6W"ÁF˜¶&˜GFˆ”∞¢6ÜV∆¬Á7Gñ∆RÊ∆VgC‘÷FÇÊ÷ÇÜ∆VgB≥Çƒ÷FÇÊ÷ñ‚áÇ«&ñváB◊&V7BÁvñGFÇ”Çíí≤wÇs∞¢6ÜV∆¬Á7Gñ∆RÁF˜‘÷FÇÊ÷ÇáF˜≥Çƒ÷FÇÊ÷ñ‚áí∆fñ∆&∆T&˜GFˆ“◊&V7BÊÜVñváB”Çíí≤wÇs∞¢–¢gVÊ7Fñˆ‚6∆◊∆ñW"Çó∞¢ñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇvFF÷f∆ˆFñÊrríó∆6Rá˜6óFñˆ„ÚÁÉÛÙñÊfñÊóGí«˜6óFñˆ„ÚÁìÛÙñÊfñÊóGíì∞¢–¢gVÊ7Fñˆ‚6WD6ˆ◊7BÜ6ˆ◊7Bó∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷'&˜w6W"÷6ˆ◊7Br∆6ˆ◊7Bì∞¢6ÜV∆¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷f∆ˆFñÊrr∆6ˆ◊7Bì∞¢w&óÊÜñFFV„“6ˆ◊7C∞¢6ó¶RÁFWáD6ˆÁFVÁC÷6ˆ◊7CÚtWáÊB∆ñW"s¢u˜˜WBs∞¢6ó¶RÁ6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇ6ˆ◊7Bíì∞¢ñbÜ6ˆ◊7BbgGóVˆb6ÜV∆¬Á6Ü˜u˜˜fW#””“vgVÊ7Fñˆ‚ró∞¢6ÜV∆¬Á6WDGG&ñ'WFRÇw˜˜fW"r¬v÷ÁV¬rì∞¢G'ó∑6ÜV∆¬Á6Ü˜u˜˜fW"Çì∑÷6F6á∑6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∑–¢÷V«6Rñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇw˜˜fW"ríó∞¢ñbá6ÜV∆¬Ê÷F6ÜW2Çsß˜˜fW"÷˜V‚ríó6ÜV∆¬ÊÜñFU˜˜fW"Çì∞¢6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∞¢–¢ñbÇ6ˆ◊7Bó∞¢G&s÷ÁV∆√∞¢˜6óFñˆ„÷ÁV∆√∞¢6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇv∆VgBrì∞¢6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇwF˜rì∞¢ñbÇ6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ˆ÷◊VÊóGí÷6ÜB◊vñÊF˜rríñ6ÜBÊ6∆74∆ó7BÁ&V÷˜fRÇv6ÜB÷∂Wñ&ˆ&B÷˜V‚rì∞¢–¢WFFT6ÜD∂Wñ&ˆ&BÇì∞¢6∆◊∆ñW"Çì∞¢–¢6ó¶RÊˆÊ6∆ñ6≥“Çì”Á∞¢6WD6ˆ◊7BÇ6ÜV∆¬ÊÜ4GG&ñ'WFRÇvFF÷f∆ˆFñÊrríì∞¢6ó¶RÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢”∞¢w&óÊˆÁˆñÁFW&F˜v„÷WfVÁC”Á∞¢ñbÇWfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢G&s◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ◊&V7BÊ∆VgB«ì¶WfVÁBÊ6∆ñVÁEí◊&V7BÁF˜”∞¢w&óÁ6WEˆñÁFW$6GW&RÜWfVÁBÁˆñÁFW$ñBì∞¢”∞¢w&óÊˆÁˆñÁFW&÷˜fS÷WfVÁC”Á∞¢ñbÜG&sÚÊñB”÷WfVÁBÁˆñÁFW$ñBó&WGW&„∞¢˜6óFñˆ„◊∑É¶WfVÁBÊ6∆ñVÁEÇ÷G&rÁÇ«ì¶WfVÁBÊ6∆ñVÁEí÷G&rÁó”∞¢6∆◊∆ñW"Çì∞¢”∞¢f˜"Ü6ˆÁ7BGóRˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ó∞¢w&óÊFDWfVÁD∆ó7FVÊW"áGóR∆WfVÁC”Á∂ñbÜG&sÚÊñC””÷WfVÁBÁˆñÁFW$ñBñG&s÷ÁV∆√∑“ì∞¢–¢w&óÊˆÊ∂WñF˜v„÷WfVÁC”Á∞¢6ˆÁ7BFV«F◊¥'&˜t∆VgC•≤”#√“ƒ'&˜u&ñváC•≥#√“ƒ'&˜uW•≥¬”#“ƒ'&˜tF˜v„•≥√#◊’∂WfVÁBÊ∂Wï”∞¢ñbÇFV«Fó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢˜6óFñˆ„◊∑Éß&V7BÊ∆VgB∂FV«F≥“«ìß&V7BÁF˜∂FV«F≥◊”∞¢6∆◊∆ñW"Çì∞¢”∞¢6ˆÁ7BfñWw˜'DWfVÁG3÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∞¢6ˆÁ7BfñWw˜'D˜FñˆÁ3◊∑6ñvÊ√ßfñWw˜'DWfVÁG2Á6ñvÊ«”∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢gVÊ7Fñˆ‚«ï¶ˆˆ“Çó∞¢6ˆÁ7B7W&f6S◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C∞¢ñbá7W&f6Ró7W&f6RÁ7Gñ∆RÁG&Á6f˜&”“w66∆RÇr∑¶ˆˆ“Áf«VR≤rís∞¢–¢¶ˆˆ“ÊˆÊ6ÜÊvS÷«ï¶ˆˆ”∞¢∆WBñÊ6É÷ÁV∆√∞¢gVÊ7Fñˆ‚ñÊ6ÑFó7FÊ6RáF˜V6ÜW2ó∞¢&WGW&‚÷FÇÊáó˜BáF˜V6ÜW5≥“Ê6∆ñVÁEÇ◊F˜V6ÜW5≥“Ê6∆ñVÁEÇ«F˜V6ÜW5≥“Ê6∆ñVÁEí◊F˜V6ÜW5≥“Ê6∆ñVÁEíì∞¢–¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6á7F'Br∆WfVÁC”Á∞¢ñbÜWfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””'«¬∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆Bó∑ñÊ6É÷ÁV∆√∑&WGW&„∑–¢6ˆÁ7BFó7FÊ6S◊ñÊ6ÑFó7FÊ6RÜWfVÁBÁF˜V6ÜW2ì∞¢ñbÇFó7FÊ6Ró&WGW&„∞¢ñÊ6É◊∂Fó7FÊ6R«66∆S§ÁV÷&W"á¶ˆˆ“Áf«VRó”∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢WfVÁBÁ7F˜&˜vFñˆ‚Çì∞¢“«∂6GW&SßG'VR«76ófS¶f«6W“ì∞¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü÷˜fRr∆WfVÁC”Á∞¢ñbÇñÊ6á«∆WfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””"ó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢WfVÁBÁ7F˜&˜vFñˆ‚Çì∞¢6ˆÁ7B66∆S◊ñÊ6ÇÁ66∆RßñÊ6ÑFó7FÊ6RÜWfVÁBÁF˜V6ÜW2í˜ñÊ6ÇÊFó7FÊ6S∞¢¶ˆˆ“Áf«VS’7G&ñÊrÑ÷FÇÊ÷ñ‚É"ƒ÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBá66∆R£BíÛBííì∞¢«ï¶ˆˆ“Çì∞¢“«∂6GW&SßG'VR«76ófS¶f«6W“ì∞¢f˜"Ü6ˆÁ7BGóRˆb≤wF˜V6ÜVÊBr¬wF˜V6Ü6Ê6V¬u“ó∆ñW"ÊFDWfVÁD∆ó7FVÊW"áGóR¬Çì”Á∑ñÊ6É÷ÁV∆√∑“«∂6GW&SßG'VW“ì∞¢∆WB&WVW7C÷ÁV∆¬∆Wáó'ì÷ÁV∆¬∆Wáó&W4C”∆7W'&VÁEW&√÷ÁV∆¬∆6∆ñVÁC÷ÁV∆¬∆ÊVVG5&V6ˆÊÊV7C÷f«6R«6W76ñˆ‰ñC÷ÁV∆¬«7G&V÷ñÊs÷f«6R«6WGW&ófFS÷f«6S∞¢6ˆÁ7B&ˆ∆W3◊Çv'&˜w6W"◊&ˆ∆W2rí∆÷ÊvS◊Çv'&˜w6W"÷÷ÊvRrí∆÷V÷&W'3◊Çv'&˜w6W"÷÷V÷&W'2rì∞¢6ˆÁ7B÷ÊvU7FGW3◊Çv'&˜w6W"÷÷ÊvR◊7FGW2rì∞¢gVÊ7Fñˆ‚&VÊFW%&ˆ∆W2á&ˆˆ“ó∞¢6W76ñˆ‰ñC◊&ˆˆ”ÚÁ6W76ñˆÂˆñG«∆ÁV∆√∞¢&ˆ∆W2Á&W∆6T6Üñ∆G&V‚Çì∞¢÷V÷&W'2Á&W∆6T6Üñ∆G&V‚Çì∞¢6WGW&ófFS◊&ˆˆ”ÚÁ6WGW˜&ófFS””◊G'VS∞¢6ˆÁ7Bfó6ñ&ñ∆óGì◊Çv'&˜w6W"◊fó6ñ&ñ∆óGírì∞¢fó6ñ&ñ∆óGíÊÜñFFV„“&ˆˆ”∞¢fó6ñ&ñ∆óGíÁFˆvv∆TGG&ñ'WFRÇvFF◊&ófFRr«6WGW&ófFRì∞¢fó6ñ&ñ∆óGíÁFWáD6ˆÁFVÁC◊&ˆˆ”Úá6WGW&ófFSÚu&ófFR6WGWs¢t∆ófRñ‚6ÜBrì¢rs∞¢6ˆÁ7B6Ü&S◊Çv'&˜w6W"◊6Ü&Rrì∞¢6Ü&RÊÜñFFV„◊6WGW&ófFRbb&ˆˆ”ÚÊ6Âˆ÷ÊvS∞¢6Ü&RÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu6Ü&RvóFÇ6ÜBs¢tñÁfóFRFÜó26ÜBs∞¢7F'BÁFWáD6ˆÁFVÁC“&ˆˆ”Út˜V‚&ófFR'&˜w6W"sß6WGW&ófFSÚt˜V‚6óFR&ófFV«ís¢t˜V‚6óFRñ‚6Ü&VB'&˜w6W"s∞¢÷ÊvRÊÜñFFV„“&ˆˆ”ÚÊ6Âˆ÷ÊvW««6WGW&ófFS∞¢ñbÜ÷ÊvRÊÜñFFV‚ñ÷ÊvRÊ˜V„÷f«6S∞¢f˜"Ü6ˆÁ7B÷V÷&W"ˆb&ˆˆ”ÚÊ÷V÷&W'7«≈µ“ó∞¢ñbÜ÷V÷&W"Á&ˆ∆R”“v÷V÷&W"ró∞¢6ˆÁ7B&FvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢&FvRÊ6∆74Ê÷S“v÷WFs∞¢&FvRÁFWáD6ˆÁFVÁC÷÷V÷&W"ÊÊ÷R≤r+rr≤Ü÷V÷&W"Á&ˆ∆S””“vÜ˜7BsÚtÜ˜7Bs¢t6Ú÷Ü˜7Brì∞¢&ˆ∆W2ÊVÊBÜ&FvR∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇrríì∞¢–¢ñbÇ&ˆˆ“Ê6Âˆ÷ÊvW«∆÷V÷&W"Á&ˆ∆S””“vÜ˜7Brñ6ˆÁFñÁVS∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6ˆÁ7BˆñÁFVC÷÷V÷&W"Á&ˆ∆S””“v6ˆÜ˜7Bs∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷ˆñÁFVCÚu&V÷˜fR6Ú÷Ü˜7Bs¢t÷∂R6Ú÷Ü˜7Bs∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆'WGFˆ‚ÁFWáD6ˆÁFVÁB≤r+rr∂÷V÷&W"ÊÊ÷Rì∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∂vóB6ˆÊÊV7BÜˆñÁFVCÚw&Wfˆ∂Rs¢vˆñÁBr∆÷V÷&W"ÊñBì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞¢VÁG'íÊVÊBÜFˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÜ÷V÷&W"ÊÊ÷R≤rrí∆'WGFˆ‚ì∞¢÷V÷&W'2ÊVÊBÜVÁG'íì∞¢–¢&ˆ∆W2ÊÜñFFV„“&ˆ∆W2Ê6Üñ∆G&V‚Ê∆VÊwFÉ∞¢ñbÇ÷ÊvRÊÜñFFV‚bb÷V÷&W'2Ê6Üñ∆G&V‚Ê∆VÊwFÇñ÷V÷&W'2ÁFWáD6ˆÁFVÁC“tÊÚV∆ñvñ&∆R6ÜB÷V÷&W'2‚s∞¢–¢gVÊ7Fñˆ‚6∆V%&ˆˆ“Çó∞¢6∆V%Fñ÷V˜WBÜWáó'íì∞¢Wáó&W4C”∞¢˜˜WBÁ&V÷˜fTGG&ñ'WFRÇvá&Vbrì∞¢˜˜WBÊÜñFFV„◊vñÊF˜t'WGFˆ‚ÊÜñFFV„◊G'VS∞¢Çv'&˜w6W"÷ñÁfóFR◊7FGW2ríÁFWáD6ˆÁFVÁC“rs∞¢÷ÊvU7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢&VÊFW%&ˆ∆W2ÜÁV∆¬ì∞¢6∆V%∆ñW"Çì∞¢–¢˜˜WBÊˆÊ6∆ñ6≥÷WfVÁC”Á∞¢ñbÇf∆ñBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4BñWfVÁBÁ&WfVÁDFVfV«BÇì∞¢”∞¢vñÊF˜t'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbáf∆ñBÇíbdFFRÊÊ˜rÇì∆Wáó&W4Bbg˜˜WBÊá&Vbó∞¢vñÊF˜rÊ˜V‚á˜˜WBÊá&Vb¬uˆ&∆Ê≤r¬w˜W«vñGFÉ”ìc∆ÜVñváC”c∆Êˆ˜VÊW"∆Ê˜&VfW'&W"rì∞¢–¢”∞¢gVÊ7Fñˆ‚6∆V%∆ñW"Çó∞¢6WD6ˆ◊7BÜf«6Rì∞¢6ÜV∆¬ÊÜñFFV„◊G'VS∞¢6∆ñVÁCÚÊFW7G&˜íÇì∞¢6∆ñVÁC÷ÁV∆√∞¢ÊVVG5&V6ˆÊÊV7C÷f«6S∞¢7G&V÷ñÊs÷f«6S∞¢ñÊ6É÷ÁV∆√∞¢∆ñW"Á&W∆6T6Üñ∆G&V‚Çì∞¢7W'&VÁEW&√÷ÁV∆√∞¢fñWrÊÜñFFV„◊G'VS∞¢–¢gVÊ7Fñˆ‚6∆˜6RÇó∞¢ñbÇf∆ñBÇíófñWw˜'DWfVÁG2Ê&˜'BÇì∞¢&WVW7CÚÊ&˜'BÇì∞¢&WVW7C÷ÁV∆√∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢6∆V%&ˆˆ“Çì∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ˆÊÊV7BÜ7Fñˆ‚∆÷V÷&W#÷ÁV∆¬ó∞¢6ˆÁ7B6Ü&ñÊs÷7Fñˆ„””“w6Ü&Rr«7vóF6ÜñÊs÷7Fñˆ„””“w7vóF6Çs∞¢ñbá&WVW7G«¬f∆ñBÇó«¬ÇÜ÷V÷&W'««6Ü&ñÊw««7vóF6ÜñÊríbb6W76ñˆ‰ñBíó&WGW&„∞¢6ˆÁ7BfVVF&6≥÷÷V÷&W#ˆ÷ÊvU7FGW3ß6Ü&ñÊs˜Çv'&˜w6W"÷ñÁfóFR◊7FGW2rìß7FGW3∞¢&WVW7C÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∞¢6ˆÁ7BVÊFñÊs◊&WVW7C∞¢6ˆÁ7B7W'&VÁC“Çì”Á&WVW7C””◊VÊFñÊrbgf∆ñBÇíbbFWFñ«2ÊÜñFFV‚bbÇwÊV¬ríÊÜñFFV„∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC◊G'VS∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC÷÷V÷&W#ÚuWFFñÊr6Ú÷Ü˜7G>(
bsß6Ü&ñÊsÚu6Ü&ñÊrFÜR'&˜w6W.(
bs¶7Fñˆ„””“w7F'Bw««7vóF6ÜñÊsÚt˜VÊñÊrFÜR'&˜w6W.(
bs¢t∆ˆˆ∂ñÊrf˜"6Ü&VB'&˜w6W.(
bs∞¢G'ó∞¢6ˆÁ7B∂FFß∑6W76ñˆÁ◊”÷vóB6"ÊWFÇÊvWE6W76ñˆ‚Çì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÇ6W76ñˆ‚óFá&˜rÊWrW'&˜"Çu6ñv‚ñ‚FÚ˜V‚6Ü&VB'&˜w6W"‚rì∞¢6ˆÁ7BFñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”ÁVÊFñÊrÊ&˜'BÇí√3#ì∞¢∆WB&W7ˆÁ6S∞¢∆WB&ˆˆ”∞¢G'ó∞¢&W7ˆÁ6S÷vóBfWF6ÇÖ5U$4UıU$¬≤rˆgVÊ7FñˆÁ2˜c˜vó&VB÷áóW&&V“r«∞¢÷WFÜˆC¢uı5Br¿¢ÜVFW'3ß≤t6ˆÁFVÁB’GóRs¢v∆ñ6Fñˆ‚ˆß6ˆ‚r∆ñ∂Wì•5U$4UıT$ƒï4Ñ$ƒUÙ¥UíƒWFÜ˜&ó¶Fñˆ„¢t&V&W"r∑6W76ñˆ‚Ê66W75˜Fˆ∂VÁ“¿¢&ˆGì§•4Ù‚Á7G&ñÊvñgíá∑Fá&VB∆7Fñˆ‚¬‚‚‚Ü÷V÷&W#˜∂÷V÷&W'”ß∑“í¬‚‚‚Ü÷V÷&W'««6Ü&ñÊw««7vóF6ÜñÊs˜∑6W76ñˆÂˆñCß6W76ñˆ‰ñG”ß∑“í¬‚‚‚Ü7Fñˆ„””“w7F'Bw««7vóF6ÜñÊs˜∑6óFSß6óFRÁf«VW”ß∑“ó“í¿¢6ñvÊ√ßVÊFñÊrÁ6ñvÊ¿¢“ì∞¢&ˆˆ”÷vóB&W7ˆÁ6RÊß6ˆ‚Çì∞¢÷fñÊ∆«ó∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∑–¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÇ&W7ˆÁ6RÊˆ≤óFá&˜rÊWrW'&˜"á&ˆˆ“ÊW'&˜'«¬t6˜V∆BÊ˜B˜V‚FÜR6Ü&VB'&˜w6W"‚rì∞¢ñbá6Ü&ñÊró∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t'&˜w6W"6Ü&VB‚6ÜB÷V÷&W'26‚Ê˜r¶ˆñ‚‚s∞¢&WGW&‚G'VS∞¢–¢ñbÜ÷V÷&W"ó∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC÷7Fñˆ„””“vˆñÁBsÚt6Ú÷Ü˜7BFFVB‚s¢t6Ú÷Ü˜7B&V÷˜fVB‚s∞¢&WGW&‚G'VS∞¢–¢ñbá&ˆˆ“Á7FFR”“w&VGíró∞¢6∆V%&ˆˆ“Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC◊∞¢V◊Gì¢tÊÚ6Ü&VB'&˜w6W"ó2'VÊÊñÊr‚6V∆V7B˜V‚&ófFR'&˜w6W"FÚÜ˜7B‚r¿¢&ófFS¢uFÜRÜ˜7Bó26WGFñÊrW&ófFV«í‚ñ˜R6‚¶ˆñ‚ˆÊ6RFÜWí6Ü&RFÜR'&˜w6W"‚r¿¢7F'FñÊs¢t6ÜB÷V÷&W"ó2˜VÊñÊrFÜR'&˜w6W"‚G'í¶ˆñ‚6Ü&VB'&˜w6W"vñ‚ñ‚÷ˆ÷VÁB‚r¿¢∆ñ÷óFVC¢uñ˜R&V6VÁF«í7F'FVB6Ü&VB'&˜w6W"‚vóB÷ˆ÷VÁB&Vf˜&R7F'FñÊrÊ˜FÜW"‚p¢’∑&ˆˆ“Á7FFU◊«¬uFÜR6Ü&VB'&˜w6W"ó2VÊfñ∆&∆R‚s∞¢&WGW&„∞¢–¢6ˆÁ7BW&√÷ÊWrU$¬á&ˆˆ“ÁW&¬ì∞¢6ˆÁ7BFVF∆ñÊS◊&ˆˆ“ÊÊıˆFVF∆ñÊS””◊G'VW««&ˆˆ“ÊWáó&W5ˆC””÷ÁV∆√ÙñÊfñÊóGì§FFRÁ'6Rá&ˆˆ“ÊWáó&W5ˆBì∞¢6ˆÁ7B&V÷ñÊñÊs÷FVF∆ñÊR‘FFRÊÊ˜rÇì∞¢ñbáW&¬Á&˜Fˆ6ˆ¬”“váGG3¢w««W&¬ÁW6W&Ê÷W««W&¬Á77v˜&G««W&¬Á˜'G«¿¢W&¬ÊÜ˜7FÊ÷RÊVÊG5vóFÇÇrÊáóW&&V“Ê6ˆ“ró«¬W&¬Á6V&6Ö&◊2ÊvWBÇwFˆ∂V‚ríó∞¢Fá&˜rÊWrW'&˜"ÇtáóW&&V“&WGW&ÊVB‚ñÁf∆ñB6Ü&VB'&˜w6W"∆ñÊ≤‚rì∞¢–¢ñbÑÁV÷&W"Êó4Ê‚á&V÷ñÊñÊríóFá&˜rÊWrW'&˜"Çutï$TB6˜V∆BÊ˜B&VBFÜR6Ü&VB'&˜w6W"FVF∆ñÊR‚&Vg&W6ÇÊBG'ívñ‚‚rì∞¢ñbá&V÷ñÊñÊs√”óFá&˜rÊWrW'&˜"ÇuFÜR6Ü&VB'&˜w6W"∆ñÊ≤Ü2Wáó&VB‚7F'BÊWr6Ü&VB'&˜w6W"‚rì∞¢Wáó&W4C÷FVF∆ñÊS∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢˜˜WBÊá&Vc◊W&¬Êá&Vc∞¢˜˜WBÊÜñFFV„◊vñÊF˜t'WGFˆ‚ÊÜñFFV„÷f«6S∞¢6∆V%Fñ÷V˜WBÜWáó'íì∞¢ñbÑÁV÷&W"Êó4fñÊóFRá&V÷ñÊñÊríñWáó'ì◊6WEFñ÷V˜WBÇÇì”Á∞¢6∆V%&ˆˆ“Çì∞¢ñbáf∆ñBÇíó7FGW2ÁFWáD6ˆÁFVÁC“uFÜó26Ü&VB'&˜w6W"6W76ñˆ‚Wáó&VB‚7F'BÊWrˆÊRFÚ6ˆÁFñÁVR‚s∞¢“«&V÷ñÊñÊrì∞¢ñbÜ7W'&VÁEW&¬”◊W&¬Êá&Vbó∞¢6∆V%∆ñW"Çì∞¢6ˆÁ7B∂FVfV«C§áóW&&V◊”÷vóBñ◊˜'BÇváGG3¢Ú˜VÁ∂rÊ6ˆ“ÙáóW&&V“˜vV$„„3ÇˆFó7BˆñÊFWÇÊß2rì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B7W&f6S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢7W&f6RÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬táóW&&V“vF6Ç'Gí∆ñW"rì∞¢7W&f6RÊ6∆74Ê÷S“wvó&VB÷áóW&&V“◊7W&f6Rs∞¢∆ñW"Á&W∆6T6Üñ∆G&V‚á7W&f6Rì∞¢«ï¶ˆˆ“Çì∞¢6ˆÁ7Bó4÷˜VÁFVC“Çì”Áf∆ñBÇíbg∆ñW"Êfó'7D6Üñ∆C””◊7W&f6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊrFÜRñ‚÷6ÜB∆ñW.(
bs∞¢∆WB6ˆÊÊV7Fñˆ„∞¢G'ó∞¢6ˆÊÊV7Fñˆ„÷vóBáóW&&V“á7W&f6R«W&¬Êá&Vb«∞¢Fñ÷V˜WC£#¿¢ˆ‰6ˆÊÊV7FñˆÂ7FFT6ÜÊvS¢á∑7FFS¶6ˆÊÊV7FñˆÂ7FFW“ì”Á∞¢ñbÇó4÷˜VÁFVBÇíó&WGW&„∞¢7G&V÷ñÊs÷6ˆÊÊV7FñˆÂ7FFS””“w∆ññÊrs∞¢«ïvó&VDáóW&&V‘VFñÚá7W&f6Rì∞¢ÊVVG5&V6ˆÊÊV7C÷6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBs∞¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“w∆ññÊrró7FGW2ÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu&ófFR6WGW‚fñÊó6Ç6ñvÊñÊrñ‚ÊB6∆˜6RÁí66˜VÁB˜"ñ÷VÁB67&VVÁ2&Vf˜&R6Ü&ñÊr‚s¢u6Ü&VB'&˜w6W"6ˆÊÊV7FVB‚s∞¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“w&V6ˆÊÊV7FñÊrró7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊrFÜRñ‚÷6ÜB∆ñW.(
bs∞¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBró7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7Fñˆ‚∆˜7B‚FVÊ&∆R∆ñ&6≤FÚ&V6ˆÊÊV7B¬˜"W6Rñ˜UGV&Rñ‚FÜó26ÜB‚s∞¢–¢“ì∞¢÷6F6á∞¢ñbÜó4÷˜VÁFVBÇíñ6∆V%∆ñW"Çì∞¢Fá&˜rÊWrW'&˜"ÇtáóW&&V“6˜V∆BÊ˜B6ˆÊÊV7B‚G'í¶ˆñ‚6Ü&VB'&˜w6W"vñ‚¬˜"W6Rñ˜UGV&Rñ‚FÜó26ÜB‚rì∞¢–¢ñbÇ7W'&VÁBÇó«¬ó4÷˜VÁFVBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó∂6ˆÊÊV7Fñˆ‚ÊFW7G&˜íÇì∑&WGW&„∑–¢6∆ñVÁC÷6ˆÊÊV7Fñˆ„∞¢«ïvó&VDáóW&&V‘VFñÚá7W&f6Rì∞¢7W'&VÁEW&√◊W&¬Êá&Vc∞¢fñWrÊÜñFFV„◊6ÜV∆¬ÊÜñFFV„÷f«6S∞¢–¢7FGW2ÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu&ófFR6WGW‚fñÊó6Ç6ñvÊñÊrñ‚ÊB6∆˜6RÁí66˜VÁB˜"ñ÷VÁB67&VVÁ2&Vf˜&R6Ü&ñÊr‚s¢uFVÊ&∆R∆ñ&6≤ñbFÜR6Ü&VB'&˜w6W"ó2W6VB‚s∞¢&WGW&‚G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ7W'&VÁBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC◊VÊFñÊrÁ6ñvÊ¬Ê&˜'FVCÚuFÜR6Ü&VB'&˜w6W"Fˆˆ≤FˆÚ∆ˆÊrFÚ&W7ˆÊB‚G'ívñ‚‚s¶W'&˜"Ê÷W76vS∞¢÷fñÊ∆«ó∞¢ñbá&WVW7C””◊VÊFñÊró∞¢&WVW7C÷ÁV∆√∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC÷f«6S∞¢–¢–¢–¢Çv'&˜w6W"◊óríÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢ñbÇf∆ñBÇó«¬6∆ñVÁG«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&„∞¢ñbÇfñFV˜««fñFVÚÁ&VGï7FFS√««fñFVÚÁW6VBó∞¢Fˆ7BÇtVÊ&∆R∆ñ&6≤&Vf˜&R˜VÊñÊrñ7GW&Rñ‚ñ7GW&R‚rì∞¢&WGW&„∞¢–¢G'ó∞¢ñbáfñFVÚÁvV&∂óE7W˜'G5&W6VÁFFñˆ‰÷ˆFSÚ‚Çwñ7GW&R÷ñ‚◊ñ7GW&RríbgGóVˆbfñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFS””“vgVÊ7Fñˆ‚ró∞¢fñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRáfñFVÚÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&RsÚvñÊ∆ñÊRs¢wñ7GW&R÷ñ‚◊ñ7GW&Rrì∞¢÷V«6RñbÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TV∆V÷VÁC””◊fñFVÚó∞¢vóBFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇì∞¢÷V«6RñbÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TVÊ&∆VBbgGóVˆbfñFVÚÁ&WVW7Eñ7GW&TñÂñ7GW&S””“vgVÊ7Fñˆ‚ró∞¢vóBfñFVÚÁ&WVW7Eñ7GW&TñÂñ7GW&RÇì∞¢÷V«6W∞¢Fˆ7BÇuFÜó2'&˜w6W"FˆW2Ê˜B∆∆˜rñ7GW&Rñ‚ñ7GW&Rf˜"FÜR6Ü&VB7G&V“‚rì∞¢–¢÷6F6á∞¢Fˆ7BÇuñ7GW&Rñ‚ñ7GW&R6˜V∆BÊ˜B˜V‚f˜"FÜR6Ü&VB7G&V“‚rì∞¢–¢”∞¢Çv'&˜w6W"◊∆íríÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇf∆ñBÇó«¬6∆ñVÁBó&WGW&„∞¢6ˆÁ7B7W&f6S◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C∞¢6ˆÁ7B÷VFñ‘'&íÊg&ˆ“á7W&f6SÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜$∆¬ÇwfñFVÚ¬VFñÚró«≈µ“ì∞¢ñbÜÊVVG5&V6ˆÊÊV7G«¬÷VFñÊ∆VÊwFÇó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊrFÜRñ‚÷6ÜB∆ñW.(
bs∞¢vóB6ˆÊÊV7BÇv¶ˆñ‚rì∞¢ñbÜ6∆ñVÁBbfÊVVG5&V6ˆÊÊV7Bñ6∆ñVÁBÁ&V6ˆÊÊV7BÇì∞¢&WGW&„∞¢–¢6ˆÁ7B&W7V«G3÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÜ÷VFñÊ÷ÜV∆V÷VÁC”Á∞¢ñbÜV∆V÷VÁBÁFtÊ÷S””“udîDTÚrñV∆V÷VÁBÁ∆ó4ñÊ∆ñÊS◊G'VS∞¢«ïvó&VDVFñÚÜV∆V÷VÁBì∞¢&WGW&‚V∆V÷VÁBÁ∆íÇì∞¢“íì∞¢ñbá7W&f6R”◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆Bó&WGW&„∞¢ñbá&W7V«G2Á6ˆ÷Rá&W7V«C”Á&W7V«BÁ7FGW3””“w&V¶V7FVBríó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u∆ñ&6≤6˜V∆BÊ˜B7F'B‚F¶ˆñ‚6Ü&VB'&˜w6W"FÚ&V6ˆÊÊV7B¬˜"W6Rñ˜UGV&Rñ‚FÜó26ÜB‚s∞¢6∆V%∆ñW"Çì∞¢÷V«6R7FGW2ÁFWáD6ˆÁFVÁC“u6Ü&VB'&˜w6W"6ˆÊÊV7FVB‚s∞¢”∞¢7F'BÊˆÊ6∆ñ6≥“Çì”Ê6ˆÊÊV7Bá6W76ñˆ‰ñBbb6WGW&ófFSÚw7vóF6Çs¢w7F'Brì∞¢¶ˆñ‚ÊˆÊ6∆ñ6≥“Çì”Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&‚∂6∆˜6R∆6ˆÊÊV7B∆Fˆ6≥¢Çì”Á6WD6ˆ◊7BÜf«6Rí∆ó5&ófFS¢Çì”Á6WGW&ófFR∆Ü5&ˆˆ”¢Çì”‰FFRÊÊ˜rÇì∆Wáó&W4B¿¢ó57G&V÷ñÊs¢Çì”Á7G&V÷ñÊrbb6∆ñVÁBbdFFRÊÊ˜rÇì∆Wáó&W4G”∞ß–¶gVÊ7Fñˆ‚vó&VEñ˜UGV&TñBáf«VRó∞¢G'ó∞¢6ˆÁ7BS÷ÊWrU$¬Ö7G&ñÊráf«VW«¬rríÁG&ñ“Çíì∞¢ñbáRÁ&˜Fˆ6ˆ¬”“váGG3¢w««RÁW6W&Ê÷W««RÁ77v˜&G««RÁ˜'Bó&WGW&‚ÁV∆√∞¢6ˆÁ7BÉ◊RÊÜ˜7FÊ÷RÁFÙ∆˜vW$66RÇí«◊RÁFÜÊ÷RÁ7∆óBÇrÚríÊfñ«FW"Ñ&ˆˆ∆V‚ì∞¢∆WBñC÷ÁV∆√∞¢ñbÜÉ””“wñ˜WGRÊ&RrbgÊ∆VÊwFÉ”””ññC◊≥”∞¢V«6RñbÖ≤wñ˜WGV&RÊ6ˆ“r¬wwwrÁñ˜WGV&RÊ6ˆ“r¬v“Áñ˜WGV&RÊ6ˆ“u“ÊñÊ6«VFW2ÜÇíó∞¢ñbáRÁFÜÊ÷S””“r˜vF6ÇrññC◊RÁ6V&6Ö&◊2ÊvWBÇwbrì∞¢V«6RñbáÊ∆VÊwFÉ”””"be≤w6Ü˜'G2r¬v∆ófRr¬vV÷&VBu“ÊñÊ6«VFW2á≥“íññC◊≥”∞¢–¢&WGW&‚ıÂ¥’¶◊£”ïÚ’◊≥“BÚÁFW7BÜñG«¬rrìˆñC¶ÁV∆√∞¢÷6F6á∑&WGW&‚ÁV∆√∑–ß–¶gVÊ7Fñˆ‚vó&VEñ˜UGV&T÷&∑WÜ÷W76vR∆'WGFˆ‰∆&V√“.)kbvF6Çñ˜UGV&RfñFVÚ"ó∞¢6ˆÁ7BñC◊vó&VEñ˜UGV&TñBÜ÷W76vRÊ&ˆGíì∞¢ñbÇñBó&WGW&‚rs∞¢&WGW&‚s∆FóbFF◊vó&VB◊ñ˜WGV&S“"r∂ñB≤r#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷∆ˆB◊ñ˜WGV&S‚r∂W66TÖD‘¬Ü'WGFˆ‰∆&V¬í≤s¬ˆ'WGFˆ„‚∆á&Vc“&áGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“˜vF6É˜c“r∂ñB≤r"F&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W"#‰˜V‚ˆ‚ñ˜UGV&S¬ˆ„¬ˆFóc‚s∞ß–¶gVÊ7Fñˆ‚&ñÊEvó&VEñ˜UGV&RÜ∆ˆr«∑∆îˆ‰6∆ñ6≥÷f«6R∆WF˜∆ï&ˆfñ∆T◊W6ñ3÷f«6W”◊∑“ó∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷∆ˆB◊ñ˜WGV&U“ríÊf˜$V6ÇÜ'WGFˆ„”Á∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7BÜ˜7C÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊vó&VB◊ñ˜WGV&U“rí∆ñC÷Ü˜7CÚÊFF6WBÁvó&VEñ˜WGV&S∞¢ñbÇıÂ¥’¶◊£”ïÚ’◊≥“BÚÁFW7BÜñG«¬rríó&WGW&„∞¢6ˆÁ7Bg&÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñg&÷Rrì∞¢6ˆÁ7B˜FñˆÁ3÷ÊWrU$≈6V&6Ö&◊2Çì∞¢ñbá∆îˆ‰6∆ñ6≤ó∂˜FñˆÁ2Á6WBÇvWF˜∆ír¬srì∂˜FñˆÁ2Á6WBÇw∆ó6ñÊ∆ñÊRr¬srì∑–¢ñbÇvó&VDVFñÙVÊ&∆VBÇíñ˜FñˆÁ2Á6WBÇv◊WFRr¬srì∞¢g&÷RÁ7&3“váGG3¢Ú˜wwrÁñ˜WGV&R÷Êˆ6ˆˆ∂ñRÊ6ˆ“ˆV÷&VBÚr∂ñB≤Ü˜FñˆÁ2Á6ó¶SÚsÚr∂˜FñˆÁ2ÁFı7G&ñÊrÇì¢rrì∞¢g&÷RÊFF6WBÁvó&VEñ˜WGV&TñC÷ñC∞¢g&÷RÁFóF∆S“uñ˜UGV&RfñFVÚs∂g&÷RÊ∆∆˜s“á∆îˆ‰6∆ñ6≥ÚvWF˜∆ì≤s¢rrí≤vVÊ7'óFVB÷÷VFñ≤ñ7GW&R÷ñ‚◊ñ7GW&S≤gV∆«67&VV‚s∞¢g&÷RÊ∆∆˜tgV∆«67&VV„◊G'VS∂g&÷RÁ&VfW'&W%ˆ∆ñ7ì“w7G&ñ7B÷˜&ñvñ‚◊vÜV‚÷7&˜72÷˜&ñvñ‚s∞¢g&÷RÁ7Gñ∆RÊ775FWáC“wvñGFÉ£S∂÷ñ‚◊vñGFÉ£#É∂÷ñ‚÷ÜVñváC£#É∂7V7B◊&FñÛ£bÛì∂&˜&FW#£≤s∞¢'WGFˆ‚Á&W∆6UvóFÇÜg&÷Rì∞¢”∞¢ñbÜWF˜∆ï&ˆfñ∆T◊W6ñ2bgvó&VDVFñÙVÊ&∆VBÇíbf'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊&ˆfñ∆R÷◊W6ñ5“ríñ'WGFˆ‚ÊˆÊ6∆ñ6≤Çì∞¢“ì∞ß–¶6ˆÁ7Btï$TEıîıUET$Uı%EïÙîÂdïDS“utï$TBvF6Ç'GíñÁfóFFñˆ‚s∞¶6ˆÁ7Btï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDS“utï$TB6Ü&VB'&˜w6W"ñÁfóFFñˆ‚s∞¶6ˆÁ7B6ÜD'V&&∆U7Gñ∆W3’∞¢∑6∑S¢v6óG'W2÷6ÜB÷'V&&∆Rr∆ñC¢sV#Ü6#f÷363”FCÜB”ÉVfB”FVCCfcfF#rr∆f÷ñ«ì¢v6óG'W2w“¿¢∑6∑S¢vV÷Ú÷∂óGGí÷6ÜB÷'V&&∆Rr∆ñC¢sVìFÉB÷f#fb”CÜcr÷3Sí”ì3v#6É3r∆f÷ñ«ì¢vV÷Ú÷∂óGGíw“¿¢∑6∑S¢vv∆óF6ÜVB÷6ÜB÷'V&&∆Rr∆ñC¢v6FFf2”ÉvB”CVR”Év&"÷#S#3#ñC&br∆f÷ñ«ì¢vv∆óF6ÜVBw“¿¢∑6∑S¢wFÜ˜&‚÷v&FV‚÷6ÜB÷'V&&∆Rr∆ñC¢sìvCSc3”cCÉr”F3Sb”ìSB”SVfs2r∆f÷ñ«ì¢wFÜ˜&‚÷v&FV‚w–•”∞¶gVÊ7Fñˆ‚6ÜE7Fñ6∂W$÷&∑WÜ÷W76vRó∞¢6ˆÁ7B&ˆGì÷÷W76vRÊ&ˆGó«¬rs∞¢ñbÜ&ˆGì””’tï$TEıîıUET$Uı%EïÙîÂdïDRó∞¢&WGW&‚s«ÂvF6ÇFˆvWFÜW"ñ‚FÜó26ÜC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vó&VB÷¶ˆñ‚◊vF6É“'ñ˜WGV&R#‰¶ˆñ‚vF6Ç'Gì¬ˆ'WGFˆ„‚s∞¢–¢ñbÜ&ˆGì””’tï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDW«∆&ˆGì””“ttï$TB6Ü&VB'&˜w6W"ó2˜V‚ñ‚FÜó26ÜB‚˜V‚vF6Ç'Gí(i"áóW&&V“(i"¶ˆñ‚6Ü&VB'&˜w6W"‚ró∞¢&WGW&‚s«Â6Ü&VBáóW&&V“6W76ñˆ‚ñ‚FÜó26ÜC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vó&VB÷¶ˆñ‚◊vF6É“&áóW&&V“#‰¶ˆñ‚vF6Ç'Gì¬ˆ'WGFˆ„‚s∞¢–¢6ˆÁ7B÷F6É“ıÂ≈µtï$TB7Fñ6∂W#¢Ö∂◊¢’“≤ï≈“BÚÊWÜV2Ü÷W76vRÊ&ˆGó«¬rrì∞¢6ˆÁ7B7Fñ6∂W#÷÷F6Çbdˆ&¶V7BÊÜ4˜v‚Ötï$TEÙ4ÑEı5Dî4¥U%2∆÷F6Ö≥“íbetï$TEÙ4ÑEı5Dî4¥U%5∂÷F6Ö≥’”∞¢ñbÇ7Fñ6∂W"ó∞¢6ˆÁ7BFWáC÷VFóF&∆UFWáD÷&∑WÜ÷W76vRì∞¢6ˆÁ7Bf÷ñ«ì÷6ÜD'V&&∆U7Gñ∆W2ÊfñÊBá7Gñ∆S”Á7Gñ∆RÊñC””÷÷W76vRÊ6ÜD'V&&∆TóFV‘ñBìÚÊf÷ñ«ì∞¢6ˆÁ7B'V&&∆S÷f÷ñ«ìÚs∆Fób6∆73“'&ˆfñ∆R÷6ÜB◊FWáBr∂f÷ñ«í≤r÷6ÜB◊FWáB#‚r∑FWáB≤s¬ˆFóc‚sßFWáC∞¢&WGW&‚'V&&∆R∑vó&VEñ˜UGV&T÷&∑WÜ÷W76vRì∞¢–¢6ˆÁ7B∂v«óÇ∆∆&V≈”◊7Fñ6∂W#∞¢&WGW&‚s«&ˆ∆S“&ñ÷r"&ñ÷∆&V√“"r∂∆&V¬≤r7Fñ6∂W""7Gñ∆S“&fˆÁB◊6ó¶S£7&V”∂∆ñÊR÷ÜVñváC£„#∂÷&vñ„¢„#W&V“#‚r∂v«óÇ≤s¬˜‚s∞ß–†¶gVÊ7Fñˆ‚6ÜE7Fñ6∂W%ñ6∂W$÷&∑WÇó∞¢&WGW&‚s∆FWFñ«2ñC“&6ÜE7Fñ6∂W%ñ6∂W"#„«7V÷÷'ìÂ7Fñ6∂W'3¬˜7V÷÷'ì„∆Fób&ñ÷∆&V√“%6VÊB7Fñ6∂W"#‚r∞¢ˆ&¶V7BÊVÁG&ñW2Ötï$TEÙ4ÑEı5Dî4¥U%2íÊ÷ÇÖ∂ñB≈∂v«óÇ∆∆&V≈’“ì”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6VÊB◊7Fñ6∂W#“"r∂ñB≤r"&ñ÷∆&V√“%6VÊBr∂∆&V¬≤r7Fñ6∂W"#‚r∂v«óÇ≤s¬ˆ'WGFˆ„‚p¢íÊ¶ˆñ‚Çrrí≤s¬ˆFóc„∆Fóc„∆∆&V¬6∆73“&fñV∆B#‰FB7W7Fˆ“7Fñ6∂W#∆ñÁWBGóS“&fñ∆R"FF◊7Fñ6∂W"◊W∆ˆB66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√„«6∆73“&ÜñÁB#‰•r¬‰r¬vV%¬˜"tîbWFÚ"‘"„¬˜„«&ˆ∆S“'7FGW2"FF◊7Fñ6∂W"◊7FGW3„¬˜„∆FóbFF÷7W7Fˆ“◊7Fñ6∂W'27Gñ∆S“&Fó7∆ì¶f∆WÉ∂v£áÉ∂f∆WÇ◊w&ßw&#„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊7Fñ6∂W"÷÷˜&RÜñFFV„‰∆ˆB÷˜&S¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3‚s∞ß–†¶gVÊ7Fñˆ‚&ñÊD6ÜE7Fñ6∂W%ñ6∂W"Üf˜&“ó∞¢6ˆÁ7Bñ6∂W#“BÇv6ÜE7Fñ6∂W%ñ6∂W"rì∞¢6ˆÁ7B7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7BñÁWC“BÇv÷W76vT&ˆGírì∞¢ñbáñ6∂W"ñ&ñÊD7W7Fˆ‘6ÜE7Fñ6∂W'2áñ6∂W"«7V&÷óB∆ñÁWBì∞¢ñ6∂W#ÚÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6VÊB◊7Fñ6∂W%“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢6ˆÁ7BñC÷'WGFˆ‚ÊFF6WBÁ6VÊE7Fñ6∂W#∞¢ñbÇˆ&¶V7BÊÜ4˜v‚Ötï$TEÙ4ÑEı5Dî4¥U%2∆ñBó«¬'WGFˆ‚Êó46ˆÊÊV7FVG«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbÜvóB6VÊD6ÜD&ˆGíÇuµtï$TB7Fñ6∂W#¢r∂ñB≤u“r«7V&÷óBíó∞¢ñ6∂W"Ê˜V„÷f«6S∞¢ñbÜñÁWBÊó46ˆÊÊV7FVBññÁWBÊfˆ7W2Çì∞¢–¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“íì∞ß–†¶6ˆÁ7B5U5DÙ’ı5Dî4¥U%Ùƒî‘ïC”"£#B£#C∞¶gVÊ7Fñˆ‚&ñÊD7W7Fˆ‘6ÜE7Fñ6∂W'2áñ6∂W"«7V&÷óB∆ñÁWBó∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñB«Fá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7B7W'&VÁC“Çì”Áñ6∂W"Êó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””◊W6W"bg7FFRÊ7FófUFá&VC””◊Fá&VC∞¢6ˆÁ7B∆ñ'&'ì◊6"Á7F˜&vRÊg&ˆ“Çv6ÜB◊7Fñ6∂W'2rì∞¢6ˆÁ7BW∆ˆC◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"◊W∆ˆE“rì∞¢6ˆÁ7B7FGW3◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"◊7FGW5“rì∞¢6ˆÁ7B∆ó7C◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF÷7W7Fˆ“◊7Fñ6∂W'5“rì∞¢6ˆÁ7B÷˜&S◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"÷÷˜&U“rì∞¢6ˆÁ7BVÊFñÊs÷ÊWr÷Çì∞¢∆WB'W7ì÷f«6R∆ˆfg6WC”∆∆ˆFVC÷f«6S∞†¢7ñÊ2gVÊ7Fñˆ‚∆ˆBá&W6WC÷f«6Ró∞¢ñbÇ7W'&VÁBÇó«∆'W7íó&WGW&„∞¢'W7ì◊G'VS∞¢W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC◊G'VS∞¢ñbá&W6WBó∂ˆfg6WC”∂∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∑–¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr7W7Fˆ“7Fñ6∂W'>(
bs∞¢G'ó∞¢6ˆÁ7B∆ñ÷óC”#C∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB∆ñ'&'íÊ∆ó7BáW6W"«∂∆ñ÷óB∆ˆfg6WB«6˜'D'ìß∂6ˆ«V÷„¢v7&VFVEˆBr∆˜&FW#¢vFW62w◊“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BFá3÷FFÊfñ«FW"ÜóFV””ÊóFV“ÊñBíÊ÷ÜóFV””ÁW6W"≤rÚr∂óFV“ÊÊ÷Rì∞¢6ˆÁ7B&WfñWw3◊Fá2Ê∆VÊwFÉˆvóB∆ñ'&'íÊ7&VFU6ñvÊVEW&«2áFá2√3cìß∂FF•µ◊”∞¢ñbá&WfñWw2ÊW'&˜"óFá&˜r&WfñWw2ÊW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢f˜"Ü6ˆÁ7B&WfñWrˆb&WfñWw2ÊFF«≈µ“ó∞¢ñbÇ&WfñWrÁ6ñvÊVEW&¬ñ6ˆÁFñÁVS∞¢6ˆÁ7BóFV”÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢óFV“ÊñÊÊW$ÖD‘√“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"&ñ÷∆&V√“%6VÊB7W7Fˆ“7Fñ6∂W"#„∆ñ÷r«C“""vñGFÉ“#CÇ"ÜVñváC“#CÇ"7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∂ˆ&¶V7B÷fóC¶6ˆÁFñ‚"∆ˆFñÊs“&∆ßí#„¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"&ñ÷∆&V√“%&V÷˜fR7W7Fˆ“7Fñ6∂W"#Ï9s¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B∑6VÊB«&V÷˜fU”÷óFV“ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚rì∞¢6VÊBÁVW'ï6V∆V7F˜"Çvñ÷rríÁ7&3◊&WfñWrÁ6ñvÊVEW&√∞¢6VÊBÊˆÊ6∆ñ6≥“Çì”Á6VÊE7Fñ6∂W"á&WfñWrÁFÇ«6VÊB«&V÷˜fRì∞¢&V÷˜fRÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÜ'W7ó«¬7W'&VÁBÇó«¬vóBvó&VDFñ∆ˆrÇu&V÷˜fRFÜó27Fñ6∂W"g&ˆ“ñ˜W"ñ6∂W#Úró«¬7W'&VÁBÇíó&WGW&„∞¢&V÷˜fRÊFó6&∆VC◊6VÊBÊFó6&∆VC◊G'VS∞¢6ˆÁ7B∂W'&˜'”÷vóB∆ñ'&'íÁ&V÷˜fRÖ∑&WfñWrÁFÖ“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&V÷˜fRÊFó6&∆VC◊6VÊBÊFó6&∆VC÷f«6S∑&WGW&„∑–¢VÊFñÊrÊFV∆WFRá&WfñWrÁFÇì∞¢vóB∆ˆBáG'VRì∞¢”∞¢∆ó7BÊVÊBÜóFV“ì∞¢–¢ˆfg6WB≥÷FFÊ∆VÊwFÉ∞¢∆ˆFVC◊G'VS∞¢÷˜&RÊÜñFFV„÷FFÊ∆VÊwFÉ∆∆ñ÷óC∞¢÷˜&RÁFWáD6ˆÁFVÁC“t∆ˆB÷˜&Rs∞¢7FGW2ÁFWáD6ˆÁFVÁC÷∆ó7BÊ6Üñ∆DV∆V÷VÁD6˜VÁCÚrs¢tÊÚ7W7Fˆ“7Fñ6∂W'2ñWB‚s∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∂÷˜&RÊÜñFFV„÷f«6S∂÷˜&RÁFWáD6ˆÁFVÁC“u&WG'ís∑◊–¢fñÊ∆«ó∂'W7ì÷f«6S∑W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC÷f«6S∑–¢–†¢7ñÊ2gVÊ7Fñˆ‚6VÊE7Fñ6∂W"áFÇ«6VÊB«&V÷˜fRó∞¢ñbÇ7W'&VÁBÇó««7V&÷óBÊFó6&∆VG««6VÊBÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢7V&÷óBÊFó6&∆VC◊6VÊBÊFó6&∆VC◊&V÷˜fRÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊr7Fñ6∂W.(
bs∞¢G'ó∞¢∆WBGF6Ü÷VÁC◊VÊFñÊrÊvWBáFÇì∞¢ñbÇGF6Ü÷VÁBó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB∆ñ'&'íÊF˜vÊ∆ˆBáFÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BWáC◊FÇÁ7∆óBÇr‚ríÁ˜Çì∞¢GF6Ü÷VÁC◊Fá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B6ˆÁFVÁEGóS‘ˆ&¶V7BÊ∂Wó2Ñ4ÑEÙî‘tUıEïU2íÊfñÊBáGóS”‰4ÑEÙî‘tUıEïU5∑GóU”””÷WáBì∞¢6ˆÁ7B&W7V«C÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÁW∆ˆBÜGF6Ü÷VÁB∆FF«∂6ˆÁFVÁEGóW“ì∞¢ñbá&W7V«BÊW'&˜"óFá&˜r&W7V«BÊW'&˜#∞¢VÊFñÊrÁ6WBáFÇ∆GF6Ü÷VÁBì∞¢–¢ñbÇ7W'&VÁBÇó«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ïˆ6ÜE˜7Fñ6∂W"r«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶GF6Ü÷VÁG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜR7Fñ6∂W"v26VÁB‚rì∞¢VÊFñÊrÊFV∆WFRáFÇì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢ñ6∂W"Ê˜V„÷f«6S∞¢ñÁWBÊfˆ7W2Çì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∑7V&÷óBÊFó6&∆VC◊6VÊBÊFó6&∆VC◊&V÷˜fRÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢–†¢W∆ˆBÊˆÊ6ÜÊvS÷7ñÊ2Çì”Á∞¢6ˆÁ7Bfñ∆S◊W∆ˆBÊfñ∆W5≥”∞¢W∆ˆBÁf«VS“rs∞¢ñbÇfñ∆W«¬7W'&VÁBÇó«∆'W7íó&WGW&„∞¢6ˆÁ7BWáC‘4ÑEÙî‘tUıEïU5∂fñ∆RÁGóU”∞¢ñbÇWáG«¬fñ∆RÁ6ó¶W«∆fñ∆RÁ6ó¶S‰5U5DÙ’ı5Dî4¥U%Ùƒî‘ïBó∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R•r¬‰r¬vV%¬˜"tîbWFÚ"‘"‚s∞¢&WGW&„∞¢–¢'W7ì◊G'VS∞¢W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊr7Fñ6∂W.(
bs∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB∆ñ'&'íÁW∆ˆBáW6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáB∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WGW&„∑–¢fñÊ∆«ó∂'W7ì÷f«6S∑W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC÷f«6S∑–¢vóB∆ˆBáG'VRì∞¢”∞¢÷˜&RÊˆÊ6∆ñ6≥“Çì”ÁfˆñB∆ˆBÇì∞¢ñ6∂W"ÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”Á∂ñbáñ6∂W"Ê˜V‚bb∆ˆFVBófˆñB∆ˆBÇì∑“ì∞ß–†¶gVÊ7Fñˆ‚&VÊFW%Fá&VD÷W76vW2Ü÷ˆFRó∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢ñbÇ∆ˆró&WGW&„∞¢6ˆÁ7Bˆ∆DÜVñváC÷∆ˆrÁ67&ˆ∆ƒÜVñváB∆ˆ∆EF˜÷∆ˆrÁ67&ˆ∆≈F˜∞¢6ˆÁ7BD&˜GFˆ”÷ˆ∆DÜVñváB÷ˆ∆EF˜÷∆ˆrÊ6∆ñVÁDÜVñváC√É∞†¢6ˆÁ7B&V7FñˆÁ4VÊ&∆VC÷÷W76vU&V7FñˆÁ4VÊ&∆VBÇì∞¢6ˆÁ7B∆ññÊs÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬ÇvVFñı∂FF◊fˆñ6R÷÷W76vU“rí∆VFñÛ”Â∂VFñÚÊFF6WBÁfˆñ6T÷W76vR∆VFñı“íì∞¢6ˆÁ7Bñ÷vW3÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“rí∆ÊˆFS”Â∂ÊˆFRÊFF6WBÊ6ÜDñ÷vR∆ÊˆFU“íì∞¢6ˆÁ7Bñ˜WGV&U∆ñW'3÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vó&VB◊ñ˜WGV&U“ñg&÷Rrí∆g&÷S”Â∂g&÷RÊ6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“ríÊFF6WBÊ6ÜD÷W76vTñB∆g&÷U“íì∞¢∆ˆrÊñÊÊW$ÖD‘√◊7FFRÊ÷W76vW2Ê÷Ü÷W76vS”Á∞¢6ˆÁ7B˜v„÷÷W76vTó4÷ñÊRÜ÷W76vRì∞¢6ˆÁ7B6Â&V7C◊&V7FñˆÁ4VÊ&∆VBbb÷W76vRÁVÁ6VÁEˆC∞¢6ˆÁ7B7FñˆÁ3“÷W76vRÁVÁ6VÁEˆCÚrF&ñÊFWÉ“#"&ñ÷Ü7˜W“&Fñ∆ˆr"&ñ÷∆&V√“$Üˆ∆B˜"&W72VÁFW"f˜"÷W76vR7FñˆÁ2‚"FF÷÷W76vR÷7FñˆÁ3“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r"s¢rs∞¢6ˆÁ7B˜&ñvñÊ√÷÷W76vRÁ&W«ï˜FıˆñCÚá7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””’7G&ñÊrÜ÷W76vRÁ&W«ï˜FıˆñBíó«∆÷W76vRÁ&W«íì¶ÁV∆√∞¢6ˆÁ7BV˜FS÷÷W76vRÁ&W«ï˜FıˆñBbb÷W76vRÁVÁ6VÁEˆC¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷ßV◊÷6ÜB◊&W«ì“"r∂W66TÖD‘¬Ü÷W76vRÁ&W«ï˜FıˆñBí≤r#‚r∂W66TÖD‘¬Ü6ÜE&W«î∆&V¬Ü˜&ñvñÊ¬íí≤s¬ˆ'WGFˆ„‚s¢rs∞¢6ˆÁ7BWFÜ˜$ñC÷÷W76vRÊWFÜ˜%ˆñG«∆÷W76vRÁW6W%ˆñG«∆÷W76vRÁ6VÊFW%ˆñC∞¢6ˆÁ7BWFÜ˜$Ê÷S÷W66TÖD‘¬Ü÷W76vRÁW6W&Ê÷W«¬t÷V÷&W"rì∞¢6ˆÁ7BWFÜ˜#÷WFÜ˜$ñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷÷W76vR÷WFÜ˜""FF÷6ÜB◊&ˆfñ∆S“"r∂W66TÖD‘¬ÜWFÜ˜$ñBí≤r#‚r∂WFÜ˜$Ê÷R≤s¬ˆ'WGFˆ„‚s¶WFÜ˜$Ê÷S∞¢&WGW&‚s∆'Fñ6∆R6∆73“&÷W76vR÷'V&&∆Rr≤Ü˜v„Úr÷W76vR÷˜v‚s¢rrí≤r"FF÷6ÜB÷÷W76vR÷ñC“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r"r≤Ü7FñˆÁ7«¬rF&ñÊFWÉ“"”"rí≤s„∆Fób6∆73“&÷WF#‚r∂6ˆ◊7D÷V÷&W$fF$÷&∑WÜ÷W76vRÊfF%˜W&¬∆WFÜ˜$ñB∆÷W76vRÁW6W&Ê÷Rí∂WFÜ˜"∂î&˜D&FvRÜ÷W76vRí≤r+rr∂W66TÖD‘¬ÜÊWrFFRÜ÷W76vRÊ7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬ˆFóc‚r∑V˜FR∞¢Ü÷W76vRÁVÁ6VÁEˆCÚs«6∆73“&ÜñÁB÷W76vR◊VÁ6VÁB#‰÷W76vRVÁ6VÁC¬˜‚r¶÷W76vRÊñ÷vU˜FÉÚs∆Fób6∆73“&6ÜB÷ñ÷vR"FF÷6ÜB÷ñ÷vS“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬#‰∆ˆBr≤Ü÷W76vRÊ&ˆGì””“t7W7Fˆ“7Fñ6∂W"sÚw7Fñ6∂W"s¶6ÜDñ÷vT∆&V¬Ü÷W76vRÊñ÷vU˜FÇíí≤s¬ˆ'WGFˆ„„¬ˆFóc‚s¶÷W76vRÁfˆñ6U˜FÉÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊∆í◊fˆñ6S“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#Ó)kb∆ífˆñ6R6∆ó¬ˆ'WGFˆ„‚s¶6ÜE7Fñ6∂W$÷&∑WÜ÷W76vRíí∞¢Ç÷W76vRÁVÁ6VÁEˆCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷˜V‚÷6ÜB◊&W«ìÂ&W«ì¬ˆ'WGFˆ„‚s¢rrí∞¢Ç˜v‚bb÷W76vRÁVÁ6VÁEˆCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷˜V‚÷÷W76vR÷˜FñˆÁ2&ñ÷Ü7˜W“&Fñ∆ˆr"&ñ÷∆&V√“$÷W76vR˜FñˆÁ2#Ó(∫Û¬ˆ'WGFˆ„‚s¢rrí∞¢Ü6Â&V7CÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷˜V‚÷÷W76vR◊&V7FñˆÁ3Â&V7C¬ˆ'WGFˆ„‚«7‚FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG3“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#‚r∑&V7Fñˆ‰6˜VÁD÷&∑WÜ÷W76vRÊñBí≤s¬˜7„‚s¢rrí≤s¬ˆ'Fñ6∆S‚s∞¢“íÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí6ÜB÷V◊Gí#‰ÊÚ÷W76vW2ñWB‚6íÜV∆∆ÚFÚ7F'BFÜR6ˆÁfW'6Fñˆ‚„¬ˆFóc‚s∞¢f˜"Ü6ˆÁ7B∂ñB∆VFñı“ˆb∆ññÊró∞¢6ˆÁ7B'WGFˆ„÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊∆í◊fˆñ6S“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbÜ'WGFˆ‚ñ'WGFˆ‚Á&W∆6UvóFÇÜVFñÚì∞¢V«6R&V∆V6Ufˆñ6U∆ñW"ÜVFñÚì∞¢–¢f˜"Ü6ˆÁ7B∂ñB∆ÊˆFU“ˆbñ÷vW2ó∞¢6ˆÁ7B∆6VÜˆ∆FW#÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷ñ÷vS“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbá∆6VÜˆ∆FW"ó∆6VÜˆ∆FW"Á&W∆6UvóFÇÜÊˆFRì∞¢V«6R&V∆V6T6ÜDñ÷vRÜÊˆFRì∞¢–¢ñbávó&VDˆ∆FW$÷W76vW2ÁFá&VC””◊7FFRÊ7FófUFá&VBbgvó&VDˆ∆FW$÷W76vW2Ê÷˜&Ró∞¢6ˆÁ7Bˆ∆FW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂ˆ∆FW"ÁGóS“v'WGFˆ‚s∂ˆ∆FW"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂ˆ∆FW"ÊñC“wvó&VDˆ∆FW$÷W76vW4'WGFˆ‚s∂ˆ∆FW"ÁFWáD6ˆÁFVÁC“t∆ˆBˆ∆FW"÷W76vW2s∂ˆ∆FW"ÊFó6&∆VC◊vó&VDˆ∆FW$÷W76vW2Ê'W7ì∂ˆ∆FW"ÊˆÊ6∆ñ6≥÷∆ˆEvó&VDˆ∆FW$÷W76vW3∂∆ˆrÁ&WVÊBÜˆ∆FW"ì∞¢–¢f˜"Ü6ˆÁ7B∂ñB∆g&÷U“ˆbñ˜WGV&U∆ñW'2ó∞¢6ˆÁ7B'WGFˆ„÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66RÜñBí≤r%“∂FF÷∆ˆB◊ñ˜WGV&U“rì∞¢ñbÜ'WGFˆ‚bfg&÷RÊFF6WBÁvó&VEñ˜WGV&TñC””÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊vó&VB◊ñ˜WGV&U“ríÊFF6WBÁvó&VEñ˜WGV&Rñ'WGFˆ‚Á&W∆6UvóFÇÜg&÷Rì∞¢–¢&ñÊD6ÜE&ˆfñ∆W2Ü∆ˆrì∞¢&ñÊEvó&VEñ˜UGV&RÜ∆ˆrì∞¢ñbÜ÷ˆFS””“w&WVÊBrñ∆ˆrÁ67&ˆ∆≈F˜÷ˆ∆EF˜∂∆ˆrÁ67&ˆ∆ƒÜVñváB÷ˆ∆DÜVñváC∞¢V«6RñbÜD&˜GFˆ◊«∆÷ˆFS””“v&˜GFˆ“rñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢V«6R∆ˆrÁ67&ˆ∆≈F˜÷ˆ∆EF˜∞¢∆ˆrÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇv6ÜB÷ñ÷vW2◊&VÊFW&VBríì∞¢ñbá&V7FñˆÁ4VÊ&∆VBófˆñB&Vg&W6Ñ÷W76vU&V7FñˆÁ2Çì∞ß–¶gVÊ7Fñˆ‚÷&µFá&VD÷W76vUVÁ6VÁBÜñB∆Bó∞¢f˜"Ü6ˆÁ7BóFV“ˆb7FFRÊ÷W76vW2ó∞¢ñbÖ7G&ñÊrÜóFV“ÊñBì””’7G&ñÊrÜñBíó∂óFV“Ê&ˆGì“rs∂óFV“ÁVÁ6VÁEˆC÷C∑–¢ñbÖ7G&ñÊrÜóFV“Á&W«ìÚÊñBì””’7G&ñÊrÜñBíñóFV“Á&W«ì◊∂ñB«VÁ6VÁEˆC¶G”∞¢–¢ñbÖ7G&ñÊrÜ6ÜE&W«ïF&vWCÚÊñBì””’7G&ñÊrÜñBíó∂6ÜE&W«ïF&vWC÷ÁV∆√∑&VÊFW$6ÜE&W«ïF&vWBÇì∑–¢&VÊFW%Fá&VD÷W76vW2Çì∞ß–¶7ñÊ2gVÊ7Fñˆ‚VÁ6VÊEFá&VD÷W76vRÜñBó∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””’7G&ñÊrÜñBíì∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VC∞¢ñbÇFá&VG«¬÷W76vW«¬÷W76vTó4÷ñÊRÜ÷W76vRó«∆÷W76vRÁVÁ6VÁEˆBó&WGW&„∞¢ñbÇvóBvó&VDFñ∆ˆrÇuVÁ6VÊBFÜó2÷W76vRf˜"WfW'ñˆÊRñ‚FÜR6ÜCÚró««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2ÇwVÁ6VÊEˆ◊ïˆ÷W76vRr«∑˜Fá&VEˆñCßFá&VB«ˆ÷W76vUˆñC¶ñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá7FFRÊ7FófUFá&VC””◊Fá&VBñ÷&µFá&VD÷W76vUVÁ6VÁBÜñB∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇíì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚6ÜDñ÷vU&W˜'E&WfñWráFÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÊF˜vÊ∆ˆBáFÇì∞¢ñbÜW'&˜'«¬FFóFá&˜rW'&˜'«∆ÊWrW'&˜"Çtñ÷vRVÊfñ∆&∆R‚rì∞¢6ˆÁ7BW&√’U$¬Ê7&VFTˆ&¶V7EU$¬ÜFFì∞¢G'ó∞¢6ˆÁ7Bñ÷vS÷ÊWrñ÷vRÇì∞¢ñ÷vRÁ7&3◊W&√∞¢vóBñ÷vRÊFV6ˆFRÇì∞¢6ˆÁ7B66∆S‘÷FÇÊ÷ñ‚É√#BÙ÷FÇÊ÷ÇÜñ÷vRÊÊGW&≈vñGFÇ∆ñ÷vRÊÊGW&ƒÜVñváBíì∞¢6ˆÁ7B6Áf3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6Áf2rì∞¢6Áf2ÁvñGFÉ‘÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBÜñ÷vRÊÊGW&≈vñGFÇß66∆Ríì∞¢6Áf2ÊÜVñváC‘÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBÜñ÷vRÊÊGW&ƒÜVñváBß66∆Ríì∞¢6ˆÁ7B6ˆÁFWáC÷6Áf2ÊvWD6ˆÁFWáBÇs&Brì∞¢6ˆÁFWáBÊfñ∆≈7Gñ∆S“r6ffbs∞¢6ˆÁFWáBÊfñ∆≈&V7BÉ√∆6Áf2ÁvñGFÇ∆6Áf2ÊÜVñváBì∞¢6ˆÁFWáBÊG&tñ÷vRÜñ÷vR√√∆6Áf2ÁvñGFÇ∆6Áf2ÊÜVñváBì∞¢6ˆÁ7B&WfñWs÷6Áf2ÁFÙFFU$¬Çvñ÷vRˆßVrr√„Çì∞¢&WGW&‚&W˜'E67&VVÁ6Ü˜EGFW&‚ÁFW7Bá&WfñWrì˜&WfñWs¶ÁV∆√∞¢÷fñÊ∆«ó∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬áW&¬ì∞¢–ß–¶gVÊ7Fñˆ‚˜V‰6ÜD÷W76vTf∆rÜ÷W76vRó∞¢6ˆÁ7BñC÷÷W76vRÊñC∞¢6ˆÁ7B7V&¶V7C÷÷W76vRÊñ÷vU˜FÉÚtñ÷vRs¢t÷W76vRs∞¢6ˆÁ7BFñ∆ˆr“˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇtf∆rr∑7V&¶V7B¬ ¢∆f˜&”‡¢∆∆&V¬6∆73“&fñV∆B#Â&V6ˆ„«6V∆V7BÊ÷S“&6FVv˜'í"&WVó&VC‡¢∆˜Fñˆ‚f«VS“""6V∆V7FVBFó6&∆VC‰6Üˆ˜6R&V6ˆ„¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„‰Ü&76÷VÁB˜"'V∆«ññÊs¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„‰ÜFR7VV6É¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„‰ñÊ&˜&ñFR6ˆÁFVÁC¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„‰˜FÜW"fñˆ∆Fñˆ„¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„Â6WáV¬Ü&76÷VÁBÙ÷ó66ˆÊGV7C¬ˆ˜Fñˆ„‡¢∆˜Fñˆ„Â7”¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢∆∆&V¬6∆73“&fñV∆B#‰FFóFñˆÊ¬FWFñ«2Ü˜FñˆÊ¬ì«FWáF&VÊ÷S“&FWFñ«2"÷Ü∆VÊwFÉ“#C"&˜w3“#B#„¬˜FWáF&V„¬ˆ∆&V√‡¢G∂÷W76vRÊñ÷vU˜FÉÚs«6∆73“&ÜñÁB#‰‚ñ÷vR&WfñWrvñ∆¬&RñÊ6«VFVBvÜV‚fñ∆&∆R‚ñ˜R6‚«6Ú&˜fñFR67&VVÁ6Ü˜B„¬˜‚s¢rw–¢G∑&W˜'E67&VVÁ6Ü˜DfñV∆G”«&ˆ∆S“'7FGW2#„¬˜‡¢∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊB&W˜'C¬ˆ'WGFˆ„‡¢¬ˆf˜&”Êì∞¢6ˆÁ7Bf˜&““Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7B'WGFˆ‚“f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW2“f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B&W˜'FW"“7FFRÁW6W#ÚÊñC∞¢f˜&“ÊˆÁ7V&÷óB“7ñÊ2WfVÁB”‚∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VB«¬&W˜'FW"«¬7FFRÁW6W#ÚÊñB”“&W˜'FW"í&WGW&„∞¢6ˆÁ7B&V6ˆ‚“∂f˜&“ÊV∆V÷VÁG2Ê6FVv˜'íÁf«VR¬f˜&“ÊV∆V÷VÁG2ÊFWFñ«2Áf«VRÁG&ñ“Çï“Êfñ«FW"Ñ&ˆˆ∆V‚íÊ¶ˆñ‚Çu∆Â∆‚rì∞¢'WGFˆ‚ÊFó6&∆VB“G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁB“u6VÊFñÊr&W˜'N(
bs∞¢G'í∞¢∆WB67&VVÁ6Ü˜EˆFF÷vóB&VE&W˜'E67&VVÁ6Ü˜BÜf˜&“ì∞¢ñbÇFñ∆ˆrÊ˜VÁ««7FFRÁW6W#ÚÊñB”◊&W˜'FW"ó&WGW&„∞¢ñbÇ67&VVÁ6Ü˜EˆFFbf÷W76vRÊñ÷vU˜FÇó∞¢67&VVÁ6Ü˜EˆFF÷vóB6ÜDñ÷vU&W˜'E&WfñWrÜ÷W76vRÊñ÷vU˜FÇíÊ6F6ÇÇÇì”ÊÁV∆¬ì∞¢–¢ñbÇFñ∆ˆrÊ˜VÁ««7FFRÁW6W#ÚÊñB”◊&W˜'FW"ó&WGW&„∞¢6ˆÁ7B∂W'&˜'““vóB6"Êg&ˆ“Çv÷V÷&W%˜&ˆfñ∆U˜&W˜'G2ríÊñÁ6W'Bá∂÷W76vUˆñC¶ñB¬&V6ˆ‚¬67&VVÁ6Ü˜EˆFF“ì∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢ñbÜFñ∆ˆrÊ˜V‚íFñ∆ˆrÊ6∆˜6RÇì∞¢ñbá7FFRÁW6W#ÚÊñB””“&W˜'FW"íFˆ7Bá7V&¶V7B≤rf∆vvVBf˜"&WfñWr‚rì∞¢“6F6ÇÜW'&˜"í∞¢ñbÇFñ∆ˆrÊ˜V‚«¬7FFRÁW6W#ÚÊñB”“&W˜'FW"í&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁB“W'&˜"Ê6ˆFR””“s#3SRrÚuñ˜R«&VGíf∆vvVBFÜó2r∑7V&¶V7BÁFÙ∆˜vW$66RÇí≤rf˜"&WfñWr‚r¢W'&˜%FWáBÜW'&˜"ì∞¢'WGFˆ‚ÊFó6&∆VB“f«6S∞¢–¢”∞ß–†¶gVÊ7Fñˆ‚˜V‰÷W76vT7FñˆÁ2Ü'V&&∆Ró∞¢6ˆÁ7BñC÷'V&&∆RÊFF6WBÊ÷W76vT7FñˆÁ2«Fá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÇ'V&&∆SÚÊó46ˆÊÊV7FVG«¬÷W76vW«∆÷W76vRÁVÁ6VÁEˆG«¬BÇv÷W76vT7FñˆÁ2ríó&WGW&„∞¢6ˆÁ7B6Â&V7C÷÷W76vU&V7FñˆÁ4VÊ&∆VBÇí∆˜v„÷÷W76vTó4÷ñÊRÜ÷W76vRì∞†¢6ˆÁ7B6V∆V7FVC÷ÊWr6WBÇÜ÷W76vU&V7Fñˆ‰6˜VÁG2ÊvWBÜñBó«≈µ“íÊfñ«FW"á&˜s”Á&˜rÊ÷ñÊRíÊ÷á&˜s”Á&˜rÁ&V7Fñˆ‚íì∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v÷W76vT7FñˆÁ2s∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v÷W76vT7FñˆÁ5FóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“&÷W76vT7FñˆÁ5FóF∆R#‰÷W76vR7FñˆÁ3¬ˆÉ#„∆f˜&“÷WFÜˆC“&Fñ∆ˆr#‚r∞¢s∆'WGFˆ‚GóS“'7V&÷óB"6∆73“&vÜ˜7B"f«VS“'&W«í"WFˆfˆ7W3Â&W«ì¬ˆ'WGFˆ„‚r∞¢Ü6Â&V7CÚs«Â&V7BFÚ÷W76vS¬˜‚r¥ˆ&¶V7BÊVÁG&ñW2Ñ‘U54tUı$T5DîÙÂ2íÊ÷ÇÖ∑&V7Fñˆ‚∆V÷ˆ¶ï“ì”‡¢s∆'WGFˆ‚GóS“'7V&÷óB"6∆73“&vÜ˜7B"f«VS“'&V7C¢r∑&V7Fñˆ‚≤r"&ñ÷∆&V√“"r∑&V7Fñˆ‚≤r"&ñ◊&W76VC“"r∑6V∆V7FVBÊÜ2á&V7Fñˆ‚í≤r#‚r∂V÷ˆ¶í≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrì¢rrí∞¢Ü˜v‚bb÷W76vRÁfˆñ6U˜FÇbb÷W76vRÊñ÷vU˜FÉÚs∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&VFóB#‰VFóB÷W76vS¬ˆ'WGFˆ„‚s¢rrí∞¢Ü˜v„Ús∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“'VÁ6VÊB#ÂVÁ6VÊC¬ˆ'WGFˆ„‚s¢s∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&f∆r#‰f∆rr≤Ü÷W76vRÊñ÷vU˜FÉÚtñ÷vRs¢t÷W76vRrí≤s¬ˆ'WGFˆ„‚rí∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&6Ê6V¬#‰6Ê6V√¬ˆ'WGFˆ„„¬ˆf˜&”‚s∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÁF&vWC””÷Fñ∆ˆrñFñ∆ˆrÊ6∆˜6RÇì∑“ì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∞¢6ˆÁ7B7Fñˆ„÷Fñ∆ˆrÁ&WGW&Âf«VS∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢ñbÜ'V&&∆RÊó46ˆÊÊV7FVBñ'V&&∆RÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢ñbá7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢6ˆÁ7B7W'&VÁC◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÜ7Fñˆ„””“w&W«írbf7W'&VÁBbb7W'&VÁBÁVÁ6VÁEˆBbbBÇv÷W76vT&ˆGíríó∞¢6ÜE&W«ïF&vWC÷7W'&VÁC∞¢&VÊFW$6ÜE&W«ïF&vWBÇì∞¢BÇv÷W76vT&ˆGíríÊfˆ7W2Çì∞¢–¢ñbÜ7Fñˆ‚Á7F'G5vóFÇÇw&V7C¢ríbf7W'&VÁBbb7W'&VÁBÁVÁ6VÁEˆBó∞¢6ˆÁ7B&V7Fñˆ„÷7Fñˆ‚Á6∆ñ6RÉbì∞¢fˆñB6WD÷W76vU&V7Fñˆ‚ÜñB«&V7Fñˆ‚«6V∆V7FVBÊÜ2á&V7Fñˆ‚íì∞¢–¢ñbÜ7Fñˆ„””“vVFóBrbf7W'&VÁBbb7W'&VÁBÁVÁ6VÁEˆBbb7W'&VÁBÁfˆñ6U˜FÇbb7W'&VÁBÊñ÷vU˜FÇófˆñBVFóDWFÜ˜&VEFWáBÇv÷W76vRr∆ñB∆7W'&VÁBÊ&ˆGíì∞¢ñbÜ7Fñˆ„””“wVÁ6VÊBrófˆñBVÁ6VÊEFá&VD÷W76vRÜñBì∞¢ñbÜ7Fñˆ„””“vf∆rrbf7W'&VÁBbb7W'&VÁBÁVÁ6VÁEˆBbb÷W76vTó4÷ñÊRÜ7W'&VÁBíñ˜V‰6ÜD÷W76vTf∆rÜ7W'&VÁBì∞¢“«∂ˆÊ6SßG'VW“ì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–¶gVÊ7Fñˆ‚GF6Ñ÷W76vT7FñˆÁ2Ü∆ˆró∞¢GF6ÑÜˆ∆D7FñˆÁ2Ü∆ˆr¬u∂FF÷÷W76vR÷7FñˆÁ5“r∆˜V‰÷W76vT7FñˆÁ2«G'VRì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BV˜FS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷ßV◊÷6ÜB◊&W«ï“rì∞¢ñbáV˜FRó∑fˆñBßV◊FÙ6ÜE&W«íÜ∆ˆr«V˜FRÊFF6WBÊßV◊6ÜE&W«íì∑&WGW&„∑–¢6ˆÁ7B&W«î'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚÷6ÜB◊&W«ï“rì∞¢ñbá&W«î'WGFˆ‚ó∞¢6ˆÁ7BñC◊&W«î'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“ríÊFF6WBÊ6ÜD÷W76vTñC∞¢6ˆÁ7B˜&ñvñÊ√◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÜ˜&ñvñÊ¬bb˜&ñvñÊ¬ÁVÁ6VÁEˆBbbBÇv÷W76vT&ˆGíríó∞¢6ÜE&W«ïF&vWC÷˜&ñvñÊ√∞¢&VÊFW$6ÜE&W«ïF&vWBÇì∞¢BÇv÷W76vT&ˆGíríÊfˆ7W2Çì∞¢–¢&WGW&„∞¢–¢6ˆÁ7Bñ6∂W#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚÷÷W76vR◊&V7FñˆÁ5“¬∂FF÷˜V‚÷÷W76vR÷˜FñˆÁ5“rì∞¢ñbáñ6∂W"ó∂˜V‰÷W76vT7FñˆÁ2áñ6∂W"Ê6∆˜6W7BÇu∂FF÷÷W76vR÷7FñˆÁ5“ríì∑&WGW&„∑–¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷W76vR◊&V7FñˆÂ“rì∞¢ñbÜ'WGFˆ‚ófˆñB6WD÷W76vU&V7Fñˆ‚Ü'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG5“ríÊFF6WBÊ÷W76vU&V7Fñˆ‰6˜VÁG2¿¢'WGFˆ‚ÊFF6WBÊ÷W76vU&V7Fñˆ‚∆'WGFˆ‚ÊvWDGG&ñ'WFRÇv&ñ◊&W76VBrì””“wG'VRrì∞¢“ì∞ß–¶gVÊ7Fñˆ‚GF6ÑÜˆ∆D7FñˆÁ2á66˜R«6V∆V7F˜"∆˜V‚∆ñvÊ˜&T6ˆÁG&ˆ«3÷f«6Ró∞¢6ˆÁ7BF&vWC÷WfVÁC”ÊñvÊ˜&T6ˆÁG&ˆ«2bfWfVÁBÁF&vWBÊ6∆˜6W7BÇ&'WGFˆ‚∆∆ñÁWB«FWáF&V«6V∆V7B∆∆&V¬"ìˆÁV∆√¶WfVÁBÁF&vWBÊ6∆˜6W7Bá6V∆V7F˜"ì∞¢∆WB&W73÷ÁV∆√∞¢6ˆÁ7B6Ê6V√“Çì”Á∞¢ñbá&W72ñ6∆V%Fñ÷V˜WBá&W72ÁFñ÷W"ì∞¢&W73÷ÁV∆√∞¢”∞¢66˜RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”Á∞¢6Ê6V¬Çì∞¢ñbÇWfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆Ró&WGW&„∞¢&W73◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ«ì¶WfVÁBÊ6∆ñVÁEí«Fñ÷W#ß6WEFñ÷V˜WBÇÇì”Á∞¢6Ê6V¬Çì∞¢˜V‚Ü'V&&∆Rì∞¢“√Só”∞¢“ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&÷˜fRr∆WfVÁC”Á∞¢ñbá&W72bfWfVÁBÁˆñÁFW$ñC””◊&W72ÊñBbd÷FÇÊáó˜BÜWfVÁBÊ6∆ñVÁEÇ◊&W72ÁÇ∆WfVÁBÊ6∆ñVÁEí◊&W72Áíì„ñ6Ê6V¬Çì∞¢“ì∞¢f˜"Ü6ˆÁ7BÊ÷Rˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬wˆñÁFW&∆VfRr¬w67&ˆ∆¬r¬vG&w7F'Bu“ó66˜RÊFDWfVÁD∆ó7FVÊW"ÜÊ÷R∆6Ê6V¬ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"Çv6ˆÁFWáF÷VÁRr∆WfVÁC”Á∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆Ró&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6Ê6V¬Çì∞¢˜V‚Ü'V&&∆Rì∞¢“ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆W«¬≤tVÁFW"r¬rr¬t6ˆÁFWáD÷VÁRu“ÊñÊ6«VFW2ÜWfVÁBÊ∂WííbbÜWfVÁBÁ6ÜñgD∂WíbfWfVÁBÊ∂Wì””“tcríó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6Ê6V¬Çì∞¢˜V‚Ü'V&&∆Rì∞¢“ì∞ß–¶6ˆÁ7BdÙî4UÙ%T4¥UC“v6ÜB◊fˆñ6R÷6∆ó2s∞¶6ˆÁ7BdÙî4UÙdı$‘E3◊∞¢vVFñÚ˜vV&“s¢wvV&“r¬vVFñÚˆˆvrs¢vˆvrr¬vVFñÚˆ◊Bs¢v”Fpß”∞¶6ˆÁ7BdÙî4UÙƒî‘ïC”R£#B£#C∞¶gVÊ7Fñˆ‚&V∆V6Ufˆñ6U∆ñW"ÜVFñÚó∞¢VFñÚÁW6RÇì∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬ÜVFñÚÁ7&2ì∞¢VFñÚÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞ß–¶7ñÊ2gVÊ7Fñˆ‚∆ïfˆñ6T6∆óÜ'WGFˆ‚∆∆ˆr«Fá&VBó∞¢6ˆÁ7BñC÷'WGFˆ‚ÊFF6WBÁ∆ïfˆñ6S∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÇ÷W76vSÚÁfˆñ6U˜Fá«∆÷W76vRÁVÁ6VÁEˆG««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrfˆñ6R6∆ó(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“ÖdÙî4UÙ%T4¥UBíÊF˜vÊ∆ˆBÜ÷W76vRÁfˆñ6U˜FÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ∆ˆrÊó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊Fá&VG«¿¢7FFRÊ÷W76vW2Á6ˆ÷RÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBbbóFV“ÁVÁ6VÁEˆBíó&WGW&„∞¢6ˆÁ7BF&vWC÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊∆í◊fˆñ6S“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbÇF&vWBó&WGW&„∞¢6ˆÁ7BVFñÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvVFñÚrì∞¢VFñÚÊ6ˆÁG&ˆ«3◊G'VS∞¢VFñÚÁ&V∆ˆC“v÷WFFFs∞¢VFñÚÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬ufˆñ6R6∆órì∞¢VFñÚÊFF6WBÁfˆñ6T÷W76vS÷ñC∞¢6ˆÁ7BWáFVÁ6ñˆ„÷÷W76vRÁfˆñ6U˜FÇÁ7∆óBÇr‚ríÁ˜ÇíÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7B÷ñ÷S‘ˆ&¶V7BÊ∂Wó2ÖdÙî4UÙdı$‘E2íÊfñÊBáGóS”ÂdÙî4UÙdı$‘E5∑GóU”””÷WáFVÁ6ñˆ‚ì∞¢VFñÚÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬Ü÷ñ÷SˆÊWr&∆ˆ"Ö∂FF“«∑GóS¶÷ñ÷W“ì¶FFì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆ñ&6≤s∑÷6F6ÇÜRó∑◊–¢VFñÚÊ◊WFVC÷f«6S∂VFñÚÁfˆ«V÷S”∞¢«ïvó&VDVFñÚÜVFñÚì∞¢VFñÚÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∑Fˆ7BÇuFÜó2fˆñ6R6∆ó6˜V∆BÊ˜B&RFV6ˆFVB‚G'í&V6˜&FñÊrÊWr6∆ó‚rì∑“«∂ˆÊ6SßG'VW“ì∞¢F&vWBÁ&W∆6UvóFÇÜVFñÚì∞¢G'ó∂vóBVFñÚÁ∆íÇì∑÷6F6ÇÜW'"ó∑Fˆ7BÜW'"ÊÊ÷S””“tÊ˜D∆∆˜vVDW'&˜"sÚuF∆íˆ‚FÜRVFñÚ∆ñW"FÚ∆ó7FV‚‚s¢ufˆñ6R∆ñ&6≤fñ∆VB‚F∆íFÚ&WG'í‚rì∑–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ'WGFˆ‚Êó46ˆÊÊV7FVBó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“~)kb∆ífˆñ6R6∆ós∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢–ß–¶gVÊ7Fñˆ‚GF6Öfˆñ6U&V6˜&FW"áÊV¬∆∆ˆr«Fá&VBó∞¢6ˆÁ7B&V6˜&C◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊&V6˜&B◊fˆñ6U“rì∞¢6ˆÁ7B7FGW3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊fˆñ6R◊7FGW5“rì∞¢6ˆÁ7B&WfñWs◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊fˆñ6R◊&WfñWu“rì∞¢6ˆÁ7B∆ñW#◊&WfñWrÁVW'ï6V∆V7F˜"ÇvVFñÚrì∞¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∑7FGW2ÁFWáD6ˆÁFVÁC“tVFñÚ&WfñWr6˜V∆BÊ˜B&R∆ñVB‚Fó66&BÊB&V6˜&Bvñ‚‚s∑“ì∞¢6ˆÁ7B6VÊC◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF◊6VÊB◊fˆñ6U“rì∞¢6ˆÁ7BFó66&C◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷Fó66&B◊fˆñ6U“rì∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆÊÊV7FVC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢∆WB&V6˜&FW#÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷V˜WC÷ÁV∆¬∆G&gC÷ÁV∆√∞¢6ˆÁ7B&V∆V6T÷ñ3“Çì”Á∞¢6∆V%Fñ÷V˜WBáFñ÷V˜WBì∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢7G&V”÷ÁV∆√∞¢”∞¢6ˆÁ7B6∆V$G&gC“Çì”Á∞¢ñbÜG&gBïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬ÜG&gBÁ&WfñWrì∞¢∆ñW"ÁW6RÇì∞¢∆ñW"Á&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢G&gC÷ÁV∆√∞¢&WfñWrÊÜñFFV„◊G'VS∞¢”∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáÊV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró&V6˜&FW"Á7F˜Çì∞¢&V∆V6T÷ñ2Çì∞¢6∆V$G&gBÇì∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬ÇvVFñı∂FF◊fˆñ6R÷÷W76vU“ríÊf˜$V6Çá&V∆V6Ufˆñ6U∆ñW"ì∞¢“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÇBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊∆í◊fˆñ6U“rì∞¢ñbÜ'WGFˆ‚bb'WGFˆ‚ÊFó6&∆VBófˆñB∆ïfˆñ6T6∆óÜ'WGFˆ‚∆∆ˆr«Fá&VBì∞¢“ì∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñ«¬vñÊF˜r‰÷VFñ&V6˜&FW"ó∞¢&V6˜&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“ufˆñ6R&V6˜&FñÊró2VÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚s∞¢–¢&V6˜&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró∞¢&V6˜&BÊFó6&∆VC◊G'VS∞¢&V6˜&FW"Á7F˜Çì∞¢&WGW&„∞¢–¢&V6˜&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆∆˜r÷ñ7&˜ÜˆÊR66W72FÚ&V6˜&B‚s∞¢G'ó∞¢∆ñW"ÁW6RÇì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆í÷ÊB◊&V6˜&Bs∑÷6F6ÇÜRó∑◊–¢7G&V”÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VW“ì∞¢ñbÇ7G&V“ÊvWDVFñıG&6∑2ÇíÁ6ˆ÷RáG&6≥”ÁG&6≤ÊVÊ&∆VBbgG&6≤Á&VGï7FFS””“v∆ófRríóFá&˜rÊWrW'&˜"ÇtÊÚ7FófR÷ñ7&˜ÜˆÊRG&6≤rì∞¢ñbÇ6ˆÊÊV7FVBÇíó∑&V∆V6T÷ñ2Çì∑&WGW&„∑–¢6ˆÁ7B&VfW'&VC’≤vVFñÚˆ◊Br¬vVFñÚ˜vV&”∂6ˆFV73÷˜W2r¬vVFñÚˆˆvs∂6ˆFV73÷˜W2u“ÊfñÊBáGóS”‰÷VFñ&V6˜&FW"Êó5GóU7W˜'FVBáGóRíì∞¢&V6˜&FW#÷ÊWr÷VFñ&V6˜&FW"á7G&V“«&VfW'&VC˜∂÷ñ÷UGóSß&VfW'&VG”ßVÊFVfñÊVBì∞¢6ˆÁ7B6áVÊ∑3’µ”∞¢∆WBfñ∆VC÷f«6S∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"ÇvFFfñ∆&∆Rr∆WfVÁC”Á∂ñbÜWfVÁBÊFFÁ6ó¶Rñ6áVÊ∑2ÁW6ÇÜWfVÁBÊFFì∑“ì∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∞¢fñ∆VC◊G'VS∑&V∆V6T÷ñ2Çì∞¢ñbÜ6ˆÊÊV7FVBÇíó∑&V6˜&BÁFWáD6ˆÁFVÁC“u&V6˜&Bfˆñ6R6∆ós∑&V6˜&BÊFó6&∆VC÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6˜&FñÊrfñ∆VB‚G'ívñ‚‚s∑–¢“«∂ˆÊ6SßG'VW“ì∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"Çw7F˜r¬Çì”Á∞¢6ˆÁ7B&V6˜&FVD÷ñ÷S◊&V6˜&FW#ÚÊ÷ñ÷UGóS∞¢&V∆V6T÷ñ2Çì∞¢&V6˜&FW#÷ÁV∆√∞¢ñbÇ6ˆÊÊV7FVBÇó«∆fñ∆VBó&WGW&„∞¢6ˆÁ7B÷ñ÷S“Ü6áVÊ∑5≥”ÚÁGóW««&V6˜&FVD÷ñ÷W««&VfW'&VG«¬rríÁ7∆óBÇs≤rï≥“ÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7BWáFVÁ6ñˆ„’dÙî4UÙdı$‘E5∂÷ñ÷U”∞¢6ˆÁ7B6∆ó÷ÊWr&∆ˆ"Ü6áVÊ∑2«∑GóS¶÷ñ÷W“ì∞¢&V6˜&BÁFWáD6ˆÁFVÁC“u&V6˜&Bfˆñ6R6∆ós∞¢ñbÇWáFVÁ6ñˆÁ«¬6∆óÁ6ó¶W«∆6∆óÁ6ó¶SÂdÙî4UÙƒî‘ïBó∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“uFÜó2&V6˜&FñÊr6˜V∆BÊ˜B&RW6VB‚G'í6Ü˜'FW"6∆ó‚s∞¢&WGW&„∞¢–¢G&gC◊∂6∆ó«&WfñWs•U$¬Ê7&VFTˆ&¶V7EU$¬Ü6∆óí«FÉßFá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ‚«W∆ˆFVC¶f«6W”∞¢∆ñW"Ê◊WFVC÷f«6S∑∆ñW"Áfˆ«V÷S”∞¢∆ñW"Á7&3÷G&gBÁ&WfñWs∑∆ñW"Ê∆ˆBÇì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆ñ&6≤s∑÷6F6ÇÜRó∑◊–¢&WfñWrÊÜñFFV„÷f«6S∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WfñWrñ˜W"fˆñ6R6∆ó&Vf˜&R6VÊFñÊr‚s∞¢“«∂ˆÊ6SßG'VW“ì∞¢&V6˜&FW"Á7F'BÇì∞¢&V6˜&BÁFWáD6ˆÁFVÁC“u7F˜&V6˜&FñÊrs∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&V6˜&FñÊr+rWFÚc6V6ˆÊG2s∞¢Fñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”Á∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró∑&V6˜&BÊFó6&∆VC◊G'VS∑&V6˜&FW"Á7F˜Çì∑–¢“√cì∞¢÷6F6ÇÜW'&˜"ó∞¢&V∆V6T÷ñ2Çì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜"ÊÊ÷S””“tÊ˜D∆∆˜vVDW'&˜"sÚt÷ñ7&˜ÜˆÊR66W72v2FVÊñVB‚s¢t6˜V∆BÊ˜B7F'B&V6˜&FñÊr‚s∞¢–¢–¢“ì∞¢Fó66&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6∆V$G&gBÇì∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢“ì∞¢6VÊBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbÇG&gG««6VÊBÊFó6&∆VG«¬6ˆÊÊV7FVBÇó«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7B6∆ó÷G&gC∞¢6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊrfˆñ6R6∆ó(
bs∞¢G'ó∞¢ñbÇ6∆óÁW∆ˆFVBó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“ÖdÙî4UÙ%T4¥UBíÁW∆ˆBÜ6∆óÁFÇ∆6∆óÊ6∆ó«∂6ˆÁFVÁEGóS¶6∆óÊ6∆óÁGóR«W6W'C¶f«6W“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6∆óÁW∆ˆFVC◊G'VS∞¢–¢ñbÇ6ˆÊÊV7FVBÇíó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ï˜fˆñ6Uˆ6∆ór«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶6∆óÁFá“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜRfˆñ6R6∆óv26VÁB‚rì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢6∆V$G&gBÇì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC“ufˆñ6R6∆ó6VÁB‚s∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ6ˆÊÊV7FVBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B6VÊBfˆñ6R6∆ó‚r∂W'&˜%FWáBÜW'&˜"ì∑6VÊBÊfˆ7W2Çì∑–¢÷fñÊ∆«ó∑6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢“ì∞ß–¶6ˆÁ7B4ÑEÙî‘tUÙ%T4¥UC“v6ÜB÷ñ÷vW2s∞¶6ˆÁ7B4ÑEÙî‘tUıEïU3◊≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw”∞¶6ˆÁ7B4ÑEÙî‘tUÙƒî‘ïC”£#B£#C∞†¶gVÊ7Fñˆ‚6ÜDñ÷vT∆&V¬áFÇó∞¢&WGW&‚FÇÊVÊG5vóFÇÇrÊvñbrìÚttîbs¢wÜ˜FÚs∞ß–¶gVÊ7Fñˆ‚&V∆V6T6ÜDñ÷vRÜÊˆFRó∞¢6ˆÁ7Bñ÷vS÷ÊˆFRÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢ñbÜñ÷vRïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬Üñ÷vRÁ7&2ì∞ß–¶gVÊ7Fñˆ‚GF6Ñ6ÜDñ÷vW2áÊV¬∆∆ˆr«Fá&VBó∞¢6ˆÁ7Bñ6≥◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊ñ6≤÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7BñÁWC◊ÊV¬ÁVW'ï6V∆V7F˜"ÇvñÁWBrì∞¢6ˆÁ7B7FGW3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B&WfñWs◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷ñ÷vR◊&WfñWu“rì∞¢6ˆÁ7Bñ÷vS◊&WfñWrÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢6ˆÁ7B6VÊC◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF◊6VÊB÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7BFó66&C◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷Fó66&B÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆÊÊV7FVC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢∆WBG&gC÷ÁV∆√∞¢6ˆÁ7B6∆V$G&gC“Çì”Á∞¢ñbÜG&gBïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬Üñ÷vRÁ7&2ì∞¢ñ÷vRÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢G&gC÷ÁV∆√∞¢&WfñWrÊÜñFFV„◊G'VS∞¢”∞¢6ˆÁ7BVWVS÷ÊWr6WBÇì∞¢∆WB7FófTF˜vÊ∆ˆG3”∞¢gVÊ7Fñˆ‚VÁVWVRÜÊˆFR«&ñ˜&óGì÷f«6Ró∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVBó&WGW&„∞¢ñbá&ñ˜&óGíó∑VWVRÊFV∆WFRÜÊˆFRì∂6ˆÁ7B&W7C’≤‚‚ÁVWVU”∑VWVRÊ6∆V"Çì∑VWVRÊFBÜÊˆFRì∑&W7BÊf˜$V6ÇÜóFV””ÁVWVRÊFBÜóFV“íì∑–¢V«6RVWVRÊFBÜÊˆFRì∞¢G&ñ‚Çì∞¢–¢gVÊ7Fñˆ‚G&ñ‚Çó∞¢vÜñ∆RÜ6ˆÊÊV7FVBÇíbf7FófTF˜vÊ∆ˆG3√2bgVWVRÁ6ó¶Ró∞¢6ˆÁ7BÊˆFS◊VWVRÁf«VW2ÇíÊÊWáBÇíÁf«VS∑VWVRÊFV∆WFRÜÊˆFRì∞¢ñbÇÊˆFRÊó46ˆÊÊV7FVBñ6ˆÁFñÁVS∞¢7FófTF˜vÊ∆ˆG2≤≥∞¢fˆñB∆ˆBÜÊˆFRíÊfñÊ∆«íÇÇì”Á∂7FófTF˜vÊ∆ˆG2“”∂G&ñ‚Çì∑“ì∞¢–¢–¢6ˆÁ7B∆ˆC÷7ñÊ2ÊˆFS”Á∞¢6ˆÁ7B'WGFˆ„÷ÊˆFRÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rì∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ÊˆFRÊFF6WBÊ6ÜDñ÷vRì∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVG«¬'WGFˆÁ«∆'WGFˆ‚ÊFó6&∆VG«¬÷W76vSÚÊñ÷vU˜Fá«∆÷W76vRÁVÁ6VÁEˆBó&WGW&„∞¢6ˆÁ7B7Fñ6∂W#÷÷W76vRÊ&ˆGì””“t7W7Fˆ“7Fñ6∂W"s∞¢6ˆÁ7B∆&V√◊7Fñ6∂W#Úw7Fñ6∂W"s¶6ÜDñ÷vT∆&V¬Ü÷W76vRÊñ÷vU˜FÇì∞¢'WGFˆ‚ÊFF6WBÊGFV◊FVC“wG'VRs∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrr∂∆&V¬≤~(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÊF˜vÊ∆ˆBÜ÷W76vRÊñ÷vU˜FÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7B&V6VófVC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñ÷rrì∞¢&V6VófVBÊFV6ˆFñÊs“v7ñÊ2s∞¢&V6VófVBÊ«C◊7Fñ6∂W#Út7W7Fˆ“7Fñ6∂W"s¶∆&V√””“ttîbsÚtÊñ÷FVBtîbs¢uÜ˜FÚGF6Ü÷VÁBs∞¢ñbá7Fñ6∂W"ó∑&V6VófVBÁ7Gñ∆RÊ÷ÖvñGFÉ“sCGÇs∑&V6VófVBÁ7Gñ∆RÊ÷ÑÜVñváC“sCGÇs∑&V6VófVBÁ7Gñ∆RÊˆ&¶V7DfóC“v6ˆÁFñ‚s∑–¢&V6VófVBÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬á&V6VófVBÁ7&2ì∞¢ñbá&V6VófVBÊó46ˆÊÊV7FVBó∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&WG'ír∂∆&V√∞¢&V6VófVBÁ&W∆6UvóFÇÜ'WGFˆ‚ì∞¢–¢“«∂ˆÊ6SßG'VW“ì∞¢6ˆÁ7BÊV$&˜GFˆ”÷∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC√É∞¢&V6VófVBÊFDWfVÁD∆ó7FVÊW"Çv∆ˆBr¬Çì”Á∞¢ñbÜÊV$&˜GFˆ“bg&V6VófVBÊó46ˆÊÊV7FVBbf∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC«&V6VófVBÊˆfg6WDÜVñváB≥Éñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢“«∂ˆÊ6SßG'VW“ì∞¢&V6VófVBÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬ÜFFì∞¢'WGFˆ‚Á&W∆6UvóFÇá&V6VófVBì∞¢÷6F6ÇÜW'&˜"ó∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&WG'ír∂∆&V√∞¢–¢”∞¢6ˆÁ7Bfó6ñ&∆S÷ÊWrñÁFW'6V7Fñˆ‰ˆ'6W'fW"ÜVÁG&ñW3”Á∞¢f˜"Ü6ˆÁ7BVÁG'íˆbVÁG&ñW2ó∞¢ñbÜVÁG'íÊó4ñÁFW'6V7FñÊró∑fó6ñ&∆RÁVÊˆ'6W'fRÜVÁG'íÁF&vWBì∂VÁVWVRÜVÁG'íÁF&vWBì∑–¢–¢“«∑&ˆ˜C¶∆ˆw“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6ÜB÷ñ÷vW2◊&VÊFW&VBr¬Çì”Á∞¢fó6ñ&∆RÊFó66ˆÊÊV7BÇì∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“'WGFˆ„¶Ê˜BÉ¶Fó6&∆VBíríÊf˜$V6ÇÜ'WGFˆ„”Á∞¢ñbÇ'WGFˆ‚ÊFF6WBÊGFV◊FVBófó6ñ&∆RÊˆ'6W'fRÜ'WGFˆ‚Á&VÁDV∆V÷VÁBì∞¢“ì∞¢“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BÊˆFS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷6ÜB÷ñ÷vU“'WGFˆ‚rìÚÁ&VÁDV∆V÷VÁC∞¢ñbÜÊˆFRñVÁVWVRÜÊˆFR«G'VRì∞¢“ì∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáÊV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢fó6ñ&∆RÊFó66ˆÊÊV7BÇì∞¢VWVRÊ6∆V"Çì∞¢6∆V$G&gBÇì∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“ríÊf˜$V6Çá&V∆V6T6ÜDñ÷vRì∞¢“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÇBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VW“ì∞¢ñ6≤ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÊñÁWBÊ6∆ñ6≤Çíì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∞¢6ˆÁ7Bfñ∆S÷ñÁWBÊfñ∆W5≥”∞¢ñÁWBÁf«VS“rs∞¢ñbÇfñ∆Ró&WGW&„∞¢6ˆÁ7BWáFVÁ6ñˆ„‘4ÑEÙî‘tUıEïU5∂fñ∆RÁGóU”∞¢ñbÇWáFVÁ6ñˆÁ«¬fñ∆RÁ6ó¶W«∆fñ∆RÁ6ó¶S‰4ÑEÙî‘tUÙƒî‘ïBó∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R•r¬‰r¬vV%¬˜"tîbWFÚ‘"‚s∞¢&WGW&„∞¢–¢6∆V$G&gBÇì∞¢G&gC◊∂fñ∆R«FÉßFá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ‚«W∆ˆFVC¶f«6W”∞¢ñ÷vRÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬Üfñ∆Rì∞¢&WfñWrÊÜñFFV„÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WfñWrñ˜W"r∂6ÜDñ÷vT∆&V¬ÜG&gBÁFÇí≤r&Vf˜&R6VÊFñÊr‚s∞¢“ì∞¢Fó66&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∂6∆V$G&gBÇì∑7FGW2ÁFWáD6ˆÁFVÁC“rs∑ñ6≤Êfˆ7W2Çì∑“ì∞¢6VÊBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbÇG&gG«¬6ˆÊÊV7FVBÇó««6VÊBÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7BGF6Ü÷VÁC÷G&gC∞¢6ˆÁ7B∆&V√÷6ÜDñ÷vT∆&V¬ÜGF6Ü÷VÁBÁFÇì∞¢ñ6≤ÊFó6&∆VC◊6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊrr∂∆&V¬≤~(
bs∞¢G'ó∞¢ñbÇGF6Ü÷VÁBÁW∆ˆFVBó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÁW∆ˆBÜGF6Ü÷VÁBÁFÇ∆GF6Ü÷VÁBÊfñ∆R«∂6ˆÁFVÁEGóS¶GF6Ü÷VÁBÊfñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢GF6Ü÷VÁBÁW∆ˆFVC◊G'VS∞¢–¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ïˆ6ÜEˆñ÷vRr«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶GF6Ü÷VÁBÁFá“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜRGF6Ü÷VÁBv26VÁB‚rì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢6∆V$G&gBÇì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷∆&V√””“ttîbsÚttîb6VÁB‚s¢uÜ˜FÚ6VÁB‚s∞¢ñ6≤ÊFó6&∆VC÷f«6S∞¢ñ6≤Êfˆ7W2Çì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ6ˆÊÊV7FVBÇíó7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B6VÊBr∂∆&V¬≤r‚r∂W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∑ñ6≤ÊFó6&∆VC◊6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢“ì∞ß–¶gVÊ7Fñˆ‚WFFT6ÜE&V¶ˆñ‰'WGFˆ‚Çó∞¢6ˆÁ7B'WGFˆ„“BÇ&ñÁfóFUVW$'F‚"ì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBí«VW#◊Fá&VCÚÁ&V¶ˆñÂVW#∞¢'WGFˆ‚ÊÜñFFV„“VW#∞¢ñbÇVW"ó∂FV∆WFR'WGFˆ‚ÊFF6WBÁVW$ñC∑&WGW&„∑–¢ñbÜ'WGFˆ‚ÊFF6WBÁVW$ñC””◊VW"ÊñBó&WGW&„∞¢'WGFˆ‚ÊFF6WBÁVW$ñC◊VW"ÊñC∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“$ñÁfóFR"∑VW"ÁW6W&Ê÷R≤"FÚ6ÜB#∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFá&VBÊñBí≤"ˆñÁfóFR"¬%ı5B"«∑W6W%ˆñCßVW"ÊñG“ì∞¢Fˆ7Bá&W7V«BÁVÊFñÊsÚ$6ÜB&WVW7B«&VGíVÊFñÊr‚#¢$ñÁfóFFñˆ‚6VÁB‚FÜWí6‚&V¶ˆñ‚gFW"66WFñÊr‚"ì∞¢÷6F6ÇÜW'&˜"ó∞¢Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–¶gVÊ7Fñˆ‚WFFT6ÜD∂Wñ&ˆ&BÇó∞¢6ˆÁ7BfñWw˜'C◊vñÊF˜rÁfó7V≈fñWw˜'C∞¢6ˆÁ7B6ÜC“BÇwfñWrrìÚÁVW'ï6V∆V7F˜"ÇrÊ6ˆ÷◊VÊóGí÷6ÜB◊vñÊF˜r¬Ê6ÜB◊vñÊF˜u∂FF◊vF6Ç÷6ÜB◊fñWu“¬Ê6ÜB◊vñÊF˜s¶Ü2Ç7vó&VEvF6Ö'Gï∂FF÷'&˜w6W"÷6ˆ◊7E“í¬Ê6ÜB◊vñÊF˜rÊ6ÜB÷∂Wñ&ˆ&B÷˜V‚rì∞¢ñbÇfñWw˜'G«¬6ÜBó&WGW&„∞¢6ˆÁ7B∂Wñ&ˆ&D˜V„÷Fˆ7V÷VÁBÊ7FófTV∆V÷VÁC””“BÇv÷W76vT&ˆGíríbgfñWw˜'BÁvñGFÉ√”cb`¢vñÊF˜rÊñÊÊW$ÜVñváB◊fñWw˜'BÊÜVñváC„bd÷FÇÊ'2áfñWw˜'BÁ66∆R”ì√„S∞¢ñbÜ∂Wñ&ˆ&D˜V‚ó∞¢6ÜBÁ7Gñ∆RÁ6WE&˜W'GíÇr“÷6ÜB◊fñWw˜'B◊F˜r«fñWw˜'BÊˆfg6WEF˜≤wÇrì∞¢6ÜBÁ7Gñ∆RÁ6WE&˜W'GíÇr“÷6ÜB◊fñWw˜'B÷ÜVñváBr«fñWw˜'BÊÜVñváB≤wÇrì∞¢–¢6ˆÁ7Bv4˜V„÷6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB÷∂Wñ&ˆ&B÷˜V‚rì∞¢6ÜBÊ6∆74∆ó7BÁFˆvv∆RÇv6ÜB÷∂Wñ&ˆ&B÷˜V‚r∆∂Wñ&ˆ&D˜V‚ì∞¢ñbÜ∂Wñ&ˆ&D˜V‚bbv4˜V‚ó∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢ñbÜ∆ˆrñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢–ß–ßvñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«WFFT6ÜD∂Wñ&ˆ&Bì∞ßvñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r«WFFT6ÜD∂Wñ&ˆ&Bì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6ñ‚r∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWBÊñC””“v÷W76vT&ˆGíróWFFT6ÜD∂Wñ&ˆ&BÇì∞ß“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6˜WBr∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWBÊñC””“v÷W76vT&ˆGíró&WVW7DÊñ÷Fñˆ‰g&÷RáWFFT6ÜD∂Wñ&ˆ&Bì∞ß“ì∞†¶gVÊ7Fñˆ‚6ÜDG&gD∂WíáW6W"«Fá&VBó∑&WGW&‚wvó&VC¶6ÜB÷G&gC¢r∑W6W"≤s¢r∑Fá&VC∑–¶gVÊ7Fñˆ‚&VD6ÜDG&gBÜ∂Wíó∑G'ó∑&WGW&‚∆ˆ6≈7F˜&vRÊvWDóFV“Ü∂Wíó«¬rs∑÷6F6á∑&WGW&‚rs∑◊–¶gVÊ7Fñˆ‚w&óFT6ÜDG&gBÜ∂Wí«f«VRó∑G'ó∂ñbáf«VRÁG&ñ“Çíñ∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∂Wí«f«VRì∂V«6R∆ˆ6≈7F˜&vRÁ&V÷˜fTóFV“Ü∂Wíì∑÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ÜBG&gB7F˜&vRVÊfñ∆&∆Rr∆W'&˜"ì∑◊–¶gVÊ7Fñˆ‚&ñÊD6ÜDG&gBÜñÁWB«W6W"«Fá&VBó∞¢ñbÇñÁWG«¬W6W'«¬Fá&VBó&WGW&„∞¢6ˆÁ7B∂Wì÷6ÜDG&gD∂WíáW6W"«Fá&VBì∞¢ñÁWBÁf«VS◊&VD6ÜDG&gBÜ∂Wíì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr¬Çì”Áw&óFT6ÜDG&gBÜ∂Wí∆ñÁWBÁf«VRíì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGï6∆˜t÷ˆFRÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñBó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇ$6ˆ÷◊VÊóGí6∆˜r÷ˆFR"∆∆f˜&“6∆73“'6WGFñÊw2÷f˜&“#‡¢«6∆73“&ÜñÁB#Â6WG2Ü˜rˆgFV‚V6Ç÷V÷&W"6‚6VÊB÷W76vRñ‚V6ÇˆbFÜó26ˆ÷◊VÊóGû(	ó26ÜG2„¬˜‡¢∆∆&V¬6∆73“&fñV∆B#ÂFñ÷R&WGvVV‚÷W76vW3«6V∆V7BÊ÷S“&ñÁFW'f¬#‡¢∆˜Fñˆ‚f«VS“##‰ˆfc¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#R#„R6V6ˆÊG3¬ˆ˜Fñˆ„‡¢∆˜Fñˆ‚f«VS“##„6V6ˆÊG3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#3#„36V6ˆÊG3¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢∆∆&V¬6∆73“&fñV∆B#‰GW&Fñˆ„«6V∆V7BÊ÷S“&GW&Fñˆ‚#‡¢∆˜Fñˆ‚f«VS“#R#„R÷ñÁWFW3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#3#„3÷ñÁWFW3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#c#„Ü˜W#¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB"Fó6&∆VCÂ6fR6∆˜r÷ˆFS¬ˆ'WGFˆ„„«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#‰∆ˆFñÊ~(
c¬˜‡¢¬ˆf˜&”Êì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Ç&f˜&“"ì∞¢6ˆÁ7B∂ñÁFW'f¬∆GW&FñˆÁ”÷f˜&“ÊV∆V÷VÁG3∞¢6ˆÁ7B7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñC∞¢6ˆÁ7BñÁC÷FF”Á∞¢ñÁFW'f¬Áf«VS’7G&ñÊrÜFFÊñÁFW'f≈˜6V6ˆÊG2ì∞¢GW&Fñˆ‚ÊFó6&∆VC“FFÊñÁFW'f≈˜6V6ˆÊG3∞¢7FGW2ÁFWáD6ˆÁFVÁC÷FFÊñÁFW'f≈˜6V6ˆÊG3Ú$7FófRVÁFñ¬"∂ÊWrFFRÜFFÊWáó&W5ˆBíÁFÙ∆ˆ6∆UFñ÷U7G&ñÊrÇì¢%6∆˜r÷ˆFRó2ˆfb‚#∞¢”∞¢ñÁFW'f¬ÊˆÊ6ÜÊvS“Çì”Á∂GW&Fñˆ‚ÊFó6&∆VC÷ñÁFW'f¬Áf«VS””“##∑”∞¢fˆñBÜ7ñÊ2Çì”Á∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç&6ˆ÷◊VÊóGï˜6∆˜uˆ÷ˆFU˜7FGW2"«∑ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGíÊñG“«∂vWCßG'VW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñÁBÜFFì∞¢7V&÷óBÊFó6&∆VC÷f«6S∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢“íÇì∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ7W'&VÁBÇó««7V&÷óBÊFó6&∆VBó&WGW&„∞¢7V&÷óBÊFó6&∆VC÷ñÁFW'f¬ÊFó6&∆VC◊G'VS∞¢6ˆÁ7B6V∆V7FVC‘ÁV÷&W"ÜñÁFW'f¬Áf«VRì∞¢6ˆÁ7B÷ñÁWFW3‘ÁV÷&W"ÜGW&Fñˆ‚Áf«VRì∞¢GW&Fñˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç'6WEˆ6ˆ÷◊VÊóGï˜6∆˜uˆ÷ˆFR"«∑ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGíÊñB«ˆñÁFW'f≈˜6V6ˆÊG3ß6V∆V7FVB«ˆ÷ñÁWFW3¶÷ñÁWFW7“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜ7W'&VÁBÇíóñÁBÜFFì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∞¢ñbÜ7W'&VÁBÇíó∞¢7V&÷óBÊFó6&∆VC÷ñÁFW'f¬ÊFó6&∆VC÷f«6S∞¢GW&Fñˆ‚ÊFó6&∆VC÷ñÁFW'f¬Áf«VS””“##∞¢–¢–¢”∞ß–†¶gVÊ7Fñˆ‚7FófT6ÜE6∆˜t÷ˆFRáFá&VBó∞¢6ˆÁ7B7FGW3“BÇ&6ÜE6∆˜t÷ˆFR"ì∞¢&WGW&‚7FGW3ÚÁ6∆˜t÷ˆFSÚÁFá&VC””◊Fá&VBbg7FGW2Á6∆˜t÷ˆFRÁW6W$ñC””◊7FFRÁW6W#ÚÊñC˜7FGW3¶ÁV∆√∞ß–†¶gVÊ7Fñˆ‚ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ó∞¢6ˆÁ7BFF◊7FGW2Á6∆˜t÷ˆFS∞¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7B&V÷ñÊñÊs‘÷FÇÊ6Vñ¬ÇÑ÷FÇÊ÷ñ‚ÜFFÁ&VGîB∆FFÊWáó&W4Bí÷Ê˜ríÛì∞¢6ˆÁ7B7FófS÷FFÊñÁFW'f√„bfFFÊWáó&W4CÊÊ˜s∞¢6ˆÁ7B÷W76vS“7FófSÚ"#ß&V÷ñÊñÊs„ ¢Ú%6∆˜r÷ˆFR+rñ˜R6‚6VÊBvñ‚ñ‚"∑&V÷ñÊñÊr≤'2 ¢¢%6∆˜r÷ˆFR+r"∂FFÊñÁFW'f¬≤'2&WGvVV‚÷W76vW2+r&VGí#∞¢ñbá7FGW2ÁFWáD6ˆÁFVÁB”÷÷W76vRó7FGW2ÁFWáD6ˆÁFVÁC÷÷W76vS∞¢7FGW2ÊÜñFFV„“7FófS∞ß–†¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBó∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBì∞¢ñbÇ7FGW2ó&WGW&„∞¢6ˆÁ7B÷ˆFS◊7FGW2Á6∆˜t÷ˆFS∞¢6ˆÁ7B&WVW7C“≤∂÷ˆFRÁ&WVW7C∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç&6ÜE˜6∆˜uˆ÷ˆFU˜7FGW2"«∑˜Fá&VCßFá&VG“«∂vWCßG'VW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜ7FófT6ÜE6∆˜t÷ˆFRáFá&VBí”◊7FGW7««&WVW7B”÷÷ˆFRÁ&WVW7Bó&WGW&„∞¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢÷ˆFRÊñÁFW'f√‘ÁV÷&W"ÜFFÊñÁFW'f≈˜6V6ˆÊG2ì∞¢÷ˆFRÊWáó&W4C÷Ê˜r¥ÁV÷&W"ÜFFÊ7FófU˜6V6ˆÊG2í£∞¢÷ˆFRÁ&VGîC÷Ê˜r¥ÁV÷&W"ÜFFÁ&V÷ñÊñÊu˜6V6ˆÊG2í£∞¢ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Ç$6ÜB6∆˜r÷ˆFR7FGW2VÊfñ∆&∆R"∆W'&˜"ì∑–ß–†¶gVÊ7Fñˆ‚÷˜VÁD6ÜE6∆˜t÷ˆFRáfñWr«Fá&VBó∞¢6ˆÁ7B7FGW3◊fñWrÁVW'ï6V∆V7F˜"Ç"66ÜE6∆˜t÷ˆFR"ì∞¢ñbÇ7FGW7«¬Fá&VCÚÊ6ˆ÷◊VÊóGïˆñG«¬7FFRÁW6W"ó&WGW&„∞¢7FGW2Á6∆˜t÷ˆFS◊∑Fá&VCßFá&VBÊñB«W6W$ñCß7FFRÁW6W"ÊñB«&WVW7C£∆ñÁFW'f√£∆Wáó&W4C£«&VGîC£”∞¢fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBÊñBì∞ß–†¶gVÊ7Fñˆ‚6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBó∞¢6ˆÁ7B÷ˆFS÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBìÚÁ6∆˜t÷ˆFS∞¢ñbÇ÷ˆFSÚÊñÁFW'f¬ó&WGW&‚f«6S∞¢6ˆÁ7B&V÷ñÊñÊs‘÷FÇÊ6Vñ¬ÇÑ÷FÇÊ÷ñ‚Ü÷ˆFRÁ&VGîB∆÷ˆFRÊWáó&W4Bí◊W&f˜&÷Ê6RÊÊ˜rÇííÛì∞¢ñbá&V÷ñÊñÊs√”ó&WGW&‚f«6S∞¢Fˆ7BÇ%6∆˜r÷ˆFRó2ˆ‚‚G'ívñ‚ñ‚"∑&V÷ñÊñÊr≤"6V6ˆÊG2‚"ì∞¢&WGW&‚G'VS∞ß–†¶gVÊ7Fñˆ‚6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBó∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBì∞¢ñbÇ7FGW2ó&WGW&„∞¢6ˆÁ7B÷ˆFS◊7FGW2Á6∆˜t÷ˆFS∞¢ñbÜ÷ˆFRÊñÁFW'f¬ñ÷ˆFRÁ&VGîC◊W&f˜&÷Ê6RÊÊ˜rÇí∂÷ˆFRÊñÁFW'f¬£∞¢ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞ß–†ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”Á∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRá7FFRÊ7FófUFá&VBì∞¢ñbá7FGW2óñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞ß“√ì∞ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”Á∞¢ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRá7FFRÊ7FófUFá&VBì∞ß“√ì∞†¶6ˆÁ7B4ÑEı$ÙÙ’Ù%EÙ%T4¥UC“v6ÜB◊&ˆˆ“÷'Bs∞¶7ñÊ2gVÊ7Fñˆ‚÷˜VÁD6ÜE&ˆˆ‘V&Ê6RávñÊF˜tV∆V÷VÁB«Fá&VBó∞¢ñbÇvñÊF˜tV∆V÷VÁG«¬Fá&VG«¬≤v6ˆ÷◊VÊóGír¬vw&˜Wu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBíó&WGW&„∞¢6ˆÁ7BfñWvW#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÁvñÊF˜tV∆V÷VÁBÊó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBÊñBbg7FFRÁW6W#ÚÊñC””◊fñWvW#∞¢∆WBV&Ê6R∆ñ÷vW3◊∑”∞†¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ÜE˜&ˆˆ’ˆV&Ê6RríÁ6V∆V7BÇvFW67&óFñˆ‚∆6˜fW%˜FÇ∆&6∂w&˜VÊE˜FÇríÊWÇwFá&VEˆñBr«Fá&VBÊñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B&W6ˆ«fVC÷vóB&W6ˆ«fU&ˆˆ‘'BÖ∂FFÚÊ6˜fW%˜FÇ∆FFÚÊ&6∂w&˜VÊE˜FÖ“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢V&Ê6S÷FF∞¢ñ÷vW3◊&W6ˆ«fVC∞¢6ˆÁ7B&ÊÊW#◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷6˜fW%“rì∞¢6ˆÁ7B7V÷÷'ì◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷FW67&óFñˆÂ“rì∞¢6ˆÁ7B∆ˆs◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çr66ÜD∆ˆrrì∞¢ñbÜñ÷vW5∂FFÚÊ6˜fW%˜FÖ“ñ&ÊÊW"Á7&3÷ñ÷vW5∂FFÊ6˜fW%˜FÖ”∞¢V«6R&ÊÊW"Á&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢&ÊÊW"ÊÜñFFV„“ñ÷vW5∂FFÚÊ6˜fW%˜FÖ”∞¢6ˆÁ7BFW67&óFñˆ„÷FFˆFFÊFW67&óFñˆ„ßFá&VBÁV&∆ñ5ˆ6ÜEˆFW67&óFñˆ„∞¢7V÷÷'íÁFWáD6ˆÁFVÁC÷FW67&óFñˆÁ«¬rs∞¢7V÷÷'íÊÜñFFV„“FW67&óFñˆ„∞¢ñbÜñ÷vW5∂FFÚÊ&6∂w&˜VÊE˜FÖ“ó∞¢∆ˆrÁ7Gñ∆RÁ6WE&˜W'GíÇr“◊&ˆˆ“÷'Gv˜&≤r¬wW&¬Çr¥•4Ù‚Á7G&ñÊvñgíÜñ÷vW5∂FFÊ&6∂w&˜VÊE˜FÖ“í≤rírì∞¢∆ˆrÊ6∆74∆ó7BÊFBÇvÜ2◊&ˆˆ“÷'Gv˜&≤rì∞¢÷V«6W∞¢∆ˆrÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊&ˆˆ“÷'Gv˜&≤rì∞¢∆ˆrÊ6∆74∆ó7BÁ&V÷˜fRÇvÜ2◊&ˆˆ“÷'Gv˜&≤rì∞¢–¢–¢G'ó∞¢6ˆÁ7B∂66W75”÷vóB&ˆ÷ó6RÊ∆¬Ö∑6"Á'2Çv6Âˆ÷ÊvUˆ6ÜE˜&ˆˆ’ˆV&Ê6Rr«∑˜Fá&VEˆñCßFá&VBÊñG“í«&Vg&W6ÇÇï“ì∞¢ñbÇ7W'&VÁBÇó«∆66W72ÊW'&˜'«∆66W72ÊFF”◊G'VRó&WGW&„∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÇ÷VÁRó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&ˆˆ“V&Ê6Rs∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Ê˜V‰6ÜE&ˆˆ‘V&Ê6TVFóF˜"áFá&VB∆V&Ê6R∆ñ÷vW2∆7W'&VÁB«&Vg&W6Çì∞¢÷VÁRÊVÊBÜ'WGFˆ‚ì∞¢ñbáFá&VBÁ&ˆˆ’ˆÊ÷Ró∞¢6ˆÁ7B÷ÊvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢÷ÊvRÁGóS“v'WGFˆ‚s∂÷ÊvRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ÊvRÁFWáD6ˆÁFVÁC“t÷ÊvR6ÜB&ˆˆ“s∞¢÷ÊvRÊˆÊ6∆ñ6≥“Çì”Ê˜V‰÷V÷&W$6ÜE&ˆˆ‘∆ó7FñÊráFá&VB∆7W'&VÁBì∞¢÷VÁRÊVÊBÜ÷ÊvRì∞¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíñ6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B∆ˆB&ˆˆ“V&Ê6Rr∆W'&˜"ì∑–ß–†¶gVÊ7Fñˆ‚˜V‰6ÜE&ˆˆ‘V&Ê6TVFóF˜"áFá&VB∆V&Ê6R∆ñ÷vW2∆7W'&VÁB«&Vg&W6Çó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BfñV∆G3’µ≤v6˜fW"r¬t&ÊÊW"6˜fW"u“≈≤v&6∂w&˜VÊBr¬t6ÜB&6∂w&˜VÊBu’”∞¢6ˆÁ7B7F'FñÊtFW67&óFñˆ„“ÜV&Ê6SˆV&Ê6RÊFW67&óFñˆ„ßFá&VBÁV&∆ñ5ˆ6ÜEˆFW67&óFñˆ‚ó«¬rs∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&ˆˆ“V&Ê6Rr¿¢s∆f˜&”„∆∆&V¬6∆73“&fñV∆B#Â&ˆˆ“FW67&óFñˆ„«FWáF&VÊ÷S“&FW67&óFñˆ‚"÷Ü∆VÊwFÉ“#3"&˜w3“#2#‚r∂W66TÖD‘¬á7F'FñÊtFW67&óFñˆ‚í≤s¬˜FWáF&V„¬ˆ∆&V√‚r∞¢fñV∆G2Ê÷ÇÖ∂∂Wí∆∆&V≈“ì”Á∞¢6ˆÁ7BW&√÷ñ÷vW5∂V&Ê6SÚÂ∂∂Wí≤u˜FÇu’”∞¢&WGW&‚s∆∆&V¬6∆73“&fñV∆B#‚r∂∆&V¬≤s∆ñÁWBGóS“&fñ∆R"Ê÷S“"r∂∂Wí≤r"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√‚r∞¢áW&√Ús∆fñwW&R6∆73“&6ˆ÷◊VÊóGí÷'Gv˜&≤◊&WfñWr#„∆fñv6Fñˆ„‰7W'&VÁBr∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s¬ˆfñv6Fñˆ„„∆ñ÷r7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“"#„¬ˆfñwW&S„∆∆&V√„∆ñÁWBGóS“&6ÜV6∂&˜Ç"Ê÷S“'&V÷˜fUÚr∂∂Wí≤r#‚&V÷˜fR7W'&VÁBr∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s¬ˆ∆&V√‚s¢rrí∞¢6ˆ÷◊VÊóGî'Gv˜&µ&WfñWt÷&∑WÜ∂Wíì∞¢“íÊ¶ˆñ‚Çrrí≤s«6∆73“&ÜñÁB#‰•r¬‰r¬vV%¬˜"tîbWFÚ‘"„¬˜„«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRV&Ê6S¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí∆'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rí«7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7BW∆ˆFVC÷ÊWrvV¥÷Çì∞¢6ˆÁ7BfñWvW#◊7FFRÁW6W"ÊñC∞¢f˜"Ü6ˆÁ7B∂∂Wï“ˆbfñV∆G2ó∞¢6ˆÁ7BñÁWC÷f˜&“ÊV∆V÷VÁG5∂∂Wï“«&V÷˜fS÷f˜&“ÊV∆V÷VÁG5≤w&V÷˜fUÚr∂∂Wï”∞¢6ˆÁ7BWFFS÷&ñÊD6ˆ÷◊VÊóGî'Gv˜&µ&WfñWrÜñÁWB∆Fñ∆ˆrÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî'Gv˜&µ&WfñWr“r∂∂Wííì∞¢ñbá&V÷˜fRó∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∂ñbÜñÁWBÊfñ∆W5≥“ó&V÷˜fRÊ6ÜV6∂VC÷f«6S∑“ì∞¢&V÷˜fRÊˆÊ6ÜÊvS“Çì”Á∂ñbá&V÷˜fRÊ6ÜV6∂VBññÁWBÁf«VS“rs∑WFFRÇì∑”∞¢–¢–¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ7W'&VÁBÇó«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊrV&Ê6^(
bs∞¢G'ó∞¢6ˆÁ7BFW67&óFñˆ„÷f˜&“ÊV∆V÷VÁG2ÊFW67&óFñˆ‚Áf«VRÁG&ñ“Çì∞¢6ˆÁ7B&WVW7C◊∑˜Fá&VEˆñCßFá&VBÊñB«ˆFW67&óFñˆ„¶FW67&óFñˆ„””◊7F'FñÊtFW67&óFñˆ‚bfV&Ê6SˆÁV∆√¶FW67&óFñˆÁ”∞¢6ˆÁ7B6Üˆñ6W3÷fñV∆G2Ê÷ÇÖ∂∂Wï“ì”Â∂∂Wí∆f˜&“ÊV∆V÷VÁG5∂∂Wï“Êfñ∆W5≥“∆f˜&“ÊV∆V÷VÁG5≤w&V÷˜fUÚr∂∂Wï”ÚÊ6ÜV6∂VE“ì∞¢f˜"Ü6ˆÁ7B∂∂Wí∆fñ∆R«&V÷˜fU“ˆb6Üˆñ6W2ó∞¢∆WBFÉ÷ÁV∆√∞¢ñbÜfñ∆Ró∞¢6ˆÁ7BWáFVÁ6ñˆ„÷6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Rì∞¢FÉ◊W∆ˆFVBÊvWBÜfñ∆Rì∞¢ñbÇFÇó∞¢FÉ◊Fá&VBÊñB≤rÚr∑fñWvW"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEı$ÙÙ’Ù%EÙ%T4¥UBíÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢W∆ˆFVBÁ6WBÜfñ∆R«FÇì∞¢–¢–¢&WVW7E≤wÚr∂∂Wí≤u˜FÇu”◊FÉ∞¢&WVW7E≤wˆ6ÜÊvUÚr∂∂Wï”‘&ˆˆ∆V‚Üfñ∆W««&V÷˜fRì∞¢–¢ñbÇ7W'&VÁBÇó«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ6ÜE˜&ˆˆ’ˆV&Ê6Rr«&WVW7Bì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢ñbÜ7W'&VÁBÇíó∞¢Fˆ7BÇu&ˆˆ“V&Ê6R6fVB‚rì∞¢vóB&Vg&W6ÇÇì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜFñ∆ˆrÊ˜V‚ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢V«6RñbÜ7W'&VÁBÇíóFˆ7BÇu6fVB‚&V˜V‚FÜR6ÜBFÚ&Vg&W6ÇóG2V&Ê6R‚rì∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–†¶gVÊ7Fñˆ‚&VÊFW%Fá&VBÇó∑WFFT6ˆ÷◊VÊóGï6ñFV&"Çì∂6ˆÁ7Bc“BÇ'fñWr"ì∂6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBì∑bÊñÊÊW$ÖD‘√÷«6V7Fñˆ‚6∆73“&6ÜB◊vñÊF˜rG∑Fá&VCÚÊ6ˆ÷◊VÊóGïˆñCÚ"6ˆ÷◊VÊóGí÷6ÜB◊vñÊF˜r#¢"'“#„∆ÜVFW"6∆73“&6ÜB◊vñÊF˜r÷ÜVFW"#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷&6≤"ñC“&&6¥6ÜG2"&ñ÷∆&V√“$&6≤FÚ÷W76vW2#Ó(ì¬ˆ'WGFˆ„„∆Fób6∆73“&6ÜB◊vñÊF˜r◊FóF∆R#‚G∂Fó&V7D6ÜDñFVÁFóGíáFá&VBó«∆«7‚6∆73“&6ÜB◊vñÊF˜r÷fF"#Âs¬˜7„„∆Fóc„∆É#‚G∂W66TÖD‘¬áFá&VCÚÁFóF∆W«¬$6ˆÁfW'6Fñˆ‚"ó”¬ˆÉ#„«Âtï$TB÷W76vW3¬˜„¬ˆFócÊ”¬ˆFóc‚G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚrs¶∆Fób6∆73“&6ÜB◊vñÊF˜r÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷'WGFˆ‚"ñC“&ñÁfóFTfˆ∆∆˜vW'4'F‚#‰ñÁfóFRG∑Fá&VCÚÊ6ˆ÷◊VÊóGïˆñCÚv6ˆ÷◊VÊóGís¢rw÷fˆ∆∆˜vW'3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&∆VfT6ÜD'F‚#‰∆VfR6ÜC¬ˆ'WGFˆ„„¬ˆFócÊ”¬ˆÜVFW#‚G∑Fá&VBbe≤v6ˆ÷◊VÊóGír¬vw&˜Wu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBìÚs∆ñ÷r6∆73“'vó&VB÷6ÜB◊&ˆˆ“÷6˜fW""FF◊&ˆˆ“÷6˜fW"«C“$6ÜB&ˆˆ“6˜fW""ÜñFFV„„«6∆73“'vó&VB÷6ÜB◊&ˆˆ“÷FW67&óFñˆ‚"FF◊&ˆˆ“÷FW67&óFñˆ‚ÜñFFV„„¬˜‚s¢rw”«6V7Fñˆ‚6∆73“&6ÜB÷ñÁfóFR◊ÊV¬"ñC“&ñÁfóFTfˆ∆∆˜vW'5ÊV¬"ÜñFFV„„¬˜6V7Fñˆ„‚G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚs«6∆73“&ÜñÁB#‰&6ÜófVB6ˆÁfW'6Fñˆ‚+r&VB÷ˆÊ«ì¬˜‚s¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷'WGFˆ‚"ñC“&ñÁfóFUVW$'F‚"ÜñFFV„‰ñÁfóFRFÚ6ÜC¬ˆ'WGFˆ„‚w”∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&˜V‰6ÜD÷W76vU6V&6Ç#Â6V&6Ç÷W76vW3¬ˆ'WGFˆ„‚G∑Fá&VBbfó4v∆ˆ&≈Fá&VBáFá&VBíbbFá&VBÊFó&V7Eˆ&6ÜófVBbgFá&VBÊFó&V7EVW#ÚÊó5˜FW7Eˆ&˜C¢s∆FWFñ«26∆73“&ÜñÁB#„«7V÷÷'ì‰˜FñˆÊ¬í&W∆ñW3¬˜7V÷÷'ì„«Â6VÊB∆6ˆFS‚ˆíˆ„¬ˆ6ˆFS‚FÚVÊ&∆Rí&W∆ñW2ñ‚FÜó26ÜB‚˜V‰í&V6VófW2WFÚ6óÇ&V6VÁBFWáB÷W76vW26VÁBÜW&RgFW"ñ˜RVÊ&∆RóB‚6VÊB∆6ˆFS‚ˆíˆfc¬ˆ6ˆFS‚FÚGW&‚óBˆfb„¬˜„¬ˆFWFñ«3‚s¢rw”∆Fób6∆73“&6ÜB÷∆ˆr"ñC“&6ÜD∆ˆr#„¬ˆFóc„«ñC“&6ÜE6∆˜t÷ˆFR"6∆73“&ÜñÁB"ÜñFFV„„¬˜‚G∑Fá&VBbfó4v∆ˆ&≈Fá&VBáFá&VBíbbFá&VBÊFó&V7Eˆ&6ÜófVBbgFá&VBÊFó&V7EVW#ÚÊó5˜FW7Eˆ&˜CÚs∆FóbñC“'vó&VD&˜EGóñÊr"ÜñFFV‚&ˆ∆S“'7FGW2"7Gñ∆S“&6ˆ∆˜#¢6ÉSVcs∑FFñÊs£GÇ'É∂fˆÁB◊6ó¶S£'Ç#„«7‚&ñ÷ÜñFFV„“'G'VR"6∆73“'vó&VB◊GóñÊr÷F˜G2#Ó)xÚ)xÚ)xÛ¬˜7„‚«7‚FF◊GóñÊr÷Ê÷S„¬˜7„„¬ˆFóc‚s¢rw“G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚrs¶∆f˜&“ñC“&÷W76vTf˜&“"6∆73“&6ÜB÷6ˆ◊˜6W"#„«FWáF&VñC“&÷W76vT&ˆGí"&WVó&VB÷Ü∆VÊwFÉ“#C"&˜w3“#"∆6VÜˆ∆FW#“%w&óFR÷W76v^(
b"&ñ÷∆&V√“%w&óFR÷W76vR#„¬˜FWáF&V„∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB"&ñ÷∆&V√“%6VÊB÷W76vR#Â6VÊC¬ˆ'WGFˆ„„¬ˆf˜&”‚G∂6ÜE7Fñ6∂W%ñ6∂W$÷&∑WÇó”∆Fób6∆73“&6ÜB÷ñ÷vR◊Fˆˆ«2"ñC“&6ÜDñ÷vUFˆˆ«2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊ñ6≤÷6ÜB÷ñ÷vSÂÜ˜FÚÚtîc¬ˆ'WGFˆ„‡¢∆ñÁWBGóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb"ÜñFFV„‡¢«7‚6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜7„‡¢∆Fób6∆73“&6ÜB÷ñ÷vR◊&WfñWr"FF÷6ÜB÷ñ÷vR◊&WfñWrÜñFFV„‡¢∆ñ÷r«C“$GF6Ü÷VÁB&WfñWr#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF◊6VÊB÷6ÜB÷ñ÷vSÂ6VÊBGF6Ü÷VÁC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷Fó66&B÷6ÜB÷ñ÷vS‰Fó66&C¬ˆ'WGFˆ„‡¢¬ˆFóc„¬ˆFóc„∆Fób6∆73“&6ÜB◊fˆñ6R◊Fˆˆ«2"ñC“&6ÜEfˆñ6UFˆˆ«2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&V6˜&B◊fˆñ6SÂ&V6˜&Bfˆñ6R6∆ó¬ˆ'WGFˆ„‡¢«7‚6∆73“&ÜñÁB"&ˆ∆S“'7FGW2"FF◊fˆñ6R◊7FGW3„¬˜7„‡¢∆Fób6∆73“'fˆñ6R◊&WfñWr"FF◊fˆñ6R◊&WfñWrÜñFFV„„∆VFñÚ6ˆÁG&ˆ«2&V∆ˆC“&÷WFFF"&ñ÷∆&V√“%fˆñ6R6∆ó&WfñWr#„¬ˆVFñÛ‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF◊6VÊB◊fˆñ6SÂ6VÊBfˆñ6R6∆ó¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷Fó66&B◊fˆñ6S‰Fó66&C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFócÊ”¬˜6V7Fñˆ„Ê∂ñbáFá&VBbbFá&VBÊFó&V7Eˆ&6ÜófVBñ÷˜VÁEvó&VEvF6Ö'GíÇì∂÷˜VÁEvó&VD6∆ƒ'WGFˆÁ2áFá&VBì∂÷˜VÁEvó&VDw&˜W÷VFñ'WGFˆ‚áFá&VBì∂ñbáFá&VBbbFá&VBÊFó&V7Eˆ&6ÜófVBóvó&VD6ÜD÷VFñ÷VÁRÇì∂&ñÊD6ÜE&ˆfñ∆W2ábì≤BÇ&&6¥6ÜG2"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á∞¢ñbÜó5vó&VDñÊ&˜Ö&˜WFRávó&VE&˜WFTÜó7F˜'íÊBÇ”ííó∑fˆñBvó&VDvÙ&6≤Çì∑&WGW&„∑–¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírófˆñB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv6ÜG2rì∞¢V«6RÊbÇ&6ÜG2"«∂6ÜE6V7Fñˆ„ß7FFRÊv∆ˆ&ƒ6ÜE6V7FñˆÁ“ì∞ß“ì∑WFFT6ÜE&V¶ˆñ‰'WGFˆ‚Çì≤BÇ&ñÁfóFTfˆ∆∆˜vW'4'F‚"ìÚÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"«Fˆvv∆Tfˆ∆∆˜vW$ñÁfóFUÊV¬ì≤BÇ&∆VfT6ÜD'F‚"ìÚÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BFñC◊7FFRÊ7FófUFá&VB∆6ñC◊Fá&VCÚÊ6ˆ÷◊VÊóGïˆñC∂ñbÇ6ˆÊfó&“Ç$∆VfRFÜó26ÜCÚñ˜Rvñ∆¬ÊÚ∆ˆÊvW"&V6VófRóG2÷W76vW2‚"íó&WGW&„∂6ˆÁ7B'F„“BÇ&∆VfT6ÜD'F‚"ì∂'F‚ÊFó6&∆VC◊G'VS∑G'ó∂vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆ∆VfR"¬%ı5B"«∑“ì∑7FFRÊ7FófUFá&VC÷ÁV∆√∑G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“Ç'vó&VC¶∆7EFá&VB"ì∑÷6F6ÇÜRó∑÷vóB∆ˆEFá&VG2Çì∂ñbÜ6ñBbg7FFRÊ7FófT6ˆ÷◊VÊóGíñ˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Ç&6ÜG2"ì∂V«6RÊbÇ&6ÜG2"«∂6ÜE6V7Fñˆ„ßFá&VCÚÊ∂ñÊC””“&w&˜W#Ú&w&˜W2#¢&Fó&V7B'“ì∑Fˆ7BÇ%ñ˜R∆VgBFÜR6ÜB‚"ì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∂'F‚ÊFó6&∆VC÷f«6S∑◊“ì∂ñbÇFá&VCÚÊFó&V7Eˆ&6ÜófVBó≤BÇ&÷W76vTf˜&“"íÊFDWfVÁD∆ó7FVÊW"Ç'7V&÷óB"«6VÊD÷W76vRì∂&ñÊD6ÜDG&gBÇBÇ&÷W76vT&ˆGí"í«7FFRÁW6W#ÚÊñB«7FFRÊ7FófUFá&VBì∂&ñÊD6ÜE7Fñ6∂W%ñ6∂W"ÇBÇ&÷W76vTf˜&“"íì∂GF6Ñ÷W76vT7FñˆÁ2ÇBÇv6ÜD∆ˆrríì≤BÇv˜V‰6ÜD÷W76vU6V&6ÇríÊˆÊ6∆ñ6≥÷˜V‰6ÜD÷W76vU6V&6É∑&VÊFW$6ÜE&W«ïF&vWBÇì∂GF6Öfˆñ6U&V6˜&FW"ÇBÇv6ÜEfˆñ6UFˆˆ«2rí¬BÇv6ÜD∆ˆrrí«7FFRÊ7FófUFá&VBì∂GF6Ñ6ÜDñ÷vW2ÇBÇv6ÜDñ÷vUFˆˆ«2rí¬BÇv6ÜD∆ˆrrí«7FFRÊ7FófUFá&VBì∑◊&VÊFW%Fá&VD÷W76vW2Çì∞¢÷˜VÁD6ÜE6∆˜t÷ˆFRáb«Fá&VBì∞¢fˆñB÷˜VÁD6ÜE&ˆˆ‘V&Ê6RábÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜rrí«Fá&VBì∞¢ÚÚ∂VWFÜR6ˆ◊˜6W"ñ‚∆6R&WGvVV‚&W76ñÊr6VÊBÊB7V&÷óGFñÊrFÜRf˜&“‡¢bÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷6ˆ◊˜6W"'WGFˆ‚rìÚÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”Á∞¢ñbÜWfVÁBÊ7W'&VÁEF&vWBÊ6∆˜6W7BÇrÊ6ÜB÷∂Wñ&ˆ&B÷˜V‚ríñWfVÁBÁ&WfVÁDFVfV«BÇì∞¢“ì∞¢ñbáFá&VCÚÊ6ˆ÷◊VÊóGïˆñBóWFFT6ÜD∂Wñ&ˆ&BÇì∞¢V«6RBÇ&÷W76vT&ˆGí"ìÚÊfˆ7W2Çì∞ß–¶7ñÊ2gVÊ7Fñˆ‚Fˆvv∆Tfˆ∆∆˜vW$ñÁfóFUÊV¬Çó∂6ˆÁ7BÊV√“BÇ&ñÁfóFTfˆ∆∆˜vW'5ÊV¬"ì∂ñbÇÊV¬ó&WGW&„∂ñbÇÊV¬ÊÜñFFV‚ó∑ÊV¬ÊÜñFFV„◊G'VS∑&WGW&„∑◊ÊV¬ÊÜñFFV„÷f«6S∂6ˆÁ7BFñC◊7FFRÊ7FófUFá&VB∆6ˆ÷◊VÊóGî6ÜC“7FFRÁFá&VG2ÊfñÊBáC”Â7G&ñÊráBÊñBì””’7G&ñÊráFñBíìÚÊ6ˆ÷◊VÊóGïˆñC∑ÊV¬ÁFWáD6ˆÁFVÁC“$∆ˆFñÊrfˆ∆∆˜vW'>(
b#∑G'ó∂6ˆÁ7BC÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆfˆ∆∆˜vW'2"ì∂6ˆÁ7BV˜∆S÷BÊóFV◊7«≈µ“«6V∆V7FVC÷ÊWr6WBÇì∂f˜"Ü∆WBì”∂ì«V˜∆RÊ∆VÊwFÉ∂í≥”ó∂6ˆÁ7B∂FF”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁ6V∆V7BÇ&ñB∆fF%˜W&¬"íÊñ‚Ç&ñB"«V˜∆RÁ6∆ñ6RÜí∆í≥íÊ÷á”ÁÊñBíì∂f˜"Ü6ˆÁ7BˆbFF«≈µ“ó∂6ˆÁ7BF&vWC◊V˜∆RÊfñÊBáÉ”ÁÇÊñC””◊ÊñBì∂ñbáF&vWBóF&vWBÊfF%˜W&√◊ÊfF%˜W&√∑◊◊ÊV¬ÊñÊÊW$ÖD‘√“s∆Fób6∆73“&6ÜB÷ñÁfóFR÷ÜVFñÊr#„«7G&ˆÊs‰ñÁfóFRr≤Ü6ˆ÷◊VÊóGî6ÜCÚv6ˆ÷◊VÊóGís¢vv∆ˆ&¬rí≤rfˆ∆∆˜vW'3¬˜7G&ˆÊs„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷6∆˜6R"ñC“&6∆˜6Tfˆ∆∆˜vW$ñÁfóFR"&ñ÷∆&V√“$6∆˜6R#Ï9s¬ˆ'WGFˆ„„¬ˆFóc„∆ñÁWBGóS“'6V&6Ç"ñC“&6ÜDñÁfóFU6V&6Ç"∆6VÜˆ∆FW#“%6V&6Çfˆ∆∆˜vW'2#„∆FóbñC“&6ÜDñÁfóFT6Üˆñ6W2"7Gñ∆S“&÷Ç÷ÜVñváC£#ÉÉ∂˜fW&f∆˜s¶WFÚ#„¬ˆFóc„«6∆73“&ÜñÁB"ñC“&6ÜDñÁfóFT6˜VÁB#„6V∆V7FVC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"ñC“'6VÊE6V∆V7FVDñÁfóFW2"Fó6&∆VCÂ6VÊB6ÜB&WVW7G3¬ˆ'WGFˆ„‚s∂6ˆÁ7B6VÁC÷ÊWr6WBÇí∆G&s“Çì”Á∂6ˆÁ7B“BÇ&6ÜDñÁfóFU6V&6Ç"íÁf«VRÁFÙ∆˜vW$66RÇì≤BÇ&6ÜDñÁfóFT6Üˆñ6W2"íÊñÊÊW$ÖD‘√◊V˜∆RÊfñ«FW"á”Â7G&ñÊráÁW6W&Ê÷RíÁFÙ∆˜vW$66RÇíÊñÊ6«VFW2áííÊ÷á”‚s∆∆&V¬7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£'É∑FFñÊs£ÇGÇ#„«7‚6∆73“'vó&VB◊&W6VÊ6R÷fF""7Gñ∆S“'vñGFÉ£3gÉ∂ÜVñváC£3gÉ∂&˜&FW"◊&FóW3£SS∂˜fW&f∆˜s¶ÜñFFV„∂Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂&6∂w&˜VÊC¢33É#3FR#‚r≤áÊfF%˜W&√Ús∆ñ÷r∆ˆFñÊs“&∆ßí"FV6ˆFñÊs“&7ñÊ2"7Gñ∆S“'vñGFÉ£S∂ÜVñváC£S∂ˆ&¶V7B÷fóC¶6˜fW""7&3“"r∂W66TÖD‘¬áÊfF%˜W&¬í≤r"«C“"#‚s¢urrí∂66˜VÁE&W6VÊ6T÷&∑WáÊñBí≤s¬˜7„„«7G&ˆÊr7Gñ∆S“&f∆WÉ£#‚r∂W66TÖD‘¬áÁW6W&Ê÷Rí≤s¬˜7G&ˆÊs‚r≤á6VÁBÊÜ2áÊñBìÚtñÁfóFVBs¢s∆ñÁWBGóS“&6ÜV6∂&˜Ç"7Gñ∆S“'vñGFÉ£#É∂ÜVñváC£#É∂66VÁB÷6ˆ∆˜#¢6ÉSVcr"FF÷ñÁfóFR÷6Üˆñ6S“"r∂W66TÖD‘¬áÊñBí≤r"r≤á6V∆V7FVBÊÜ2áÊñBìÚv6ÜV6∂VBs¢rrí≤s‚rí≤s¬ˆ∆&V√‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ÷F6ÜñÊrfˆ∆∆˜vW'2„¬˜‚s∑ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷ñÁfóFR÷6Üˆñ6U“ríÊf˜$V6ÇÜ3”Ê2ÊˆÊ6ÜÊvS“Çì”Á∂ñbÜ2Ê6ÜV6∂VBó6V∆V7FVBÊFBÜ2ÊFF6WBÊñÁfóFT6Üˆñ6Rì∂V«6R6V∆V7FVBÊFV∆WFRÜ2ÊFF6WBÊñÁfóFT6Üˆñ6Rì∑WFFRÇì∑“ì∑”∂6ˆÁ7BWFFS“Çì”Á≤BÇ&6ÜDñÁfóFT6˜VÁB"íÁFWáD6ˆÁFVÁC◊6V∆V7FVBÁ6ó¶R≤"6V∆V7FVB#≤BÇ'6VÊE6V∆V7FVDñÁfóFW2"íÊFó6&∆VC“6V∆V7FVBÁ6ó¶S∑”≤BÇ&6∆˜6Tfˆ∆∆˜vW$ñÁfóFR"íÊˆÊ6∆ñ6≥“Çì”ÁÊV¬ÊÜñFFV„◊G'VS≤BÇ&6ÜDñÁfóFU6V&6Ç"íÊˆÊñÁWC÷G&s≤BÇ'6VÊE6V∆V7FVDñÁfóFW2"íÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂6ˆÁ7B'F„“BÇ'6VÊE6V∆V7FVDñÁfóFW2"ì∂'F‚ÊFó6&∆VC◊G'VS∂∆WB6˜VÁC”∂f˜"Ü6ˆÁ7BñBˆb≤‚‚Á6V∆V7FVE“ó∑G'ó∂6ˆÁ7B&W7V«C÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆñÁfóFR"¬%ı5B"«∑W6W%ˆñC¶ñG“ì∑6VÁBÊFBÜñBì∑6V∆V7FVBÊFV∆WFRÜñBì∂ñbá&W7V«BÁVÊFñÊróFˆ7BÇ$6ÜB&WVW7B«&VGíVÊFñÊr‚"ì∂V«6R6˜VÁB≤≥∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊÷ñbá7FFRÊ7FófUFá&VB”◊FñG«¬BÇ&6ÜDñÁfóFT6Üˆñ6W2"íó&WGW&„∂G&rÇì∑WFFRÇì∂ñbÜ6˜VÁBóFˆ7BÜ6˜VÁB≤"6ÜB&WVW7Bá2í6VÁB‚"ì∑”∂G&rÇì∑WFFRÇì∑÷6F6ÇÜRó∑ÊV¬ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜRì∑◊–¶7ñÊ2gVÊ7Fñˆ‚ñÁfóFTv∆ˆ&ƒfˆ∆∆˜vW"áW6W$ñB∆'WGFˆ‚ó∂ñbÇW6W$ñG«¬'WGFˆ‚ó&WGW&„∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“$ñÁfóFñÊ~(
b#∑G'ó∂vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBá7FFRÊ7FófUFá&VBí≤"ˆñÁfóFR"¬%ı5B"«∑W6W%ˆñCßW6W$ñG“ì∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“$ñÁfóFVB#∂'WGFˆ‚Ê6∆74∆ó7BÊFBÇ&ñÁfóFVB"ì∑Fˆ7BÇ$fˆ∆∆˜vW"ñÁfóFVBFÚ6ÜB‚"ì∑÷6F6ÇÜRó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“$ñÁfóFR#∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊–¶7ñÊ2gVÊ7Fñˆ‚6VÊD6ÜD&ˆGíÜ&ˆGí∆'WGFˆ‚∆gFW%6VÊB«&W«ì÷ÁV∆¬ó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇ&ˆGó«¬Fá&VG«¬W6W$ñG«∆'WGFˆ‚ÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&‚f«6S∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢∆WB6VÁC∞¢ñbá&W«íó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv÷W76vW2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VB∆WFÜ˜%ˆñCßW6W$ñB∆&ˆGí«&W«ï˜FıˆñCß&W«íÊñG“ê¢Á6V∆V7BÇvñB«Fá&VEˆñB∆WFÜ˜%ˆñB∆&ˆGí∆7&VFVEˆB«&W«ï˜FıˆñBríÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6VÁC◊≤‚‚ÊFF«&W«ó”∞¢÷V«6R6VÁC÷vóBíÜ˜Fá&VG2ÚG∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFá&VBó“ˆ÷W76vW6¬uı5Br«∂&ˆGó“ì∞¢ñbá7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢gFW%6VÊCÚ‚Çì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢–¢&WGW&‚G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W$ñBóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢&WGW&‚f«6S∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–ß–†¶7ñÊ2gVÊ7Fñˆ‚6VÊD÷W76vRÜRó∞¢RÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7BñÁWC“BÇv÷W76vT&ˆGírí∆'WGFˆ„÷RÊ7W'&VÁEF&vWBÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B&ˆGì÷ñÁWBÁf«VRÁG&ñ“Çì∞¢6ˆÁ7B∂Wì÷6ÜDG&gD∂Wíá7FFRÁW6W#ÚÊñB«7FFRÊ7FófUFá&VBí∆˜&ñvñÊ√÷ñÁWBÁf«VS∞¢6ˆÁ7B&W«ì÷6ÜE&W«ïF&vWC∞¢6ˆÁ7B6VÁC÷vóB6VÊD6ÜD&ˆGíÜ&ˆGí∆'WGFˆ‚¬Çì”Á∞¢ñbÜñÁWBÁf«VS””÷˜&ñvñÊ¬ññÁWBÁf«VS“rs∞¢ñbÜ6ÜE&W«ïF&vWC””◊&W«íó∂6ÜE&W«ïF&vWC÷ÁV∆√∑&VÊFW$6ÜE&W«ïF&vWBÇì∑–¢“«&W«íì∞¢ñbá6VÁBbg&VD6ÜDG&gBÜ∂Wíì””÷˜&ñvñÊ¬ów&óFT6ÜDG&gBÜ∂Wí¬rrì∞ß–¶gVÊ7Fñˆ‚˜V‰WFÇÜ÷ˆFS“&∆ˆvñ‚"ó∂6ˆÁ7BFñ∆ˆs“BÇ&WFÑFñ∆ˆr"ì∂ñbÇFñ∆ˆró&WGW&„∂6ˆÁ7B&Vvó7FW#÷÷ˆFS””“'&Vvó7FW"#≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“"#≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„◊&Vvó7FW#≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„“&Vvó7FW#≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC◊&Vvó7FW#Ú$7&VFR66˜VÁB#¢$∆ˆrñ‚#∂ñbÇFñ∆ˆrÊ˜V‚ó∂ñbáGóVˆbFñ∆ˆrÁ6Ü˜t÷ˆF√””“&gVÊ7Fñˆ‚"ñFñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∂V«6RFñ∆ˆrÁ6WDGG&ñ'WFRÇ&˜V‚"¬""ì∑◊–¢BÇ&66˜VÁD'F‚"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á7FFRÁW6W#ˆÊbÇ'&ˆfñ∆R"ì¶˜V‰WFÇÇíì∞¢BÇ'6Ü˜u&Vvó7FW""íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„◊G'VS≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„÷f«6S≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC“$7&VFR66˜VÁB'“ì∞¢BÇ'6Ü˜t∆ˆvñ‚"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„◊G'VS≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„÷f«6S≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC“$∆ˆrñ‚'“ì∞¢BÇ'&W6VÊD6ˆÊfó&“"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BV÷ñ√“BÇ'&VtV÷ñ¬"íÁf«VRÁG&ñ“Çì∂ñbÇV÷ñ««¬V÷ñ¬ÊñÊ6«VFW2Ç$"íó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$VÁFW"ñ˜W"&Vvó7G&Fñˆ‚V÷ñ¬FG&W72fó'7B‚#∑&WGW&„∑÷6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁ&W6VÊBá∑GóS¢'6ñvÁW"∆V÷ñ¬∆˜FñˆÁ3ß∂V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W◊“ì≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢$ñbFÜó266˜VÁBó2vóFñÊr6ˆÊfó&÷Fñˆ‚¬g&W6ÇfW&ñfñ6Fñˆ‚V÷ñ¬Ü2&VV‚&WVW7FVB‚6ÜV6≤ñ˜W"ñÊ&˜Ç‚#∑“ì∞¢BÇ&∆ˆvñÂ7V&÷óB"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂ñbÇBÇ&∆ˆvñ‰GV«B"íÊ6ÜV6∂VBó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%tï$TBó2f˜"GV«G2vVBÇ˜"ˆ∆FW"‚#∑&WGW&„∑÷6ˆÁ7BV÷ñ√“BÇ&∆ˆvñ‰Ê÷R"íÁf«VRÁG&ñ“Çì∂ñbÇV÷ñ¬ÊñÊ6«VFW2Ç$"íó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%∆V6R6ñv‚ñ‚vóFÇFÜRV÷ñ¬FG&W72ˆ‚ñ˜W"tï$TB66˜VÁB‚#∑&WGW&„∑÷6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁ6ñv‰ñÂvóFÖ77v˜&Bá∂V÷ñ¬«77v˜&C¢BÇ&∆ˆvñÂ77v˜&B"íÁf«VW“ì∂ñbÜW'&˜"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜"Ê÷W76vS∑&WGW&„∑“BÇ&WFÑFñ∆ˆr"íÊ6∆˜6RÇì∑Fˆ7BÇ%vV∆6ˆ÷R&6≤FÚtï$TB‚"ì∂vóB&Vg&W6ÖW6W"Çì∂ñbÇvó&VD÷ñÁFVÊÊ6UW6VBÇíñvóB˜VÂ6Ü&VD6ˆ÷◊VÊóGï˜7BÇíÊ6F6ÇÜW'&˜#”ÁFˆ7BÜW'&˜%FWáBÜW'&˜"ííó“ì∞¢BÇ'&Vvó7FW%7V&÷óB"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BFˆ#“BÇ'&VtFˆ""íÁf«VS∂ñbÇBÇ'&Vt6ˆÊfó&“"íÊ6ÜV6∂VG«¬Fˆ"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$VÁFW"ñ˜W"FFRˆb&ó'FÇÊB6ˆÊfó&“óB‚#∑&WGW&„∑÷6ˆÁ7B&ó'FÉ÷ÊWrFFRÜFˆ"≤%C££"ì∂6ˆÁ7B7WFˆfc÷ÊWrFFRÇì∂7WFˆfbÁ6WDÜ˜W'2É√√√ì∂7WFˆfbÁ6WDgV∆≈ñV"Ü7WFˆfbÊvWDgV∆≈ñV"Çí”Çì∂ñbÜ&ó'FÉÊ7WFˆfbó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%ñ˜R◊W7B&RB∆V7BÇFÚ¶ˆñ‚tï$TB‚#∑&WGW&„∑÷6ˆÁ7BW6W&Ê÷S“BÇ'&VuW6W""íÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂ñbÇıÂ∂◊£”ïı◊≥2√#“BÚÁFW7BáW6W&Ê÷Ríó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%W6W&Ê÷R◊W7B&R>(	3#6Ü&7FW'2Ü∆WGFW'2¬ÁV÷&W'2¬VÊFW'66˜&W2í‚#∑&WGW&„∑÷6ˆÁ7B∂FF∆W'&˜'”÷vóB6"ÊWFÇÁ6ñvÂWá∂V÷ñ√¢BÇ'&VtV÷ñ¬"íÁf«VRÁG&ñ“Çí«77v˜&C¢BÇ'&Vu77v˜&B"íÁf«VR∆˜FñˆÁ3ß∂FFß∑W6W&Ê÷R∆FFUˆˆeˆ&ó'FÉ¶Fˆ'“∆V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W◊“ì∂ñbÜW'&˜"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜"Ê÷W76vS∑&WGW&„∑÷ñbÜFFÁ6W76ñˆ‚ó≤BÇ&WFÑFñ∆ˆr"íÊ6∆˜6RÇì∑Fˆ7BÇ%ñ˜W"tï$TB66˜VÁBó2&VGí‚"ì∂vóB&Vg&W6ÖW6W"Çì∑÷V«6W≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$6ÜV6≤ñ˜W"V÷ñ¬f˜"FÜR6ˆÊfó&÷Fñˆ‚∆ñÊ≤¬FÜV‚∆ˆrñ‚FÚtï$TB‚#∑◊“ì∞¶7ñÊ2gVÊ7Fñˆ‚6fT&ñˆw&áíÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂ñbÇ7FFRÁW6W"ó&WGW&„∞¢6ˆÁ7B&ñÛ“BÇ'&ˆfñ∆T&ñÚ"íÁf«VRÁG&ñ“Çì∂6ˆÁ7B'WGFˆ„“BÇ&&ñÙf˜&“"ìÚÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“%6fñÊ~(
b#∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁWFFRá∂&ñ˜“íÊWÇ&ñB"«7FFRÁW6W"ÊñBì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢vóB∆ˆE&ˆfñ∆RÇì∑Fˆ7BÇ%ñ˜W"&ñˆw&áíÜ2&VV‚WFFVB‚"ì∑&VÊFW"Çì∞¢÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íì∂ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“%6fR&ñˆw&áí#∑◊–ß–¶7ñÊ2gVÊ7Fñˆ‚6fUW6W&Ê÷RÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7BW6W&Ê÷S“BÇ'6WGFñÊw5W6W&Ê÷R"íÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbÇıÂ∂◊£”ïı◊≥2√#“BÚÁFW7BáW6W&Ê÷Ríó∑7FGW2ÁFWáD6ˆÁFVÁC“%W6W&Ê÷R◊W7B&R>(	3#6Ü&7FW'2W6ñÊr∆WGFW'2¬ÁV÷&W'2¬˜"VÊFW'66˜&W2‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%6fñÊrW6W&Ê÷^(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁWFFRá∑W6W&Ê÷W“íÊWÇ&ñB"«7FFRÁW6W"ÊñBì∞¢ñbÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜"Ê6ˆFS””“##3SR#Ú%FÜBW6W&Ê÷Ró2«&VGíF∂V‚‚∆V6R6Üˆ˜6RÊ˜FÜW"‚#¶W'&˜"Ê÷W76vS∑&WGW&„∑–¢vóB∆ˆE&ˆfñ∆RÇì∑7FGW2ÁFWáD6ˆÁFVÁC“%W6W&Ê÷RWFFVB‚#∑&VÊFW"Çì∞ß–¶7ñÊ2gVÊ7Fñˆ‚6fTV÷ñ¬ÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7BV÷ñ√“BÇ'6WGFñÊw4V÷ñ¬"íÁf«VRÁG&ñ“Çì∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbÇV÷ñ¬ó∑7FGW2ÁFWáD6ˆÁFVÁC“$VÁFW"f∆ñBV÷ñ¬FG&W72‚#∑&WGW&„∑–¢ñbÜV÷ñ¬ÁFÙ∆˜vW$66RÇì””’7G&ñÊrá7FFRÁW6W"ÊV÷ñ««¬""íÁFÙ∆˜vW$66RÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“%FÜBó2«&VGíñ˜W"7W'&VÁBV÷ñ¬FG&W72‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%&WVW7FñÊrV÷ñ¬6ÜÊv^(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁWFFUW6W"á∂V÷ñ«“«∂V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢$6ˆÊfó&÷Fñˆ‚&WVW7FVB‚6ÜV6≤ñ˜W"V÷ñ¬ñÊ&˜ÇÜÊB7“fˆ∆FW"íÊBfˆ∆∆˜r7W&6^(	ó26ˆÊfó&÷Fñˆ‚ñÁ7G'V7FñˆÁ2‚ñ˜W"FG&W72÷íÊ˜B6ÜÊvRVÁFñ¬6ˆÊfó&÷VB‚#∞ß–¶7ñÊ2gVÊ7Fñˆ‚6fU77v˜&BÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B77v˜&C“BÇ'6WGFñÊw577v˜&B"íÁf«VS∂6ˆÁ7B6ˆÊfó&”“BÇ'6WGFñÊw577v˜&D6ˆÊfó&“"íÁf«VS∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbá77v˜&BÊ∆VÊwFÉ√Çó∑7FGW2ÁFWáD6ˆÁFVÁC“%W6RB∆V7BÇ6Ü&7FW'2f˜"ñ˜W"77v˜&B‚#∑&WGW&„∑–¢ñbá77v˜&B”÷6ˆÊfó&“ó∑7FGW2ÁFWáD6ˆÁFVÁC“%FÜR77v˜&G2FÚÊ˜B÷F6Ç‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%WFFñÊr77v˜&N(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁWFFUW6W"á∑77v˜&G“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢%77v˜&BWFFVB7V66W76gV∆«í‚#∞¢ñbÇW'&˜"ó≤BÇ'6WGFñÊw577v˜&B"íÁf«VS“"#≤BÇ'6WGFñÊw577v˜&D6ˆÊfó&“"íÁf«VS“"#∑–ß–¶7ñÊ2gVÊ7Fñˆ‚∆ˆv˜WBÇó∂ñbá7FFRÁ&V«Fñ÷T6ÜÊÊV¬ó∂vóB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÁ&V«Fñ÷T6ÜÊÊV¬ì∑7FFRÁ&V«Fñ÷T6ÜÊÊV√÷ÁV∆√∑÷ñbá7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV¬ó∂vóB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV¬ì∑7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV√÷ÁV∆√∑÷vóB6"ÊWFÇÁ6ñv‰˜WBÇì∑7FFRÁW6W#÷ÁV∆√∑7FFRÁ&ˆfñ∆S÷ÁV∆√∑7FFRÊ6ˆ÷◊VÊóFñW3’µ”∑7FFRÁFá&VG3’µ”∑Fˆ7BÇ$∆ˆvvVB˜WB‚"ì∂ÊbÇ&Üˆ÷R"ó–ß6"ÊWFÇÊˆ‰WFÖ7FFT6ÜÊvRÇÜWfVÁB«6W76ñˆ‚ì”Á∞¢ñbÜWfVÁC””“tî‰ïDî≈ı4U54îÙ‚w«¬ÜWfVÁB”“uU4U%ıUDDTBrbg7FFRÁW6W#ÚÊñC””◊6W76ñˆ„ÚÁW6W#ÚÊñBíó&WGW&„∞¢6WEFñ÷V˜WBÇÇì”Á∂ñbÇvó&VE&W7F˜&ñÊu&˜WFRó&Vg&W6ÖW6W"ÇíÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚ÜW'&˜"íì∑“√ì∞ß“ì∞¶6ˆÁ7Btï$TEı$ıUDUÙ¥Uì“wvó&VCß&˜WFSßc"s∞¶6ˆÁ7Btï$TEÙ$4µı5D4µÙ¥Uì“wvó&VC¶&6≤◊7F6≥ßcs∞¶6ˆÁ7Btï$TEÙ$4µı5D4µÙƒî‘ïC”C∞¶∆WBvó&VE&W7F˜&ñÊu&˜WFS◊G'VS∞¶∆WBvó&VD&6¥'W7ì÷f«6S∞¶∆WBvó&VE&˜WFTÜó7F˜'ì’µ”∞¶∆WBvó&VD∆7E&˜WFS÷ÁV∆√∞¶∆WBvó&VD'&˜w6W$FWFÉ”∞¶∆WBvó&VD'&˜w6W$Üó7F˜'ï&VGì÷f«6S∞¶∆WBvó&VD'&˜w6W%&W7F˜&S’&ˆ÷ó6RÁ&W6ˆ«fRÇì∞¶∆WBvó&VD'&˜w6W%&W7F˜&U6WVVÊ6S”∞¶gVÊ7Fñˆ‚vó&VD'&˜w6W$VÁG'íáW6W$ñB∆VÁG'ì÷Üó7F˜'íÁ7FFSÚÁvó&VE&˜WFRó∞¢&WGW&‚VÁG'ìÚÁ&˜WFSÚÁW6W$ñC””◊W6W$ñBbgGóVˆbVÁG'íÁ&˜WFRÁvS””“w7G&ñÊrrb`¢ÁV÷&W"Êó56fTñÁFVvW"ÜVÁG'íÊFWFÇíbfVÁG'íÊFWFÉ„”ˆVÁG'ì¶ÁV∆√∞ß–¶gVÊ7Fñˆ‚w&óFUvó&VD'&˜w6W%&˜WFRá&˜WFR«W6Çó∞¢6ˆÁ7BFWFÉ◊W6É˜vó&VD'&˜w6W$FWFÇ≥ßvó&VD'&˜w6W$FWFÉ∞¢6ˆÁ7BVÁG'ì◊∑&˜WFR∆FWFÇ∆&6µ7F6≥ßvó&VE&˜WFTÜó7F˜'ó”∞¢G'ó∞¢ñbÇW6Çbgvó&VD'&˜w6W$Üó7F˜'ï&VGíbd•4Ù‚Á7G&ñÊvñgíÜÜó7F˜'íÁ7FFSÚÁvó&VE&˜WFRì””‘•4Ù‚Á7G&ñÊvñgíÜVÁG'ííó&WGW&„∞¢6ˆÁ7BÊWáC◊≤‚‚ÊÜó7F˜'íÁ7FFR«vó&VE&˜WFS¶VÁG'ó”∞¢ñbáW6ÇñÜó7F˜'íÁW6Ö7FFRÜÊWáB¬rrì∞¢V«6RÜó7F˜'íÁ&W∆6U7FFRÜÊWáB¬rrì∞¢vó&VD'&˜w6W$FWFÉ÷FWFÉ∞¢vó&VD'&˜w6W$Üó7F˜'ï&VGì◊G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢vó&VD'&˜w6W$FWFÉ”∞¢vó&VD'&˜w6W$Üó7F˜'ï&VGì÷f«6S∞¢6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B6fRtï$TB'&˜w6W"Üó7F˜'ír∆W'&˜"ì∞¢–ß–¶gVÊ7Fñˆ‚vó&VE&˜WFTñFVÁFóGíá&˜WFRó∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑&˜WFRÁW6W$ñB«&˜WFRÁvR«&˜WFRÊ6ˆ÷◊VÊóGîñB«&˜WFRÊ6ˆ÷◊VÊóGï6V7Fñˆ‚«&˜WFRÊ6ˆ÷◊VÊóGî÷ÊvW$˜V‚«&˜WFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V‚«&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñB«&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊR«&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñB«&˜WFRÊ÷V÷&W$ñB«&˜WFRÁFá&VDñB«&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚«&˜WFRÊFó66˜fW'î÷ˆFR«&˜WFRÁ6ˆ6ñ≈F"«&˜WFRÊVFóD66˜VÁD˜V‚«&˜WFRÁ7F˜&U6V7Fñˆ‚«&˜WFRÊvñgEF&vWB«&˜WFRÁ6Ê7GV'î6ˆ◊Êñˆ‰ñB«&˜WFRÁ6Ê7GV'ïfñWu“ì∞ß–¶6ˆÁ7Bvó&VE67&ˆ∆≈˜6óFñˆÁ3÷ÊWr÷Çì∞¶gVÊ7Fñˆ‚vó&VE67&ˆ∆ƒ∂Wíá&˜WFRó∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑vó&VE&˜WFTñFVÁFóGíá&˜WFRí«&˜WFRÊ6ˆ÷◊VÊóGîfVVEvR«&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvU“ì∞ß–¶gVÊ7Fñˆ‚&V÷V÷&W%vó&VE67&ˆ∆¬Çó∞¢ñbávó&VE&W7F˜&ñÊu&˜WFW««vó&VD&6¥'W7ó«¬vó&VD∆7E&˜WFRó&WGW&„∞¢6ˆÁ7BFá&VDñC◊vó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñG««vó&VD∆7E&˜WFRÁFá&VDñC∞¢6ˆÁ7B∆ˆs◊Fá&VDñBbgFá&VDñC””◊7FFRÊ7FófUFá&VCÚBÇv6ÜD∆ˆrrì¶ÁV∆√∞¢6ˆÁ7B&˜VÊG3÷∆ˆsÚÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B÷W76vS÷&˜VÊG3ı≤‚‚Ê∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷÷W76vR÷ñE“rï“ÊfñÊBÜÊˆFS”ÊÊˆFRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÊ&˜GFˆ”Ê&˜VÊG2ÁF˜ì¶ÁV∆√∞¢6ˆÁ7B∂Wì◊vó&VE67&ˆ∆ƒ∂Wíávó&VD∆7E&˜WFRì∞¢vó&VE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRÜ∂Wíì∞¢vó&VE67&ˆ∆≈˜6óFñˆÁ2Á6WBÜ∂Wí«∞¢F˜ßvñÊF˜rÁ67&ˆ∆≈í¿¢6ÜEF˜¶∆ˆsÚÁ67&ˆ∆≈F˜ÛˆÁV∆¬¿¢÷W76vTñC¶÷W76vSÚÊFF6WBÊ6ÜD÷W76vTñB¿¢÷W76vTˆfg6WC¶÷W76vSˆ÷W76vRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷&˜VÊG2ÁF˜£ ¢“ì∞¢ñbávó&VE67&ˆ∆≈˜6óFñˆÁ2Á6ó¶S„óvó&VE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRávó&VE67&ˆ∆≈˜6óFñˆÁ2Ê∂Wó2ÇíÊÊWáBÇíÁf«VRì∞ß–¶7ñÊ2gVÊ7Fñˆ‚&W7F˜&Uvó&VE67&ˆ∆¬á&˜WFRó∞¢6ˆÁ7B˜6óFñˆ„◊vó&VE67&ˆ∆≈˜6óFñˆÁ2ÊvWBávó&VE67&ˆ∆ƒ∂Wíá&˜WFRíì∞¢ñbÇ˜6óFñˆ‚ó&WGW&„∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢6ˆÁ7BFá&VDñC◊&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñG««&˜WFRÁFá&VDñC∞¢ñbÜ∆ˆrbgFá&VDñBbg7FFRÊ7FófUFá&VC””◊Fá&VDñBbg˜6óFñˆ‚Ê6ÜEF˜”÷ÁV∆¬ó∞¢6ˆÁ7B6V∆V7F˜#◊˜6óFñˆ‚Ê÷W76vTñCÚu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66Rá˜6óFñˆ‚Ê÷W76vTñBí≤r%“s¶ÁV∆√∞¢∆WBÊ6Ü˜#◊6V∆V7F˜#ˆ∆ˆrÁVW'ï6V∆V7F˜"á6V∆V7F˜"ì¶ÁV∆√∞¢f˜"Ü∆WBvS”∑6V∆V7F˜"bbÊ6Ü˜"bgvó&VDˆ∆FW$÷W76vW2Ê÷˜&RbgvS√∑vR≤≤ó∞¢6ˆÁ7Bfó'7C◊7FFRÊ÷W76vW5≥”ÚÊñC∞¢vóB∆ˆEvó&VDˆ∆FW$÷W76vW2Çì∞¢ñbÇ∆ˆrÊó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊Fá&VDñBó&WGW&„∞¢Ê6Ü˜#÷∆ˆrÁVW'ï6V∆V7F˜"á6V∆V7F˜"ì∞¢ñbá7FFRÊ÷W76vW5≥”ÚÊñC””÷fó'7Bñ'&V≥∞¢–¢∆ˆrÁ67&ˆ∆≈F˜÷Ê6Ü˜#ˆ∆ˆrÁ67&ˆ∆≈F˜∂Ê6Ü˜"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷∆ˆrÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜◊˜6óFñˆ‚Ê÷W76vTˆfg6WCß˜6óFñˆ‚Ê6ÜEF˜∞¢–¢vñÊF˜rÁ67&ˆ∆≈FÚá∑F˜ß˜6óFñˆ‚ÁF˜∆&VÜfñ˜#¢vñÁ7FÁBw“ì∞ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWC””÷Fˆ7V÷VÁG«∆WfVÁBÁF&vWC””“BÇv6ÜD∆ˆrríó&V÷V÷&W%vó&VE67&ˆ∆¬Çì∞ß“«∂6GW&SßG'VR«76ófSßG'VW“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«&V÷V÷&W%vó&VE67&ˆ∆¬«G'VRì∞¶gVÊ7Fñˆ‚WFFUvó&VD&6¥'WGFˆ‚Çó∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD&6¥'WGFˆ‚rì∞¢ñbÜ'WGFˆ‚ñ'WGFˆ‚ÊÜñFFV„“vó&VE&˜WFTÜó7F˜'íÊ∆VÊwFá««vó&VD&6¥'W7ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚vó&VDvÙ&6≤Çó∞¢ñbÜv∆ˆ&≈&ˆfñ∆U&WfñWró∂6∆˜6Tv∆ˆ&≈&ˆfñ∆U&WfñWráG'VRì∑&WGW&„∑–¢ñbávó&VD&6¥'W7ó«¬vó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÇó&WGW&„∞¢ñbávó&VD'&˜w6W$Üó7F˜'ï&VGíbgvó&VD'&˜w6W$FWFÉ„ó∞¢Üó7F˜'íÊ&6≤Çì∞¢&WGW&„∞¢–¢6ˆÁ7B&˜WFS◊vó&VE&˜WFTÜó7F˜'íÁ˜Çì∞¢ñbá&˜WFRÁW6W$ñB”“á7FFRÁW6W#ÚÊñG«∆ÁV∆¬íó∑vó&VE&˜WFTÜó7F˜'ì’µ”∑6fUvó&VE&˜WFRÇì∑&WGW&„∑–¢vó&VD&6¥'W7ì◊G'VS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢G'ó∂ñbÜvóB&W7F˜&Uvó&VE&˜WFRá&˜WFRíñvóB&W7F˜&Uvó&VE67&ˆ∆¬á&˜WFRì∂V«6RÊbÇvÜˆ÷Rrì∑–¢6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∑vó&VD∆7E&˜WFS÷ÁV∆√∑vó&VD&6¥'W7ì÷f«6S∑6fUvó&VE&˜WFRÇì∑WFFUvó&VD&6¥'WGFˆ‚Çì∑–ß–†¶gVÊ7Fñˆ‚ó5vó&VDñÊ&˜Ö&˜WFRá&˜WFRó∞¢&WGW&‚&˜WFSÚÁvS””“v6ÜG2rbb&˜WFRÁFá&VDñBbb≤vFó&V7Br¬vw&˜W2u“ÊñÊ6«VFW2á&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚ì∞ß–¶gVÊ7Fñˆ‚6fUvó&VE&˜WFRá&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'ì÷f«6Ró∞¢ñbávó&VE&W7F˜&ñÊu&˜WFW««vó&VD&6¥'W7íó&WGW&„∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÁvS””“v6ˆ÷◊VÊóGír∆6ˆ÷◊VÊóGï&ˆfñ∆TñC÷6ˆ÷◊VÊóGì˜7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC¶ÁV∆√∞¢6ˆÁ7B&˜WFS◊∞¢W6W$ñCß7FFRÁW6W#ÚÊñG«∆ÁV∆¬¿¢vSß7FFRÁvR¿¢6ˆ÷◊VÊóGîñC¶6ˆ÷◊VÊóGì˜7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC¶ÁV∆¬¿¢6ˆ÷◊VÊóGï6V7Fñˆ„¶6ˆ÷◊VÊóGì˜7FFRÊ6ˆ÷◊VÊóGïF#¶ÁV∆¬¿¢6ˆ÷◊VÊóGîfVVEvS¶6ˆ÷◊VÊóGíbgvó&VDfVVEvRÁ66˜S””÷6ˆ÷◊VÊóGîfVVEvU66˜Rá7FFRÁW6W#ÚÊñB«7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«7FFRÊ6ˆ÷◊VÊóGïF"ì˜vó&VDfVVEvRÁvS¶ÁV∆¬¿¢6ˆ÷◊VÊóGîFó&V7F˜'ïvS¶6ˆ÷◊VÊóGíbg7FFRÊ6ˆ÷◊VÊóGïF#””“v÷V÷&W'2rbgvó&VDFó&V7F˜'ïvRÁ66˜S””◊7FFRÁW6W#ÚÊñB≤s¢r∑7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC˜vó&VDFó&V7F˜'ïvRÁvS¶ÁV∆¬¿¢6ˆ÷◊VÊóGî÷ÊvW$˜V„¶6ˆ÷◊VÊóGíbg7FFRÊ÷ÊvW$˜V‚¿¢6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V„¶6ˆ÷◊VÊóGíbg7FFRÊ∆VFW&&ˆ&D˜V‚¿¢6ˆ÷◊VÊóGï&ˆfñ∆TñB¿¢6ˆ÷◊VÊóGïvñ∂îñC¶6ˆ÷◊VÊóGìÚBÇv6ˆ÷◊VÊóGïvñ∂ï&VFW"rìÚÊFF6WBÁvñ∂îñC¶ÁV∆¬¿¢6ˆ÷◊VÊóGï&ˆfñ∆UÊS¶6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊSÚÁW6W$ñC””÷6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRÊ6ñC””◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC˜7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRÁÊS¶ÁV∆¬¿¢6ˆ÷◊VÊóGïFá&VDñC¶6ˆ÷◊VÊóGíbg7FFRÊ6ˆ÷◊VÊóGïF#””“v6ÜG2rbb6ˆ÷◊VÊóGï&ˆfñ∆TñC˜7FFRÊ7FófUFá&VC¶ÁV∆¬¿¢÷V÷&W$ñCß7FFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rs˜7FFRÁfñWvñÊu&ˆfñ∆SÚÊñC¶ÁV∆¬¿¢Fá&VDñCß7FFRÁvS””“v6ÜG2s˜7FFRÊ7FófUFá&VC¶ÁV∆¬¿¢v∆ˆ&ƒ6ÜE6V7Fñˆ„ß7FFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚¿¢Fó66˜fW'î÷ˆFSß7FFRÊFó66˜fW'î÷ˆFR¿¢6ˆ6ñ≈F#ß7FFRÁ&ˆfñ∆U6ˆ6ñ≈F"¿¢VFóD66˜VÁD˜V„ß7FFRÁvS””“w&ˆfñ∆Rrbg7FFRÊVFóD66˜VÁD˜V‚¿¢7F˜&U6V7Fñˆ„ßvó&VE7F˜&U6V7Fñˆ‚¿¢vñgEF&vWCß7FFRÁvS””“w7F˜&Rrbgvó&VE7F˜&U6V7Fñˆ„””“vvñgG2s˜vó&VDvñgEF&vWC¶ÁV∆¬¿¢6Ê7GV'î6ˆ◊Êñˆ‰ñCß7FFRÁvS””“wWG2s˜7FFRÁñˆ∂î∆ó7FñÊt6ˆ◊Êñˆ‰ñC¶ÁV∆¬¿¢6Ê7GV'ïfñWsß7FFRÁñˆ∂ï6Ê7GV'ïfñWp¢”∞¢6ˆÁ7B66˜VÁD6ÜÊvVC◊vó&VD∆7E&˜WFRbgvó&VD∆7E&˜WFRÁW6W$ñB”◊&˜WFRÁW6W$ñC∞¢6ˆÁ7B6ÜÊvVC◊vó&VD∆7E&˜WFRbb66˜VÁD6ÜÊvVBbgvó&VE&˜WFTñFVÁFóGíávó&VD∆7E&˜WFRí”◊vó&VE&˜WFTñFVÁFóGíá&˜WFRì∞¢6ˆÁ7B&W∆6S◊&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'ì””◊G'VRbf6ÜÊvVBbfó5vó&VDñÊ&˜Ö&˜WFRávó&VE&˜WFTÜó7F˜'íÊBÇ”ííb`¢vó&VD∆7E&˜WFRÁvS””“v6ˆ÷◊VÊóGírbgvó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGï6V7Fñˆ„””“v6ÜG2rbbvó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBb`¢&˜WFRÁvS””“v6ˆ÷◊VÊóGírbg&˜WFRÊ6ˆ÷◊VÊóGîñC””◊vó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGîñBbd&ˆˆ∆V‚á&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBì∞¢ñbÜ66˜VÁD6ÜÊvVBó∑vó&VE&˜WFTÜó7F˜'ì’µ”∑vó&VD'&˜w6W$FWFÉ”∑–¢V«6RñbÜ6ÜÊvVBbb&W∆6Ró∞¢vó&VE&˜WFTÜó7F˜'íÁW6Çávó&VD∆7E&˜WFRì∞¢ñbávó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÉÂtï$TEÙ$4µı5D4µÙƒî‘ïBóvó&VE&˜WFTÜó7F˜'íÁ6ÜñgBÇì∞¢–¢vó&VD∆7E&˜WFS◊&˜WFS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢w&óFUvó&VD'&˜w6W%&˜WFRá&˜WFR∆6ÜÊvVBbb&W∆6Rbgvó&VD'&˜w6W$Üó7F˜'ï&VGíì∞¢G'ó∞¢6W76ñˆÂ7F˜&vRÁ6WDóFV“Ötï$TEı$ıUDUÙ¥Uíƒ•4Ù‚Á7G&ñÊvñgíá&˜WFRíì∞¢6W76ñˆÂ7F˜&vRÁ6WDóFV“Ötï$TEÙ$4µı5D4µÙ¥Uíƒ•4Ù‚Á7G&ñÊvñgíávó&VE&˜WFTÜó7F˜'ííì∞¢–¢6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B6fRtï$TB&˜WFRr∆W'&˜"ì∑–ß–¶gVÊ7Fñˆ‚f∆ñEvó&VD&6µ7F6≤á&˜WFW2«W6W$ñBó∞¢&WGW&‚'&íÊó4'&íá&˜WFW2ì˜&˜WFW2Êfñ«FW"á&˜WFS”Á&˜WFSÚÁW6W$ñC””◊W6W$ñBbgGóVˆb&˜WFRÁvS””“w7G&ñÊrríÁ6∆ñ6RÇ’tï$TEÙ$4µı5D4µÙƒî‘ïBì•µ”∞ß–¶gVÊ7Fñˆ‚&VEvó&VD&6µ7F6≤áW6W$ñBó∞¢G'ó∞¢6ˆÁ7B&˜WFW3‘•4Ù‚Á'6Rá6W76ñˆÂ7F˜&vRÊvWDóFV“Ötï$TEÙ$4µı5D4µÙ¥Uíó«¬uµ“rì∞¢&WGW&‚f∆ñEvó&VD&6µ7F6≤á&˜WFW2«W6W$ñBì∞¢÷6F6ÇÜW'&˜"ó∑&WGW&‚µ”∑–ß–¶gVÊ7Fñˆ‚&VEvó&VE&˜WFRÇó∞¢G'ó∞¢6ˆÁ7B&˜WFS‘•4Ù‚Á'6Rá6W76ñˆÂ7F˜&vRÊvWDóFV“Ötï$TEı$ıUDUÙ¥Uíó«¬vÁV∆¬rì∞¢ñbá&˜WFRó&WGW&‚&˜WFS∞¢&WGW&‚∞¢vSß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7EvRró«¬vÜˆ÷Rr¿¢6ˆ÷◊VÊóGîñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGírí¿¢6ˆ÷◊VÊóGï&ˆfñ∆TñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGï&ˆfñ∆Rrí¿¢÷V÷&W$ñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶˜VÊVD÷V÷&W"rí¿¢v∆ˆ&ƒ6ÜE6V7Fñˆ„ß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶v∆ˆ&ƒ6ÜE6V7Fñˆ‚rí¿¢7F˜&U6V7Fñˆ„ß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VCß7F˜&U6V7Fñˆ‚rí¿¢6Ê7GV'ïfñWsß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VCß6Ê7GV'ïfñWrrê¢”∞¢÷6F6ÇÜW'&˜"ó∑&WGW&‚∑vS¢vÜˆ÷Rw”∑–ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw˜7FFRr∆WfVÁC”Á∞¢ñbávó&VE&W7F˜&ñÊu&˜WFRó&WGW&„∞¢6ˆÁ7B6WVVÊ6S“≤∑vó&VD'&˜w6W%&W7F˜&U6WVVÊ6S∞¢6ˆÁ7BVÁG'ì÷WfVÁBÁ7FFSÚÁvó&VE&˜WFS∞¢vó&VD&6¥'W7ì◊G'VS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢vó&VD'&˜w6W%&W7F˜&S◊vó&VD'&˜w6W%&W7F˜&RÁFÜV‚Ü7ñÊ2Çì”Á∞¢ñbá6WVVÊ6R”◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6Ró&WGW&„∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñG«∆ÁV∆√∞¢6ˆÁ7BF&vWC◊vó&VD'&˜w6W$VÁG'íáW6W$ñB∆VÁG'ìÛ˜∑“ì∞¢vó&VD'&˜w6W$FWFÉ◊F&vWCÚÊFWFá«√∞¢vó&VE&˜WFTÜó7F˜'ì◊f∆ñEvó&VD&6µ7F6≤áF&vWCÚÊ&6µ7F6≤«W6W$ñBì∞¢G'ó∞¢ñbáF&vWBbfvóB&W7F˜&Uvó&VE&˜WFRáF&vWBÁ&˜WFRíó∞¢ñbá6WVVÊ6S””◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6RñvóB&W7F˜&Uvó&VE67&ˆ∆¬áF&vWBÁ&˜WFRì∞¢÷V«6RÊbÇvÜˆ÷Rrì∞¢÷6F6ÇÜW'&˜"ó∞¢Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢ÊbÇvÜˆ÷Rrì∞¢÷fñÊ∆«ó∞¢ñbá6WVVÊ6S””◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6Ró∞¢vó&VD∆7E&˜WFS÷ÁV∆√∞¢vó&VD&6¥'W7ì÷f«6S∞¢6fUvó&VE&˜WFRÇì∞¢–¢–¢“ì∞ß“ì∞ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«6fUvó&VE&˜WFRì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÜFˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró6fUvó&VE&˜WFRÇì∑“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁVWVT÷ñ7&˜F6≤á6fUvó&VE&˜WFRí«G'VRì∞¶7ñÊ2gVÊ7Fñˆ‚&W7F˜&Uvó&VE&˜WFRá&˜WFRó∞¢ñbÑˆ&¶V7BÊÜ4˜v‚á&˜WFR¬wW6W$ñBríbg&˜WFRÁW6W$ñB”“á7FFRÁW6W#ÚÊñG«∆ÁV∆¬íó&WGW&‚f«6S∞¢ñbÇ7FFRÁW6W"be≤v÷V÷&W"◊&ˆfñ∆Rr¬w&ˆfñ∆R◊6ˆ6ñ¬r¬vv∆ˆ&¬÷÷V÷&W'2r¬v6ˆ÷◊VÊóGír¬vÊ˜Fñfñ6FñˆÁ2r¬v6ÜG2u“ÊñÊ6«VFW2á&˜WFRÁvRíó&WGW&‚f«6S∞¢ñbá&˜WFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rrbg&˜WFRÊ÷V÷&W$ñBó∞¢vóB˜V‰÷V÷&W%&ˆfñ∆Rá&˜WFRÊ÷V÷&W$ñBì∞¢&WGW&‚7FFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rs∞¢–¢ñbá&˜WFRÁvS””“v6ˆ÷◊VÊóGírbg&˜WFRÊ6ˆ÷◊VÊóGîñBó∞¢ñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbg&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRó7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS◊∂6ñCß&˜WFRÊ6ˆ÷◊VÊóGîñB«W6W$ñCß&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«ÊSß&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊW”∞¢6ˆÁ7B6V7Fñˆ„◊&˜WFRÊ6ˆ÷◊VÊóGï6V7FñˆÁ«¬v∆FW7Bs∞¢vó&VDfVVEvS◊∑66˜S¶6ˆ÷◊VÊóGîfVVEvU66˜Rá7FFRÁW6W"ÊñB«&˜WFRÊ6ˆ÷◊VÊóGîñB«6V7Fñˆ‚í«vSß&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîfVVEvRó”∞¢ñbá6V7Fñˆ„””“v÷V÷&W'2ró∞¢vó&VDFó&V7F˜'ïvS◊∑66˜Sß7FFRÁW6W"ÊñB≤s¢r∑&˜WFRÊ6ˆ÷◊VÊóGîñB«vSß&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvRó”∞¢–¢vóB˜V‰6ˆ÷◊VÊóGíá&˜WFRÊ6ˆ÷◊VÊóGîñB«6V7Fñˆ‚ì∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró&WGW&‚G'VS∞¢ñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbbá6V7Fñˆ‚”“w&ˆfñ∆Rw««&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB”◊7FFRÁW6W"ÊñBíó∞¢vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆Rá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«&˜WFRÊ6ˆ÷◊VÊóGîñBì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC””◊7FFRÁW6W"ÊñG««6V7Fñˆ„””“w&ˆfñ∆Rró∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çw&ˆfñ∆Rrì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGî÷ÊvW$˜V‚be≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ríó∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv÷ÊvW"rì∞¢÷V«6RñbÖ≤v6ÜG2r¬vÊ˜Fñfñ6FñˆÁ2u“ÊñÊ6«VFW2á6V7Fñˆ‚íó∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚á6V7Fñˆ‚ì∞¢ñbá6V7Fñˆ„””“v6ÜG2rbg&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBbg7FFRÁFá&VG2Á6ˆ÷RáFá&VC”‡¢Fá&VBÊñC””◊&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBbbáFá&VBÊ6ˆ÷◊VÊóGïˆñG««Fá&VBÊ6ˆ÷◊VÊóGîñBì””◊&˜WFRÊ6ˆ÷◊VÊóGîñ@¢íñvóB˜VÂFá&VBá&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBì∞¢–¢ñbá&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñBó∞¢6ˆÁ7BVÁG&ñW3÷6ˆ÷◊VÊóGîfVVE˜7G2Çwvñ∂ír«7FFRÁ˜7G2«7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2ì∞¢6ˆÁ7B7W'&VÁC÷VÁG&ñW2ÊfñÊBá˜7C”Á˜7BÊñC””◊&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñBì∞¢ñbÜ7W'&VÁBñ˜V‰6ˆ÷◊VÊóGïvñ∂íá7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊSÚÁÊR”“w6fVBs¢VÁG&ñW2Êfñ«FW"á˜7C”Á˜7BÊWFÜ˜%ˆñC””÷7W'&VÁBÊWFÜ˜%ˆñBì¶VÁG&ñW2∆7W'&VÁBÊñBì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V‚bb7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbb7FFRÊ7FófUFá&VBñvóB˜V‰6ˆ÷◊VÊóGî∆VFW&&ˆ&BÇì∞¢ñbá6V7Fñˆ„””“v÷V÷&W'2rbb&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbf6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì””◊VÊFVfñÊVBó∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íá7FFRÊ7FófT6ˆ÷◊VÊóGí∆f«6R«&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvRíì∞¢–¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“vv∆ˆ&¬÷÷V÷&W'2ró∞¢7FFRÁvS“vv∆ˆ&¬÷÷V÷&W'2s∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬ÇrÁF"ríÊf˜$V6ÇáF#”ÁF"Ê6∆74∆ó7BÁFˆvv∆RÇv7FófRr«F"ÊFF6WBÁvS””“vÜˆ÷Rríì∞¢&VÊFW"Çì∞¢vóB∆ˆDv∆ˆ&ƒ÷V÷&W$Fó&V7F˜'íáG'VRì∞¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“vÊ˜Fñfñ6FñˆÁ2ró∂vóB˜V‰Ê˜Fñfñ6FñˆÁ2Çì∑&WGW&‚G'VS∑–¢ñbá&˜WFRÁvS””“w&ˆfñ∆R◊6ˆ6ñ¬ró∞¢7FFRÁvS“w&ˆfñ∆R◊6ˆ6ñ¬s∞¢7FFRÁ&ˆfñ∆U6ˆ6ñ≈F#◊&˜WFRÁ6ˆ6ñ≈F'«¬vfˆ∆∆˜vñÊrs∞¢&VÊFW"Çì∞¢&WGW&‚G'VS∞¢–¢ñbÑˆ&¶V7BÊÜ4˜v‚Ö$ÙdîƒUıtU2«&˜WFRÁvRíó∞¢ñbÇ7FFRÁW6W"ó&WGW&‚f«6S∞¢Êbá&˜WFRÁvRì∞¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“v6ÜG2ró∞¢ÊbÇv6ÜG2r«∂6ÜE6V7Fñˆ„•≤vv∆ˆ&¬r¬v6ˆ÷◊VÊóFñW2r¬vFó&V7Br¬vw&˜W2r¬v∆¬u“ÊñÊ6«VFW2á&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚ì˜&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ„¢v∆¬r∆∆ˆD6ÜDñÊ&˜É¶f«6W“ì∞¢vóB∆ˆEFá&VG2Çì∞¢ñbá7FFRÁFá&VG2Á6ˆ÷RáFá&VC”ÁFá&VBÊñC””◊&˜WFRÁFá&VDñBbfó4v∆ˆ&≈Fá&VBáFá&VBííñvóB˜VÂFá&VBá&˜WFRÁFá&VDñBì∞¢&WGW&‚G'VS∞¢–¢6ˆÁ7BvW3’≤vÜˆ÷Rr¬vFó66˜fW"r¬v∆¬÷6ˆ÷◊VÊóFñW2r¬wñ˜W"÷6ˆ÷◊VÊóFñW2r¬wWG2r¬w7F˜&Rr¬w&ˆfñ∆Rr¬v6ˆ÷◊VÊóFñW2r¬wV˜∆Rr¬v7&VFRr¬v'Vw2r¬vfVGW&W2r¬vfVGW&R◊f˜FñÊru”∞¢ñbÇvW2ÊñÊ6«VFW2á&˜WFRÁvRó«¬Ö≤v'Vw2r¬vfVGW&W2u“ÊñÊ6«VFW2á&˜WFRÁvRíbbvó&VE7Ffd66W72íó&WGW&‚f«6S∞¢ñbá&˜WFRÁvS””“w&ˆfñ∆Rró7FFRÊVFóD66˜VÁD˜V„“&˜WFRÊVFóD66˜VÁD˜V„∞¢Êbá&˜WFRÁvR«∞¢Fó66˜fW'î÷ˆFSß&˜WFRÊFó66˜fW'î÷ˆFW«¬rr¿¢7F˜&U6V7Fñˆ„•≤w&ˆfñ∆Rr¬wñˆ∂ír¬vvñgG2u“ÊñÊ6«VFW2á&˜WFRÁ7F˜&U6V7Fñˆ‚ì˜&˜WFRÁ7F˜&U6V7Fñˆ„¢vÜˆ÷Rr¿¢vñgEF&vWCß&˜WFRÊvñgEF&vWG«∆ÁV∆¬¿¢6Ê7GV'î6ˆ◊Êñˆ‰ñCß&˜WFRÁ6Ê7GV'î6ˆ◊Êñˆ‰ñB¿¢6Ê7GV'ïfñWs•≤v˜vÊVBr¬w7V÷÷ˆ‚r¬w˜VÊBr¬vWÜ6ÜÊvRr¬vGVV«2r¬v6ˆ◊VÊFóV“r¬vWáVFóFñˆÁ2u“ÊñÊ6«VFW2á&˜WFRÁ6Ê7GV'ïfñWrì˜&˜WFRÁ6Ê7GV'ïfñWsß&˜WFRÁ6Ê7GV'ïfñWs””“vGVV¬◊&W7V«G2sÚvGVV«2s¢vÜˆ÷Rp¢“ì∞¢&WGW&‚G'VS∞ß–¶7ñÊ2gVÊ7Fñˆ‚ñÊóBÇó∞¢6ˆÁ7B&˜WFS◊&VEvó&VE&˜WFRÇì∞¢G'ó∞¢vóB&Vg&W6ÖW6W"Çì∞¢ñbávó&VD÷ñÁFVÊÊ6UW6VBÇíó&WGW&„∞¢WFFT6ˆ÷◊VÊóGîÊfñvFñˆ‚Çì∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñG«∆ÁV∆√∞¢ñbÇvóB˜VÂ6Ü&VD6ˆ÷◊VÊóGï˜7BÇíó∞¢6ˆÁ7BVÁG'ì◊vó&VD'&˜w6W$VÁG'íáW6W$ñBì∞¢ñbÜvóB&W7F˜&Uvó&VE&˜WFRÜVÁG'ìÚÁ&˜WFW««&˜WFRíó∞¢ñbÜVÁG'íó∞¢vó&VD'&˜w6W$FWFÉ÷VÁG'íÊFWFÉ∞¢vó&VE&˜WFTÜó7F˜'ì◊f∆ñEvó&VD&6µ7F6≤ÜVÁG'íÊ&6µ7F6≤«W6W$ñBì∞¢÷V«6Rñbá&˜WFRÁW6W$ñC””◊W6W$ñBóvó&VE&˜WFTÜó7F˜'ì◊&VEvó&VD&6µ7F6≤áW6W$ñBì∞¢÷V«6RÊbÇvÜˆ÷Rrì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢6ˆÁ6ˆ∆RÊW'&˜"Çutï$TB7F'GWfñ∆VBr∆W'&˜"ì∞¢&VÊFW"Çì∞¢÷fñÊ∆«ó∞¢vó&VE&W7F˜&ñÊu&˜WFS÷f«6S∞¢ñbÇvó&VD÷ñÁFVÊÊ6UW6VBÇíó6fUvó&VE&˜WFRÇì∞¢–ß–¶ñbÇ'6W'fñ6Uv˜&∂W""ñ‚ÊfñvF˜"óvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Ç&∆ˆB"¬Çì”ÊÊfñvF˜"Á6W'fñ6Uv˜&∂W"Á&Vvó7FW"Ç"‚˜7rÊß2"íÊ6F6ÇÇÇì”Á∑“íì∞†¶6ˆÁ7Bvó&VE&V∆V6TÊ˜FW3’∞¢∂FFS¢s##b”"”Br∆∆&V√¢tFV6V÷&W"B¬##br∆VÁG&ñW3•∞¢≤u6Ü&VBfˆ∆FW"r¬t˜V‚6Ü&VBfˆ∆FW"ñ‚6ˆ÷◊VÊóGíFÚ'&˜w6RÜ˜F˜2ÊBtîg2‚6Üˆ˜6R‚∆'V“vÜV‚W∆ˆFñÊr¬÷˜fRñ˜W"WÜó7FñÊrÜ˜F˜2&WGvVV‚∆'V◊2¬˜"f∆r‚ñ÷vRf˜"÷ˆFW&F˜'2‚u“¿¢≤t7W7Fˆ“6ÜB7Fñ6∂W'2r¬t˜V‚7Fñ6∂W'2ñ‚6ÜBFÚ6fRÊB&WW6Rñ˜W"˜v‚•r¬‰r¬vV%¬˜"tîb7Fñ6∂W'2WFÚ"‘"‚u–¢◊“¿¢∂FFS¢s##b”"”2r∆∆&V√¢tFV6V÷&W"2¬##br∆VÁG&ñW3•∞¢≤t6ˆ÷◊VÊóGíVóß¶W2r¬u∆íˆÊRVW7Fñˆ‚BFñ÷Rñ‚6∆76ñ2¬Fñ÷VB¬˜"ÜV∆¬÷ˆFR‚FÜRVó¢&Ê∂ñÊw2W6Rñ˜W"fó'7B6ˆ◊∆WFVBGFV◊B‚u“¿¢≤uñˆ∂í6&R&ˆÊG2r¬t6&Rˆ‚6W&FRFó2FÚVÊ∆ˆ6≤f÷ñ∆ñ"¬G'W7FVB¬ÊB∂ñÊG&VB‚FÜ˜6RFñW'2FB"R¬BR¬ÊBbRÖÊBˆñÁG2FÚ6&R◊6ÜVWB7FñˆÁ2ÊB6∂ñ∆«2‚u“¿¢≤tFó&V7B6ÜG2r¬tfñÊB6ˆÁfW'6FñˆÁ2'íFÜR˜FÜW"÷V÷&W.(	ó2Ü˜FÚÊBf∆r÷W76vR˜"ñ÷vRg&ˆ“óG2˜FñˆÁ2÷VÁR‚u“¿¢≤uñ˜W"6ˆ÷◊VÊóFñW2r¬tÜˆ÷RW6W2ñ˜W"7W7Fˆ“6ˆ÷◊VÊóGí˜&FW"ÊB6∂ó2FÜR&V6VÁB6ˆ÷◊VÊóFñW2∆ó7B‚u–¢◊“¿¢∂FFS¢s##b”"”"r∆∆&V√¢tFV6V÷&W""¬##br∆VÁG&ñW3•∞¢≤uvF6Ç'Gír¬u7F'Bñ˜UGV&R'GíñÁ6ñFR6ÜBÊB˜7B¶ˆñ‚vF6Ç'GíñÁfóFFñˆ‚‚áóW&&V“ˆffW'2ñ‚÷6ÜB∆ñ&6≤¬W'6ˆÊ¬ñÊ6Ç¶ˆˆ“¬÷˜f&∆R÷ñÊí◊∆ñW"¬ÊB‚˜FñˆÊ¬6W&FRvñÊF˜rf˜"FÜR6÷R&ˆˆ“‚u“¿¢≤tÊ˜Fñfñ6FñˆÁ2r¬t÷&≤v∆ˆ&¬ÊB6ˆ÷◊VÊóGíÊ˜Fñfñ6FñˆÁ22&VB6W&FV«í‚ñÁ6ñFR6ˆ÷◊VÊóGí¬FÜR'WGFˆ‚∆ñW2FÚFÜB6ˆ÷◊VÊóGí‚VÊFñÊr6ÜB&WVW7G27Fífó6ñ&∆R‚u“¿¢≤t◊íñˆ∂ír¬u6˜'Bñ˜W"6ˆ◊ÊñˆÁ2'í&&óGí¬∆WfV¬¬˜"Ê÷R‚fVVB¬G&ñ‚¬ÊB&W7B6Ü˜rvÜV‚FÜWû(	ó&R&VGíÊB6˜VÁBF˜v‚vÜñ∆RFÜWí&V6Ü&vR‚u“¿¢≤tí&˜B&FvW2r¬t∆ˆˆ≤f˜"FÜRí&˜B∆&V¬ñ‚6ÜG2¬ˆ‚&ˆfñ∆W2¬ÊBñ‚÷V÷&W"∆ó7G2‚u–¢◊“¿¢∂FFS¢s##b””#ír∆∆&V√¢tÊ˜fV÷&W"#í¬##br∆VÁG&ñW3•∞¢≤uñˆ∂íÜˆ∆∆˜rr¬t'&˜w6RFÜRñˆ∂í6ˆ◊VÊFóV“'íÊ÷R˜"&&óGíÊB6VRV6Ç7V6ñW>(	íw&˜wFÇ7FvW2‚u“¿¢≤tGVV¬&VÊr¬t˜V‚&GF∆RÜó7F˜'íFÚ&WfñWr&W7V«G2ÊB&˜VÊB∆ˆw2¬˜"fñ«FW"'í&˜BÊB÷V÷&W"GVV«2‚u“¿¢≤u&ˆfñ∆W2r¬u&ˆfñ∆RÜ˜F˜2W6R6ó&7V∆"g&÷W2¬ñ∆«W7G&FVBÊ÷R&FvW2fóB∆ˆÊvW"Ê÷W2¬ÊBW6W&Ê÷W2ÜfR#÷6Ü&7FW"∆ñ÷óB‚u“¿¢≤tÊfñvFñˆ‚r¬t'&˜w6W"&6≤ÊBf˜'v&B&W7F˜&Rtï$TB67&VVÁ2¬ñÊ6«VFñÊr7F˜&RvñgBvW2‚u“¿¢≤tÊ˜Fñfñ6FñˆÁ2r¬t∆ˆBˆ∆FW"v∆ˆ&¬ÊB6ˆ÷◊VÊóGíÊ˜Fñfñ6FñˆÁ2vÜñ∆RÊWrˆÊW2'&ófR‚u–¢◊–•”∞†¶gVÊ7Fñˆ‚˜VÂvó&VD6ÜÊvV∆ˆrá&WGW&‰fˆ7W2ó∞¢ñbÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷Fñ∆ˆrs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬wvó&VD6ÜÊvV∆ˆuFóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“'vó&VD6ÜÊvV∆ˆuFóF∆R#ÂvÜN(	ó2ÊWrñ‚tï$TC¬ˆÉ#‚r∞¢vó&VE&V∆V6TÊ˜FW2Ê÷á&V∆V6S”‚s«6V7Fñˆ„„∆É3„«Fñ÷RFFWFñ÷S“"r∂W66TÖD‘¬á&V∆V6RÊFFRí≤r#‚r∂W66TÖD‘¬á&V∆V6RÊ∆&V¬í≤s¬˜Fñ÷S„¬ˆÉ3„«V√‚r∞¢&V∆V6RÊVÁG&ñW2Ê÷ÇÖ∑FóF∆R∆FWFñ≈“ì”‚s∆∆ì„«7G&ˆÊs‚r∂W66TÖD‘¬áFóF∆Rí≤s¬˜7G&ˆÊs‚+rr∂W66TÖD‘¬ÜFWFñ¬í≤s¬ˆ∆ì‚ríÊ¶ˆñ‚Çrrí≤s¬˜V√„¬˜6V7Fñˆ„‚ríÊ¶ˆñ‚Çrrí∞¢s∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í"WFˆfˆ7W3‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”‚s∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∂Fñ∆ˆrÁ&V÷˜fRÇì∑&WGW&‰fˆ7W2Êfˆ7W2Çì∑“«∂ˆÊ6SßG'VW“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–†¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2Ü÷ˆFR∆6ˆ÷◊VÊóGì÷ÁV∆¬ó∞¢6ˆÁ7B7F˜#◊7FFRÁW6W#ÚÊñC∞¢ñbÇ7F˜"«¬Ü6ˆ÷◊VÊóGíbf6ˆ÷◊VÊóGíÊ˜vÊW%ˆñB”÷7F˜"íó&WGW&„∞¢6ˆÁ7B7Ffc÷÷ˆFS””“w7Ffb÷∆ó7Br¬6ˆFW3÷÷ˆFS””“v6ˆFR÷∆ó7Bs∞¢6ˆÁ7B6ÊFñFFW3◊7FfcÚá7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'7«≈µ“íÊfñ«FW"Ü÷V÷&W#”Ê÷V÷&W"Á&ˆ∆S””“v÷V÷&W"rbb÷V÷&W"Ê&ÊÊVBì•µ”∞¢6ˆÁ7BFóF∆S◊7FfcÚt÷ÊvR7FfbñÁfóFFñˆÁ2s¶6ˆFW3Út6ˆ÷◊VÊóGíñÁfóFR6ˆFW2s¶÷ˆFS””“w&VFVV“sÚu&VFVV“6ˆ÷◊VÊóGíñÁfóFR6ˆFRs¢u7FfbñÁfóFFñˆÁ2s∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆráFóF∆R∆ ¢G∑7Ffg«∆6ˆFW3Ús«6∆73“&ÜñÁB#‰ñÁfóFFñˆÁ2Wáó&RgFW"6WfV‚Fó2„¬˜‚s¢rw–¢G∂6ˆFW3Ús«6∆73“&ÜñÁB#‰ÁñˆÊRvóFÇ‚7FófR6ˆFR6‚¶ˆñ‚FÜó26ˆ÷◊VÊóGí„¬˜‚s¢rw–¢G∑7Ffbbf6ÊFñFFW2Ê∆VÊwFÉˆ∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR÷ˆFW&F˜#«6V∆V7BÊ÷S“&÷V÷&W""&WVó&VC‡¢∆˜Fñˆ‚f«VS“""6V∆V7FVBFó6&∆VC‰6Üˆ˜6R÷V÷&W#¬ˆ˜Fñˆ„‡¢G∂6ÊFñFFW2Ê÷Ü÷V÷&W#”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí≤r#‚r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrró–¢¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊBñÁfóFFñˆ„¬ˆ'WGFˆ„„¬ˆf˜&”Ê¢rw–¢G∂6ˆFW3Ús∆f˜&”„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰7&VFR6ˆFS¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rw–¢G∂÷ˆFS””“w&VFVV“sÚs∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR6ˆFS∆ñÁWBÊ÷S“&6ˆFR"&WVó&VB÷Ü∆VÊwFÉ“#3b"WFˆ6ˆ◊∆WFS“&ˆfb"WFˆ6óF∆ó¶S“&ÊˆÊR"7V∆∆6ÜV6≥“&f«6R#„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰¶ˆñ‚6ˆ÷◊VÊóGì¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rw–¢«&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷6ˆ÷◊VÊóGí÷ñÁfóFR÷∆ó7C„¬ˆFócÊì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí÷ñÁfóFR÷∆ó7E“rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””÷7F˜"bbÇ6ˆ÷◊VÊóGó««7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBì∞¢∆WB'W7ì÷f«6S∞¢6ˆÁ7B'WGFˆ„“Ü7Fñˆ‚∆ñB∆∆&V¬ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷ñÁfóFR÷7Fñˆ„“"r∂7Fñˆ‚≤r"FF÷ñÁfóFR÷ñC“"r∂W66TÖD‘¬ÜñBí≤r#‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚s∞¢7ñÊ2gVÊ7Fñˆ‚&WVW7BÜ7Fñˆ‚∆WáG&◊∑“ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGïˆñÁfóFUˆ7Fñˆ‚r«∑ˆ7Fñˆ„¶7Fñˆ‚«ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGìÚÊñG«∆ÁV∆¬¬‚‚ÊWáG&“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢&WGW&‚FF∞¢–¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢ñbÜ÷ˆFS””“w&VFVV“w«¬7W'&VÁBÇíó&WGW&„∞¢∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrñÁfóFFñˆÁ>(
bs∞¢6ˆÁ7B&˜w3÷vóB&WVW7BÜ÷ˆFRì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁC◊&˜w2Ê∆VÊwFÉÚrs¶6ˆFW3ÚtÊÚ7FófRñÁfóFR6ˆFW2‚s¢tÊÚVÊFñÊr7FfbñÁfóFFñˆÁ2‚s∞¢∆ó7BÊñÊÊW$ÖD‘√◊&˜w2Ê÷á&˜s”Á∞¢6ˆÁ7B∆&V√÷6ˆFW3Ús∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR6ˆFS∆ñÁWB&VFˆÊ«íf«VS“"r∂W66TÖD‘¬á&˜rÊ6ˆFRí≤r#„¬ˆ∆&V√‚s¢s«7G&ˆÊs‚r∂W66TÖD‘¬á&˜rÊÊ÷W«¬utï$TB÷V÷&W"rí≤s¬˜7G&ˆÊs‚s∞¢6ˆÁ7B7FñˆÁ3◊7Ffcˆ'WGFˆ‚Çw7Ffb÷6Ê6V¬r«&˜rÊ÷V÷&W"¬t6Ê6V¬ñÁfóFFñˆ‚rê¢¶6ˆFW3ˆ'WGFˆ‚Çv6˜ír«&˜rÊ6ˆFR¬t6˜í6ˆFRrí∂'WGFˆ‚Çv6ˆFR◊&Wfˆ∂Rr«&˜rÊ6ˆFR¬u&Wfˆ∂R6ˆFRrê¢¶'WGFˆ‚Çv66WBr«&˜rÊ6ˆ÷◊VÊóGí¬t66WBrí∂'WGFˆ‚ÇvFV6∆ñÊRr«&˜rÊ6ˆ÷◊VÊóGí¬tFV6∆ñÊRrì∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B#‚r∂∆&V¬≤s«6∆73“&ÜñÁB#‰Wáó&W2r∂W66TÖD‘¬ÜÊWrFFRá&˜rÊWáó&W2íÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r∂7FñˆÁ2≤s¬ˆFóc„¬ˆ'Fñ6∆S‚s∞¢“íÊ¶ˆñ‚Çrrì∞¢–¢7ñÊ2gVÊ7Fñˆ‚'V‚Ü7Fñˆ‚∆WáG&ó∞¢ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢6ˆÁ7B6ˆÁG&ˆ«3’≤‚‚ÊFñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çvf˜&“'WGFˆ‚¬∂FF÷ñÁfóFR÷7FñˆÂ“rï”∞¢6ˆÁG&ˆ«2Êf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VRì∞¢G'ó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢6ˆÁ7B&W7V«C÷vóB&WVW7BÜ7Fñˆ‚∆WáG&ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜ7Fñˆ„””“w&VFVV“ró∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢Fˆ7BÇt6ˆ÷◊VÊóGíñÁfóFR66WFVB‚rì∞¢vóB∆ˆD6ˆ÷◊VÊóFñW2Çì∞¢ñbá7FFRÁW6W#ÚÊñC””÷7F˜"ñvóB˜V‰6ˆ÷◊VÊóGíá&W7V«BÊ6ˆ÷◊VÊóGíì∞¢&WGW&„∞¢–¢ñbÜ7Fñˆ„””“v66WBró∞¢Fˆ7BÇt÷ˆFW&F˜"ñÁfóFFñˆ‚66WFVB‚rì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷WáG&Áˆ6ˆ÷◊VÊóGíñvóB˜V‰6ˆ÷◊VÊóGíÜWáG&Áˆ6ˆ÷◊VÊóGíì∞¢–¢ñbÜ7Fñˆ„””“w7Ffb÷ñÁfóFRróFˆ7BÇt÷ˆFW&F˜"ñÁfóFFñˆ‚6VÁB‚rì∞¢vóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂6ˆÁG&ˆ«2Êf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6Rì∑–¢–¢ñbÜf˜&“ñf˜&“ÊˆÁ7V&÷óC÷WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbá7FfbófˆñB'V‚Çw7Ffb÷ñÁfóFRr«∑ˆ÷V÷&W#¶f˜&“ÊV∆V÷VÁG2Ê÷V÷&W"Áf«VW“ì∞¢V«6RñbÜ6ˆFW2ófˆñB'V‚Çv6ˆFR÷7&VFRrì∞¢V«6W∞¢6ˆÁ7B6ˆFS÷f˜&“ÊV∆V÷VÁG2Ê6ˆFRÁf«VRÁG&ñ“Çì∞¢ñbÇıÂ≥”ñ÷e◊≥á“ÉÛ¢’≥”ñ÷e◊≥G“ó≥7“’≥”ñ÷e◊≥'“BˆíÁFW7BÜ6ˆFRíó∞¢7FGW2ÁFWáD6ˆÁFVÁC“tVÁFW"f∆ñB6ˆ÷◊VÊóGíñÁfóFR6ˆFR‚s∞¢&WGW&„∞¢–¢fˆñB'V‚Çw&VFVV“r«∑ˆ6ˆFS¶6ˆFW“ì∞¢–¢”∞¢∆ó7BÊˆÊ6∆ñ6≥÷7ñÊ2WfVÁC”Á∞¢6ˆÁ7BF&vWC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷ñÁfóFR÷7FñˆÂ“rì∞¢ñbÇF&vWG«∆'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B∂ñÁfóFT7Fñˆ„¶7Fñˆ‚∆ñÁfóFTñC¶ñG”◊F&vWBÊFF6WC∞¢ñbÜ7Fñˆ„””“v6˜író∞¢G'ó∂vóBÊfñvF˜"Ê6∆ó&ˆ&BÁw&óFUFWáBÜñBì∑Fˆ7BÇtñÁfóFR6ˆFR6˜ñVB‚rì∑–¢6F6á∂6ˆÁ7BñÁWC◊F&vWBÊ6∆˜6W7BÇv'Fñ6∆RríÁVW'ï6V∆V7F˜"ÇvñÁWBrì∂ñÁWBÊfˆ7W2Çì∂ñÁWBÁ6V∆V7BÇì∑–¢&WGW&„∞¢–¢6ˆÁ7B∂Wì◊7FfcÚwˆ÷V÷&W"s¶6ˆFW3Úwˆ6ˆFRs¢wˆ6ˆ÷◊VÊóGís∞¢fˆñB'V‚Ü7Fñˆ‚«µ∂∂Wï”¶ñG“ì∞¢”∞¢fˆñB∆ˆBÇíÊ6F6ÇÜW'&˜#”Á∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–†¶gVÊ7Fñˆ‚ñÁ7F∆≈vó&VDv∆ˆ&ƒG&vW"Çó∞¢6ˆÁ7B'&ÊC÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÁF˜&"Ê'&ÊBrì∞¢ñbÇ'&ÊG«∆Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VDv∆ˆ&ƒ÷VÁT'WGFˆ‚ríó&WGW&„∞¢Fˆ7V÷VÁBÊ&ˆGíÊ6∆74∆ó7BÊFBÇwvó&VB÷Ü2÷v∆ˆ&¬÷÷VÁRrì∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÊñC“wvó&VDv∆ˆ&ƒ÷VÁT'WGFˆ‚s∂'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7Bs∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“~)ãs∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t˜V‚tï$TBÊfñvFñˆ‚rì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷Ü7˜Wr¬vFñ∆ˆrrì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rrì∞¢'&ÊBÊ&Vf˜&RÜ'WGFˆ‚ì∞¢6ˆÁ7B&6≥÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂&6≤ÊñC“wvó&VD&6¥'WGFˆ‚s∂&6≤ÁGóS“v'WGFˆ‚s∂&6≤Ê6∆74Ê÷S“vvÜ˜7Bs∂&6≤ÁFWáD6ˆÁFVÁC“~(is∂&6≤Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tvÚ&6≤rì∂&6≤ÊÜñFFV„◊G'VS∂&6≤ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«vó&VDvÙ&6≤ì∂'&ÊBÊ&Vf˜&RÜ&6≤ì∞†¢6ˆÁ7BG&vW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∂G&vW"ÊñC“wvó&VDv∆ˆ&ƒ÷VÁRs∂G&vW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬utï$TBÊfñvFñˆ‚rì∞¢G&vW"Á7Gñ∆RÊ775FWáC“v÷&vñ„£WFÚ∂ÜVñváC£S∂÷Ç÷ÜVñváC£S∑vñGFÉ¶÷ñ‚É3#Ç√ÉWgrì∂÷Ç◊vñGFÉ£ÉWgs∂&˜&FW"◊&FóW3£∂˜fW&f∆˜s¶WFÚs∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜG&vW"ì∞¢gVÊ7Fñˆ‚˜V‚Çó∞¢ñbÜG&vW"Ê˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7B∆ñÊ∑3’µ≤vÜˆ÷Rr¬tv∆ˆ&¬Üˆ÷Ru“≈≤vFó66˜fW"r¬tFó66˜fW"u“≈≤v6ÜG2r¬t◊í6ÜG2u“≈≤wWG2r¬uñˆ∂íÜˆ∆∆˜ru“≈≤w7F˜&Rr¬u7F˜&Ru“≈≤w&ˆfñ∆Rr¬t◊í&ˆfñ∆Ru’”∞¢ñbá7FFRÁW6W"ñ∆ñÊ∑2ÁW6ÇÖ≤vfVGW&R◊f˜FñÊrr¬tfVGW&Rf˜FñÊru“ì∞¢ñbávó&VE7Ffd66W72ñ∆ñÊ∑2ÁW6ÇÖ≤vfVGW&W2r¬tFBfVGW&W2u“≈≤v'Vw2r¬u&W˜'B'Vru“ì∞¢6ˆÁ7B66˜VÁD∆ñÊ∑3◊7FFRÁW6W ¢Ús∆Fób6∆73“&6ˆ÷◊VÊóGí◊6ñFR÷∆ñÊ∑2#„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷ñÁfóFW3“'&V6VófVB#Â7FfbñÁfóFFñˆÁ3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷ñÁfóFW3“'&VFVV“#Â&VFVV“6ˆ÷◊VÊóGíñÁfóFR6ˆFS¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷G&vW"÷7Fñˆ„“&ÜVFW%ˆñÁG2#ÂˆñÁG2Üó7F˜'í+rr¥ÁV÷&W"á7FFRÊv∆ˆ&≈7F˜&T&∆Ê6W«√íÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rˆñÁG3¬ˆ'WGFˆ„„¬ˆFóc‚p¢¢rs∞¢G&vW"ÊñÊÊW$ÖD‘√“s∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚6∆73“&vÜ˜7B"&ñ÷∆&V√“$6∆˜6RÊfñvFñˆ‚#Ï9s¬ˆ'WGFˆ„„¬ˆf˜&”„∆'WGFˆ‚6∆73“'vó&VB÷v∆ˆ&¬÷÷VÁR÷'&ÊB"GóS“&'WGFˆ‚"FF◊vó&VB÷G&vW"◊vS“&Üˆ÷R"&ñ÷∆&V√“%tï$TB(	Bv∆ˆ&¬Üˆ÷R#Âtï$TC¬ˆ'WGFˆ„„∆Êb6∆73“&6ˆ÷◊VÊóGí◊6ñFR÷∆ñÊ∑2"&ñ÷∆&V√“$v∆ˆ&¬ÊfñvFñˆ‚#‚r∂∆ñÊ∑2Ê÷ÇÖ∂∂Wí∆∆&V≈“ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷G&vW"◊vS“"r∂∂Wí≤r"r≤á7FFRÁvS””÷∂WìÚv&ñ÷7W'&VÁC“'vR"s¢rrí≤s‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆÊc„∆Fób6∆73“&6ˆ÷◊VÊóGí◊6ñFR÷∆ñÊ∑2#„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷6ÜÊvV∆ˆsÂvÜN(	ó2ÊWs¬ˆ'WGFˆ„‚r≤ávó&VD÷ñÁFVÊÊ6SÚÊ6Âˆ÷ÊvSÚs∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷÷ñÁFVÊÊ6S‰÷ñÁFVÊÊ6R÷ˆFS¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚r≤ávó&VE7Ffd66W73Ús∆Fób6∆73“&6ˆ÷◊VÊóGí◊6ñFR÷∆ñÊ∑2#„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷÷ˆFW&Fñˆ„‰÷ˆFW&Fñˆ‚F6Ü&ˆ&C¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊'VÊR÷G&gB◊&WfñWsÂ'VÊRG&gB&WfñWs¬ˆ'WGFˆ„„¬ˆFóc‚s¢rrí∂66˜VÁD∆ñÊ∑3∞¢WFFUvó&VD6ÜD&FvW2Çì∂G&vW"Á6Ü˜t÷ˆF¬Çì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬wG'VRrì∞¢–¢'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆˜V‚ì∞¢G&vW"ÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Ê'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rríì∞¢G&vW"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BF&vWC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷G&vW"◊vU“rì∞¢ñbáF&vWBó∂G&vW"Ê6∆˜6RÇì∂ÊbáF&vWBÊFF6WBÁvó&VDG&vW%vRì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷÷ñÁFVÊÊ6U“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VD÷ñÁFVÊÊ6U6WGFñÊw2Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷6ÜÊvV∆ˆu“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VD6ÜÊvV∆ˆrÜ'WGFˆ‚ì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊'VÊR÷G&gB◊&WfñWu“ríó∂G&vW"Ê6∆˜6RÇì∑fˆñB˜VÂ'VÊTG&gE&WfñWrÇì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷÷ˆFW&FñˆÂ“ríó∂G&vW"Ê6∆˜6RÇì∂˜V‰÷V÷&W%&ˆfñ∆U&W˜'G2Çì∑&WGW&„∑–¢6ˆÁ7BñÁfóFW3÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷ñÁfóFW5“rì∞¢ñbÜñÁfóFW2ó∂G&vW"Ê6∆˜6RÇì∂˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2ÜñÁfóFW2ÊFF6WBÁvó&VDñÁfóFW2ì∑&WGW&„∑–¢6ˆÁ7B7Fñˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷G&vW"÷7FñˆÂ“rì∞¢ñbÜ7Fñˆ‚ó∂G&vW"Ê6∆˜6RÇì≤BÜ7Fñˆ‚ÊFF6WBÁvó&VDG&vW$7Fñˆ‚ìÚÊ6∆ñ6≤Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWC””÷G&vW"ó∂6ˆÁ7B&V7C÷G&vW"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂ñbÜWfVÁBÊ6∆ñVÁEÉÁ&V7BÁ&ñváBñG&vW"Ê6∆˜6RÇì∑–¢“ì∞¢∆WB7F'C÷ÁV∆√∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6á7F'Br∆WfVÁC”Á∂6ˆÁ7BC÷WfVÁBÁF˜V6ÜW5≥”∑7F'C÷WfVÁBÁF˜V6ÜW2Ê∆VÊwFÉ”””bgC˜∑ÉßBÊ6∆ñVÁEÇ«ìßBÊ6∆ñVÁEó”¶ÁV∆√∑“«∑76ófSßG'VW“ì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6ÜVÊBr∆WfVÁC”Á∞¢6ˆÁ7B˜&ñvñ„◊7F'C∑7F'C÷ÁV∆√∂6ˆÁ7BC÷WfVÁBÊ6ÜÊvVEF˜V6ÜW5≥”∂ñbÇ˜&ñvñÁ«¬Bó&WGW&„∞¢6ˆÁ7BGÉ◊BÊ6∆ñVÁEÇ÷˜&ñvñ‚ÁÇ∆Gì◊BÊ6∆ñVÁEí÷˜&ñvñ‚Áì∞¢ñbÑ÷FÇÊ'2ÜGíì„SRó&WGW&„∞¢ñbÜGÉ¬”ÉRó∂ñbÜG&vW"Ê˜V‚ñG&vW"Ê6∆˜6RÇì∂V«6RñbÇBÇv6ˆ÷◊VÊóGî÷VÁRrìÚÊ˜V‚íBÇv6ˆ÷◊VÊóGî÷VÁRríÊ6∆˜6RÇì∑–¢ñbÜ˜&ñvñ‚ÁÉ√#"bfGÉ„ÉRbbFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbbBÇv6ˆ÷◊VÊóGî÷VÁT'WGFˆ‚rìÚÊÜñFFV‚íBÇv6ˆ÷◊VÊóGî÷VÁT'WGFˆ‚ríÊ6∆ñ6≤Çì∂V«6R˜V‚Çì∞¢–¢“«∑76ófSßG'VW“ì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü6Ê6V¬r¬Çì”Á∑7F'C÷ÁV∆√∑“«∑76ófSßG'VW“ì∞ß–¶ñÁ7F∆≈vó&VDv∆ˆ&ƒG&vW"Çì∞†¶ñÊóBÇíÊ6F6ÇÜS”Á∂6ˆÁ6ˆ∆RÊW'&˜"ÜRì∑&VÊFW"Çó“ì∞ß6WDñÁFW'f¬ÇÇì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Övó&VD÷ñÁFVÊÊ6RÇì∑“√#ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Övó&VD÷ñÁFVÊÊ6RÇì∑“ì∞¶7ñÊ2gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGîWfVÁG2Ü6ñBó∞¢6ˆÁ7BÊV√“BÇv6ˆ÷◊VÊóGîWfVÁG5ÊV¬rí«VñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇÊV««¬VñBó&WGW&„∞¢6ˆÁ7B∆ó7C◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷∆ó7E“rí∆f˜&”◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷f˜&’“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ñBbg7FFRÁW6W#ÚÊñC””◊VñC∞¢∆WB÷ˆÁFÉ÷ÊWrFFRÇì∂÷ˆÁFÉ÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí√ì∞¢∆WBvVÊW&Fñˆ„”∞¢6ˆÁ7B6∆VÊF#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂6∆VÊF"Ê6∆74Ê÷S“v6ˆ÷◊VÊóGí÷WfVÁB÷6∆VÊF"s∂∆ó7BÊ&Vf˜&RÜ6∆VÊF"ì∞¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B6W“≤∂vVÊW&Fñˆ‚∆g&ˆ”÷ÊWrFFRÜ÷ˆÁFÇí«VÁFñ√÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí≥√ì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÁ6V∆V7BÇvñB«FóF∆R∆FW67&óFñˆ‚«7F'G5ˆBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊwFRÇw7F'G5ˆBr∆g&ˆ“ÁFÙï4ı7G&ñÊrÇííÊ«BÇw7F'G5ˆBr«VÁFñ¬ÁFÙï4ı7G&ñÊrÇííÊ˜&FW"Çw7F'G5ˆBríÊ∆ñ÷óBÉ#ì∞¢ñbÇ7W'&VÁBÇó««6W”÷vVÊW&Fñˆ‚ó&WGW&„∞¢ñbÜW'&˜"ó∂∆ó7BÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B∆ˆBWfVÁG2‚s∑&WGW&„∑–¢6ˆÁ7BFó3÷ÊWr6WBÇÜFF«≈µ“íÊ÷ÜS”ÊÊWrFFRÜRÁ7F'G5ˆBíÊvWDFFRÇííì∞¢6ˆÁ7B6˜VÁC÷ÊWrFFRÜg&ˆ“ÊvWDgV∆≈ñV"Çí∆g&ˆ“ÊvWD÷ˆÁFÇÇí≥√íÊvWDFFRÇì∞¢6∆VÊF"ÊñÊÊW$ÖD‘√“s∆Fób7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂ßW7Fñgí÷6ˆÁFVÁCß76R÷&WGvVV‚#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷ˆÁFÉ“"”"&ñ÷∆&V√“%&Wfñ˜W2÷ˆÁFÇ#Ó(ì¬ˆ'WGFˆ„„∆#‚r∂W66TÖD‘¬Üg&ˆ“ÁFÙ∆ˆ6∆TFFU7G&ñÊráVÊFVfñÊVB«∂÷ˆÁFÉ¢v∆ˆÊrr«ñV#¢vÁV÷W&ñ2w“íí≤s¬ˆ#„∆'WGFˆ‚6∆73“&vÜ˜7B6÷∆¬"FF÷÷ˆÁFÉ“#"&ñ÷∆&V√“$ÊWáB÷ˆÁFÇ#Ó(£¬ˆ'WGFˆ„„¬ˆFóc„∆Fób7Gñ∆S“&Fó7∆ì¶w&ñC∂w&ñB◊FV◊∆FR÷6ˆ«V÷Á3ß&WVBÉr∆÷ñÊ÷ÇÉ√g"íì∂v£7É∑FWáB÷∆ñv„¶6VÁFW"#‚rµ≤u7Rr¬t÷Úr¬uGRr¬uvRr¬uFÇr¬tg"r¬u6u“Ê÷ÜC”‚s«6÷∆√‚r∂B≤s¬˜6÷∆√‚ríÊ¶ˆñ‚Çrrí≤s«7„„¬˜7„‚rÁ&WVBÜg&ˆ“ÊvWDFíÇíí¥'&íÊg&ˆ“á∂∆VÊwFÉ¶6˜VÁG“¬ÖÚ∆íì”‚s«7‚7Gñ∆S“'FFñÊs£gÇ≤r≤ÜFó2ÊÜ2Üí≥ìÚv&˜&FW#£Ç6ˆ∆ñB7W'&VÁD6ˆ∆˜#∂&˜&FW"◊&FóW3£WÉ∂fˆÁB◊vVñváC¶&ˆ∆C≤s¢v˜6óGì¢„s≤rí≤r#‚r≤Üí≥í≤ÜFó2ÊÜ2Üí≥ìÚr(
"s¢rrí≤s¬˜7„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s∞¢6ˆÁ7BñG3“ÜFF«≈µ“íÊ÷ÜS”ÊRÊñBì∞¢6ˆÁ7B&W7ˆÁ6S÷ñG2Ê∆VÊwFÉˆvóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁE˜'7g2ríÁ6V∆V7BÇvWfVÁEˆñBríÊWÇwW6W%ˆñBr«VñBíÊñ‚ÇvWfVÁEˆñBr∆ñG2ìß∂FF•µ“∆W'&˜#¶ÁV∆«”∞¢ñbÇ7W'&VÁBÇó««6W”÷vVÊW&Fñˆ‚ó&WGW&„∞¢6ˆÁ7BGFVÊFñÊs÷ÊWr6WBÇá&W7ˆÁ6RÊFF«≈µ“íÊ÷á#”Á"ÊWfVÁEˆñBíì∞¢∆ó7BÊñÊÊW$ÖD‘√“ÜFF«≈µ“íÊ÷ÜS”‚s∆'Fñ6∆R6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆Fóc„∆#‚r∂W66TÖD‘¬ÜRÁFóF∆Rí≤s¬ˆ#„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬ÜÊWrFFRÜRÁ7F'G5ˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬˜„«‚r∂W66TÖD‘¬ÜRÊFW67&óFñˆ‚í≤s¬˜„¬ˆFóc‚r≤Ç&W7ˆÁ6RÊW'&˜"bfÊWrFFRÜRÁ7F'G5ˆBìÊÊWrFFRÇìÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊'7g“"r∂W66TÖD‘¬ÜRÊñBí≤r"FF÷GFVÊFñÊs“"r≤ÜGFVÊFñÊrÊÜ2ÜRÊñBìÚwñW2s¢vÊÚrí≤r#‚r≤ÜGFVÊFñÊrÊÜ2ÜRÊñBìÚuvóFÜG&r%5es¢u%5erí≤s¬ˆ'WGFˆ„‚s¢rrí≤Üf˜&”Ús∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6Ê6V¬÷WfVÁC“"r∂W66TÖD‘¬ÜRÊñBí≤r#‰6Ê6V¬WfVÁC¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆ'Fñ6∆S‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚWfVÁG2FÜó2÷ˆÁFÇ„¬˜‚s∞¢–¢f˜&”ÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2S”Á∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B#÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rì∂ñbÜ"ÊFó6&∆VG«¬7W'&VÁBÇíó&WGW&„∂"ÊFó6&∆VC◊G'VS∞¢G'ó∂6ˆÁ7Bc÷ÊWrf˜&‘FFÜf˜&“í∆FFS÷ÊWrFFRÜbÊvWBÇw7F'G2ríì∂ñbÇÁV÷&W"Êó4fñÊóFRÜFFRÊvWEFñ÷RÇíó«∆FFS√÷ÊWrFFRÇíóFá&˜rÊWrW'&˜"Çt6Üˆ˜6RgWGW&RFFR‚rì∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÊñÁ6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«FóF∆S•7G&ñÊrÜbÊvWBÇwFóF∆RrííÁG&ñ“Çí∆FW67&óFñˆ„•7G&ñÊrÜbÊvWBÇvFW67&óFñˆ‚ríí«7F'G5ˆC¶FFRÁFÙï4ı7G&ñÊrÇó“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜ7W'&VÁBÇíó∂f˜&“Á&W6WBÇì∂vóB∆ˆBÇì∑Fˆ7BÇtWfVÁB7&VFVB‚rì∑–¢÷6F6ÇÜRó∂ñbÜ7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜRíì∑÷fñÊ∆«ó∂"ÊFó6&∆VC÷f«6S∑–¢“ì∞¢∆ó7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2S”Á∂6ˆÁ7B#÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷6Ê6V¬÷WfVÁE“rì∂ñbÇ'«∆"ÊFó6&∆VG«¬7W'&VÁBÇíó&WGW&„∂"ÊFó6&∆VC◊G'VS∑G'ó∂ñbÇvóBvó&VDFñ∆ˆrÇt6Ê6V¬FÜó2WfVÁCÚró«¬7W'&VÁBÇíó&WGW&„∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÊFV∆WFRÇíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇvñBr∆"ÊFF6WBÊ6Ê6VƒWfVÁBíÁ6V∆V7BÇvñBrì∂ñbÜW'&˜'«¬FFÚÊ∆VÊwFÇóFá&˜rW'&˜'«∆ÊWrW'&˜"ÇtWfVÁBÊ˜B&V÷˜fVB‚rì∂ñbÜ7W'&VÁBÇíñvóB∆ˆBÇì∑÷6F6ÇÜRó∂ñbÜ7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜRíì∑÷fñÊ∆«ó∂"ÊFó6&∆VC÷f«6S∑◊“ì∞¢∆ó7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2S”Á∞¢6ˆÁ7B#÷RÁF&vWBÊ6∆˜6W7BÇu∂FF◊'7g“rì∂ñbÇ'«∆"ÊFó6&∆VG«¬7W'&VÁBÇíó&WGW&„∂"ÊFó6&∆VC◊G'VS∞¢G'ó∂6ˆÁ7BñC÷"ÊFF6WBÁ'7g∂6ˆÁ7B&W7V«C÷"ÊFF6WBÊGFVÊFñÊs””“wñW2sˆvóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁE˜'7g2ríÊFV∆WFRÇíÊWÇvWfVÁEˆñBr∆ñBíÊWÇwW6W%ˆñBr«VñBì¶vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁE˜'7g2ríÊñÁ6W'Bá∂WfVÁEˆñC¶ñB«W6W%ˆñCßVñG“ì∂ñbá&W7V«BÊW'&˜"óFá&˜r&W7V«BÊW'&˜#∂ñbÜ7W'&VÁBÇíñvóB∆ˆBÇì∑÷6F6ÇÜW'"ó∂ñbÜ7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜW'"íì∑÷fñÊ∆«ó∂"ÊFó6&∆VC÷f«6S∑–¢“ì∞¢6∆VÊF"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆S”Á∂6ˆÁ7B#÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷ˆÁFÖ“rì∂ñbÇ'«¬7W'&VÁBÇíó&WGW&„∂÷ˆÁFÉ÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí¥ÁV÷&W"Ü"ÊFF6WBÊ÷ˆÁFÇí√ì∑fˆñB∆ˆBÇì∑“ì∞¢vóB∆ˆBÇì∞ß–†ß∂6ˆÁ7B7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇ'7Gñ∆R"ì∑7Gñ∆RÁFWáD6ˆÁFVÁC“%∆‚Áñˆ∂í÷ñÁfóFR◊7vóF6á∂Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂ßW7Fñgí÷6ˆÁFVÁCß76R÷&WGvVV„∂v£áÉ∑˜6óFñˆ„ß&V∆FófS∑FFñÊs£ÇGÉ∂fˆÁB◊6ó¶S£GÉ∂fˆÁB◊vVñváC£s∂7W'6˜#ßˆñÁFW#∂f∆WÇ◊w&ßw&“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWG∑˜6óFñˆ„¶'6ˆ«WFS∂˜6óGì£∑vñGFÉ£É∂ÜVñváC£á“Áñˆ∂í÷ñÁfóFR◊G&6∑∂Fó7∆ì¶&∆ˆ6≥∑˜6óFñˆ„ß&V∆FófS∂f∆WÉ¶ÊˆÊS∑vñGFÉ£SgÉ∂ÜVñváC£3'É∂&˜&FW"◊&FóW3£#É∂&6∂w&˜VÊC¢33É3CC∂&˜&FW#£Ç6ˆ∆ñB6sÜ&f∑G&Á6óFñˆ„¶&6∂w&˜VÊB„'7“Áñˆ∂í÷ñÁfóFR◊G&6≥¶gFW'∂6ˆÁFVÁC•¬%¬#∑˜6óFñˆ„¶'6ˆ«WFS∑F˜£GÉ∂∆VgC£GÉ∑vñGFÉ£#'É∂ÜVñváC£#'É∂&6∂w&˜VÊCßvÜóFS∂&˜&FW"◊&FóW3£SS∑G&Á6óFñˆ„ßG&Á6f˜&“„'7“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶6ÜV6∂VB≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂&6∂w&˜VÊC¢3v36VG“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶6ÜV6∂VB≤Áñˆ∂í÷ñÁfóFR◊G&6≥¶gFW'∑G&Á6f˜&”ßG&Á6∆FUÇÉ#GÇó“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶fˆ7W2◊fó6ñ&∆R≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂˜WF∆ñÊS£'Ç6ˆ∆ñBvÜóFS∂˜WF∆ñÊR÷ˆfg6WC£7á“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶Fó6&∆VB≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂˜6óGì¢„SW’∆‚#∂Fˆ7V÷VÁBÊÜVBÊVÊBá7Gñ∆Rì∑–†¶7ñÊ2gVÊ7Fñˆ‚˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bó∂6ˆÁ7BñC÷6&BÊFF6WBÊ˜V‰˜vÊVEñˆ∂ì∂ÊbÇ'WG2"«∑6Ê7GV'ïfñWs¢&˜vÊVB'“ì∑G'ó∂vóB∆ˆEWE&Fó6RÇì∂ñbá7FFRÁvR”“'WG2'««7FFRÁñˆ∂ï6Ê7GV'ïfñWr”“&˜vÊVB"ó&WGW&„∑&VÊFW%WE&Fó6RÇì∑&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”ÊFˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF÷˜vÊVB◊ñˆ∂ì“"r¥552ÊW66RÜñBí≤r%“rìÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢&6VÁFW""∆&VÜfñ˜#¢'6÷ˆ˜FÇ'“íì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊–¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆S”Á∂6ˆÁ7B6&C÷RÁF&vWBÊ6∆˜6W7CÚ‚Ç%∂FF÷˜V‚÷˜vÊVB◊ñˆ∂ï“"ì∂ñbÜ6&Bñ˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bì∑“ì∂Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Ç&∂WñF˜v‚"∆S”Á∂6ˆÁ7B6&C÷RÁF&vWBÊ6∆˜6W7CÚ‚Ç%∂FF÷˜V‚÷˜vÊVB◊ñˆ∂ï“"ì∂ñbÜ6&BbbÜRÊ∂Wì””“$VÁFW"'«∆RÊ∂Wì””“""íó∂RÁ&WfVÁDFVfV«BÇì∂˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bì∑◊“ì∞†¢ÚÚ6Ü˜rˆÊ«í6W'fW"÷6ˆÊfó&÷VBí&ˆ6W76ñÊrñ‚FÜR7W'&VÁF«í˜V‚6ˆÁfW'6Fñˆ‚‡¶∆WBvó&VEGóñÊt'W7ì÷f«6S∞¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Övó&VD&˜EGóñÊrÇó∞¢6ˆÁ7BV√÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD&˜EGóñÊrrí«FñC◊7FFRÊ7FófUFá&VB«VñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇV««¬FñG«¬VñG««vó&VEGóñÊt'W7ó«∆Fˆ7V÷VÁBÊÜñFFV‚ó&WGW&„∞¢vó&VEGóñÊt'W7ì◊G'VS∞¢G'ó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VEˆ&˜E˜GóñÊu˜7FGW2r«∑˜Fá&VEˆñCßFñG“ì∞¢ñbÇV¬Êó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊FñG««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∞¢V¬ÊÜñFFV„“W'&˜'««GóVˆbFF”“w7G&ñÊrw«¬FF∞¢V¬ÁVW'ï6V∆V7F˜"Çu∂FF◊GóñÊr÷Ê÷U“ríÁFWáD6ˆÁFVÁC÷V¬ÊÜñFFV„Úrs¶FF≤ró2GóñÊ~(
bs∞¢÷6F6á∂ñbÜV¬Êó46ˆÊÊV7FVBñV¬ÊÜñFFV„◊G'VS∑÷fñÊ∆«ó∑vó&VEGóñÊt'W7ì÷f«6S∑–ß–ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”ÁfˆñB&Vg&W6Övó&VD&˜EGóñÊrÇí√Sì∞¶6ˆÁ7Bvó&VEGóñÊu7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7Gñ∆Rrì∞ßvó&VEGóñÊu7Gñ∆RÁFWáD6ˆÁFVÁC“t∂Wñg&÷W2vó&VEGóñÊuV«6W≥R√W∂˜6óGì¢„3W”SW∂˜6óGì£◊“Ávó&VB◊GóñÊr÷F˜G7∂Fó7∆ì¶ñÊ∆ñÊR÷&∆ˆ6≥∂Êñ÷Fñˆ„ßvó&VEGóñÊuV«6R2ñÊfñÊóFS∂∆WGFW"◊76ñÊs£'á“÷VFñá&VfW'2◊&VGV6VB÷÷˜Fñˆ„ß&VGV6Ró≤Ávó&VB◊GóñÊr÷F˜G7∂Êñ÷Fñˆ„¶ÊˆÊW◊“s∞¶Fˆ7V÷VÁBÊÜVBÊVÊBávó&VEGóñÊu7Gñ∆Rì∞†¶∆WBvó&VD6∆ƒ'W7ì÷f«6R«vó&VD6∆ƒFñ∆ˆs÷ÁV∆√∞¶gVÊ7Fñˆ‚÷˜VÁEvó&VD6∆ƒ'WGFˆÁ2áFá&VBó∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVG«¬Fá&VBÊFó&V7EVW#ÚÊñG««Fá&VBÊFó&V7EVW"Êó5˜FW7Eˆ&˜Bó&WGW&„∞¢6ˆÁ7B7FñˆÁ3◊vó&VD6ÜD÷VFñ÷VÁRÇì∂ñbÇ7FñˆÁ2ó&WGW&„∞¢f˜"Ü6ˆÁ7B÷ˆFRˆb≤wfˆñ6Rr¬wfñFVÚu“ó∞¢6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÁFWáD6ˆÁFVÁC÷÷ˆFS””“wfˆñ6RsÚ~)à‚fˆñ6R6∆¬s¢~)j2fñFVÚ6∆¬s∞¢"ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂"ÊFó6&∆VC◊G'VS∑G'ó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∂ñbÇVñG««7FFRÊ7FófUFá&VB”◊Fá&VBÊñBó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VBÊñB∆6∆∆W%ˆñCßVñB∆6∆∆VUˆñCßFá&VBÊFó&V7EVW"ÊñB∆÷ˆFW“íÁ6V∆V7BÇíÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∑6Ü˜uvó&VD6∆ƒFñ∆ˆrÜFF«VñBì∞¢÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑÷fñÊ∆«ó∂"ÊFó6&∆VC÷f«6S∑◊”∞¢7FñˆÁ2ÊñÁ6W'D&Vf˜&RÜ"∆7FñˆÁ2ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷˜VÂ“¬6∆VfT6ÜD'F‚ríì∞¢–ß–¶gVÊ7Fñˆ‚6Ü˜uvó&VD6∆ƒFñ∆ˆrÜ6∆¬«VñBó∞¢ñbá7FFRÁW6W#ÚÊñB”◊VñG««vó&VD6∆ƒFñ∆ˆsÚÊ˜V‚ó&WGW&„∞¢6ˆÁ7BC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∑vó&VD6∆ƒFñ∆ˆs÷C∂BÊ6∆74Ê÷S“v6&Bs∂BÁ7Gñ∆RÊ775FWáC“v÷Ç◊vñGFÉ£ìgs∑vñGFÉ£3cÉ∂&6∂w&˜VÊC¢3É#c∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñB6ÉSVcs∂&˜&FW"◊&FóW3£gÉ∑FFñÊs£#Çs∞¢6ˆÁ7BñÊ6ˆ÷ñÊs÷6∆¬Ê6∆∆VUˆñC””◊VñC∞¢BÊñÊÊW$ÖD‘√“s∆É#„¬ˆÉ#„«&ˆ∆S“'7FGW2#„¬˜„∆Fób7Gñ∆S“&Fó7∆ì¶f∆WÉ∂v£É∂f∆WÇ◊w&ßw&#„¬ˆFóc‚s∞¢BÁVW'ï6V∆V7F˜"ÇvÉ"ríÁFWáD6ˆÁFVÁC“ÜñÊ6ˆ÷ñÊsÚtñÊ6ˆ÷ñÊrs¢t˜WFvˆñÊrrí∂6∆¬Ê÷ˆFR≤r6∆¬s∞¢6ˆÁ7B7FGW3÷BÁVW'ï6V∆V7F˜"Çwrí∆'WGFˆÁ3÷BÁVW'ï6V∆V7F˜"ÇvFóbrì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr÷V÷&W.(
bs∞¢6ˆÁ7BVW#÷ñÊ6ˆ÷ñÊsˆ6∆¬Ê6∆∆W%ˆñC¶6∆¬Ê6∆∆VUˆñC∞¢6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷RríÊWÇvñBr«VW"íÊ÷ñ&U6ñÊv∆RÇíÁFÜV‚Çá∂FF“ì”Á∂ñbÜBÊ˜V‚bf6∆¬Á7FGW3””“w&ñÊvñÊrró7FGW2ÁFWáD6ˆÁFVÁC÷FFÚÁW6W&Ê÷W«¬utï$TB÷V÷&W"s∑“íÊ6F6ÇÇÇì”Á∂ñbÜBÊ˜V‚bf6∆¬Á7FGW3””“w&ñÊvñÊrró7FGW2ÁFWáD6ˆÁFVÁC“utï$TB÷V÷&W"s∑“ì∞¢∆WBFñ÷W"∆'W7ì÷f«6R∆÷VFñ÷ÁV∆√∞¢gVÊ7Fñˆ‚7F'D÷VFñÇó∂ñbÜ÷VFñó&WGW&„∂÷VFñ◊vó&VD6ˆÊÊV7D÷VFñÜ6∆¬«VñB∆B«7FGW2∆'WGFˆÁ2¬Çì”ÁfˆñBG&Á6óFñˆ‚ÇvVÊFVBríì∑–¢gVÊ7Fñˆ‚6∆˜6RÇó∂÷VFñÚÁ7F˜Çì∂6∆V$ñÁFW'f¬áFñ÷W"ì∂BÊ6∆˜6RÇì∂BÁ&V÷˜fRÇì∂ñbávó&VD6∆ƒFñ∆ˆs””÷Bóvó&VD6∆ƒFñ∆ˆs÷ÁV∆√∑–¢7ñÊ2gVÊ7Fñˆ‚G&Á6óFñˆ‚ÜÊWáBó∂ñbÜ'W7ó««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∂ñbÜÊWáC””“vVÊFVBrñ÷VFñÚÁ7F˜Çì∂'W7ì◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁWFFRá∑7FGW3¶ÊWáG“íÊWÇvñBr∆6∆¬ÊñBíÁ6V∆V7BÇvñBríÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜'«¬FFóFá&˜rW'&˜'«∆ÊWrW'&˜"Çt6∆¬ÊÚ∆ˆÊvW"fñ∆&∆Rrì∞¢ñbÜÊWáC””“v66WFVBró∂6∆¬Á7FGW3“v66WFVBs∂'WGFˆÁ2Á&W∆6T6Üñ∆G&V‚Çì∂FBÇtVÊB6∆¬r¬vVÊFVBrì∑7F'D÷VFñÇì∑–¢V«6R6∆˜6RÇì∞¢÷6F6ÇÜRó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜRì∑÷fñÊ∆«ó∂'W7ì÷f«6S∑◊–¢gVÊ7Fñˆ‚FBÜ∆&V¬∆ÊWáBó∂6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S÷ÊWáC””“v66WFVBsÚw&ñ÷'ís¢vvÜ˜7Bs∂"ÁFWáD6ˆÁFVÁC÷∆&V√∂"ÊˆÊ6∆ñ6≥“Çì”ÁfˆñBG&Á6óFñˆ‚ÜÊWáBì∂'WGFˆÁ2ÊVÊBÜ"ì∑–¢ñbÜñÊ6ˆ÷ñÊró∂FBÇt66WBr¬v66WFVBrì∂FBÇtFV6∆ñÊRr¬vFV6∆ñÊVBrì∑÷V«6RFBÇt6Ê6V¬r¬vVÊFVBrì∞¢BÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆S”Á∂RÁ&WfVÁDFVfV«BÇì∑fˆñBG&Á6óFñˆ‚ÜñÊ6ˆ÷ñÊrbf6∆¬Á7FGW3””“w&ñÊvñÊrsÚvFV6∆ñÊVBs¢vVÊFVBrì∑“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜBì∂BÁ6Ü˜t÷ˆF¬Çì∞¢Fñ÷W#◊6WDñÁFW'f¬Ü7ñÊ2Çì”Á∂ñbÜ'W7íó&WGW&„∂ñbá7FFRÁW6W#ÚÊñB”◊VñBó∂6∆˜6RÇì∑&WGW&„∑◊G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁ6V∆V7BÇw7FGW2∆Wáó&W5ˆBríÊWÇvñBr∆6∆¬ÊñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"ó&WGW&„∂ñbÇFF«≈≤vVÊFVBr¬vFV6∆ñÊVBu“ÊñÊ6«VFW2ÜFFÁ7FGW2ó«¬ÜFFÁ7FGW3””“w&ñÊvñÊrrbdFFRÁ'6RÜFFÊWáó&W5ˆBì√‘FFRÊÊ˜rÇííó∂6∆˜6RÇì∑&WGW&„∑–¢ñbÜFFÁ7FGW3””“v66WFVBrbf6∆¬Á7FGW2”“v66WFVBró∂6∆¬Á7FGW3“v66WFVBs∂6∆¬Á7FGW3“v66WFVBs∂'WGFˆÁ2Á&W∆6T6Üñ∆G&V‚Çì∂FBÇtVÊB6∆¬r¬vVÊFVBrì∑7F'D÷VFñÇì∑–¢÷6F6á∑◊“√#ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚ˆ∆≈vó&VDñÊ6ˆ÷ñÊt6∆«2Çó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∂ñbÇVñG««vó&VD6∆ƒ'W7ó««vó&VD6∆ƒFñ∆ˆsÚÊ˜V‚ó&WGW&„∞¢vó&VD6∆ƒ'W7ì◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁ6V∆V7BÇvñB«Fá&VEˆñB∆6∆∆W%ˆñB∆6∆∆VUˆñB∆÷ˆFR«7FGW2∆Wáó&W5ˆBríÊWÇv6∆∆VUˆñBr«VñBíÊWÇw7FGW2r¬w&ñÊvñÊrríÊwBÇvWáó&W5ˆBr∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇííÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉì∞¢ñbÇW'&˜"bfFFÚÊ∆VÊwFÇbg7FFRÁW6W#ÚÊñC””◊VñBó6Ü˜uvó&VD6∆ƒFñ∆ˆrÜFF≥“«VñBì∞¢÷6F6á∑÷fñÊ∆«ó∑vó&VD6∆ƒ'W7ì÷f«6S∑–ß–ß6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆≈vó&VDñÊ6ˆ÷ñÊt6∆«2Çí√#Sì∞†¶gVÊ7Fñˆ‚vó&VD6ˆÊÊV7D÷VFñÜ6∆¬«VñB∆Fñ∆ˆr«7FGW2∆'WGFˆÁ2∆VÊBó∞¢∆WB7F˜VC÷f«6R«3÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷W#÷ÁV∆¬∆FVF∆ñÊS÷ÁV∆¬«ˆ∆∆ñÊs÷f«6R∆7W'6˜#”«VWVVC’µ“∆f6ñÊs“wW6W"r«7vóF6ÜñÊs÷f«6S∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶w&ñC∂v£áÉ∂÷&vñ„£'Çs∞¢6ˆÁ7B&V÷˜FS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÜ6∆¬Ê÷ˆFS””“wfñFVÚsÚwfñFVÚs¢vVFñÚrí∆∆ˆ6√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwfñFVÚrì∞¢f˜"Ü6ˆÁ7BV¬ˆb∑&V÷˜FR∆∆ˆ6≈“ó∂V¬ÊWF˜∆ì◊G'VS∂V¬Á∆ó4ñÊ∆ñÊS◊G'VS∂V¬Á7Gñ∆RÊ775FWáC“wvñGFÉ£S∂÷Ç÷ÜVñváC£##É∂&6∂w&˜VÊC¢3ìsC∂&˜&FW"◊&FóW3£áÇs∑–¢∆ˆ6¬Ê◊WFVC◊G'VS∑ÊV¬ÊVÊBá&V÷˜FRì∂ñbÜ6∆¬Ê÷ˆFS””“wfñFVÚróÊV¬ÊVÊBÜ∆ˆ6¬ì∂'WGFˆÁ2Ê&Vf˜&RáÊV¬ì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂6ˆÁG&ˆ«2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£áÉ∂f∆WÇ◊w&ßw&s∑ÊV¬ÊVÊBÜ6ˆÁG&ˆ«2ì∞¢gVÊ7Fñˆ‚'WGFˆ‚Ü∆&V¬∆f‚ó∂6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÁFWáD6ˆÁFVÁC÷∆&V√∂"ÊˆÊ6∆ñ6≥÷f„∂6ˆÁG&ˆ«2ÊVÊBÜ"ì∑&WGW&‚#∑–¢gVÊ7Fñˆ‚∆ófRÇó∑&WGW&‚7F˜VBbfFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊VñC∑–¢gVÊ7Fñˆ‚7F˜Çó∂ñbá7F˜VBó&WGW&„∑7F˜VC◊G'VS∂6∆V$ñÁFW'f¬áFñ÷W"ì∂6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∑3ÚÊ6∆˜6RÇì∑7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&V÷˜FRÁ7&4ˆ&¶V7C÷ÁV∆√∂∆ˆ6¬Á7&4ˆ&¶V7C÷ÁV∆√∂6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∑–¢gVÊ7Fñˆ‚fñ¬ÜRó∂ñbÇ∆ófRÇíó&WGW&„∑7FGW2ÁFWáD6ˆÁFVÁC’7G&ñÊrÜSÚÊ÷W76vW«∆Rì∑7F˜Çì∑–¢7ñÊ2gVÊ7Fñˆ‚6VÊBÜ∂ñÊB«ñ∆ˆBó∂ñbÇ∆ófRÇíó&WGW&„∂6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ6∆≈˜6ñvÊ«2ríÊñÁ6W'Bá∂6∆≈ˆñC¶6∆¬ÊñB«6VÊFW%ˆñCßVñB∆∂ñÊB«ñ∆ˆG“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑–¢7ñÊ2gVÊ7Fñˆ‚ˆ∆¬Çó∂ñbÇ∆ófRÇíó∑7F˜Çì∑&WGW&„∑÷ñbáˆ∆∆ñÊró&WGW&„∑ˆ∆∆ñÊs◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ6∆≈˜6ñvÊ«2ríÁ6V∆V7BÇvñB∆∂ñÊB«ñ∆ˆBríÊWÇv6∆≈ˆñBr∆6∆¬ÊñBíÊÊWÇw6VÊFW%ˆñBr«VñBíÊwBÇvñBr∆7W'6˜"íÊ˜&FW"ÇvñBríÊ∆ñ÷óBÉì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢f˜"Ü6ˆÁ7B6ñrˆbFF«≈µ“ó∂ñbÇ∆ófRÇíó&WGW&„∞¢ñbá6ñrÊ∂ñÊC””“vñ6Rró∂ñbá2Á&V÷˜FTFW67&óFñˆ‚ñvóB2ÊFDñ6T6ÊFñFFRá6ñrÁñ∆ˆBì∂V«6RVWVVBÁW6Çá6ñrÁñ∆ˆBì∑–¢V«6RñbÇá6ñrÊ∂ñÊC””“vˆffW"rbf6∆¬Ê6∆∆VUˆñC””◊VñBó«¬á6ñrÊ∂ñÊC””“vÁ7vW"rbf6∆¬Ê6∆∆W%ˆñC””◊VñBíó∂vóB2Á6WE&V÷˜FTFW67&óFñˆ‚á6ñrÁñ∆ˆBì∂f˜"Ü6ˆÁ7B2ˆbVWVVBñvóB2ÊFDñ6T6ÊFñFFRÜ2ì∑VWVVC’µ”∂ñbá6ñrÊ∂ñÊC””“vˆffW"ró∂vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTÁ7vW"Çíì∂vóB6VÊBÇvÁ7vW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∑◊–¢7W'6˜#◊6ñrÊñC∞¢–¢÷6F6ÇÜRó∂fñ¬ÜRì∑÷fñÊ∆«ó∑ˆ∆∆ñÊs÷f«6S∑◊–¢'WGFˆ‚Çt6ˆÊÊV7B÷VFñr∆7ñÊ2gVÊ7Fñˆ‚Çó∑FÜó2ÊFó6&∆VC◊G'VS∑G'ó∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñ«¬vñÊF˜rÂ%D5VW$6ˆÊÊV7Fñˆ‚óFá&˜rW'&˜"ÇuFÜó2'&˜w6W"FˆW2Ê˜B7W˜'B6V7W&R∆ófR6∆«2‚rì∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WVW7FñÊr÷VFñW&÷ó76ñˆÓ(
bs∞¢6ˆÁ7B7Vó&VC÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶6∆¬Ê÷ˆFS””“wfñFVÚs˜∂f6ñÊt÷ˆFSß∂ñFV√¶f6ñÊw◊”¶f«6W“ì∞¢ñbÇ∆ófRÇíó∂7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑◊7G&V”÷7Vó&VC∂∆ˆ6¬Á7&4ˆ&¶V7C◊7G&V”∞¢3÷ÊWr%D5VW$6ˆÊÊV7Fñˆ‚á∂ñ6U6W'fW'3•∑∑W&«3¢w7GV„ß7GV‚Ê6∆˜VFf∆&RÊ6ˆ”£3CsÇw’◊“ì∞¢7G&V“ÊvWEG&6∑2ÇíÊf˜$V6ÇáC”Á2ÊFEG&6≤áB«7G&V“íì∞¢2ÊˆÁG&6≥÷S”Á∂ñbÇ∆ófRÇíó&WGW&„∑&V÷˜FRÁ7&4ˆ&¶V7C÷RÁ7G&V◊5≥◊«∆ÊWr÷VFñ7G&V“Ö∂RÁG&6µ“ì∑&V÷˜FRÁ∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑”∞¢2ÊˆÊñ6V6ÊFñFFS÷S”Á∂ñbÜRÊ6ÊFñFFRó6VÊBÇvñ6Rr∆RÊ6ÊFñFFRÁFÙ•4Ù‚ÇííÊ6F6ÇÜfñ¬ì∑”∞¢2ÊˆÊ6ˆÊÊV7FñˆÁ7FFV6ÜÊvS“Çì”Á∂ñbÇ∆ófRÇíó&WGW&„∂ñbá2Ê6ˆÊÊV7FñˆÂ7FFS””“v6ˆÊÊV7FVBró∂6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∑7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FVBs∑÷V«6Rñbá2Ê6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBrñfñ¬ÑW'&˜"ÇtFó&V7B6ˆÊÊV7Fñˆ‚fñ∆VB‚FÜó2ÊWGv˜&≤÷í&WVó&REU$‚&V∆í‚ríì∂V«6Rñbá2Ê6ˆÊÊV7FñˆÂ7FFS””“vFó66ˆÊÊV7FVBró7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7Fñˆ‚ñÁFW''WFVN(
bs∑”∞¢6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∞¢'WGFˆ‚Çt◊WFRr∆gVÊ7Fñˆ‚Çó∂6ˆÁ7BC◊7G&V“ÊvWDVFñıG&6∑2Çï≥”∂ñbáBó∑BÊVÊ&∆VC“BÊVÊ&∆VC∑FÜó2ÁFWáD6ˆÁFVÁC◊BÊVÊ&∆VCÚt◊WFRs¢uVÊ◊WFRs∑◊“ì∞¢ñbÜ6∆¬Ê÷ˆFS””“wfñFVÚró∞¢'WGFˆ‚Çt6÷W&ˆfbr∆gVÊ7Fñˆ‚Çó∂6ˆÁ7BC◊7G&V“ÊvWEfñFVıG&6∑2Çï≥”∂ñbáBó∑BÊVÊ&∆VC“BÊVÊ&∆VC∑FÜó2ÁFWáD6ˆÁFVÁC◊BÊVÊ&∆VCÚt6÷W&ˆfbs¢t6÷W&ˆ‚s∑◊“ì∞¢'WGFˆ‚Çu7vóF6Ç6÷W&r∆7ñÊ2gVÊ7Fñˆ‚Çó∂ñbá7vóF6ÜñÊw«¬∆ófRÇíó&WGW&„∑7vóF6ÜñÊs◊G'VS∑FÜó2ÊFó6&∆VC◊G'VS∂∆WBÊWáC∑G'ó∂6ˆÁ7BF&vWC÷f6ñÊs””“wW6W"sÚvVÁfó&ˆÊ÷VÁBs¢wW6W"s∂6ˆÁ7Bˆ∆C◊7G&V“ÊvWEfñFVıG&6∑2Çï≥”∂ÊWáC÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∑fñFVÛß∂f6ñÊt÷ˆFSß∂WÜ7CßF&vWG◊“∆VFñÛ¶f«6W“ì∂ñbÇ∆ófRÇíó&WGW&„∂6ˆÁ7BG&6≥÷ÊWáBÊvWEfñFVıG&6∑2Çï≥”∑G&6≤ÊVÊ&∆VC÷ˆ∆BÊVÊ&∆VC∂vóB2ÊvWE6VÊFW'2ÇíÊfñÊBáÉ”ÁÇÁG&6≥””÷ˆ∆BíÁ&W∆6UG&6≤áG&6≤ì∂ñbÇ∆ófRÇíó&WGW&„∑7G&V“Á&V÷˜fUG&6≤Üˆ∆Bì∂ˆ∆BÁ7F˜Çì∑7G&V“ÊFEG&6≤áG&6≤ì∂∆ˆ6¬Á7&4ˆ&¶V7C◊7G&V”∂f6ñÊs◊F&vWC∂ÊWáC÷ÁV∆√∑÷6F6ÇÜRó∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC“t6÷W&7vóF6ÇVÊfñ∆&∆Rs∑÷fñÊ∆«ó∂ÊWáCÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑7vóF6ÜñÊs÷f«6S∑FÜó2ÊFó6&∆VC÷f«6S∑◊“ì∞¢–¢'WGFˆ‚ÇtVÊ&∆R∆ñ&6≤r¬Çì”Á&V÷˜FRÁ∆íÇíÊ6F6ÇÇÇì”Á∑7FGW2ÁFWáD6ˆÁFVÁC“u∆ñ&6≤VÊfñ∆&∆Rs∑“íì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊrFó&V7F«û(
bs∂FVF∆ñÊS◊6WEFñ÷V˜WBÇÇì”Á∂ñbá3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBrñfñ¬ÑW'&˜"Çt6ˆÊÊV7Fñˆ‚Fñ÷VB˜WB‚G'íÊ˜FÜW"ÊWGv˜&≤‚ríì∑“√CSì∞¢Fñ÷W#◊6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆¬Çí√ì∞¢ñbÜ6∆¬Ê6∆∆W%ˆñC””◊VñBó∂vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTˆffW"Çíì∂vóB6VÊBÇvˆffW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∑–¢vóBˆ∆¬Çì∞¢÷6F6ÇÜRó∂fñ¬ÜRì∑◊“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t66WFVB(	BF6ˆÊÊV7B÷VFñFÚ7F'B‚s∞¢&WGW&‚∑7F˜”∞ß–††¶gVÊ7Fñˆ‚÷˜VÁEvó&VDw&˜W÷VFñ'WGFˆ‚áFá&VBó∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVG«¬≤vw&˜Wr¬v6ˆ÷◊VÊóGíu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBíó&WGW&„∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÇ÷VÁW«∆÷VÁRÁVW'ï6V∆V7F˜"Çu∂FF÷w&˜W÷÷VFñ“ríó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢'WGFˆ‚ÊFF6WBÊw&˜W÷VFñ“rs∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“tw&˜Wfˆñ6Rb∆ófRs∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Ê˜VÂvó&VDw&˜W÷VFñáFá&VBÊñBì∞¢÷VÁRÁ&WVÊBÜ'WGFˆ‚ì∞ß–†¶gVÊ7Fñˆ‚˜VÂvó&VDw&˜W÷VFñáFá&VDñBó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇVñG««7FFRÊ7FófUFá&VB”◊Fá&VDñG«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’“ríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷Fñ∆ˆrs∞¢Fñ∆ˆrÊFF6WBÊw&˜W÷VFñ&ˆˆ”“rs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tw&˜Wfˆñ6RÊB∆ófW7G&V“rì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É#‰w&˜Wfˆñ6Rf◊≤∆ófS¬ˆÉ#„«&ˆ∆S“'7FGW2#‰6ÜV6∂ñÊrf˜"&ˆˆﬁ(
c¬˜‚r∞¢s∆FóbFF◊&ˆˆ“÷÷VFñ„¬ˆFóc„∆Fób6∆73“&6&B÷7FñˆÁ2"FF◊&ˆˆ“÷6ˆÁG&ˆ«3„¬ˆFóc‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷WÜóB◊&ˆˆ”‰6∆˜6S¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆÷VFñ÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷÷VFñ“rì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷6ˆÁG&ˆ«5“rí∆WÜóC÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷WÜóB◊&ˆˆ’“rì∞¢6ˆÁ7BVW'3÷ÊWr÷Çì∞¢∆WB6W76ñˆ„÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷W#÷ÁV∆¬∆7W'6˜#”«ˆ∆∆ñÊs÷f«6R∆Fó7˜6VC÷f«6R∆Ü˜7E&WfñWs÷ÁV∆√∞¢6ˆÁ7B∆ófS“Çì”‚Fó7˜6VBbfFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊VñBbg7FFRÊ7FófUFá&VC””◊Fá&VDñC∞¢6ˆÁ7B&WVW7C÷7ñÊ2Ü7Fñˆ‚∆&w3◊∑“ì”Á∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ÜEˆ÷VFñ˜&ˆˆ“r«∑˜Fá&VCßFá&VDñB«ˆ7Fñˆ„¶7Fñˆ‚¬‚‚Ê&w7“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢&WGW&‚FF∞¢”∞¢6ˆÁ7B'WGFˆ„“Ü∆&V¬∆7Fñˆ‚ì”Á∞¢6ˆÁ7B6ˆÁG&ˆ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6ˆÁG&ˆ¬ÁGóS“v'WGFˆ‚s∂6ˆÁG&ˆ¬Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂6ˆÁG&ˆ¬ÁFWáD6ˆÁFVÁC÷∆&V√∂6ˆÁG&ˆ¬ÊˆÊ6∆ñ6≥÷7Fñˆ„∞¢6ˆÁG&ˆ«2ÊVÊBÜ6ˆÁG&ˆ¬ì∑&WGW&‚6ˆÁG&ˆ√∞¢”∞¢6ˆÁ7B&ˆˆ’&WVW7C“Ü7Fñˆ‚∆&w3◊∑“ì”Á&WVW7BÜ7Fñˆ‚«∑ˆ6ˆÊÊV7Fñˆ„ß6W76ñˆ‚Ê6ˆÊÊV7Fñˆ‚¬‚‚Ê&w7“ì∞¢gVÊ7Fñˆ‚G&˜VW"ÜñBó∞¢6ˆÁ7BVW#◊VW'2ÊvWBÜñBì∞¢ñbÇVW"ó&WGW&„∞¢VW'2ÊFV∆WFRÜñBì∞¢VW"Á2Ê6∆˜6RÇì∞¢VW"Á∆ñW#ÚÁ&V÷˜fRÇì∞¢–¢gVÊ7Fñˆ‚6∆VÁWÇó∞¢ñbÜFó7˜6VBó&WGW&„∞¢Fó7˜6VC◊G'VS∞¢6∆V$ñÁFW'f¬áFñ÷W"ì∞¢f˜"Ü6ˆÁ7BñBˆbVW'2Ê∂Wó2ÇíñG&˜VW"ÜñBì∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢ñbÜÜ˜7E&WfñWrñÜ˜7E&WfñWrÁ7&4ˆ&¶V7C÷ÁV∆√∞¢ñbá6W76ñˆ‚bg7FFRÁW6W#ÚÊñC””◊VñBófˆñB&ˆˆ’&WVW7BÇv∆VfRríÊ6F6ÇÇÇì”Á∑“ì∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢–¢gVÊ7Fñˆ‚FE∆ñW"áfñFVÚ∆∆&V¬ó∞¢6ˆÁ7B∆ñW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBáfñFVÛÚwfñFVÚs¢vVFñÚrì∞¢∆ñW"ÊWF˜∆ì◊G'VS∑∆ñW"Á∆ó4ñÊ∆ñÊS◊G'VS∑∆ñW"Ê6ˆÁG&ˆ«3◊G'VS∞¢∆ñW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆∆&V¬ì∞¢∆ñW"Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷Ç÷ÜVñváC£CVGfÉ∂÷&vñ„£áÇs∞¢÷VFñÊVÊBá∆ñW"ì∑&WGW&‚∆ñW#∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ñvÊ¬áVW"∆∂ñÊB«ñ∆ˆBó∞¢ñbÜ∆ófRÇíbgVW'2ÊvWBáVW"ÊñBì””◊VW"ñvóB&ˆˆ’&WVW7BÇw6ñvÊ¬r«∑˜VW#ßVW"ÊñB«ˆ∂ñÊC¶∂ñÊB«˜ñ∆ˆCßñ∆ˆG“ì∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ˆÊÊV7BáW'6ˆ‚ó∞¢6ˆÁ7B3÷ÊWr%D5VW$6ˆÊÊV7Fñˆ‚á∂ñ6U6W'fW'3•∑∑W&«3¢w7GV„ß7GV‚Ê6∆˜VFf∆&RÊ6ˆ”£3CsÇw’◊“ì∞¢6ˆÁ7BVW#◊∂ñCßW'6ˆ‚ÊñB«2∆ñ6S•µ“«∆ñW#¶ÁV∆«”∞¢VW'2Á6WBáW'6ˆ‚ÊñB«VW"ì∞¢2ÊˆÊñ6V6ÊFñFFS÷WfVÁC”Á∞¢ñbÜWfVÁBÊ6ÊFñFFRófˆñB6ñvÊ¬áVW"¬vñ6Rr∆WfVÁBÊ6ÊFñFFRÁFÙ•4Ù‚ÇííÊ6F6ÇÜW'&˜#”Á∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞¢”∞¢2ÊˆÁG&6≥÷WfVÁC”Á∞¢ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∞¢VW"Á∆ñW#ÛÛ÷FE∆ñW"á6W76ñˆ‚Ê÷ˆFS””“v∆ófRr«W'6ˆ‚ÊÊ÷W«¬utï$TB÷V÷&W"rì∞¢ñbÜWfVÁBÁ7G&V◊5≥“óVW"Á∆ñW"Á7&4ˆ&¶V7C÷WfVÁBÁ7G&V◊5≥”∞¢V«6W∞¢VW"Á∆ñW"Á7&4ˆ&¶V7CÛÛ÷ÊWr÷VFñ7G&V“Çì∞¢VW"Á∆ñW"Á7&4ˆ&¶V7BÊFEG&6≤ÜWfVÁBÁG&6≤ì∞¢–¢fˆñBVW"Á∆ñW"Á∆íÇíÊ6F6ÇÇÇì”Á∑“ì∞¢”∞¢2ÊˆÊ6ˆÊÊV7FñˆÁ7FFV6ÜÊvS“Çì”Á∞¢ñbÜ∆ófRÇíbgVW'2ÊvWBáVW"ÊñBì””◊VW"bg2Ê6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBró∞¢7FGW2ÁFWáD6ˆÁFVÁC“tFó&V7B6ˆÊÊV7Fñˆ‚fñ∆VB‚G'íÊ˜FÜW"ÊWGv˜&≤˜"&V¶ˆñ‚FÜR&ˆˆ“‚s∞¢–¢”∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”Á2ÊFEG&6≤áG&6≤«7G&V“íì∞¢6ˆÁ7BˆffW'3◊6W76ñˆ‚Ê÷ˆFS””“v∆ófRs˜6W76ñˆ‚ÊÜ˜7C””◊VñCß6W76ñˆ‚Ê6ˆÊÊV7Fñˆ„«W'6ˆ‚ÊñC∞¢ñbÜˆffW'2ó∞¢vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTˆffW"Çíì∞¢vóB6ñvÊ¬áVW"¬vˆffW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∞¢–¢–¢7ñÊ2gVÊ7Fñˆ‚ˆ∆¬Çó∞¢ñbÇ∆ófRÇíó∂6∆VÁWÇì∑&WGW&„∑–¢ñbáˆ∆∆ñÊró&WGW&„∞¢ˆ∆∆ñÊs◊G'VS∞¢G'ó∞¢6ˆÁ7BWFFS÷vóB&ˆˆ’&WVW7BÇwˆ∆¬r«∑ˆ7W'6˜#¶7W'6˜'“ì∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÇWFFRó∑7FGW2ÁFWáD6ˆÁFVÁC“uFÜó2&ˆˆ“Ü2VÊFVB‚s∂Fñ∆ˆrÊ6∆˜6RÇì∑&WGW&„∑–¢6ˆÁ7Bfó6ñ&∆S◊WFFRÁVW'3∞¢6ˆÁ7B'Fñ6óÁG3◊6W76ñˆ‚Ê÷ˆFS””“wfˆñ6Rw««6W76ñˆ‚ÊÜ˜7C””◊VñC˜fó6ñ&∆Sßfó6ñ&∆RÊfñ«FW"áW'6ˆ„”ÁW'6ˆ‚ÁW6W#””◊6W76ñˆ‚ÊÜ˜7Bì∞¢6ˆÁ7BñG3÷ÊWr6WBá'Fñ6óÁG2Ê÷áW'6ˆ„”ÁW'6ˆ‚ÊñBíì∞¢f˜"Ü6ˆÁ7BñBˆbVW'2Ê∂Wó2ÇíññbÇñG2ÊÜ2ÜñBíñG&˜VW"ÜñBì∞¢f˜"Ü6ˆÁ7BW'6ˆ‚ˆb'Fñ6óÁG2ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÇVW'2ÊÜ2áW'6ˆ‚ÊñBíñvóB6ˆÊÊV7BáW'6ˆ‚ì∞¢–¢f˜"Ü6ˆÁ7B÷W76vRˆbWFFRÁ6ñvÊ«2ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢7W'6˜#÷÷W76vRÊñC∞¢6ˆÁ7BVW#◊VW'2ÊvWBÜ÷W76vRÁ6VÊFW"ì∞¢ñbÇVW"ñ6ˆÁFñÁVS∞¢6ˆÁ7B3◊VW"Á3∞¢G'ó∞¢ñbÜ÷W76vRÊ∂ñÊC””“vñ6Rró∞¢ñbá2Á&V÷˜FTFW67&óFñˆ‚ñvóB2ÊFDñ6T6ÊFñFFRÜ÷W76vRÁñ∆ˆBì∞¢V«6RVW"Êñ6RÁW6ÇÜ÷W76vRÁñ∆ˆBì∞¢÷V«6W∞¢vóB2Á6WE&V÷˜FTFW67&óFñˆ‚Ü÷W76vRÁñ∆ˆBì∞¢f˜"Ü6ˆÁ7Bñ6RˆbVW"Êñ6RñvóB2ÊFDñ6T6ÊFñFFRÜñ6RíÊ6F6ÇÇÇì”Á∑“ì∞¢VW"Êñ6S’µ”∞¢ñbÜ÷W76vRÊ∂ñÊC””“vˆffW"ró∞¢vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTÁ7vW"Çíì∞¢vóB6ñvÊ¬áVW"¬vÁ7vW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∞¢–¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢–¢ñbÇ7FGW2ÁFWáD6ˆÁFVÁBÊñÊ6«VFW2Çvfñ∆VBríó7FGW2ÁFWáD6ˆÁFVÁC◊6W76ñˆ‚Ê÷ˆFS””“v∆ófRs¢á6W76ñˆ‚ÊÜ˜7C””◊VñCÚt∆ófR+rr∑fó6ñ&∆RÊ∆VÊwFÇ≤rvF6ÜñÊrs¢uvF6ÜñÊr∆ófW7G&V“rì†¢áfó6ñ&∆RÊ∆VÊwFÇ≥í≤rñ‚fˆñ6R6ÜBs∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÜW'&˜#ÚÊ6ˆFS””“sC#Sró∂Fñ∆ˆrÊ6∆˜6RÇì∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∑ˆ∆∆ñÊs÷f«6S∑–¢–¢7ñÊ2gVÊ7Fñˆ‚VÁFW"Ü7Fñˆ‚∆÷ˆFR∆Ü˜7Bó∞¢ñbÇ∆ófRÇó««6W76ñˆ‚ó&WGW&„∞¢6ˆÁ7BV&∆ó6ÜñÊs÷÷ˆFS””“wfˆñ6Rw«∆7Fñˆ„””“w7F'Bw«∆Ü˜7C””◊VñC∞¢6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VRì∞¢G'ó∞¢ñbÇvñÊF˜rÂ%D5VW$6ˆÊÊV7Fñˆ‚óFá&˜rÊWrW'&˜"Çt∆ófR&ˆˆ◊2&RVÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚rì∞¢ñbáV&∆ó6ÜñÊró∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñóFá&˜rÊWrW'&˜"ÇuFÜó2'&˜w6W"6ÊÊ˜B66W72ñ˜W"÷ñ7&˜ÜˆÊR˜"6÷W&‚rì∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WVW7FñÊr÷VFñW&÷ó76ñˆÓ(
bs∞¢7G&V”÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶÷ˆFS””“v∆ófRw“ì∞¢ñbÇ∆ófRÇíó∑7G&V“ÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑&WGW&„∑–¢–¢6W76ñˆ„÷vóB&WVW7BÜ7Fñˆ‚«∑ˆ÷ˆFS¶÷ˆFW“ì∞¢ñbÇ∆ófRÇíó∞¢ñbá6W76ñˆ‚bg7FFRÁW6W#ÚÊñC””◊VñBófˆñB&ˆˆ’&WVW7BÇv∆VfRríÊ6F6ÇÇÇì”Á∑“ì∞¢&WGW&„∞¢–¢ñbÇ6W76ñˆ‚óFá&˜rÊWrW'&˜"ÇuFÜó2&ˆˆ“Ü2VÊFVB‚&V˜V‚FÜR÷VÁRFÚ7F'BÊ˜FÜW"‚rì∞¢6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∞¢WÜóBÁFWáD6ˆÁFVÁC◊6W76ñˆ‚ÊÜ˜7C””◊VñCÚtVÊB&ˆˆ“s¢t∆VfR&ˆˆ“s∞¢ñbá7G&V“ó∞¢6ˆÁ7BVFñÛ◊7G&V“ÊvWDVFñıG&6∑2Çï≥”∞¢ñbÜVFñÚñ'WGFˆ‚Çt◊WFR÷ñ2r∆WfVÁC”Á∞¢VFñÚÊVÊ&∆VC“VFñÚÊVÊ&∆VC∞¢WfVÁBÊ7W'&VÁEF&vWBÁFWáD6ˆÁFVÁC÷VFñÚÊVÊ&∆VCÚt◊WFR÷ñ2s¢uVÊ◊WFR÷ñ2s∞¢“ì∞¢ñbÜ÷ˆFS””“v∆ófRró∞¢Ü˜7E&WfñWs÷FE∆ñW"áG'VR¬uñ˜W"∆ófW7G&V“&WfñWrrì∞¢Ü˜7E&WfñWrÊ◊WFVC◊G'VS∂Ü˜7E&WfñWrÁ7&4ˆ&¶V7C◊7G&V”∞¢6ˆÁ7BfñFVÛ◊7G&V“ÊvWEfñFVıG&6∑2Çï≥”∞¢ñbáfñFVÚñ'WGFˆ‚Çt6÷W&ˆfbr∆WfVÁC”Á∞¢fñFVÚÊVÊ&∆VC“fñFVÚÊVÊ&∆VC∞¢WfVÁBÊ7W'&VÁEF&vWBÁFWáD6ˆÁFVÁC◊fñFVÚÊVÊ&∆VCÚt6÷W&ˆfbs¢t6÷W&ˆ‚s∞¢“ì∞¢–¢–¢Fñ÷W#◊6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆¬Çí√Éì∞¢fˆñBˆ∆¬Çì∞¢÷6F6ÇÜW'&˜"ó∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢7G&V”÷ÁV∆√∞¢ñbÜ∆ófRÇíó∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6Rì∞¢–¢–¢–¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr∆6∆VÁW«∂ˆÊ6SßG'VW“ì∞¢WÜóBÊˆÊ6∆ñ6≥“Çì”ÊFñ∆ˆrÊ6∆˜6RÇì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∂Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞¢fˆñB&WVW7BÇw7FGW2ríÁFÜV‚á&ˆˆ””Á∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbá&ˆˆ“ó∞¢7FGW2ÁFWáD6ˆÁFVÁC◊&ˆˆ“Ê÷ˆFS””“v∆ófRsÚt∆ófW7G&V“ó2'VÊÊñÊr‚s¢tw&˜Wfˆñ6R6ÜBó2˜V‚‚s∞¢'WGFˆ‚á&ˆˆ“Ê÷ˆFS””“wfˆñ6RsÚt¶ˆñ‚fˆñ6R6ÜBsß&ˆˆ“ÊÜ˜7C””◊VñCÚu&W7V÷R∆ófW7G&V“s¢uvF6Ç∆ófW7G&V“r¬Çì”ÁfˆñBVÁFW"Çv¶ˆñ‚r«&ˆˆ“Ê÷ˆFR«&ˆˆ“ÊÜ˜7Bíì∞¢÷V«6W∞¢7FGW2ÁFWáD6ˆÁFVÁC“u7F'Bfˆñ6R6ÜB˜"vÚ∆ófRñ‚FÜó26ÜB‚s∞¢'WGFˆ‚Çu7F'Bfˆñ6R6ÜBr¬Çì”ÁfˆñBVÁFW"Çw7F'Br¬wfˆñ6Rríì∞¢'WGFˆ‚Çu7F'B∆ófW7G&V“r¬Çì”ÁfˆñBVÁFW"Çw7F'Br¬v∆ófRríì∞¢–¢“íÊ6F6ÇÜW'&˜#”Á∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–