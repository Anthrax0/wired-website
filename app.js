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
 const userId=state.user?.id;
 try{const {data,error}=await sb.rpc('wired_community_rankings_v2',{p_community_id:communityId,p_mode:'alltime'});if(error)throw error;
 if(state.user?.id!==userId||state.activeCommunity?.id!==communityId)return;
 state.communityMemberLevels=data.levels||{};
 state.moderationMembers=state.moderationMembers.map(m=>({...m,communityPoints:Number(state.communityMemberLevels[m.user_id])||0}));
 }catch(error){console.warn('Community levels unavailable',error);}
}
// Accessible WIRED-themed replacement for native browser confirmation and input popups.
function wiredDialog(message,{input=false,defaultValue='',danger=true,multiline=false,maxLength=4000,heading='',acceptLabel=''}={}){
 return new Promise(resolve=>{
  const overlay=document.createElement('div');overlay.className='wired-dialog-overlay';
  const dialog=document.createElement('section');dialog.className='wired-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-labelledby','wiredDialogTitle');
  const title=document.createElement('h2');title.id='wiredDialogTitle';title.textContent=heading||(input?(multiline?message:'WIRED ¬∑ Member Management'):danger?'Confirm Action':'WIRED');
  const body=document.createElement('p');body.textContent=message;body.hidden=multiline;
  const actions=document.createElement('div');actions.className='wired-dialog-actions';
  const cancel=document.createElement('button');cancel.type='button';cancel.className='wired-dialog-cancel';cancel.textContent='Cancel';
  const accept=document.createElement('button');accept.type='button';accept.className=danger?'wired-dialog-danger':'wired-dialog-accept';accept.textContent=acceptLabel||(input?(multiline?'Save':'Submit'):/recycl/i.test(message)?'Recycle':/release/i.test(message)?'Release':'Confirm');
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
  const replyLabel=depth?'<div class="profile-reply-context">‚Ü≥ Reply to '+escapeHTML(parent?.author?.username||parent?.username||'comment')+'</div>':'';
  return '<article class="profile-comment'+(depth?' profile-comment-reply-item':'')+'" style="'+(depth?'margin-left:'+Math.min(depth*12,36)+'px;':'')+'"'+(isPost?'':' id="profile-comment-'+id+'"')+commentActionAttributes(kind,x.id,!preview&&!!state.user&&state.user.id===x.author_id,canDelete)+'>'+replyLabel+commentAuthorMarkup(x.author?.username||x.username,x.created_at,x.author_id,x.author?.avatar_url||x.avatar_url,kind,preview)+editableTextMarkup(x)+(x.has_image?'<img class="wired-comment-image" data-comment-image="'+escapeHTML(profileCommentImagePath(kind,x.author_id,x.id))+'" alt="Comment attachment" loading="lazy">':'')+(!preview&&state.user&&state.user.id!==x.author_id?'<button type="button" class="ghost small" data-wired-flag-kind="'+(kind==='post'?'post_comment':kind==='community-profile'?'community_profile_comment':'profile_comment')+'" data-wired-flag-id="'+id+'">Flag</button>':'')+(canComment?'<button type="button" class="profile-comment-reply" data-show-reply="'+id+'">Reply</button><form class="profile-reply-form" data-reply-form="'+id+'" hidden><textarea name="body" maxlength="'+maxLength+'" rows="2" aria-label="Write a reply" placeholder="Write a reply‚Ä¶"></textarea>'+profileCommentImagePicker()+'<div class="profile-comment-footer"><button class="primary small" type="submit">Send reply</button></div></form>':'')+'</article>';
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
 community:{table:"community_notifications",columns:"id,community_id,recipient_id,actor_id,post_id,thread_id,comment_id,event_id,details,notification_type,created_at,read_at"}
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
const notificationImportantTypes=['community_moderation','community_broadcast','report_resolved','global_yokai_adoption','event_reminder','event_rescheduled','event_cancelled','wiki_approved','wiki_declined'];
function notificationGroup(row){
 if(row.request_status==='pending'||(row.notification_type==='global_duel'&&row.details==='Duel invitation'))return 'requests';
 if(notificationImportantTypes.includes(row.notification_type))return 'important';
 if(['global_chat_message','global_chat_leave','community_chat','community_reply','community_mention'].includes(row.notification_type))return 'chat';
 return 'activity';
}
async function fetchPriorityNotifications(userId,source,scope,communityId){
 const {table,columns}=notificationSources[source];
 let query=sb.from(table).select(columns).eq('recipient_id',userId);
 const types=notificationImportantTypes.join(',');
 if(source==='global')query=query.or('request_status.eq.pending,and(read_at.is.null,notification_type.in.('+types+')),and(read_at.is.null,notification_type.eq.global_duel,details.eq.Duel invitation)');
 else query=query.is('read_at',null).in('notification_type',notificationImportantTypes);
 query=filterNotificationScope(query,source,scope,communityId);
 const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(notificationPageSize);
 if(error)throw error;
 return data||[];
}
async function fetchNotificationPage(userId, scope, communityId, cursors={}){
 const sources=scope==="global"?["global"]:["global","community"];
 const pages=await Promise.all(sources.map(async source=>{
  if(cursors[source]===null)return {source,rows:[],next:null};
  const [{data,error},priority]=await Promise.all([
   notificationPageQuery(userId,source,scope,communityId,cursors[source]),
   cursors[source]===undefined?fetchPriorityNotifications(userId,source,scope,communityId).catch(error=>{console.warn('Priority notifications unavailable',error);return [];}):Promise.resolve([])
  ]);
  if(error)throw error;
  const regular=(data||[]).slice(0,notificationPageSize);
  const rows=[...new Map([...regular,...priority].map(row=>[row.id,row])).values()].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  return {source,rows,next:data?.length>notificationPageSize?regular.at(-1):null};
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
   if(notice.notification_type==="event_reminder")toast(notice.details||"A community event you RSVP‚Äôd to starts soon.");if(["event_rescheduled","event_cancelled"].includes(notice.notification_type))toast(notice.details||"A community event has changed.");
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
// Only select loaded, visible and eligible rows; never select pending requests
// or silently include the other mobile notification tab.
function notificationShownSelectableKeys(host,selectable){
 return [...host.querySelectorAll(".notification-open[data-notification-key]")].filter(button=>selectable.has(button.dataset.notificationKey)&&!button.closest("[hidden]")&&button.getClientRects().length>0&&getComputedStyle(button).visibility==="visible").map(button=>button.dataset.notificationKey);
}

function renderNotifications(communityId=null,host=$("view")){
 const v=host,pages=notificationPages?.userId===state.user?.id?notificationPages:null;
 const local=pages?.communityId===communityId?pages?.local:null;
 const items=communityId?(local?.rows||[]):[...(pages?.global.rows||[]),...(pages?.community.rows||[])];
 const rows=items.filter(n=>!n.read_at||n.request_status==="pending").sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const olderButton=(scope,page)=>page&&Object.values(page.cursors).some(Boolean)?'<button type="button" class="ghost" data-older-notifications="'+scope+'">Load Older Notifications</button>':'';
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
  return '<button type="button" class="ghost" data-mark-notifications-read="'+scope+'" aria-label="'+label+'"'+(!selection&&hasUnread&&!busy?'':' disabled')+'>'+(busy?'Marking as read‚Ä¶':'Mark All as Read')+'</button>';
 };
 const heading='<div class="section-head"><h2>'+(communityId?'Community Notifications':'Notifications')+'</h2>'+(communityId?markReadButton('local',local):'')+'</div>'+
  '<div class="wired-notification-selection" data-notification-selection>'+
  (selection?'<button type="button" class="ghost" data-notification-select>Cancel</button><button type="button" class="ghost" data-notification-select-shown>Select All Shown</button><button type="button" class="danger" data-notification-delete disabled>Delete Selected</button><p class="hint" data-notification-selected-count role="status" style="flex-basis:100%;margin:0"></p>':
   '<button type="button" class="ghost" data-notification-select '+(selectable.size?'':'disabled')+'>Select</button>')+'</div>';
 const renderList=(items,empty)=>'<div class="notification-list">'+(items.length?items.map(n=>{
  const who=escapeHTML(n.actor?.username||"WIRED member"),isComment=n.notification_type==="profile_comment";
  const isChat=n.notification_type==="global_chat_request",isCommunity=!!n.isCommunity,isLeave=n.notification_type==="global_chat_leave"||(isCommunity&&n.notification_type==="community_chat"&&String(n.details||"").endsWith(" has left the chat."));
  const isAdoption=n.notification_type==="global_yokai_adoption",isReportResolved=n.notification_type==="report_resolved";
  const isDuel=n.notification_type==="global_duel",isFollow=n.notification_type==="new_follower";
  const duelSummary=n.details==="Duel invitation"?who+" invited you to a duel":who+" ¬∑ "+escapeHTML(n.details||"Duel update");
  const communityIcon=n.communityIcon?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.communityIcon)+'" alt="">':'W';
  const detail=n.community_id?'<span class="notification-excerpt notification-community"><span class="notification-community-icon" aria-hidden="true">'+communityIcon+'</span><span>'+escapeHTML(n.communityName)+(n.details?' ¬∑ '+escapeHTML(n.details):'')+'</span></span>':isComment&&n.comment?.body?'<span class="notification-excerpt">'+escapeHTML(n.comment.body)+'</span>':'';
  return '<div class="notification-item '+(n.read_at?'':'unread')+'"><button type="button" class="notification-open" data-notification-key="'+escapeHTML(notificationRowKey(n))+'" data-notification-id="'+escapeHTML(n.id)+'" data-notification-actor="'+escapeHTML(n.actor_id)+'" data-notification-type="'+escapeHTML(n.notification_type)+'" data-notification-comment="'+escapeHTML(n.profile_comment_id||'')+'" data-notification-community="'+escapeHTML(n.community_id||'')+'"><span class="notification-avatar wired-presence-avatar">'+(n.actor?.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(n.actor.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(n.actor_id)+'</span><span class="notification-copy">'+(isReportResolved?'<strong>Your report has been reviewed and resolved.</strong>':isAdoption?'<strong>'+escapeHTML(n.details||'Yokai adoption completed.')+'</strong>':isDuel?duelSummary:'<strong>'+who+'</strong> '+(isLeave?'has left the chat':isCommunity?({'community_chat':'sent a community chat message in ','community_reply':'replied to you in ','community_mention':'mentioned you in ','community_relationship':'sent a relationship update from ','community_moderation':'sent a moderation notice from ','event_created':'posted a new event in ','event_reminder':'has an upcoming event in ','wiki_approved':'approved your wiki in ','wiki_declined':'declined your wiki submission in ','event_rescheduled':'rescheduled an event in ','event_cancelled':'cancelled an event in ','community_broadcast':'broadcast an announcement in ','community_post':'posted in '}[n.notification_type]||'updated ')+escapeHTML(n.communityName):isChat?(n.community_id?'invited you to a chat in '+escapeHTML(n.communityName):'invited you to a global chat'):n.notification_type==="global_chat_message"?'sent you a global chat message':isComment?'commented on your profile':isFollow?'started following you':'sent you a notification'))+detail+'<time>'+escapeHTML(new Date(n.created_at).toLocaleString())+'</time></span><span class="notification-kind">'+(isReportResolved?'REPORT UPDATE':isAdoption?'YOKAI ADOPTION':isLeave?'CHAT DEPARTURE':isCommunity?({'community_chat':'CHAT','community_reply':'REPLY','community_mention':'MENTION','community_relationship':'RELATIONSHIP','community_moderation':'MODERATION','event_created':'NEW EVENT','event_reminder':'EVENT REMINDER','wiki_approved':'WIKI APPROVED','wiki_declined':'WIKI DECLINED','event_rescheduled':'EVENT RESCHEDULED','event_cancelled':'EVENT CANCELLED','community_broadcast':'ANNOUNCEMENT','community_post':'COMMUNITY'}[n.notification_type]||'COMMUNITY'):isChat?'CHAT REQUEST':n.notification_type==="global_chat_message"?'CHAT MESSAGE':isComment?'COMMENT':isDuel?'DUEL':isFollow?'FOLLOW':'UPDATE')+'</span>'+(n.read_at?'':'<span class="notification-unread-dot" role="img" aria-label="Unread"></span>')+'</button>'+(isChat&&n.request_status==='pending'?'<div class="chat-request-actions"><button type="button" class="primary" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="accepted">Accept</button><button type="button" class="ghost" data-chat-request="'+escapeHTML(n.id)+'" data-thread="'+escapeHTML(n.thread_id)+'" data-status="declined">Decline</button></div>':isChat?'<span class="chat-request-status">'+escapeHTML(n.request_status||'closed')+'</span>':'')+'</div>';
 }).join(''):'<div class="empty">'+empty+'</div>')+'</div>';
 const renderGroupedList=(rows,empty)=>{
  if(!rows.length)return renderList([],empty);
  const groups=[['requests','Requests'],['important','Important Updates'],['chat','Chat Activity'],['activity','Other Activity']];
  return groups.map(([id,label])=>{
   const group=rows.filter(row=>notificationGroup(row)===id);
   if(!group.length)return '';
   return '<section class="wired-notification-group" data-notification-group="'+id+'"><div class="wired-notification-group-heading"><h4>'+label+'</h4><span aria-label="'+group.length+' loaded notifications">'+group.length+'</span></div>'+renderList(group,'')+'</section>';
  }).join('');
 };
 const isCommunityNotification=n=>Boolean(n.isCommunity||n.community_id);
 const globalRows=rows.filter(n=>!isCommunityNotification(n)),communityRows=rows.filter(isCommunityNotification);
 const scopeLabel=(label,items)=>label+(items.length?' ('+items.length+')':'');
 v.innerHTML='<div id="wiredNotificationFeed">'+heading+(communityId ? renderGroupedList(rows,'No unread notifications in this community.')+olderButton('local',local) :
  '<div class="wired-notification-switch" role="group" aria-label="Notification categories"><button type="button" class="ghost" data-notification-section="global" aria-pressed="'+(mobileNotificationSection==="global")+'">'+scopeLabel('Global',globalRows)+'</button><button type="button" class="ghost" data-notification-section="community" aria-pressed="'+(mobileNotificationSection==="community")+'">'+scopeLabel('Community',communityRows)+'</button></div><div class="notification-columns" data-mobile-notification-section="'+mobileNotificationSection+'"><section aria-labelledby="global-notifications-heading"><div class="section-head"><h3 id="global-notifications-heading">Global Notifications</h3>'+markReadButton('global',pages?.global)+'</div>'+
  renderGroupedList(globalRows,'No unread global notifications.')+olderButton('global',pages?.global)+'</section>'+
  '<section aria-labelledby="community-notifications-heading"><div class="section-head"><h3 id="community-notifications-heading">Community Notifications</h3>'+markReadButton('community',pages?.community)+'</div>'+
  renderGroupedList(communityRows,'No unread community notifications.')+olderButton('community',pages?.community)+'</section></div>')+'</div>';
 v.querySelectorAll("[data-notification-section]").forEach(button=>button.addEventListener("click",()=>{
  mobileNotificationSection=button.dataset.notificationSection;
  v.querySelector(".notification-columns").dataset.mobileNotificationSection=mobileNotificationSection;
  v.querySelectorAll("[data-notification-section]").forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
  updateSelection();
 }));
 v.querySelectorAll("[data-mark-notifications-read]").forEach(button=>button.addEventListener("click",()=>
  markNotificationsRead(button,button.dataset.markNotificationsRead,communityId,host)
 ));
 v.querySelectorAll("[data-older-notifications]").forEach(button=>button.addEventListener("click",()=>loadOlderNotifications(button,button.dataset.olderNotifications,communityId,host)));
 const rowsByKey=new Map(rows.map(row=>[notificationRowKey(row),row]));
 const selectButton=v.querySelector("[data-notification-select]");
 const deleteButton=v.querySelector("[data-notification-delete]");
 const selectShownButton=v.querySelector("[data-notification-select-shown]");
 const selectedCount=v.querySelector("[data-notification-selected-count]");
 function updateSelection(){
  if(!selection)return;
  const count=selection.keys.size;
  const shown=notificationShownSelectableKeys(v,selectable);
  const shownSelected=shown.filter(key=>selection.keys.has(key)).length;
  selectButton.disabled=selection.busy;
  deleteButton.disabled=!count||selection.busy;
  deleteButton.textContent=selection.busy?"Deleting‚Ä¶":count?"Delete Selected ("+count+")":"Delete Selected";
  selectShownButton.disabled=selection.busy||!shown.length;
  selectShownButton.textContent=shown.length&&shownSelected===shown.length?"Deselect All Shown":"Select All Shown";
  selectedCount.textContent=count+" selected"+(count>shownSelected?" ¬∑ "+(count-shownSelected)+" in another view":"")+". Pending requests cannot be selected.";
 }
 if(selectShownButton)selectShownButton.onclick=()=>{
  if(selection.busy)return;
  const shown=notificationShownSelectableKeys(v,selectable);
  const deselect=shown.every(key=>selection.keys.has(key));
  for(const key of shown){if(deselect)selection.keys.delete(key);else selection.keys.add(key);}
  for(const button of v.querySelectorAll(".notification-open[data-notification-key]")){
   const marker=button.querySelector(".wired-notification-check");if(!marker)continue;
   const checked=selection.keys.has(button.dataset.notificationKey);
   marker.textContent=checked?"‚òë":"‚òê";button.setAttribute("aria-pressed",String(checked));
  }
  updateSelection();
 };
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
  if(['wiki_approved','wiki_declined'].includes(type)&&row.post_id){await revealCommunityPost(communityId,row.post_id,'wiki',state.user?.id);return;}
  const eventNotice=["event_created","event_reminder","event_rescheduled","event_cancelled"].includes(type);
  const noticeUser=state.user?.id;
  await openCommunity(communityId,eventNotice?'events':row?.thread_id?'chats':'latest');
  if(state.activeCommunity?.id!==communityId||!state.activeCommunityRole||state.user?.id!==noticeUser)return;
  if(eventNotice){
   const panel=$("communityEventsPanel");
   if(panel&&row.event_id){
    const {data,error}=await sb.from('community_events').select('id,starts_at').eq('id',row.event_id).eq('community_id',communityId).maybeSingle();
    if(!panel.isConnected||state.user?.id!==noticeUser||state.activeCommunity?.id!==communityId)return;
    if(data&&!error)panel.dispatchEvent(new CustomEvent('wired-reveal-event',{detail:data}));
    else toast(error?'Could not locate the event.':'This event is no longer available.');
   }
   panel?.scrollIntoView({block:"start"});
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
 form.innerHTML='<h3>Privacy &amp; availability</h3><label class="field">Availability<select name="availability" disabled><option value="online">Online</option><option value="away">Away</option><option value="busy">Busy</option><option value="invisible">Invisible</option></select></label><p class="hint">Away and Busy display while you are active. Invisible appears offline to other members and removes you from online lists and automatic online duel matching.</p><label><input type="checkbox" name="links" disabled> Show linked communities on my global profile</label><button type="submit" class="primary" disabled>Save privacy settings</button><p role="status" class="hint">Loading preferences‚Ä¶</p>';
 host.append(form);
 const select=form.elements.availability,links=form.elements.links,save=form.querySelector('button'),status=form.querySelector('[role="status"]');
 const current=()=>form.isConnected&&state.user?.id===owner;
 let ready=false;
 async function update(write=false){
  select.disabled=links.disabled=save.disabled=true;
  status.textContent=write?'Saving preferences‚Ä¶':'Loading preferences‚Ä¶';
  try{
   const {data,error}=await sb.rpc('wired_my_profile_preferences',write?{p_status:select.value,p_show_links:links.checked}:{});
   if(error)throw error;
   if(!current())return;
   select.value=data.status;links.checked=!!data.show_links;ready=true;
   if(write)queueAccountPresenceRefresh();
   status.textContent=write?'Privacy preferences saved.':'';
  }catch(error){if(current())status.textContent=errorText(error)+(ready?'':' Reopen Settings to try again.');}
  finally{if(current())select.disabled=links.disabled=save.disabled=!ready;}
 }
 form.addEventListener('submit',event=>{event.preventDefault();if(current()&&!save.disabled)void update(true);});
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
 return `<form id="usernameForm" class="settings-form"><label class="field">User ID<input id="settingsUsername" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_]{3,20}" value="${escapeHTML(state.profile?.username||"")}" autocomplete="username"></label><button class="primary">Save User ID</button></form><form id="emailForm" class="settings-form"><label class="field">Email address<input id="settingsEmail" type="email" required value="${escapeHTML(state.user.email||"")}" autocomplete="email"></label><button class="primary">Update email</button><p class="hint">Supabase will send a confirmation email before the new address takes effect.</p></form><form id="passwordForm" class="settings-form"><label class="field">New password<input id="settingsPassword" type="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></label><label class="field">Confirm new password<input id="settingsPasswordConfirm" type="password" required minlength="8" autocomplete="new-password" placeholder="Re-enter new password"></label><button class="primary">Change password</button></form><p class="status" id="settingsStatus" aria-live="polite"></p>`;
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
  const groups=[["Account",["profile-account","profile-settings","profile-points"]],["Social",["profile-communities","profile-saved","profile-blocked"]],["Customization",["profile-edit","store"]]];
  body.classList.add("wired-profile-rows");
  for(const [heading,items] of groups){
   const section=document.createElement("section");
   section.className="wired-profile-rows";
   const title=document.createElement("h3");title.textContent=heading;section.append(title);
   for(const target of items){
   const button=document.createElement("button");
   button.type="button";
   button.className="wired-profile-row";
   button.innerHTML=profilePageRow(PROFILE_PAGES[target]||"Store");
   button.onclick=()=>openProfilePage(target);
   section.appendChild(button);
   }
   body.append(section);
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
  body.innerHTML=`<div class="profile-person">${profilePortraitMarkup(state.profile?.avatar_url,state.profile?.equipped_frame_item_id,"Your profile photo",state.user?.id)}</div><div class="profile-upload-row"><label class="profile-upload">Change profile photo<input id="wiredAvatarUpload" type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label></div><form id="usernameForm" class="settings-form"><label class="field">User ID<input id="settingsUsername" required minlength="3" maxlength="20" value="${escapeHTML(state.profile?.username||"")}"></label><button class="primary">Save User ID</button></form><form id="bioForm" class="profile-bio-form"><label class="field">Edit Bio<textarea id="profileBio" maxlength="1000" rows="4">${escapeHTML(state.profile?.bio||"")}</textarea></label><button class="primary" type="submit">Save biography</button></form><p id="settingsStatus" role="status"></p>`;
  const privacy=document.createElement("form");privacy.className="settings-form";
  privacy.innerHTML='<label class="field">Comment Permission<select name="permission"><option value="everyone">Everyone</option><option value="friends">Friends Only</option><option value="nobody">Nobody</option></select></label><button type="submit" class="primary">Save comment permission</button>';
  privacy.elements.permission.value=state.profile?.comment_permission||"everyone";
  privacy.onsubmit=async e=>{e.preventDefault();const userId=state.user?.id;if(!userId)return;const button=privacy.querySelector("button");button.disabled=true;try{const {data,error}=await sb.from("profiles").update({comment_permission:privacy.elements.permission.value}).eq("id",userId).select("comment_permission").single();if(error)throw error;if(state.user?.id===userId){state.profile.comment_permission=data.comment_permission;toast("Comment permission saved.");}}catch(err){toast(errorText(err));}finally{button.disabled=false;}};
  body.append(privacy);
  mountLinkedCommunities(body,state.user.id,true);
  const identity=document.createElement("form");
  identity.className="settings-form";
  identity.innerHTML=`<label class="field">Username (display name)<input name="display" required maxlength="20" value="${escapeHTML(state.profile?.display_name||state.profile?.username||"")}"></label><details style="grid-column:1 / -1;min-width:0"><summary style="cursor:pointer;padding:8px 0">Nickname Color</summary><label class="field">Choose color<input name="color" type="color" value="${/^#[0-9a-f]{6}$/i.test(state.profile?.nickname_color||"")?state.profile.nickname_color:"#ffffff"}"></label><label><input name="defaultColor" type="checkbox" ${state.profile?.nickname_color?"":"checked"}> Use default nickname color</label></details><div style="grid-column:1 / -1;display:flex;justify-content:flex-end;padding-top:8px"><button class="primary" type="submit" style="max-width:100%;margin-left:auto">Save appearance</button></div>`;
  body.prepend(identity);
  identity.elements.color.addEventListener("input",()=>{identity.elements.defaultColor.checked=false;});
  identity.elements.color.addEventListener("change",()=>{identity.elements.defaultColor.checked=false;});
  identity.onsubmit=async e=>{
   e.preventDefault();const userId=state.user?.id;if(!userId)return;
   const values=new FormData(identity);
   const display_name=String(values.get("display")||"").trim();if(!display_name){toast("Enter a username.");return;}
   const nickname_color=values.has("defaultColor")?null:String(values.get("color"));
   const button=identity.querySelector("button");button.disabled=true;
   try{const {data,error}=await sb.from("profiles").update({display_name,nickname_color}).eq("id",userId).select("display_name,nickname_color").single();if(error)throw error;if(state.user?.id!==userId)return;Object.assign(state.profile,data);toast("Profile appearance saved.");if(state.page==="profile-edit")render();}catch(err){toast(errorText(err));}finally{button.disabled=false;}
  };
  const cosmetics=document.createElement("section");
  cosmetics.className="wired-profile-rows";
  cosmetics.innerHTML='<h3>Profile Aesthetics</h3><button type="button" class="ghost" data-global-aesthetic>Add Profile Aesthetic</button><button type="button" class="ghost" id="profileCosmeticStore">Browse Profile Aesthetics</button>';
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
  // Keep DOM and keyboard order aligned with the profile editing flow.
  body.classList.add("wired-native-profile-editor");
  const editorGroup=(title,nodes)=>{
   const section=document.createElement("section");
   section.className="wired-editor-group";
   const heading=document.createElement("h3");
   heading.className="wired-editor-group-heading";heading.textContent=title;
   section.append(heading,...nodes.filter(Boolean));
   body.append(section);
  };
  const portrait=body.querySelector(".profile-person");
  const upload=body.querySelector(".profile-upload-row");
  const usernameForm=body.querySelector("#usernameForm");
  const biography=body.querySelector("#bioForm");
  const linked=body.querySelector('[aria-label="Linked communities"]');
  editorGroup("Profile photo",[portrait,upload]);
  editorGroup("Identity",[identity,usernameForm,body.querySelector("#settingsStatus")]);
  editorGroup("About me",[biography]);
  body.append(cosmetics);
  editorGroup("Privacy",[privacy]);
  if(linked)body.append(linked);
  const mediaHeading=document.createElement("h3");
  mediaHeading.className="wired-editor-group-heading wired-editor-media-heading";
  mediaHeading.textContent="Profile media";
  body.append(mediaHeading);
  body.querySelector("#usernameForm").onsubmit=saveUsername;
  body.querySelector("#bioForm").onsubmit=saveBiography;
  mountProfileMusicEditor(body,state.user.id);
  mountProfileMediaEditor(body,state.user.id,"video");
   mountProfileMediaEditor(body,state.user.id);
  body.querySelector("#wiredAvatarUpload").onchange=e=>uploadProfileImage(e,"avatar");
  body.querySelector("#wiredCoverUpload").onchange=e=>uploadProfileImage(e,"cover");
 }else if(page==="profile-settings"){
  body.classList.add("wired-native-settings");
  const group=(heading)=>{
   const section=document.createElement("section");
   section.className="wired-profile-rows";
   const title=document.createElement("h3");title.textContent=heading;section.append(title);
   body.append(section);return section;
  };
  const privacy=group("Global Privacy");
  void mountOnlineVisibilitySetting(privacy);
  void mountInboundChatSettings(privacy);
  void mountCommunityChatSettings(group("Community Chat Permissions"));
  mountWiredAppAudioSetting(group("Audio"));
 }else if(page==="profile-account"){
  body.classList.add("wired-native-account");
  body.innerHTML=profileAccountForms()+'<button class="ghost" id="accountLogoutBtn" type="button">Log Out</button>';
  // Use expandable account rows without replacing forms or changing auth handlers.
  for(const [id,label] of [["usernameForm","User ID"],["emailForm","Email address"],["passwordForm","Change password"]]){
   const form=body.querySelector("#"+id);
   const details=document.createElement("details");
   details.className="wired-account-row";
   const summary=document.createElement("summary");
   summary.innerHTML=profilePageRow(label);
   form.before(details);
   details.append(summary,form);
  }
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
async function loadSavedProfilePosts(body,userId,offset=0,collection=null){
 const pageSize=30;
 const current=()=>body.isConnected&&state.page==="profile-saved"&&state.user?.id===userId;
 body.innerHTML='<p class="hint" role="status">Loading saved posts‚Ä¶</p>';
 try{
  let query=sb.from("community_saved_posts").select("post_id,collection_name,posts!inner(title,community_id,kind)").eq("user_id",userId);
  if(collection!==null)query=query.eq("collection_name",collection);
  const [result,folders]=await Promise.all([query.order("saved_at",{ascending:false}).order("post_id").range(offset,offset+pageSize),sb.rpc("my_saved_post_collections")]);
  if(result.error||folders.error)throw result.error||folders.error;
  const data=result.data||[];
  const names=[...new Set(["Favorites",...(folders.data||[]).map(f=>f.collection_name).filter(Boolean),...(collection?[collection]:[])])];
  if(!current())return;
  body.replaceChildren();
  const filters=document.createElement("section");
  filters.innerHTML='<p class="hint">Private to you. Organize any saved post into a collection or Favorites.</p><label class="field">Collection<select data-saved-filter></select></label>';
  const select=filters.querySelector("select");
  const addOption=(label,value)=>{const opt=document.createElement("option");opt.textContent=label;opt.value=value;select.append(opt);};
  addOption("All saved posts","all");addOption("Unsorted","name:");
  for(const name of names)addOption(name,"name:"+name);
  select.value=collection===null?"all":"name:"+collection;
  select.onchange=()=>void loadSavedProfilePosts(body,userId,0,select.value==="all"?null:select.value.slice(5));
  body.append(filters);
  if(!data.length){
   if(offset)return loadSavedProfilePosts(body,userId,offset-pageSize,collection);
   const empty=document.createElement("p");empty.className="hint";empty.textContent="No saved posts in this collection.";body.append(empty);
   return;
  }
  const list=document.createElement("div");
  list.className="wired-profile-rows";
  const status=document.createElement("p");
  status.className="hint";
  status.setAttribute("role","status");
  status.setAttribute("aria-live","polite");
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
     if(current())await loadSavedProfilePosts(body,userId,offset,collection);
    }catch(error){
     if(current())status.textContent=errorText(error);
    }finally{remove.disabled=false;}
   };
   const move=document.createElement("button");
   move.type="button";move.className="ghost small";move.textContent=saved.collection_name?"Move ¬∑ "+saved.collection_name:"Organize";
   move.onclick=()=>{
    const dialog=openProfileReportDialog("Organize saved post",'<p class="hint">Choose a collection or enter a new name. Only you can see your collections.</p><form><label class="field">Collection<select name="folder"></select></label><label class="field">New collection (optional)<input name="newName" maxlength="60" placeholder="e.g. Artwork"></label><button type="submit" class="primary">Save collection</button><p role="status"></p></form>');
    const form=dialog.querySelector("form"),picker=form.elements.folder;
    for(const name of ["",...names]){
     const option=document.createElement("option");option.value=name;option.textContent=name||"Unsorted";picker.append(option);
    }
    picker.value=saved.collection_name||"";
    form.onsubmit=async event=>{
     event.preventDefault();if(!current())return;
     const submit=form.querySelector("button"),name=form.elements.newName.value.trim()||picker.value;
     submit.disabled=true;
     try{
      const {data,error}=await sb.from("community_saved_posts").update({collection_name:name}).eq("user_id",userId).eq("post_id",saved.post_id).select("post_id").maybeSingle();
      if(error)throw error;if(!data)throw Error("This saved post is no longer available.");
      dialog.close();if(current())await loadSavedProfilePosts(body,userId,0,collection);
     }catch(error){if(dialog.open)form.querySelector('[role="status"]').textContent=errorText(error);}
     finally{submit.disabled=false;}
    };
   };
   row.append(open,move,remove);
   list.append(row);
  }
  body.append(list,status);
  const paging=document.createElement("div");
  function pageButton(label,nextOffset){
   const button=document.createElement("button");
   button.type="button";
   button.className="ghost";
   button.textContent=label;
   button.onclick=()=>void loadSavedProfilePosts(body,userId,nextOffset,collection);
   paging.append(button);
  }
  if(offset)pageButton("Previous",offset-pageSize);
  if(data.length>pageSize)pageButton("Next",offset+pageSize);
  if(paging.childElementCount)body.append(paging);
 }catch(error){
  if(current()){body.textContent="";const errorRow=document.createElement("p");errorRow.setAttribute("role","status");errorRow.textContent=errorText(error);body.append(errorRow);const retry=document.createElement("button");retry.type="button";retry.className="ghost";retry.textContent="Retry";retry.onclick=()=>void loadSavedProfilePosts(body,userId,offset,collection);body.append(retry);}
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
 const portrait=yokaiPortraitUrl(species,companion.pet_key,companion.level);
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
 const lookups=new Map();
 await Promise.all(buttons.map(async button=>{
  const owner=button.dataset.bondedChallengeOwner;
  if(accountPresenceStatuses.get(owner)!==true){
   button.disabled=true;
   return;
  }
  try{
   if(!lookups.has(owner))lookups.set(owner,Promise.resolve().then(()=>sb.rpc('available_duel_pets',{p_target:owner})));
   const {data,error}=await lookups.get(owner);
   if(!button.isConnected||state.user?.id!==viewer)return;
   button.disabled=!!error||accountPresenceStatuses.get(owner)!==true||
    Object.hasOwn(button.dataset,'openingChallenge')||
    !(Array.isArray(data)&&data.some(pet=>String(pet.id)===button.dataset.bondedChallengePet));
  }catch{if(button.isConnected&&state.user?.id===viewer)button.disabled=true;}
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
 try{const {data,error}=await sb.from("profiles").select("username").eq("id",memberId).single();if(error||!data?.username)throw error||new Error("User ID unavailable.");memberId=data.username;}catch(error){toast(errorText(error));return;}
 try{
  await navigator.clipboard.writeText(memberId);
  toast('User ID copied.');
 }catch{
  const dialog=openProfileReportDialog('User ID','<label class="field">Select and copy this ID<input type="text" readonly value="'+escapeHTML(memberId)+'"></label>');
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
     <button type="button" data-profile-action="copy-id">Copy User ID</button>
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

const WIRED_FLAG_CATEGORIES=['Harassment or Bullying','Hate Speech','Sexual Harassment/Misconduct','Inappropriate Content','Threats or Violence','Spam or Scams','Impersonation','Privacy Violation','Child Sexual Abuse or Exploitation','Animal Sexual Abuse or Exploitation','Nonconsensual Intimate Imagery','Other Illegal Content','Other Violation'];
function flagReasonMarkup(){
 return '<fieldset class="wired-flag-reasons"><legend>Why are you flagging this?</legend>'+WIRED_FLAG_CATEGORIES.map(category=>'<label><input type="radio" name="category" value="'+escapeHTML(category)+'" required><span>'+escapeHTML(category)+'</span></label>').join('')+'</fieldset><label class="field">Additional details (optional)<textarea name="details" maxlength="1400" rows="3" placeholder="Tell the reviewing team what happened‚Ä¶"></textarea></label>';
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
  button.disabled=true;status.textContent='Sending report‚Ä¶';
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
const WIRED_FLAG_KIND_LABELS={watch_youtube:'YouTube Watch Party',watch_hyperbeam:'Shared browser Watch Party',post_comment:'Post comment',profile_comment:'Profile comment',community_profile_comment:'Community profile comment',chat_room:'Chat room',community:'Community',chat_message:'Chat message',member_profile:'Member profile',community_post:'Community post'};
function openReportEscalation(source,id,community,onSuccess){
 const user=state.user?.id;
 if(!user||!community?.id||!id||$('wiredReportEscalation'))return;
 const dialog=openProfileReportDialog('Escalate Report','<p>This forwards the original report and evidence to WIRED app owners and administrators. Community staff will no longer be able to review or resolve it.</p><form><label class="field">Why are you escalating this report?<textarea name="explanation" required maxlength="1500" rows="5" placeholder="Explain why app administration should review this case‚Ä¶"></textarea></label><p role="status"></p><button type="submit" class="primary">Submit Escalation</button></form>');
 dialog.id='wiredReportEscalation';
 const form=dialog.querySelector('form'),status=form.querySelector('[role="status"]'),submit=form.querySelector('[type="submit"]');
 form.onsubmit=async event=>{
  event.preventDefault();if(submit.disabled||state.user?.id!==user)return;
  const explanation=form.elements.explanation.value.trim();
  if(!explanation){status.textContent='An explanation is required.';return;}
  submit.disabled=true;status.textContent='Forwarding report‚Ä¶';
  try{
   const {error}=await sb.rpc('wired_escalate_report',{p_source:source,p_report:id,p_community:community.id,p_explanation:explanation});
   if(error)throw error;
   if(dialog.open)dialog.close();
   if(state.user?.id===user){toast('Report escalated to WIRED administration.');void refreshFlagCenterBadges();await onSuccess?.();}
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
// Count the same unresolved flags the authorized Flag Center can actually review.
const flagBadgeRequests=new Map();
function flagBadgeMarkup(){return '<span class="notification-count wired-flag-count" data-flag-count hidden aria-live="polite"></span>';}
function flagBadgeScope(button){
 if(!state.user?.id)return undefined;
 if(button.matches('[data-wired-flag-center]'))return wiredStaffAccess?null:undefined;
 if(button.matches('[data-community-manager-tool="flags"],[data-wired-community-flag-center]')&&state.page==='community'&&['owner','mod'].includes(state.activeCommunityRole))return state.activeCommunity?.id;
 return undefined;
}
async function refreshFlagCenterBadges(){
 const user=state.user?.id;if(!user||document.hidden)return;
 const buttons=[...document.querySelectorAll('[data-wired-flag-center],[data-community-manager-tool="flags"],[data-wired-community-flag-center]')];
 const scopes=new Set();
 for(const button of buttons){
  const scope=flagBadgeScope(button);
  let badge=button.querySelector('[data-flag-count]');
  if(scope===undefined){if(badge){badge.hidden=true;badge.textContent='';}continue;}
  if(!badge){button.insertAdjacentHTML('beforeend',flagBadgeMarkup());badge=button.querySelector('[data-flag-count]');}
  scopes.add(scope);
 }
 for(const scope of scopes){
  const key=user+':'+(scope||'global');
  if(flagBadgeRequests.has(key))continue;
  const request={};flagBadgeRequests.set(key,request);
  const stillAuthorized=()=>state.user?.id===user&&(scope===null?wiredStaffAccess:state.page==='community'&&state.activeCommunity?.id===scope&&['owner','mod'].includes(state.activeCommunityRole));
  void (async()=>{
   try{
    let total=0,offset=0;
    while(stillAuthorized()){
     const {data,error}=await sb.rpc('wired_flag_center',{p_community:scope,p_status:'open',p_category:'',p_days:0,p_offset:offset}).select('report_id,source');
     if(error)throw error;
     if(!Array.isArray(data))throw new Error('Flag count unavailable');
     total+=Math.min(data.length,20);
     if(data.length<=20)break;
     offset+=20;
    }
    if(!stillAuthorized())return;
    document.querySelectorAll('[data-wired-flag-center],[data-community-manager-tool="flags"],[data-wired-community-flag-center]').forEach(button=>{
     if(flagBadgeScope(button)!==scope)return;
     let badge=button.querySelector('[data-flag-count]');
     if(!badge){button.insertAdjacentHTML('beforeend',flagBadgeMarkup());badge=button.querySelector('[data-flag-count]');}
     badge.textContent=String(total);badge.hidden=false;
     badge.setAttribute('aria-label',total+' unresolved flags');
    });
   }catch(error){console.warn('Flag count refresh unavailable',error);}
   finally{if(flagBadgeRequests.get(key)===request)flagBadgeRequests.delete(key);}
  })();
 }
}
window.setInterval(()=>void refreshFlagCenterBadges(),15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshFlagCenterBadges();});

function openFlagCenter(community=null){
 const user=state.user?.id;if(!user||(!community&&!wiredStaffAccess))return;
 const dialog=openProfileReportDialog(community?'Community Flag Center':'WIRED Flag Center','<div class="wired-flag-filters"><label class="field">Status<select name="status"><option value="open">Pending review</option><option value="resolved">Resolved</option></select></label><label class="field">Category<select name="category"><option value="">All categories</option>'+WIRED_FLAG_CATEGORIES.map(c=>'<option>'+escapeHTML(c)+'</option>').join('')+'</select></label><label class="field">Date<select name="days"><option value="0">All dates</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label></div><p role="status"></p><div data-flag-center-list></div><div class="card-actions"><button class="ghost" type="button" data-flag-prev hidden>Previous</button><button class="ghost" type="button" data-flag-next hidden>Next</button><button class="ghost" type="button" data-flag-refresh>Refresh</button></div>');
 const status=dialog.querySelector('[role="status"]'),list=dialog.querySelector('[data-flag-center-list]'),filters=[...dialog.querySelectorAll('select')],prev=dialog.querySelector('[data-flag-prev]'),next=dialog.querySelector('[data-flag-next]'),refresh=dialog.querySelector('[data-flag-refresh]');
 let rows=[],page=0,busy=false;
 const current=()=>dialog.open&&state.user?.id===user&&(community||wiredStaffAccess);
 async function load(){
  if(!current()||busy)return;busy=true;status.textContent='Loading flags‚Ä¶';list.replaceChildren();[...filters,prev,next,refresh].forEach(b=>b.disabled=true);
  try{
   const {data,error}=await sb.rpc('wired_flag_center',{p_community:community?.id||null,p_status:filters[0].value,p_category:filters[1].value,p_days:Number(filters[2].value),p_offset:page*20});
   if(!current())return;if(error)throw error;rows=data.slice(0,20);
   list.innerHTML=rows.map((r,i)=>'<article class="card"><strong>'+escapeHTML(WIRED_FLAG_KIND_LABELS[r.kind]||r.kind)+'</strong><p class="hint">'+escapeHTML(new Date(r.created_at).toLocaleString())+'</p><p>'+escapeHTML(r.reason)+'</p>'+(r.excerpt?'<blockquote class="wired-profile-report-reason">'+escapeHTML(r.excerpt)+'</blockquote>':'')+'<p class="hint">Target: '+escapeHTML(r.target_id)+'</p><div class="card-actions"><button type="button" class="ghost" data-flag-profile="'+i+'">View member</button>'+(r.has_screenshot?'<button type="button" class="ghost" data-flag-evidence="'+i+'" data-report-screenshot="'+escapeHTML(r.report_id)+'">View screenshot</button>':'')+(r.report_status==='open'?(!community&&['watch_youtube','watch_hyperbeam'].includes(r.kind)?'<button type="button" class="ghost" style="color:#ff6079" data-flag-shutdown="'+i+'">Emergency stop</button>':'')+'<button type="button" class="ghost" data-flag-resolve="'+i+'">Resolve</button>'+(community?'<button type="button" class="ghost" data-flag-escalate="'+i+'">Escalate Report</button>':''): '')+(!community?'<button type="button" class="ghost" data-flag-escalation-details="'+i+'">Escalation Details</button>':'')+'</div></article>').join('');
   status.textContent=rows.length?'Page '+(page+1):'No matching flags.';next.hidden=data.length<=20;
  }catch(e){if(current()){status.textContent=errorText(e);next.hidden=true;}}
  finally{busy=false;if(current()){prev.hidden=page===0;[...filters,prev,next,refresh].forEach(b=>b.disabled=false);}}
 }
 filters.forEach(f=>f.onchange=()=>{page=0;void load();});
 prev.onclick=()=>{if(page>0&&!busy){page--;void load();}};next.onclick=()=>{if(!busy){page++;void load();}};refresh.onclick=()=>void load();
 list.onclick=async event=>{
  if(!current()||busy)return;
  const button=event.target.closest('[data-flag-profile],[data-flag-evidence],[data-flag-resolve],[data-flag-escalate],[data-flag-escalation-details],[data-flag-shutdown]');
  if(!button||button.disabled)return;
  const r=rows[Number(button.dataset.flagProfile??button.dataset.flagEvidence??button.dataset.flagResolve??button.dataset.flagEscalate??button.dataset.flagEscalationDetails??button.dataset.flagShutdown)];
  if(!r)return;
  if(button.hasAttribute('data-flag-shutdown')){
   if(community||!wiredStaffAccess||!['watch_youtube','watch_hyperbeam'].includes(r.kind))return;
   if(!await wiredDialog('Emergency stop this reported Watch Party? Everyone will be disconnected. The report will remain open for investigation.')||!current())return;
   button.disabled=true;status.textContent='Stopping reported party‚Ä¶';
   try{const {data,error}=await sb.functions.invoke('wired-watch-shutdown',{body:{report:r.report_id}});if(error)throw error;if(data?.state!=='stopped')throw new Error(data?.error||'Shutdown was not confirmed.');if(current()){toast('Reported Watch Party stopped.');void load();}}
   catch(e){if(current()){let message=errorText(e);try{const payload=await e.context?.json();if(payload?.error)message=payload.error;}catch{}status.textContent=message;}}
   finally{button.disabled=false;}return;
  }
  if(button.hasAttribute('data-flag-escalate')){openReportEscalation(r.source,r.report_id,community,load);return;}
  if(button.hasAttribute('data-flag-escalation-details')){await showReportEscalationDetails(r.source,r.report_id);return;}
  if(button.hasAttribute('data-flag-evidence')){await viewReportScreenshot(button,r.source);return;}
  if(button.hasAttribute('data-flag-profile')){dialog.close();await openMemberProfile(r.subject_id);return;}
  if(!await wiredDialog('Resolve this flag? The reporter will receive a private status update.')||!current())return;
  button.disabled=true;
  try{
   const {data,error}=await sb.from(r.source).update({status:'resolved'}).eq('id',r.report_id).eq('status','open').select('id').maybeSingle();
   if(error)throw error;if(!data)throw new Error('Flag unavailable or already resolved.');
   if(current()){toast('Flag resolved.');void refreshFlagCenterBadges();void load();}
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
  busy=true;back.disabled=more.disabled=refresh.disabled=true;status.textContent='Loading reports‚Ä¶';list.replaceChildren();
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
  busy=true;filter.disabled=prev.disabled=next.disabled=refresh.disabled=true;list.replaceChildren();status.textContent='Loading reports‚Ä¶';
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
const accountAvailabilityStatuses=new Map();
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
  const availability=accountAvailabilityStatuses.get(badge.dataset.accountPresence);
  const label=online?(availability==='away'?'Away':availability==='busy'?'Busy':'Online'):'Offline';
  badge.dataset.online=String(online);
  badge.dataset.availability=online?(availability||'online'):'offline';
  badge.style.backgroundColor=online&&availability==='away'?'#f4c542':online&&availability==='busy'?'#ef4444':'';
  badge.setAttribute('aria-label',label);
  badge.title=label;
 }
}

async function refreshAccountPresence(){
 const viewer=state.user?.id;
 if(accountPresenceViewer!==viewer){
  accountPresenceViewer=viewer;
  accountPresenceStatuses.clear();
  accountAvailabilityStatuses.clear();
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
   const {data,error}=await sb.rpc('wired_account_availability',{p_members:batch,p_heartbeat:index===0});
   if(error)throw error;
   return Object.entries(data||{});
  }));
  if(state.user?.id!==viewer||accountPresenceViewer!==viewer)return;
  accountPresenceStatuses.clear();
  accountAvailabilityStatuses.clear();
  for(const result of results){
   if(result.status==='fulfilled'){
    for(const [id,availability] of result.value){accountAvailabilityStatuses.set(id,availability);accountPresenceStatuses.set(id,['online','away','busy'].includes(availability));}
   }
  }
  paintAccountPresence();
  const emblemIds=[...new Set(Array.from(document.querySelectorAll('[data-wired-profile-staff-emblem]'),badge=>badge.dataset.wiredProfileStaffEmblem).filter(Boolean))];
 const emblemBatches=[];for(let i=0;i<emblemIds.length;i+=100)emblemBatches.push(emblemIds.slice(i,i+100));
 await Promise.all([refreshProfileStaffEmblems(emblemBatches,viewer),refreshBondedChallenges(viewer)]);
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
 section.innerHTML='<label class="profile-audio-visibility"><span>App audio ¬∑ <strong data-app-audio-state></strong></span><span class="profile-audio-switch">'+
  '<input type="checkbox" role="switch" aria-label="App audio" data-app-audio-toggle aria-describedby="wiredAppAudioHint"><span class="profile-audio-switch-track" aria-hidden="true"></span></span></label>'+
  '<p id="wiredAppAudioHint" class="hint">Turn off sound and music in WIRED on this device.</p>';
 body.append(section);
 const input=section.querySelector('input');
 const syncLabel=()=>{input.checked=wiredAppAudioEnabled();section.querySelector('[data-app-audio-state]').textContent=input.checked?'On':'Off';};
 syncLabel();
 input.addEventListener('change',()=>{
  wiredAppAudioEnabled();
  appAudioPreference.enabled=input.checked;
  try{localStorage.setItem(appAudioPreference.key,input.checked?'on':'off');}catch{}
  syncLabel();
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
  new MutationObserver(()=>root.querySelectorAll('audio,video').forEach(applyWiredAppAudio)).observe(root,{childList:true,subtree:true});
 }
 root.querySelectorAll('audio,video').forEach(applyWiredAppAudio);
}
function refreshWiredAppAudio(){
 const enabled=wiredAppAudioEnabled();
 document.querySelectorAll('[data-app-audio-toggle]').forEach(input=>{input.checked=enabled;const label=input.closest('section')?.querySelector('[data-app-audio-state]');if(label)label.textContent=enabled?'On':'Off';});
 document.querySelectorAll('audio,video').forEach(applyWiredAppAudio);
 if(!enabled&&wiredRingtoneContext?.state==='running')void wiredRingtoneContext.suspend().catch(()=>{});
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
 const artwork=profileArtworkUrl(bannerId,'banner');
 const image=artwork||cover;
 if(image)return globalProfileBannerMarkup(image,classes+(artwork?' wired-standard-cosmetic-banner':'')+(artwork?.includes('/wired-staff/')?' wired-staff-banner':''));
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

function publicUserIdMarkup(profile){return profile?.username?'<p class="hint" style="margin:4px 0;overflow-wrap:anywhere">User ID: @'+escapeHTML(profile.username)+'</p>':'';}
function profileMemberNameMarkup(profile,fallback='WIRED member'){
 const color=/^#[0-9a-f]{6}$/i.test(profile?.nickname_color||'')?profile.nickname_color:'inherit';
 const name=profile?.display_name||profile?.username||fallback;
 const classes=profileNameplateClass(profile?.equipped_nameplate_item_id,profile?.equipped_theme_item_id);
 const illustrated=classes.split(' ').some(name=>/^(citrus|glitched|emo-kitty|thorn-garden|red-tech|neon-punk|crimson-bloom|neon-splatter|watermelon|black-serpent|boneyard|electric-aura|tech-fox|wired-staff-livewire|wired-staff-anarchy|wired-staff)-nameplate$/.test(name));
 const label='<span style="color:'+color+'">'+escapeHTML(name)+'</span>'+aiBotBadge(profile)+
  (profile?.id_verified?' <span class="pill">‚úì Verified</span>':'');
 return '<h3 class="wired-profile-member-name '+classes+'">'+
  (illustrated?'<span class="profile-nameplate-label">'+label+'</span>':label)+'</h3>';
}

function renderMemberProfile(p=state.viewingProfile,v=$('view'),preview=false){
 if(!p)return;
 if(p.wiredBlocked){v.innerHTML='<button type="button" class="link" id="backBlockedProfile">‚Üê Back</button><section class="card"><h2>Blocked</h2><p>You blocked this member across WIRED.</p><button type="button" class="ghost" id="profileBlockBtn">Blocked</button></section>';v.querySelector('#backBlockedProfile').onclick=()=>openProfilePage(state.profileReturnPage==='profile-blocked'?'profile-blocked':'people');v.querySelector('#profileBlockBtn')?.addEventListener('click',()=>toggleWiredBlock(p.id));return;}
 const theme=profileThemeClass(p.equipped_theme_item_id);
 const coverMarkup=profileBannerMarkup(p.cover_url,p.equipped_banner_item_id,theme,'profile-cover');
 const avatar=profilePortraitMarkup(p.avatar_url,p.equipped_frame_item_id,'Profile photo',p.id);
 v.innerHTML='<div class="wired-global-profile-toolbar"><button type="button" class="link" id="backMemberProfile">‚Üê Back</button></div><section class="card profile-custom-card profile-unified-card wired-shared-global-profile '+(p.equipped_theme_item_id?'equipped-profile-theme ':'')+theme+' '+profileBackgroundClass(p.equipped_background_item_id)+'">'+coverMarkup+'<div class="profile-unified-content"><div class="wired-global-profile-card-actions">'+profileActionsMarkup(false,false,false,p)+'</div><div class="profile-person">'+avatar+'<div class="wired-member-identity">'+profileMemberNameMarkup(p)+publicUserIdMarkup(p)+relationshipSubtitleMarkup(p.displayRelationship,false)+'</div></div>'+relationshipMarkup(p)+profileYokaiMarkup(p.companion,false,true)+'<section class="profile-about"><h3>About Me</h3><p>'+escapeHTML(p.bio||'This member hasn‚Äôt added a biography yet.')+'</p></section>'+profileMusicMarkup(p.music_youtube_id,p.music_audio_path,p.music_video_path,p.hide_profile_audio_player)+profileCommentsMarkup(p.id,p.comments,'profile',{profile:p,preview})+'</div></section>';
 bindProfilePhotoViewer(v,{userId:p.id,editable:!preview&&p.id===state.user?.id});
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
   if(p.cosmeticPreviewName){
    const label=document.createElement('p');label.className='hint';
    label.textContent='Preview ¬∑ '+p.cosmeticPreviewName+' ¬∑ No changes saved';
    v.querySelector('.wired-global-profile-toolbar')?.after(label);
   }
   const sample=cosmeticChatSample(p.equipped_chat_bubble_item_id);
   if(sample)v.querySelector('.profile-unified-content')?.insertAdjacentHTML('beforeend',sample);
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
  const query=sb.from("profiles").select("id,username,display_name,bio,avatar_url,id_verified,is_test_bot")
    .neq("id",search.userId).order("created_at",{ascending:false,nullsFirst:false}).order("id");
  if(search.term){const term=search.term.replace(/^@/,'');const literal='"%'+term.replace(/[\\"]/g,ch=>'\\'+ch)+'%"';query.or('username.ilike.'+literal+',display_name.ilike.'+literal);}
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
  sb.from('profiles').select('id,username,display_name,bio,avatar_url,id_verified,is_test_bot').neq('id',state.user.id).order('username').limit(100),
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
 const q=state.peopleQuery.trim().toLowerCase();const results=(state.peopleSearchResults||state.people).filter(p=>[p.username,p.display_name].some(n=>String(n||"").toLowerCase().includes(q.replace(/^@/,""))));
 const personCard=p=>{const fr=[...state.incomingRequests,...state.outgoingRequests,...state.friends].find(x=>x.sender_id===p.id||x.recipient_id===p.id);const isFollowing=state.peopleFollowing?.has(p.id);const avatar=p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W';return '<article class="card people-card"><button class="people-person" data-person="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+avatar+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.display_name||p.username||'WIRED member')+'</b><small>@'+escapeHTML(p.username||'')+'</small>'+aiBotBadge(p)+'<small>'+escapeHTML(p.bio||'WIRED member')+'</small></span></button><div class="people-actions"><button class="ghost" data-follow="'+escapeHTML(p.id)+'">'+(isFollowing?'Following':'Ôºã Follow')+'</button><button class="ghost" data-friend="'+escapeHTML(p.id)+'">'+(fr?.status==='accepted'?'Friends':fr?.status==='pending'?(fr.sender_id===state.user.id?'Requested':'Accept request'):'Add friend')+'</button></div></article>';};
 const list=(rows,empty,allowResponse=false)=>rows.length?rows.map(x=>'<div class="people-request"><span>'+escapeHTML(x.person?.username||'WIRED member')+'</span>'+(allowResponse&&x.status==='pending'?'<button class="ghost" data-accept="'+x.id+'">Accept</button><button class="ghost" data-decline="'+x.id+'">Decline</button>':'')+'</div>').join(''):'<div class="empty">'+empty+'</div>';
 const v=$('view');v.innerHTML='<div class="section-head"><h2>Global Members</h2><p>Find and connect with WIRED members everywhere.</p></div><label class="field">Search profiles<input id="peopleSearch" type="search" value="'+escapeHTML(state.peopleQuery)+'" placeholder="Search username or User ID"></label><div class="people-grid">'+results.map(personCard).join('')+'</div><div class="section-head"><h2>Friend Requests</h2></div><div class="card"><h3>Incoming</h3>'+list(state.incomingRequests,'No incoming requests.',true)+'<h3>Sent</h3>'+list(state.outgoingRequests,'No pending requests sent.')+'</div><div class="section-head"><h2>Your Friends</h2></div><div class="card">'+(state.friends.length?state.friends.map(x=>'<div class="people-request"><span>'+escapeHTML(x.person?.username||'WIRED member')+'</span><button class="ghost" data-chat="'+escapeHTML(x.person?.username||'')+'">Message</button></div>').join(''):'<div class="empty">Your accepted friends will appear here.</div>')+'</div>';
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
 // Equipped artwork takes precedence over uploaded artwork and generic card fills.
 const equippedFamily=Array.from(card.classList).map(name=>/^(emo-kitty|glitched|thorn-garden|citrus|red-tech|aged-bone|neon-punk|crimson-bloom|neon-splatter|watermelon|black-serpent|boneyard|electric-aura|tech-fox|wired-staff-livewire|wired-staff-anarchy|wired-staff)-profile-background$/.exec(name)?.[1]).find(Boolean);
 if(equippedFamily){
  card.dataset.profileBackground='equipped:'+equippedFamily;
  const art=equippedFamily==='wired-staff-anarchy'?wiredAnarchyStaffArtwork('background'):'assets/profile/'+equippedFamily+'/background.webp'+(equippedFamily==='neon-splatter'?'?v=hd-2':'');
  card.style.setProperty("background",'#080404 url("'+art+'") center top / 100% auto no-repeat',"important");
  return;
 }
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

function mountAestheticAvatarEditor(root,userId,communityId,avatar,onSaved){
 root.innerHTML='<label class="field">Choose profile image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
  '<p class="hint">JPG, PNG, WEBP or GIF up to 10 MB. Your equipped profile frame stays in place.</p>'+
  '<div class="card-actions"><button type="button" class="primary" data-save-avatar>Save Profile Image</button></div><p role="status"></p>';
 const input=root.querySelector('input'),button=root.querySelector('[data-save-avatar]'),status=root.querySelector('[role="status"]');
 button.onclick=async()=>{
  const file=input.files?.[0];
  if(!file){status.textContent='Choose a profile image first.';return;}
  if(button.disabled||state.user?.id!==userId)return;
  button.disabled=input.disabled=true;
  status.textContent='Uploading profile image‚Ä¶';
  const bucket=sb.storage.from('profile-media');
  let path=null,saved=false;
  try{
   checkProfileImage(file);
   if(!file.size)throw new Error('Choose a nonempty image.');
   const table=communityId?'community_profiles':'profiles';
   if(communityId&&!avatar){
    const {error}=await sb.from(table).upsert({
     community_id:communityId,user_id:userId,nickname:(state.profile?.username||'Member').slice(0,40)
    },{onConflict:'community_id,user_id',ignoreDuplicates:true});
    if(error)throw error;
   }
   const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[file.type];
   const prefix=communityId?userId+'/communities/'+communityId+'/':userId+'/';
   path=prefix+'avatar-'+crypto.randomUUID()+'.'+extension;
   const {error:uploadError}=await bucket.upload(path,file,{contentType:file.type,cacheControl:'3600',upsert:false});
   if(uploadError){path=null;throw uploadError;}
   if(state.user?.id!==userId)throw new Error('Your session changed. Reopen the editor and try again.');
   const url=bucket.getPublicUrl(path).data.publicUrl;
   let update=sb.from(table).update(communityId?{avatar_url:url,updated_at:new Date().toISOString()}:{avatar_url:url});
   update=communityId?update.eq('community_id',communityId).eq('user_id',userId):update.eq('id',userId);
   update=avatar?update.eq('avatar_url',avatar):update.is('avatar_url',null);
   const {data,error}=await update.select('avatar_url').maybeSingle();
   if(error)throw error;
   if(!data)throw new Error('The profile image changed. Reopen the editor and try again.');
   saved=true;
   avatar=data.avatar_url;
   if(state.user?.id===userId)onSaved(avatar);
   input.value='';input.dispatchEvent(new Event('change'));
   status.textContent='Profile image saved.';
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
 void refreshFlagCenterBadges();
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
function goGlobalHome(){wiredCommunityOpening=null;nav('home',{forceGlobal:true,discoveryMode:''});window.scrollTo({top:0,behavior:'smooth'});}
document.querySelector('.brand')?.addEventListener('click',event=>{event.preventDefault();goGlobalHome();});
function nav(page,{chatSection=state.globalChatSection,loadChatInbox=true,storeSection="home",giftTarget=null,sanctuaryView="home",sanctuaryCompanionId=null,discoveryMode="",forceGlobal=false}={}){closeGlobalProfilePreview();try{sessionStorage.removeItem("wired:openedMember");sessionStorage.removeItem("wired:sanctuaryView");}catch(e){}if(page==="discover")page="home";if(page==="home")state.discoveryMode=discoveryMode;if(page==="chats"){state.globalChatSection=chatSection;try{sessionStorage.setItem("wired:globalChatSection",chatSection);}catch(e){}}if(page==="pets"){state.yokaiSanctuaryView=sanctuaryView;state.yokaiListingCompanionId=sanctuaryCompanionId;}if(page==="store"){wiredGiftTarget=storeSection==="gifts"?giftTarget:null;wiredStoreSection=storeSection;try{sessionStorage.setItem("wired:storeSection",storeSection);}catch(e){}}if(!forceGlobal&&!wiredBackBusy&&!wiredRestoringRoute&&handleCommunityNavigation(page))return;if((page==="bugs"||page==="features")&&!wiredStaffAccess)return;if(page==="notifications"){openNotifications();return;}state.page=page;state.activeCommunity=null;state.communityProfileId=null;state.activeThread=null;updateCommunityNavigation();try{sessionStorage.setItem("wired:lastPage",page);sessionStorage.removeItem("wired:lastCommunity");sessionStorage.removeItem('wired:lastCommunityProfile');}catch(e){}document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.page===page));saveWiredRoute();render();if(page==="home")void refreshCommunityChatUnread();if(page==="home"||page==="communities"||page==="all-communities"||page==="your-communities")loadCommunities().then(render).catch(e=>toast(errorText(e)));if(page==="chats"&&loadChatInbox)loadThreads();if(page==="pets")loadPetParadise().then(render).catch(e=>toast(errorText(e)));if(page==="store"&&state.user){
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

function communityCards(items,compact=false){
  if(!items.length)return `<div class="empty">No communities to show yet. Create the first one!</div>`;
  return '<div class="amino-community-grid">'+items.map(c=>{
   const cover=c.cover_url||c.icon_url||'';
   const icon=c.icon_url||cover;
   const joined=!!(c.joined||c.role||(c.owner_id&&c.owner_id===state.user?.id))&&!c.is_banned;
   const action=joined?'Enter Community':c.is_banned||c.join_request_status==='pending'?'View Community':c.visibility==='private'?'Request to Join':'Join Community';
   const shortAction=joined?'Open':c.is_banned||c.join_request_status==='pending'?'View':c.visibility==='private'?'Request':'Join';
   const status=c.is_banned?'Banned':joined?(c.owner_id===state.user?.id?'Owner':'Joined'):c.join_request_status==='pending'?'Request pending':c.join_request_status==='declined'?'Request declined':'';
   return '<article class="amino-community-card" style="'+(cover?'--community-cover:url(&quot;'+escapeHTML(cover)+'&quot;)':'')+'"><div class="amino-card-shade"></div><div class="amino-community-icon">'+(icon?'<img loading="lazy" decoding="async" src="'+escapeHTML(icon)+'" alt="">':'<span>W</span>')+'</div><span class="amino-category">'+escapeHTML(c.category||'Community')+'</span><div class="amino-card-content"><h3>'+escapeHTML(c.name)+'</h3><p>'+escapeHTML(c.tagline||c.description||'')+'</p><div class="amino-card-actions"><button type="button" class="'+(joined?'amino-enter':'amino-join')+'" data-open-community="'+escapeHTML(c.id)+'"'+(compact?' aria-label="'+escapeHTML(action+' ‚Äî '+c.name)+'"':'')+'>'+(compact?shortAction:action)+'</button>'+(status?'<span class="amino-status">'+escapeHTML(status)+'</span>':'')+'</div></div></article>';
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
  if(page.length){const names=await sb.from('profiles').select('id,display_name').in('id',page.map(p=>p.id));if(!names.error){const map=new Map((names.data||[]).map(p=>[p.id,p.display_name]));for(const p of page)p.display_name=map.get(p.id)||p.username;}}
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
 const members=(directoryIsCurrent?state.globalMemberDirectory:[]).filter(p=>!q||[p.username,p.display_name].some(n=>String(n||"").toLowerCase().includes(q.replace(/^@/,""))));
 v.innerHTML='<div class="section-head wired-member-directory-heading"><h2>All Global Members</h2></div><label class="field">Search members<input type="search" id="globalDirectorySearch" placeholder="Search username or User ID" value="'+escapeHTML(globalDirectoryFilter.query)+'"></label><button class="ghost" id="globalMembersBack">‚Üê Back to Home</button><div class="people-grid">'+members.map(p=>{
 const self=p.id===state.user?.id;
 const staffLabel={owner:"WIRED Owner",admin:"WIRED Administrator",moderator:"WIRED Moderator"}[p.staff_role];
 const following=state.globalMemberFollowing?.has(String(p.id));
 return '<article class="card global-member-card"><button class="discover-person-result global-member-profile" type="button" data-global-member="'+escapeHTML(p.id)+'"><span class="profile-avatar wired-presence-avatar">'+(p.avatar_url?'<img loading="lazy" decoding="async" src="'+escapeHTML(p.avatar_url)+'" alt="">':'W')+accountPresenceMarkup(p.id)+'</span><span><b>'+escapeHTML(p.display_name||p.username||"WIRED member")+'</b><small>@'+escapeHTML(p.username||'')+'</small>'+aiBotBadge(p)+(staffLabel?'<small>'+staffLabel+'</small>':'')+'<small>'+escapeHTML(p.bio||"WIRED member")+'</small></span><span class="discover-person-open">View profile ‚Üí</span></button><div class="global-member-actions">'+(self?'<span class="hint">Your profile</span>':'<button class="ghost" type="button" data-directory-follow="'+escapeHTML(p.id)+'">'+(following?'Unfollow':'Follow')+'</button><button class="ghost" type="button" data-directory-chat="'+escapeHTML(p.id)+'">Chat</button>')+'</div></article>';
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
 const members=q?search.results.filter(p=>[p.username,p.display_name].some(n=>String(n||"").toLowerCase().includes(q.replace(/^@/,"")))):search.results;
 host.innerHTML=members.map(p=>{
  const following=state.globalMemberFollowing?.has(String(p.id)),id=escapeHTML(p.id);
  return '<article class="wired-home-result"><button class="ghost wired-home-result-link" type="button" data-discover-person="'+id+'">'+
   compactMemberAvatarMarkup(p.avatar_url,p.id,p.username)+'<span class="wired-home-result-copy"><strong>'+escapeHTML(p.display_name||p.username||'WIRED member')+'</strong><small>@'+escapeHTML(p.username||'')+'</small>'+aiBotBadge(p)+
   '</span></button><button class="ghost small" type="button" data-directory-follow="'+id+'">'+(following?'Unfollow':'Follow')+'</button></article>';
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
const wiredSearchCategories=[
 ['all','All'],['communities','Communities'],['people','Members'],['chats','Chats'],['messages','Messages'],['posts','Posts & Wikis'],['events','Events']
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
 if(!userId||document.querySelector('dialog[open]'))return;
 const origin={page:state.page,community:state.activeCommunity?.id,thread:state.activeThread};
 const dialog=openProfileReportDialog('Search WIRED',
  '<label class="field">Search <input type="search" maxlength="120" placeholder="Name, title, or keywords" data-wired-search-input></label>'+
  '<div class="wired-home-search-filters" role="group" aria-label="Search categories">'+wiredSearchCategories.map(([key,label])=>
   '<button type="button" class="ghost" data-wired-search-scope="'+key+'" aria-pressed="'+(key==='all')+'">'+escapeHTML(label)+'</button>').join('')+
  '</div><div data-wired-search-results aria-live="polite"></div>');
 const input=dialog.querySelector('[data-wired-search-input]');
 const host=dialog.querySelector('[data-wired-search-results]');
 const active=()=>dialog.open&&state.user?.id===userId&&state.page===origin.page&&state.activeCommunity?.id===origin.community&&state.activeThread===origin.thread;
 let scope='all',generation=0,timer,results=[],threadRefresh,messageMore=false,messageBefore=null,opening=false;
 const messageTerm=()=>input.value.trim();
 async function searchMessages(term,before){
  const {data,error}=await sb.rpc('wired_search_my_messages',{p_keyword:term,p_before:before});
  if(error)throw error;
  return data||[];
 }
 function drawMessages(status=''){
  host.innerHTML=results.map((row,index)=>'<article class="wired-home-result"><button type="button" class="ghost wired-home-result-link" data-wired-search-result="'+index+'"><span class="wired-home-result-copy"><strong>'+escapeHTML(row.thread_title||'Conversation')+'</strong><small>'+escapeHTML([row.username,new Date(row.created_at).toLocaleString()].join(' ¬∑ '))+'</small><small style="white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHTML(row.preview||'')+'</small></span></button></article>').join('')+
   (messageMore?'<button type="button" class="ghost" data-wired-message-more>Load More Messages</button>':'')+
   (status?'<p class="hint">'+escapeHTML(status)+'</p>':results.length?'':'<p class="hint">No matching messages.</p>');
 }
 async function loadMessagePage(append,request){
  const current=()=>active()&&generation===request&&scope==='messages';
  if(!current())return;
  const keyword=messageTerm();
  if(keyword.length<2||keyword.length>100){host.textContent='Enter 2‚Äì100 characters to search messages.';return;}
  const more=host.querySelector('[data-wired-message-more]');if(more)more.disabled=true;
  try{
   const data=await searchMessages(keyword,append?messageBefore:null);
   if(!current())return;
   const rows=data.slice(0,25).map(row=>({...row,category:'messages',keyword}));
   results=append?[...results,...rows]:rows;
   messageBefore=rows.at(-1)?.id??messageBefore;
   messageMore=data.length>25;
   drawMessages();
  }catch(error){if(current()){drawMessages('Message search couldn‚Äôt load.');if(!append)host.insertAdjacentHTML('beforeend','<button type="button" class="ghost" data-wired-search-retry>Retry</button>');}}
 }
 function search(){
  const request=++generation,term=input.value.trim().toLowerCase(),category=scope;
  const current=()=>active()&&generation===request;
  clearTimeout(timer);
  results=[];messageMore=false;messageBefore=null;
  host.textContent=term?'Searching‚Ä¶':'';
  if(!term)return;
  if(category==='messages'){timer=setTimeout(()=>void loadMessagePage(false,request),250);return;}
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
     const subtitle=[row.subtitle,row.starts_at?new Date(row.starts_at).toLocaleString():null].filter(Boolean).join(' ¬∑ ');
     return '<article class="wired-home-result"><button type="button" class="ghost wired-home-result-link" data-wired-search-result="'+index+'">'+
      '<span class="wired-home-result-copy"><strong>'+escapeHTML(row.title)+'</strong>'+
      (subtitle?'<small>'+escapeHTML(subtitle)+'</small>':'')+'</span></button></article>';
    }).join('')+(category==='all'&&rows.length>=8?'<button type="button" class="ghost small" data-wired-search-more-scope="'+key+'">More '+escapeHTML(label)+'</button>':'')+'</section>';
   }).join('')+(partial?'<p class="hint">Some results couldn‚Äôt load. <button type="button" class="ghost" data-wired-search-retry>Retry</button></p>':
    results.length?'':'<p class="hint">No matches found.</p>');
  },250);
 }
 input.addEventListener('input',search);
 function setScope(key){
  scope=key;
  dialog.querySelectorAll('[data-wired-search-scope]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.wiredSearchScope===key)));
  search();
 }
 dialog.querySelectorAll('[data-wired-search-scope]').forEach(button=>button.addEventListener('click',()=>setScope(button.dataset.wiredSearchScope)));
 dialog.addEventListener('close',()=>clearTimeout(timer));
 host.addEventListener('click',async event=>{
  if(!active()||opening)return;
  const moreMessages=event.target.closest('[data-wired-message-more]');
  if(moreMessages){if(!moreMessages.disabled&&messageMore)void loadMessagePage(true,++generation);return;}
  if(event.target.closest('[data-wired-search-retry]')){threadRefresh=null;search();return;}
  const more=event.target.closest('[data-wired-search-more-scope]');
  if(more){setScope(more.dataset.wiredSearchMoreScope);return;}
  const button=event.target.closest('[data-wired-search-result]');
  const row=button&&results[Number(button.dataset.wiredSearchResult)];
  if(!row)return;
  if(row.category==='messages'){
   opening=true;const request=++generation;button.disabled=true;
   const current=()=>active()&&generation===request;
   try{
    const verified=await searchMessages(row.keyword,(BigInt(String(row.id))+1n).toString());
    if(!current())return;
    if(!verified.some(item=>String(item.id)===String(row.id)&&String(item.thread_id)===String(row.thread_id)))throw new Error('This message is no longer available.');
    await loadThreads({throwOnError:true});
    if(!current())return;
    if(inboxThreadsUserId!==userId||!state.threads.some(t=>String(t.id)===String(row.thread_id)))throw new Error('This conversation is no longer available.');
    dialog.close();
    nav('chats',{loadChatInbox:false,forceGlobal:true});
    await openInboxThread(row.thread_id);
    const log=$('chatLog');
    if(state.user?.id===userId&&String(state.activeThread)===String(row.thread_id)&&log)await jumpToChatReply(log,String(row.id));
   }catch(error){if(current())toast(errorText(error));else if(state.user?.id===userId&&!dialog.open)toast(errorText(error));}
   finally{opening=false;if(button.isConnected)button.disabled=false;}
   return;
  }
  dialog.close();
  try{
   switch(row.category){
    case 'communities': await openCommunity(row.id,'overview'); break;
    case 'people': await openMemberProfile(row.id); break;
    case 'chats':
     nav('chats',{loadChatInbox:false,forceGlobal:true});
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
 if(!grid||!userId||grid.dataset.communityOrderBound)return;
 grid.dataset.communityOrderBound='true';
 const cards=()=>Array.from(grid.querySelectorAll(':scope > .amino-community-card'));
 const save=()=>{try{localStorage.setItem('wired:community-order:'+userId,JSON.stringify(cards().map(c=>c.querySelector('[data-open-community]').dataset.openCommunity)));}catch{toast('Community order could not be saved.');}};
 let drag=null,frame=0,suppressUntil=0;
 const moveTo=(card,target)=>{
  const list=cards(),from=list.indexOf(card),to=list.indexOf(target);
  if(from<0||to<0||from===to)return;
  grid.insertBefore(card,to<from?target:target.nextSibling);
 };
 const dropAt=(x,y)=>{
  if(!drag?.active)return;
  const list=cards(),from=list.indexOf(drag.card);
  const target=list.find(c=>{
   if(c===drag.card)return false;
   const r=c.getBoundingClientRect();
   return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
  });
  if(!target)return;
  const r=target.getBoundingClientRect(),current=drag.card.getBoundingClientRect();
  const horizontal=grid.scrollWidth>grid.clientWidth+2||Math.abs((r.top+r.height/2)-(current.top+current.height/2))<Math.min(r.height,current.height)/2;
  const to=list.indexOf(target),axis=horizontal?x:y,mid=horizontal?r.left+r.width/2:r.top+r.height/2;
  if((to>from&&axis>=mid)||(to<from&&axis<=mid))moveTo(drag.card,target);
 };
 const autoScroll=()=>{
  frame=0;if(!drag?.active)return;if(!grid.isConnected){finish();return;}
  const r=grid.getBoundingClientRect();
  const edge=36,dx=grid.scrollWidth>grid.clientWidth+2?(drag.x>r.right-edge?8:drag.x<r.left+edge?-8:0):0;
  const viewport=window.visualViewport;
  const top=viewport?.offsetTop||0,bottom=top+(viewport?.height||innerHeight);
  const dy=dx?0:drag.y>bottom-56?8:drag.y<top+56?-8:0;
  if(dx)grid.scrollLeft+=dx;
  if(dy)window.scrollBy(0,dy);
  if(dx||dy)dropAt(drag.x,drag.y);
  frame=requestAnimationFrame(autoScroll);
 };
 const holdMs=350,slop=9;
 const findCard=target=>{const card=target?.closest?.('.amino-community-card');return card?.parentElement===grid?card:null;};
 const finish=(commit=false)=>{
  if(!drag)return;
  const d=drag;drag=null;clearTimeout(d.timer);cancelAnimationFrame(frame);frame=0;
  d.card.classList.remove('wired-community-dragging');grid.removeAttribute('data-community-drag-active');
  if(d.active){
   if(commit)save();else d.original.forEach(card=>grid.append(card));
   suppressUntil=Date.now()+450;
  }
  if(d.kind==='pointer')try{if(grid.hasPointerCapture(d.id))grid.releasePointerCapture(d.id);}catch{}
 };
 const begin=(card,kind,id,x,y)=>{
  if(!card||drag)return;
  suppressUntil=0;
  const d={card,kind,id,startX:x,startY:y,x,y,active:false,original:cards(),timer:0};
  drag=d;
  d.timer=setTimeout(()=>{
   if(drag!==d||!grid.isConnected||!d.card.isConnected){if(drag===d)finish();return;}
   d.active=true;d.card.classList.add('wired-community-dragging');grid.dataset.communityDragActive='';
   if(kind==='pointer')try{grid.setPointerCapture(id);}catch{}
   frame=requestAnimationFrame(autoScroll);
  },holdMs);
 };
 const track=(kind,id,x,y,event)=>{
  if(!drag||drag.kind!==kind||drag.id!==id)return;
  drag.x=x;drag.y=y;
  if(!drag.active){
   if(Math.hypot(x-drag.startX,y-drag.startY)>slop)finish();
   return;
  }
  if(event.cancelable)event.preventDefault();
  dropAt(x,y);
 };
 cards().forEach(card=>{
  card.dataset.communityReorderCard='';
  const open=card.querySelector('[data-open-community]');if(!open)return;
  open.setAttribute('aria-description','Hold anywhere on this card to reorder, or use arrow keys while focused.');
  open.addEventListener('keydown',e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();const list=cards(),i=list.indexOf(card),j=i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);
   if(list[j]){moveTo(card,list[j]);save();open.focus({preventScroll:true});open.scrollIntoView({block:'nearest',inline:'nearest'});}
  });
 });
 // Use touch events on phones: let the browser scroll normally before the hold,
 // then cancel touchmove only after activation. Changing touch-action during
 // an existing pointer gesture cannot reliably stop native scrolling on iOS.
 grid.addEventListener('touchstart',e=>{
  if(e.touches.length!==1){finish();return;}
  const t=e.changedTouches[0];if(t)begin(findCard(e.target),'touch',t.identifier,t.clientX,t.clientY);
 },{passive:true});
 grid.addEventListener('touchmove',e=>{
  if(drag?.kind!=='touch')return;
  if(e.touches.length!==1){finish();return;}
  const t=Array.from(e.touches).find(t=>t.identifier===drag.id);
  if(t)track('touch',t.identifier,t.clientX,t.clientY,e);
 },{passive:false});
 grid.addEventListener('touchend',e=>{
  if(drag?.kind!=='touch'||!Array.from(e.changedTouches).some(t=>t.identifier===drag.id))return;
  if(drag.active&&e.cancelable)e.preventDefault();
  finish(true);
 },{passive:false});
 grid.addEventListener('touchcancel',()=>{if(drag?.kind==='touch')finish();});
 grid.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'||!e.isPrimary||e.button!==0)return;
  begin(findCard(e.target),'pointer',e.pointerId,e.clientX,e.clientY);
 });
 grid.addEventListener('pointermove',e=>track('pointer',e.pointerId,e.clientX,e.clientY,e),{passive:false});
 grid.addEventListener('pointerleave',e=>{if(drag?.kind==='pointer'&&drag.id===e.pointerId&&!drag.active)finish();});
 grid.addEventListener('pointerup',e=>{if(drag?.kind==='pointer'&&drag.id===e.pointerId)finish(true);});
 grid.addEventListener('pointercancel',e=>{if(drag?.kind==='pointer'&&drag.id===e.pointerId)finish();});
 grid.addEventListener('lostpointercapture',e=>{if(drag?.kind==='pointer'&&drag.id===e.pointerId)finish();});
 grid.addEventListener('scroll',()=>{if(drag&&!drag.active)finish();},{passive:true});
 grid.addEventListener('contextmenu',e=>{if(findCard(e.target))e.preventDefault();});
 grid.addEventListener('dragstart',e=>{if(findCard(e.target))e.preventDefault();});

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
   (canManageFeatured?'<button type="button" class="ghost small" id="manageFeaturedCommunities" aria-label="Manage Featured Communities">Manage</button>':'')+'</div>'+
   (featuredCommunities.length?communityCards(featuredCommunities,true):'')+'</section>':'')+
  (joinedCommunities.length||shortcuts?'<section class="wired-home-shortcuts" id="wiredHomeShortcuts" aria-labelledby="wiredHomeJoinedHeading"><h2 id="wiredHomeJoinedHeading"><button type="button" id="openYourCommunities" style="font:inherit;color:inherit;background:none;border:0;padding:0;box-shadow:none;text-align:left;cursor:pointer">Your Communities ‚Ä∫</button></h2>'+
   (joinedCommunities.length?communityCards(joinedCommunities,true):'')+shortcuts+'</section>':'')+
  '<div class="wired-home-discovery single-column" id="wiredHomeDiscovery">'+
   '<section id="wiredHomeCommunities"><div class="wired-community-section-heading"><h2>Discover Communities</h2>'+
    '<button type="button" class="ghost small" id="homeCreateCommunity" aria-label="Create Community">Create</button></div>'+
    '<div id="wiredHomeCommunityResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllCommunities">View All Communities ‚Üí</button></section>'+
  '<section id="wiredHomeLive" aria-labelledby="wiredHomeLiveHeading"><div class="wired-community-section-heading"><h2 id="wiredHomeLiveHeading">LIVE Now</h2></div><div class="wired-watch-actions"><button type="button" class="primary small" data-live-directory-create>Start a Global LIVE</button><button type="button" class="ghost small" data-live-directory-refresh>Refresh</button></div><div data-live-directory-list aria-live="polite"><p class="hint">Finding live broadcasts‚Ä¶</p></div></section>'+
  '<section id="wiredHomeWatchTogether" aria-labelledby="wiredHomeWatchHeading"><h2 id="wiredHomeWatchHeading">Watch Together</h2><div class="wired-watch-navigation" role="group" aria-label="Watch Together navigation"><button type="button" class="primary small" data-watch-tree="live" aria-pressed="true">Live Now</button><button type="button" class="ghost small" data-watch-tree="schedule" aria-pressed="false">Movie Nights</button><button type="button" class="ghost small" data-watch-tree="theaters" aria-pressed="false">Theaters</button></div>'+
  '<section id="wiredHomeWatchParties"><div class="wired-watch-actions"><button type="button" class="primary small" data-watch-directory-create>Start a Global Watch Party</button><button type="button" class="ghost small" data-watch-directory-refresh>Refresh</button></div><div data-watch-directory-list aria-live="polite"><p class="hint">Finding live parties‚Ä¶</p></div></section>'+
  '<section id="wiredHomeWatchSchedule" hidden><div class="wired-community-section-heading"><h3>Upcoming Movie Nights</h3><button type="button" class="ghost small" data-watch-schedule-refresh>Refresh</button></div><div data-watch-schedule-list aria-live="polite"><p class="hint">Finding upcoming parties‚Ä¶</p></div></section>'+
  '<section id="wiredHomeTheaters" hidden><h3>Browse Theaters</h3><div data-theater-genres></div><div data-theater-rooms hidden><div class="card-actions"><button type="button" class="ghost small" data-theater-back>‚Äπ Categories</button><button type="button" class="primary small" data-theater-create>Start a theater</button></div><h3 data-theater-title></h3><div data-theater-list aria-live="polite"></div></div></section></section>'+
   '<section id="wiredHomeMembers"><div class="wired-community-section-heading"><h2>Discover Members</h2></div>'+
    '<div id="discoverPeopleResults" aria-live="polite"></div>'+
    '<button type="button" class="ghost small wired-home-directory" id="viewAllGlobalMembers">View All Members ‚Üí</button></section></div>';
 $('openWiredHomeSearch').addEventListener('click',openWiredHomeSearch);
 const watchTree=$('wiredHomeWatchTogether');
 const panes={live:$('wiredHomeWatchParties'),schedule:$('wiredHomeWatchSchedule'),theaters:$('wiredHomeTheaters')};
 watchTree.querySelectorAll('[data-watch-tree]').forEach(button=>button.onclick=()=>{for(const [key,pane] of Object.entries(panes))pane.hidden=key!==button.dataset.watchTree;watchTree.querySelectorAll('[data-watch-tree]').forEach(b=>{const active=b===button;b.className=(active?'primary':'ghost')+' small';b.setAttribute('aria-pressed',String(active));});});
 mountHomeLiveDirectory($('wiredHomeLive'),userId);
 mountHomeTheaters(panes.theaters,userId);
 mountHomeWatchDirectory($('wiredHomeWatchParties'),userId);
 mountHomeWatchSchedule($('wiredHomeWatchSchedule'),userId,joinedCommunities);
 const results=homeDiscoveryCommunities(state.communities,'',userId);
 $('wiredHomeCommunityResults').innerHTML=results.length?communityCards(results,true):'<p class="hint">No communities to show yet.</p>';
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
 $('viewAllGlobalMembers').onclick=()=>{
  state.page='global-members';
  try{sessionStorage.setItem('wired:lastPage','global-members');}catch{}
  saveWiredRoute();
  render();
  void loadGlobalMemberDirectory(true);
 };
}
function mountHomeTheaters(panel,userId){
 if(!panel)return;
 const genres={movies:'üé¨ Movies',horror:'üëª Horror',anime:'üå∏ Anime',comedy:'üòÇ Comedy',tv:'üì∫ TV Shows',music:'üéµ Music',anything:'üçø Anything Goes'};
 const menu=panel.querySelector('[data-theater-genres]'),rooms=panel.querySelector('[data-theater-rooms]'),list=panel.querySelector('[data-theater-list]'),title=panel.querySelector('[data-theater-title]');
 const valid=()=>panel.isConnected&&state.page==='home'&&state.user?.id===userId;
 let genre=null,sequence=0,joining=false;
 menu.style.cssText='display:grid;gap:6px';
 for(const [key,label] of Object.entries(genres)){const b=document.createElement('button');b.type='button';b.className='ghost';b.style.textAlign='left';b.textContent=label+' ‚Ä∫';b.onclick=()=>{genre=key;menu.hidden=true;rooms.hidden=false;title.textContent=label;void load();};menu.append(b);}
 panel.querySelector('[data-theater-back]').onclick=()=>{genre=null;sequence++;rooms.hidden=true;menu.hidden=false;};
 async function enter(id,provider){
  if(!valid())return;
  nav('chats',{forceGlobal:true,loadChatInbox:false});await loadThreads();
  if(state.user?.id!==userId||state.page!=='chats'||state.activeThread)return;
  await openThread(id);
  if(state.user?.id===userId&&state.activeThread===id){
   const party=document.querySelector('#wiredWatchParty');
   if(genre==='music')party?.dispatchEvent(new Event('wired-listening-mode'));
   if(provider)party?.dispatchEvent(new CustomEvent('wired-open-live-party',{detail:provider}));
   else if(party){const open=document.querySelector('[data-watch-open]');if(open&&party.querySelector('[data-watch-panel]')?.hidden)open.click();}
  }
 }
 async function load(){
  if(!valid()||!genre)return;const seq=++sequence;list.textContent='Loading theaters‚Ä¶';
  try{
   const {data,error}=await sb.rpc('wired_theater_directory',{p_genre:genre});if(error)throw error;
   if(!valid()||seq!==sequence)return;list.replaceChildren();
   const rows=Array.isArray(data)?data:[];
   if(!rows.length){list.textContent='No theaters yet. Start one and invite the WIRED community!';return;}
   for(const room of rows){
    const card=document.createElement('button');card.type='button';card.className='ghost';card.style.cssText='display:block;width:100%;text-align:left;margin:6px 0';
    const providers=Array.isArray(room.providers)?room.providers:[];
    card.innerHTML='<strong>'+escapeHTML(room.room_name)+'</strong><small style="display:block">'+(providers.length?'‚óè LIVE ¬∑ '+providers.map(p=>p==='youtube'?'YouTube':'Shared browser').join(' / '):'Open theater ¬∑ Start watching together')+'</small>';
    card.onclick=async()=>{if(!valid()||joining)return;joining=true;card.disabled=true;try{const {data:id,error}=await sb.rpc('join_member_chat_room',{p_thread_id:room.thread_id});if(error)throw error;if(valid())await enter(id,providers.length===1?providers[0]:null);}catch(e){toast(errorText(e));}finally{joining=false;card.disabled=false;}};
    list.append(card);
   }
  }catch(e){if(valid()&&seq===sequence){list.textContent='Could not load theaters. ';const retry=document.createElement('button');retry.type='button';retry.className='ghost small';retry.textContent='Retry';retry.onclick=()=>void load();list.append(retry);}}
 }
 panel.querySelector('[data-theater-create]').onclick=()=>{
  if(!valid()||!genre)return;const selected=genre;
  const dialog=openProfileReportDialog('Start a theater','<form><label class="field">Theater name<input name="theaterName" required maxlength="80"></label><p class="hint">This is a public chatroom. Any eligible WIRED member can join.</p><p role="status"></p><button type="submit" class="primary">Create theater</button></form>');
  const form=dialog.querySelector('form'),submit=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
  form.onsubmit=async e=>{e.preventDefault();if(submit.disabled||!valid())return;submit.disabled=true;
   try{const {data:id,error}=await sb.rpc('wired_create_theater',{p_genre:selected,p_name:form.elements.theaterName.value});if(error)throw error;dialog.close();if(valid())await enter(id,null);}
   catch(err){if(dialog.open)status.textContent=errorText(err);else toast(errorText(err));}finally{submit.disabled=false;}
  };
 };
}
function mountHomeWatchSchedule(panel,userId,communities){
 if(!panel)return;
 const list=panel.querySelector('[data-watch-schedule-list]'),refresh=panel.querySelector('[data-watch-schedule-refresh]');
 const valid=()=>panel.isConnected&&state.page==='home'&&state.user?.id===userId;
 const names=new Map(communities.map(c=>[c.id,c.name]));
 let loading=false;
 async function load(){
  if(!valid()||loading)return;
  if(!names.size){list.textContent='Join a community to discover its scheduled movie nights.';return;}
  loading=true;refresh.disabled=true;
  try{
   const {data,error}=await sb.from('community_events').select('id,community_id,title,starts_at').in('community_id',[...names.keys()]).eq('category','watch-party').is('cancelled_at',null).gte('starts_at',new Date().toISOString()).order('starts_at').limit(12);
   if(error)throw error;if(!valid())return;
   const rows=data||[],ids=rows.map(e=>e.id);
   const response=ids.length?await sb.from('community_event_rsvps').select('event_id,status').eq('user_id',userId).in('event_id',ids):{data:[],error:null};
   if(!valid())return;
   const rsvps=new Map((response.data||[]).map(e=>[e.event_id,e.status]));
   list.replaceChildren();
   if(!rows.length){list.textContent='No upcoming movie nights in your communities yet.';return;}
   for(const event of rows){
    const card=document.createElement('article');card.className='card';card.style.cssText='display:grid;gap:5px;padding:10px;margin:6px 0';
    const when=new Date(event.starts_at).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    card.innerHTML='<small class="hint">'+escapeHTML(names.get(event.community_id)||'Community')+' ¬∑ '+escapeHTML(when)+' (local time)</small><strong>'+escapeHTML(event.title)+'</strong>';
    const actions=document.createElement('div');actions.className='card-actions';
    const open=document.createElement('button');open.type='button';open.className='ghost small';open.textContent='Event details';
    open.onclick=async()=>{if(!valid())return;open.disabled=true;try{await openCommunity(event.community_id,'events');if(state.user?.id===userId&&isCommunitySection(event.community_id,'events'))$('communityEventsPanel')?.dispatchEvent(new CustomEvent('wired-reveal-event',{detail:event}));}catch(e){toast(errorText(e));}finally{open.disabled=false;}};
    actions.append(open);
    if(!response.error){
     const going=document.createElement('button');going.type='button';going.className='primary small';
     const paint=()=>{const active=rsvps.get(event.id)==='going';going.textContent=active?'Going ‚úì ¬∑ Withdraw':'RSVP Going';going.setAttribute('aria-pressed',String(active));};
     paint();going.onclick=async()=>{if(!valid()||going.disabled)return;going.disabled=true;
      try{
       const prior=rsvps.get(event.id),base=sb.from('community_event_rsvps');
       const result=prior==='going'?await base.delete().eq('event_id',event.id).eq('user_id',userId).select('event_id'):prior?await base.update({status:'going'}).eq('event_id',event.id).eq('user_id',userId).select('event_id'):await base.insert({event_id:event.id,user_id:userId,status:'going'}).select('event_id');
       if(result.error)throw result.error;if(!result.data?.length)throw new Error('RSVP was not updated.');
       if(!valid())return;if(prior==='going')rsvps.delete(event.id);else rsvps.set(event.id,'going');paint();toast(prior==='going'?'RSVP withdrawn.':'Going confirmed. Reminder 15 minutes before the event.');
      }catch(e){if(valid())toast(errorText(e));}finally{going.disabled=false;}
     };actions.append(going);
    }
    card.append(actions);list.append(card);
   }
  }catch(e){if(valid())list.textContent='Upcoming movie nights unavailable. Tap Refresh to retry.';}
  finally{loading=false;refresh.disabled=false;}
 }
 refresh.onclick=()=>void load();void load();
}
function mountHomeLiveDirectory(panel,userId){
 if(!panel)return;
 const list=panel.querySelector('[data-live-directory-list]'),refresh=panel.querySelector('[data-live-directory-refresh]'),create=panel.querySelector('[data-live-directory-create]');
 const valid=()=>panel.isConnected&&state.page==='home'&&state.user?.id===userId;
 let loading=false,joining=false,lastSignature=null;
 async function enter(id){
  nav('chats',{forceGlobal:true,loadChatInbox:false});
  await loadThreads({throwOnError:true});
  if(state.user?.id!==userId||state.page!=='chats'||state.activeThread)return;
  if(!state.threads.some(t=>String(t.id)===String(id)))throw Error('This chat is no longer available.');
  await openThread(id);
  if(state.user?.id===userId&&String(state.activeThread)===String(id))openWiredGroupMedia(id,{preferPanel:true});
 }
 async function load(){
  if(!valid()||loading||joining||document.hidden)return;
  loading=true;refresh.disabled=true;
  try{
   const {data,error}=await sb.rpc('wired_public_live_directory');
   if(error)throw error;if(!valid())return;
   const rows=Array.isArray(data)?data:[],signature=JSON.stringify(rows);
   if(signature===lastSignature)return;lastSignature=signature;list.replaceChildren();
   if(!rows.length){const empty=document.createElement('p');empty.className='hint';empty.textContent='No public broadcasts live right now.';list.append(empty);return;}
   const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr;gap:8px';
   for(const room of rows){
    const card=document.createElement('button');card.type='button';card.className='ghost';card.style.cssText='text-align:left;display:grid;grid-template-columns:minmax(92px,36%) minmax(0,1fr);align-items:center;gap:10px;padding:8px;min-width:0';
    const art=document.createElement('span');art.setAttribute('aria-hidden','true');art.textContent='‚ñ∂';art.style.cssText='display:grid;place-items:center;aspect-ratio:16/9;background:#101010;color:#ff6375;border:1px solid #756b5d;overflow:hidden;font-size:1.5rem';
    const copy=document.createElement('span');copy.style.cssText='display:grid;gap:4px;min-width:0;overflow-wrap:anywhere';
    const live=document.createElement('small');live.textContent='‚óè LIVE ¬∑ '+(room.mode==='panel'?'Guest panel':'Screen sharing');live.style.color='#ff6375';
    const title=document.createElement('strong');title.textContent=room.room_name||'Live broadcast';
    const viewers=document.createElement('small');viewers.textContent=Math.max(0,Number(room.viewer_count)||0)+' watching ¬∑ Join ‚Ä∫';
    copy.append(live,title,viewers);card.append(art,copy);
    card.onclick=async()=>{
     if(!valid()||joining)return;joining=true;card.disabled=true;
     try{
      const {data:latest,error:checkError}=await sb.rpc('wired_public_live_directory');
      if(checkError)throw checkError;if(!valid())return;
      if(!Array.isArray(latest)||!latest.some(r=>r.thread_id===room.thread_id)){toast('This broadcast is no longer available.');lastSignature=null;return;}
      const {data:id,error:joinError}=await sb.rpc('join_member_chat_room',{p_thread_id:room.thread_id});
      if(joinError)throw joinError;if(!valid())return;
      await enter(id);
     }catch(e){if(state.user?.id===userId)toast(errorText(e));}
     finally{joining=false;card.disabled=false;if(valid())void load();}
    };grid.append(card);
   }list.append(grid);
  }catch(e){if(valid()){lastSignature=null;list.textContent='Live broadcasts unavailable. Tap Refresh to retry.';}}
  finally{loading=false;refresh.disabled=false;}
 }
 create.onclick=()=>{
  if(!valid()||joining)return;
  if(document.querySelector('dialog[data-group-media-room]')||wiredCallDialog?.open){toast('End your current live room or call before starting another.');return;}
  const dialog=openProfileReportDialog('Start a Global LIVE','<form><label class="field">Broadcast name<input name="liveName" required maxlength="80" placeholder="Name your broadcast"></label><p class="hint">Eligible WIRED members can discover and join this public chat. You choose when to join with video or audio only. Camera and microphone are never activated automatically.</p><p role="status"></p><button type="submit" class="primary">Create LIVE</button></form>');
  const form=dialog.querySelector('form'),submit=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
  form.onsubmit=async event=>{
   event.preventDefault();if(!valid()||joining||submit.disabled)return;
   const name=form.elements.liveName.value.trim();if(!name){status.textContent='Enter a broadcast name.';return;}
   joining=true;submit.disabled=true;status.textContent='Creating broadcast room‚Ä¶';
   try{
    const {data:id,error}=await sb.rpc('create_member_chat_room',{p_scope:null,p_name:name});
    if(error)throw error;dialog.close();if(!valid())return;
    await enter(id);
   }catch(e){if(dialog.open)status.textContent=errorText(e);else if(state.user?.id===userId)toast(errorText(e));}
   finally{joining=false;submit.disabled=false;}
  };
 };
 refresh.onclick=()=>void load();
 const timer=setInterval(()=>{if(!valid()){clearInterval(timer);return;}void load();},15000);
 void load();
}
function mountHomeWatchDirectory(panel,userId){
 if(!panel)return;
 const list=panel.querySelector('[data-watch-directory-list]'),refresh=panel.querySelector('[data-watch-directory-refresh]');
 const valid=()=>panel.isConnected&&state.page==='home'&&state.user?.id===userId;
 let loading=false,joining=false,lastSignature='';
 async function load(){
  if(!valid()||loading||joining||document.hidden)return;
  loading=true;refresh.disabled=true;
  try{
   const {data,error}=await sb.rpc('wired_public_watch_directory');
   if(error)throw error;if(!valid())return;
   const rows=Array.isArray(data)?data:[];
   const signature=JSON.stringify(rows);
   if(signature===lastSignature)return;lastSignature=signature;list.replaceChildren();
   if(!rows.length){list.innerHTML='<p class="hint">No public parties live right now.</p>';return;}
   const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:1fr;gap:8px';
   for(const room of rows){
    const card=document.createElement('button');card.type='button';card.className='ghost';card.style.cssText='text-align:left;display:grid;gap:5px;padding:10px;min-width:0';
    const youtube=room.provider==='youtube',videoId=youtube&&/^[A-Za-z0-9_-]{11}$/.test(room.video_id||'')?room.video_id:null;
    const count=Math.max(0,Number(room.viewer_count)||0),mediaTitle=room.media_title||(youtube?'YouTube video':'Watching together');
    card.style.cssText='text-align:left;display:grid;grid-template-columns:minmax(92px,36%) minmax(0,1fr);align-items:center;gap:10px;padding:8px;min-width:0';
    const art=document.createElement('span');art.style.cssText='display:grid;place-items:center;aspect-ratio:16/9;background:#101010;color:#e6dcc9;border:1px solid #756b5d;overflow:hidden;font-size:1.5rem';
    art.textContent=youtube?'‚ñ∂':'üé¨';art.setAttribute('aria-hidden','true');
    const cover=videoId?'https://i.ytimg.com/vi/'+videoId+'/mqdefault.jpg':!youtube&&typeof room.cover_image==='string'&&room.cover_image.length<=65536&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(room.cover_image)?room.cover_image:null;
    if(cover){const img=document.createElement('img');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.style.cssText='width:100%;height:100%;object-fit:cover;min-width:0;min-height:0';img.onerror=()=>{art.textContent=youtube?'‚ñ∂':'üé¨';};img.src=cover;art.replaceChildren(img);}
    const copy=document.createElement('span');copy.style.cssText='display:grid;gap:4px;min-width:0;overflow-wrap:anywhere';
    copy.innerHTML='<small style="color:#f1dfc9">‚óè LIVE ¬∑ '+(youtube?'YouTube':'Hyperbeam')+(youtube&&room.playing===false?' ¬∑ Paused':'')+'</small><strong>'+escapeHTML(mediaTitle)+'</strong><small>'+escapeHTML(room.room_name)+'</small><small>'+count+' watching ¬∑ Join ‚Ä∫</small>';
    card.append(art,copy);
    card.onclick=async()=>{
     if(!valid()||joining)return;joining=true;card.disabled=true;
     try{
      const {data:id,error:joinError}=await sb.rpc('join_member_chat_room',{p_thread_id:room.thread_id});
      if(joinError)throw joinError;if(!valid())return;
      nav('chats',{forceGlobal:true,loadChatInbox:false});await loadThreads();
      if(state.user?.id!==userId||state.page!=='chats'||state.activeThread)return;
      await openThread(id);
      if(state.user?.id===userId&&state.activeThread===id)document.querySelector('#wiredWatchParty')?.dispatchEvent(new CustomEvent('wired-open-live-party',{detail:room.provider}));
     }catch(e){if(state.user?.id===userId)toast(errorText(e));}
     finally{joining=false;card.disabled=false;}
    };grid.append(card);
   }list.append(grid);
  }catch(e){if(valid()){lastSignature='';list.innerHTML='<p class="hint">Live parties unavailable. Tap Refresh to retry.</p>';}}
  finally{loading=false;refresh.disabled=false;}
 }
 panel.querySelector('[data-watch-directory-create]').onclick=()=>{
  if(!valid()||joining)return;
  const dialog=openProfileReportDialog('Start a Global Watch Party','<form><label class="field">Party name<input name="partyName" required maxlength="80" placeholder="Name your watch party"></label><p class="hint">Any eligible WIRED member can join your public party. Choose YouTube or Hyperbeam once your room opens.</p><p role="status"></p><button type="submit" class="primary">Create Watch Party</button></form>');
  const form=dialog.querySelector('form'),submit=form.querySelector('[type="submit"]'),status=form.querySelector('[role="status"]');
  form.onsubmit=async event=>{
   event.preventDefault();
   if(!valid()||joining||submit.disabled)return;
   const name=form.elements.partyName.value.trim();
   if(!name){status.textContent='Enter a party name.';return;}
   joining=true;submit.disabled=true;status.textContent='Creating watch party‚Ä¶';
   try{
    const {data:id,error}=await sb.rpc('create_member_chat_room',{p_scope:null,p_name:name});
    if(error)throw error;
    dialog.close();
    if(!valid())return;
    nav('chats',{forceGlobal:true,loadChatInbox:false});await loadThreads();
    if(state.user?.id!==userId||state.page!=='chats'||state.activeThread)return;
    await openThread(id);
    if(state.user?.id===userId&&state.activeThread===id){
     const party=document.querySelector('#wiredWatchParty');
     if(party?.querySelector('[data-watch-panel]')?.hidden)document.querySelector('[data-watch-open]')?.click();
    }
   }catch(e){if(dialog.open)status.textContent=errorText(e);else if(state.user?.id===userId)toast(errorText(e));}
   finally{joining=false;submit.disabled=false;}
  };
 };
 refresh.onclick=()=>void load();
 const timer=setInterval(()=>{if(!valid()){clearInterval(timer);return;}void load();},15000);
 void load();
}
function openHomeCommunity(event){
 if(event.defaultPrevented)return;
 const target=event.target;
 const button=target.closest('[data-open-community]')||
  (!target.closest('button,a,input,select,textarea,[role="button"]')?target.closest('.amino-community-card')?.querySelector('[data-open-community]'):null);
 if(!button||!button.isConnected)return;
 event.preventDefault();
 void openCommunity(button.dataset.openCommunity,'overview');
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
async function equipOwnedThemeSet(id,button){
 const userId=state.user?.id;
 const set=wiredThemeSets().find(x=>x.id===id&&x.owned);
 if(!userId||!set)return toast('Own all five pieces before equipping this set.');
 const key=userId+':equipThemeSet';
 if(wiredPendingTransactions.has(key))return;
 wiredPendingTransactions.add(key);
 button.disabled=true;button.textContent='Equipping‚Ä¶';
 try{
  const {data,error}=await sb.rpc('equip_my_profile_theme_set',{p_family:set.family});
  if(error)throw error;
  if(state.user?.id!==userId)return;
  if(!data||!data.username)throw new Error('Theme set update not confirmed.');
  if(!state.profile)state.profile={};
  for(const slot of ['frame','nameplate','theme','banner','background','chat_bubble'])state.profile['equipped_'+slot+'_item_id']=data[slot]||null;
  toast(set.name+' equipped.');
 }catch(error){
  if(state.user?.id===userId)toast(errorText(error));
 }finally{
  wiredPendingTransactions.delete(key);
  if(state.user?.id===userId&&state.page==='store')renderGlobalStore();
 }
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
function wiredThemeSets(){
 const owned=new Set((state.globalStorePurchases||[]).map(p=>String(p.item_id)));
 const items=(state.globalStoreItems||[]).filter(i=>String(i.category||'').toLowerCase()==='profile cosmetics'&&i.active!==false&&!i.retired);
 const bySku=new Map(items.map(i=>[i.sku,i]));
 const suffixes=['profile-frame','nameplate','profile-banner','profile-background','chat-bubble'];
 return items.filter(i=>/^[a-z0-9]+(?:-[a-z0-9]+)*-profile-frame$/.test(i.sku||'')).flatMap(frame=>{
  const family=frame.sku.slice(0,-'-profile-frame'.length),pieces=suffixes.map(suffix=>bySku.get(family+'-'+suffix));
  if(pieces.some(p=>!p))return [];
  if(family.startsWith('wired-staff')&&pieces.some(p=>!owned.has(String(p.id))))return [];
  const missing=pieces.filter(p=>!owned.has(String(p.id))),price=missing.reduce((n,p)=>n+Math.max(1,Math.floor(Number(p.price_points)*8/10)),0);
  const full=pieces.reduce((n,p)=>n+Number(p.price_points),0),fullDiscount=pieces.reduce((n,p)=>n+Math.max(1,Math.floor(Number(p.price_points)*8/10)),0);
  return [{id:'theme-set:'+family,sku:family+'-theme-set',family,name:frame.name.replace(/\s+(?:profile\s+)?frame$/i,'')+' Theme Set',category:'Theme Sets',description:'Frame, nameplate, banner, background and chat bubble. Save 20% on the pieces you need. '+(5-missing.length)+'/5 owned.',price_points:price,full_price:full,full_discount:fullDiscount,pieces,theme_set:true,owned:missing.length===0}];
 });
}
async function purchaseGlobalStoreItem(id){
 return wiredRunTransaction('purchaseGlobalStoreItem',()=>wiredTransaction_purchaseGlobalStoreItem(id));
}
async function wiredTransaction_purchaseGlobalStoreItem(id){
 const userId=state.user?.id;
 try{
  if(String(id).startsWith('theme-set:')){
   const set=wiredThemeSets().find(x=>x.id===id);
   if(!set||set.owned)throw new Error('This theme set is unavailable or already owned.');
   if(!await wiredDialog('Complete '+set.name+' for '+set.price_points.toLocaleString()+' WIRED points? Only missing pieces will be purchased.'))return;
   if(state.user?.id!==userId)return;
   await wiredPurchaseOnce('theme_set',{family:set.family,max_price:set.price_points});
   await refreshAfterStoreTransaction(userId,'Theme Set purchase complete. Your cosmetics are in My inventory.',[loadGlobalStore]);
   return;
  }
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
 const match=/^(emo-kitty|glitched|thorn-garden|citrus|red-tech|neon-punk|crimson-bloom|neon-splatter|watermelon|black-serpent|boneyard|electric-aura|tech-fox|wired-staff-livewire|wired-staff-anarchy|wired-staff)-profile-(banner|background)$/.exec(sku||'');
 return match?.[2]===slot?match[1]:'';
}
// All five PNGs must be present before replacing the existing staff art.
const wiredStaffRasterFiles=Object.freeze({frame:'01-profile-frame.png',banner:'02-profile-banner.png',nameplate:'03-nameplate.png',background:'04-profile-background.png','chat-bubble':'05-chat-bubble.png'});
const wiredStaffRasterDir='assets/profile/wired-staff/';
function wiredAnarchyStaffArtwork(slot){
 if(slot==='background')return wiredStaffRasterDir+'anarchy-background-v3.svg?v=3';
 const fallback={frame:3,banner:4,nameplate:3,background:2,'chat-bubble':3};
 return wiredStaffRasterDir+(document.documentElement.classList.contains('wired-staff-raster-ready')&&wiredStaffRasterFiles[slot]?wiredStaffRasterFiles[slot]+'?v=total-anarchy-1':'anarchy-'+slot+'.svg?v='+fallback[slot]);
}
async function checkWiredStaffRasterArtwork(){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),3500);
 try{
  const results=await Promise.all(Object.values(wiredStaffRasterFiles).map(async file=>{
   const response=await fetch(wiredStaffRasterDir+file+'?v=total-anarchy-1',{method:'HEAD',cache:'no-cache',signal:controller.signal});
   return response.ok&&/^image\/png(?:;|$)/i.test(response.headers.get('content-type')||'');
  }));
  document.documentElement.classList.toggle('wired-staff-raster-ready',results.every(Boolean));
 }catch(error){document.documentElement.classList.remove('wired-staff-raster-ready');}
 finally{clearTimeout(timer);}
}
function profileArtworkUrl(item,slot){
 const family=profileArtworkFamily(item,slot);
 return family==='wired-staff-anarchy'?wiredAnarchyStaffArtwork(slot):family?'assets/profile/'+family+'/'+(family==='wired-staff'&&slot==='banner'?'banner-fit.svg?v=2':slot+'.webp')+(family==='neon-splatter'&&slot==='background'?'?v=hd-2':''):'';
}
function profileBackgroundClass(item){
 const family=profileArtworkFamily(item,'background');
 return family?family+'-profile-background':'';
}
function profileCosmeticFitsSlot(item,slot){
 return !!item&&new RegExp(slot.replace("_","[- ]"),'i').test((item.sku||'')+' '+(item.name||''));
}
function storeCosmeticType(item){
 const staff=/^wired-staff-(anarchy-|livewire-)?(profile-frame|nameplate|profile-banner|profile-background|chat-bubble)$/.exec(String(item?.sku||''));
 if(staff)return 'wired-staff'+(staff[1]?'-'+staff[1].slice(0,-1):'')+'-'+staff[2].replace(/^profile-/,'');
 const key=String([item?.sku,item?.name].filter(Boolean).join(' ')).toLowerCase();
 const families=[
 ['wired-staff-anarchy',/wired[ -]staff[ -]anarchy|anarchy[ -]staff/],['wired-staff',/wired[ -]staff/],['tech-fox',/tech[ -]fox/],['electric-aura',/electric[ -]aura/],['boneyard',/boneyard|aged[ -]bone/],['green-iguana',/green[ -]iguana/],['pink-pig',/pink[ -]pig/],['black-serpent',/black[ -]serpent/],['watermelon',/\bwatermelon\b/],['neon-splatter',/neon[ -]splatter/],['crimson-bloom',/crimson[ -]bloom/],['neon-punk',/neon[ -]punk/],['fluffy-dog',/fluffy[ -]dog/],['red-tech',/red[ -]tech/],['citrus',/\bcitrus\b/],['emo-kitty',/emo[ -]kitty/],['glitched',/\bglitched\b/],['thorn-garden',/thorn[ -]garden/],['black-rose',/black[ -]?rose/],['orange',/orange[ -]?fruit/],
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
 if(!item||item.theme_set)return storeItemArtRaw(item);
 const type=storeCosmeticType(item);
 if(!/-frame$|^frame$/.test(type))return storeItemArtRaw(item);
 // Resolve legacy illustrated frames directly instead of invoking the old CSS artwork renderer.
 const legacy=/^(emo-kitty|glitched|thorn-garden)-frame$/.exec(type);
 const frame=legacy?'<img class="store-cosmetic-image" src="assets/profile/'+legacy[1]+'/frame.webp" alt="" loading="lazy">':storeItemArtRaw(item);
 return '<span class="store-frame-preview" aria-label="'+escapeHTML(item.name||'Profile frame')+'">'+frame+'</span>';
}
function storeItemArtRaw(item){
 if(item?.theme_set)return '<div class="wired-theme-set-art" aria-label="Five matching cosmetic previews">'+item.pieces.map((piece,i)=>'<div class="wired-theme-set-piece piece-'+i+'">'+storeItemArt(piece)+'</div>').join('')+'</div>';
 const bubble=chatBubbleStyles.find(style=>style.sku===item?.sku);
 if(bubble)return '<span class="wired-bubble-sample profile-chat-text '+bubble.family+'-chat-text">Hi!</span>';
 // Staff artwork is keyed by exact SKU, never by a shared family prefix.
 const staffMatch=/^wired-staff-(anarchy-|livewire-)?(profile-frame|nameplate|profile-banner|profile-background|chat-bubble)$/.exec(String(item?.sku||''));
 if(staffMatch){
  const anarchy=staffMatch[1]==='anarchy-',livewire=staffMatch[1]==='livewire-',slot=staffMatch[2].replace(/^profile-/,'');
  const original={frame:'frame-fit.svg?v=2',nameplate:'nameplate-fit.svg?v=2',banner:'banner-fit.svg?v=2',background:'background.webp', 'chat-bubble':'chat-bubble-fit.svg'};
  const src=livewire?'assets/profile/wired-staff-livewire/'+slot+'.webp':anarchy?wiredAnarchyStaffArtwork(slot):wiredStaffRasterDir+original[slot];
  const family=livewire?'wired-staff-livewire':anarchy?'wired-staff-anarchy':'wired-staff';
  if(slot==='nameplate')return '<span class="wired-nameplate-sample wired-nameplate-'+family+'"><img src="'+src+'" alt="" loading="lazy"><span>Username</span></span>';
  return '<img class="store-cosmetic-image'+(slot==='chat-bubble'?' store-cosmetic-bubble':'')+'" src="'+src+'" alt="" loading="lazy">';
 }

 const type=storeCosmeticType(item);
 const illustratedNameplate=/^(thorn-garden|glitched|emo-kitty|citrus|red-tech|neon-punk|crimson-bloom|neon-splatter|watermelon|black-serpent|boneyard|electric-aura|tech-fox|wired-staff-livewire|wired-staff-anarchy|wired-staff)-nameplate$/.exec(type);
 if(illustratedNameplate){
  const family=illustratedNameplate[1];
  return '<span class="wired-nameplate-sample wired-nameplate-'+family+'"><img src="assets/profile/'+family+'/'+(family==='black-serpent'?'nameplate-fixed.svg':family==='wired-staff'?'nameplate-fit.svg?v=2':'nameplate.webp')+'" alt="" loading="lazy"><span>Username</span></span>';
 }
 const banner=profileArtworkUrl(item,'banner');
 if(type==='green-iguana-frame'||type==='pink-pig-frame')return '<img class="store-cosmetic-image" src="assets/profile/'+type.replace(/-frame$/,'')+'/frame.webp" alt="" loading="lazy">';
 if(type==='black-serpent-frame')return '<img class="store-cosmetic-image" src="assets/profile/black-serpent/frame.webp" alt="" loading="lazy">';
 if(type==='wired-staff-anarchy-frame')return '<img class="store-cosmetic-image" src="'+wiredAnarchyStaffArtwork('frame')+'" alt="" loading="lazy">';
 if(type==='wired-staff-frame')return '<img class="store-cosmetic-image" src="assets/profile/wired-staff/frame-fit.svg?v=2" alt="" loading="lazy">';
 if(type==='tech-fox-frame')return '<img class="store-cosmetic-image" src="assets/profile/tech-fox/frame.webp" alt="" loading="lazy">';
 if(type==='electric-aura-frame')return '<img class="store-cosmetic-image" src="assets/profile/electric-aura/frame.webp" alt="" loading="lazy">';
 if(type==='boneyard-frame')return '<img class="store-cosmetic-image" src="assets/profile/boneyard/frame.webp" alt="" loading="lazy">';
 if(type==='watermelon-frame')return '<img class="store-cosmetic-image" src="assets/profile/watermelon/frame.webp" alt="" loading="lazy">';
 if(type==='neon-splatter-frame')return '<img class="store-cosmetic-image" src="assets/profile/neon-splatter/frame.webp" alt="" loading="lazy">';
 if(type==='crimson-bloom-frame')return '<img class="store-cosmetic-image" src="assets/profile/crimson-bloom/frame.webp" alt="" loading="lazy">';
 if(type==='neon-punk-frame')return '<img class="store-cosmetic-image" src="assets/profile/neon-punk/frame.webp" alt="" loading="lazy">';
 if(type==='fluffy-dog-frame')return '<img class="store-cosmetic-image" src="assets/profile/fluffy-dog/frame.webp" alt="" loading="lazy">';
 if(type==='red-tech-frame')return '<img class="store-cosmetic-image" src="assets/profile/red-tech/frame.webp" alt="" loading="lazy">';
 const citrus=type==='citrus-frame'||type==='citrus-nameplate';
 if(citrus)return '<img class="store-cosmetic-image" src="assets/profile/citrus/'+type.slice('citrus-'.length)+'.webp'+(type==='citrus-frame'?'?v=slim-1':'')+'" alt="" loading="lazy">';
 const artwork=banner||profileArtworkUrl(item,'background');
 if(artwork)return '<img class="store-cosmetic-image '+(banner?'store-cosmetic-banner':'store-cosmetic-background')+'" src="'+artwork+'" alt="" loading="lazy">';
 const kind=/frame$/.test(type)?'frame':/nameplate$/.test(type)?'nameplate':/theme$|orange-fruit$/.test(type)?'theme':/hoodie$|apparel$/.test(type)?'apparel':'generic';
 const known=['fluffy-dog-frame','citrus-frame','citrus-nameplate','emo-kitty-frame','emo-kitty-nameplate','emo-kitty-theme','glitched-frame','glitched-nameplate','glitched-theme','thorn-garden-frame','thorn-garden-nameplate','thorn-garden-theme','black-rose-frame','black-rose-nameplate','black-rose-theme','orange-frame','orange-nameplate','orange-fruit','frostbound-frame','frostbound-nameplate','frostbound-theme','inferno-frame','inferno-nameplate','inferno-theme','moonlit-frame','shinobi-frame','shinobi-nameplate','shadow-ninja-theme','kitsune-hoodie'].includes(type);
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
 if(kind==='frame'&&(type==='green-iguana-frame'||type==='pink-pig-frame'))return type;
 if(type==='fluffy-dog-frame'&&kind==='frame')return type;
 if(type==='wired-staff-livewire-'+kind||type==='wired-staff-anarchy-'+kind||type==='wired-staff-'+kind||type==='tech-fox-'+kind||type==='electric-aura-'+kind||type==='boneyard-'+kind||type==='black-serpent-'+kind||type==='watermelon-'+kind||type==='neon-splatter-'+kind||type==='crimson-bloom-'+kind||type==='neon-punk-'+kind||type==='red-tech-'+kind||type==='citrus-'+kind||type==='thorn-garden-'+kind||type==='glitched-'+kind||type==='emo-kitty-'+kind)return type;
 if(type==='black-rose-'+kind)return 'black-rose-'+kind;
 if((kind==='theme'&&type==='orange-fruit')||type==='orange-'+kind)return 'orange-fruit-'+kind;
 return '';
}
function profileAvatarFrameClass(itemId){
 if(!itemId)return '';
 const frame=equippedCosmeticClass(itemId,'frame');
 if(frame==='fluffy-dog-frame')return frame;
 if(frame==='wired-staff-livewire-frame'||frame==='wired-staff-anarchy-frame'||frame==='wired-staff-frame'||frame==='tech-fox-frame'||frame==='electric-aura-frame'||frame==='boneyard-frame'||frame==='green-iguana-frame'||frame==='pink-pig-frame'||frame==='black-serpent-frame'||frame==='watermelon-frame'||frame==='neon-splatter-frame'||frame==='crimson-bloom-frame'||frame==='neon-punk-frame'||frame==='red-tech-frame'||frame==='citrus-frame'||frame==='thorn-garden-frame'||frame==='glitched-frame'||frame==='emo-kitty-frame')return frame;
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
function bindProfilePhotoViewer(root,{userId,communityId=null,editable=false}={}){
 const portrait=root?.querySelector('.profile-person .profile-portrait');
 if(!portrait||(!editable&&!portrait.querySelector('img.profile-portrait-photo')))return;
 portrait.setAttribute('role','button');
 portrait.setAttribute('tabindex','0');
 portrait.setAttribute('aria-label',editable?'View or change profile image':'View full profile image');
 portrait.style.cursor='pointer';
 const open=()=>{
  if(document.querySelector('dialog[data-profile-photo-viewer][open]'))return;
  const canEdit=editable&&!!userId&&state.user?.id===userId;
  const currentUrl=portrait.querySelector('img.profile-portrait-photo')?.getAttribute('src')||'';
  if(!currentUrl&&!canEdit)return;
  const dialog=openProfileReportDialog('Profile Image',
   '<div data-photo-display style="display:grid;place-items:center;min-height:72px"><img alt="Full profile image" style="display:block;width:auto;height:auto;max-width:100%;max-height:58vh;object-fit:contain;border-radius:0" hidden><p class="hint" data-photo-empty>No profile image uploaded.</p></div>'+
   (canEdit?'<details data-photo-edit><summary class="ghost" style="cursor:pointer">Upload New Profile Image</summary><div data-photo-editor><p role="status">Loading upload options‚Ä¶</p></div></details>':''));
  dialog.dataset.profilePhotoViewer='';
  dialog.style.width='min(92vw, 760px)';
  dialog.style.maxHeight='90dvh';
  dialog.style.overflowY='auto';
  const image=dialog.querySelector('[data-photo-display] img'),empty=dialog.querySelector('[data-photo-empty]');
  const display=url=>{image.hidden=!url;image.style.display=url?'block':'none';empty.hidden=!!url;if(url)image.src=url;else image.removeAttribute('src');};
  display(currentUrl);
  if(!canEdit)return;
  const editor=dialog.querySelector('[data-photo-editor]');
  const load=async()=>{
   try{
    let query=sb.from(communityId?'community_profiles':'profiles').select('avatar_url');
    query=communityId?query.eq('community_id',communityId).eq('user_id',userId):query.eq('id',userId);
    const {data,error}=await query.maybeSingle();
    if(error)throw error;
    if(!dialog.open||state.user?.id!==userId)return;
    mountAestheticAvatarEditor(editor,userId,communityId,data?.avatar_url||null,url=>{
     if(state.user?.id!==userId)return;
     if(!communityId&&state.profile)state.profile.avatar_url=url;
     if(dialog.open)display(url);
     if(portrait.isConnected){
      const photo=portrait.querySelector('.profile-portrait-photo');
      if(photo?.tagName==='IMG')photo.src=url;
      else if(photo){const img=document.createElement('img');img.className='profile-portrait-photo';img.alt='Profile photo';img.src=url;photo.replaceWith(img);}
     }
     toast('Profile image saved.');
    });
   }catch(error){if(dialog.open)editor.textContent=errorText(error);}
  };
  dialog.querySelector('[data-photo-edit]').addEventListener('toggle',event=>{
   if(event.currentTarget.open&&!editor.dataset.loaded){editor.dataset.loaded='true';void load();}
  });
 };
 portrait.addEventListener('click',event=>{event.stopPropagation();open();});
 portrait.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();open();}});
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
function mountGiftRecipientPicker(view){
 const select=view.querySelector('#giftFriendRecipient');
 if(!select)return;
 const members=new Map(wiredGiftFriends.map(member=>[String(member.id),member]));
 if(wiredGiftTarget&&!members.has(String(wiredGiftTarget.id)))members.set(String(wiredGiftTarget.id),wiredGiftTarget);
 const picker=document.createElement('details');
 picker.className='wired-gift-recipient-picker';
 picker.innerHTML='<summary aria-label="Choose a gift recipient"><span data-recipient-selected></span><span aria-hidden="true">‚åÑ</span></summary><div class="wired-gift-recipient-panel"><input type="search" placeholder="Search members‚Ä¶" aria-label="Search gift recipients"><div data-recipient-results role="group" aria-label="Gift recipients"></div></div>';
 const style=document.createElement('style');
 style.textContent=`
 .wired-gift-recipient-picker{min-width:0;width:100%}
 .wired-gift-recipient-picker>summary{display:flex!important;align-items:center;justify-content:space-between;gap:8px;min-height:48px;padding:9px 12px;border:1px solid var(--section-neon,#ff408f);border-radius:10px;background:#09090b;cursor:pointer;list-style:none}
 .wired-gift-recipient-picker>summary::-webkit-details-marker{display:none}
 .wired-gift-recipient-panel{padding:8px;border:1px solid #454550;border-radius:10px;background:#121216;margin-top:4px}
 .wired-gift-recipient-panel>input{width:100%;font-size:16px;margin:0 0 8px}
 .wired-gift-recipient-picker [data-recipient-results]{display:grid;gap:4px;max-height:min(42dvh,320px);overflow:auto;overscroll-behavior:contain}
 .wired-gift-recipient-picker [data-recipient-results]>button{display:flex!important;align-items:center;gap:10px;text-align:left;min-height:48px;width:100%;padding:6px 9px;border:1px solid #454550;background:#09090b;border-radius:8px;color:var(--text,#f7f7f8)}
 .wired-gift-recipient-picker [data-recipient-results]>button[aria-pressed="true"]{border-color:var(--section-neon,#ff408f)!important}
 .wired-gift-recipient-picker :is([data-recipient-selected],.gift-recipient-identity){display:flex;align-items:center;gap:10px;min-width:0;overflow-wrap:anywhere}
 .wired-gift-recipient-picker .gift-recipient-avatar{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;overflow:hidden;border-radius:50%;background:#25252c;color:#fff;font-weight:700;border:1px solid #454550}
 .wired-gift-recipient-picker .gift-recipient-avatar img{width:100%;height:100%;object-fit:cover;border-radius:50%}
 `;
 picker.append(style);
 const selected=picker.querySelector('[data-recipient-selected]'),results=picker.querySelector('[data-recipient-results]'),search=picker.querySelector('input');
 function identity(member){
  const row=document.createElement('span');row.className='gift-recipient-identity';
  const label=member?.username||'WIRED member';
  const avatar=document.createElement('span');avatar.className='gift-recipient-avatar';avatar.setAttribute('aria-hidden','true');
  const fallback=()=>{avatar.textContent=Array.from(label)[0]?.toUpperCase()||'W';};
  if(member?.avatar_url){const img=document.createElement('img');img.alt='';img.loading='lazy';img.onerror=fallback;img.src=member.avatar_url;avatar.append(img);}else fallback();
  const name=document.createElement('span');name.textContent=label;row.append(avatar,name);return row;
 }
 function paintSelected(){
  const member=members.get(select.value);
  selected.replaceChildren(member?identity(member):document.createTextNode('Choose a recipient'));
 }
 function choose(id){
  select.value=id;select.dispatchEvent(new Event('change',{bubbles:true}));picker.open=false;picker.querySelector('summary').focus({preventScroll:true});
 }
 function draw(){
  const query=search.value.trim().toLowerCase();
  results.replaceChildren();
  if(!query){const clear=document.createElement('button');clear.type='button';clear.textContent='Choose a recipient';clear.setAttribute('aria-pressed',String(!select.value));clear.onclick=()=>choose('');results.append(clear);}
  let count=0;
  for(const [id,member] of members){
   if(!String(member.username||'').toLowerCase().includes(query))continue;
   const button=document.createElement('button');button.type='button';button.setAttribute('aria-pressed',String(id===select.value));button.append(identity(member));button.onclick=()=>choose(id);results.append(button);count++;
  }
  if(!count){const empty=document.createElement('p');empty.className='hint';empty.textContent='No matching members.';results.append(empty);}
 }
 search.addEventListener('input',draw);
 picker.addEventListener('toggle',()=>{if(picker.open){search.value='';draw();}});
 picker.addEventListener('keydown',event=>{if(event.key==='Escape'&&picker.open){event.stopPropagation();picker.open=false;picker.querySelector('summary').focus();}});
 select.addEventListener('change',()=>{paintSelected();if(picker.open)draw();});
 select.after(picker);select.hidden=true;select.style.setProperty('display','none','important');paintSelected();draw();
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
function cosmeticPreviewSlot(item){
 const key=String(item?.sku||'').toLowerCase();
 if(/chat[-_]bubble$/.test(key))return 'chat_bubble';
 for(const slot of ['frame','nameplate','banner','background','theme'])if(key.endsWith('-'+slot))return slot;
 return ['chat_bubble','frame','nameplate','banner','background','theme'].find(slot=>profileCosmeticFitsSlot(item,slot));
}
function cosmeticChatSample(itemId){
 const family=chatBubbleStyles.find(style=>String(style.id)===String(itemId))?.family;
 if(!family)return '';
 const bubble=text=>'<div class="profile-chat-text '+family+'-chat-text"><p>'+escapeHTML(text)+'</p></div>';
 return '<section class="profile-about" aria-label="Chat bubble preview"><h3>Chat Bubble Preview</h3><p class="hint">Sample messages ¬∑ not sent</p>'+bubble('Hey! What are you up to?')+'<div class="card" style="margin-top:8px"><small class="hint">Replying to: Hey! What are you up to?</small>'+bubble('Just trying out my new aesthetic!')+'</div></section>';
}
function openStoreCosmeticPreview(item){
 if(!item||!state.user||!state.profile)return;
 const pieces=item.theme_set?item.pieces:[item];
 const overrides={};
 for(const piece of pieces){
  const slot=cosmeticPreviewSlot(piece);
  if(!slot||!piece.id)continue;
  overrides['equipped_'+slot+'_item_id']=piece.id;
  if(!state.globalStoreItems.some(entry=>String(entry.id)===String(piece.id)))state.globalStoreItems.push(piece);
 }
 if(Object.keys(overrides).length){
  if(item.theme_set)overrides.equipped_theme_item_id=null;
  openGlobalProfilePreview({...overrides,cosmeticPreviewName:item.name});
 }else{
  openProfileReportDialog('Preview ¬∑ '+(item.name||'Cosmetic'),'<p class="hint">Artwork preview ¬∑ no changes saved</p><div class="store-item-art">'+storeItemArt(item)+'</div><p>'+escapeHTML(item.description||'')+'</p>');
 }
}
let wiredShopKind='all',wiredShopMode='browse',wiredShopSearch='',wiredShopOwnedFilter='all';
function renderGlobalStore(){
 const v=$('view');
 if(!state.user){v.innerHTML='<div class="section-head"><h2>Global Store</h2></div><div class="card"><p>Log in to browse the WIRED-wide store and use your points.</p><button class="primary" id="storeLoginBtn">Log in</button></div>';v.querySelector('#storeLoginBtn')?.addEventListener('click',openAuth);return;}
 const showProfile=wiredStoreSection==='profile';
 const cosmeticKinds=[['all','All'],['theme-set','Theme Sets'],['frame','Profile Frames'],['chat-bubble','Chat Bubbles'],['nameplate','Nameplates'],['banner','Banners'],['background','Backgrounds'],['other','Other']];
 const cosmeticKind=item=>{
  if(item?.theme_set)return 'theme-set';
  const key=String((item?.sku||'')+' '+(item?.name||'')+' '+(item?.category||'')).toLowerCase();
  if(/chat[-_ ]?bubble/.test(key))return 'chat-bubble';
  for(const kind of ['frame','nameplate','banner','background','theme'])if(key.includes(kind))return kind;
  return 'other';
 };
 if(wiredShopKind==='theme')wiredShopKind='theme-set';
 const allCosmetics=[...wiredThemeSets(),...state.globalStoreItems.filter(x=>!String(x.category||"").startsWith("Yokai ")&&x.category!=="Pet Accessories"&&cosmeticKind(x)!=='theme')].filter(item=>!String(item.sku||'').startsWith('wired-staff-')||item.owned||(state.globalStorePurchases||[]).some(p=>String(p.item_id)===String(item.id)));
 const sectionTab=(id,label)=>'<button type="button" data-store-section="'+id+'" aria-pressed="'+String(wiredStoreSection===id)+'">'+label+'</button>';
 const storeTabs='<nav class="wired-shop-tabs" aria-label="Store categories">'+sectionTab('home','Explore')+sectionTab('profile','Profile Aesthetics')+sectionTab('yokai','Yokai')+sectionTab('gifts','Gifts')+'</nav>';
 const showYokai=wiredStoreSection==='yokai';
 const showGifts=wiredStoreSection==='gifts';
 const petItems=showYokai?state.globalStoreItems.filter(x=>x.category==="Yokai Backgrounds")
  .sort((a,b)=>Number(a.price_points)-Number(b.price_points)||Number(a.sort_order||0)-Number(b.sort_order||0)):[];
 const profileItems=showProfile?[...allCosmetics].sort((a,b)=>cosmeticKinds.findIndex(([k])=>k===cosmeticKind(a))-cosmeticKinds.findIndex(([k])=>k===cosmeticKind(b))):[];
 const purchases=state.globalStorePurchases||[];
 const ownedItemIds=new Set([...purchases.map(p=>String(p.item_id)),...allCosmetics.filter(item=>item.theme_set&&item.owned).map(item=>item.id)]);
 const backgroundPurchases=showYokai?purchases.filter(p=>p.global_store_items?.category==="Yokai Backgrounds"):[];
 const allProfilePurchases=purchases.filter(p=>!String(p.global_store_items?.category||"").startsWith("Yokai ")&&p.global_store_items?.category!=="Pet Accessories");
 const profilePurchases=showProfile?allProfilePurchases:[];
 const petShop=petItems.length?'<section class="store-category-section"><div class="section-head"><h2>Yokai Backgrounds</h2><button type="button" class="ghost" data-open-yokai-backgrounds>My Backgrounds ‚Üì</button></div><div class="store-grid">'+petItems.map(item=>yokaiBackgroundCard(item,ownedItemIds.has(String(item.id)))).join('')+'</div></section>':'';
 const profileShop=profileItems.length?'<section class="store-category-section wired-cosmetics-catalog"><div class="section-head"><h2 data-shop-category-title>All Profile Aesthetics</h2></div><div class="store-grid">'+profileItems.map(item=>{const id=escapeHTML(item.id),owned=ownedItemIds.has(String(item.id)),price=Number(item.price_points),kind=cosmeticKind(item),pieces=item.theme_set?item.pieces:[item],equipped=owned&&pieces.every(piece=>{const slot=cosmeticPreviewSlot(piece);return !!slot&&String(state.profile?.['equipped_'+slot+'_item_id']||'')===String(piece.id);});return '<article class="card store-item wired-compact-cosmetic" data-shop-kind="'+kind+'" data-shop-search="'+escapeHTML([item.name,item.category,item.description,item.sku].filter(Boolean).join(' ').toLowerCase())+'" data-shop-owned="'+String(owned)+'"><button type="button" class="wired-cosmetic-art-button" data-store-cosmetic-preview="'+id+'" aria-label="Preview '+escapeHTML(item.name)+'"><div class="store-item-art store-art-'+storeCosmeticType(item)+'">'+storeItemArt(item)+'</div><span class="wired-cosmetic-try">Try on</span></button><h3>'+escapeHTML(item.name)+'</h3><div class="wired-cosmetic-price">‚óâ '+price.toLocaleString()+' pts'+(owned?' <span>Owned</span>':'')+'</div>'+(item.theme_set?'<small class="wired-cosmetic-set-price">Set '+item.full_discount+' ¬∑ separate '+item.full_price+'</small>':'')+(owned?'<button type="button" class="primary wired-cosmetic-purchase" '+(item.theme_set?'data-store-equip-set="'+id+'" '+(equipped?'disabled':''):'data-store-equip="'+id+'"')+'>'+(equipped?(item.theme_set?'Equipped':'Unequip'):(item.theme_set?'Equip Set':'Equip'))+'</button>':'<button type="button" class="primary wired-cosmetic-purchase" data-store-buy="'+id+'" '+(Number(state.globalStoreBalance)<price?'disabled':'')+'>Purchase</button>')+'<details class="wired-cosmetic-details"><summary>Details</summary><p>'+escapeHTML(item.description||'')+'</p></details></article>';}).join('')+'</div></section>':'';
 const equippedProfileIds=new Set([state.profile?.equipped_frame_item_id,state.profile?.equipped_nameplate_item_id,state.profile?.equipped_theme_item_id,state.profile?.equipped_banner_item_id,state.profile?.equipped_background_item_id,state.profile?.equipped_chat_bubble_item_id].filter(Boolean).map(String));
 const profileInventory=showProfile?(profilePurchases.length?profilePurchases.map(p=>'<article class="store-purchase-row profile-purchase-row purchase-'+storeCosmeticType(p.global_store_items||p)+'" data-shop-inventory-kind="'+(cosmeticKind(p.global_store_items)==='theme'?'theme-set':cosmeticKind(p.global_store_items))+'" data-shop-inventory-search="'+escapeHTML([p.global_store_items?.name,p.global_store_items?.category,p.global_store_items?.description,p.global_store_items?.sku].filter(Boolean).join(' ').toLowerCase())+'" data-shop-equipped="'+String(equippedProfileIds.has(String(p.item_id)))+'"><span class="store-purchase-icon">'+storeItemArt(p.global_store_items||p)+'</span><div><b>'+escapeHTML(p.global_store_items?.name||'WIRED store item')+'</b>'+(equippedProfileIds.has(String(p.item_id))?'<small>Equipped</small>':'')+'<small>'+escapeHTML(p.global_store_items?.description||'')+'</small></div><button type="button" class="ghost" data-store-cosmetic-preview="'+escapeHTML(p.item_id)+'">Preview</button><button class="ghost" data-store-equip="'+escapeHTML(p.item_id)+'" '+(equippedProfileIds.has(String(p.item_id))?'aria-label="Unequip item"':'')+'>'+(equippedProfileIds.has(String(p.item_id))?'Unequip':'Equip')+'</button>'+('<button class="ghost" data-store-recycle="'+escapeHTML(p.id)+'">Recycle ¬∑ +'+Math.floor(Math.max(0,Number(p.price_points)||0)*.25)+' points</button>')+'</article>').join(''):'<div class="empty">No profile aesthetics purchased yet.</div>'):'';
 const shopColors={frame:'pink','chat-bubble':'cyan',nameplate:'lime',banner:'violet',background:'gold','theme-set':'pink',theme:'orange',other:'cyan'};
 const shopSymbols={frame:'‚óé','chat-bubble':'‚ñ±',nameplate:'‚óá',banner:'‚ñ∞',background:'‚ñß','theme-set':'‚ú¶',theme:'‚ú¶',other:'‚úß'};
 const shopCategoryCards=cosmeticKinds.filter(([kind])=>kind!=='all'&&kind!=='other').map(([kind,label])=>'<button type="button" class="wired-shop-category shop-'+shopColors[kind]+'" data-store-section="profile" data-shop-open-kind="'+kind+'"><span aria-hidden="true">'+shopSymbols[kind]+'</span><strong>'+label+'</strong></button>').join('');
 const shelves=cosmeticKinds.filter(([kind])=>kind!=='all').map(([kind,label])=>{
  const items=allCosmetics.filter(item=>cosmeticKind(item)===kind);
  if(!items.length)return '';
  return '<section class="wired-shop-shelf shop-'+shopColors[kind]+'"><div class="wired-shop-shelf-head"><h3>'+label+'</h3><button type="button" data-store-section="profile" data-shop-open-kind="'+kind+'">See all ‚Ä∫</button></div><div class="wired-shop-shelf-track">'+items.slice(0,6).map(item=>'<button type="button" class="wired-shop-shelf-item" data-shop-home-preview="'+escapeHTML(item.id)+'"><div class="store-item-art">'+storeItemArt(item)+'</div><strong>'+escapeHTML(item.name)+'</strong><small>'+(ownedItemIds.has(String(item.id))?'Owned':'‚óâ '+Number(item.price_points).toLocaleString())+'</small></button>').join('')+'</div></section>';
 }).join('');
 const storeHome='<div class="wired-shop-home"><button type="button" class="wired-shop-inventory-link" data-store-section="profile" data-shop-open-inventory><span>My Profile Aesthetics</span><small>'+allProfilePurchases.length+' owned ¬∑ View inventory ‚Ä∫</small></button><div class="wired-shop-category-grid">'+shopCategoryCards+'</div>'+shelves+'<div class="wired-shop-specials"><button type="button" class="shop-lime" data-store-section="yokai"><strong>Yokai Shop</strong><small>Companion backgrounds ‚Ä∫</small></button><button type="button" class="shop-violet" data-store-section="gifts"><strong>Gift Shop</strong><small>Browse &amp; send gifts ‚Ä∫</small></button></div></div>';
 const profileTools='<div class="wired-shop-tools"><div class="wired-shop-mode" role="group" aria-label="Profile Aesthetics view"><button type="button" data-shop-mode="browse" aria-pressed="true">Browse</button><button type="button" data-shop-mode="inventory" aria-pressed="false">My Inventory</button></div><div class="wired-shop-filters" data-shop-owned-filters role="group" aria-label="Inventory status" hidden><button type="button" data-shop-owned-filter="all" aria-pressed="true">All Owned</button><button type="button" data-shop-owned-filter="equipped" aria-pressed="false">Equipped</button><button type="button" data-shop-owned-filter="unequipped" aria-pressed="false">Not Equipped</button></div><div data-shop-filters><label class="wired-shop-search"><span class="sr-only">Search profile aesthetics</span><input type="search" data-shop-search-input placeholder="Search profile aesthetics‚Ä¶" aria-label="Search profile aesthetics"></label><div class="wired-shop-filters" aria-label="Cosmetic categories">'+cosmeticKinds.map(([kind,label])=>'<button type="button" data-shop-filter="'+kind+'" aria-pressed="'+String(kind==='all')+'">'+label+'</button>').join('')+'</div><p class="hint" data-shop-result-count aria-live="polite"></p></div></div>';
 const inventoryProfile='<section class="store-purchases"><div class="section-head"><h2>My Profile Aesthetics</h2></div>'+profileInventory+'<div class="empty" data-shop-inventory-empty hidden>No matching owned items.</div></section>';
 const giftShop=showGifts?('<section class="card wired-gift-shop"><div class="section-head"><h2>üéÅ Gifts</h2></div><p>Purchase gifts first and save them in your gift inventory. Send gifts to any WIRED member, without following or friendship requirements. Recipients receive the gift value plus a 10% bonus when accepted.</p><form id="purchaseFriendGiftForm"><label class="field">Choose a gift<select id="giftTypeSelect" required>'+WIRED_FRIEND_GIFTS.map(g=>'<option value="'+g[0]+'">'+g[1]+' '+g[2]+' ¬∑ '+g[3]+' points</option>').join('')+'</select></label><div class="wired-gift-grid">'+WIRED_FRIEND_GIFTS.map(g=>'<button type="button" class="wired-gift-tile" data-select-gift="'+g[0]+'"><span>'+g[1]+'</span><strong>'+g[2]+'</strong><small>'+g[3]+' points</small></button>').join('')+'</div><p class="hint" id="friendGiftPrice"></p><button type="submit" class="primary">Purchase gift</button></form><details id="myGiftWishlist"><summary>My Gift Wishlist</summary><p class="hint">Members who can send you gifts can see your picks.</p><div class="wired-gift-grid" data-gift-wishes></div><p class="hint" role="status"></p></details><section class="wired-returned-gifts"><h3>üéÅ My Gift Inventory</h3><p class="hint">Purchased and rejected gifts are stored here. Sending a gift costs no additional points.</p><div class="field"><span>Send inventory gift to member</span><select id="giftFriendRecipient" aria-label="Choose a gift recipient"><option value="">Choose a recipient</option>'+(wiredGiftTarget&&!wiredGiftFriends.some(f=>f.id===wiredGiftTarget.id)?'<option value="'+escapeHTML(wiredGiftTarget.id)+'">'+escapeHTML(wiredGiftTarget.username)+' (selected profile)</option>':'')+wiredGiftFriends.map(f=>'<option value="'+escapeHTML(f.id)+'">'+escapeHTML(f.username)+'</option>').join('')+'</select></div><section id="recipientGiftWishlist" hidden></section><div class="wired-gift-grid">'+(wiredGiftInventory.map(g=>'<article class="wired-gift-tile"><span>'+escapeHTML(g.gift_emoji)+'</span><strong>'+escapeHTML(g.gift_name)+'</strong><small>Purchased for '+Number(g.base_points)+' points</small><button type="button" class="ghost" data-resend-gift="'+escapeHTML(g.id)+'">Send gift</button><button type="button" class="ghost" data-recycle-gift="'+escapeHTML(g.id)+'">Recycle ¬∑ +'+giftRecycleRefund(g).toLocaleString()+' points</button></article>').join('')||'<p class="hint">Your gift inventory is empty.</p>')+'</div></section></section>'):'';
 const contents=showProfile?profileTools+'<div data-shop-browse>'+(profileShop||'<div class="empty">No profile aesthetics available yet.</div>')+'<div class="empty" data-shop-empty hidden>No matching profile aesthetics.</div></div><div data-shop-inventory hidden>'+inventoryProfile+'</div>':showYokai?(petShop||'<div class="empty">No yokai backgrounds available yet.</div>')+yokaiBackgroundInventory(backgroundPurchases):showGifts?giftShop:storeHome;
 v.innerHTML='<div class="store-heading wired-shop-heading"><div class="section-head"><div><h2>WIRED Store</h2></div><button type="button" class="store-wallet store-wallet-history" aria-label="View points transaction history" title="View points earned and spent"><span>Your points</span><b>‚óâ '+Number(state.globalStoreBalance||0)+'</b></button></div></div>'+storeTabs+'<div class="wired-shop-content">'+contents+'</div>';
 v.querySelector('#purchaseFriendGiftForm')?.addEventListener('submit',purchaseFriendGift);
 if(wiredGiftTarget){const recipient=v.querySelector('#giftFriendRecipient');if(recipient)recipient.value=wiredGiftTarget.id;}
 v.querySelectorAll('[data-recycle-gift]').forEach(button=>button.addEventListener('click',()=>recycleInventoryGift(button.dataset.recycleGift,button)));
 v.querySelectorAll('[data-resend-gift]').forEach(button=>button.addEventListener('click',()=>resendReturnedGift(button.dataset.resendGift)));
 v.querySelector('#giftTypeSelect')?.addEventListener('change',updateGiftPrice);
 v.querySelectorAll('[data-select-gift]').forEach(button=>button.addEventListener('click',()=>{const select=v.querySelector('#giftTypeSelect');if(select){select.value=button.dataset.selectGift;updateGiftPrice();}v.querySelectorAll('[data-select-gift]').forEach(tile=>tile.classList.toggle('selected',tile===button));}));
 if(wiredStoreSection==='gifts'){updateGiftPrice();mountGiftRecipientPicker(v);mountGiftWishlists(v);}
 v.querySelector('.store-wallet-history')?.addEventListener('click',()=>void openPointsHistory());
 v.querySelectorAll('[data-shop-home-preview]').forEach(button=>button.addEventListener('click',()=>{const item=allCosmetics.find(x=>String(x.id)===button.dataset.shopHomePreview);if(item)openStoreCosmeticPreview(item);}));
 v.querySelectorAll('[data-store-section]').forEach(b=>b.addEventListener('click',()=>{wiredShopKind=b.dataset.shopOpenKind||'all';wiredShopMode=b.hasAttribute('data-shop-open-inventory')?'inventory':'browse';wiredShopSearch='';wiredShopOwnedFilter='all';const openItem=b.dataset.shopOpenItem;wiredStoreSection=b.dataset.storeSection;if(wiredStoreSection!=='gifts')wiredGiftTarget=null;try{sessionStorage.setItem('wired:storeSection',wiredStoreSection);}catch(e){}saveWiredRoute();if(wiredStoreSection==='gifts')Promise.all([loadGiftFriends(),loadReturnedGiftInventory()]).then(()=>{if(state.page==='store'&&wiredStoreSection==='gifts')renderGlobalStore()}).catch(e=>toast(errorText(e)));renderGlobalStore();if(openItem){const target=Array.from(v.querySelectorAll('[data-store-buy]')).find(el=>el.dataset.storeBuy===openItem)?.closest('.store-item');target?.scrollIntoView({block:'nearest'});}}));
 if(showProfile){
  const search=v.querySelector('[data-shop-search-input]');
  const cards=[...v.querySelectorAll('[data-shop-kind]')];
  const ownedRows=[...v.querySelectorAll('[data-shop-inventory-kind]')];
  const applyFilter=()=>{
   let visible=0,ownedVisible=0;
   const query=wiredShopSearch.toLowerCase();
   for(const card of cards){const match=(wiredShopKind==='all'||card.dataset.shopKind===wiredShopKind)&&(!query||card.dataset.shopSearch.includes(query));card.hidden=!match;if(match)visible++;}
   for(const row of ownedRows){
    const equipped=row.dataset.shopEquipped==='true';
    const statusMatch=wiredShopOwnedFilter==='all'||(wiredShopOwnedFilter==='equipped'?equipped:!equipped);
    const match=statusMatch&&(wiredShopKind==='all'||row.dataset.shopInventoryKind===wiredShopKind)&&(!query||row.dataset.shopInventorySearch.includes(query));
    row.hidden=!match;if(match)ownedVisible++;
   }
   v.querySelectorAll('[data-shop-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shopFilter===wiredShopKind)));
   v.querySelectorAll('[data-shop-owned-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shopOwnedFilter===wiredShopOwnedFilter)));
   const empty=v.querySelector('[data-shop-empty]');if(empty)empty.hidden=visible!==0||cards.length===0;
   const ownedEmpty=v.querySelector('[data-shop-inventory-empty]');if(ownedEmpty)ownedEmpty.hidden=ownedVisible!==0||ownedRows.length===0;
   const n=wiredShopMode==='inventory'?ownedVisible:visible;
   const count=v.querySelector('[data-shop-result-count]');if(count)count.textContent=n+' item'+(n===1?'':'s');
   const heading=v.querySelector('[data-shop-category-title]');if(heading)heading.textContent=wiredShopKind==='all'?'All Profile Aesthetics':(cosmeticKinds.find(([kind])=>kind===wiredShopKind)?.[1]||'Profile Aesthetics');
  };
  const applyMode=()=>{
   const inventory=wiredShopMode==='inventory';
   v.querySelector('[data-shop-browse]').hidden=inventory;
   v.querySelector('[data-shop-inventory]').hidden=!inventory;
   v.querySelector('[data-shop-owned-filters]').hidden=!inventory;
   v.querySelectorAll('[data-shop-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.shopMode===wiredShopMode)));
   // A complete theme set is not a separate purchase row. Show its individual
   // owned pieces in inventory rather than an empty synthetic set category.
   const sets=v.querySelector('[data-shop-filter="theme-set"]');
   if(sets)sets.hidden=inventory&&!ownedRows.some(row=>row.dataset.shopInventoryKind==='theme-set');
   if(sets?.hidden&&wiredShopKind==='theme-set')wiredShopKind='all';
   applyFilter();
  };
  search.value=wiredShopSearch;
  search.addEventListener('input',()=>{wiredShopSearch=search.value.trim();applyFilter();});
  v.querySelectorAll('[data-shop-filter]').forEach(b=>b.addEventListener('click',()=>{wiredShopKind=b.dataset.shopFilter;applyFilter();}));
  v.querySelectorAll('[data-shop-mode]').forEach(b=>b.addEventListener('click',()=>{wiredShopMode=b.dataset.shopMode;applyMode();}));
  v.querySelectorAll('[data-shop-owned-filter]').forEach(b=>b.addEventListener('click',()=>{wiredShopOwnedFilter=b.dataset.shopOwnedFilter;applyFilter();}));
  applyMode();
  v.querySelectorAll('[data-store-cosmetic-preview]').forEach(button=>button.addEventListener('click',()=>{
   const id=button.dataset.storeCosmeticPreview;
   const item=allCosmetics.find(entry=>String(entry.id)===id)||profilePurchases.find(p=>String(p.item_id)===id)?.global_store_items;
   if(item)openStoreCosmeticPreview(item);
  }));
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
  v.querySelector('[data-yokai-background-target] input:checked')?.focus({preventScroll:tÛétÁfÚµÎ(ö+my◊7Gñ∆RÁvÜóFU76S“vÊ˜&÷¬s∞¢'WGFˆ‚Á7Gñ∆RÁ6WE&˜W'GíÇvFó7∆ír∆w&˜WbfWáÊFVB”÷w&˜WÚvÊˆÊRs¢rr¬vñ◊˜'FÁBrì∞¢'WGFˆ‚Á7Gñ∆RÁFFñÊtñÊ∆ñÊU7F'C÷w&˜WÚs#'Çs¢sÇs∞¢'WGFˆ‚ÊFF6WBÊ6ÜD÷VÁTñ6ˆ„÷ñ6ˆ„∞¢–¢f˜"Ü6ˆÁ7B∂∂Wí«Fˆvv∆U“ˆbFˆvv∆W2ó∂ñbáFˆvv∆RÊÜñFFV„””◊fó6ñ&∆RÊÜ2Ü∂WííóFˆvv∆RÊÜñFFV„“fó6ñ&∆RÊÜ2Ü∂Wíì∑Fˆvv∆RÁ6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÜWáÊFVC””÷∂Wííì∑–¢”∞¢6ˆÁ7B÷VÁTˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"Ü˜&vÊó¶Rì∂÷VÁTˆ'6W'fW"Êˆ'6W'fRÜ÷VÁR«∂6Üñ∆D∆ó7CßG'VR«7V'G&VSßG'VR∆GG&ñ'WFW3ßG'VR∆GG&ñ'WFTfñ«FW#•≤vÜñFFV‚u◊“ì∞¢6ˆÁ7B7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7Gñ∆Rrì∑7Gñ∆RÁFWáD6ˆÁFVÁC“u∂FF◊vó&VB÷÷VFñ÷÷VÁU”Ê'WGFˆ„¶Ê˜BÖ∂ÜñFFVÂ“ó∂&6∂w&˜VÊCßG&Á7&VÁBñ◊˜'FÁC∂&˜&FW#£ñ◊˜'FÁC∂&˜Ç◊6ÜF˜s¶ÊˆÊRñ◊˜'FÁC∂&˜&FW"◊&FóW3£gÇñ◊˜'FÁC∑FWáB÷∆ñv„¶∆VgC∂÷ñ‚÷ÜVñváC£CGÉ∑FFñÊs£gÇÉ∂6ˆ∆˜#¶ñÊÜW&óC∂fˆÁB◊6ó¶S£GÉ∂fˆÁB◊vVñváC£S“∂FF◊vó&VB÷÷VFñ÷÷VÁU”Ê'WGFˆÂ∂FF÷6ÜB÷÷VÁR÷ñ6ˆÂ”¶Ê˜BÖ∂FF÷6ÜB÷÷VÁR÷ñ6ˆ„“"%“ì£¶&Vf˜&W∂6ˆÁFVÁC¶GG"ÜFF÷6ÜB÷÷VÁR÷ñ6ˆ‚ì∂Fó7∆ì¶ñÊ∆ñÊR÷&∆ˆ6≥∑vñGFÉ£#É∂fˆÁB◊6ó¶S£Wá“∂FF◊vó&VB÷÷VFñ÷÷VÁU”Ê'WGFˆÂ∂FF÷6ÜB÷÷VÁR÷w&˜W◊∑FWáB÷∆ñv„¶∆VgG“∂FF◊vó&VB÷÷VFñ÷÷VÁU”Ê'WGFˆ‚Ávó&VB÷6ÜB÷÷VÁR÷FÊvW'∂6ˆ∆˜#¢6fccccbñ◊˜'FÁC∂&˜&FW"◊F˜£Ç6ˆ∆ñB6fffffc#Bñ◊˜'FÁC∂&˜&FW"◊&FóW3£ñ◊˜'FÁG“∂FF◊vó&VB÷÷VFñ÷÷VÁU”Ê'WGFˆ„¶fˆ7W2◊fó6ñ&∆W∂˜WF∆ñÊS£'Ç6ˆ∆ñB7W'&VÁD6ˆ∆˜'“s∂÷VÁRÊVÊBá7Gñ∆Rì∞¢FWFñ«2ÊVÊBá7V÷÷'í∆÷VÁRì∂7FñˆÁ2ÊVÊBÜFWFñ«2ì∞¢f˜"Ü6ˆÁ7BñBˆb≤v˜V‰6ÜD÷W76vU6V&6Çr¬vñÁfóFTfˆ∆∆˜vW'4'F‚r¬v∆VfT6ÜD'F‚u“ó∂6ˆÁ7B'WGFˆ„“BÜñBì∂ñbÜ'WGFˆ‚ñ÷VÁRÊVÊBÜ'WGFˆ‚ì∑–¢6ˆÁ7B6Ü&UFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBì∞¢ñbá6Ü&UFá&VBbb6Ü&UFá&VBÊFó&V7Eˆ&6ÜófVBó∞¢6ˆÁ7B6Ü&S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑6Ü&RÁGóS“v'WGFˆ‚s∑6Ü&RÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑6Ü&RÁFWáD6ˆÁFVÁC“u7F'B67&VV‚6Ü&ñÊrs∑6Ü&RÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u7F'B67&VV‚6Ü&ñÊrrì∑6Ü&RÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“w67&VV‚◊6Ü&Rs∑6Ü&RÊˆÊ6∆ñ6≥“Çì”ÁfˆñB˜VÂvó&VE67&VVÂ6Ü&ñÊrá6Ü&UFá&VB«6Ü&Rì∂÷VÁRÊVÊBá6Ü&Rì∞¢–¢6ˆÁ7Bv∆∆W'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂v∆∆W'íÁGóS“v'WGFˆ‚s∂v∆∆W'íÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂v∆∆W'íÁFWáD6ˆÁFVÁC“u6Ü&VB÷VFñs∂v∆∆W'íÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“w6Ü&VB÷÷VFñs∂v∆∆W'íÊˆÊ6∆ñ6≥÷˜VÂvó&VE6Ü&VD÷VFñ∂÷VÁRÊVÊBÜv∆∆W'íì∞¢6ˆÁ7BFó7∆ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂Fó7∆íÁGóS“v'WGFˆ‚s∂Fó7∆íÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂Fó7∆íÁFWáD6ˆÁFVÁC“t6ÜBFó7∆ís∂Fó7∆íÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“vFó7∆ís∂Fó7∆íÊˆÊ6∆ñ6≥÷˜VÂvó&VD6ÜDFó7∆ï6WGFñÊw3∂÷VÁRÊVÊBÜFó7∆íì∞¢÷˜VÁEFá&VD◊WFT'WGFˆ‚Ü÷VÁRì∞¢6ˆÁ7Bï&W∆ñW3“BÇwvó&VDï&W«î6ˆÁG&ˆ«2rì∞¢ñbÜï&W∆ñW2ó∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“tí6ÜB&W∆ñW2s∞¢'WGFˆ‚ÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“ví◊&W∆ñW2s∂'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Êï&W∆ñW2Á6Ü˜t÷ˆF¬Çì∂÷VÁRÊVÊBÜ'WGFˆ‚ì∞¢–¢6ˆÁ7B&ˆˆ”◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBì∞¢ñbá&ˆˆ“be≤vw&˜Wr¬v6ˆ÷◊VÊóGíu“ÊñÊ6«VFW2á&ˆˆ“Ê∂ñÊBíó∞¢6ˆÁ7B&ˆˆ‘ñÊfÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑&ˆˆ‘ñÊfÚÁGóS“v'WGFˆ‚s∑&ˆˆ‘ñÊfÚÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑&ˆˆ‘ñÊfÚÁFWáD6ˆÁFVÁC“u&ˆˆ“ñÊf˜&÷Fñˆ‚s∑&ˆˆ‘ñÊfÚÊˆÊ6∆ñ6≥“Çì”‚BÇwvó&VD6ÜE&ˆˆ‘ñÊfÚrìÚÁ6Ü˜t÷ˆF¬Çì∂÷VÁRÊVÊBá&ˆˆ‘ñÊfÚì∞¢6ˆÁ7Bf∆s÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂f∆rÁGóS“v'WGFˆ‚s∂f∆rÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂f∆rÁFWáD6ˆÁFVÁC“tf∆r6ÜB&ˆˆ“s∂f∆rÊˆÊ6∆ñ6≥“Çì”Ê˜V‰WáFVÊFVDf∆rÇv6ÜE˜&ˆˆ“r«&ˆˆ“ÊñB¬v6ÜB&ˆˆ“rì∂÷VÁRÊVÊBÜf∆rì∞¢–¢7FñˆÁ2Á7Gñ∆RÊ775FWáC“vf∆WÉ£WFÛ∂÷ñ‚◊vñGFÉ£∂˜fW&f∆˜sßfó6ñ&∆S∂÷&vñ‚÷∆VgC¶WFÚs∞¢6ˆÁ7BÜVFW#÷7FñˆÁ2Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜r÷ÜVFW"rí«FóF∆S÷ÜVFW#ÚÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r◊FóF∆Rrì∞¢ñbÜÜVFW"ó∂ÜVFW"Á7Gñ∆RÊ˜fW&f∆˜s“wfó6ñ&∆Rs∂ÜVFW"Á7Gñ∆RÊ∆ñv‰óFV◊3“v6VÁFW"s∑–¢ñbáFóF∆Ró∑FóF∆RÁ7Gñ∆RÊf∆WÉ“sWFÚs∑FóF∆RÁ7Gñ∆RÊ÷ñÂvñGFÉ“ss∑–¢7V÷÷'íÁ7Gñ∆RÊFó7∆ì“v&∆ˆ6≤s∑7V÷÷'íÁ7Gñ∆RÁvÜóFU76S“vÊ˜w&s∞†¢˜&vÊó¶RÇì∞¢6ˆÁ7B6∆˜6T˜WG6ñFS÷WfVÁC”Á∂ñbÇFWFñ«2Êó46ˆÊÊV7FVG«¬FWFñ«2Ê6ˆÁFñÁ2ÜWfVÁBÁF&vWBíó∂FWFñ«2Ê˜V„÷f«6S∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆6∆˜6T˜WG6ñFR«G'VRì∑◊”∞¢FWFñ«2ÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”Á∞¢ñbÜFWFñ«2Ê˜V‚bfFWFñ«2Êó46ˆÊÊV7FVBó∞¢WáÊFVC“rs∂˜&vÊó¶RÇì∂÷VÁRÁ67&ˆ∆≈F˜”∞¢6ˆÁ7BfñWw˜'C◊vñÊF˜rÁfó7V≈fñWw˜'B∆fñ∆&∆S“áfñWw˜'C˜fñWw˜'BÊˆfg6WEF˜∑fñWw˜'BÊÜVñváCßvñÊF˜rÊñÊÊW$ÜVñváBí◊7V÷÷'íÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÊ&˜GFˆ“”c∞¢÷VÁRÁ7Gñ∆RÊ÷ÑÜVñváC‘÷FÇÊ÷ÇÉƒ÷FÇÊ÷ñ‚ÉC#∆fñ∆&∆Ríí≤wÇs∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆6∆˜6T˜WG6ñFR«G'VRì∞¢÷V«6RFˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆6∆˜6T˜WG6ñFR«G'VRì∞¢“ì∞¢÷VÁRÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆S”Á∂ñbÜRÁF&vWBÊ6∆˜6W7BÇv'WGFˆ„¶Ê˜BÖ∂FF÷6ÜB÷÷VÁR÷w&˜W“íríñFWFñ«2Ê˜V„÷f«6S∑“ì∞¢FWFñ«2ÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆S”Á∂ñbÜRÊ∂Wì””“tW66Rró∂FWFñ«2Ê˜V„÷f«6S∑7V÷÷'íÊfˆ7W2Çì∑◊“ì∞¢FWFñ«2ÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6˜WBr∆S”Á∂ñbÜRÁ&V∆FVEF&vWBbbFWFñ«2Ê6ˆÁFñÁ2ÜRÁ&V∆FVEF&vWBíñFWFñ«2Ê˜V„÷f«6S∑“ì∞¢&WGW&‚÷VÁS∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VD∆ófT7FófóGï&˜rá&˜r∆∂ñÊBó∞¢∆WBÜ˜7C÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD∆ófT7FófóGî&"rì∞¢ñbÇÜ˜7Bó∞¢Ü˜7C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6ñFRrì∂Ü˜7BÊñC“wvó&VD∆ófT7FófóGî&"s∞¢Ü˜7BÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t∆ófR7FófóGírì∞¢Ü˜7BÁ7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶fóÜVC∂ñÁ6WB÷ñÊ∆ñÊS£áÉ∂&˜GFˆ”¶6∆2ÉsgÇ≤VÁbá6fR÷&V÷ñÁ6WB÷&˜GFˆ“√Çíì∑¢÷ñÊFWÉ£∂Fó7∆ì¶f∆WÉ∂f∆WÇ÷Fó&V7Fñˆ„¶6ˆ«V÷„∂v£gÉ∂÷Ç◊vñGFÉ£S#É∂÷&vñ‚÷ñÊ∆ñÊS¶WFÛ∑ˆñÁFW"÷WfVÁG3¶ÊˆÊRs∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜÜ˜7Bì∞¢ñbáGóVˆb&W6ó¶Tˆ'6W'fW#””“vgVÊ7Fñˆ‚rñÊWr&W6ó¶Tˆ'6W'fW"ÇÇì”ÊFˆ7V÷VÁBÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB÷∆ófR÷7FófóGí÷∆ñ˜WBríííÊˆ'6W'fRÜÜ˜7Bì∞¢–¢&˜rÊFF6WBÁvó&VD∆ófT7FófóGì÷∂ñÊC∞¢&˜rÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶ÊˆÊS∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∑FFñÊs£WÇáÉ∂&6∂w&˜VÊC¢3#Cs∂6ˆ∆˜#¢6cFcVcs∂&˜&FW#£Ç6ˆ∆ñBf"Ç“÷«r÷66VÁB«f"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Ríì∂&˜&FW"◊&FóW3ßf"Ç“÷«r◊&FóW2√'Çì∂&˜Ç◊6ÜF˜s£GÇáÇ3ì∑ˆñÁFW"÷WfVÁG3¶WFÛ∂÷ñ‚◊vñGFÉ£s∞¢f˜"Ü6ˆÁ7B'WGFˆ‚ˆb&˜rÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríó∂'WGFˆ‚Á7Gñ∆RÊ÷ñ‰ÜVñváC“sCGÇs∂'WGFˆ‚Á7Gñ∆RÊ÷ÖvñGFÉ“sRs∑–¢Ü˜7BÊVÊBá&˜rì∞ß–¶∆WBvó&VEvF6Ö&WGW&„÷ÁV∆√∞¶∆WBvó&VEvF6ÑFˆ6∂VC÷ÁV∆¬«vó&VEvF6Ñ÷ñÊì÷ÁV∆√∞¶6ˆÁ7Bvó&VEvF6Ö&˜FV7FVEfñWw3÷ÊWrvVµ6WBÇì∞¢ÚÚÊfñvFñˆ‚÷íˆ67W"GW&ñÊr∆ˆFñÊr˜"&V6˜fW'í¬Ê˜BßW7BGW&ñÊr∆ñ&6≤‡¶gVÊ7Fñˆ‚vó&VEvF6ÖfñFVÙñÂóáfñFVÚ∆Fˆ3÷Fˆ7V÷VÁBó∞¢ñbÇfñFVÚó&WGW&‚f«6S∞¢&WGW&‚fñFVÚÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&Rw««fñFVÚÊvWE&ˆ˜DÊˆFSÚ‚ÇìÚÁñ7GW&TñÂñ7GW&TV∆V÷VÁC””◊fñFV˜«∆Fˆ2Áñ7GW&TñÂñ7GW&TV∆V÷VÁC””◊fñFVÛ∞ß–¶gVÊ7Fñˆ‚vó&VEvF6Ö&WFñÊ&∆U6˜W&6Rá∑ñ˜WGV&R∆¶ˆñÊVB«fñFVÙñB∆áóW&&V“∆Ü5&ˆˆ“∆ó5&ófFW“ó∞¢ñbáñ˜WGV&Rbf¶ˆñÊVBbgfñFVÙñBó&WGW&‚wñ˜WGV&Rs∞¢ñbÜáóW&&V“bfÜ5&ˆˆ“bbó5&ófFRó&WGW&‚váóW&&V“s∞¢&WGW&‚ÁV∆√∞ß–¶gVÊ7Fñˆ‚&˜FV7Evó&VEvF6ÖfñWráfñWró∞¢ñbÇfñWw««vó&VEvF6Ö&˜FV7FVEfñWw2ÊÜ2áfñWró««GóVˆbFˆ7V÷VÁBÊ&ˆGíÊ÷˜fT&Vf˜&R”“vgVÊ7Fñˆ‚ró&WGW&„∞¢6ˆÁ7BFW67&óF˜#‘ˆ&¶V7BÊvWD˜vÂ&˜W'GîFW67&óF˜"ÑV∆V÷VÁBÁ&˜F˜GóR¬vñÊÊW$ÖD‘¬rì∞¢ñbÇFW67&óF˜#ÚÊvWG«¬FW67&óF˜#ÚÁ6WBó&WGW&„∞¢ÚÚtï$TB&W∆6W2FÜR6ˆÁFVÁG2ˆbFÜó2ˆÊR&˜WFR6ˆÁFñÊW#≤&W67VRFÜR6ˆÊÊV7FV@¢ÚÚ∆ñW"&Vf˜&R&W∆6V÷VÁB¬W6ñÊrFÜR7FFR◊&W6W'fñÊrDÙ“÷˜fR˜W&Fñˆ‚ˆÊ«í‡¢G'ó∞¢ˆ&¶V7BÊFVfñÊU&˜W'GíáfñWr¬vñÊÊW$ÖD‘¬r«∂6ˆÊfñwW&&∆SßG'VR∆VÁV÷W&&∆S¶FW67&óF˜"ÊVÁV÷W&&∆R¿¢vWBÇó∑&WGW&‚FW67&óF˜"ÊvWBÊ6∆¬áFÜó2ì∑“¿¢6WBáf«VRó∞¢6ˆÁ7B7FófS◊vó&VEvF6ÑFˆ6∂VC∞¢ñbÜ7FófRbgFÜó2Ê6ˆÁFñÁ2Ü7FófRÁÊV¬íó∞¢G'ó∂7FófRÊ÷ñÊñ÷ó¶RÇì∑÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÊFV'VrÇuvF6Ç'GíÊfñvFñˆ‚f∆∆&6≤r∆W'&˜"ì∑–¢–¢FW67&óF˜"Á6WBÊ6∆¬áFÜó2«f«VRì∞¢◊“ì∞¢vó&VEvF6Ö&˜FV7FVEfñWw2ÊFBáfñWrì∞¢÷6F6á∑–ß–¶gVÊ7Fñˆ‚6∆V%vó&VEvF6Ö&WGW&‚Çó∞¢ñbÇvó&VEvF6Ö&WGW&‚ó&WGW&„∞¢vó&VEvF6Ö&WGW&‚Ê&"Á&V÷˜fRÇì∂6∆V$ñÁFW'f¬ávó&VEvF6Ö&WGW&‚ÁFñ÷W"ì∑vó&VEvF6Ö&WGW&„÷ÁV∆√∞ß–¶gVÊ7Fñˆ‚6Ü˜uvó&VEvF6Ö&WGW&‚áW6W"«Fá&VB«&˜WFR«6˜W&6R«FóF∆Ró∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W'«¬&˜WFW««&˜WFRÁW6W$ñB”◊W6W"ó&WGW&„∞¢6∆V%vó&VEvF6Ö&WGW&‚Çì∞¢6ˆÁ7B&#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∞¢&"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u&WGW&‚FÚvF6Ç'Gírì∞¢&"Á7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶fóÜVC∂ñÁ6WB÷ñÊ∆ñÊS£áÉ∑F˜¶6∆2ÉcáÇ≤VÁbá6fR÷&V÷ñÁ6WB◊F˜√Çíì∑¢÷ñÊFWÉ£ì∂Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£gÇÉ∂&6∂w&˜VÊC¢3ììì∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñB3#&C6VS∂&˜&FW"◊&FóW3£'É∂&˜Ç◊6ÜF˜s£GÇáÇ3#∂÷Ç◊vñGFÉ£S#É∂÷&vñ‚÷ñÊ∆ñÊS¶WFÚs∞¢6ˆÁ7B&W7V÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑&W7V÷RÁGóS“v'WGFˆ‚s∑&W7V÷RÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑&W7V÷RÁ7Gñ∆RÊ775FWáC“vf∆WÉ£∂÷ñ‚◊vñGFÉ£∑FWáB÷∆ñv„¶∆VgC∂˜fW&f∆˜r◊w&¶ÁóvÜW&S∂6ˆ∆˜#¢3#&C6VRs∑&W7V÷RÁFWáD6ˆÁFVÁC“u&W7V÷RvF6Ç'Gí+rr∑FóF∆S∞¢6ˆÁ7BFó6÷ó73÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂Fó6÷ó72ÁGóS“v'WGFˆ‚s∂Fó6÷ó72Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂Fó6÷ó72ÁFWáD6ˆÁFVÁC“|9rs∂Fó6÷ó72Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tFó6÷ó72vF6Ç'Gí6Ü˜'F7WBrì∞¢&"ÊVÊBá&W7V÷R∆Fó6÷ó72ì∂÷˜VÁEvó&VD∆ófT7FófóGï&˜rÜ&"¬wvF6Ç◊&WGW&‚rì∂&"Á7Gñ∆RÊFó7∆ì“vf∆WÇs∑&W7V÷RÁ7Gñ∆RÊ6ˆ∆˜#“vñÊÜW&óBs∞¢6ˆÁ7B∂Wì“wvó&VCßvF6Ç◊'Gì¢r∑W6W"≤s¢r∑Fá&VC∞¢Fó6÷ó72ÊˆÊ6∆ñ6≥“Çì”Á∑G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“Ü∂Wíì∑÷6F6á∑÷6∆V%vó&VEvF6Ö&WGW&‚Çì∑”∞¢6ˆÁ7BVÁG'ì◊∂&"«W6W"«Fá&VB«Fñ÷W#¶ÁV∆«”∞¢vó&VEvF6Ö&WGW&„÷VÁG'ì∞¢&W7V÷RÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbá7FFRÁW6W#ÚÊñB”◊W6W'««vó&VEvF6Ö&WGW&‚”÷VÁG'íó&WGW&„∞¢&W7V÷RÊFó6&∆VC◊G'VS∞¢G'ó∞¢G'ó∑6W76ñˆÂ7F˜&vRÁ6WDóFV“Ü∂Wí«6˜W&6Rì∑÷6F6á∑–¢vóB&W7F˜&Uvó&VE&˜WFRá&˜WFRì∞¢ñbá7FFRÊ7FófUFá&VC””◊Fá&VBbfFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VEvF6Ö'Gíríñ6∆V%vó&VEvF6Ö&WGW&‚Çì∞¢V«6W∑G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“Ü∂Wíì∑÷6F6á∑÷6∆V%vó&VEvF6Ö&WGW&‚Çì∑Fˆ7BÇuFÜó2vF6Ç'Gíó2ÊÚ∆ˆÊvW"66W76ñ&∆R‚rì∑–¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∑&W7V÷RÊFó6&∆VC÷f«6S∑–¢”∞¢VÁG'íÁFñ÷W#◊6WDñÁFW'f¬ÇÇì”Á∂ñbá7FFRÁW6W#ÚÊñB”◊W6W"ñ6∆V%vó&VEvF6Ö&WGW&‚Çì∑“√ì∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VEvF6Ö'GíÇó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VB«W6W#◊7FFRÁW6W#ÚÊñB∆ÜVFW#÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r÷ÜVFW"rì∞¢ñbÇFá&VG«¬W6W'«¬ÜVFW"ó&WGW&„∞¢ñbávó&VEvF6Ñ÷ñÊíbgvó&VEvF6Ñ÷ñÊíÁW6W"”◊W6W"óvó&VEvF6Ñ÷ñÊíÊ6∆˜6RÇì∞¢ñbávó&VEvF6Ñ÷ñÊíó∞¢ñbávó&VEvF6Ñ÷ñÊíÁW6W#””◊W6W"bgvó&VEvF6Ñ÷ñÊíÁFá&VC””◊Fá&VBbgvó&VEvF6Ñ÷ñÊíÊGF6ÇÜÜVFW"íó&WGW&„∞¢6ˆÁ7BWÜó7FñÊs◊vó&VEvF6Ñ÷ñÊì∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÜ÷VÁRbb÷VÁRÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷˜VÂ“ríó∞¢6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÊFF6WBÁvF6Ñ˜V„“rs∂"ÁFWáD6ˆÁFVÁC“u&WGW&‚FÚ7FófRvF6Ç'Gís∂"ÊˆÊ6∆ñ6≥“Çì”ÁfˆñBWÜó7FñÊrÁ&W7V÷RÇì∂÷VÁRÊñÁ6W'D&Vf˜&RÜ"∆÷VÁRÁVW'ï6V∆V7F˜"Çr6∆VfT6ÜD'F‚ríì∞¢–¢BÇv6ÜD∆ˆrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbávó&VEvF6Ñ÷ñÊì””÷WÜó7FñÊrbfWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷¶ˆñ‚◊vF6Ö“ríóFˆ7BÇt6∆˜6Rñ˜W"7W'&VÁB÷ñÊí◊∆ñW"&Vf˜&R¶ˆñÊñÊrÊ˜FÜW"vF6Ç'Gí‚rì∑“ì∞¢&WGW&„∞¢–¢ñbÜFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VEvF6Ö'Gíríó&WGW&„∞¢6ˆÁ7B'Gï&˜WFS◊7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñ@¢˜∑W6W$ñCßW6W"«vS¢v6ˆ÷◊VÊóGír∆6ˆ÷◊VÊóGîñCß7FFRÊ7FófT6ˆ÷◊VÊóGíÊñB∆6ˆ÷◊VÊóGï6V7Fñˆ„¢v6ÜG2r∆6ˆ÷◊VÊóGïFá&VDñCßFá&VG–¢ß∑W6W$ñCßW6W"«vS¢v6ÜG2r«Fá&VDñCßFá&VB∆v∆ˆ&ƒ6ÜE6V7Fñˆ„ß7FFRÊv∆ˆ&ƒ6ÜE6V7FñˆÁ”∞¢6ˆÁ7B'GïFá&VC◊7FFRÁFá&VG2ÊfñÊBÜóFV””ÊóFV“ÊñC””◊Fá&VBì∞¢6ˆÁ7B'GïFóF∆S◊'GïFá&VCÚÁ&ˆˆ’ˆÊ÷W««'GïFá&VCÚÁV&∆ñ5ˆ6ÜEˆÊ÷W««'GïFá&VCÚÁFóF∆W«¬t6ˆÁfW'6Fñˆ‚s∞¢ñbávó&VEvF6Ö&WGW&„ÚÁW6W#””◊W6W"bgvó&VEvF6Ö&WGW&‚ÁFá&VC””◊Fá&VBñ6∆V%vó&VEvF6Ö&WGW&‚Çì∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬ÊñC“wvó&VEvF6Ö'Gís∑ÊV¬Ê6∆74Ê÷S“v6&Bs∞¢&˜FV7Evó&VEvF6ÖfñWrÜFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwfñWrríì∞¢ÊV¬ÊñÊÊW$ÖD‘√÷ ¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷˜V„ÂvF6Ç'Gì¬ˆ'WGFˆ„‡¢∆FóbFF◊vF6Ç◊ÊV¬ÜñFFV„‡¢«6V7Fñˆ‚FF◊vF6Ç÷VÁG'íÜñFFV‚&ñ÷∆&V∆∆VF'ì“'vó&VEvF6ÑVÁG'ïFóF∆R#‡¢∆Fób6∆73“'vF6Ç÷VÁG'í÷ÜVFñÊr#„∆É2ñC“'vó&VEvF6ÑVÁG'ïFóF∆R#ÂvF6ÇFˆvWFÜW#¬ˆÉ3„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷VÁG'í÷6∆˜6R&ñ÷∆&V√“$6∆˜6RvF6Ç'Gí#Ï9s¬ˆ'WGFˆ„„¬ˆFóc‡¢«6∆73“&÷WF"FF÷VÁG'í÷ÜñÁCÂ7F'BvF6ÜñÊr˜"¶ˆñ‚g&ñVÊG2ñ‚FÜó26ÜB„¬˜‡¢∆FóbFF÷VÁG'í÷7FñˆÁ3‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF÷VÁG'í÷÷ˆFS“&¶ˆñ‚#‰¶ˆñ‚'Gì¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷VÁG'í÷÷ˆFS“'7F'B#Â7F'B'Gì¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF÷VÁG'í◊6W'fñ6W2ÜñFFV„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷VÁG'í÷&6≥Ó(í&6≥¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷VÁG'í◊&˜fñFW#“'ñ˜WGV&R#„«7G&ˆÊsÂñ˜UGV&S¬˜7G&ˆÊs„«6÷∆√ÂfñFV˜2ÊB◊W6ñ3¬˜6÷∆√„¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF÷VÁG'í◊&˜fñFW#“&áóW&&V“#„«7G&ˆÊsÂ6Ü&VB'&˜w6W#¬˜7G&ˆÊs„«6÷∆√Â7G&V÷ñÊr6W'fñ6W2ÊBvV'6óFW3¬˜6÷∆√„¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢¬˜6V7Fñˆ„‡¢∆FóbFF◊vF6Ç◊&V6˜fW'íÜñFFV‚&ˆ∆S“&w&˜W"&ñ÷∆&V√“%∆ñ&6≤6ˆÊÊV7Fñˆ‚#„«7‚FF◊vF6Ç◊&V6˜fW'í÷∆&V¬&ˆ∆S“'7FGW2"&ñ÷∆ófS“'ˆ∆óFR#„¬˜7„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V6ˆÊÊV7CÂ&V6ˆÊÊV7C¬ˆ'WGFˆ„„¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷VÁG'í÷&6≤ÜñFFV„Ó(í'Gí˜FñˆÁ3¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷fˆ∆BÜñFFV‚&ñ÷WáÊFVC“'G'VR#‰ÜñFRvF6Ç'Gí)kC¬ˆ'WGFˆ„‡¢∆FóbFF◊vF6Ç◊ó÷6ˆÁG&ˆ«2ÜñFFV‚&ˆ∆S“&w&˜W"&ñ÷∆&V√“%ñ7GW&Rñ‚ñ7GW&R∆ñ&6≤6ˆÁG&ˆ«2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊ó÷∆ˆ6√ÂW6R◊í7G&V”¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊ó÷÷˜fñRÜñFFV‚FóF∆S“%6VÊB76RFÚFÜR6Ü&VB÷˜fñR∆ñW"#Â∆íÚW6R÷˜fñS¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷vW7GW&RÜñFFV‚&ñ÷WáÊFVC“'G'VR"&ñ÷∆&V√“%Fˆvv∆R∆ñ&6≤Fˆˆ∆&"‚7vóRF˜v‚f˜"6ÜBfñWr¬7vóRWf˜"fñFVÚfñWr¬F˜V&∆R◊Ff˜"gV∆¬67&VV‚‚"FóF∆S“%F6ˆÁG&ˆ«2+r7vóRFÚ&W6ó¶R+rF˜V&∆R◊FgV∆¬67&VV‚#„«7‚&ñ÷ÜñFFV„“'G'VR"6∆73“'vF6Ç÷vW7GW&R÷w&ó#„¬˜7„„«7‚FF◊vF6Ç÷vW7GW&R÷∆&V√Â∆ñ&6≤6ˆÁG&ˆ«3¬˜7„„¬ˆ'WGFˆ„‡¢∆Fób6∆73“'vF6Ç◊'Gí÷ÜVFW"#‡¢∆FóbFF◊vF6Ç◊6˜W&6W2&ˆ∆S“&w&˜W"&ñ÷∆&V√“%vF6Ç'Gí6˜W&6R#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"&ñ◊&W76VC“'G'VR"FF◊vF6Ç◊6˜W&6R◊ñ˜WGV&SÂñ˜UGV&S¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"&ñ◊&W76VC“&f«6R"FF◊vF6Ç◊6˜W&6R÷áóW&&V”Â6Ü&VB'&˜w6W#¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WC“'VWVR"ÜñFFV‚&ñ÷∆&V√“%WÊWáBVWVR"FóF∆S“%WÊWáB#„«7frfñWt&˜É“##B#B"vñGFÉ“#í"ÜVñváC“#í"fñ∆√“&ÊˆÊR"7G&ˆ∂S“&7W'&VÁD6ˆ∆˜""7G&ˆ∂R◊vñGFÉ“#""7G&ˆ∂R÷∆ñÊV6“'&˜VÊB"&ñ÷ÜñFFV„“'G'VR#„«FÇC“$”2fÉ$”2&É$”2ÜÉÇ"Û„«FÇC“&”rBB2”B7¢"Û„¬˜7fs„¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WC“'6V&6Ç"ÜñFFV‚&ñ÷∆&V√“%7FRñ˜UGV&R∆ñÊ≤"FóF∆S“%7FRñ˜UGV&R∆ñÊ≤#„«7frfñWt&˜É“##B#B"vñGFÉ“#í"ÜVñváC“#í"fñ∆√“&ÊˆÊR"7G&ˆ∂S“&7W'&VÁD6ˆ∆˜""7G&ˆ∂R◊vñGFÉ“#""7G&ˆ∂R÷∆ñÊV6“'&˜VÊB"7G&ˆ∂R÷∆ñÊV¶ˆñ„“'&˜VÊB"&ñ÷ÜñFFV„“'G'VR#„«FÇC“$”6BBb„F√B”FBB”R„r”R„v¬”"$”BBB”b“„F¬”BFBBR„rR„v√"”""Û„¬˜7fs„¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WC“'V˜∆R"ÜñFFV‚&ñ÷∆&V√“%'GíV˜∆RÊBÜ˜7B6ˆÁG&ˆ«2"FóF∆S“%V˜∆R#„«7frfñWt&˜É“##B#B"vñGFÉ“#í"ÜVñváC“#í"fñ∆√“&ÊˆÊR"7G&ˆ∂S“&7W'&VÁD6ˆ∆˜""7G&ˆ∂R◊vñGFÉ“#""7G&ˆ∂R÷∆ñÊV6“'&˜VÊB"&ñ÷ÜñFFV„“'G'VR#„∆6ó&6∆R7É“#í"7ì“#Ç"#“#2"Û„«FÇC“$”2#b”&bb"c$”bV22f”"6RR2Wc"Û„¬˜7fs„¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷˜FñˆÁ2&ñ÷WáÊFVC“'G'VR"&ñ÷∆&V√“%vF6Ç'Gí˜FñˆÁ2#‰ÜñFR˜FñˆÁ2)kC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷6ÜB◊fñWr&ñ◊&W76VC“&f«6R#‰6ÜBfñWs¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊FÜVFW"&ñ◊&W76VC“&f«6R#‰gV∆¬67&VV„¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&W˜'CÂ&W˜'B'Gì¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷∆VfR&ñ÷∆&V√“$6∆˜6RvF6Ç'Gí"FóF∆S“$6∆˜6RvF6Ç'Gí#Ï9s¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷WáG&÷VFñÚ7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∂f∆WÇ◊w&ßw&∑FFñÊs£gÇ#‡¢∆∆&V¬7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∂f∆WÉ£∂÷ñ‚◊vñGFÉ£CÇ#‰÷˜fñRfˆ«V÷R∆ñÁWBGóS“'&ÊvR"÷ñ„“#"÷É“#"f«VS“#"FF◊vF6Ç◊fˆ«V÷R&ñ÷∆&V√“$÷˜fñRfˆ«V÷R"7Gñ∆S“'vñGFÉ£R#„¬ˆ∆&V√‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊fˆñ6RÜñFFV„Âfˆñ6R6ÜC¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç◊fˆñ6R◊6∆˜C„¬ˆFóc‡¢∆FóbFF◊vF6Ç÷fVVF&6≤ÜñFFV‚7Gñ∆S“&Fó7∆ì¶ÊˆÊS∂v£WÉ∂f∆WÇ◊w&ßw&∂∆ñv‚÷óFV◊3¶6VÁFW#∑FFñÊs£GÇ"&ˆ∆S“&w&˜W"&ñ÷∆&V√“$∆ófR'Gí&V7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“.)⁄N˚àÚ"&ñ÷∆&V√“$∆˜fR#Ó)⁄N˚àÛ¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“/	˘à""&ñ÷∆&V√“$∆VvÇ#Ô	˘à#¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“/	˘JR"&ñ÷∆&V√“$fó&R#Ô	˘JS¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“/	˘ã"&ñ÷∆&V√“%7W'&ó6VB#Ô	˘ã¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“/	˘Ú"&ñ÷∆&V√“$∆W6R#Ô	˘Û¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&V7C“/	˘ä""&ñ÷∆&V√“%6B#Ô	˘ä#¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊f˜FSÂf˜FRFÚ6∂ó¬ˆ'WGFˆ„„«7‚FF◊vF6Ç◊f˜FR÷6˜VÁB6∆73“&÷WF"&ˆ∆S“'7FGW2#„¬˜7„‡¢∆FWFñ«2FF◊vF6Ç◊&V7Fñˆ‚÷˜FñˆÁ3„«7V÷÷'í6∆73“&÷WF#Â&V7Fñˆ‚˜FñˆÁ3¬˜7V÷÷'ì„∆∆&V¬6∆73“&÷WF"7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÇ#„∆ñÁWBGóS“&6ÜV6∂&˜Ç"FF◊vF6Ç÷ÜñFR◊&V7FñˆÁ3‚ÜñFR∆ófR&V7FñˆÁ3¬ˆ∆&V√„∆FóbFF◊vF6Ç◊Fñ÷VB◊&V7Fñˆ‚ÜñFFV„„∆∆&V¬6∆73“&÷WF#Â&V7BB7W'&VÁBFñ÷R«6V∆V7BFF◊vF6Ç◊Fñ÷VB÷V÷ˆ¶í&ñ÷∆&V√“$6Üˆ˜6RFñ÷W7F◊VB&V7Fñˆ‚#„∆˜Fñˆ„Ó)⁄N˚àÛ¬ˆ˜Fñˆ„„∆˜Fñˆ„Ô	˘à#¬ˆ˜Fñˆ„„∆˜Fñˆ„Ô	˘JS¬ˆ˜Fñˆ„„∆˜Fñˆ„Ô	˘ã¬ˆ˜Fñˆ„„∆˜Fñˆ„Ô	˘Û¬ˆ˜Fñˆ„„∆˜Fñˆ„Ô	˘ä#¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊˜7B◊&V7Fñˆ„Â˜7BFÚ6ÜC¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3‡¢∆FWFñ«2FF◊vF6Ç◊7ˆñ∆W"÷˜FñˆÁ3„«7V÷÷'í6∆73“&÷WF#Â6VÊB7ˆñ∆W#¬˜7V÷÷'ì„∆f˜&“FF◊vF6Ç◊7ˆñ∆W"÷f˜&“7Gñ∆S“&Fó7∆ì¶f∆WÉ∂v£gÉ∂f∆WÇ◊w&ßw&∂÷&vñ„£gÇ#„∆ñÁWBFF◊vF6Ç◊7ˆñ∆W"◊FWáBGóS“'FWáB"÷Ü∆VÊwFÉ“#S"&WVó&VB∆6VÜˆ∆FW#“%w&óFRÜñFFV‚7ˆñ∆W""&ñ÷∆&V√“%7ˆñ∆W"÷W76vR"7Gñ∆S“&f∆WÉ£∂÷ñ‚◊vñGFÉ£#Ç#„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“&vÜ˜7B6÷∆¬#Â6VÊBÜñFFV„¬ˆ'WGFˆ„„¬ˆf˜&”„«6∆73“&ÜñÁB#‰˜FÜW'26Üˆ˜6RvÜWFÜW"FÚ&WfV¬óBñ‚6ÜB„¬˜„¬ˆFWFñ«3‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷áóW&&V“ÜñFFV„‡¢∆FWFñ«2FF◊vF6Ç÷'&˜w6W"◊&WfñWr÷VFóF˜"ÜñFFV‚7Gñ∆S“&÷&vñ„£áÇ∂&˜&FW#£Ç6ˆ∆ñB3sSf#VC∑FFñÊs£áÉ∂&6∂w&˜VÊC¢3scR#„«7V÷÷'í7Gñ∆S“&fˆÁB◊vVñváC£É∂7W'6˜#ßˆñÁFW#∂÷ñ‚÷ÜVñváC£CGÉ∂∆ñv‚÷6ˆÁFVÁC¶6VÁFW"#‰VFóBFóF∆Rf◊≤&WfñWrñ÷vS¬˜7V÷÷'ì„∆f˜&“FF◊vF6Ç÷'&˜w6W"◊FóF∆R÷f˜&”„∆∆&V¬6∆73“&fñV∆B#ÂvÜBw2∆ññÊsÛ∆ñÁWBÊ÷S“'FóF∆R"÷Ü∆VÊwFÉ“##"∆6VÜˆ∆FW#“$÷˜fñR¬Wó6ˆFR¬˜"6ˆÊrFóF∆R#„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#ÂV&∆ñ2&WfñWrñ÷vS∆ñÁWBÊ÷S“&6˜fW""GóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'#„¬ˆ∆&V√„∆ñ÷rFF◊&WfñWr÷6˜fW"ÜñFFV‚«C“$7W'&VÁBV&∆ñ2&WfñWr"7Gñ∆S“'vñGFÉ£#É∂7V7B◊&FñÛ£bÛì∂ˆ&¶V7B÷fóC¶6˜fW"#„∆∆&V√„∆ñÁWBGóS“&6ÜV6∂&˜Ç"Ê÷S“'&V÷˜fT6˜fW"#‚&V÷˜fR7W'&VÁBñ÷vS¬ˆ∆&V√„«6∆73“&ÜñÁB#‰6Üˆ˜6RV&∆ñ2◊6fRñ7GW&R‚ÊWfW"W∆ˆB&ófFR66˜VÁB˜"ñ÷VÁB67&VVÁ2„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRFóF∆Rf◊≤ñ÷vS¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷6GW&R÷6˜fW#‰6GW&R7W'&VÁBg&÷S¬ˆ'WGFˆ„„«6÷∆¬&ˆ∆S“'7FGW2"7Gñ∆S“&Fó7∆ì¶&∆ˆ6≤#„¬˜6÷∆√„¬ˆf˜&”„¬ˆFWFñ«3‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊6WGW‡¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆∆&V¬f˜#“'vó&VDáóW&&V’6óFR#Â7F'BFÜR'&˜w6W"ˆ„¬ˆ∆&V√‡¢«6V∆V7BñC“'vó&VDáóW&&V’6óFR"FF◊vF6Ç÷'&˜w6W"◊6óFS„∆˜Fñˆ‚f«VS“&Ü&ˆ÷Ç#‰Ñ$Ú÷É¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&áV«R#‰áV«S¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&ÊWFf∆óÇ#‰ÊWFf∆óÉ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'V6ˆ6≤#ÂV6ˆ6≥¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'&ñ÷R#Â&ñ÷RfñFVÛ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'GV&í#ÂGV&ì¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'v6Ú#Ât4ÚEc¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'6V&6Ç"6V∆V7FVCÂvV"6V&6É¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“'ñ˜WGV&R#Âñ˜UGV&R'&˜w6W#¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C‡¢¬ˆFóc‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊7F'C‰˜V‚&ófFR'&˜w6W#¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷¶ˆñ„‰¶ˆñ‚6Ü&VB'&˜w6W#¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç÷'&˜w6W"◊7FGW3„¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2"FF◊vF6Ç÷'&˜w6W"÷f∆∆&6≤ÜñFFV„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊&WG'ìÂ&WG'íñ‚÷6ÜB∆ñW#¬ˆ'WGFˆ„„∆6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷Fó&V7BF&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W"#‰˜V‚6Ü&VB'&˜w6W"ñ‚ÊWrF"(is¬ˆ„¬ˆFóc‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊fñWrÜñFFV„‡¢∆FóbFF◊vF6Ç÷'&˜w6W"÷˜FñˆÁ3‡¢«FF◊vF6Ç÷'&˜w6W"◊&ˆ∆W2ÜñFFV„„¬˜‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊6Ü&RFF◊7G&V“◊&VGìÂ7G&V“FÚ6ÜC¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷∆ñÊ≤ÜñFFV„Â6Ü&R∆ñÊ≥¬ˆ'WGFˆ„‡¢∆FWFñ«2FF◊vF6Ç÷'&˜w6W"÷÷ÊvRÜñFFV„„«7V÷÷'ì‰÷ÊvR6Ú÷Ü˜7G3¬˜7V÷÷'ì‡¢∆FóbFF◊vF6Ç÷'&˜w6W"÷÷V÷&W'3‡¢¬ˆFóc‡¢«FF◊vF6Ç÷'&˜w6W"÷÷ÊvR◊7FGW2&ˆ∆S“'7FGW2#„¬˜‡¢¬ˆFWFñ«3‡¢¬ˆFóc‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç÷'&˜w6W"÷ñÁfóFR◊7FGW3„¬˜‡¢¬ˆFóc‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊6ÜV∆¬ÜñFFV„‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊Fˆˆ∆&#‡¢«7‚6∆73“'vF6Ç◊'Gí◊fó6ñ&ñ∆óGí"FF◊vF6Ç÷'&˜w6W"◊fó6ñ&ñ∆óGí&ˆ∆S“'7FGW2"ÜñFFV„„¬˜7„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷G&r&ñ÷∆&V√“$÷˜fR÷ñÊí◊∆ñW"vóFÇFÜR'&˜r∂Wó2˜"'íG&vvñÊr"ÜñFFV„‰÷˜fS¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊6ó¶R&ñ÷WáÊFVC“'G'VR#Â˜˜WC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊∆íFóF∆S“%&W7V÷R∆ñ&6≤ˆ‚FÜó2FWfñ6RˆÊ«í#Â&W7V÷R◊í7G&V”¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"÷÷VFñ◊Fˆvv∆RÜñFFV‚FóF∆S“%∆í˜"W6RFÜR6Ü&VB÷˜fñRf˜"WfW'ñˆÊR#Â∆íÚW6R÷˜fñS¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊óÂñ7GW&Rñ‚ñ7GW&S¬ˆ'WGFˆ„‡¢∆FWFñ«26∆73“'vF6Ç◊'Gí÷Fó7∆í#„«7V÷÷'ì‰Fó7∆ì¬˜7V÷÷'ì‡¢∆Fób6∆73“'vF6Ç◊'Gí÷Fó7∆í÷˜FñˆÁ2#‡¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆∆&V¬f˜#“'vó&VDáóW&&V’¶ˆˆ“#Â¶ˆˆ”¬ˆ∆&V√‚«6V∆V7BñC“'vó&VDáóW&&V’¶ˆˆ“"FF◊vF6Ç÷'&˜w6W"◊¶ˆˆ”„∆˜Fñˆ‚f«VS“##„S¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„#R#„#RS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„R#„SS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#„sR#„sRS¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#"#„#S¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C‡¢¬ˆFóc„∆6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊˜˜WBF&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W""ÜñFFV„‰˜V‚ñ‚ÊWrF"(is¬ˆ‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷'&˜w6W"◊vñÊF˜rÜñFFV„‰˜V‚ñ‚6W&FRvñÊF˜s¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢¬ˆFWFñ«3‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷'&˜w6W"◊∆ñW"7Gñ∆S“&˜fW&f∆˜s¶ÜñFFV„∑F˜V6Ç÷7Fñˆ„ß‚◊Ç‚◊í#‡¢¬ˆFóc‡¢¬ˆFóc‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç◊ñ˜WGV&S‡¢∆FóbFF◊vF6Ç◊∆ñW"◊6ÜV∆√‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷G&rÜñFFV‚&ñ÷∆&V√“$÷˜fRf∆ˆFñÊr∆ñW#≤W6R'&˜r∂Wó2˜"G&r"7Gñ∆S“'F˜V6Ç÷7Fñˆ„¶ÊˆÊS∂7W'6˜#¶w&#∑W6W"◊6V∆V7C¶ÊˆÊS∂÷&vñ‚◊&ñváC£gÇ#Ó*ÚG&rFÚ÷˜fS¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊˜ÜñFFV‚&ñ◊&W76VC“&f«6R#Ó(ir˜˜WC¬ˆ'WGFˆ„‡¢∆FóbFF◊vF6Ç÷Ü˜7B◊∆ñ&6≤ÜñFFV‚&ˆ∆S“&w&˜W"&ñ÷∆&V√“%6Ü&VB∆ñ&6≤#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF◊vF6Ç◊∆ìÂ∆íf˜"WfW'ñˆÊS¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF◊vF6Ç◊W6RÜñFFV„ÂW6Rf˜"WfW'ñˆÊS¬ˆ'WGFˆ„„¬ˆFóc‡¢∆FóbFF◊vF6Ç◊fñFVÛ‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç◊Fñ÷V∆ñÊRÜñFFV‚7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£GÇ#„«7‚6∆73“&÷WF"FF◊vF6Ç÷6∆ˆ6≥„£Ú£¬˜7„„∆ñÁWBGóS“'&ÊvR"FF◊vF6Ç◊67'V"÷ñ„“#"÷É“#"7FW“#"f«VS“#"&ñ÷∆&V√“%∆ñ&6≤˜6óFñˆ‚"7Gñ∆S“&f∆WÉ£∂÷ñ‚◊vñGFÉ£#„¬ˆFóc‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&W7V÷RÜñFFV„ÂFFÚ&W7V÷R∆ñ&6≥¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊&WG'íÜñFFV„Â&WG'í∆ñ&6≥¬ˆ'WGFˆ„‡¢∆6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊ñ˜WGV&R÷Fó&V7BF&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W""ÜñFFV„ÂvF6Çˆ‚ñ˜UGV&R(is¬ˆ‡¢¬ˆFóc‡¢«&ˆ∆S“'7FGW2"FF◊vF6Ç◊7FGW3„¬˜‡¢«FF◊vF6Ç◊&ˆ∆W3„¬˜‡¢∆FWFñ«2FF◊vF6Ç÷÷ÊvRÜñFFV„„«7V÷÷'ì‰÷ÊvR6Ú÷Ü˜7G3¬˜7V÷÷'ì‡¢∆FóbFF◊vF6Ç÷÷V÷&W'3‡¢¬ˆFóc‡¢¬ˆFWFñ«3‡¢«6∆73“&ÜñÁB"FF◊vF6Ç÷∆ñÊ≤÷ÜñÁCÂ7FRñ˜UGV&R∆ñÊ≤FÚ7F'B'Gí˜"FBóBFÚWÊWáB„¬˜‡¢ ¢∆Fób6∆73“'vF6Ç◊'Gí÷fñV∆B#„∆ñÁWBGóS“'W&¬"∆6VÜˆ∆FW#“%ñ˜UGV&R∆ñÊ≤"&ñ÷∆&V√“%ñ˜UGV&R∆ñÊ≤"FF◊vF6Ç◊W&√‡¢∆Fób6∆73“&÷WF"FF◊vF6Ç÷FB◊7FGW2&ˆ∆S“'7FGW2#„¬ˆFóc‡¢¬ˆFóc‡¢∆Fób6∆73“'vF6Ç◊'Gí÷7FñˆÁ2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF◊vF6Ç◊7F'CÂ7F'B'Gì¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷FBFó6&∆VC‰FBFÚWÊWáC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷¶ˆñ‚ÜñFFV„‰¶ˆñ‚'Gì¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç◊6Ü&RÜñFFV„‰ñÁfóFRFÜó26ÜC¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vF6Ç÷∆ñÊ≤ÜñFFV„Â6Ü&R∆ñÊ≥¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FóbFF◊vF6Ç÷6ˆÁG&ˆ«2ÜñFFV„‡¢«7‚6∆73“'vF6Ç◊'Gí◊6VV≤#„∆ñÁWBGóS“&ÁV÷&W""÷ñ„“#"÷É“#ÉcC"∆6VÜˆ∆FW#“%6V6ˆÊG2"&ñ÷∆&V√“%6VV≤6V6ˆÊG2"FF◊vF6Ç◊6V6ˆÊG3‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊6VV≥Â6VV≥¬ˆ'WGFˆ„„¬˜7„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç◊6∂óÂ6∂ó¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vF6Ç÷VÊC‰VÊB'Gì¬ˆ'WGFˆ„‡¢¬ˆFóc‡¢∆FWFñ«2FF◊vF6Ç◊VWVRÜñFFV„„«7V÷÷'ìÂWÊWáB«7‚FF◊vF6Ç◊VWVR÷6˜VÁB&ñ÷ÜñFFV„“'G'VR#„¬˜7„„¬˜7V÷÷'ì‡¢«6V7Fñˆ‚FF◊vF6Ç÷Ê˜r◊∆ññÊrÜñFFV‚7Gñ∆S“&&˜&FW#£Ç6ˆ∆ñB3#&C6VS∂&˜&FW"◊&FóW3£É∑FFñÊs£áÉ∂÷&vñ„£áÇ#„¬˜6V7Fñˆ„‡¢∆ˆ¬FF◊vF6Ç÷∆ó7B7Gñ∆S“'FFñÊr÷ñÊ∆ñÊR◊7F'C£„g&V“#„¬ˆˆ√‡¢«FF◊vF6Ç÷V◊Gì‰ÊÚfñFV˜2VWVVB„¬˜‡¢¬ˆFWFñ«3‡¢¬ˆFóc‡¢¬ˆFóc‡¢∞¢6ˆÁ7BfñWvW'3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢fñWvW'2Ê6∆74Ê÷S“v÷WFs∞¢fñWvW'2Á6WDGG&ñ'WFRÇvFF◊vF6Ç◊fñWvW"÷6˜VÁBr¬rrì∞¢fñWvW'2ÊÜñFFV„◊G'VS∞¢fñWvW'2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬w7FGW2rì∞¢fñWvW'2Á7Gñ∆RÊ775FWáC“wFFñÊs£GÇ'É∑FWáB÷∆ñv„¶VÊBs∞¢ÜVFW"ÊgFW"áfñWvW'2«ÊV¬ì∞¢6ˆÁ7B∆ófT7FñˆÁ3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂∆ófT7FñˆÁ2ÊFF6WBÊ∆ófT6ÜD7FñˆÁ3◊Fá&VC∂∆ófT7FñˆÁ2ÊÜñFFV„◊G'VS∂∆ófT7FñˆÁ2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶ÊˆÊS∂f∆WÇ◊w&ßw&∂v£gÉ∑FFñÊs£GÇÇs∂ÜVFW"ÊgFW"Ü∆ófT7FñˆÁ2ì∞¢VWVT÷ñ7&˜F6≤ÇÇì”ÁfˆñB&Vg&W6Övó&VD∆ófT∆ó7BÇíì∞¢6ˆÁ7B˜V‰'WGFˆ„◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷˜VÂ“rì∂∆WB÷VFñ÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∂ñbÜ÷VFñ÷VÁRó∂÷VFñ÷VÁRÊñÁ6W'D&Vf˜&RÜ˜V‰'WGFˆ‚∆÷VFñ÷VÁRÁVW'ï6V∆V7F˜"Çr6∆VfT6ÜD'F‚ríì∑ÊV¬ÊÜñFFV„◊G'VS∑–¢6ˆÁ7B÷≥”Ê≥””“v˜V‚sˆ˜V‰'WGFˆ„ßÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç“r∂≤≤u“rí«7FGW3◊C”ÁÇw7FGW2ríÁFWáD6ˆÁFVÁC◊C∞¢6ˆÁ7BFÜVFW$'WGFˆ„◊ÇwFÜVFW"rì∞¢6ˆÁ7BFÜVFW%7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7Gñ∆Rrì∞¢FÜVFW%7Gñ∆RÁFWáD6ˆÁFVÁC÷7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∑˜6óFñˆ„¶fóÜVBñ◊˜'FÁC∂ñÁ6WC£ñ◊˜'FÁC∑vñGFÉ£Rñ◊˜'FÁC∂÷Ç◊vñGFÉ¶ÊˆÊRñ◊˜'FÁC∂ÜVñváC£GfÇñ◊˜'FÁC∂÷Ç÷ÜVñváC¶ÊˆÊRñ◊˜'FÁC∑¢÷ñÊFWÉ£#ñ◊˜'FÁC∂÷&vñ„£ñ◊˜'FÁC∑FFñÊs¶6∆2ÉáÇ≤VÁbá6fR÷&V÷ñÁ6WB◊F˜√ÇííáÇ6∆2ÉáÇ≤VÁbá6fR÷&V÷ñÁ6WB÷&˜GFˆ“√Çííñ◊˜'FÁC∂&6∂w&˜VÊC¢3ììíñ◊˜'FÁC∂˜fW&f∆˜s¶WFÚñ◊˜'FÁC∂&˜Ç◊6ó¶ñÊs¶&˜&FW"÷&˜á“7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∂FF◊vF6Ç◊fñFVı“ñg&÷R∑vñGFÉ£Rñ◊˜'FÁC∂ÜVñváC¶÷ñ‚ÉcVGfÇ√Sb„#Wgríñ◊˜'FÁC∂÷ñ‚÷ÜVñváC£cá“7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∂FF◊vF6Ç÷'&˜w6W"◊∆ñW%“∂ÜVñváC£cVGfÇñ◊˜'FÁC∂÷Ç÷ÜVñváC¶ÊˆÊRñ◊˜'FÁG“7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊Fñ÷V∆ñÊU’∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG÷∞¢FÜVFW%7Gñ∆RÁFWáD6ˆÁFVÁB≥÷ £ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷fˆ∆E’∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷fˆ∆E”¶Ê˜BÖ∂ÜñFFVÂ“ó∂Fó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷&vñ„£–£ß&ˆ˜B&ˆGí7fñWrÊ6ÜB◊vñÊF˜r7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE◊∑˜6óFñˆ„ß&V∆FófRñ◊˜'FÁC∂f∆WÉ¶ÊˆÊRñ◊˜'FÁC∑vñGFÉ£Rñ◊˜'FÁC∂÷ñ‚÷ÜVñváC£ñ◊˜'FÁC∂÷Ç÷ÜVñváC¶ÊˆÊRñ◊˜'FÁC∂˜fW&f∆˜sßfó6ñ&∆Rñ◊˜'FÁC∑FFñÊs£GÇáÇñ◊˜'FÁC∂÷&vñ„£ñ◊˜'FÁC∂&˜Ç◊6ó¶ñÊs¶&˜&FW"÷&˜á–¢7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE“∂FF◊vF6Ç◊ÊV≈“‚¶Ê˜BÖ∂FF◊vF6Ç÷fˆ∆E“≈∂FF◊vF6Ç÷áóW&&V’“≈∂FF◊vF6Ç◊ñ˜WGV&U“≈∂FF◊vF6Ç◊&V6˜fW'ï“≈∂FF◊vF6Ç◊ó÷6ˆÁG&ˆ«5“í¬7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE“∂FF◊vF6Ç÷áóW&&V’“‚¶Ê˜BÖ∂FF◊vF6Ç÷'&˜w6W"◊6ÜV∆≈“í¬7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE“∂FF◊vF6Ç◊ñ˜WGV&U“‚¶Ê˜BÖ∂FF◊vF6Ç◊∆ñW"◊6ÜV∆≈“ó∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE’∂FF◊vF6Ç÷ÊFófR◊ó“∂FF◊vF6Ç÷'&˜w6W"◊6ÜV∆≈◊∑˜6óFñˆ„¶fóÜVBñ◊˜'FÁC∂ñÁ6WC£WFÚWFÚñ◊˜'FÁC∑vñGFÉ¶÷ñ‚É3Ç√ìgríñ◊˜'FÁC∂6∆ó◊FÉ¶ñÁ6WBÉSRì∑ˆñÁFW"÷WfVÁG3¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE’∂FF◊vF6Ç÷ÊFófR◊ó“∂FF◊vF6Ç÷'&˜w6W"◊Fˆˆ∆&%◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷fˆ∆FVE’∂FF◊vF6Ç÷ÊFófR◊ó“∂FF◊vF6Ç÷'&˜w6W"◊6ÜV∆≈“Ávó&VB÷áóW&&V“◊7W&f6W∂ÜVñváC£ÉÇñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWrÊ6ÜB◊vñÊF˜r7vó&VEvF6Ö'Gï∂FF◊FÜVFW%◊∑˜6óFñˆ„¶fóÜVBñ◊˜'FÁC∂ñÁ6WC£ñ◊˜'FÁC∑vñGFÉ£Rñ◊˜'FÁC∂ÜVñváC£GfÇñ◊˜'FÁC∂÷Ç÷ÜVñváC¶ÊˆÊRñ◊˜'FÁC∂˜fW&f∆˜s¶WFÚñ◊˜'FÁC∑¢÷ñÊFWÉ£#ñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∂FF◊vF6Ç÷'&˜w6W"◊∆ñW%◊∂ÜVñváC¶WFÚñ◊˜'FÁC∂÷Ç÷ÜVñváC¶ÊˆÊRñ◊˜'FÁC∑F˜V6Ç÷7Fñˆ„¶ÊˆÊRñ◊˜'FÁC∑ˆñÁFW"÷WfVÁG3¶WFÚñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“Ávó&VB÷áóW&&V“◊7W&f6W∑vñGFÉ£Rñ◊˜'FÁC∂ÜVñváC¶÷ñ‚ÉcVGfÇ√Sb„#Wgríñ◊˜'FÁC∂÷ñ‚÷ÜVñváC£ÉÇñ◊˜'FÁC∑F˜V6Ç÷7Fñˆ„¶ÊˆÊRñ◊˜'FÁC∑ˆñÁFW"÷WfVÁG3¶WFÚñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∂FF◊vF6Ç÷'&˜w6W"◊6ÜV∆≈”¶Ê˜BÖ∂ÜñFFVÂ“í‚∂FF◊vF6Ç÷'&˜w6W"◊Fˆˆ∆&%◊∂Fó7∆ì¶f∆WÇñ◊˜'FÁC∑˜6óFñˆ„ß7Fñ6∑ì∑F˜£∑¢÷ñÊFWÉ£S∂&6∂w&˜VÊC¢3ììì∑FFñÊs£WÇ–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gï∂FF◊FÜVFW%“∂FF◊vF6Ç÷6ˆÁG&ˆ«5”¶Ê˜BÖ∂ÜñFFVÂ“ó∂Fó7∆ì¶f∆WÇñ◊˜'FÁC∂f∆WÇ◊w&ßw&∂v£gá–¶∞¢FÜVFW%7Gñ∆RÁFWáD6ˆÁFVÁB≥÷ ¶&ˆGí‚7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï’∂FF◊vF6Ç÷ÊFófR◊ó“∂FF◊vF6Ç÷'&˜w6W"◊6ÜV∆≈◊∑˜6óFñˆ„¶fóÜVBñ◊˜'FÁC∂ñÁ6WC£WFÚWFÚñ◊˜'FÁC∑vñGFÉ£#ÉÇñ◊˜'FÁC∂ÜVñváC£SáÇñ◊˜'FÁC∂6∆ó◊FÉ¶ñÁ6WBÉSRì∑ˆñÁFW"÷WfVÁG3¶ÊˆÊRñ◊˜'FÁG–¶&ˆGí‚7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï’∂FF◊vF6Ç÷ÊFófR◊ó“Ávó&VB◊vF6Ç÷÷ñÊí÷ÜóG∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¶&ˆGí‚7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï“Ávó&VB◊vF6Ç÷÷ñÊí÷ÜVFW"'WGFˆÂ∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¶&ˆGí‚7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï“∂FF◊vF6Ç◊&V6˜fW'ï”¶Ê˜BÖ∂ÜñFFVÂ“ó∑˜6óFñˆ„ß&V∆FófS∑¢÷ñÊFWÉ£g–¢7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊ó÷6ˆÁG&ˆ«5’∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷6ˆÁG&ˆ«5“'WGFˆÂ∂ÜñFFVÂ“¬7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WE’∂ÜñFFVÂ“¬7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ’∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ”¶Ê˜BÖ∂ÜñFFVÂ“ó∂Fó7∆ì¶f∆WÉ∂ßW7Fñgí÷6ˆÁFVÁC¶6VÁFW#∑FFñÊs£GÇ–¢7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ“'WGFˆÂ∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ“'WGFˆÁ∂÷ñ‚÷ÜVñváC£CGÉ∑vñGFÉ£S∂fˆÁB◊6ó¶S£GÇñ◊˜'FÁC∂fˆÁB◊vVñváC£s–£ß&ˆ˜B&ˆGí7fñWr7vó&VEvF6Ö'Gí∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ“'WGFˆ„£¶&Vf˜&W∂6ˆÁFVÁC¶ÊˆÊRñ◊˜'FÁG–¢7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï“∂FF◊vF6Ç÷Ü˜7B◊∆ñ&6µ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–£ß&ˆ˜B&ˆGí7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊ó÷6ˆÁG&ˆ«5”¶Ê˜BÖ∂ÜñFFVÂ“ó∂Fó7∆ì¶f∆WÇñ◊˜'FÁC∂f∆WÇ◊w&ßw&∂v£GÉ∑FFñÊs£GÇ∑˜6óFñˆ„ß&V∆FófS∑¢÷ñÊFWÉ£g–£ß&ˆ˜B&ˆGí7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊ó÷6ˆÁG&ˆ«5“'WGFˆÁ∂f∆WÉ£WFÛ∂÷ñ‚÷ÜVñváC£CGÉ∑vÜóFR◊76S¶Ê˜&÷«–£ß&ˆ˜B&ˆGí7vó&VEvF6Ö'Gí∂FF◊vF6Ç◊ó÷6ˆÁG&ˆ«5“'WGFˆÂ∂ÜñFFVÂ◊∂Fó7∆ì¶ÊˆÊRñ◊˜'FÁG–¶&ˆGí‚7vó&VEvF6Ö'Gï∂FF◊vF6Ç÷÷ñÊï“Ávó&VB◊vF6Ç÷÷ñÊí÷ÜóG∑¢÷ñÊFWÉ£G–†¶∞¢ÊV¬ÊVÊBáFÜVFW%7Gñ∆Rì∞¢gVÊ7Fñˆ‚6WEFÜVFW"Ü˜V‚ó∞¢ñbÜ˜V‚ó∑6WDvW7GW&T6ˆÁG&ˆ«2Üf«6Rì∑6WE˜Üf«6Rì∂'&˜w6W"ÊFˆ6≤Çì∑–¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF◊FÜVFW"r∆˜V‚ì∞¢FÜVFW$'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ˜V‚íì∞¢FÜVFW$'WGFˆ‚ÁFWáD6ˆÁFVÁC÷˜V„Út&6≤FÚ6ÜBs¢tgV∆¬67&VV‚s∞¢«î6ÜEfñWrÇì∞¢ñbÜ˜V‚bgGóVˆbÊV¬Á6Ü˜u˜˜fW#””“vgVÊ7Fñˆ‚ró∞¢ÊV¬Á6WDGG&ñ'WFRÇw˜˜fW"r¬v÷ÁV¬rì∑G'ó∑ÊV¬Á6Ü˜u˜˜fW"Çì∑÷6F6á∑ÊV¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∑–¢÷V«6RñbáÊV¬ÊÜ4GG&ñ'WFRÇw˜˜fW"ríó∞¢G'ó∂ñbáÊV¬Ê÷F6ÜW2Çsß˜˜fW"÷˜V‚ríóÊV¬ÊÜñFU˜˜fW"Çì∑÷6F6á∑◊ÊV¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∞¢–¢–¢FÜVFW$'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á6WEFÜVFW"ÇÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríì∞¢6ˆÁ7BFÜVFW$W66S÷WfVÁC”Á∂ñbÜWfVÁBÊ∂Wì””“tW66RrbgÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríó6WEFÜVFW"Üf«6Rì∑”∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r«FÜVFW$W66Rì∞¢f˜"Ü6ˆÁ7B∂∂Wí∆∆&V≈“ˆbˆ&¶V7BÊVÁG&ñW2á∑∆ì¢u∆íf˜"WfW'ñˆÊRr«W6S¢uW6Rf˜"WfW'ñˆÊRr«6∂ó¢u6∂ófñFVÚr¬v6ÜB◊fñWrs¢u7vóF6Ç6ÜB˜"fñFVÚ∆ñ˜WBr«FÜVFW#¢uFˆvv∆RgV∆¬67&VV‚r«˜¢u˜˜WB˜"&WGW&‚FÚ6ÜBr¬v'&˜w6W"◊6ó¶Rs¢u˜˜WB˜"&WGW&‚FÚ6ÜBr¬v'&˜w6W"÷÷VFñ◊Fˆvv∆Rs¢u∆í˜"W6RFÜR6Ü&VB÷˜fñRf˜"WfW'ñˆÊRr¬v'&˜w6W"◊ós¢uñ7GW&Rñ‚ñ7GW&Rw“íó∑Ü∂WííÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆∆&V¬ì∑Ü∂WííÁFóF∆S÷∆&V√∑–¢6ˆÁ7B˜FñˆÁ4'WGFˆ„◊Çv˜FñˆÁ2rì∞¢6ˆÁ7B6ÜVWC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∑6ÜVWBÁ6WDGG&ñ'WFRÇvFF◊vF6Ç◊6ÜVWBr¬rrì∑6ÜVWBÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬wvó&VEvF6Ö6ÜVWEFóF∆Rrì∞¢6ÜVWBÊñÊÊW$ÖD‘√÷∆Fób6∆73“'vF6Ç◊6ÜVWB÷ÜVFñÊr#„∆É2ñC“'vó&VEvF6Ö6ÜVWEFóF∆R#ÂvF6Ç'Gì¬ˆÉ3„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6ÜVWB÷6∆˜6R&ñ÷∆&V√“$6∆˜6R˜FñˆÁ2#Ï9s¬ˆ'WGFˆ„„¬ˆFóc„∆Êb6∆73“'vF6Ç◊6ÜVWB◊F'2"&ñ÷∆&V√“%vF6Ç'Gí6V7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊6ÜVWB◊F#“'VWVR#ÂWÊWáC¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊6ÜVWB◊F#“'6V&6Ç#Â7FR∆ñÊ≥¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊6ÜVWB◊F#“'V˜∆R#ÂV˜∆S¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊6ÜVWB◊F#“'6WGFñÊw2#Â6WGFñÊw3¬ˆ'WGFˆ„„¬ˆÊc„∆FóbFF◊6ÜVWB÷6ˆÁFVÁC„¬ˆFócÊ∞¢ÊV¬ÊVÊBá6ÜVWBì∞¢6ˆÁ7B6ÜVWD6ˆÁFVÁC◊6ÜVWBÁVW'ï6V∆V7F˜"Çu∂FF◊6ÜVWB÷6ˆÁFVÁE“rì∞¢6ˆÁ7B6ÜVWDóFV◊3’µ”∞¢gVÊ7Fñˆ‚&W7F˜&U6ÜVWDóFV◊2Çó∞¢f˜"Ü6ˆÁ7B∂ÊˆFR∆÷&∂W"«v4˜VÁ“ˆb6ÜVWDóFV◊2Á7∆ñ6RÉíó∂ñbÜ÷&∂W"Á&VÁDÊˆFRñ÷&∂W"Á&W∆6UvóFÇÜÊˆFRì∂ñbÜÊˆFRÁFtÊ÷S””“tDUDî≈2rñÊˆFRÊ˜V„◊v4˜V„∑–¢6ÜVWD6ˆÁFVÁBÁ&W∆6T6Üñ∆G&V‚Çì∞¢–¢gVÊ7Fñˆ‚6∆˜6UvF6Ö6ÜVWBÇó∞¢&W7F˜&U6ÜVWDóFV◊2Çì∞¢ñbá6ÜVWBÊ˜V‚óG'ó∑6ÜVWBÊ6∆˜6RÇì∑÷6F6á∑6ÜVWBÁ&V÷˜fTGG&ñ'WFRÇv˜V‚rì∑–¢ñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF÷˜FñˆÁ2÷6ˆ∆∆6VBríñ˜FñˆÁ4'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rrì∞¢–¢gVÊ7Fñˆ‚ñÁEvF6Ö6ÜVWBá6V7Fñˆ‚ó∞¢&W7F˜&U6ÜVWDóFV◊2Çì∞¢6ˆÁ7Bñ˜WGV&S“Çwñ˜WGV&RríÊÜñFFV„∞¢ñbÇñ˜WGV&Rbe≤wVWVRr¬w6V&6Çu“ÊñÊ6«VFW2á6V7Fñˆ‚íó6V7Fñˆ„“w6WGFñÊw2s∞¢f˜"Ü6ˆÁ7BF"ˆb6ÜVWBÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6ÜVWB◊F%“ríó∞¢F"ÊÜñFFV„“ñ˜WGV&Rbe≤wVWVRr¬w6V&6Çu“ÊñÊ6«VFW2áF"ÊFF6WBÁ6ÜVWEF"ì∞¢F"Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊráF"ÊFF6WBÁ6ÜVWEF#””◊6V7Fñˆ‚íì∞¢–¢6ˆÁ7BF∂S÷ÊˆFS”Á∞¢ñbÇÊˆFW«¬ÊˆFRÁ&VÁDÊˆFRó&WGW&„∞¢6ˆÁ7B÷&∂W#÷Fˆ7V÷VÁBÊ7&VFT6ˆ÷÷VÁBÇwvF6Ç◊6ÜVWB÷˜&ñvñ‚rì∞¢6ˆÁ7Bv4˜V„÷ÊˆFRÊ˜V„∂ÊˆFRÊ&Vf˜&RÜ÷&∂W"ì∑6ÜVWDóFV◊2ÁW6Çá∂ÊˆFR∆÷&∂W"«v4˜VÁ“ì∑6ÜVWD6ˆÁFVÁBÊVÊBÜÊˆFRì∞¢ñbÜÊˆFRÁFtÊ÷S””“tDUDî≈2rñÊˆFRÊ˜V„◊G'VS∞¢”∞¢ñbá6V7Fñˆ„””“wVWVRró∞¢F∂RáÇwW&¬ríÊ6∆˜6W7BÇrÁvF6Ç◊'Gí÷fñV∆Bríì∞¢F∂RáÇvFBríì∞¢F∂RáÇwVWVRríì∞¢÷V«6Rñbá6V7Fñˆ„””“w6V&6Çró∞¢F∂RáÇwW&¬ríÊ6∆˜6W7BÇrÁvF6Ç◊'Gí÷fñV∆Bríì∑F∂RáÇvFBríÊ6∆˜6W7BÇrÁvF6Ç◊'Gí÷7FñˆÁ2ríì∞¢÷V«6Rñbá6V7Fñˆ„””“wV˜∆Rró∞¢ñbáñ˜WGV&Ró∑F∂RáÇw&ˆ∆W2ríì∑F∂RáÇv÷ÊvRríì∑F∂RáÇw6Ü&Rríì∑F∂RáÇv∆ñÊ≤ríì∑–¢V«6R∑F∂RáÇv'&˜w6W"◊fñWrríì∑F∂RáÇv'&˜w6W"◊&WfñWr÷VFóF˜"ríì∑–¢÷V«6W∞¢F∂RáÇvWáG&÷VFñÚríì∑F∂RáÇvfVVF&6≤ríì∑F∂RáÇw&W˜'Bríì∑F∂RáÇw6˜W&6W2ríì∞¢ñbáñ˜WGV&Ró∑F∂RáÇv¶ˆñ‚ríì∂ñbÇÇv6ˆÁG&ˆ«2ríÊÜñFFV‚ó∑F∂RáÇw6VV≤ríÊ6∆˜6W7BÇrÁvF6Ç◊'Gí◊6VV≤ríì∑F∂RáÇvVÊBríì∑◊–¢V«6R∑F∂RáÇv'&˜w6W"◊¶ˆˆ“ríÊ6∆˜6W7BÇvFWFñ«2ríì∑F∂RáÇv'&˜w6W"◊&WfñWr÷VFóF˜"ríì∑F∂RáÇv'&˜w6W"◊6WGWríì∑–¢6ˆÁ7BWáÊC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂WáÊBÁGóS“v'WGFˆ‚s∂WáÊBÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂WáÊBÁFWáD6ˆÁFVÁC“u6Ü˜r∆¬6ˆÁG&ˆ«2s∂WáÊBÊˆÊ6∆ñ6≥“Çì”Á6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∑6ÜVWD6ˆÁFVÁBÊVÊBÜWáÊBì∞¢–¢ñbÇ6ÜVWDóFV◊2Á6ˆ÷RÇá∂ÊˆFW“ì”‚ÊˆFRÊÜñFFV‚íó∂6ˆÁ7BÊ˜FS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂Ê˜FRÊ6∆74Ê÷S“v÷WFs∂Ê˜FRÁFWáD6ˆÁFVÁC“tÊÚ˜FñˆÁ2fñ∆&∆Rñ‚FÜó26V7Fñˆ‚&ñváBÊ˜r‚s∑6ÜVWD6ˆÁFVÁBÊVÊBÜÊ˜FRì∑–¢–¢gVÊ7Fñˆ‚˜VÂvF6Ö6ÜVWBá6V7Fñˆ„“w6WGFñÊw2ró∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ«¬ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRríó&WGW&„∞¢ñÁEvF6Ö6ÜVWBá6V7Fñˆ‚ì∞¢ñbÇ6ÜVWBÊ˜V‚ó∑G'ó∑6ÜVWBÁ6Ü˜t÷ˆF¬Çì∑÷6F6á∑&W7F˜&U6ÜVWDóFV◊2Çì∑6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∑&WGW&„∑◊–¢˜FñˆÁ4'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬wG'VRrì∞¢–¢6ÜVWBÁVW'ï6V∆V7F˜"Çu∂FF◊6ÜVWB÷6∆˜6U“ríÊˆÊ6∆ñ6≥÷6∆˜6UvF6Ö6ÜVWC∞¢6ÜVWBÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆WfVÁC”Á∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6∆˜6UvF6Ö6ÜVWBÇì∑“ì∞¢6ÜVWBÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∂ñbÜWfVÁBÊ∂Wì””“tW66Rró∂WfVÁBÁ7F˜&˜vFñˆ‚Çì∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6∆˜6UvF6Ö6ÜVWBÇì∑◊“ì∞¢6ÜVWBÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∂ñbÇ6ÜVWBÊ˜V‚ó&W7F˜&U6ÜVWDóFV◊2Çì∑“ì∞¢6ÜVWBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÁF&vWC””◊6ÜVWBó∂6ˆÁ7B#◊6ÜVWBÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂ñbÜWfVÁBÊ6∆ñVÁEÉ«"Ê∆VgG«∆WfVÁBÊ6∆ñVÁEÉÁ"Á&ñváG«∆WfVÁBÊ6∆ñVÁEì«"ÁF˜«∆WfVÁBÊ6∆ñVÁEìÁ"Ê&˜GFˆ“ñ6∆˜6UvF6Ö6ÜVWBÇì∑◊“ì∞¢f˜"Ü6ˆÁ7BF"ˆb6ÜVWBÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6ÜVWB◊F%“ríóF"ÊˆÊ6∆ñ6≥“Çì”ÁñÁEvF6Ö6ÜVWBáF"ÊFF6WBÁ6ÜVWEF"ì∞¢f˜"Ü6ˆÁ7B6Ü˜'F7WBˆbÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WE“ríó6Ü˜'F7WBÊˆÊ6∆ñ6≥“Çì”Ê˜VÂvF6Ö6ÜVWBá6Ü˜'F7WBÊFF6WBÁvF6Ö6ÜVWE6Ü˜'F7WBì∞¢∆WBWFÙfˆ∆FVD˜FñˆÁ3÷f«6S∞¢gVÊ7Fñˆ‚6WD˜FñˆÁ46ˆ∆∆6VBÜ6ˆ∆∆6VB∆fˆ7W3÷f«6Ró∞¢ñbÇ6ˆ∆∆6VBñ6∆˜6UvF6Ö6ÜVWBÇì∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷˜FñˆÁ2÷6ˆ∆∆6VBr∆6ˆ∆∆6VBì∞¢6ˆÁ7B6ˆ◊7C÷6ˆ∆∆6VBbgÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRrì∞¢˜FñˆÁ4'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇ6ˆ∆∆6VBíì∞¢˜FñˆÁ4'WGFˆ‚ÁFWáD6ˆÁFVÁC÷6ˆ◊7CÚ~(∫Ús¶6ˆ∆∆6VCÚu6Ü˜r˜FñˆÁ2)k‚s¢tÜñFR˜FñˆÁ2)kBs∞¢˜FñˆÁ4'WGFˆ‚ÁFóF∆S÷6ˆ◊7CÚuvF6Ç'Gí˜FñˆÁ2s¢rs∞¢f˜"Ü6ˆÁ7B6Ü˜'F7WBˆbÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç◊6ÜVWB◊6Ü˜'F7WE“ríó6Ü˜'F7WBÊÜñFFV„“6ˆ◊7G«¬á6Ü˜'F7WBÊFF6WBÁvF6Ö6ÜVWE6Ü˜'F7WB”“wV˜∆RrbgÇwñ˜WGV&RríÊÜñFFV‚ì∞¢ñbÜ6ˆ∆∆6VBóÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç◊ÊV≈“FWFñ«5∂˜VÂ“ríÊf˜$V6ÇÜFWFñ√”Á∂FWFñ¬Ê˜V„÷f«6S∑“ì∞¢ñbÜfˆ7W2ñ˜FñˆÁ4'WGFˆ‚Êfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢–¢gVÊ7Fñˆ‚WFÙfˆ∆EvF6Ñ˜FñˆÁ2Çó∞¢ñbÜWFÙfˆ∆FVD˜FñˆÁ7««ÇwÊV¬ríÊÜñFFVÁ«¬f∆ñBÇíó&WGW&„∞¢WFÙfˆ∆FVD˜FñˆÁ3◊G'VS∞¢ÊV¬Á6WDGG&ñ'WFRÇvFF◊vF6Ç÷7FófRr¬rrì∞¢ÇvvW7GW&RríÊÜñFFV„÷f«6S∞¢ÇvVÁG'í÷&6≤ríÊÜñFFV„◊G'VS∞¢6WD˜FñˆÁ46ˆ∆∆6VBáG'VRì∞¢«î6ÜEfñWrÇì∞¢–¢˜FñˆÁ4'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂ñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRríbgÊV¬ÊÜ4GG&ñ'WFRÇvFF÷˜FñˆÁ2÷6ˆ∆∆6VBríñ˜VÂvF6Ö6ÜVWBÇì∂V«6R6WD˜FñˆÁ46ˆ∆∆6VBÇÊV¬ÊÜ4GG&ñ'WFRÇvFF÷˜FñˆÁ2÷6ˆ∆∆6VBrí«G'VRì∑”∞¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç◊7G&V“◊∆ññÊrr¬Çì”Á∂ñbÇÇváóW&&V“ríÊÜñFFV‚ñWFÙfˆ∆EvF6Ñ˜FñˆÁ2Çì∑“ì∞¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç◊7G&V“◊&V6˜fW'ír¬Çì”Á∂ñbÇÇváóW&&V“ríÊÜñFFV‚ó∂WFÙfˆ∆FVD˜FñˆÁ3÷f«6S∑6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∑◊“ì∞¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç◊7G&V“÷VÊFVBr¬Çì”Á∂ñbÇÇváóW&&V“ríÊÜñFFV‚ó∂WFÙfˆ∆FVD˜FñˆÁ3÷f«6S∑ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷7FófRrì∑&W6WEvF6ÑvW7GW&W2Çì∑6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∂«î6ÜEfñWrÇì∑◊“ì∞¢∆WB÷ñÊì÷f«6R∆Fó7˜6VC÷f«6S∞¢6ˆÁ7Bf∆ñC“Çì”‚Fó7˜6VBbgÊV¬Êó46ˆÊÊV7FVBbbÜ÷ñÊó««7FFRÊ7FófUFá&VC””◊Fá&VBíbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢gVÊ7Fñˆ‚6WEvF6Ö&V6˜fW'íÜ÷W76vS“rr∆÷ÁV√÷f«6Ró∞¢Çw&V6˜fW'íríÊÜñFFV„“÷W76vS∑Çw&V6˜fW'í÷∆&V¬ríÁFWáD6ˆÁFVÁC÷÷W76vS∑Çw&V6ˆÊÊV7BríÊÜñFFV„“÷ÁV√∑Çw&V6ˆÊÊV7BríÊFó6&∆VC÷f«6S∞¢ñbÜ÷ñÊíó&WVW7DÊñ÷Fñˆ‰g&÷Rá∆6T÷ñÊíì∞¢–¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç÷6ˆÊÊV7Fñˆ‚r∆WfVÁC”Á∂ñbÇÇváóW&&V“ríÊÜñFFV‚bgf∆ñBÇíó6WEvF6Ö&V6˜fW'íÜWfVÁBÊFWFñ¬Ê÷W76vR∆WfVÁBÊFWFñ¬Ê÷ÁV¬ì∑“ì∞¢6ˆÁ7B&W7F˜&T∂Wì÷vó&VCßvF6Ç◊'Gì¢G∑W6W'”¢G∑Fá&VG÷∞¢∆WB6ÜC◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrì∂6ˆÁ7B∆ñ˜WD'WGFˆ„◊Çv6ÜB◊fñWrrì∞¢∆WB6ÜEfñWs÷f«6R∆f∆ˆFñÊt÷ˆFS“rs∞¢6ˆÁ7Bfˆ∆D'WGFˆ„◊Çvfˆ∆Brì∞¢gVÊ7Fñˆ‚6WDfˆ∆FVBÜfˆ∆FVBó∞¢ñbÜfˆ∆FVBbbÇf∆ˆFñÊt÷ˆFW««ÇwÊV¬ríÊÜñFFV‚íó&WGW&„∞¢ñbÜfˆ∆FVBbgÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríó6WEFÜVFW"Üf«6Rì∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç÷fˆ∆FVBr∆fˆ∆FVBì∞¢fˆ∆D'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇfˆ∆FVBíì∞¢fˆ∆D'WGFˆ‚ÁFWáD6ˆÁFVÁC÷fˆ∆FVCÚ~)k‚6Ü˜rvF6Ç'Gí+rr≤Üf∆ˆFñÊt÷ˆFS””“wósÚuñ7GW&Rñ‚ñ7GW&Rs¢u˜˜WBrì¢tÜñFRvF6Ç'Gí)kBs∞¢«î6ÜEfñWrÇì∞¢–¢gVÊ7Fñˆ‚7ñÊ4f∆ˆFñÊt÷ˆFRÇó∞¢6ˆÁ7B÷ˆFS◊ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊órìÚwós¢áÇv'&˜w6W"◊6ÜV∆¬ríÊÜ4GG&ñ'WFRÇvFF÷f∆ˆFñÊrró««Çw∆ñW"◊6ÜV∆¬ríÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrríìÚw˜s¢rs∞¢ñbÜ÷ñÊíóWFFT÷ñÊïóÇì∞¢ñbÜ÷ˆFS””÷f∆ˆFñÊt÷ˆFRó&WGW&„∞¢f∆ˆFñÊt÷ˆFS÷÷ˆFS∂fˆ∆D'WGFˆ‚ÊÜñFFV„“÷ˆFS∞¢6WDfˆ∆FVBÇ÷ˆFRbbÇwÊV¬ríÊÜñFFV‚ì∞¢–¢fˆ∆D'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á6WDfˆ∆FVBÇÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷fˆ∆FVBríì∞¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç÷f∆ˆFñÊr÷6ÜÊvRr«7ñÊ4f∆ˆFñÊt÷ˆFRì∞¢gVÊ7Fñˆ‚«î6ÜEfñWrÇó∞¢6ÜCÚÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç÷6ÜB◊fñWrr¬÷ñÊíbf6ÜEfñWrbbÇwÊV¬ríÊÜñFFV‚bbÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ríbbÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷fˆ∆FVBríbbÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríì∞¢∆ñ˜WD'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ6ÜEfñWríì∞¢∆ñ˜WD'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆6ÜEfñWsÚtWáÊBfñFVÚs¢t÷ñÊñ÷ó¶RfñFVÚf˜"6ÜBrì∞¢∆ñ˜WD'WGFˆ‚ÁFóF∆S÷6ÜEfñWsÚtWáÊBfñFVÚs¢t÷ñÊñ÷ó¶RfñFVÚf˜"6ÜBs∞¢∆ñ˜WD'WGFˆ‚ÁFWáD6ˆÁFVÁC÷6ÜEfñWsÚtWáÊBfñFVÚs¢t6ÜBfñWrs∞¢WFFT6ÜD∂Wñ&ˆ&BÇì∞¢–¢gVÊ7Fñˆ‚6Üˆ˜6UvF6Ñ∆ñ˜WBÜ6ˆ◊7Bó∞¢6ÜEfñWs÷6ˆ◊7C∞¢ñbÜ6ÜEfñWró∑6WE˜Üf«6Rì∂'&˜w6W"ÊFˆ6≤Çì∑–¢«î6ÜEfñWrÇì∞¢–¢∆ñ˜WD'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Ê6Üˆ˜6UvF6Ñ∆ñ˜WBÇ6ÜEfñWrì∞¢6ˆÁ7BvW7GW&S◊ÇvvW7GW&Rrì∞¢∆WBvW7GW&UˆñÁFW#÷ÁV∆¬∆vW7GW&UFFñ÷W#÷ÁV∆¬∆∆7DvW7GW&UF”∞¢6ˆÁ7BvW7GW&Tfñ∆&∆S“Çì”Áf∆ñBÇíbb÷ñÊíbbÇwÊV¬ríÊÜñFFV‚bb6ÜVWBÊ˜V‚bgÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRríbbÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷fˆ∆FVBrì∞¢gVÊ7Fñˆ‚6WDvW7GW&T6ˆÁG&ˆ«2ÜÜñFFV‚ó∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç◊Fˆˆ∆&"÷ÜñFFV‚r∆ÜñFFV‚ì∞¢vW7GW&RÁ6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇÜñFFV‚íì∞¢ÇvvW7GW&R÷∆&V¬ríÁFWáD6ˆÁFVÁC÷ÜñFFV„Úu6Ü˜r6ˆÁG&ˆ«2s¢u∆ñ&6≤6ˆÁG&ˆ«2s∞¢–¢gVÊ7Fñˆ‚6∆V$vW7GW&UFÇó∂6∆V%Fñ÷V˜WBÜvW7GW&UFFñ÷W"ì∂vW7GW&UFFñ÷W#÷ÁV∆√∂∆7DvW7GW&UF”∑–¢gVÊ7Fñˆ‚&W6WEvF6ÑvW7GW&W2Çó∂6∆V$vW7GW&UFÇì∂vW7GW&UˆñÁFW#÷ÁV∆√∑6WDvW7GW&T6ˆÁG&ˆ«2Üf«6Rì∂vW7GW&RÊÜñFFV„◊G'VS∑–¢gVÊ7Fñˆ‚vW7GW&U6ñÊv∆RÇó∞¢ñbÜvW7GW&Tfñ∆&∆RÇíó6WDvW7GW&T6ˆÁG&ˆ«2ÇÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç◊Fˆˆ∆&"÷ÜñFFV‚ríì∞¢–¢gVÊ7Fñˆ‚vW7GW&U&W6ó¶RÜ6ˆ◊7Bó∞¢ñbÇvW7GW&Tfñ∆&∆RÇíó&WGW&„∞¢6WDvW7GW&T6ˆÁG&ˆ«2Üf«6Rì∞¢ñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríó6WEFÜVFW"Üf«6Rì∞¢ñbÜf∆ˆFñÊt÷ˆFRó∑6WE˜Üf«6Rì∂'&˜w6W"ÊFˆ6≤Çì∑–¢6Üˆ˜6UvF6Ñ∆ñ˜WBÜ6ˆ◊7Bì∞¢–¢vW7GW&RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”Á∞¢ñbÇvW7GW&Tfñ∆&∆RÇó«¬WfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢vW7GW&UˆñÁFW#◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ«ì¶WfVÁBÊ6∆ñVÁEí«Fñ÷SßW&f˜&÷Ê6RÊÊ˜rÇó”∞¢G'ó∂vW7GW&RÁ6WEˆñÁFW$6GW&RÜWfVÁBÁˆñÁFW$ñBì∑÷6F6á∑–¢“ì∞¢vW7GW&RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW'Wr∆WfVÁC”Á∞¢6ˆÁ7B7F'C÷vW7GW&UˆñÁFW#∂vW7GW&UˆñÁFW#÷ÁV∆√∞¢ñbÇ7F'G««7F'BÊñB”÷WfVÁBÁˆñÁFW$ñG«¬vW7GW&Tfñ∆&∆RÇíó&WGW&„∞¢6ˆÁ7BGÉ÷WfVÁBÊ6∆ñVÁEÇ◊7F'BÁÇ∆Gì÷WfVÁBÊ6∆ñVÁEí◊7F'BÁí∆V∆6VC◊W&f˜&÷Ê6RÊÊ˜rÇí◊7F'BÁFñ÷S∞¢ñbÑ÷FÇÊ'2ÜGíì„”CRbd÷FÇÊ'2ÜGíì‰÷FÇÊ'2ÜGÇí£„3RbfV∆6VC√ìó∞¢6∆V$vW7GW&UFÇì∂vW7GW&U&W6ó¶RÜGì„ì∑&WGW&„∞¢–¢ñbÑ÷FÇÊáó˜BÜGÇ∆Gíì„'«∆V∆6VC„Só∂6∆V$vW7GW&UFÇì∑&WGW&„∑–¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢ñbÜ∆7DvW7GW&UFbfÊ˜r÷∆7DvW7GW&UF√3ó∞¢6∆V$vW7GW&UFÇì∑6WDvW7GW&T6ˆÁG&ˆ«2Üf«6Rì∑6WEFÜVFW"ÇÊV¬ÊÜ4GG&ñ'WFRÇvFF◊FÜVFW"ríì∑&WGW&„∞¢–¢6∆V$vW7GW&UFÇì∂∆7DvW7GW&UF÷Ê˜s∞¢vW7GW&UFFñ÷W#◊6WEFñ÷V˜WBÇÇì”Á∂6∆V$vW7GW&UFÇì∂vW7GW&U6ñÊv∆RÇì∑“√3ì∞¢“ì∞¢f˜"Ü6ˆÁ7BGóRˆb≤wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ñvW7GW&RÊFDWfVÁD∆ó7FVÊW"áGóR¬Çì”Á∂vW7GW&UˆñÁFW#÷ÁV∆√∑“ì∞¢vW7GW&RÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÊFWFñ√”””ó∂6∆V$vW7GW&UFÇì∂vW7GW&U6ñÊv∆RÇì∑◊“ì∞¢vW7GW&RÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∞¢ñbÇvW7GW&Tfñ∆&∆RÇó«¬≤t'&˜tF˜v‚r¬t'&˜uWu“ÊñÊ6«VFW2ÜWfVÁBÊ∂Wííó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∂6∆V$vW7GW&UFÇì∂vW7GW&U&W6ó¶RÜWfVÁBÊ∂Wì””“t'&˜tF˜v‚rì∞¢“ì∞¢gVÊ7Fñˆ‚&V÷V÷&W%vF6Ö'GíÇó∞¢G'ó∞¢ñbáÇwÊV¬ríÊÜñFFVÁ««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ríó6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∞¢V«6RñbÇÇwñ˜WGV&RríÊÜñFFV‚ó6W76ñˆÂ7F˜&vRÁ6WDóFV“á&W7F˜&T∂Wí¬wñ˜WGV&Rrì∞¢V«6RñbÜ'&˜w6W"ÊÜ5&ˆˆ“Çíbb'&˜w6W"Êó5&ófFRÇíó6W76ñˆÂ7F˜&vRÁ6WDóFV“á&W7F˜&T∂Wí¬váóW&&V“rì∞¢V«6R6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∞¢÷6F6á∑–¢–¢gVÊ7Fñˆ‚6WEvF6Ö'Gî˜V‚Ü˜V‚ó∞¢ñbÜ÷ñÊíó∂ñbÇ˜V‚ñVÊD÷ñÊíÇì∑&WGW&„∑–¢ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚rì∞¢ÇvVÁG'íríÊÜñFFV„◊G'VS∞¢ÇvVÁG'í÷&6≤ríÊÜñFFV„◊G'VS∞¢ÇwÊV¬ríÊÜñFFV„“˜V„∞¢ñbÜ÷VFñ÷VÁRóÊV¬ÊÜñFFV„“˜V„∞¢ñbÇ˜V‚ó∑6WDfˆ∆FVBÜf«6Rì∑6WEFÜVFW"Üf«6Rì∑Çwfˆñ6R◊6∆˜BríÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“rìÚÊ6∆˜6RÇì∑7F˜Çì∑–¢«î6ÜEfñWrÇì∞¢&V÷V÷&W%vF6Ö'GíÇì∞¢–¢6ˆÁ7B'&˜w6W#÷÷˜VÁEvó&VDáóW&&V“á«Fá&VB«f∆ñBì∞¢6ˆÁ7B6∆˜6T'&˜w6W#÷'&˜w6W"Ê6∆˜6S∞¢6ˆÁ7Bfˆñ6T'WGFˆ„◊Çwfˆñ6Rrí«fˆ«V÷S◊Çwfˆ«V÷Rrì∞¢6ˆÁ7B÷˜fñUfˆ«V÷T∂Wì÷vó&VCßvF6Ç÷÷˜fñR◊fˆ«V÷S¢G∑W6W'÷∞¢G'ó∂6ˆÁ7B7F˜&VC÷∆ˆ6≈7F˜&vRÊvWDóFV“Ü÷˜fñUfˆ«V÷T∂Wíì∂ñbá7F˜&VB”÷ÁV∆¬bdÁV÷&W"Êó4fñÊóFRÑÁV÷&W"á7F˜&VBííófˆ«V÷RÁf«VS’7G&ñÊrÑ÷FÇÊ÷ÇÉƒ÷FÇÊ÷ñ‚ÉƒÁV÷&W"á7F˜&VBíííì∑÷6F6á∑–¢'&˜w6W"Á6WEfˆ«V÷RÑÁV÷&W"áfˆ«V÷RÁf«VRíÛì∞¢fˆñ6T'WGFˆ‚ÊÜñFFV„“≤vw&˜Wr¬v6ˆ÷◊VÊóGíu“ÊñÊ6«VFW2á'GïFá&VCÚÊ∂ñÊBì∞¢fˆñ6T'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7BWÜó7FñÊs◊Çwfˆñ6R◊6∆˜BríÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“rì∞¢ñbÜWÜó7FñÊró∂WÜó7FñÊrÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rìÚÊfˆ7W2Çì∑&WGW&„∑–¢ñbÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’“ríó∑Fˆ7BÇt6∆˜6RFÜR7W'&VÁB∆ófR&ˆˆ“&Vf˜&R¶ˆñÊñÊrvF6Ç'Gífˆñ6R6ÜB‚rì∑&WGW&„∑–¢˜VÂvó&VDw&˜W÷VFñáFá&VB«∑vF6Ö6∆˜CßÇwfˆñ6R◊6∆˜Bró“ì∞¢”∞¢∆WB÷˜fñTvñ„”∆÷˜fñU&V6˜fW'ïFñ÷W#÷ÁV∆√∞¢gVÊ7Fñˆ‚VffV7FófT÷˜fñUfˆ«V÷RÇó∑&WGW&‚vó&VDVFñÙVÊ&∆VBÇìÙ÷FÇÁ&˜VÊBÑÁV÷&W"áfˆ«V÷RÁf«VRí¶÷˜fñTvñ‚ì£∑–¢gVÊ7Fñˆ‚WFFT÷˜fñUfˆ«V÷RÇó∞¢6ˆÁ7BVffV7FófS÷VffV7FófT÷˜fñUfˆ«V÷RÇì∞¢ñbá&VGíbg∆ñW"ó∑G'ó∑∆ñW"Á6WEfˆ«V÷RÜVffV7FófRì∑÷6F6á∑◊–¢'&˜w6W"Á6WEfˆ«V÷RÜVffV7FófRÛì∞¢–¢gVÊ7Fñˆ‚7F˜÷˜fñU&V6˜fW'íÇó∂ñbÜ÷˜fñU&V6˜fW'ïFñ÷W"”÷ÁV∆¬ó∂6∆V$ñÁFW'f¬Ü÷˜fñU&V6˜fW'ïFñ÷W"ì∂÷˜fñU&V6˜fW'ïFñ÷W#÷ÁV∆√∑◊–¢Çwfˆñ6R◊6∆˜BríÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç◊fˆñ6R◊7V∂ñÊrr∆WfVÁC”Á∞¢7F˜÷˜fñU&V6˜fW'íÇì∞¢ñbÜWfVÁBÊFWFñ√””◊G'VRó∂÷˜fñTvñ„“„3S∑WFFT÷˜fñUfˆ«V÷RÇì∑&WGW&„∑–¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ«∆÷˜fñTvñ„„”ó∂÷˜fñTvñ„”∑WFFT÷˜fñUfˆ«V÷RÇì∑&WGW&„∑–¢6ˆÁ7BñÊóFñƒvñ„÷÷˜fñTvñ‚«7F'C◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢÷˜fñU&V6˜fW'ïFñ÷W#◊6WDñÁFW'f¬ÇÇì”Á∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFV‚ó∑7F˜÷˜fñU&V6˜fW'íÇì∂÷˜fñTvñ„”∑&WGW&„∑–¢6ˆÁ7B&ˆw&W73‘÷FÇÊ÷ñ‚É¬áW&f˜&÷Ê6RÊÊ˜rÇí◊7F'BíÛCì∞¢÷˜fñTvñ„÷ñÊóFñƒvñ‚≤É÷ñÊóFñƒvñ‚íß&ˆw&W73∞¢WFFT÷˜fñUfˆ«V÷RÇì∞¢ñbá&ˆw&W73”””ó7F˜÷˜fñU&V6˜fW'íÇì∞¢“√Éì∞¢“ì∞¢fˆ«V÷RÊˆÊñÁWC“Çì”Á∞¢G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“Ü÷˜fñUfˆ«V÷T∂Wí«fˆ«V÷RÁf«VRì∑÷6F6á∑–¢WFFT÷˜fñUfˆ«V÷RÇì∞¢”∞¢Çw&W˜'BríÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7Bó5ñ˜UGV&S“Çwñ˜WGV&RríÊÜñFFV„∞¢6ˆÁ7B6W76ñˆ„÷ó5ñ˜UGV&S˜&˜sÚÊ7W'&VÁEˆóFV”¢Ç'&˜w6W"Êó5&ófFRÇíbf'&˜w6W"Á6W76ñˆ‰ñBÇíì∞¢ñbÇ6W76ñˆ‚ó∑Fˆ7BÇt¶ˆñ‚‚7FófR6Ü&VBvF6Ç'Gí&Vf˜&R&W˜'FñÊróB‚rì∑&WGW&„∑–¢6ˆÁ7B∂ñÊC÷ó5ñ˜UGV&SÚwvF6Ö˜ñ˜WGV&Rs¢wvF6ÖˆáóW&&V“s∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&W˜'BvF6Ç'Gír¬s«Â&W˜'G2vÚ&ófFV«íFÚtï$TBF÷ñÊó7G&F˜'2‚FW67&ñ&RvÜBÜVÊVC≤FÚÊ˜BF˜vÊ∆ˆB¬67&VVÁ6Ü˜B˜"&VFó7G&ñ'WFR7W7V7FVBñ∆∆Vv¬÷FW&ñ¬‚ñ˜R6‚∆VfRFÜR'Gíñ÷÷VFñFV«í„¬˜„∆f˜&”‚r∂f∆u&V6ˆ‰÷&∑WÇí≤s«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊB&W˜'C¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí∆fVVF&6≥÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí«7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∂ñbá7V&÷óBÊFó6&∆VG««7FFRÁW6W#ÚÊñB”◊W6W"ó&WGW&„∞¢6ˆÁ7B&V6ˆ„÷f∆u&V6ˆÂf«VRÜf˜&“ì∂ñbÇ&V6ˆ‚ó&WGW&„∞¢7V&÷óBÊFó6&∆VC◊G'VS∂fVVF&6≤ÁFWáD6ˆÁFVÁC“u6VÊFñÊr&W˜'N(
bs∞¢G'ó∂6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çwvó&VE˜7V&÷óEˆWáFVÊFVEˆf∆rr«∑ˆ∂ñÊC¶∂ñÊB«ˆñCß6W76ñˆ‚«˜&V6ˆ„ß&V6ˆ‚«˜67&VVÁ6Ü˜C¶ÁV∆«“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∂Fñ∆ˆrÊ6∆˜6RÇì∑Fˆ7BÇuvF6Ç'Gí&W˜'FVBFÚtï$TBF÷ñÊó7G&F˜'2‚rì∂ñbáf∆ñBÇíó6WEvF6Ö'Gî˜V‚Üf«6Rì∑–¢6F6ÇÜW'&˜"ó∂ñbÜFñ∆ˆrÊ˜V‚ñfVVF&6≤ÁFWáD6ˆÁFVÁC÷W'&˜"Ê6ˆFS””“s#3SRsÚuñ˜R«&VGí&W˜'FVBFÜó2'Gí6ˆÁFVÁB‚s¶W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∑7V&÷óBÊFó6&∆VC÷f«6S∑–¢”∞¢”∞¢6ˆÁ7B6Ü&T'&˜w6W#◊Çv'&˜w6W"◊6Ü&Rrì∞¢6Ü&T'&˜w6W"ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇf∆ñBÇó««6Ü&T'&˜w6W"ÊFó6&∆VBó&WGW&„∞¢6ˆÁ7BfVVF&6≥◊Çv'&˜w6W"÷ñÁfóFR◊7FGW2rì∞¢ñbÇ'&˜w6W"ÊÜ5&ˆˆ“Çíó∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u7F'B˜"¶ˆñ‚6Ü&VB'&˜w6W"&Vf˜&RñÁfóFñÊrFÜó26ÜB‚s∞¢&WGW&„∞¢–¢6ˆÁ7B&ófFU6WGW÷'&˜w6W"Êó5&ófFRÇì∞¢ñbá&ófFU6WGWbbvóBvó&VDFñ∆ˆrÇt÷∂R7W&Rñ˜W"fñFVÚó2ˆ‚67&VV‚ÊBÁí6ñv‚÷ñ‚¬66˜VÁB¬˜"ñ÷VÁB67&VVÁ2&R6∆˜6VB‚ˆÊ6Rñ˜R7G&V“¬6ÜB÷V÷&W'26‚6VRFÜR'&˜w6W"‚r«∂ÜVFñÊs¢u7G&V“FÚ6ÜBr∆66WD∆&V√¢u7F'B7G&V÷ñÊrr∆FÊvW#¶f«6W“íó&WGW&„∞¢ñbÇf∆ñBÇó««6Ü&T'&˜w6W"ÊFó6&∆VG«¬'&˜w6W"ÊÜ5&ˆˆ“Çó«∆'&˜w6W"Êó5&ófFRÇí”◊&ófFU6WGWó&WGW&„∞¢6Ü&T'&˜w6W"ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbá&ófFU6WGWó∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u6Ü&ñÊrFÜR'&˜w6W.(
bs∞¢ñbÇvóB'&˜w6W"Ê6ˆÊÊV7BÇw6Ü&Rríó&WGW&„∞¢–¢ñbÇf∆ñBÇó«∆÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u6VÊFñÊrñÁfóFFñˆÓ(
bs∞¢6Ü&T'&˜w6W"ÊFó6&∆VC÷f«6S∞¢6ˆÁ7B6VÁC÷vóB6VÊD6ÜD&ˆGíÖtï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDR«6Ü&T'&˜w6W"ì∞¢ñbáf∆ñBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC◊6VÁ@¢ÚtñÁfóFFñˆ‚˜7FVB‚6ÜB÷V÷&W'26‚F¶ˆñ‚vF6Ç'Gíñ‚FÜR÷W76vR‚p¢¢uFÜR'&˜w6W"ó26Ü&VB‚FñÁfóFRFÜó26ÜBFÚ&WG'í˜7FñÊrFÜRñÁfóFFñˆ‚‚s∞¢÷6F6ÇÜW'&˜"ó∞¢ñbáf∆ñBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B˜7BFÜRñÁfóFFñˆ„¢r∂W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∑6Ü&T'&˜w6W"ÊFó6&∆VC÷f«6S∑–¢”∞¢6ˆÁ7Bñ˜WGV&Ufó6ñ&∆S“Çì”Áf∆ñBÇíbbÇwÊV¬ríÊÜñFFV‚bbÇwñ˜WGV&RríÊÜñFFV„∞¢∆WB∆ñW#÷ÁV∆¬«&VGì÷f«6R∆¶ˆñÊVC÷f«6R«&˜s÷ÁV∆¬∆ñÁFW'f√÷ÁV∆¬∆vVÊW&Fñˆ„”∞¢6ˆÁ7BfVVF&6µÊV√◊ÇvfVVF&6≤rí«f˜FT'WGFˆ„◊Çwf˜FRrí«f˜FT6˜VÁC◊Çwf˜FR÷6˜VÁBrì∞¢6ˆÁ7BV÷ˆ¶ó3÷ÊWr6WBÖ≤~)⁄N˚àÚr¬	˘à"r¬	˘JRr¬	˘ãr¬	˘Úr¬	˘ä"u“ì∞¢∆WBfVVF&6¥∂Wì“rr∆fVVF&6¥'W7ì÷f«6R∆fVVF&6µf˜FVC÷f«6R«6VVÂ&V7FñˆÁ3÷ÊWr6WBÇí«&V7Fñˆ‰˜fW&∆ì÷ÁV∆¬∆∆7E&V7Fñˆ„”∞¢6ˆÁ7BÜñFU&V7FñˆÁ4∂Wì÷vó&VCßvF6Ç÷ÜñFR◊&V7FñˆÁ3¢G∑W6W'÷∆ÜñFU&V7FñˆÁ3◊ÇvÜñFR◊&V7FñˆÁ2rì∞¢G'ó∂ÜñFU&V7FñˆÁ2Ê6ÜV6∂VC÷∆ˆ6≈7F˜&vRÊvWDóFV“ÜÜñFU&V7FñˆÁ4∂Wíì””“vˆ‚s∑÷6F6á∑–¢ÜñFU&V7FñˆÁ2ÊˆÊ6ÜÊvS“Çì”Á∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“ÜÜñFU&V7FñˆÁ4∂Wí∆ÜñFU&V7FñˆÁ2Ê6ÜV6∂VCÚvˆ‚s¢vˆfbrì∑÷6F6á∑÷ñbÜÜñFU&V7FñˆÁ2Ê6ÜV6∂VBó∑&V7Fñˆ‰˜fW&∆ìÚÁ&V÷˜fRÇì∑&V7Fñˆ‰˜fW&∆ì÷ÁV∆√∑◊”∞¢6ˆÁ7B7ˆñ∆W$f˜&”◊Çw7ˆñ∆W"÷f˜&“rí«7ˆñ∆W%FWáC◊Çw7ˆñ∆W"◊FWáBrì∞¢7ˆñ∆W$f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇf∆ñBÇó«∆÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VG«¬fVVF&6µ6W76ñˆ‚Çíó&WGW&„∞¢6ˆÁ7B&ˆGì◊7ˆñ∆W%FWáBÁf«VRÁG&ñ“Çí∆'WGFˆ„◊7ˆñ∆W$f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rì∞¢ñbÇ&ˆGó«∆&ˆGíÊ∆VÊwFÉ„S«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢ñbÜvóB6VÊD6ÜD&ˆGíÖtï$TEıtD4Öı5ÙîƒU%ı$TdïÇ∂&ˆGí∆'WGFˆ‚íó∑7ˆñ∆W%FWáBÁf«VS“rs∑Çw7ˆñ∆W"÷˜FñˆÁ2ríÊ˜V„÷f«6S∑–¢”∞¢6ˆÁ7B˜7E&V7Fñˆ„◊Çw˜7B◊&V7Fñˆ‚rì∞¢˜7E&V7Fñˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbá˜7E&V7Fñˆ‚ÊFó6&∆VG«¬f∆ñBÇó«∆÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VG«∆fVVF&6µ6W76ñˆ‚ÇìÚÁ&˜fñFW"”“wñ˜WGV&Rw«¬&VGó«¬∆ñW'«∆∆ˆFVDóFV“”◊&˜sÚÊ7W'&VÁEˆóFV“ó&WGW&„∞¢∆WB6V6ˆÊG3∑G'ó∑6V6ˆÊG3‘÷FÇÊf∆ˆ˜"á∆ñW"ÊvWD7W'&VÁEFñ÷RÇíì∑÷6F6á∑&WGW&„∑–¢6ˆÁ7BV÷ˆ¶ì◊ÇwFñ÷VB÷V÷ˆ¶íríÁf«VS∂ñbÇV÷ˆ¶ó2ÊÜ2ÜV÷ˆ¶íó«¬ÁV÷&W"Êó4fñÊóFRá6V6ˆÊG2ó««6V6ˆÊG3√««6V6ˆÊG3„ÉcCó&WGW&„∞¢6ˆÁ7B7F◊◊6V6ˆÊG3„”3cÙ÷FÇÊf∆ˆ˜"á6V6ˆÊG2Û3cí≤s¢rµ7G&ñÊrÑ÷FÇÊf∆ˆ˜"á6V6ˆÊG2ÛcíScíÁE7F'BÉ"¬srí≤s¢rµ7G&ñÊrá6V6ˆÊG2ScíÁE7F'BÉ"¬srì§÷FÇÊf∆ˆ˜"á6V6ˆÊG2Ûcí≤s¢rµ7G&ñÊrá6V6ˆÊG2ScíÁE7F'BÉ"¬srì∞¢vóB6VÊD6ÜD&ˆGíÇuvF6Ç'Gí+rr∑7F◊≤rr∂V÷ˆ¶í«˜7E&V7Fñˆ‚ì∞¢”∞¢gVÊ7Fñˆ‚fVVF&6µ6W76ñˆ‚Çó∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rró&WGW&‚ÁV∆√∞¢ñbÇÇwñ˜WGV&RríÊÜñFFV‚bf¶ˆñÊVBbg&VGíbg&˜sÚÊ7W'&VÁEˆóFV“ó&WGW&‚∑&˜fñFW#¢wñ˜WGV&Rr«6W76ñˆ„ß&˜rÊ7W'&VÁEˆóFV◊”∞¢ñbÇÇváóW&&V“ríÊÜñFFV‚bf'&˜w6W"Êó57G&V÷ñÊrÇíbb'&˜w6W"Êó5&ófFRÇíbf'&˜w6W"Á6W76ñˆ‰ñBÇíó&WGW&‚∑&˜fñFW#¢váóW&&V“r«6W76ñˆ„¶'&˜w6W"Á6W76ñˆ‰ñBÇó”∞¢&WGW&‚ÁV∆√∞¢–¢gVÊ7Fñˆ‚&W6WDfVVF&6≤Çó∞¢fVVF&6¥∂Wì“rs∂fVVF&6µf˜FVC÷f«6S∑6VVÂ&V7FñˆÁ2Ê6∆V"Çì∑&V7Fñˆ‰˜fW&∆ìÚÁ&V÷˜fRÇì∑&V7Fñˆ‰˜fW&∆ì÷ÁV∆√∞¢fVVF&6µÊV¬ÊÜñFFV„◊G'VS∂fVVF&6µÊV¬Á7Gñ∆RÊFó7∆ì“vÊˆÊRs∑f˜FT6˜VÁBÁFWáD6ˆÁFVÁC“rs∑f˜FT'WGFˆ‚ÊFó6&∆VC÷f«6S∑f˜FT'WGFˆ‚ÁFWáD6ˆÁFVÁC“uf˜FRFÚ6∂ós∞¢–¢gVÊ7Fñˆ‚6Ü˜u&V7Fñˆ‚ÜV÷ˆ¶í«&˜fñFW"ó∞¢ñbÇV÷ˆ¶ó2ÊÜ2ÜV÷ˆ¶íó«∆ÜñFU&V7FñˆÁ2Ê6ÜV6∂VBó&WGW&„∞¢6ˆÁ7B7W&f6S◊á&˜fñFW#””“wñ˜WGV&RsÚwfñFVÚs¢v'&˜w6W"◊∆ñW"rì∞¢ñbÇ7W&f6Ró&WGW&„∞¢ñbÇ&V7Fñˆ‰˜fW&∆ó««&V7Fñˆ‰˜fW&∆íÁ&VÁDÊˆFR”◊7W&f6Ró∞¢&V7Fñˆ‰˜fW&∆ìÚÁ&V÷˜fRÇì∑&V7Fñˆ‰˜fW&∆ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢&V7Fñˆ‰˜fW&∆íÁ6WDGG&ñ'WFRÇv&ñ÷ÜñFFV‚r¬wG'VRrì∞¢&V7Fñˆ‰˜fW&∆íÁ7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶'6ˆ«WFS∂ñÁ6WC£∂˜fW&f∆˜s¶ÜñFFV„∑ˆñÁFW"÷WfVÁG3¶ÊˆÊS∑¢÷ñÊFWÉ£s∞¢ñbÜvWD6ˆ◊WFVE7Gñ∆Rá7W&f6RíÁ˜6óFñˆ„””“w7FFñ2ró7W&f6RÁ7Gñ∆RÁ˜6óFñˆ„“w&V∆FófRs∞¢7W&f6RÊVÊBá&V7Fñˆ‰˜fW&∆íì∞¢–¢ñbá&V7Fñˆ‰˜fW&∆íÊ6Üñ∆G&V‚Ê∆VÊwFÉ„”"ó&V7Fñˆ‰˜fW&∆íÊfó'7D6Üñ∆BÁ&V÷˜fRÇì∞¢6ˆÁ7BV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂V¬ÁFWáD6ˆÁFVÁC÷V÷ˆ¶ì∂V¬Á7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶'6ˆ«WFS∂&˜GFˆ”£ÇS∂∆VgC¢r¥÷FÇÁ&˜VÊBÉ"¥÷FÇÁ&ÊFˆ“Çí£s"í≤rS∂fˆÁB◊6ó¶S£3'É∑FWáB◊6ÜF˜s£'ÇWÇ3∑ˆñÁFW"÷WfVÁG3¶ÊˆÊRs∞¢&V7Fñˆ‰˜fW&∆íÊVÊBÜV¬ì∞¢6ˆÁ7B&VGV6VC÷÷F6Ñ÷VFñÇrá&VfW'2◊&VGV6VB÷÷˜Fñˆ„¢&VGV6RíríÊ÷F6ÜW3∞¢6ˆÁ7Bg&÷W3◊&VGV6VCı∑∂˜6óGì£“«∂˜6óGì£’”•∑∑G&Á6f˜&”¢wG&Á6∆FUíÉí66∆RÇ„íír∆˜6óGì£“«∑G&Á6f˜&”¢wG&Á6∆FUíÇ”Çí66∆RÉ„#Rír∆˜6óGì£’”∞¢V¬ÊÊñ÷FSÚ‚Üg&÷W2«∂GW&Fñˆ„£c∆fñ∆√¢vf˜'v&G2w“ì∑6WEFñ÷V˜WBÇÇì”ÊV¬Á&V÷˜fRÇí√sì∞¢–¢7ñÊ2gVÊ7Fñˆ‚WFFTfVVF&6≤Ü7Fñˆ‰Ê÷S“wˆ∆¬r∆V÷ˆ¶ì÷ÁV∆¬ó∞¢6ˆÁ7B7W'&VÁC÷fVVF&6µ6W76ñˆ‚Çì∞¢ñbÇ7W'&VÁBó∑&W6WDfVVF&6≤Çì∑&WGW&„∑–¢6ˆÁ7B∂Wì÷7W'&VÁBÁ&˜fñFW"≤s¢r∂7W'&VÁBÁ6W76ñˆ„∞¢ñbÜ∂Wí”÷fVVF&6¥∂Wíó∑&W6WDfVVF&6≤Çì∂fVVF&6¥∂Wì÷∂Wì∑–¢fVVF&6µÊV¬ÊÜñFFV„÷f«6S∂fVVF&6µÊV¬Á7Gñ∆RÊFó7∆ì“vf∆WÇs∞¢f˜FT'WGFˆ‚ÊÜñFFV„÷7W'&VÁBÁ&˜fñFW"”“wñ˜WGV&Rs∑f˜FT6˜VÁBÊÜñFFV„◊f˜FT'WGFˆ‚ÊÜñFFV„∞¢ÇwFñ÷VB◊&V7Fñˆ‚ríÊÜñFFV„÷7W'&VÁBÁ&˜fñFW"”“wñ˜WGV&Rs∞¢ñbÜfVVF&6¥'W7ó«∆7Fñˆ‰Ê÷S””“wf˜FRrbffVVF&6µf˜FVBó&WGW&„∞¢ñbÜ7Fñˆ‰Ê÷S””“w&V7Bró∂ñbÑFFRÊÊ˜rÇí÷∆7E&V7Fñˆ„√#ó&WGW&„∂∆7E&V7Fñˆ„‘FFRÊÊ˜rÇì∑–¢fVVF&6¥'W7ì◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6ÖˆfVVF&6µˆ7Fñˆ‚r«∑FñCßFá&VB«&˜fñFW%ˆÊ÷S¶7W'&VÁBÁ&˜fñFW"∆WáV7FVE˜6W76ñˆ„¶7W'&VÁBÁ6W76ñˆ‚∆7FñˆÂˆÊ÷S¶7Fñˆ‰Ê÷R∆V÷ˆ¶ó“ì∞¢6ˆÁ7B∆FW7C÷fVVF&6µ6W76ñˆ‚Çì∞¢ñbÇ∆FW7G«∆∆FW7BÁ&˜fñFW"≤s¢r∂∆FW7BÁ6W76ñˆ‚”÷∂Wó«∆fVVF&6¥∂Wí”÷∂Wíó&WGW&„∞¢ñbÜW'&˜'«¬FFó∂ñbÜ7Fñˆ‰Ê÷R”“wˆ∆¬róFˆ7BÇu'Gí&V7FñˆÁ2&RFV◊˜&&ñ«íVÊfñ∆&∆R‚rì∑&WGW&„∑–¢fVVF&6µf˜FVC“FFÁf˜FVC∑f˜FT'WGFˆ‚ÊFó6&∆VC÷fVVF&6µf˜FVC∑f˜FT'WGFˆ‚ÁFWáD6ˆÁFVÁC÷fVVF&6µf˜FVCÚuf˜FVB)…2s¢uf˜FRFÚ6∂ós∞¢ñbÜ7W'&VÁBÁ&˜fñFW#””“wñ˜WGV&Rró∂6ˆÁ7Bf˜FW3‘ÁV÷&W"ÜFFÁf˜FW2í«fñWvW'3‘ÁV÷&W"ÜFFÁfñWvW'2ì∑f˜FT6˜VÁBÁFWáD6ˆÁFVÁC‘ÁV÷&W"Êó4fñÊóFRáf˜FW2íbdÁV÷&W"Êó4fñÊóFRáfñWvW'2ì˜f˜FW2≤rˆbr∑fñWvW'2≤rf˜FVBFÚ6∂ór≤áfñWvW'3„ÚrÇr¥÷FÇÊ÷ñ‚Éƒ÷FÇÁ&˜VÊBáf˜FW2˜fñWvW'2£íí≤rRís¢rrì¢rs∑–¢f˜"Ü6ˆÁ7B&V7Fñˆ‚ˆbÜFFÁ&V7FñˆÁ7«≈µ“íó∞¢ñbÇ&V7Fñˆ‚ÊñG««6VVÂ&V7FñˆÁ2ÊÜ2á&V7Fñˆ‚ÊñBíñ6ˆÁFñÁVS∞¢6VVÂ&V7FñˆÁ2ÊFBá&V7Fñˆ‚ÊñBì∑6Ü˜u&V7Fñˆ‚á&V7Fñˆ‚ÊV÷ˆ¶í∆7W'&VÁBÁ&˜fñFW"ì∞¢–¢ñbá6VVÂ&V7FñˆÁ2Á6ó¶S„Só6VVÂ&V7FñˆÁ3÷ÊWr6WBÖ≤‚‚Á6VVÂ&V7FñˆÁ5“Á6∆ñ6RÇ”#Síì∞¢÷6F6á∂ñbÜ7Fñˆ‰Ê÷R”“wˆ∆¬rbgf∆ñBÇíóFˆ7BÇu'Gí&V7FñˆÁ2&RFV◊˜&&ñ«íVÊfñ∆&∆R‚rì∑÷fñÊ∆«ó∂fVVF&6¥'W7ì÷f«6S∑–¢–¢fVVF&6µÊV¬ÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç◊&V7E“ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Á∂6ˆÁG&ˆ¬ÊˆÊ6∆ñ6≥“Çì”ÁfˆñBWFFTfVVF&6≤Çw&V7Br∆6ˆÁG&ˆ¬ÊFF6WBÁvF6Ö&V7Bì∑“ì∞¢f˜FT'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”ÁfˆñBWFFTfVVF&6≤Çwf˜FRrì∞¢6ˆÁ7BfVVF&6µFñ÷W#◊6WDñÁFW'f¬ÇÇì”ÁfˆñBWFFTfVVF&6≤Çí√#ì∞¢∆WB◊WFVE∆ñW#÷ÁV∆√∞¢gVÊ7Fñˆ‚«ïvF6ÑVFñÚÇó∞¢ñbÇ&VGó«¬∆ñW"ó&WGW&„∞¢ñbÇvó&VDVFñÙVÊ&∆VBÇíbb∆ñW"Êó4◊WFVBÇíó∑∆ñW"Ê◊WFRÇì∂◊WFVE∆ñW#◊∆ñW#∑–¢V«6Rñbávó&VDVFñÙVÊ&∆VBÇíbf◊WFVE∆ñW#””◊∆ñW"ó∂◊WFVE∆ñW#÷ÁV∆√∑∆ñW"ÁV‰◊WFRÇì∑–¢–¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷÷VFñÚ÷6ÜÊvRr¬Çì”Á∑WFFT÷˜fñUfˆ«V÷RÇì∂«ïvF6ÑVFñÚÇì∑“ì∞¢∆WB∆ˆFVDóFV”÷ÁV∆¬«∆ñVDóFV”÷ÁV∆¬∆∆ñVE&Wfó6ñˆ„÷ÁV∆¬∆'W7ì÷f«6R«&VFñÊs÷ÁV∆¬«&VÊFW&VEVWVS“rr«&VÊFW&VD÷V÷&W'3“rr«&V6˜fW'ïVÊFñÊs÷f«6S∞¢∆WB6Ê6Ü˜DWˆ6É”«6Ê6Ü˜Dfñ«W&W3”∆ÊWáE6Ê6Ü˜E&WG'ì”«ˆ∆∆ñÊs÷ÁV∆¬«&V6˜fW'ïfW'6ñˆ„”∞¢gVÊ7Fñˆ‚&WVW7Eñ˜UGV&U&V6˜fW'íÇó∑&V6˜fW'ïVÊFñÊs◊G'VS∑&V6˜fW'ïfW'6ñˆ‚≤≥∑–¢∆WBVÊFñÊt∆ñÊ¥FC÷ÁV∆¬«VÊFñÊu6Ü&VE∆ì÷ÁV∆√∞¢∆WB∆ñ&6µ&ˆw&W73÷ÁV∆¬«∆ñ&6¥W'&˜#÷ÁV∆¬∆WF˜∆î&∆ˆ6∂VC÷f«6S∞¢6ˆÁ7B6‰6ˆÁG&ˆ√“Çì”‚&˜rbbá&˜rÊÜ˜7EˆñC””◊W6W'««&˜rÊ6ˆÜ˜7G2ÊñÊ6«VFW2áW6W"íì∞¢6ˆÁ7BFóF∆W3÷ÊWr÷Çí«VWVTÊ÷W3÷ÊWr÷Çì∞¢gVÊ7Fñˆ‚VWVT÷V÷&W$Ê÷RÜñBó∞¢ñbÇñBó&WGW&‚&ˆ÷ó6RÁ&W6ˆ«fRÜÁV∆¬ì∞¢ñbÜñC””◊W6W"ó&WGW&‚&ˆ÷ó6RÁ&W6ˆ«fRÇuñ˜Rrì∞¢6ˆÁ7B÷V÷&W#◊&˜sÚÊ÷V÷&W'3ÚÊfñÊBáW'6ˆ„”ÁW'6ˆ‚ÊñC””÷ñBì∞¢ñbÜ÷V÷&W"ó&WGW&‚&ˆ÷ó6RÁ&W6ˆ«fRÜ÷V÷&W"ÊÊ÷Rì∞¢ñbÇVWVTÊ÷W2ÊÜ2ÜñBíóVWVTÊ÷W2Á6WBÜñB«6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷RríÊWÇvñBr∆ñBíÊ÷ñ&U6ñÊv∆RÇíÁFÜV‚Çá∂FF“ì”ÊFFÚÁW6W&Ê÷W«∆ÁV∆¬íÊ6F6ÇÇÇì”ÊÁV∆¬íì∞¢&WGW&‚VWVTÊ÷W2ÊvWBÜñBì∞¢–¢gVÊ7Fñˆ‚WFFT7W'&VÁDGW&Fñˆ‚Çó∞¢6ˆÁ7B∆&V√◊ÇvÊ˜r◊∆ññÊrríÁVW'ï6V∆V7F˜"Çu∂FF÷7W'&VÁB÷GW&FñˆÂ“rì∞¢ñbÇ∆&V««¬&VGó«¬∆ñW'«∆∆ˆFVDóFV“”◊&˜sÚÊ7W'&VÁEˆóFV◊««∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñB”◊&˜sÚÁfñFVıˆñBó&WGW&„∞¢6ˆÁ7BF˜F√‘÷FÇÊf∆ˆ˜"á∆ñW"ÊvWDGW&Fñˆ‚Çíì∞¢ñbÇÁV÷&W"Êó4fñÊóFRáF˜F¬ó««F˜F√√”ó&WGW&„∞¢∆&V¬ÁFWáD6ˆÁFVÁC“r+rr¥÷FÇÊf∆ˆ˜"áF˜F¬Ûcí≤s¢rµ7G&ñÊráF˜F¬ScíÁE7F'BÉ"¬srì∞¢–¢6ˆÁ7B6ÜV∆√◊Çw∆ñW"◊6ÜV∆¬rí∆w&ó◊ÇvG&rrì∂∆WBG&s÷ÁV∆√∞¢gVÊ7Fñˆ‚∆6RáÇ«íó∂6ˆÁ7Bc◊vñÊF˜rÁfó7V≈fñWw˜'B«#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇí∆∆VgC◊cÚÊˆfg6WD∆VgG«√«F˜◊cÚÊˆfg6WEF˜«√«s◊cÚÁvñGFá«∆ñÊÊW%vñGFÇ∆É◊cÚÊÜVñváG«∆ñÊÊW$ÜVñváC≤6ÜV∆¬Á7Gñ∆RÊ∆VgC‘÷FÇÊ÷ÇÜ∆VgB≥Bƒ÷FÇÊ÷ñ‚áÇ∆∆VgB∑r◊"ÁvñGFÇ”Bíí≤wÇs∑6ÜV∆¬Á7Gñ∆RÁF˜‘÷FÇÊ÷ÇáF˜≥Bƒ÷FÇÊ÷ñ‚áí«F˜∂Ç◊"ÊÜVñváB”Bíí≤wÇs∑6ÜV∆¬Á7Gñ∆RÁ&ñváC“vWFÚs∑6ÜV∆¬Á7Gñ∆RÊ&˜GFˆ”“vWFÚs∑–¢gVÊ7Fñˆ‚6∆◊˜Çó∂ñbá6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrríó∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∑∆6Rá"Ê∆VgB«"ÁF˜ì∑◊–¢gVÊ7Fñˆ‚6WE˜Ü˜WBó∞¢6ÜV∆¬Ê6∆74∆ó7BÁFˆvv∆RÇwvó&VB◊vF6Ç÷f∆ˆFñÊrr∆˜WBì∞¢w&óÊÜñFFV„“˜WC∞¢Çw˜ríÁFWáD6ˆÁFVÁC÷˜WCÚ~(ií&WGW&‚FÚ6ÜBs¢~(ir˜˜WBs∞¢Çw˜ríÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ˜WBíì∞¢ñbÜ˜WBó∞¢ñbáGóVˆb6ÜV∆¬Á6Ü˜u˜˜fW#””“vgVÊ7Fñˆ‚ró∞¢6ÜV∆¬Á6WDGG&ñ'WFRÇw˜˜fW"r¬v÷ÁV¬rì∞¢G'ó∑6ÜV∆¬Á6Ü˜u˜˜fW"Çì∑÷6F6á∑6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∑–¢–¢7ñÊ4f∆ˆFñÊt÷ˆFRÇì∞¢6∆◊˜Çì∞¢&WGW&„∞¢–¢ñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇw˜˜fW"ríó∞¢ñbá6ÜV∆¬Êó46ˆÊÊV7FVBbg6ÜV∆¬Ê÷F6ÜW2Çsß˜˜fW"÷˜V‚ríó6ÜV∆¬ÊÜñFU˜˜fW"Çì∞¢6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∞¢–¢G&s÷ÁV∆√∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤v∆VgBr¬wF˜r¬w&ñváBr¬v&˜GFˆ“u“ó6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÜ∂Wíì∞¢7ñÊ4f∆ˆFñÊt÷ˆFRÇì∞¢–¢w&óÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆S”Á∂ñbÇ6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrró«¬RÊó5&ñ÷'ó«∆RÊ'WGFˆ‚””ó&WGW&„∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂G&s◊∂ñC¶RÁˆñÁFW$ñB«É¶RÊ6∆ñVÁEÇ◊"Ê∆VgB«ì¶RÊ6∆ñVÁEí◊"ÁF˜”∂w&óÁ6WEˆñÁFW$6GW&RÜRÁˆñÁFW$ñBì∂RÁ&WfVÁDFVfV«BÇì∑“ì∞¢w&óÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&÷˜fRr∆S”Á∂ñbÜG&sÚÊñC””÷RÁˆñÁFW$ñBó∆6RÜRÊ6∆ñVÁEÇ÷G&rÁÇ∆RÊ6∆ñVÁEí÷G&rÁíì∑“ì∞¢f˜"Ü6ˆÁ7BWfVÁBˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ñw&óÊFDWfVÁD∆ó7FVÊW"ÜWfVÁB∆S”Á∂ñbÜG&sÚÊñC””÷RÁˆñÁFW$ñBñG&s÷ÁV∆√∑“ì∞¢w&óÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆S”Á∂6ˆÁ7BFV«F◊¥'&˜t∆VgC•≤”#√“ƒ'&˜u&ñváC•≥#√“ƒ'&˜uW•≥¬”#“ƒ'&˜tF˜v„•≥√#◊’∂RÊ∂Wï”∂ñbÇFV«Fó&WGW&„∂RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B#◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∑∆6Rá"Ê∆VgB∂FV«F≥“«"ÁF˜∂FV«F≥“ì∑“ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∑vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∑vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊˜ì∞¢gVÊ7Fñˆ‚6∆˜6RÜ∂VW∆ñ˜WC÷f«6Ró∞¢ñbÇ∂VW∆ñ˜WBó6WE˜Üf«6Rì∞¢vVÊW&Fñˆ‚≤≥∞¢¶ˆñÊVC◊&VGì÷f«6S∞¢∆ˆFVDóFV”◊∆ñVDóFV”÷∆ñVE&Wfó6ñˆ„÷ÁV∆√∞¢VÊFñÊu6Ü&VE∆ì÷ÁV∆√∞¢∆ñ&6µ&ˆw&W73◊∆ñ&6¥W'&˜#÷ÁV∆√∂WF˜∆î&∆ˆ6∂VC÷f«6S∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤w˜r¬v6ˆÁG&ˆ«2r¬w&W7V÷Rr¬vÜ˜7B◊∆ñ&6≤r¬w&WG'ír¬wñ˜WGV&R÷Fó&V7Bu“óÜ∂WííÊÜñFFV„◊G'VS∞¢Çwñ˜WGV&R÷Fó&V7BríÁ&V÷˜fTGG&ñ'WFRÇvá&Vbrì∞¢G'ó∑∆ñW#ÚÊFW7G&˜íÇì∑÷6F6á∑–¢∆ñW#÷ÁV∆√∞¢ÇwfñFVÚríÁ&W∆6T6Üñ∆G&V‚Çì∞¢ÇwFñ÷V∆ñÊRríÊÜñFFV„◊G'VS∞¢–¢gVÊ7Fñˆ‚7F˜Çó∞¢ÚÚñÁf∆ñFFR˜WG7FÊFñÊr&VG2ˆ‚&˜fñFW"6ÜÊvW2¬6∆˜6RÊBFó7˜6¬‡¢6Ê6Ü˜DWˆ6Ç≤≥∑&VFñÊs÷ÁV∆√∑ˆ∆∆ñÊs÷ÁV∆√∑&˜s÷ÁV∆√∑&V6˜fW'ïVÊFñÊs÷f«6S∞¢VÊFñÊt∆ñÊ¥FC÷ÁV∆√∞¢ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC“rs∞¢6Ê6Ü˜Dfñ«W&W3”∂ÊWáE6Ê6Ü˜E&WG'ì”∞¢6∆˜6UvF6Ö6ÜVWBÇì∞¢WFÙfˆ∆FVD˜FñˆÁ3÷f«6S∞¢6WEvF6Ö&V6˜fW'íÇì∞¢&W6WEvF6ÑvW7GW&W2Çì∞¢ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷7FófRrì∞¢6ÜEfñWs÷f«6S∞¢6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∞¢«î6ÜEfñWrÇì∞¢&W6WDfVVF&6≤Çì∂6∆˜6T'&˜w6W"Çì∞¢6∆˜6RÇì∞¢6∆V$ñÁFW'f¬ÜñÁFW'f¬ì∞¢ñÁFW'f√÷ÁV∆√∞¢–¢∆WBfñWvW$6˜VÁEVÊFñÊs÷f«6S∞¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÖfñWvW$6˜VÁBÇó∞¢ñbáfñWvW$6˜VÁEVÊFñÊw«¬f∆ñBÇó«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rró&WGW&„∞¢fñWvW$6˜VÁEVÊFñÊs◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Ö˜fñWvW%ˆ6˜VÁBr«∑FñCßFá&VG“ì∞¢ñbÇf∆ñBÇíó&WGW&„∞¢fñWvW'2ÊÜñFFV„“W'&˜'«∆FF”÷ÁV∆√∞¢ñbÇfñWvW'2ÊÜñFFV‚ó∞¢6ˆÁ7B∆&V√÷FF≤rvF6ÜñÊrs∞¢ñbáfñWvW'2ÁFWáD6ˆÁFVÁB”÷∆&V¬ófñWvW'2ÁFWáD6ˆÁFVÁC÷∆&V√∞¢–¢÷6F6á∞¢ñbáf∆ñBÇíófñWvW'2ÊÜñFFV„◊G'VS∞¢÷fñÊ∆«ó∑fñWvW$6˜VÁEVÊFñÊs÷f«6S∑–¢–¢6ˆÁ7BfñWvW$6˜VÁEFñ÷W#◊6WDñÁFW'f¬á&Vg&W6ÖfñWvW$6˜VÁB√Sì∞¢fˆñB&Vg&W6ÖfñWvW$6˜VÁBÇì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&Vg&W6ÖfñWvW$6˜VÁBì∞¢∆WB7FófóGïVÊFñÊs÷f«6S∞¢6ˆÁ7B7FófóGïFñ÷W#◊6WDñÁFW'f¬Ü7ñÊ2Çì”Á∞¢ñbÜ7FófóGïVÊFñÊw«¬f∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rró&WGW&„∞¢6ˆÁ7B&˜fñFW#◊ñ˜WGV&Ufó6ñ&∆RÇíbf¶ˆñÊVBbg&VGíbg&˜sÚÁ∆ññÊrbg∆ñW#ÚÊvWE∆ñW%7FFRÇì”””¢Úwñ˜WGV&Rs¢ÇváóW&&V“ríÊÜñFFV‚bf'&˜w6W"Êó57G&V÷ñÊrÇìÚváóW&&V“s¶ÁV∆√∞¢ñbÇ&˜fñFW"ó&WGW&„∞¢ñbá&˜fñFW#””“váóW&&V“rbf'&˜w6W"Êó5&ófFRÇíó&WGW&„∞¢ñbá&˜fñFW#””“váóW&&V“ró&V÷V÷&W%vF6Ö'GíÇì∞¢7FófóGïVÊFñÊs◊G'VS∞¢G'ó∂vóB6"Á'2Çwvó&VE˜vF6Öˆ7FófóGír«∑FñCßFá&VB«&˜fñFW'“ì∑–¢6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÊFV'VrÇuvF6Ç'GíÖÜV'F&VBfñ∆VBr∆W'&˜"ì∑–¢fñÊ∆«ó∂7FófóGïVÊFñÊs÷f«6S∑–¢“√3ì∞¢6ˆÁ7B∆ˆv˜WEvF6É“Çì”Á∑G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∑÷6F6á∑÷ñbÜ÷ñÊíñVÊD÷ñÊíÜf«6Rì∂V«6R6WEvF6Ö'Gî˜V‚Üf«6Rì∑”∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆∆ˆv˜WEvF6Çì∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáf∆ñBÇíó&WGW&„∞¢ñbÜ÷ñÊíó∂VÊD÷ñÊíÜf«6Rì∑&WGW&„∑–¢Fó7˜6UvF6ÇÇì∞¢“ì∞¢gVÊ7Fñˆ‚Fó7˜6UvF6ÇÇó∞¢ñbÜFó7˜6VBó&WGW&„∞¢Fó7˜6VC◊G'VS∞¢ñbávó&VEvF6ÑFˆ6∂VCÚÁÊV√””◊ÊV¬óvó&VEvF6ÑFˆ6∂VC÷ÁV∆√∞¢ñbávó&VEvF6Ñ÷ñÊìÚÁÊV√””◊ÊV¬óvó&VEvF6Ñ÷ñÊì÷ÁV∆√∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆∆ˆv˜WEvF6Çì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r«FÜVFW$W66Rì∞¢6∆˜6UvF6Ö6ÜVWBÇì∞¢6WEFÜVFW"Üf«6Rì∞¢6∆V$ñÁFW'f¬áFñ÷V∆ñÊUFñ÷W"ì∞¢6ˆÁ7B&W7V÷&∆U6˜W&6S◊&WFñÊ&∆U6˜W&6RÇì∞¢6ˆÁ7B6÷UFá&VC◊7FFRÊ7FófUFá&VC””◊Fá&VBbfFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VEvF6Ö'Gírì∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W"bb6÷UFá&VBbbÇwÊV¬ríÊÜñFFV‚bg&W7V÷&∆U6˜W&6Ró∞¢6Ü˜uvó&VEvF6Ö&WGW&‚áW6W"«Fá&VB«'Gï&˜WFR«&W7V÷&∆U6˜W&6R«'GïFóF∆Rì∞¢÷V«6RñbÇÇváóW&&V“ríÊÜñFFV‚bf'&˜w6W"Êó5&ófFRÇíó∞¢G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∑÷6F6á∑–¢–¢6∆V$ñÁFW'f¬áfñWvW$6˜VÁEFñ÷W"ì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&Vg&W6ÖfñWvW$6˜VÁBì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwvW6Ü˜rr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«7W7VÊEvF6Ö∆ñ&6≤ì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çvˆff∆ñÊRr«vF6Ñˆff∆ñÊRì∞¢6∆V$ñÁFW'f¬Ü7FófóGïFñ÷W"ì∂6∆V$ñÁFW'f¬ÜfVVF&6µFñ÷W"ì∑&W6WDfVVF&6≤Çì∞¢Çwfˆñ6R◊6∆˜BríÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“rìÚÊ6∆˜6RÇì∞¢7F˜Çì∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊˜ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊˜ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«∆6T÷ñÊíì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r«∆6T÷ñÊíì∞¢vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«∆6T÷ñÊíì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwvó&VB÷∆ófR÷7FófóGí÷∆ñ˜WBr«∆6T÷ñÊíì∞¢–¢ˆ'6W'fW"Êˆ'6W'fRÜFˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VR«7V'G&VSßG'VW“ì∞¢6ˆÁ7B7Fñˆ„÷f„”Ê7ñÊ2Ç‚‚Ê&w2ì”Á∑G'ó∂vóBf‚Ç‚‚Ê&w2ì∑÷6F6ÇÜW'&˜"ó∂ñbáf∆ñBÇíó∂6ˆÁ7B÷W76vS÷W'&˜%FWáBÜW'&˜"ì∂ñbÇÇváóW&&V“ríÊÜñFFV‚óÇv'&˜w6W"◊7FGW2ríÁFWáD6ˆÁFVÁC÷÷W76vS∂V«6R7FGW2Ü÷W76vRì∑◊◊”∞¢6ˆÁ7B'WGFˆ„“Ü∆&V¬∆ÜÊF∆W"ì”Á∞¢6ˆÁ7BÊˆFS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢ÊˆFRÁGóS“v'WGFˆ‚s∞¢ÊˆFRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢ÊˆFRÁFWáD6ˆÁFVÁC÷∆&V√∞¢ÊˆFRÊˆÊ6∆ñ6≥÷7Fñˆ‚ÜÜÊF∆W"ì∞¢&WGW&‚ÊˆFS∞¢”∞¢gVÊ7Fñˆ‚fñFVıFóF∆RÜñBó∞¢ñbÇFóF∆W2ÊÜ2ÜñBíó∞¢6ˆÁ7BW&√“váGG3¢ÚˆÊˆV÷&VBÊ6ˆ“ˆV÷&VC˜W&√“r∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÇváGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“˜vF6É˜c“r∂ñBì∞¢FóF∆W2Á6WBÜñB∆fWF6ÇáW&¬«∑6ñvÊ√§&˜'E6ñvÊ¬ÁFñ÷V˜WCÚ‚É3Sí«&VfW'&W%ˆ∆ñ7ì¢vÊÚ◊&VfW'&W"w“ê¢ÁFÜV‚á&W7ˆÁ6S”Á&W7ˆÁ6RÊˆ≥˜&W7ˆÁ6RÊß6ˆ‚Çì¶ÁV∆¬ê¢ÁFÜV‚ÜFF”ÁGóVˆbFFÚÁFóF∆S””“w7G&ñÊrsˆFFÁFóF∆RÁ6∆ñ6RÉ√3ì¶ÁV∆¬ê¢Ê6F6ÇÇÇì”ÊÁV∆¬íì∞¢–¢&WGW&‚FóF∆W2ÊvWBÜñBì∞¢–¢6ˆÁ7B67'V#◊Çw67'V"rì∂∆WB67'V&&ñÊs÷f«6S∞¢6ˆÁ7Bf˜&÷EvF6ÖFñ÷S◊f«VS”Á∂6ˆÁ7B„‘÷FÇÊ÷ÇÉƒ÷FÇÊf∆ˆ˜"ÑÁV÷&W"áf«VRó«√íí∆É‘÷FÇÊf∆ˆ˜"Ü‚Û3cí∆”‘÷FÇÊf∆ˆ˜"Ü‚S3cÛcí«3’7G&ñÊrÜ‚ScíÁE7F'BÉ"¬srì∑&WGW&‚ÉˆÇ≤s¢rµ7G&ñÊrÜ“íÁE7F'BÉ"¬srí≤s¢r∑3¶“≤s¢r∑3∑”∞¢gVÊ7Fñˆ‚WFFUFñ÷V∆ñÊRÇó∞¢6ˆÁ7B7FófS◊&VGíbf¶ˆñÊVBbb&˜sÚÁfñFVıˆñBbf∆ˆFVDóFV”””◊&˜rÊ7W'&VÁEˆóFV“bg∆ñW#ÚÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊&˜rÁfñFVıˆñC∞¢ÇwFñ÷V∆ñÊRríÊÜñFFV„“7FófS∞¢ñbÇ7FófRó&WGW&„∞¢6ˆÁ7BGW&Fñˆ„‘ÁV÷&W"á∆ñW"ÊvWDGW&Fñˆ‚Çíó«√∞¢67'V"ÊFó6&∆VC“6‰6ˆÁG&ˆ¬Çó«∆GW&Fñˆ„√”∞¢67'V"Ê÷É’7G&ñÊrÑ÷FÇÊ÷ÇÉƒ÷FÇÊf∆ˆ˜"ÜGW&Fñˆ‚ííì∞¢ñbÇ67'V&&ñÊró67'V"Áf«VS’7G&ñÊrÑ÷FÇÊ÷ñ‚ÜGW&Fñˆ‚ƒ÷FÇÊ÷ÇÉ«∆ñW"ÊvWD7W'&VÁEFñ÷RÇó«√ííì∞¢Çv6∆ˆ6≤ríÁFWáD6ˆÁFVÁC÷f˜&÷EvF6ÖFñ÷Rá67'V"Áf«VRí≤rÚr∂f˜&÷EvF6ÖFñ÷RÜGW&Fñˆ‚ì∞¢–¢67'V"ÊˆÊñÁWC“Çì”Á∑67'V&&ñÊs◊G'VS∑Çv6∆ˆ6≤ríÁFWáD6ˆÁFVÁC÷f˜&÷EvF6ÖFñ÷Rá67'V"Áf«VRí≤rÚr∂f˜&÷EvF6ÖFñ÷Rá67'V"Ê÷Çì∑”∞¢67'V"ÊˆÊ6ÜÊvS“Çì”Á∂6ˆÁ7BE˜6V6ˆÊG3‘ÁV÷&W"á67'V"Áf«VRì∑67'V&&ñÊs÷f«6S∂ñbÜ6‰6ˆÁG&ˆ¬Çíbg&VGíbg&˜sÚÁfñFVıˆñBófˆñB7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ìß&˜rÁ∆ññÊr∆E˜6V6ˆÊG7“ííÇì∑”∞¢67'V"ÊˆÁˆñÁFW&6Ê6V√“Çì”Á∑67'V&&ñÊs÷f«6S∑”∑67'V"ÊˆÊ&«W#“Çì”Á∑67'V&&ñÊs÷f«6S∑”∞¢6ˆÁ7BFñ÷V∆ñÊUFñ÷W#◊6WDñÁFW'f¬áWFFUFñ÷V∆ñÊR√Sì∞¢7ñÊ2gVÊ7Fñˆ‚G&Á6fW%ñ˜UGV&TÜ˜7BÜ÷V÷&W"∆∆VfTgFW#÷f«6Ró∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó««&˜sÚÊÜ˜7EˆñB”◊W6W'«∆'W7íó&WGW&„∞¢6ˆÁ7BWˆ6É◊6Ê6Ü˜DWˆ6É∞¢6ˆÁ7BV∆ñvñ&∆S“Çì”Áf∆ñBÇíbgñ˜WGV&Ufó6ñ&∆RÇíbfWˆ6É””◊6Ê6Ü˜DWˆ6Çbg&˜sÚÊÜ˜7EˆñC””◊W6W"bg&˜rÊ÷V÷&W'3ÚÁ6ˆ÷RáW'6ˆ„”ÁW'6ˆ‚ÊñC””÷÷V÷&W"ÊñBíbbÇ∆VfTgFW'««&˜rÊ6ˆÜ˜7G2ÊñÊ6«VFW2Ü÷V÷&W"ÊñBíì∞¢ñbÇV∆ñvñ&∆RÇíó&WGW&„∞¢6ˆÁ7B∆&V√÷∆VfTgFW#ÚuG&Á6fW"b∆VfRs¢uG&Á6fW"Ü˜7Bs∞¢ñbÇvóBvó&VDFñ∆ˆrÇuG&Á6fW"vF6Ç'GíÜ˜7FñÊrFÚr∂÷V÷&W"ÊÊ÷R≤sÚ∆ñ&6≤ÊBFÜRVWVRvñ∆¬6ˆÁFñÁVR‚r≤Ü∆VfTgFW#Úrñ˜W"∆ñW"vñ∆¬6∆˜6RgFW"FÜRG&Á6fW"ó26ˆÊfó&÷VB‚s¢rrí«∂ÜVFñÊs¢uG&Á6fW"Ü˜7Br∆66WD∆&V√¶∆&V«“ó«¬V∆ñvñ&∆RÇíó&WGW&„∞¢6ˆÁ7BG&Á6fW'&VC÷vóB6ˆ÷÷ÊBÇwG&Á6fW%ˆÜ˜7Br«∂óFV”¶÷V÷&W"ÊñG“ì∞¢ñbÇf∆ñBÇó«¬ñ˜WGV&Ufó6ñ&∆RÇó«∆Wˆ6Ç”◊6Ê6Ü˜DWˆ6Çó&WGW&„∞¢ñbáG&Á6fW'&VBbg&˜sÚÊÜ˜7EˆñC””÷÷V÷&W"ÊñBó∞¢ñbÜ∆VfTgFW"ó6WEvF6Ö'Gî˜V‚Üf«6Rì∞¢V«6RFˆ7BÜ÷V÷&W"ÊÊ÷R≤ró2Ê˜rFÜRvF6Ç'GíÜ˜7B‚rì∞¢÷V«6R7FGW2ÇtÜ˜7BG&Á6fW"6˜V∆BÊ˜B&R6ˆÊfó&÷VB‚6ÜV6≤FÜR7W'&VÁBÜ˜7B&Vf˜&R∆VfñÊr‚rì∞¢–¢gVÊ7Fñˆ‚WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çó∞¢6ˆÁ7B˜W&F˜#÷6‰6ˆÁG&ˆ¬Çí∆Ü5fñFVÛ“&˜sÚÁfñFVıˆñB∆&∆ˆ6∂VC÷'W7ó«¬VÊFñÊt∆ñÊ¥FC∞¢Çw7F'BríÊÜñFFV„“&˜rbb˜W&F˜#∞¢Çw7F'BríÊFó6&∆VC÷&∆ˆ6∂VG«¬&˜rbb˜W&F˜#∞¢Çw7F'BríÁFWáD6ˆÁFVÁC“&˜sÚu7F'B'Gís¶Ü5fñFVÛÚu&W∆6RfñFVÚs¢u∆íÊ˜rs∞¢Çw7F'BríÊ6∆74∆ó7BÁFˆvv∆RÇw&ñ÷'ír¬Ü5fñFVÚì∞¢ÇvFBríÊFó6&∆VC“&˜w«∆&∆ˆ6∂VC∞¢Çv¶ˆñ‚ríÊÜñFFV„“Ü5fñFVÛ∞¢Çv¶ˆñ‚ríÊFó6&∆VC“Ü5fñFV˜«¬Ü¶ˆñÊVBbb&VGíì∞¢Çv¶ˆñ‚ríÁFWáD6ˆÁFVÁC÷¶ˆñÊVCÚá&VGìÚu&W7ñÊ2s¢t¶ˆñÊñÊ~(
brì¢t¶ˆñ‚'Gís∞¢Çv∆ñÊ≤÷ÜñÁBríÁFWáD6ˆÁFVÁC“&˜sÚu7FRñ˜UGV&R∆ñÊ≤FÚ7F'B'Gí‚s¢Ü5fñFVÚbf˜W&F˜#Úu7FRñ˜UGV&R∆ñÊ≤ÊBF∆íÊ˜r‚s¶Ü5fñFVÚbf˜W&F˜#Úu7FRñ˜UGV&R∆ñÊ≤FÚ&W∆6RFÜRfñFVÚ˜"FBóBFÚWÊWáB‚s¢u7FRñ˜UGV&R∆ñÊ≤FÚFBóBFÚWÊWáB‚s∞¢–¢gVÊ7Fñˆ‚&V˜V‰fñÊó6ÜVEñ˜UGV&UVWVRÇó∞¢ñbÇ&˜w««&˜rÁfñFVıˆñG«¬ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRríó&WGW&„∞¢WFÙfˆ∆FVD˜FñˆÁ3÷f«6S∞¢ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷7FófRrì∞¢&W6WEvF6ÑvW7GW&W2Çì∞¢6WD˜FñˆÁ46ˆ∆∆6VBÜf«6Rì∞¢«î6ÜEfñWrÇì∞¢–¢gVÊ7Fñˆ‚∆ñ&6µ7F∆∆VBá7FFT6ˆFRó∞¢ñbÇ&VGó«¬¶ˆñÊVG«¬&˜sÚÁ∆ññÊw«¬&˜rÁfñFVıˆñG«¬ñ˜WGV&Ufó6ñ&∆RÇó««&V6˜fW'ïVÊFñÊw«¬ÊfñvF˜"Êˆ‰∆ñÊW«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró∞¢∆ñ&6µ&ˆw&W73÷ÁV∆√∑&WGW&‚f«6S∞¢–¢6ˆÁ7BGW&Fñˆ„‘ÁV÷&W"á∆ñW"ÊvWDGW&Fñˆ‚Çíì∞¢ñbá7FFT6ˆFS”””bg∆ñVDóFV”””÷∆ˆFVDóFV“bf∆ˆFVDóFV”””◊&˜rÊ7W'&VÁEˆóFV“bg∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊&˜rÁfñFVıˆñBbfGW&Fñˆ„„bg˜6óFñˆ‚á&˜rì„÷GW&Fñˆ‚”"ó∞¢∆ñ&6µ&ˆw&W73÷ÁV∆√∑&WGW&‚f«6S∞¢–¢6ˆÁ7B6V6ˆÊG3‘ÁV÷&W"á∆ñW"ÊvWD7W'&VÁEFñ÷RÇíì∞¢ñbÇÁV÷&W"Êó4fñÊóFRá6V6ˆÊG2íó∑∆ñ&6µ&ˆw&W73÷ÁV∆√∑&WGW&‚f«6S∑–¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢ñbÇ∆ñ&6µ&ˆw&W77««∆ñ&6µ&ˆw&W72ÊóFV“”◊&˜rÊ7W'&VÁEˆóFV◊««∆ñ&6µ&ˆw&W72Á&Wfó6ñˆ‚”◊&˜rÁ&Wfó6ñˆÁ«ƒ÷FÇÊ'2á6V6ˆÊG2◊∆ñ&6µ&ˆw&W72Á6V6ˆÊG2ì„“„ó∞¢∆ñ&6µ&ˆw&W73◊∂óFV”ß&˜rÊ7W'&VÁEˆóFV“«&Wfó6ñˆ„ß&˜rÁ&Wfó6ñˆ‚«6V6ˆÊG2«6ñÊ6S¶Ê˜w”∞¢–¢&WGW&‚Ê˜r◊∆ñ&6µ&ˆw&W72Á6ñÊ6S„”#∞¢–¢gVÊ7Fñˆ‚&VÊFW"Çó∞¢&V˜V‰fñÊó6ÜVEñ˜UGV&UVWVRÇì∞¢WFFUFñ÷V∆ñÊRÇì∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç◊∆ññÊrr¬&˜sÚÁ∆ññÊrì∞¢Çw6Ü&RríÊÜñFFV„“&˜sÚÁfñFVıˆñC∞¢Çv∆ñÊ≤ríÊÜñFFV„“&˜sÚÁfñFVıˆñC∞¢6ˆÁ7B˜&ñvñÊ√◊&˜sÚÊÜ˜7EˆñC””◊W6W"∆˜W&F˜#÷6‰6ˆÁG&ˆ¬Çì∞¢6ˆÁ7B∆ñ&6µ7FFS◊&VGíbf¶ˆñÊVC˜∆ñW#ÚÊvWE∆ñW%7FFSÚ‚Çì¶ÁV∆√∞¢6ˆÁ7B7F∆∆VC◊∆ñ&6µ7F∆∆VBá∆ñ&6µ7FFRì∞¢6ˆÁ7Bfñ∆VC“&˜sÚÁfñFVıˆñBbg∆ñ&6¥W'&˜#ÚÊóFV”””◊&˜rÊ7W'&VÁEˆóFV”∞¢6ˆÁ7B&WG'ïfó6ñ&∆S÷¶ˆñÊVBbb&˜sÚÁfñFVıˆñBbbá7F∆∆VG«∆fñ∆VBì∞¢Çw&WG'íríÊÜñFFV„“&WG'ïfó6ñ&∆S∞¢Çw&WG'íríÊFó6&∆VC÷'W7ó«¬VÊFñÊu6Ü&VE∆ó««&V6˜fW'ïVÊFñÊw«¬ÊfñvF˜"Êˆ‰∆ñÊS∞¢Çw&W7V÷RríÊÜñFFV„“&VGó«¬&˜sÚÁ∆ññÊw«∆fñ∆VG«¬Ç7F∆∆VBbbWF˜∆î&∆ˆ6∂VBbe≥√5“ÊñÊ6«VFW2á∆ñ&6µ7FFRíì∞¢6ˆÁ7BFó&V7C◊Çwñ˜WGV&R÷Fó&V7Brì∞¢Fó&V7BÊÜñFFV„“&WG'ïfó6ñ&∆S∞¢ñbá&WG'ïfó6ñ&∆Ró∞¢6ˆÁ7BW&√÷ÊWrU$¬ÇváGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“˜vF6Çrì∞¢W&¬Á6V&6Ö&◊2Á6WBÇwbr«&˜rÁfñFVıˆñBì∞¢W&¬Á6V&6Ö&◊2Á6WBÇwBr≈7G&ñÊrÑ÷FÇÊf∆ˆ˜"á˜6óFñˆ‚á&˜ríííì∞¢Fó&V7BÊá&Vc◊W&¬Êá&Vc∞¢÷V«6RFó&V7BÁ&V÷˜fTGG&ñ'WFRÇvá&Vbrì∞¢7FGW2Üfñ∆VCÚuñ˜UGV&R∆ñ&6≤fñ∆VB‚&WG'í˜"vF6Çˆ‚ñ˜UGV&R‚sß7F∆∆VCÚu∆ñ&6≤ó27F∆∆VB‚G'í&W7V÷ñÊr˜"&WG'ññÊr‚sß&˜sÚá&˜rÁfñFVıˆñCÚÇ¶ˆñÊVCÚuvF6Ç'Gífñ∆&∆Rs¢&VGìÚt6ˆÊÊV7FñÊr∆ñW.(
bsß∆ñ&6µ7FFS”””3Út'VffW&ñÊ~(
bsß&˜rÁ∆ññÊsÚá∆ñ&6µ7FFS”””ÚuvF6ÜñÊrFˆvWFÜW"s¢u&VGíFÚ&W7V÷Rrì¢Ü˜W&F˜#ÚuW6VB+rW6R∆íf˜"WfW'ñˆÊRs¢uW6VB'íÜ˜7Bríì¢Ü˜W&F˜#ÚuVWVRfñÊó6ÜVB‚7FR∆ñÊ≤FÚ∆íÊWrfñFVÚ‚s¢uVWVRfñÊó6ÜVB‚FBfñFVÚf˜"FÜRÜ˜7BFÚ∆í‚ríì¢tÊÚ7FófRvF6Ç'Gírì∞¢ÇwVWVRríÊÜñFFV„“&˜s∞¢Çv÷ÊvRríÊÜñFFV„“˜&ñvñÊ√∞¢WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çì∞¢Çw˜ríÊÜñFFV„“&˜sÚÁfñFVıˆñBbb¶ˆñÊVC∞¢ÇvVÊBríÊÜñFFV„“˜&ñvñÊ√∞¢Çv6ˆÁG&ˆ«2ríÊÜñFFV„“Ü¶ˆñÊVBbf˜W&F˜"ì∞¢ÇvÜ˜7B◊∆ñ&6≤ríÊÜñFFV„“Ü¶ˆñÊVBbg&VGíbf˜W&F˜"bg&˜sÚÁfñFVıˆñBì∞¢Çw∆íríÁFWáD6ˆÁFVÁC◊VÊFñÊu6Ü&VE∆ìÚu7F'FñÊr6Ü&VB∆ñ&6æ(
bs¢u∆íf˜"WfW'ñˆÊRs∞¢Çw∆íríÊÜñFFV„“&˜sÚÁ∆ññÊs∞¢ÇwW6RríÊÜñFFV„“&˜sÚÁ∆ññÊs∞¢f˜"Ü6ˆÁ7B∂Wíˆb≤w∆ír¬wW6Rr¬w6VV≤r¬w6∂ór¬w6V6ˆÊG2u“óÜ∂WííÊFó6&∆VC“&˜sÚÁfñFVıˆñG«¬&VGó«∆'W7ó«¬VÊFñÊu6Ü&VE∆ì∞¢6ˆÁ7B÷V÷&W'3◊&˜sÚÊ÷V÷&W'7«≈µ”∞¢6ˆÁ7B÷V÷&W$∂Wì‘•4Ù‚Á7G&ñÊvñgíÖ∂˜&ñvñÊ¬«&˜sÚÊÜ˜7EˆñB«&˜sÚÊÜ˜7Eˆ7FófR«&˜sÚÊ6ˆÜ˜7G2∆÷V÷&W'5“ì∞¢ñbÜ÷V÷&W$∂Wí”◊&VÊFW&VD÷V÷&W'2ó∞¢&VÊFW&VD÷V÷&W'3÷÷V÷&W$∂Wì∞¢Çv÷V÷&W'2ríÁ&W∆6T6Üñ∆G&V‚Çì∞¢Çw&ˆ∆W2ríÁ&W∆6T6Üñ∆G&V‚Çì∞¢f˜"Ü6ˆÁ7B÷V÷&W"ˆb÷V÷&W'2ó∞¢6ˆÁ7BÜ˜7C÷÷V÷&W"ÊñC””◊&˜rÊÜ˜7EˆñB∆6ˆÜ˜7C◊&˜rÊ6ˆÜ˜7G2ÊñÊ6«VFW2Ü÷V÷&W"ÊñBì∞¢ñbÜÜ˜7G«∆6ˆÜ˜7Bó∞¢6ˆÁ7B&FvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢&FvRÊ6∆74Ê÷S“v÷WFs∞¢&FvRÁFWáD6ˆÁFVÁC÷÷V÷&W"ÊÊ÷R≤r+rr≤ÜÜ˜7CÚá&˜rÊÜ˜7Eˆ7FófS””÷f«6SÚtÜ˜7B+r∆VgB6ÜBs¢tÜ˜7Brì¢t6Ú÷Ü˜7Brì∞¢Çw&ˆ∆W2ríÊVÊBÜ&FvR∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇrríì∞¢–¢ñbÇ˜&ñvñÊ««∆Ü˜7Bñ6ˆÁFñÁVS∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∞¢VÁG'íÊVÊBÜFˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÜ÷V÷&W"ÊÊ÷R≤rrí¿¢'WGFˆ‚Ü6ˆÜ˜7CÚu&V÷˜fR6Ú÷Ü˜7Bs¢t÷∂R6Ú÷Ü˜7Br¬Çì”Ê6ˆ÷÷ÊBÜ6ˆÜ˜7CÚw&Wfˆ∂Rs¢vˆñÁBr«∂óFV”¶÷V÷&W"ÊñG“íí¿¢'WGFˆ‚ÇuG&Á6fW"Ü˜7Br¬Çì”ÁG&Á6fW%ñ˜UGV&TÜ˜7BÜ÷V÷&W"ííì∞¢ñbÜ6ˆÜ˜7BñVÁG'íÊVÊBÜ'WGFˆ‚ÇuG&Á6fW"b∆VfRr¬Çì”ÁG&Á6fW%ñ˜UGV&TÜ˜7BÜ÷V÷&W"«G'VRííì∞¢Çv÷V÷&W'2ríÊVÊBÜVÁG'íì∞¢–¢ñbÇ˜&ñvñÊ¬bf˜W&F˜"bg&˜sÚÊÜ˜7Eˆ7FófS””÷f«6Ró∞¢6ˆÁ7BÊ˜Fñ6S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂Ê˜Fñ6RÊ6∆74Ê÷S“v÷WFs∂Ê˜Fñ6RÁFWáD6ˆÁFVÁC“tÜ˜7B∆VgBFÜR6ÜB‚6Ú÷Ü˜7B6‚F∂R˜fW"vóFÜ˜WBVÊFñÊr∆ñ&6≤‚s∞¢Çw&ˆ∆W2ríÊVÊBÜÊ˜Fñ6R∆'WGFˆ‚ÇuF∂R˜fW"2Ü˜7Br∆7ñÊ2Çì”Á∂ñbÇñ˜WGV&Ufó6ñ&∆RÇó«¬6‰6ˆÁG&ˆ¬Çó««&˜sÚÊÜ˜7Eˆ7FófR”÷f«6Ró&WGW&„∂6ˆÁ7B6∆ñ÷VC÷vóB6ˆ÷÷ÊBÇv6∆ñ’ˆÜ˜7Brì∂ñbÜ6∆ñ÷VBbgf∆ñBÇíbgñ˜WGV&Ufó6ñ&∆RÇíbg&˜sÚÊÜ˜7EˆñC””◊W6W"óFˆ7BÇuñ˜R&RÊ˜rFÜRvF6Ç'GíÜ˜7B‚rì∑“íì∞¢–¢ñbÜ˜&ñvñÊ¬bbÇv÷V÷&W'2ríÊ6Üñ∆G&V‚Ê∆VÊwFÇóÇv÷V÷&W'2ríÁFWáD6ˆÁFVÁC“tÊÚ˜FÜW"V∆ñvñ&∆R6ÜB÷V÷&W'2‚s∞¢–†¢6ˆÁ7BVWVS◊&˜sÚÁVWVW«≈µ”∞¢6ˆÁ7BVWVT∂Wì‘•4Ù‚Á7G&ñÊvñgíÖ∂˜W&F˜"«&˜sÚÊ7W'&VÁEˆóFV“«VWVU“ì∞¢ñbáVWVT∂Wì””◊&VÊFW&VEVWVRó∑WFFT7W'&VÁDGW&Fñˆ‚Çì∑&WGW&„∑–¢&VÊFW&VEVWVS◊VWVT∂Wì∞¢Çv∆ó7BríÁ&W∆6T6Üñ∆G&V‚Çì∞¢ÇvÊ˜r◊∆ññÊrríÁ&W∆6T6Üñ∆G&V‚Çì∑ÇvÊ˜r◊∆ññÊrríÊÜñFFV„◊G'VS∞¢VWVRÊf˜$V6ÇÇÜóFV“∆ñÊFWÇì”Á∞¢6ˆÁ7B7FófS÷óFV“ÊñC””◊&˜rÊ7W'&VÁEˆóFV”∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÜ7FófSÚvFóbs¢v∆írì∞¢VÁG'íÁ7Gñ∆RÊ775FWáC“v÷&vñ‚÷&∆ˆ6≥¢„G&V”∑FFñÊs£gÇ∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∞¢6ˆÁ7BFóF∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∞¢FóF∆RÁ7Gñ∆RÊ˜fW&f∆˜uw&“vÁóvÜW&Rs∞¢FóF∆RÁFWáD6ˆÁFVÁC÷óFV“ÁFóF∆W«¬uñ˜UGV&RfñFVÚ+rr∂óFV“ÁfñFVıˆñC∞¢ñbÇóFV“ÁFóF∆RófˆñBfñFVıFóF∆RÜóFV“ÁfñFVıˆñBíÁFÜV‚áf«VS”Á∂ñbáf«VRóFóF∆RÁFWáD6ˆÁFVÁC◊f«VS∑“ì∞¢6ˆÁ7BFáV÷&Êñ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñ÷rrì∞¢FáV÷&Êñ¬Á7&3“váGG3¢ÚˆíÁóFñ÷rÊ6ˆ“˜fíÚr∂óFV“ÁfñFVıˆñB≤rˆFVfV«BÊßrs∞¢FáV÷&Êñ¬Ê«C“rs∞¢FáV÷&Êñ¬Ê∆ˆFñÊs“v∆ßís∞¢FáV÷&Êñ¬ÁvñGFÉ”Sc∞¢FáV÷&Êñ¬Á7Gñ∆RÊ775FWáC“wfW'Fñ6¬÷∆ñv„¶÷ñFF∆S∂÷&vñ‚÷ñÊ∆ñÊR÷VÊC¢„W&V”∂÷Ç◊vñGFÉ£#RRs∞¢6ˆÁ7B6V∆V7Fñˆ„÷˜W&F˜"bb7FófSˆ'WGFˆ‚Çrr¬Çì”Ê6ˆ÷÷ÊBÇw6V∆V7Br«∂óFV”¶óFV“ÊñG“«G'VRíì¶Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∞¢6V∆V7Fñˆ‚Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑vñGFÉ£S∂÷Ç◊vñGFÉ£S∑vÜóFR◊76S¶Ê˜&÷√∑FWáB÷∆ñv„ß7F'Bs∞¢6V∆V7Fñˆ‚ÊVÊBáFáV÷&Êñ¬«FóF∆Rì∞¢VÁG'íÊVÊBá6V∆V7Fñˆ‚ì∞¢6ˆÁ7B÷WF÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂÷WFÊ6∆74Ê÷S“v÷WFs∂÷WFÁ7Gñ∆RÊ775FWáC“v÷&vñ„£GÇs∞¢6ˆÁ7BFFVC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂FFVBÁFWáD6ˆÁFVÁC“tFFVB'í÷V÷&W"s∂÷WFÊVÊBÜFFVBì∞¢fˆñBVWVT÷V÷&W$Ê÷RÜóFV“ÊFFVEˆ'ííÁFÜV‚ÜÊ÷S”Á∂ñbÜÊ÷RñFFVBÁFWáD6ˆÁFVÁC“tFFVB'ír∂Ê÷S∑“ì∞¢ñbÜ7FófRó∂6ˆÁ7BGW&Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂GW&Fñˆ‚ÊFF6WBÊ7W'&VÁDGW&Fñˆ„“rs∂÷WFÊVÊBÜGW&Fñˆ‚ì∑–¢VÁG'íÊVÊBÜ÷WFì∞¢ñbÇ7FófRbgGóVˆbóFV“Áf˜FVC””“v&ˆˆ∆V‚ró∞¢6ˆÁ7Bf˜FW3‘÷FÇÊ÷ÇÉƒÁV÷&W"ÜóFV“Áf˜FW2ó«√ì∞¢6ˆÁ7Bf˜FS÷'WGFˆ‚ÇÜóFV“Áf˜FVCÚuf˜FVB)…2s¢~)k"f˜FRrí≤r+rr∑f˜FW2∆7ñÊ2Çì”Á∞¢f˜FRÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Ö˜VWVU˜f˜FRr«∑FñCßFá&VB«VWVUˆóFV”¶óFV“ÊñB∆FW6ó&VC¢óFV“Áf˜FVG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá&VFñÊrñvóB&VFñÊrÊ6F6ÇÇÇì”Á∑“ì∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíñvóB&Vg&W6ÇÇì∞¢ñbÜFF”◊G'VRbgf∆ñBÇíóFˆ7BÇuFÜó2fñFVÚó2ÊÚ∆ˆÊvW"fñ∆&∆Rf˜"f˜FñÊr‚rì∞¢÷fñÊ∆«ó∑f˜FRÊFó6&∆VC÷f«6S∑–¢“ì∞¢f˜FRÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜóFV“Áf˜FVBíì∞¢f˜FRÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬ÜóFV“Áf˜FVCÚu&V÷˜fRf˜FRf˜"s¢uf˜FRf˜"rí≤ÜóFV“ÁFóF∆W«¬wVWVVBfñFVÚrí≤r¬r∑f˜FW2≤rf˜FW2rì∞¢VÁG'íÊVÊBáf˜FRì∞¢–¢ñbÜ˜W&F˜"ó∞¢6ˆÁ7B7FñˆÁ3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂7FñˆÁ2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£gÉ∂f∆WÇ◊w&ßw&s∞¢ñbÇ7FófRbfñÊFWÉ‚á&˜rÊ7W'&VÁEˆóFV”Û£íñ7FñˆÁ2ÊVÊBÜ'WGFˆ‚Ç~(i÷˜fRWr¬Çì”Ê6ˆ÷÷ÊBÇw&V˜&FW"r«∂óFV”¶óFV“ÊñB∆Fó&V7Fñˆ„¢”“ííì∞¢ñbÇ7FófRbfñÊFWÉ«VWVRÊ∆VÊwFÇ”ñ7FñˆÁ2ÊVÊBÜ'WGFˆ‚Ç~(i2÷˜fRF˜v‚r¬Çì”Ê6ˆ÷÷ÊBÇw&V˜&FW"r«∂óFV”¶óFV“ÊñB∆Fó&V7Fñˆ„£“ííì∞¢7FñˆÁ2ÊVÊBÜ'WGFˆ‚Çu&V÷˜fRr¬Çì”Ê6ˆ÷÷ÊBÇw&V÷˜fRr«∂óFV”¶óFV“ÊñG“ííì∂VÁG'íÊVÊBÜ7FñˆÁ2ì∞¢–¢ñbÜ7FófRó∞¢6ˆÁ7BÜVFñÊs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∂ÜVFñÊrÁFWáD6ˆÁFVÁC“~)kbÊ˜r∆ññÊrs∂ÜVFñÊrÁ7Gñ∆RÊ6ˆ∆˜#“r3#&C6VRs∞¢ÇvÊ˜r◊∆ññÊrríÊVÊBÜÜVFñÊr∆VÁG'íì∑ÇvÊ˜r◊∆ññÊrríÊÜñFFV„÷f«6S∞¢÷V«6RÇv∆ó7BríÊVÊBÜVÁG'íì∞¢“ì∞¢6ˆÁ7BW6ˆ÷ñÊs◊VWVRÊfñ«FW"ÜóFV””ÊóFV“ÊñB”◊&˜sÚÊ7W'&VÁEˆóFV“íÊ∆VÊwFÉ∞¢ÇvV◊GíríÊÜñFFV„◊W6ˆ÷ñÊs„∞¢ÇvV◊GíríÁFWáD6ˆÁFVÁC“tÊÚW6ˆ÷ñÊrfñFV˜2‚s∞¢ÇwVWVR÷6˜VÁBríÁFWáD6ˆÁFVÁC“rÇr∑W6ˆ÷ñÊr≤rís∞¢WFFT7W'&VÁDGW&Fñˆ‚Çì∞¢–¢gVÊ7Fñˆ‚˜6óFñˆ‚á6Ê6Ü˜Bó∞¢6ˆÁ7BV∆6VC◊6Ê6Ü˜BÁ∆ññÊsÙ÷FÇÊ÷ÇÉ¬áW&f˜&÷Ê6RÊÊ˜rÇí◊6Ê6Ü˜BÁ∆ñ&6¥Ê6Ü˜"íÛì£∞¢6ˆÁ7BGW&Fñˆ„◊&VGíbf∆ˆFVDóFV”””◊6Ê6Ü˜BÊ7W'&VÁEˆóFV“bg∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊6Ê6Ü˜BÁfñFVıˆñC˜∆ñW"ÊvWDGW&Fñˆ‚Çì£∞¢&WGW&‚÷FÇÊ÷ñ‚ÜGW&FñˆÁ«√ÉcCƒ÷FÇÊ÷ÇÉƒÁV÷&W"á6Ê6Ü˜BÁ˜6óFñˆÂ˜6V6ˆÊG2ó«√í∂V∆6VBì∞¢–¢gVÊ7Fñˆ‚6WE7ñÊ5&FRá&FRó∞¢ñbÇ&VGó«¬∆ñW"ó&WGW&‚f«6S∞¢G'ó∂ñbÇ∆ñW"ÊvWDfñ∆&∆U∆ñ&6µ&FW3Ú‚ÇíÊñÊ6«VFW2á&FRíó&WGW&‚f«6S∂ñbá∆ñW"ÊvWE∆ñ&6µ&FRÇí”◊&FRó∆ñW"Á6WE∆ñ&6µ&FRá&FRì∑&WGW&‚G'VS∑÷6F6á∑&WGW&‚f«6S∑–¢–¢gVÊ7Fñˆ‚6Ü&VE∆ïVÊFñÊrÇó∑&WGW&‚VÊFñÊu6Ü&VE∆íbgVÊFñÊu6Ü&VE∆íÊWˆ6É””◊6Ê6Ü˜DWˆ6ÇbgVÊFñÊu6Ü&VE∆íÊóFV”””◊&˜sÚÊ7W'&VÁEˆóFV“bgVÊFñÊu6Ü&VE∆íÁ&Wfó6ñˆ„””◊&˜sÚÁ&Wfó6ñˆ‚bf6‰6ˆÁG&ˆ¬Çì∑–¢gVÊ7Fñˆ‚7ñÊ6á&ˆÊó¶RÇó∞¢ñbÇ&VGó«¬¶ˆñÊVG«¬&˜ró&WGW&„∞¢ñbÇ&˜rÁ∆ññÊrbg6Ü&VE∆ïVÊFñÊrÇíó&WGW&„∞¢ñbÇ&˜rÁfñFVıˆñBó∞¢6WE7ñÊ5&FRÉì∞¢ñbÜ∆ˆFVDóFV“ó∆ñW"Á7F˜fñFVÚÇì∞¢∆ˆFVDóFV”◊∆ñVDóFV”÷∆ñVE&Wfó6ñˆ„÷ÁV∆√∞¢∆ñ&6µ&ˆw&W73◊∆ñ&6¥W'&˜#÷ÁV∆√∂WF˜∆î&∆ˆ6∂VC÷f«6S∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢&WGW&„∞¢–¢6ˆÁ7BF&vWC◊˜6óFñˆ‚á&˜rì∞¢ñbÜ∆ˆFVDóFV“”◊&˜rÊ7W'&VÁEˆóFV“ó∞¢6WE7ñÊ5&FRÉì∞¢∆ˆFVDóFV”◊&˜rÊ7W'&VÁEˆóFV”∞¢∆ñ&6µ&ˆw&W73◊∆ñ&6¥W'&˜#÷ÁV∆√∂WF˜∆î&∆ˆ6∂VC÷f«6S∞¢∆ñVDóFV”÷ÁV∆√∞¢∆ñVE&Wfó6ñˆ„◊&˜rÁ&Wfó6ñˆ„∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢6ˆÁ7B÷VFñ◊∑fñFVÙñCß&˜rÁfñFVıˆñB«7F'E6V6ˆÊG3ßF&vWG”∞¢ñbá&˜rÁ∆ññÊró∆ñW"Ê∆ˆEfñFVÙ'îñBÜ÷VFñì∞¢V«6R∆ñW"Ê7VUfñFVÙ'îñBÜ÷VFñì∞¢&WGW&„∞¢–¢6ˆÁ7B7FFT6ˆFS◊∆ñW"ÊvWE∆ñW%7FFRÇì∞¢ñbÜ∆ñVE&Wfó6ñˆ‚”◊&˜rÁ&Wfó6ñˆ‚ó∞¢6WE7ñÊ5&FRÉì∞¢∆ñVE&Wfó6ñˆ„◊&˜rÁ&Wfó6ñˆ„∞¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢ñbÇ&˜rÁ∆ññÊró∞¢∆ñW"ÁW6UfñFVÚÇì∞¢ñbÑ÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì‚„3Ró∆ñW"Á6VVµFÚáF&vWB«G'VRì∞¢÷V«6W∞¢ñbÑ÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì‚„3Ró∆ñW"Á6VVµFÚáF&vWB«G'VRì∞¢ñbá7FFT6ˆFR””ó∆ñW"Á∆ïfñFVÚÇì∞¢–¢÷V«6Rñbá&˜rÁ∆ññÊrbg7FFT6ˆFS”””ó∞¢6ˆÁ7BG&ñgC◊F&vWB◊∆ñW"ÊvWD7W'&VÁEFñ÷RÇí∆Fó7FÊ6S‘÷FÇÊ'2ÜG&ñgBì∞¢ñbÜFó7FÊ6S„2ó∑6WE7ñÊ5&FRÉì∑∆ñW"Á6VVµFÚáF&vWB«G'VRì∑–¢V«6RñbÜFó7FÊ6S‚„ÉRó∂ñbÇ6WE7ñÊ5&FRÜG&ñgC„Û„#S¢„sRíbfFó7FÊ6S„„bó∆ñW"Á6VVµFÚáF&vWB«G'VRì∑–¢V«6R6WE7ñÊ5&FRÉì∞¢÷V«6W∞¢6WE7ñÊ5&FRÉì∞¢ñbÇ&˜rÁ∆ññÊrbg7FFT6ˆFS”””ó∑∆ñW"ÁW6UfñFVÚÇì∂ñbÑ÷FÇÊ'2á∆ñW"ÊvWD7W'&VÁEFñ÷RÇí◊F&vWBì‚„3Ró∆ñW"Á6VVµFÚáF&vWB«G'VRì∑–¢V«6Rñbá&˜rÁ∆ññÊrbg7FFT6ˆFS”””"óÇw&W7V÷RríÊÜñFFV„÷f«6S∞¢–¢–¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbá&VFñÊró&WGW&‚&VFñÊs∞¢6ˆÁ7BWˆ6É◊6Ê6Ü˜DWˆ6Ç«fW'6ñˆ„◊&V6˜fW'ïfW'6ñˆ„∞¢6ˆÁ7B˜W&Fñˆ„“Ü7ñÊ2Çì”Á∞¢6ˆÁ7B&Vf˜&S◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóBvó&VEvF6Ö&VEvóFÑFVF∆ñÊRÇÇì”Á6"Á'2Çwvó&VE˜vF6Ö˜6Ê6Ü˜Br«∑FñCßFá&VG“íì∞¢ñbÜWˆ6Ç”◊6Ê6Ü˜DWˆ6á«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ÚÚÊWfW"«íÜ˜7B6Ê6Ü˜B&WVW7FVB&Vf˜&Rf˜&Vw&˜VÊBˆÊWGv˜&≤&V6˜fW'í‡¢ñbáfW'6ñˆ‚”◊&V6˜fW'ïfW'6ñˆÁ«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró&WGW&‚f«6S∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRóFá&˜rÊWrW'&˜"Çtˆff∆ñÊRrì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá&˜rbbFFó∞¢VÊFñÊt∆ñÊ¥FC÷ÁV∆√∞¢ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC“rs∞¢–¢&˜s÷FF∞¢ñbá&˜ró∞¢6ˆÁ7B&V6VófVC◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7BvS‘÷FÇÊ÷ÇÉƒFFRÁ'6Rá&˜rÁ6W'fW%˜Fñ÷Rí‘FFRÁ'6Rá&˜rÁWFFVEˆBíó«√∞¢&˜rÁ∆ñ&6¥Ê6Ü˜#◊&V6VófVB÷vR“á&V6VófVB÷&Vf˜&RíÛ#∞¢÷V«6RñbÜ¶ˆñÊVBó∂ñbÜ÷ñÊíó∂VÊD÷ñÊíÇì∑&WGW&„∑÷6∆˜6RÇì∑–¢ñbá&V6˜fW'ïVÊFñÊró∞¢&V6˜fW'ïVÊFñÊs÷f«6S∞¢ÚÚ&V«íFÜRg&W6ÇÜ˜7B6Ê6Ü˜BˆÊ6R¬WfV‚vÜV‚óG2&Wfó6ñˆ‚Ü2Ê˜B6ÜÊvVB‡¢ñbá&VGíbf¶ˆñÊVBbg&˜sÚÁfñFVıˆñBó∞¢6ˆÁ7BVÊFVC◊∆ñW"ÊvWE∆ñW%7FFRÇì”””∞¢6ˆÁ7BGW&Fñˆ„◊∆ñW"ÊvWDGW&Fñˆ‚Çì∞¢6ˆÁ7BDVÊC÷VÊFVBbg&˜rÁ∆ññÊrbf∆ˆFVDóFV”””◊&˜rÊ7W'&VÁEˆóFV“bg∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊&˜rÁfñFVıˆñBbdÁV÷&W"Êó4fñÊóFRÜGW&Fñˆ‚íbfGW&Fñˆ„„bg˜6óFñˆ‚á&˜rì„÷GW&Fñˆ‚”#∞¢ÚÚ7W7VÊFVB∆ñW"÷í&W˜'BT‰DTB&Vf˜&RFÜR6Ü&VBfñFVÚÜ2VÊFVB‡¢ñbÇDVÊBó∂∆ñVE&Wfó6ñˆ„÷ÁV∆√∂ñbÜVÊFVBó∆ñVDóFV”÷ÁV∆√∑–¢–¢–¢7ñÊ6á&ˆÊó¶RÇì∞¢&VÊFW"Çì∞¢ñbá&VGíbf6‰6ˆÁG&ˆ¬Çíbg&˜sÚÁ∆ññÊrbg∆ñW"ÊvWE∆ñW%7FFRÇì”””ófˆñBGfÊ6RÇì∞¢“íÇì∞¢&VFñÊs÷˜W&Fñˆ„∞¢G'ó∑&WGW&‚vóB˜W&Fñˆ„∑÷6F6ÇÜW'&˜"ó∂ñbÜWˆ6É””◊6Ê6Ü˜DWˆ6Çbgñ˜WGV&Ufó6ñ&∆RÇíó∂ñbáfW'6ñˆ‚”◊&V6˜fW'ïfW'6ñˆ‚ó&WGW&‚f«6S∑Fá&˜rW'&˜#∑◊–¢fñÊ∆«ó∂ñbá&VFñÊs””÷˜W&Fñˆ‚ó&VFñÊs÷ÁV∆√∑–¢–¢7ñÊ2gVÊ7Fñˆ‚6ˆ÷÷ÊBÜ˜W&Fñˆ‚∆&w3◊∑“∆¶ˆñ‰gFW#÷f«6Ró∞¢ñbÜ'W7ó«¬f∆ñBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢6ˆÁ7BWˆ6É◊6Ê6Ü˜DWˆ6É∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Öˆ6ˆ÷÷ÊBr«∑FñCßFá&VB∆˜W&Fñˆ‚∆WáV7FVCß&˜sÚÁ&Wfó6ñˆÁ«∆ÁV∆¬¬‚‚Ê&w7“ì∞¢ñbÜWˆ6Ç”◊6Ê6Ü˜DWˆ6á«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá&VFñÊrñvóB&VFñÊrÊ6F6ÇÇÇì”Á∑“ì∞¢ñbÜWˆ6Ç”◊6Ê6Ü˜DWˆ6á«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢vóB&Vg&W6ÇÇì∞¢ñbÜWˆ6Ç”◊6Ê6Ü˜DWˆ6á«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbÇFFó∞¢7FGW2ÇuFÜR'Gí6ÜÊvVB‚G'ívñ‚vóFÇFÜRWFFVBVWVR‚rì∞¢&WGW&„∞¢–¢ñbÜ¶ˆñ‰gFW"ñvóB¶ˆñ‚Çì∞¢&WGW&‚G'VS∞¢÷fñÊ∆«ó∂'W7ì÷f«6S∑–¢–¢6ˆÁ7BGfÊ6S÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbá&V6˜fW'ïVÊFñÊw«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚w«¬ÊfñvF˜"Êˆ‰∆ñÊW«¬6‰6ˆÁG&ˆ¬Çó«¬&VGó«¬&˜sÚÁ∆ññÊw«∆∆ˆFVDóFV“”◊&˜rÊ7W'&VÁEˆóFV◊««∆ñVDóFV“”÷∆ˆFVDóFV◊«¿¢∆ñW"ÊvWE∆ñW%7FFRÇí””««∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñB”◊&˜rÁfñFVıˆñBó&WGW&„∞¢6ˆÁ7BGW&Fñˆ„◊∆ñW"ÊvWDGW&Fñˆ‚Çì∞¢ñbÇÁV÷&W"Êó4fñÊóFRÜGW&Fñˆ‚ó«∆GW&Fñˆ„√”««˜6óFñˆ‚á&˜rì∆GW&Fñˆ‚”"ó&WGW&„∞¢vóB6ˆ÷÷ÊBÇvGfÊ6Rrì∞¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚¶ˆñ‚ÜÊFófT6ˆÁG&ˆ«3÷f«6Ró∞¢ñbÇ&˜sÚÁfñFVıˆñG«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbÜ¶ˆñÊVBó∞¢ñbá&VGíó∑6WE7ñÊ5&FRÉì∑∆ñW"Á6VVµFÚá˜6óFñˆ‚á&˜rí«G'VRì∂ñbá&˜rÁ∆ññÊró∆ñW"Á∆ïfñFVÚÇì∂V«6R∆ñW"ÁW6UfñFVÚÇì∑–¢&WGW&„∞¢–¢¶ˆñÊVC◊G'VS∞¢&VÊFW"Çì∞¢6ˆÁ7BFˆ∂V„“≤∂vVÊW&Fñˆ„∞¢G'ó∞¢6ˆÁ7BïC÷vóBvó&VEïDíÇì∞¢ñbÇf∆ñBÇó«¬¶ˆñÊVG««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢6ˆÁ7BF&vWC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢ÇwfñFVÚríÊVÊBáF&vWBì∞¢∆ñW#÷ÊWrïBÂ∆ñW"áF&vWB«∑vñGFÉ¢sRr∆ÜVñváC£#C«∆ñW%f'3ß∂˜&ñvñ„¶∆ˆ6Fñˆ‚Ê˜&ñvñ‚«∆ó6ñÊ∆ñÊS£∆6ˆÁG&ˆ«3¶ÊFófT6ˆÁG&ˆ«3””◊G'VSÛ£∆Fó6&∆V∂#¶ÊFófT6ˆÁG&ˆ«3””◊G'VSÛ£“∆WfVÁG3ß∞¢ˆÂ&VGì¢Çì”Á∞¢ñbÇf∆ñBÇó««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢&VGì◊G'VS∞¢WFFT÷˜fñUfˆ«V÷RÇì∞¢«ïvF6ÑVFñÚÇì∞¢Çw˜ríÊÜñFFV„÷f«6S∞¢7ñÊ6á&ˆÊó¶RÇì∞¢&VÊFW"Çì∞¢“¿¢ˆÂ7FFT6ÜÊvS¶WfVÁC”Á∞¢ñbÇf∆ñBÇó«¬&VGó««Fˆ∂V‚”÷vVÊW&Fñˆ‚ó&WGW&„∞¢ñbÜWfVÁBÊFF”””ófˆñBGfÊ6RÇì∞¢ñbÜWfVÁBÊFF”””ó∞¢∆ñ&6¥W'&˜#÷ÁV∆√∂WF˜∆î&∆ˆ6∂VC÷f«6S∞¢ñbá&˜sÚÁ∆ññÊrbg∆ñW"ÊvWEfñFVÙFFÚ‚ÇìÚÁfñFVıˆñC””◊&˜rÁfñFVıˆñBó∑∆ñVDóFV”÷∆ˆFVDóFV”∂WFÙfˆ∆EvF6Ñ˜FñˆÁ2Çì∑–¢Çw&W7V÷RríÊÜñFFV„◊G'VS∞¢ñbÇ&˜sÚÁ∆ññÊrbb6Ü&VE∆ïVÊFñÊrÇíó∆ñW"ÁW6UfñFVÚÇì∞¢–¢ñbÜWfVÁBÊFF”””"bg&˜sÚÁ∆ññÊróÇw&W7V÷RríÊÜñFFV„÷f«6S∞¢“¿¢ˆ‰WF˜∆î&∆ˆ6∂VC¢Çì”Á∞¢ñbáf∆ñBÇíbgFˆ∂V„””÷vVÊW&Fñˆ‚bg&˜sÚÁ∆ññÊró∂WF˜∆î&∆ˆ6∂VC◊G'VS∑Çw&W7V÷RríÊÜñFFV„÷f«6S∑–¢“¿¢ˆ‰W'&˜#¶WfVÁC”Á∞¢ñbÇf∆ñBÇó««Fˆ∂V‚”÷vVÊW&FñˆÁ«¬&˜sÚÁfñFVıˆñBó&WGW&„∞¢∆ñ&6¥W'&˜#◊∂óFV”ß&˜rÊ7W'&VÁEˆóFV“∆6ˆFS¶WfVÁBÊFF”∞¢&VÊFW"Çì∞¢–¢◊“ì∞¢÷6F6ÇÜW'&˜"ó∂ñbáFˆ∂V„””÷vVÊW&Fñˆ‚ñ6∆˜6RÇì∑Fá&˜rW'&˜#∑–¢–¢6ˆÁ7Bˆ∆√÷7ñÊ2Üf˜&6S÷f«6Rì”Á∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ró««ˆ∆∆ñÊw«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑&V6˜fW'ïVÊFñÊs◊G'VS∑6WEvF6Ö&V6˜fW'íÇtˆff∆ñÊR+rvóFñÊrf˜"ñÁFW&ÊWBrì∑&WGW&„∑–¢ñbÇf˜&6RbdFFRÊÊ˜rÇì∆ÊWáE6Ê6Ü˜E&WG'íó&WGW&„∞¢6ˆÁ7BWˆ6É◊6Ê6Ü˜DWˆ6Ç«fW'6ñˆ„◊&V6˜fW'ïfW'6ñˆ‚∆GFV◊C◊∑”∞¢∆WB&WG'îg&W6É÷f«6S∞¢ˆ∆∆ñÊs÷GFV◊C∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóB&Vg&W6ÇÇì∞¢ñbÜWˆ6Ç”◊6Ê6Ü˜DWˆ6á«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbá&W7V«C””÷f«6W««fW'6ñˆ‚”◊&V6˜fW'ïfW'6ñˆ‚ó∑&WG'îg&W6É◊G'VS∑&WGW&„∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑vF6Ñˆff∆ñÊRÇì∑&WGW&„∑–¢6Ê6Ü˜Dfñ«W&W3”∂ÊWáE6Ê6Ü˜E&WG'ì”∑6WEvF6Ö&V6˜fW'íÇì∞¢÷6F6á∞¢ñbÜWˆ6É””◊6Ê6Ü˜DWˆ6Çbgñ˜WGV&Ufó6ñ&∆RÇíó∞¢&V6˜fW'ïVÊFñÊs◊G'VS∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑vF6Ñˆff∆ñÊRÇì∑&WGW&„∑–¢ñbáfW'6ñˆ‚”◊&V6˜fW'ïfW'6ñˆ‚ó∑&WG'îg&W6É◊G'VS∑&WGW&„∑–¢6Ê6Ü˜Dfñ«W&W2≤≥∞¢ÊWáE6Ê6Ü˜E&WG'ì‘FFRÊÊ˜rÇí¥÷FÇÊ÷ñ‚ÉS√£"¢§÷FÇÊ÷ñ‚á6Ê6Ü˜Dfñ«W&W2√Bíì∞¢6WEvF6Ö&V6˜fW'íá6Ê6Ü˜Dfñ«W&W3„”3Út6ˆÊÊV7Fñˆ‚ñÁFW''WFVB‚s¢u&V6ˆÊÊV7FñÊ~(
br«6Ê6Ü˜Dfñ«W&W3„”2ì∞¢–¢÷fñÊ∆«ó∞¢ñbáˆ∆∆ñÊs””÷GFV◊Bó∞¢ˆ∆∆ñÊs÷ÁV∆√∞¢ñbá&WG'îg&W6ÇbfWˆ6É””◊6Ê6Ü˜DWˆ6Çbgñ˜WGV&Ufó6ñ&∆RÇíbfÊfñvF˜"Êˆ‰∆ñÊRófˆñBˆ∆¬áG'VRì∞¢–¢–¢”∞¢gVÊ7Fñˆ‚vF6Ñˆff∆ñÊRÇó∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ríó&WGW&„∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíó&WVW7Eñ˜UGV&U&V6˜fW'íÇì∞¢V«6RñbÇ'&˜w6W"ÊÜ5&ˆˆ“Çíó&WGW&„∞¢6WEvF6Ö&V6˜fW'íÇtˆff∆ñÊR+rvóFñÊrf˜"ñÁFW&ÊWBrì∞¢–¢gVÊ7Fñˆ‚7W7VÊEvF6Ö∆ñ&6≤Çó∞¢∆ñ&6µ&ˆw&W73÷ÁV∆√∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ríó&WGW&„∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíó&WVW7Eñ˜UGV&U&V6˜fW'íÇì∞¢–¢gVÊ7Fñˆ‚&V6˜fW%vF6Ö∆ñ&6≤ÜWfVÁBó∞¢ñbÜFˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró∂ñbÜWfVÁCÚÁGóS””“wfó6ñ&ñ∆óGñ6ÜÊvRró7W7VÊEvF6Ö∆ñ&6≤Çì∑&WGW&„∑–¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFVÁ««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚ríó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑vF6Ñˆff∆ñÊRÇì∑&WGW&„∑–¢ñbáñ˜WGV&Ufó6ñ&∆RÇíó∑&WVW7Eñ˜UGV&U&V6˜fW'íÇì∑fˆñBˆ∆¬áG'VRì∑–¢V«6R∂'&˜w6W"Ê6ÜV6µv∂U7G&V“Çì∑fˆñB'&˜w6W"Á&V6˜fW"Üf«6Rì∑–¢–¢Çw&V6ˆÊÊV7BríÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇf∆ñBÇó««ÇwÊV¬ríÊÜñFFV‚ó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑vF6Ñˆff∆ñÊRÇì∑&WGW&„∑–¢6WEvF6Ö&V6˜fW'íÇu&V6ˆÊÊV7FñÊ~(
brì∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíó∑&WVW7Eñ˜UGV&U&V6˜fW'íÇì∂vóBˆ∆¬áG'VRì∑–¢V«6R'&˜w6W"Á&V6˜fW"áG'VRì∞¢”∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvW6Ü˜rr«&V6˜fW%vF6Ö∆ñ&6≤ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«7W7VÊEvF6Ö∆ñ&6≤ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çvˆff∆ñÊRr«vF6Ñˆff∆ñÊRì∞¢gVÊ7Fñˆ‚7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«∆ñÁFW'f¬”÷ÁV∆¬ó&WGW&„∞¢6Ê6Ü˜Dfñ«W&W3”∂ÊWáE6Ê6Ü˜E&WG'ì”∞¢ñÁFW'f√◊6WDñÁFW'f¬áˆ∆¬√#ì∞¢&WGW&‚&Vg&W6ÇÇì∞¢–¢gVÊ7Fñˆ‚6V∆V7E6˜W&6Rá6˜W&6Ró∞¢6ˆÁ7Bñ˜WGV&S◊6˜W&6S””“wñ˜WGV&Rs∞¢ñbáÇwñ˜WGV&RríÊÜñFFV„””“ñ˜WGV&Ró&WGW&„∞¢7F˜Çì∞¢Çwñ˜WGV&RríÊÜñFFV„“ñ˜WGV&S∞¢ÇváóW&&V“ríÊÜñFFV„◊ñ˜WGV&S∞¢&V÷V÷&W%vF6Ö'GíÇì∞¢f˜"Ü6ˆÁ7BÊ÷Rˆb≤váóW&&V“r¬wñ˜WGV&Ru“ó∞¢6ˆÁ7B'WGFˆ„◊Çw6˜W&6R“r∂Ê÷Rí«6V∆V7FVC◊6˜W&6S””÷Ê÷S∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrá6V∆V7FVBíì∞¢'WGFˆ‚Ê6∆74Ê÷S◊6V∆V7FVCÚw&ñ÷'ís¢vvÜ˜7Bs∞¢–¢&WGW&‚7F'Eñ˜UGV&Uˆ∆∆ñÊrÇì∞¢–¢6ˆÁ7BÜÊF∆UvF6ÑñÁfóFS÷7Fñˆ‚Ü7ñÊ2WfVÁC”Á∞¢6ˆÁ7BñÁfóFS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷¶ˆñ‚◊vF6Ö“rì∞¢ñbÇñÁfóFW«¬f∆ñBÇó«∆÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢6WEvF6Ö'Gî˜V‚áG'VRì∞¢ñbÜñÁfóFRÊFF6WBÁvó&VD¶ˆñÂvF6É””“váóW&&V“ró∞¢6V∆V7E6˜W&6RÇváóW&&V“rì∞¢Çv'&˜w6W"◊7FGW2ríÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∞¢vóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&„∞¢–¢vóBá6V∆V7E6˜W&6RÇwñ˜WGV&Rró««7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó««&Vg&W6ÇÇíì∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢Çw7FGW2ríÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢vÊV&W7Bw“ì∞¢ñbÇ&˜sÚÁfñFVıˆñBó∑7FGW2ÇuFÜW&Ró2ÊÚ7FófRvF6Ç'Gíñ‚FÜó26ÜB‚rì∑&WGW&„∑–¢vóB¶ˆñ‚Çì∞¢“ì∞¢BÇv6ÜD∆ˆrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆ÜÊF∆UvF6ÑñÁfóFRì∞¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷˜V‚÷∆ófR◊'Gír∆7Fñˆ‚Ü7ñÊ2WfVÁC”Á∞¢ñbÇf∆ñBÇó«¬≤wñ˜WGV&Rr¬váóW&&V“u“ÊñÊ6«VFW2ÜWfVÁBÊFWFñ¬íó&WGW&„∞¢ñbÜ÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VBó∑Fˆ7BÇt6∆˜6Rñ˜W"7W'&VÁB÷ñÊí◊∆ñW"&Vf˜&R¶ˆñÊñÊrÊ˜FÜW"vF6Ç'Gí‚rì∑&WGW&„∑–¢6WEvF6Ö'Gî˜V‚áG'VRì∞¢ñbÜWfVÁBÊFWFñ√””“váóW&&V“ró∞¢ñbáÇváóW&&V“ríÊÜñFFV‚ó6V∆V7E6˜W&6RÇváóW&&V“rì∞¢ñbÜ'&˜w6W"Êó5&ófFRÇíó∑Fˆ7BÇtfñÊó6Ç˜"6∆˜6Rñ˜W"&ófFR'&˜w6W"6WGWfó'7B‚rì∑&WGW&„∑–¢vóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢÷V«6W∞¢vóBá6V∆V7E6˜W&6RÇwñ˜WGV&Rró««7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó««&Vg&W6ÇÇíì∞¢ñbá&˜sÚÁfñFVıˆñBñvóB¶ˆñ‚Çì∂V«6R7FGW2ÇuFÜó2vF6Ç'GíÜ2VÊFVB‚rì∞¢–¢“íì∞¢Çv∆ñÊ≤ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∂ñbáñ˜WGV&Ufó6ñ&∆RÇíbg&˜sÚÁfñFVıˆñBñvóB6Ü&Uvó&VEvF6Ñ∆ñÊ≤áFá&VB¬wñ˜WGV&Rrì∑“ì∞¢Çv'&˜w6W"÷∆ñÊ≤ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∂ñbáf∆ñBÇíbf'&˜w6W"ÊÜ5&ˆˆ“Çíbb'&˜w6W"Êó5&ófFRÇíñvóB6Ü&Uvó&VEvF6Ñ∆ñÊ≤áFá&VB¬váóW&&V“rì∑“ì∞¢Çw6Ü&RríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«∆÷ñÊó««7FFRÊ7FófUFá&VB”◊Fá&VG«¬&˜sÚÁfñFVıˆñBó&WGW&„∞¢vóB6VÊD6ÜD&ˆGíÖtï$TEıîıUET$Uı%EïÙîÂdïDR«Çw6Ü&Rrí¬Çì”ÁFˆ7BÇuvF6Ç'GíñÁfóFFñˆ‚˜7FVBñ‚6ÜB‚ríì∞¢“ì∞¢Çw6˜W&6R÷áóW&&V“ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á6V∆V7E6˜W&6RÇváóW&&V“ríì∞¢Çw6˜W&6R◊ñ˜WGV&RríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á6V∆V7E6˜W&6RÇwñ˜WGV&Rríì∞¢6ˆÁ7BVÁG'ì◊ÇvVÁG'írí∆VÁG'î7FñˆÁ3÷VÁG'íÁVW'ï6V∆V7F˜"Çu∂FF÷VÁG'í÷7FñˆÁ5“rí∆VÁG'ï6W'fñ6W3÷VÁG'íÁVW'ï6V∆V7F˜"Çu∂FF÷VÁG'í◊6W'fñ6W5“rí∆VÁG'îÜñÁC÷VÁG'íÁVW'ï6V∆V7F˜"Çu∂FF÷VÁG'í÷ÜñÁE“rì∞¢∆WBVÁG'î÷ˆFS“v¶ˆñ‚r∆VÁG'î'W7ì÷f«6S∞¢gVÊ7Fñˆ‚6WDVÁG'ï7FWÜ÷ˆFS÷ÁV∆¬ó∞¢ñbÜ÷ˆFRñVÁG'î÷ˆFS÷÷ˆFS∞¢VÁG'î7FñˆÁ2ÊÜñFFV„“÷ˆFS∂VÁG'ï6W'fñ6W2ÊÜñFFV„“÷ˆFS∞¢VÁG'îÜñÁBÁFWáD6ˆÁFVÁC“÷ˆFSÚu7F'BvF6ÜñÊr˜"¶ˆñ‚g&ñVÊG2ñ‚FÜó26ÜB‚s¶÷ˆFS””“v¶ˆñ‚sÚt6Üˆ˜6RFÜRGóRˆb'Gíñ˜W"g&ñVÊG2&RvF6ÜñÊr‚s¢t6Üˆ˜6RvÜBñ˜RvÁBFÚvF6Ç‚s∞¢–¢gVÊ7Fñˆ‚6Ü˜u'GîVÁG'íÇó∞¢ÊV¬Á6WDGG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚r¬rrì∂VÁG'íÊÜñFFV„÷f«6S∑ÇvVÁG'í÷&6≤ríÊÜñFFV„◊G'VS∞¢6WDVÁG'ï7FWÇì∂«î6ÜEfñWrÇì∑&V÷V÷&W%vF6Ö'GíÇì∞¢–¢gVÊ7Fñˆ‚fñÊó6Ö'GîVÁG'íÇó∞¢ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷VÁG'í÷˜V‚rì∂VÁG'íÊÜñFFV„◊G'VS∞¢ÇvVÁG'í÷&6≤ríÊÜñFFV„÷f«6S∂«î6ÜEfñWrÇì∑&V÷V÷&W%vF6Ö'GíÇì∞¢–¢VÁG'íÁVW'ï6V∆V7F˜"Çu∂FF÷VÁG'í÷6∆˜6U“ríÊˆÊ6∆ñ6≥“Çì”Á6WEvF6Ö'Gî˜V‚Üf«6Rì∞¢VÁG'íÁVW'ï6V∆V7F˜"Çu∂FF÷VÁG'í÷&6µ“ríÊˆÊ6∆ñ6≥“Çì”Á6WDVÁG'ï7FWÇì∞¢f˜"Ü6ˆÁ7B'WGFˆ‚ˆbVÁG'íÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷VÁG'í÷÷ˆFU“ríñ'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á6WDVÁG'ï7FWÜ'WGFˆ‚ÊFF6WBÊVÁG'î÷ˆFRì∞¢f˜"Ü6ˆÁ7B'WGFˆ‚ˆbVÁG'íÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷VÁG'í◊&˜fñFW%“ríñ'WGFˆ‚ÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbÜVÁG'î'W7ó«¬f∆ñBÇíó&WGW&„∞¢VÁG'î'W7ì◊G'VS∞¢G'ó∞¢6ˆÁ7B&˜fñFW#÷'WGFˆ‚ÊFF6WBÊVÁG'ï&˜fñFW"∆÷ˆFS÷VÁG'î÷ˆFS∞¢fñÊó6Ö'GîVÁG'íÇì∞¢ñbá&˜fñFW#””“wñ˜WGV&Rró∞¢vóBá6V∆V7E6˜W&6RÇwñ˜WGV&Rró««7F'Eñ˜UGV&Uˆ∆∆ñÊrÇó««&Vg&W6ÇÇíì∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢ñbá&˜sÚÁfñFVıˆñBó∞¢7FGW2ÇuFÜW&Ró2«&VGíñ˜UGV&R'Gíñ‚FÜó26ÜB‚¶ˆñ‚FÚvF6ÇFˆvWFÜW"‚rì∞¢ñbÜ÷ˆFS””“v¶ˆñ‚rñvóB¶ˆñ‚Çì∞¢V«6RÇv¶ˆñ‚ríÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢÷V«6RñbÜ÷ˆFS””“v¶ˆñ‚ró∞¢7FGW2ÇtÊÚñ˜UGV&R'Gíó2∆ññÊr‚7FRñ˜UGV&R∆ñÊ≤FÚ7F'BˆÊR‚rì∞¢ÇwW&¬ríÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢÷V«6W∞¢ÇwW&¬ríÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢7FGW2Çu7FRñ˜UGV&R∆ñÊ≤FÚ7F'BFÜR'Gí‚rì∞¢–¢÷V«6W∞¢6V∆V7E6˜W&6RÇváóW&&V“rì∞¢ñbÜ÷ˆFS””“v¶ˆñ‚rñvóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢V«6RÇv'&˜w6W"◊7FGW2ríÁFWáD6ˆÁFVÁC“t6Üˆ˜6R6W'fñ6R¬˜V‚ñ˜W"&ófFR'&˜w6W"¬ÊB6Ü&RvÜV‚ñ˜W"fñFVÚó2&VGí‚s∞¢–¢÷fñÊ∆«ó∂VÁG'î'W7ì÷f«6S∑–¢“ì∞¢ÇvVÁG'í÷&6≤ríÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷7FófRró«∆'&˜w6W"ÊÜ5&ˆˆ“Çó«∆¶ˆñÊVBó&WGW&„∞¢7F˜Çì∑6Ü˜u'GîVÁG'íÇì∞¢”∞¢Çv˜V‚ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á∞¢6ˆÁ7B˜VÊñÊs◊ÇwÊV¬ríÊÜñFFV„∞¢6WEvF6Ö'Gî˜V‚Ü˜VÊñÊrì∞¢ñbÜ˜VÊñÊró6Ü˜u'GîVÁG'íÇì∞¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚7V&÷óBÇó∞¢ñbáVÊFñÊt∆ñÊ¥FG«∆'W7ó«¬ñ˜WGV&Ufó6ñ&∆RÇó«¬á&˜rbb6‰6ˆÁG&ˆ¬Çííó&WGW&„∞¢6ˆÁ7BñÁWC◊ÇwW&¬rí∆∆ñÊ≥÷ñÁWBÁf«VR∆ñC◊vó&VEñ˜UGV&TñBÜ∆ñÊ≤ì∞¢ñbÇñBó∑ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC“tVÁFW"f∆ñBñ˜UGV&R∆ñÊ≤‚s∂ñÁWBÊfˆ7W2Çì∑&WGW&„∑–¢6ˆÁ7BWˆ6É◊6Ê6Ü˜DWˆ6Ç«&Wfó6ñˆ„◊&˜sÚÁ&Wfó6ñˆÁ«∆ÁV∆¬∆˜W&Fñˆ„◊&˜sÚw&W∆6Rs¢w7F'Br∆GFV◊C◊∑”∞¢6ˆÁ7Bó47W'&VÁC“Çì”ÁVÊFñÊt∆ñÊ¥FC””÷GFV◊Bbgñ˜WGV&Ufó6ñ&∆RÇíbg6Ê6Ü˜DWˆ6É””÷Wˆ6É∞¢VÊFñÊt∆ñÊ¥FC÷GFV◊C∞¢WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çì∞¢ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC“u7F'FñÊrfñFV˛(
bs∞¢G'ó∞¢6ˆÁ7B∆&V√÷vóBfñFVıFóF∆RÜñBì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÇá&˜sÚÁ&Wfó6ñˆÁ«∆ÁV∆¬í”◊&Wfó6ñˆÁ««&˜rbb6‰6ˆÁG&ˆ¬Çíó∑ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC“uFÜR'Gí6ÜÊvVB‚G'ívñ‚‚s∑&WGW&„∑–¢6ˆÁ7B7F'FVC÷vóB6ˆ÷÷ÊBÜ˜W&Fñˆ‚«∂÷VFñ¶ñB∆∆&V«“«G'VRì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbá7F'FVBbfñÁWBÁf«VS””÷∆ñÊ≤ññÁWBÁf«VS“rs∞¢ÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC◊7F'FVCÚrs¢t6˜V∆BÊ˜B7F'BFÜRfñFVÚ‚&Vg&W6ÇFÜR'GíÊBG'ívñ‚‚s∞¢÷6F6ÇÜW'&˜"ó∂ñbÜó47W'&VÁBÇíóÇvFB◊7FGW2ríÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂ñbáVÊFñÊt∆ñÊ¥FC””÷GFV◊Bó∑VÊFñÊt∆ñÊ¥FC÷ÁV∆√∑WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çì∑◊–¢–¢Çw7F'BríÊˆÊ6∆ñ6≥÷7Fñˆ‚á7V&÷óBì∞¢6ˆÁ7B∆ñÊ¥ñÁWC◊ÇwW&¬rí∆FDfVVF&6≥◊ÇvFB◊7FGW2rí∆FD∆ñÊ¥'WGFˆ„◊ÇvFBrì∞¢∆ñÊ¥ñÁWBÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr¬Çì”Á∞¢ñbÇVÊFñÊt∆ñÊ¥FBñFDfVVF&6≤ÁFWáD6ˆÁFVÁC“rs∞¢“ì∞¢∆ñÊ¥ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∞¢ñbÜWfVÁBÊ∂Wí”“tVÁFW"w«∆WfVÁBÊó46ˆ◊˜6ñÊw«∆WfVÁBÁ&WVBó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ&˜w«¬Ç&˜rÁfñFVıˆñBbf6‰6ˆÁG&ˆ¬ÇííóÇw7F'BríÊ6∆ñ6≤Çì∞¢V«6RFD∆ñÊ¥'WGFˆ‚Ê6∆ñ6≤Çì∞¢“ì∞¢FD∆ñÊ¥'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbáVÊFñÊt∆ñÊ¥FG«∆'W7ó«¬&˜w«¬ñ˜WGV&Ufó6ñ&∆RÇíó&WGW&„∞¢6ˆÁ7B∆ñÊ≥÷∆ñÊ¥ñÁWBÁf«VS∞¢6ˆÁ7BñC◊vó&VEñ˜UGV&TñBÜ∆ñÊ≤ì∞¢ñbÇñBó∞¢FDfVVF&6≤ÁFWáD6ˆÁFVÁC“tVÁFW"f∆ñBñ˜UGV&R∆ñÊ≤‚s∞¢∆ñÊ¥ñÁWBÊfˆ7W2Çì∞¢&WGW&„∞¢–¢6ˆÁ7BGFV◊C◊∑”∞¢6ˆÁ7Bó47W'&VÁC“Çì”ÁVÊFñÊt∆ñÊ¥FC””÷GFV◊Bbgñ˜WGV&Ufó6ñ&∆RÇì∞¢VÊFñÊt∆ñÊ¥FC÷GFV◊C∞¢WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çì∞¢FDfVVF&6≤ÁFWáD6ˆÁFVÁC“tFFñÊrFÚWÊWáN(
bs∞¢G'ó∞¢6ˆÁ7B∆&V√÷vóBfñFVıFóF∆RÜñBì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BFFVC÷vóB6ˆ÷÷ÊBÇvFBr«∂÷VFñ¶ñB∆∆&V«“ì∞¢ñbÇó47W'&VÁBÇíó&WGW&„∞¢ñbÜFFVBbf∆ñÊ¥ñÁWBÁf«VS””÷∆ñÊ≤ñ∆ñÊ¥ñÁWBÁf«VS“rs∞¢FDfVVF&6≤ÁFWáD6ˆÁFVÁC÷FFVCÚtFFVBFÚWÊWáB‚s¢t6˜V∆BÊ˜B6ˆÊfó&“FÜRFB‚6ÜV6≤WÊWáB&Vf˜&RG'ññÊrvñ‚‚s∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜó47W'&VÁBÇíñFDfVVF&6≤ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∞¢ñbáVÊFñÊt∆ñÊ¥FC””÷GFV◊Bó∞¢VÊFñÊt∆ñÊ¥FC÷ÁV∆√∞¢WFFUñ˜UGV&T∆ñÊ¥6ˆÁG&ˆ«2Çì∞¢–¢–¢”∞¢Çw˜ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢6ˆÁ7B˜VÊñÊs“6ÜV∆¬Ê6∆74∆ó7BÊ6ˆÁFñÁ2Çwvó&VB◊vF6Ç÷f∆ˆFñÊrrì∞¢6WE˜Ü˜VÊñÊrì∞¢ñbÜ˜VÊñÊrbb¶ˆñÊVBñvóB¶ˆñ‚Çì∞¢“ì∞¢Çv¶ˆñ‚ríÊˆÊ6∆ñ6≥÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢ñbÜ¶ˆñÊVBó&WGW&‚¶ˆñ‚Çì∞¢vóB&Vg&W6ÇÇì∞¢ñbÇ&˜sÚÁfñFVıˆñBó∑7FGW2ÇuFÜó2vF6Ç'GíÜ2VÊFVB‚rì∑&WGW&„∑–¢vóB¶ˆñ‚Çì∞¢“ì∞¢Çw&W7V÷RríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíbf¶ˆñÊVBbg&VGíbg&˜sÚÁ∆ññÊrbg&˜rÁfñFVıˆñBó∂WF˜∆î&∆ˆ6∂VC÷f«6S∑∆ñW"Á∆ïfñFVÚÇì∑–¢“ì∞¢Çw&WG'íríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Á∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«¬¶ˆñÊVG«¬&˜sÚÁfñFVıˆñG«∆'W7ó««VÊFñÊu6Ü&VE∆ó««&V6˜fW'ïVÊFñÊw«¬ÊfñvF˜"Êˆ‰∆ñÊRó&WGW&„∞¢6∆˜6RáG'VRì∞¢&WGW&‚¶ˆñ‚áG'VRì∞¢“ì∞¢7ñÊ2gVÊ7Fñˆ‚7F'E6Ü&VE∆ñ&6≤Çó∞¢ñbÇñ˜WGV&Ufó6ñ&∆RÇó«¬6‰6ˆÁG&ˆ¬Çó«¬¶ˆñÊVG«¬&VGó«¬&˜sÚÁfñFVıˆñG«∆'W7ó««VÊFñÊu6Ü&VE∆íó&WGW&„∞¢ñbá&˜rÁ∆ññÊró∂vóB¶ˆñ‚Çì∑&WGW&„∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊW««&V6˜fW'ïVÊFñÊró∑7FGW2Çu&V6ˆÊÊV7FñÊr‚G'í∆ívñ‚ˆÊ6R6ˆÊÊV7FVB‚rì∑fˆñBˆ∆¬áG'VRì∑&WGW&„∑–¢6ˆÁ7BGFV◊C◊∂Wˆ6Éß6Ê6Ü˜DWˆ6Ç∆óFV”ß&˜rÊ7W'&VÁEˆóFV“«&Wfó6ñˆ„ß&˜rÁ&Wfó6ñˆÁ”∞¢6ˆÁ7BE˜6V6ˆÊG3◊˜6óFñˆ‚á&˜rì∞¢VÊFñÊu6Ü&VE∆ì÷GFV◊C∞¢Çw∆íríÊFó6&∆VC◊G'VS∑Çw∆íríÁFWáD6ˆÁFVÁC“u7F'FñÊr6Ü&VB∆ñ&6æ(
bs∞¢6ˆÁ7B7W'&VÁC“Çì”Áf∆ñBÇíbgñ˜WGV&Ufó6ñ&∆RÇíbg6Ê6Ü˜DWˆ6É””÷GFV◊BÊWˆ6Çbg&˜sÚÊ7W'&VÁEˆóFV”””÷GFV◊BÊóFV“bg∆ñW#∞¢G'ó∞¢6ˆÁ7B&W7V«C÷6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ìßG'VR∆E˜6V6ˆÊG7“ì∞¢ÚÚîı2&WVó&W2W6W"vW7GW&Rf˜"∆ˆ6¬∆ñ&6≤‚FÚÊ˜B∆WB‚ˆ∆FW"W6VB6Ê6Ü˜B6Ê6V¬FÜó2Wá∆ñ6óBÜ˜7B&WVW7B‡¢ñbÜ7W'&VÁBÇíóG'ó∑∆ñW"Á∆ïfñFVÚÇì∑÷6F6á∑–¢vóB&W7V«C∞¢÷fñÊ∆«ó∞¢ñbáVÊFñÊu6Ü&VE∆ì””÷GFV◊BóVÊFñÊu6Ü&VE∆ì÷ÁV∆√∞¢ñbÜ7W'&VÁBÇíó∑7ñÊ6á&ˆÊó¶RÇì∑&VÊFW"Çì∂ñbá&˜rÁ∆ññÊrbg∆ñW"ÊvWE∆ñW%7FFRÇí””óÇw&W7V÷RríÊÜñFFV„÷f«6S∑–¢–¢–¢Çw∆íríÊˆÊ6∆ñ6≥÷7Fñˆ‚á7F'E6Ü&VE∆ñ&6≤ì∞¢ÇwW6RríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ì¶f«6R∆E˜6V6ˆÊG3ß∆ñW"ÊvWD7W'&VÁEFñ÷RÇó“íì∞¢Çw6VV≤ríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇw∆ñ&6≤r«∑6Ü˜V∆E˜∆ìß&˜rÁ∆ññÊr∆E˜6V6ˆÊG3§÷FÇÊ÷ñ‚á∆ñW"ÊvWDGW&Fñˆ‚Çó«√ÉcCƒ÷FÇÊ÷ÇÉƒÁV÷&W"áÇw6V6ˆÊG2ríÁf«VRííó“íì∞¢Çw6∂óríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇvGfÊ6Rríì∞¢ÇvVÊBríÊˆÊ6∆ñ6≥÷7Fñˆ‚ÇÇì”Ê6ˆ÷÷ÊBÇvVÊBríì∞¢Çv∆VfRríÊˆÊ6∆ñ6≥“Çì”Á6WEvF6Ö'Gî˜V‚Üf«6Rì∞†¢6ˆÁ7B&W7F˜&UvF6Ö'Gì÷7Fñˆ‚Ü7ñÊ2Çì”Á∞¢∆WB6˜W&6S∞¢G'ó∑6˜W&6S◊6W76ñˆÂ7F˜&vRÊvWDóFV“á&W7F˜&T∂Wíì∑÷6F6á∑&WGW&„∑–¢ñbÇf∆ñBÇó«¬á6˜W&6R”“wñ˜WGV&Rrbg6˜W&6R”“váóW&&V“ríó&WGW&„∞¢6WEvF6Ö'Gî˜V‚áG'VRì∞¢ñbá6˜W&6S””“váóW&&V“ró∞¢6V∆V7E6˜W&6Rá6˜W&6Rì∞¢vóB'&˜w6W"Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&„∞¢–¢vóB7F'Eñ˜UGV&Uˆ∆∆ñÊrÇì∞¢ñbáñ˜WGV&Ufó6ñ&∆RÇíbg&˜sÚÁfñFVıˆñBñvóB¶ˆñ‚Çì∞¢“ì∞¢6ˆÁ7B÷ñÊîÜVFW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂÷ñÊîÜVFW"Ê6∆74Ê÷S“wvó&VB◊vF6Ç÷÷ñÊí÷ÜVFW"s∞¢6ˆÁ7B÷ñÊï&WGW&„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊï&WGW&‚ÁGóS“v'WGFˆ‚s∂÷ñÊï&WGW&‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ñÊï&WGW&‚ÁFWáD6ˆÁFVÁC“u&WGW&‚FÚ'Gís∂÷ñÊï&WGW&‚ÁFóF∆S◊'GïFóF∆S∞¢6ˆÁ7B÷ñÊîG&s÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊîG&rÁGóS“v'WGFˆ‚s∂÷ñÊîG&rÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ñÊîG&rÁFWáD6ˆÁFVÁC“~*Ús∂÷ñÊîG&rÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t÷˜fR÷ñÊí◊∆ñW"rì∞¢6ˆÁ7B÷ñÊî6∆˜6S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊî6∆˜6RÁGóS“v'WGFˆ‚s∂÷ñÊî6∆˜6RÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ñÊî6∆˜6RÁFWáD6ˆÁFVÁC“|9rs∂÷ñÊî6∆˜6RÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t6∆˜6R÷ñÊí◊∆ñW"rì∞¢6ˆÁ7B÷ñÊîÜóC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊîÜóBÁGóS“v'WGFˆ‚s∂÷ñÊîÜóBÊ6∆74Ê÷S“wvó&VB◊vF6Ç÷÷ñÊí÷ÜóBs∂÷ñÊîÜóBÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u&WGW&‚FÚr∑'GïFóF∆R≤rvF6Ç'Gírì∞¢6ˆÁ7B÷ñÊïó÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊïóÁGóS“v'WGFˆ‚s∂÷ñÊïóÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ñÊïóÊÜñFFV„◊G'VS∂÷ñÊïóÁFWáD6ˆÁFVÁC“uïs∂÷ñÊïóÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬uñ7GW&Rñ‚ñ7GW&Rrì∞¢÷ñÊïóÊˆÊ6∆ñ6≥“Çì”ÁfˆñB'&˜w6W"ÁFˆvv∆UóÇì∞¢gVÊ7Fñˆ‚WFFT÷ñÊïóÇó∞¢6ˆÁ7B7FófS◊ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊órì∞¢'&˜w6W"Á&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢÷ñÊïóÊÜñFFV„◊ÇváóW&&V“ríÊÜñFFVÁ«∆'&˜w6W"Êó5&ófFRÇó«¬Ç7FófRbb'&˜w6W"Ê6ÂóÇíì∞¢÷ñÊïóÁFWáD6ˆÁFVÁC÷7FófSÚtWÜóBïs¢uïs∞¢÷ñÊïóÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ7FófRíì∞¢÷ñÊïóÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆7FófSÚtWÜóBñ7GW&Rñ‚ñ7GW&Rs¢uñ7GW&Rñ‚ñ7GW&Rrì∞¢ñbÜ÷ñÊíó&WVW7DÊñ÷Fñˆ‰g&÷Rá∆6T÷ñÊíì∞¢–¢÷ñÊîÜVFW"ÊVÊBÜ÷ñÊîG&r∆÷ñÊï&WGW&‚∆÷ñÊïó∆÷ñÊî6∆˜6Rì∑ÊV¬Á&WVÊBÜ÷ñÊîÜVFW"ì∑ÊV¬ÊVÊBÜ÷ñÊîÜóBì∞¢∆WB÷ñÊï˜6óFñˆ„÷ÁV∆¬∆÷ñÊïˆñÁFW#÷ÁV∆√∞¢gVÊ7Fñˆ‚∆6T÷ñÊíÇó∞¢ñbÇ÷ñÊíó&WGW&„∞¢6ˆÁ7Bc◊vñÊF˜rÁfó7V≈fñWw˜'B«&V7C◊ÊV¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇí∆∆VgC◊cÚÊˆfg6WD∆VgG«√«F˜◊cÚÊˆfg6WEF˜«√«s◊cÚÁvñGFá«∆ñÊÊW%vñGFÇ∆É◊cÚÊÜVñváG«∆ñÊÊW$ÜVñváC∞¢6ˆÁ7BÉ‘÷FÇÊ÷ÇÜ∆VgB≥Çƒ÷FÇÊ÷ñ‚Ü÷ñÊï˜6óFñˆ„ÚÁÉÛˆ∆VgB∑r◊&V7BÁvñGFÇ”"∆∆VgB∑r◊&V7BÁvñGFÇ”Çíì∞¢6ˆÁ7B7FófóGì÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD∆ófT7FófóGî&"rìÚÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B6fT&˜GFˆ”÷7FófóGìÚÊÜVñváC„bf7FófóGíÁF˜ÁF˜∑&V7BÊÜVñváB≥cÙ÷FÇÊ÷ñ‚áF˜∂Ç”É"∆7FófóGíÁF˜”ÇìßF˜∂Ç”É#∞¢6ˆÁ7Bì‘÷FÇÊ÷ÇáF˜≥Çƒ÷FÇÊ÷ñ‚Ü÷ñÊï˜6óFñˆ„ÚÁìÛ˜6fT&˜GFˆ“◊&V7BÊÜVñváB«F˜∂Ç◊&V7BÊÜVñváB”Çíì∞¢ÊV¬Á7Gñ∆RÁ6WE&˜W'GíÇr“◊vF6Ç÷÷ñÊí◊Çr«Ç≤wÇrì∑ÊV¬Á7Gñ∆RÁ6WE&˜W'GíÇr“◊vF6Ç÷÷ñÊí◊ír«í≤wÇrì∞¢–¢7ñÊ2gVÊ7Fñˆ‚&W7V÷T÷ñÊíÇó∞¢ñbÇ÷ñÊó«¬f∆ñBÇíó&WGW&„∞¢÷ñÊï&WGW&‚ÊFó6&∆VC◊G'VS∂÷ñÊîÜóBÊFó6&∆VC◊G'VS∞¢G'ó∞¢vóB&W7F˜&Uvó&VE&˜WFRá'Gï&˜WFRì∞¢ñbÜ÷ñÊíbgf∆ñBÇíóFˆ7BÇuFÜR˜&ñvñÊ¬6ˆÁfW'6Fñˆ‚ó2VÊfñ∆&∆R‚6∆˜6RFÜR÷ñÊí◊∆ñW"FÚ∆VfR‚rì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂÷ñÊï&WGW&‚ÊFó6&∆VC÷f«6S∂÷ñÊîÜóBÊFó6&∆VC÷f«6S∑–¢–¢gVÊ7Fñˆ‚VÊD÷ñÊíá&V÷˜VÁC◊G'VRó∞¢ñbÇ÷ñÊíó&WGW&„∞¢G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“á&W7F˜&T∂Wíì∑÷6F6á∑–¢÷ñÊì÷f«6S∑ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷÷ñÊírì∑vó&VEvF6Ñ÷ñÊì÷ÁV∆√∞¢ÇwÊV¬ríÊÜñFFV„◊G'VS∞¢Fó7˜6UvF6ÇÇì∑ÊV¬Á&V÷˜fRÇì∂˜V‰'WGFˆ‚Á&V÷˜fRÇì∞¢ñbá&V÷˜VÁBbg7FFRÁW6W#ÚÊñC””◊W6W"bg7FFRÊ7FófUFá&VBbfFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜r÷ÜVFW"ríó∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊vó&VB÷÷VFñ÷÷VÁU“∂FF◊vF6Ç÷˜VÂ“rìÚÁ&V÷˜fRÇì∞¢÷˜VÁEvó&VEvF6Ö'GíÇì∞¢–¢–¢÷ñÊï&WGW&‚ÊˆÊ6∆ñ6≥÷÷ñÊîÜóBÊˆÊ6∆ñ6≥“Çì”ÁfˆñB&W7V÷T÷ñÊíÇì∞¢÷ñÊî6∆˜6RÊˆÊ6∆ñ6≥“Çì”ÊVÊD÷ñÊíÇì∞¢÷ñÊîG&rÊˆÁˆñÁFW&F˜v„÷WfVÁC”Á∞¢ñbÇ÷ñÊó«¬WfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢6ˆÁ7B#◊ÊV¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂÷ñÊïˆñÁFW#◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ◊"Ê∆VgB«ì¶WfVÁBÊ6∆ñVÁEí◊"ÁF˜”∞¢÷ñÊîG&rÁ6WEˆñÁFW$6GW&RÜWfVÁBÁˆñÁFW$ñBì∞¢”∞¢÷ñÊîG&rÊˆÁˆñÁFW&÷˜fS÷WfVÁC”Á∂ñbÜ÷ñÊïˆñÁFW#ÚÊñC””÷WfVÁBÁˆñÁFW$ñBó∂÷ñÊï˜6óFñˆ„◊∑É¶WfVÁBÊ6∆ñVÁEÇ÷÷ñÊïˆñÁFW"ÁÇ«ì¶WfVÁBÊ6∆ñVÁEí÷÷ñÊïˆñÁFW"Áó”∑∆6T÷ñÊíÇì∑◊”∞¢f˜"Ü6ˆÁ7BGóRˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ñ÷ñÊîG&rÊFDWfVÁD∆ó7FVÊW"áGóR¬Çì”Á∂÷ñÊïˆñÁFW#÷ÁV∆√∑“ì∞¢÷ñÊîG&rÊˆÊ∂WñF˜v„÷WfVÁC”Á∂6ˆÁ7BC◊¥'&˜t∆VgC•≤”#√“ƒ'&˜u&ñváC•≥#√“ƒ'&˜uW•≥¬”#“ƒ'&˜tF˜v„•≥√#◊’∂WfVÁBÊ∂Wï”∂ñbÜBó∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B#◊ÊV¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂÷ñÊï˜6óFñˆ„◊∑Éß"Ê∆VgB∂E≥“«ìß"ÁF˜∂E≥◊”∑∆6T÷ñÊíÇì∑◊”∞¢gVÊ7Fñˆ‚&WFñÊ&∆U6˜W&6RÇó∞¢&WGW&‚vó&VEvF6Ö&WFñÊ&∆U6˜W&6Rá∑ñ˜WGV&S¢Çwñ˜WGV&RríÊÜñFFV‚∆¶ˆñÊVB«fñFVÙñCß&˜sÚÁfñFVıˆñB¿¢áóW&&V”¢ÇváóW&&V“ríÊÜñFFV‚∆Ü5&ˆˆ”¶'&˜w6W"ÊÜ5&ˆˆ“Çí∆ó5&ófFS¶'&˜w6W"Êó5&ófFRÇó“ì∞¢–¢gVÊ7Fñˆ‚÷ñÊñ÷ó¶UvF6ÇÇó∞¢ñbÜ÷ñÊó«∆Fó7˜6VG«¬ÊV¬Êó46ˆÊÊV7FVG««ÇwÊV¬ríÊÜñFFVÁ««7FFRÁW6W#ÚÊñB”◊W6W'««GóVˆbFˆ7V÷VÁBÊ&ˆGíÊ÷˜fT&Vf˜&R”“vgVÊ7Fñˆ‚ró&WGW&‚f«6S∞¢6ˆÁ7B6˜W&6S◊&WFñÊ&∆U6˜W&6RÇì∞¢ñbÇ6˜W&6Ró&WGW&‚f«6S∞¢6∆V$vW7GW&UFÇì∑6WDvW7GW&T6ˆÁG&ˆ«2Üf«6Rì∞¢6∆˜6UvF6Ö6ÜVWBÇì∑6WEFÜVFW"Üf«6Rì∑6WE˜Üf«6Rì∂'&˜w6W"ÊFˆ6≤Çì∑6WDfˆ∆FVBáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊óríì∞¢Çwfˆñ6R◊6∆˜BríÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“rìÚÊ6∆˜6RÇì∞¢ÚÚ∂VW6∆∆&6∑2f∆ñBvÜñ∆RFÜR&˜WFRw27FófUFá&VBó2«&VGí6ÜÊvñÊr‡¢÷ñÊì◊G'VS∞¢G'ó∂Fˆ7V÷VÁBÊ&ˆGíÊ÷˜fT&Vf˜&RáÊV¬∆ÁV∆¬ì∑÷6F6á∂÷ñÊì÷f«6S∑&WGW&‚f«6S∑–¢ÊV¬Á6WDGG&ñ'WFRÇvFF◊vF6Ç÷÷ñÊír«6˜W&6Rì∞¢6ÜCÚÁ&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷6ÜB◊fñWrrì∂˜V‰'WGFˆ‚Á&V÷˜fRÇì∞¢vó&VEvF6Ñ÷ñÊì◊∑ÊV¬«W6W"«Fá&VB∆GF6É¶GF6ÖvF6Ç«&W7V÷Sß&W7V÷T÷ñÊí∆6∆˜6S¢Çì”ÊVÊD÷ñÊíÜf«6Ró”∞¢vó&VEvF6ÑFˆ6∂VC÷ÁV∆√∂'&˜w6W"Á7ñÊ4ÊFófUóÇì∑WFFT÷ñÊïóÇì∑∆6T÷ñÊíÇì∑&V÷V÷&W%vF6Ö'GíÇì∞¢&WGW&‚G'VS∞¢–¢gVÊ7Fñˆ‚GF6ÖvF6ÇÜÊWáDÜVFW"ó∞¢ñbÇ÷ñÊó«¬f∆ñBÇó««7FFRÊ7FófUFá&VB”◊Fá&VG««GóVˆbÊWáDÜVFW"Á&VÁDÊˆFSÚÊ÷˜fT&Vf˜&R”“vgVÊ7Fñˆ‚ró&WGW&‚f«6S∞¢G'ó∂ÊWáDÜVFW"Á&VÁDÊˆFRÊ÷˜fT&Vf˜&RáÊV¬∆ÊWáDÜVFW"ÊÊWáE6ñ&∆ñÊrì∑÷6F6á∑&WGW&‚f«6S∑–¢÷ñÊì÷f«6S∑ÊV¬Á&V÷˜fTGG&ñ'WFRÇvFF◊vF6Ç÷÷ñÊírì∑ÊV¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vF6Ç÷÷ñÊí◊Çrì∑ÊV¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vF6Ç÷÷ñÊí◊írì∑vó&VEvF6Ñ÷ñÊì÷ÁV∆√∞¢6ÜC÷ÊWáDÜVFW"Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrì∞¢ÊWáDÜVFW"ÊgFW"Ü∆ófT7FñˆÁ2«fñWvW'2ì∞¢÷VFñ÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÜ÷VFñ÷VÁRñ÷VFñ÷VÁRÊñÁ6W'D&Vf˜&RÜ˜V‰'WGFˆ‚∆÷VFñ÷VÁRÁVW'ï6V∆V7F˜"Çr6∆VfT6ÜD'F‚ríì∞¢BÇv6ÜD∆ˆrrìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆ÜÊF∆UvF6ÑñÁfóFRì∞¢vó&VEvF6ÑFˆ6∂VC◊∑ÊV¬∆÷ñÊñ÷ó¶S¶÷ñÊñ÷ó¶UvF6á”∞¢'&˜w6W"Á7ñÊ4ÊFófUóÇì∞¢ñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊óríó6WDfˆ∆FVBáG'VRì∞¢'&˜w6W"Á&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢«î6ÜEfñWrÇì∑VWVT÷ñ7&˜F6≤ÇÇì”ÁfˆñB&Vg&W6Övó&VD∆ófT∆ó7BÇíì∑&WGW&‚G'VS∞¢–¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊vF6Ç◊7G&V“÷VÊFVBr¬Çì”Á∂ñbÜ÷ñÊíñVÊD÷ñÊíÇì∑“ì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«∆6T÷ñÊíì∞¢vñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r«∆6T÷ñÊíì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«∆6T÷ñÊíì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷∆ófR÷7FófóGí÷∆ñ˜WBr«∆6T÷ñÊíì∞¢vó&VEvF6ÑFˆ6∂VC◊∑ÊV¬∆÷ñÊñ÷ó¶S¶÷ñÊñ÷ó¶UvF6á”∞¢fˆñB&W7F˜&UvF6Ö'GíÇì∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VDáóW&&V“á«Fá&VB«f∆ñBó∞¢6ˆÁ7BFWFñ«3◊ÇváóW&&V“rí«7F'C◊Çv'&˜w6W"◊7F'Brí∆¶ˆñ„◊Çv'&˜w6W"÷¶ˆñ‚rì∞¢6ˆÁ7B7FGW3◊Çv'&˜w6W"◊7FGW2rí«∆ñW#◊Çv'&˜w6W"◊∆ñW"rì∞¢6ˆÁ7Bf∆∆&6≥◊Çv'&˜w6W"÷f∆∆&6≤rí∆Fó&V7C◊Çv'&˜w6W"÷Fó&V7Brí«&WG'ì◊Çv'&˜w6W"◊&WG'írì∞¢6ˆÁ7B6óFS◊Çv'&˜w6W"◊6óFRrí«fñWs◊Çv'&˜w6W"◊fñWrrì∞¢6ˆÁ7B˜˜WC◊Çv'&˜w6W"◊˜˜WBrí«¶ˆˆ”◊Çv'&˜w6W"◊¶ˆˆ“rí«6ó¶S◊Çv'&˜w6W"◊6ó¶Rrì∞¢6ˆÁ7BÊV√÷FWFñ«2Ê6∆˜6W7BÇr7vó&VEvF6Ö'Gírì∞¢6ˆÁ7B6ÜV∆√◊Çv'&˜w6W"◊6ÜV∆¬rí∆w&ó◊Çv'&˜w6W"÷G&rrí«vñÊF˜t'WGFˆ„◊Çv'&˜w6W"◊vñÊF˜rrì∞¢6ˆÁ7BfñWw˜'C◊vñÊF˜rÁfó7V≈fñWw˜'C∞¢∆WBG&s÷ÁV∆¬«˜6óFñˆ„÷ÁV∆√∞¢gVÊ7Fñˆ‚∆6RáÇ«íó∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B∆VgC◊fñWw˜'CÚÊˆfg6WD∆VgCÛÛ«F˜◊fñWw˜'CÚÊˆfg6WEF˜ÛÛ∞¢6ˆÁ7B&ñváC÷∆VgB≤áfñWw˜'CÚÁvñGFÉÛˆñÊÊW%vñGFÇì∞¢6ˆÁ7B&˜GFˆ”◊F˜≤áfñWw˜'CÚÊÜVñváCÛˆñÊÊW$ÜVñváBì∞¢6ˆÁ7B6ˆ◊˜6W#◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrìÚÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷6ˆ◊˜6W"rìÚÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7Bfñ∆&∆T&˜GFˆ”÷6ˆ◊˜6W"bf6ˆ◊˜6W"ÁF˜ÁF˜∑&V7BÊÜVñváB≥bbf6ˆ◊˜6W"ÁF˜∆&˜GFˆ”ˆ6ˆ◊˜6W"ÁF˜¶&˜GFˆ”∞¢6ÜV∆¬Á7Gñ∆RÊ∆VgC‘÷FÇÊ÷ÇÜ∆VgB≥Çƒ÷FÇÊ÷ñ‚áÇ«&ñváB◊&V7BÁvñGFÇ”Çíí≤wÇs∞¢6ÜV∆¬Á7Gñ∆RÁF˜‘÷FÇÊ÷ÇáF˜≥Çƒ÷FÇÊ÷ñ‚áí∆fñ∆&∆T&˜GFˆ“◊&V7BÊÜVñváB”Çíí≤wÇs∞¢–¢gVÊ7Fñˆ‚6∆◊∆ñW"Çó∞¢ñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇvFF÷f∆ˆFñÊrríó∆6Rá˜6óFñˆ„ÚÁÉÛÙñÊfñÊóGí«˜6óFñˆ„ÚÁìÛÙñÊfñÊóGíì∞¢–¢gVÊ7Fñˆ‚6WD6ˆ◊7BÜ6ˆ◊7Bó∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷'&˜w6W"÷6ˆ◊7Br∆6ˆ◊7Bì∞¢6ÜV∆¬ÁFˆvv∆TGG&ñ'WFRÇvFF÷f∆ˆFñÊrr∆6ˆ◊7Bì∞¢w&óÊÜñFFV„“6ˆ◊7C∞¢6ó¶RÁFWáD6ˆÁFVÁC÷6ˆ◊7CÚtWáÊB∆ñW"s¢u˜˜WBs∞¢6ó¶RÁ6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÇ6ˆ◊7Bíì∞¢ñbÜ6ˆ◊7BbgGóVˆb6ÜV∆¬Á6Ü˜u˜˜fW#””“vgVÊ7Fñˆ‚ró∞¢6ÜV∆¬Á6WDGG&ñ'WFRÇw˜˜fW"r¬v÷ÁV¬rì∞¢G'ó∑6ÜV∆¬Á6Ü˜u˜˜fW"Çì∑÷6F6á∑6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∑–¢÷V«6Rñbá6ÜV∆¬ÊÜ4GG&ñ'WFRÇw˜˜fW"ríó∞¢ñbá6ÜV∆¬Ê÷F6ÜW2Çsß˜˜fW"÷˜V‚ríó6ÜV∆¬ÊÜñFU˜˜fW"Çì∞¢6ÜV∆¬Á&V÷˜fTGG&ñ'WFRÇw˜˜fW"rì∞¢–¢ñbÇ6ˆ◊7Bó∞¢G&s÷ÁV∆√∞¢˜6óFñˆ„÷ÁV∆√∞¢6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇv∆VgBrì∞¢6ÜV∆¬Á7Gñ∆RÁ&V÷˜fU&˜W'GíÇwF˜rì∞¢6ˆÁ7B6ÜC◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrì∂ñbÜ6ÜBbb6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ˆ÷◊VÊóGí÷6ÜB◊vñÊF˜rríñ6ÜBÊ6∆74∆ó7BÁ&V÷˜fRÇv6ÜB÷∂Wñ&ˆ&B÷˜V‚rì∞¢–¢ÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç÷f∆ˆFñÊr÷6ÜÊvRríì∞¢WFFT6ÜD∂Wñ&ˆ&BÇì∞¢6∆◊∆ñW"Çì∞¢–¢6ó¶RÊˆÊ6∆ñ6≥“Çì”Á∞¢6WD6ˆ◊7BÇ6ÜV∆¬ÊÜ4GG&ñ'WFRÇvFF÷f∆ˆFñÊrríì∞¢6ó¶RÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢”∞¢w&óÊˆÁˆñÁFW&F˜v„÷WfVÁC”Á∞¢ñbÇWfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢G&s◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ◊&V7BÊ∆VgB«ì¶WfVÁBÊ6∆ñVÁEí◊&V7BÁF˜”∞¢w&óÁ6WEˆñÁFW$6GW&RÜWfVÁBÁˆñÁFW$ñBì∞¢”∞¢w&óÊˆÁˆñÁFW&÷˜fS÷WfVÁC”Á∞¢ñbÜG&sÚÊñB”÷WfVÁBÁˆñÁFW$ñBó&WGW&„∞¢˜6óFñˆ„◊∑É¶WfVÁBÊ6∆ñVÁEÇ÷G&rÁÇ«ì¶WfVÁBÊ6∆ñVÁEí÷G&rÁó”∞¢6∆◊∆ñW"Çì∞¢”∞¢f˜"Ü6ˆÁ7BGóRˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬v∆˜7GˆñÁFW&6GW&Ru“ó∞¢w&óÊFDWfVÁD∆ó7FVÊW"áGóR∆WfVÁC”Á∂ñbÜG&sÚÊñC””÷WfVÁBÁˆñÁFW$ñBñG&s÷ÁV∆√∑“ì∞¢–¢w&óÊˆÊ∂WñF˜v„÷WfVÁC”Á∞¢6ˆÁ7BFV«F◊¥'&˜t∆VgC•≤”#√“ƒ'&˜u&ñváC•≥#√“ƒ'&˜uW•≥¬”#“ƒ'&˜tF˜v„•≥√#◊’∂WfVÁBÊ∂Wï”∞¢ñbÇFV«Fó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7B&V7C◊6ÜV∆¬ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢˜6óFñˆ„◊∑Éß&V7BÊ∆VgB∂FV«F≥“«ìß&V7BÁF˜∂FV«F≥◊”∞¢6∆◊∆ñW"Çì∞¢”∞¢6ˆÁ7BfñWw˜'DWfVÁG3÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∞¢6ˆÁ7BfñWw˜'D˜FñˆÁ3◊∑6ñvÊ√ßfñWw˜'DWfVÁG2Á6ñvÊ«”∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆6∆◊∆ñW"«fñWw˜'D˜FñˆÁ2ì∞¢gVÊ7Fñˆ‚«ï¶ˆˆ“Çó∞¢6ˆÁ7B7W&f6S◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C∞¢ñbá7W&f6Ró7W&f6RÁ7Gñ∆RÁG&Á6f˜&”“w66∆RÇr∑¶ˆˆ“Áf«VR≤rís∞¢–¢¶ˆˆ“ÊˆÊ6ÜÊvS÷«ï¶ˆˆ”∞¢∆WBñÊ6É÷ÁV∆√∞¢gVÊ7Fñˆ‚ñÊ6ÑFó7FÊ6RáF˜V6ÜW2ó∞¢&WGW&‚÷FÇÊáó˜BáF˜V6ÜW5≥“Ê6∆ñVÁEÇ◊F˜V6ÜW5≥“Ê6∆ñVÁEÇ«F˜V6ÜW5≥“Ê6∆ñVÁEí◊F˜V6ÜW5≥“Ê6∆ñVÁEíì∞¢–¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6á7F'Br∆WfVÁC”Á∞¢ñbÜWfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””'«¬∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆Bó∑ñÊ6É÷ÁV∆√∑&WGW&„∑–¢6ˆÁ7BFó7FÊ6S◊ñÊ6ÑFó7FÊ6RÜWfVÁBÁF˜V6ÜW2ì∞¢ñbÇFó7FÊ6Ró&WGW&„∞¢ñÊ6É◊∂Fó7FÊ6R«66∆S§ÁV÷&W"á¶ˆˆ“Áf«VRó”∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢WfVÁBÁ7F˜&˜vFñˆ‚Çì∞¢“«∂6GW&SßG'VR«76ófS¶f«6W“ì∞¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü÷˜fRr∆WfVÁC”Á∞¢ñbÇñÊ6á«∆WfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””"ó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢WfVÁBÁ7F˜&˜vFñˆ‚Çì∞¢6ˆÁ7B66∆S◊ñÊ6ÇÁ66∆RßñÊ6ÑFó7FÊ6RÜWfVÁBÁF˜V6ÜW2í˜ñÊ6ÇÊFó7FÊ6S∞¢¶ˆˆ“Áf«VS’7G&ñÊrÑ÷FÇÊ÷ñ‚É"ƒ÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBá66∆R£BíÛBííì∞¢«ï¶ˆˆ“Çì∞¢“«∂6GW&SßG'VR«76ófS¶f«6W“ì∞¢f˜"Ü6ˆÁ7BGóRˆb≤wF˜V6ÜVÊBr¬wF˜V6Ü6Ê6V¬u“ó∆ñW"ÊFDWfVÁD∆ó7FVÊW"áGóR¬Çì”Á∑ñÊ6É÷ÁV∆√∑“«∂6GW&SßG'VW“ì∞¢∆WB&WVW7C÷ÁV∆¬∆Wáó'ì÷ÁV∆¬∆Wáó&W4C”∆7W'&VÁEW&√÷ÁV∆¬∆6∆ñVÁC÷ÁV∆¬∆ÊVVG5&V6ˆÊÊV7C÷f«6R«6W76ñˆ‰ñC÷ÁV∆¬«7G&V÷ñÊs÷f«6R«6WGW&ófFS÷f«6R∆÷˜fñUfˆ«V÷S”∞¢∆WB&V6ˆÊÊV7EFñ÷W#÷ÁV∆¬«&V6ˆÊÊV7DGFV◊G3”«&V6ˆÊÊV7D'W7ì÷f«6R«&V6ˆÊÊV7DWˆ6É”∞¢6ˆÁ7B6ˆÊÊV7Fñˆ‰Ê˜Fñ6S“Ü÷W76vS“rr∆÷ÁV√÷f«6Rì”ÁÊV¬ÊFó7F6ÑWfVÁBÜÊWr7W7Fˆ‘WfVÁBÇwvó&VB◊vF6Ç÷6ˆÊÊV7Fñˆ‚r«∂FWFñ√ß∂÷W76vR∆÷ÁV«◊“íì∞¢gVÊ7Fñˆ‚6WGF∆U&V6ˆÊÊV7BÇó∂6∆V%Fñ÷V˜WBá&V6ˆÊÊV7EFñ÷W"ì∑&V6ˆÊÊV7EFñ÷W#÷ÁV∆√∑&V6ˆÊÊV7DGFV◊G3”∑–¢gVÊ7Fñˆ‚6Ê6V≈&V6ˆÊÊV7BÇó∑6WGF∆U&V6ˆÊÊV7BÇì∑&V6ˆÊÊV7D'W7ì÷f«6S∑&V6ˆÊÊV7DWˆ6Ç≤≥∑–¢gVÊ7Fñˆ‚&W˜'DWáó&VD'&˜w6W%6W76ñˆ‚Çó∞¢ÊVVG5&V6ˆÊÊV7C◊G'VS∑fñWrÊÜñFFV„÷f«6S∂f∆∆&6≤ÊÜñFFV„÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“uFÜó26Ü&VB'&˜w6W"6W76ñˆ‚VÊFVB‚&V¶ˆñ‚FÚ6ˆÁFñÁVR‚s∞¢6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇu6Ü&VB'&˜w6W"6W76ñˆ‚VÊFVB‚&V¶ˆñ‚FÚ6ˆÁFñÁVR‚r«G'VRì∞¢ÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊&V6˜fW'íríì∞¢–¢gVÊ7Fñˆ‚66ÜVGV∆U&V6ˆÊÊV7BÇó∞¢ñbÇf∆ñBÇó«∆FWFñ«2ÊÜñFFVÁ««ÇwÊV¬ríÊÜñFFV‚ó&WGW&„∞¢ñbÑFFRÊÊ˜rÇì„÷Wáó&W4Bó∑&W˜'DWáó&VD'&˜w6W%6W76ñˆ‚Çì∑&WGW&„∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇtˆff∆ñÊR+rvóFñÊrf˜"ñÁFW&ÊWBrì∑&WGW&„∑–¢ñbá&V6ˆÊÊV7DGFV◊G3„”2ó∞¢f∆∆&6≤ÊÜñFFV„÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B&V6ˆÊÊV7BWFˆ÷Fñ6∆«í‚&WG'íFÜRñ‚÷6ÜB∆ñW"˜"˜V‚FÜR6Ü&VB'&˜w6W"ñ‚ÊWrF"‚s∞¢6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇt6˜V∆BÊ˜B&V6ˆÊÊV7BWFˆ÷Fñ6∆«í‚G'ívñ‚‚r«G'VRì∑ÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊&V6˜fW'íríì∑&WGW&„∞¢–¢6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇu&V6ˆÊÊV7FñÊ~(
brì∞¢ñbá&V6ˆÊÊV7EFñ÷W"”÷ÁV∆«««&V6ˆÊÊV7D'W7íó&WGW&„∞¢6ˆÁ7BWˆ6É◊&V6ˆÊÊV7DWˆ6É∞¢&V6ˆÊÊV7EFñ÷W#◊6WEFñ÷V˜WBÇÇì”Á∑&V6ˆÊÊV7EFñ÷W#÷ÁV∆√∂ñbÜWˆ6É””◊&V6ˆÊÊV7DWˆ6ÇófˆñB&V6˜fW"Üf«6Rì∑“≈≥S√C√ì’∑&V6ˆÊÊV7DGFV◊G5“ì∞¢–¢gVÊ7Fñˆ‚6WEfˆ«V÷Ráf«VRó∂÷˜fñUfˆ«V÷S‘÷FÇÊ÷ñ‚Éƒ÷FÇÊ÷ÇÉ«f«VRíì∑∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜$∆¬ÇwfñFVÚ∆VFñÚríÊf˜$V6ÇÜ÷VFñ”Á∑G'ó∂«ïvó&VDVFñÚÜ÷VFñì∂÷VFñÁfˆ«V÷S◊vó&VDVFñÙVÊ&∆VBÇìˆ÷˜fñUfˆ«V÷S£∑÷6F6á∑◊“ì∑–¢6ˆÁ7B&ˆ∆W3◊Çv'&˜w6W"◊&ˆ∆W2rí∆÷ÊvS◊Çv'&˜w6W"÷÷ÊvRrí∆÷V÷&W'3◊Çv'&˜w6W"÷÷V÷&W'2rí∆÷VFñFˆvv∆S◊Çv'&˜w6W"÷÷VFñ◊Fˆvv∆Rrì∞¢∆WB6‰6ˆÁG&ˆƒ÷˜fñS÷f«6S∞¢6ˆÁ7B÷ÊvU7FGW3◊Çv'&˜w6W"÷÷ÊvR◊7FGW2rì∞¢∆WB&ˆ∆UFñ÷W#÷ÁV∆¬«&ˆ∆U&VC÷ÁV∆¬«&ˆ∆U6ñvÊGW&S“rs∞¢gVÊ7Fñˆ‚Ü˜7E&ˆ∆U6ñvÊGW&Rá&ˆˆ“ó∑&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑&ˆˆ”ÚÁ6W76ñˆÂˆñB«&ˆˆ”ÚÁ6WGW˜&ófFS””◊G'VR«&ˆˆ”ÚÊ6Âˆ÷ÊvS””◊G'VR¬á&ˆˆ”ÚÊ÷V÷&W'7«≈µ“íÊ÷Ü””Â∂“ÊñB∆“ÊÊ÷R∆“Á&ˆ∆U“ï“ì∑–¢gVÊ7Fñˆ‚6Ê6V≈&ˆ∆U&VBÇó∂6ˆÁ7BVÊFñÊs◊&ˆ∆U&VC∑&ˆ∆U&VC÷ÁV∆√∑VÊFñÊsÚÊ&˜'BÇì∑–¢gVÊ7Fñˆ‚7F˜&ˆ∆UWFFW2Çó∂6∆V$ñÁFW'f¬á&ˆ∆UFñ÷W"ì∑&ˆ∆UFñ÷W#÷ÁV∆√∂6Ê6V≈&ˆ∆U&VBÇì∑–¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÑÜ˜7E&ˆ∆W2Çó∞¢ñbÇf∆ñBÇó«¬6W76ñˆ‰ñG««6WGW&ófFW«∆FWFñ«2ÊÜñFFVÁ««ÇwÊV¬ríÊÜñFFVÁ«¬ÊfñvF˜"Êˆ‰∆ñÊW«∆Fˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFR”“wfó6ñ&∆Rw«ƒFFRÊÊ˜rÇì„÷Wáó&W4G««&WVW7G««&ˆ∆U&VBó&WGW&„∞¢6ˆÁ7BWáV7FVC◊6W76ñˆ‰ñB∆7F˜#◊7FFRÁW6W#ÚÊñB«VÊFñÊs÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∞¢ñbÇ7F˜"ó&WGW&„∞¢&ˆ∆U&VC◊VÊFñÊs∞¢6ˆÁ7B7W'&VÁC“Çì”Á&ˆ∆U&VC””◊VÊFñÊrbb&WVW7Bbgf∆ñBÇíbg6W76ñˆ‰ñC””÷WáV7FVBbg7FFRÁW6W#ÚÊñC””÷7F˜"bb6WGW&ófFRbbFWFñ«2ÊÜñFFV‚bbÇwÊV¬ríÊÜñFFV„∞¢6ˆÁ7BFñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”ÁVÊFñÊrÊ&˜'BÇí√ì∞¢G'ó∞¢6ˆÁ7B∂FFß∑6W76ñˆÁ◊”÷vóB6"ÊWFÇÊvWE6W76ñˆ‚Çì∞¢ñbÇ7W'&VÁBÇó«¬6W76ñˆÁ««VÊFñÊrÁ6ñvÊ¬Ê&˜'FVBó&WGW&„∞¢6ˆÁ7B&W7ˆÁ6S÷vóBfWF6ÇÖ5U$4UıU$¬≤rˆgVÊ7FñˆÁ2˜c˜vó&VB÷áóW&&V“r«∞¢÷WFÜˆC¢uı5Br∆ÜVFW'3ß≤t6ˆÁFVÁB’GóRs¢v∆ñ6Fñˆ‚ˆß6ˆ‚r∆ñ∂Wì•5U$4UıT$ƒï4Ñ$ƒUÙ¥UíƒWFÜ˜&ó¶Fñˆ„¢t&V&W"r∑6W76ñˆ‚Ê66W75˜Fˆ∂VÁ“¿¢&ˆGì§•4Ù‚Á7G&ñÊvñgíá∑Fá&VB∆7Fñˆ„¢w&ˆ∆W2r«6W76ñˆÂˆñC¶WáV7FVG“í«6ñvÊ√ßVÊFñÊrÁ6ñvÊ¿¢“ì∞¢ñbÇ7W'&VÁBÇó««VÊFñÊrÁ6ñvÊ¬Ê&˜'FVBó&WGW&„∞¢ñbÇ&W7ˆÁ6RÊˆ≤ó&WGW&„∞¢6ˆÁ7B&ˆˆ”÷vóB&W7ˆÁ6RÊß6ˆ‚Çì∞¢ñbÇ7W'&VÁBÇó««VÊFñÊrÁ6ñvÊ¬Ê&˜'FVG««&ˆˆ“Á7FFR”“w&VGíw««&ˆˆ“Á6W76ñˆÂˆñB”÷WáV7FVG««&ˆˆ“Á6WGW˜&ófFRó&WGW&„∞¢ñbÜÜ˜7E&ˆ∆U6ñvÊGW&Rá&ˆˆ“í”◊&ˆ∆U6ñvÊGW&Ró&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢÷6F6á≤Ú¢VñWB&VC≤&W6W'fR∆ñ&6≤ÊB&WG'íˆ‚FÜRÊWáBñÁFW'f¬‚¢˜–¢fñÊ∆«ó∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∂ñbá&ˆ∆U&VC””◊VÊFñÊró&ˆ∆U&VC÷ÁV∆√∑–¢–¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&Vg&W6ÑÜ˜7E&ˆ∆W2«fñWw˜'D˜FñˆÁ2ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&Vg&W6ÑÜ˜7E&ˆ∆W2«fñWw˜'D˜FñˆÁ2ì∞¢gVÊ7Fñˆ‚&VÊFW%&ˆ∆W2á&ˆˆ“ó∞¢&ˆ∆U6ñvÊGW&S÷Ü˜7E&ˆ∆U6ñvÊGW&Rá&ˆˆ“ì∞¢6W76ñˆ‰ñC◊&ˆˆ”ÚÁ6W76ñˆÂˆñG«∆ÁV∆√∞¢&ˆ∆W2Á&W∆6T6Üñ∆G&V‚Çì∞¢÷V÷&W'2Á&W∆6T6Üñ∆G&V‚Çì∞¢6ˆÁ7Bv5&ófFS◊6WGW&ófFS∞¢6WGW&ófFS◊&ˆˆ”ÚÁ6WGW˜&ófFS””◊G'VS∞¢ñbá6WGW&ófFRbbv5&ófFRóÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊&V6˜fW'íríì∞¢ñbá&ˆˆ“óÇvVÁG'í÷&6≤ríÊÜñFFV„◊G'VS∞¢6‰6ˆÁG&ˆƒ÷˜fñS“&ˆˆ“bbá&ˆˆ“Ê6Âˆ÷ÊvS””◊G'VW«¬á&ˆˆ“Ê÷V÷&W'7«≈µ“íÁ6ˆ÷RÜ””Ê“ÊñC””◊7FFRÁW6W#ÚÊñBbe≤vÜ˜7Br¬v6ˆÜ˜7Bu“ÊñÊ6«VFW2Ü“Á&ˆ∆Rííì∞¢÷VFñFˆvv∆RÊÜñFFV„“6‰6ˆÁG&ˆƒ÷˜fñS∞¢&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢6ˆÁ7BVFóF˜#◊Çv'&˜w6W"◊&WfñWr÷VFóF˜"rì∂VFóF˜"ÊÜñFFV„“6‰6ˆÁG&ˆƒ÷˜fñW««6WGW&ófFW«¬7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊Fá&VBìÚÊ6ˆ÷◊VÊóGïˆñC∞¢ñbÜVFóF˜"ÊÜñFFV‚ó∂VFóF˜"Ê˜V„÷f«6S∂6GW&VD6˜fW#÷ÁV∆√∑–¢6ˆÁ7Bfó6ñ&ñ∆óGì◊Çv'&˜w6W"◊fó6ñ&ñ∆óGírì∞¢fó6ñ&ñ∆óGíÊÜñFFV„“&ˆˆ”∞¢fó6ñ&ñ∆óGíÁFˆvv∆TGG&ñ'WFRÇvFF◊&ófFRr«6WGW&ófFRì∞¢fó6ñ&ñ∆óGíÁFWáD6ˆÁFVÁC◊&ˆˆ”Úá6WGW&ófFSÚu&ófFR6WGWs¢t∆ófRñ‚6ÜBrì¢rs∞¢6ˆÁ7B6Ü&S◊Çv'&˜w6W"◊6Ü&Rrì∞¢6Ü&RÊÜñFFV„◊6WGW&ófFRbb&ˆˆ”ÚÊ6Âˆ÷ÊvS∞¢6Ü&RÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu7G&V“FÚ6ÜBs¢tñÁfóFRFÜó26ÜBs∞¢6Ü&RÁFˆvv∆TGG&ñ'WFRÇvFF◊7G&V“◊&VGír«6WGW&ófFRì∞¢Çv'&˜w6W"÷∆ñÊ≤ríÊÜñFFV„“&ˆˆ◊««6WGW&ófFS∞¢7F'BÁFWáD6ˆÁFVÁC“&ˆˆ”Út˜V‚&ófFR'&˜w6W"sß6WGW&ófFSÚt˜V‚6óFR&ófFV«ís¢t˜V‚6óFRñ‚6Ü&VB'&˜w6W"s∞¢÷ÊvRÊÜñFFV„“&ˆˆ”ÚÊ6Âˆ÷ÊvW««6WGW&ófFS∞¢ñbÜ÷ÊvRÊÜñFFV‚ñ÷ÊvRÊ˜V„÷f«6S∞¢f˜"Ü6ˆÁ7B÷V÷&W"ˆb&ˆˆ”ÚÊ÷V÷&W'7«≈µ“ó∞¢ñbÜ÷V÷&W"Á&ˆ∆R”“v÷V÷&W"ró∞¢6ˆÁ7B&FvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∞¢&FvRÊ6∆74Ê÷S“v÷WFs∞¢&FvRÁFWáD6ˆÁFVÁC÷÷V÷&W"ÊÊ÷R≤r+rr≤Ü÷V÷&W"Á&ˆ∆S””“vÜ˜7BsÚtÜ˜7Bs¢t6Ú÷Ü˜7Brì∞¢&ˆ∆W2ÊVÊBÜ&FvR∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇrríì∞¢–¢ñbÇ&ˆˆ“Ê6Âˆ÷ÊvW«∆÷V÷&W"Á&ˆ∆S””“vÜ˜7Brñ6ˆÁFñÁVS∞¢6ˆÁ7BVÁG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6ˆÁ7BˆñÁFVC÷÷V÷&W"Á&ˆ∆S””“v6ˆÜ˜7Bs∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷ˆñÁFVCÚu&V÷˜fR6Ú÷Ü˜7Bs¢t÷∂R6Ú÷Ü˜7Bs∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆'WGFˆ‚ÁFWáD6ˆÁFVÁB≤r+rr∂÷V÷&W"ÊÊ÷Rì∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∂vóB6ˆÊÊV7BÜˆñÁFVCÚw&Wfˆ∂Rs¢vˆñÁBr∆÷V÷&W"ÊñBì∑–¢fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞¢VÁG'íÊVÊBÜFˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÜ÷V÷&W"ÊÊ÷R≤rrí∆'WGFˆ‚ì∞¢ñbÜˆñÁFVBó∞¢6ˆÁ7BG&Á6fW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑G&Á6fW"ÁGóS“v'WGFˆ‚s∑G&Á6fW"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑G&Á6fW"ÁFWáD6ˆÁFVÁC“uG&Á6fW"b∆VfRs∞¢G&Á6fW"ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢6ˆÁ7BWáV7FVC◊6W76ñˆ‰ñC∞¢ñbÇf∆ñBÇó«¬WáV7FVG««6WGW&ófFW««&WVW7Bó&WGW&„∞¢ñbÇvóBvó&VDFñ∆ˆrÇuG&Á6fW"6Ü&VB'&˜w6W"Ü˜7FñÊrFÚr∂÷V÷&W"ÊÊ÷R≤sÚFÜR'&˜w6W"vñ∆¬&V÷ñ‚˜V‚f˜"WfW'ñˆÊRV«6R‚r«∂ÜVFñÊs¢uG&Á6fW"Ü˜7Br∆66WD∆&V√¢uG&Á6fW"b∆VfRw“íó&WGW&„∞¢ñbÇf∆ñBÇó««6W76ñˆ‰ñB”÷WáV7FVG««6WGW&ófFW««&WVW7Bó&WGW&„∞¢G&Á6fW"ÊFó6&∆VC◊G'VS∞¢G'ó∂ñbÜvóB6ˆÊÊV7BÇwG&Á6fW%ˆÜ˜7Br∆÷V÷&W"ÊñBíbgf∆ñBÇíbg6W76ñˆ‰ñC””÷WáV7FVBóÇv∆VfRríÊ6∆ñ6≤Çì∑–¢fñÊ∆«ó∑G&Á6fW"ÊFó6&∆VC÷f«6S∑–¢”∞¢VÁG'íÊVÊBáG&Á6fW"ì∞¢–¢÷V÷&W'2ÊVÊBÜVÁG'íì∞¢–¢ñbá&ˆˆ“bb6WGW&ófFRó∞¢6ˆÁ7B&Vg&W6É÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑&Vg&W6ÇÁGóS“v'WGFˆ‚s∑&Vg&W6ÇÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑&Vg&W6ÇÁFWáD6ˆÁFVÁC“u&Vg&W6ÇÜ˜7B6ˆÁG&ˆ«2s∑&Vg&W6ÇÊˆÊ6∆ñ6≥“Çì”ÁfˆñB6ˆÊÊV7BÇw&ˆ∆W2rì∑&ˆ∆W2ÊVÊBá&Vg&W6Çì∞¢ñbÇ&ˆˆ“Ê6Âˆ÷ÊvRbbá&ˆˆ“Ê÷V÷&W'7«≈µ“íÁ6ˆ÷RÜ””Ê“ÊñC””◊7FFRÁW6W#ÚÊñBbf“Á&ˆ∆S””“v6ˆÜ˜7Bríbbá&ˆˆ“Ê÷V÷&W'7«≈µ“íÁ6ˆ÷RÜ””Ê“Á&ˆ∆S””“vÜ˜7Bríó∞¢6ˆÁ7B6∆ñ”÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂6∆ñ“ÁGóS“v'WGFˆ‚s∂6∆ñ“Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂6∆ñ“ÁFWáD6ˆÁFVÁC“uF∂R˜fW"2Ü˜7Bs∞¢6∆ñ“ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂6∆ñ“ÊFó6&∆VC◊G'VS∑G'ó∂ñbÜvóB6ˆÊÊV7BÇv6∆ñ’ˆÜ˜7BríóFˆ7BÇuñ˜R&RÊ˜rFÜR6Ü&VB'&˜w6W"Ü˜7B‚rì∑÷fñÊ∆«ó∂6∆ñ“ÊFó6&∆VC÷f«6S∑◊”∑&ˆ∆W2ÊVÊBÜ6∆ñ“ì∞¢–¢–¢&ˆ∆W2ÊÜñFFV„“&ˆ∆W2Ê6Üñ∆G&V‚Ê∆VÊwFÉ∞¢ñbÇ÷ÊvRÊÜñFFV‚bb÷V÷&W'2Ê6Üñ∆G&V‚Ê∆VÊwFÇñ÷V÷&W'2ÁFWáD6ˆÁFVÁC“tÊÚV∆ñvñ&∆R6ÜB÷V÷&W'2‚s∞¢ñbá&ˆˆ“bb6WGW&ófFRó∂ñbá&ˆ∆UFñ÷W#””÷ÁV∆¬ó&ˆ∆UFñ÷W#◊6WDñÁFW'f¬á&Vg&W6ÑÜ˜7E&ˆ∆W2√ì∑–¢V«6R7F˜&ˆ∆UWFFW2Çì∞¢–¢gVÊ7Fñˆ‚6∆V%&ˆˆ“Çó∞¢7F˜&ˆ∆UWFFW2Çì∞¢6∆V%Fñ÷V˜WBÜWáó'íì∞¢6Ê6V≈&V6ˆÊÊV7BÇì∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇì∞¢Wáó&W4C”∞¢˜˜WBÁ&V÷˜fTGG&ñ'WFRÇvá&Vbrì∞¢Fó&V7BÁ&V÷˜fTGG&ñ'WFRÇvá&Vbrì∂f∆∆&6≤ÊÜñFFV„◊G'VS∞¢˜˜WBÊÜñFFV„◊vñÊF˜t'WGFˆ‚ÊÜñFFV„◊G'VS∞¢Çv'&˜w6W"÷ñÁfóFR◊7FGW2ríÁFWáD6ˆÁFVÁC“rs∞¢÷ÊvU7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢&VÊFW%&ˆ∆W2ÜÁV∆¬ì∞¢6∆V%∆ñW"Çì∞¢–¢˜˜WBÊˆÊ6∆ñ6≥÷WfVÁC”Á∞¢ñbÇf∆ñBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4BñWfVÁBÁ&WfVÁDFVfV«BÇì∞¢”∞¢Fó&V7BÊˆÊ6∆ñ6≥÷WfVÁC”Á∂ñbÇf∆ñBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4G«¬Fó&V7BÊÜ4GG&ñ'WFRÇvá&VbríñWfVÁBÁ&WfVÁDFVfV«BÇì∑”∞¢&WG'íÊˆÊ6∆ñ6≥“Çì”Á∂ñbÇf∆ñBÇó««&WVW7Bó&WGW&„∂ñbÑFFRÊÊ˜rÇì∆Wáó&W4BófˆñB&V6˜fW"áG'VRì∂V«6RfˆñB6ˆÊÊV7BÇv¶ˆñ‚rì∑”∞¢vñÊF˜t'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbáf∆ñBÇíbdFFRÊÊ˜rÇì∆Wáó&W4Bbg˜˜WBÊá&Vbó∞¢vñÊF˜rÊ˜V‚á˜˜WBÊá&Vb¬uˆ&∆Ê≤r¬w˜W«vñGFÉ”ìc∆ÜVñváC”c∆Êˆ˜VÊW"∆Ê˜&VfW'&W"rì∞¢–¢”∞¢gVÊ7Fñˆ‚6∆V%∆ñW"Çó∞¢6ˆÁ7Bˆ∆EfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢óG&Á6óFñˆ„÷ÁV∆√∞¢ñbávó&VEvF6ÖfñFVÙñÂóÜˆ∆EfñFVÚíó∞¢G'ó∞¢ñbÜˆ∆EfñFVÚÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&Rrñˆ∆EfñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇvñÊ∆ñÊRrì∞¢V«6RñbÜFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&Rï&ˆ÷ó6RÁ&W6ˆ«fRÜFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇííÊ6F6ÇÇÇì”Á∑“ì∞¢÷6F6á∑–¢–¢ñÁEóÜf«6Rì∞¢6WD6ˆ◊7BÜf«6Rì∞¢6ÜV∆¬ÊÜñFFV„◊G'VS∞¢6ˆÁ7B&Wfñ˜W3÷6∆ñVÁC∞¢6∆ñVÁC÷ÁV∆√∞¢ÊVVG5&V6ˆÊÊV7C÷f«6S∞¢7G&V÷ñÊs÷f«6S∞¢ñÊ6É÷ÁV∆√∞¢ÚÚFWF6Çfó'7B6Ú7ñÊ6á&ˆÊ˜W24D≤6∆∆&6∑26ÊÊ˜B◊WFFRFó66&FVB∆ñW"‡¢∆ñW"Á&W∆6T6Üñ∆G&V‚Çì∞¢G'ó∑&Wfñ˜W3ÚÊFW7G&˜íÇì∑÷6F6á∑–¢7W'&VÁEW&√÷ÁV∆√∞¢fñWrÊÜñFFV„◊G'VS∞¢&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢–¢gVÊ7Fñˆ‚6∆˜6RÇó∞¢ñbÇf∆ñBÇíófñWw˜'DWfVÁG2Ê&˜'BÇì∞¢&WVW7CÚÊ&˜'BÇì∞¢&WVW7C÷ÁV∆√∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢6∆V%&ˆˆ“Çì∞¢–¢ÚÚ÷˜VÁBˆÊ«íFÜó2÷V÷&W"w2∆ñW#≤ÊWfW"7F'B˜"7vóF6ÇFÜR&V÷˜FR'&˜w6W"ÜW&R‡¢7ñÊ2gVÊ7Fñˆ‚÷˜VÁD∆ˆ6≈∆ñW"áW&¬∆7W'&VÁBó∞¢ñbÇ7W'&VÁBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&‚f«6S∞¢6∆V%∆ñW"Çì∞¢6ˆÁ7B7W&f6S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢7W&f6RÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬táóW&&V“vF6Ç'Gí∆ñW"rì∞¢7W&f6RÊ6∆74Ê÷S“wvó&VB÷áóW&&V“◊7W&f6Rs∞¢∆ñW"Á&W∆6T6Üñ∆G&V‚á7W&f6Rì∞¢fñWrÊÜñFFV„◊6ÜV∆¬ÊÜñFFV„÷f«6S∞¢«ï¶ˆˆ“Çì∞¢6ˆÁ7Bó4÷˜VÁFVC“Çì”Áf∆ñBÇíbbFWFñ«2ÊÜñFFV‚bbÇwÊV¬ríÊÜñFFV‚bdFFRÊÊ˜rÇì∆Wáó&W4Bbg∆ñW"Êfó'7D6Üñ∆C””◊7W&f6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊrFÜRñ‚÷6ÜB∆ñW.(
bs∞¢∆WB6ˆÊÊV7Fñˆ„∞¢G'ó∞¢6ˆÁ7B∂FVfV«C§áóW&&V◊”÷vóBñ◊˜'BÇváGG3¢Ú˜VÁ∂rÊ6ˆ“ÙáóW&&V“˜vV$„„3ÇˆFó7BˆñÊFWÇÊß2rì∞¢ñbÇ7W'&VÁBÇó«¬ó4÷˜VÁFVBÇíó&WGW&‚f«6S∞¢6ˆÊÊV7Fñˆ„÷vóBáóW&&V“á7W&f6R«W&¬Êá&Vb«∞¢Fñ÷V˜WC£#S¿¢ˆ‰6ˆÊÊV7FñˆÂ7FFT6ÜÊvS¢á∑7FFS¶6ˆÊÊV7FñˆÂ7FFW“ì”Á∞¢ñbÇó4÷˜VÁFVBÇíó&WGW&„∞¢7G&V÷ñÊs÷6ˆÊÊV7FñˆÂ7FFS””“w∆ññÊrs∞¢&ñÊEñ7GW&TñÂñ7GW&Rá7W&f6RÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚríì∞¢«ïvó&VDáóW&&V‘VFñÚá7W&f6Rì∞¢6WEfˆ«V÷RÜ÷˜fñUfˆ«V÷Rì∞¢ÊVVG5&V6ˆÊÊV7C÷6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBs∞¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“w∆ññÊrró∑6WGF∆U&V6ˆÊÊV7BÇì∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇì∂f∆∆&6≤ÊÜñFFV„◊G'VS∑7FGW2ÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu&ófFR6WGW‚fñÊó6Ç6ñvÊñÊrñ‚ÊB6∆˜6RÁí66˜VÁB˜"ñ÷VÁB67&VVÁ2&Vf˜&R6Ü&ñÊr‚s¢u6Ü&VB'&˜w6W"6ˆÊÊV7FVB‚s∂ñbÇ6WGW&ófFRóÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊∆ññÊrríì∑–¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“w&V6ˆÊÊV7FñÊrró∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊ~(
bs∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇu&V6ˆÊÊV7FñÊ~(
brì∑–¢ñbÜ6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBró∂f∆∆&6≤ÊÜñFFV„÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7Fñˆ‚ñÁFW''WFVB‚s∑66ÜVGV∆U&V6ˆÊÊV7BÇì∑–¢–¢“ì∞¢÷6F6á∞¢ñbÜ7W'&VÁBÇíbfó4÷˜VÁFVBÇíbdFFRÊÊ˜rÇì∆Wáó&W4Bó∂6∆V%∆ñW"Çì∂ÊVVG5&V6ˆÊÊV7C◊G'VS∑fñWrÊÜñFFV„÷f«6S∂f∆∆&6≤ÊÜñFFV„÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7Fñˆ‚ñÁFW''WFVB‚s∑66ÜVGV∆U&V6ˆÊÊV7BÇì∑–¢&WGW&‚f«6S∞¢–¢ñbÇ7W'&VÁBÇó«¬ó4÷˜VÁFVBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó∂6ˆÊÊV7Fñˆ‚ÊFW7G&˜íÇì∑&WGW&‚f«6S∑–¢6∆ñVÁC÷6ˆÊÊV7Fñˆ„∞¢&ñÊEñ7GW&TñÂñ7GW&Rá7W&f6RÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚríì∞¢«ïvó&VDáóW&&V‘VFñÚá7W&f6Rì∞¢6WEfˆ«V÷RÜ÷˜fñUfˆ«V÷Rì∞¢7W'&VÁEW&√◊W&¬Êá&Vc∞¢fñWrÊÜñFFV„◊6ÜV∆¬ÊÜñFFV„÷f«6S∞¢&WGW&‚G'VS∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ˆÊÊV7BÜ7Fñˆ‚∆÷V÷&W#÷ÁV∆¬ó∞¢6ˆÁ7B6Ü&ñÊs÷7Fñˆ„””“w6Ü&Rr«7vóF6ÜñÊs÷7Fñˆ„””“w7vóF6Çr∆ÜÊFˆfc÷7Fñˆ„””“wG&Á6fW%ˆÜ˜7Bw«∆7Fñˆ„””“v6∆ñ’ˆÜ˜7Br«&ˆ∆U&Vg&W6É÷7Fñˆ„””“w&ˆ∆W2s∞¢ñbá&WVW7G«¬f∆ñBÇó«¬ÇÜ÷V÷&W'««6Ü&ñÊw««7vóF6ÜñÊw«∆ÜÊFˆfg««&ˆ∆U&Vg&W6Çíbb6W76ñˆ‰ñBíó&WGW&„∞¢ñbá&V6ˆÊÊV7D'W7íbb÷V÷&W"bb6Ü&ñÊró∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊrFÜR7W'&VÁB'&˜w6W"‚G'ívñ‚vÜV‚6ˆÊÊV7FVB‚s∑&WGW&„∑–¢6ˆÁ7BfVVF&6≥÷÷V÷&W#ˆ÷ÊvU7FGW3ß6Ü&ñÊs˜Çv'&˜w6W"÷ñÁfóFR◊7FGW2rìß7FGW3∞¢ÚÚWá∆ñ6óB7FñˆÁ27WW'6VFRWFˆ÷Fñ2&VG2FÚ&WfVÁB7F∆R&ˆ∆R&W7ˆÁ6W2‡¢6Ê6V≈&ˆ∆U&VBÇì∞¢&WVW7C÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∞¢6ˆÁ7BVÊFñÊs◊&WVW7C∞¢6ˆÁ7B7W'&VÁC“Çì”Á&WVW7C””◊VÊFñÊrbgf∆ñBÇíbbFWFñ«2ÊÜñFFV‚bbÇwÊV¬ríÊÜñFFV„∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC◊G'VS∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC÷ÜÊFˆfcÚuG&Á6fW'&ñÊrÜ˜7N(
bsß&ˆ∆U&Vg&W6ÉÚu&Vg&W6ÜñÊrÜ˜7B6ˆÁG&ˆ«>(
bs¶÷V÷&W#ÚuWFFñÊr6Ú÷Ü˜7G>(
bsß6Ü&ñÊsÚu6Ü&ñÊrFÜR'&˜w6W.(
bs¶7Fñˆ„””“w7F'Bw««7vóF6ÜñÊsÚt˜VÊñÊrFÜR'&˜w6W.(
bs¢t∆ˆˆ∂ñÊrf˜"6Ü&VB'&˜w6W.(
bs∞¢G'ó∞¢6ˆÁ7B∂FFß∑6W76ñˆÁ◊”÷vóB6"ÊWFÇÊvWE6W76ñˆ‚Çì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÇ6W76ñˆ‚óFá&˜rÊWrW'&˜"Çu6ñv‚ñ‚FÚ˜V‚6Ü&VB'&˜w6W"‚rì∞¢6ˆÁ7BFñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”ÁVÊFñÊrÊ&˜'BÇí√3#ì∞¢∆WB&W7ˆÁ6S∞¢∆WB&ˆˆ”∞¢G'ó∞¢&W7ˆÁ6S÷vóBfWF6ÇÖ5U$4UıU$¬≤rˆgVÊ7FñˆÁ2˜c˜vó&VB÷áóW&&V“r«∞¢÷WFÜˆC¢uı5Br¿¢ÜVFW'3ß≤t6ˆÁFVÁB’GóRs¢v∆ñ6Fñˆ‚ˆß6ˆ‚r∆ñ∂Wì•5U$4UıT$ƒï4Ñ$ƒUÙ¥UíƒWFÜ˜&ó¶Fñˆ„¢t&V&W"r∑6W76ñˆ‚Ê66W75˜Fˆ∂VÁ“¿¢&ˆGì§•4Ù‚Á7G&ñÊvñgíá∑Fá&VB∆7Fñˆ‚¬‚‚‚Ü÷V÷&W#˜∂÷V÷&W'”ß∑“í¬‚‚‚Ü÷V÷&W'««6Ü&ñÊw««7vóF6ÜñÊw«∆ÜÊFˆfg««&ˆ∆U&Vg&W6É˜∑6W76ñˆÂˆñCß6W76ñˆ‰ñG”ß∑“í¬‚‚‚Ü7Fñˆ„””“w7F'Bw««7vóF6ÜñÊs˜∑6óFSß6óFRÁf«VW”ß∑“ó“í¿¢6ñvÊ√ßVÊFñÊrÁ6ñvÊ¿¢“ì∞¢&ˆˆ”÷vóB&W7ˆÁ6RÊß6ˆ‚Çì∞¢÷fñÊ∆«ó∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∑–¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÇ&W7ˆÁ6RÊˆ≤óFá&˜rÊWrW'&˜"á&ˆˆ“ÊW'&˜'«¬t6˜V∆BÊ˜B˜V‚FÜR6Ü&VB'&˜w6W"‚rì∞¢ñbÜÜÊFˆfg««&ˆ∆U&Vg&W6Çó∞¢ñbá&ˆˆ“Á7FFR”“w&VGíw««&ˆˆ“Á6W76ñˆÂˆñB”◊6W76ñˆ‰ñBóFá&˜rÊWrW'&˜"ÇuFÜR6Ü&VB'&˜w6W"6ÜÊvVB‚&V¶ˆñ‚&Vf˜&R6ˆÁFñÁVñÊr‚rì∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢ñbÜÜÊFˆfbó∞¢6ˆÁ7B&V6óñVÁC÷7Fñˆ„””“v6∆ñ’ˆÜ˜7Bs˜7FFRÁW6W#ÚÊñC¶÷V÷&W#∞¢ñbÇá&ˆˆ“Ê÷V÷&W'7«≈µ“íÁ6ˆ÷RÜ””Ê“ÊñC””◊&V6óñVÁBbf“Á&ˆ∆S””“vÜ˜7BríóFá&˜rÊWrW'&˜"ÇtÜ˜7BG&Á6fW"6˜V∆BÊ˜B&R6ˆÊfó&÷VB‚&Vg&W6ÇÜ˜7B6ˆÁG&ˆ«2&Vf˜&R∆VfñÊr‚rì∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6Ü&VB'&˜w6W"Ü˜7BWFFVB‚s∞¢÷V«6R7FGW2ÁFWáD6ˆÁFVÁC“tÜ˜7B6ˆÁG&ˆ«2&Vg&W6ÜVB‚s∞¢&WGW&‚G'VS∞¢–¢ñbá6Ü&ñÊró∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t'&˜w6W"6Ü&VB‚6ÜB÷V÷&W'26‚Ê˜r¶ˆñ‚‚s∞¢ñbá7G&V÷ñÊrbb6WGW&ófFRóÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊∆ññÊrríì∞¢&WGW&‚G'VS∞¢–¢ñbÜ÷V÷&W"ó∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC÷7Fñˆ„””“vˆñÁBsÚt6Ú÷Ü˜7BFFVB‚s¢t6Ú÷Ü˜7B&V÷˜fVB‚s∞¢&WGW&‚G'VS∞¢–¢ñbá&ˆˆ“Á7FFR”“w&VGíró∞¢6∆V%&ˆˆ“Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC◊∞¢V◊Gì¢tÊÚ6Ü&VB'&˜w6W"ó2'VÊÊñÊr‚6V∆V7B˜V‚&ófFR'&˜w6W"FÚÜ˜7B‚r¿¢&ófFS¢uFÜRÜ˜7Bó26WGFñÊrW&ófFV«í‚ñ˜R6‚¶ˆñ‚ˆÊ6RFÜWí6Ü&RFÜR'&˜w6W"‚r¿¢7F'FñÊs¢t6ÜB÷V÷&W"ó2˜VÊñÊrFÜR'&˜w6W"‚G'í¶ˆñ‚6Ü&VB'&˜w6W"vñ‚ñ‚÷ˆ÷VÁB‚r¿¢∆ñ÷óFVC¢uñ˜R&V6VÁF«í7F'FVB6Ü&VB'&˜w6W"‚vóB÷ˆ÷VÁB&Vf˜&R7F'FñÊrÊ˜FÜW"‚p¢’∑&ˆˆ“Á7FFU◊«¬uFÜR6Ü&VB'&˜w6W"ó2VÊfñ∆&∆R‚s∞¢&WGW&„∞¢–¢6ˆÁ7BW&√÷ÊWrU$¬á&ˆˆ“ÁW&¬ì∞¢6ˆÁ7BFVF∆ñÊS◊&ˆˆ“ÊÊıˆFVF∆ñÊS””◊G'VW««&ˆˆ“ÊWáó&W5ˆC””÷ÁV∆√ÙñÊfñÊóGì§FFRÁ'6Rá&ˆˆ“ÊWáó&W5ˆBì∞¢6ˆÁ7B&V÷ñÊñÊs÷FVF∆ñÊR‘FFRÊÊ˜rÇì∞¢ñbáW&¬Á&˜Fˆ6ˆ¬”“váGG3¢w««W&¬ÁW6W&Ê÷W««W&¬Á77v˜&G««W&¬Á˜'G«¿¢W&¬ÊÜ˜7FÊ÷RÊVÊG5vóFÇÇrÊáóW&&V“Ê6ˆ“ró«¬W&¬Á6V&6Ö&◊2ÊvWBÇwFˆ∂V‚ríó∞¢Fá&˜rÊWrW'&˜"ÇtáóW&&V“&WGW&ÊVB‚ñÁf∆ñB6Ü&VB'&˜w6W"∆ñÊ≤‚rì∞¢–¢ñbÑÁV÷&W"Êó4Ê‚á&V÷ñÊñÊríóFá&˜rÊWrW'&˜"Çutï$TB6˜V∆BÊ˜B&VBFÜR6Ü&VB'&˜w6W"FVF∆ñÊR‚&Vg&W6ÇÊBG'ívñ‚‚rì∞¢ñbá&V÷ñÊñÊs√”óFá&˜rÊWrW'&˜"ÇuFÜR6Ü&VB'&˜w6W"∆ñÊ≤Ü2Wáó&VB‚7F'BÊWr6Ü&VB'&˜w6W"‚rì∞¢Wáó&W4C÷FVF∆ñÊS∞¢&VÊFW%&ˆ∆W2á&ˆˆ“ì∞¢˜˜WBÊá&Vc◊W&¬Êá&Vc∂Fó&V7BÊá&Vc◊W&¬Êá&Vc∞¢˜˜WBÊÜñFFV„◊vñÊF˜t'WGFˆ‚ÊÜñFFV„÷f«6S∞¢f∆∆&6≤ÊÜñFFV„◊G'VS∞¢6∆V%Fñ÷V˜WBÜWáó'íì∞¢ñbÑÁV÷&W"Êó4fñÊóFRá&V÷ñÊñÊríñWáó'ì◊6WEFñ÷V˜WBÇÇì”Á∞¢6∆V%&ˆˆ“Çì∞¢ñbáf∆ñBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“uFÜó26Ü&VB'&˜w6W"6W76ñˆ‚Wáó&VB‚7F'BÊWrˆÊRFÚ6ˆÁFñÁVR‚s∑ÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“÷VÊFVBríì∑–¢“«&V÷ñÊñÊrì∞¢ñbÜ7W'&VÁEW&¬”◊W&¬Êá&VbbbvóB÷˜VÁD∆ˆ6≈∆ñW"áW&¬∆7W'&VÁBíó&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu&ófFR6WGW‚fñÊó6Ç6ñvÊñÊrñ‚ÊB6∆˜6RÁí66˜VÁB˜"ñ÷VÁB67&VVÁ2&Vf˜&R6Ü&ñÊr‚sß7G&V÷ñÊsÚu6Ü&VB'&˜w6W"6ˆÊÊV7FVB‚s¢uFVÊ&∆R∆ñ&6≤ñbFÜR6Ü&VB'&˜w6W"ó2W6VB‚s∞¢&WGW&‚G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ7W'&VÁBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC◊VÊFñÊrÁ6ñvÊ¬Ê&˜'FVCÚuFÜR6Ü&VB'&˜w6W"Fˆˆ≤FˆÚ∆ˆÊrFÚ&W7ˆÊB‚G'ívñ‚‚s¶W'&˜"Ê÷W76vS∞¢÷fñÊ∆«ó∞¢ñbá&WVW7C””◊VÊFñÊró∞¢&WVW7C÷ÁV∆√∞¢7F'BÊFó6&∆VC÷¶ˆñ‚ÊFó6&∆VC◊6óFRÊFó6&∆VC÷f«6S∞¢ñbÜÊVVG5&V6ˆÊÊV7Bbb7G&V÷ñÊrbdFFRÊÊ˜rÇì∆Wáó&W4Bó66ÜVGV∆U&V6ˆÊÊV7BÇì∞¢–¢–¢–¢6ˆÁ7BófñFV˜3÷ÊWrvVµ6WBÇì∞¢∆WBóG&Á6óFñˆ„÷ÁV∆√∞¢∆WB∆ˆ6≈ó'W7ì÷f«6S∞¢gVÊ7Fñˆ‚&Vg&W6Öó6ˆÁG&ˆ«2Çó∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢6ˆÁ7B7FófS◊vó&VEvF6ÖfñFVÙñÂóáfñFVÚì∞¢6ˆÁ7B6ˆÁG&ˆ«3◊Çwó÷6ˆÁG&ˆ«2rí∆∆ˆ6√◊Çwó÷∆ˆ6¬rí∆÷˜fñS◊Çwó÷÷˜fñRrì∞¢ÚÚ∂VW6ˆÁG&ˆ«2fñ∆&∆Rñ‚FÜR÷˜vÊVB÷ñÊí◊∆ñW"ñbÊFófRïWÜóG2‡¢6ˆÁG&ˆ«2ÊÜñFFV„“áf∆ñBÇíbbFWFñ«2ÊÜñFFV‚bb6WGW&ófFRbdFFRÊÊ˜rÇì∆Wáó&W4BbbÜ7FófW««ÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷÷ñÊírííì∞¢∆ˆ6¬ÊFó6&∆VC÷∆ˆ6≈ó'W7ó«¬fñFV˜«¬6∆ñVÁC∞¢∆ˆ6¬ÁFWáD6ˆÁFVÁC◊fñFVÛÚÁW6VCÚu&W7V÷R◊í7G&V“s¢uW6R◊í7G&V“s∞¢÷˜fñRÊÜñFFV„“6‰6ˆÁG&ˆƒ÷˜fñS∞¢÷˜fñRÊFó6&∆VC“6∆ñVÁG«∆ÊVVG5&V6ˆÊÊV7C∞¢–¢7ñÊ2gVÊ7Fñˆ‚Fˆvv∆T∆ˆ6≈7G&V“Çó∞¢6ˆÁ7B7W&f6S◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C∞¢6ˆÁ7BfñFVÛ◊7W&f6SÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢ñbÇf∆ñBÇó«¬fñFV˜«¬6∆ñVÁG««6WGW&ófFW«∆∆ˆ6≈ó'W7ó«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&„∞¢∆ˆ6≈ó'W7ì◊G'VS∑&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢6ˆÁ7B÷VFñ‘'&íÊg&ˆ“á7W&f6RÁ6ÜF˜u&ˆ˜BÁVW'ï6V∆V7F˜$∆¬ÇwfñFVÚ∆VFñÚríì∞¢6ˆÁ7B&W7V÷S◊fñFVÚÁW6VC∞¢G'ó∞¢ñbá&W7V÷Ró∞¢6ˆÁ7B&W7V«G3÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÜ÷VFñÊ÷ÜV∆V÷VÁC”Á∑G'ó∑&WGW&‚V∆V÷VÁBÁ∆íÇì∑÷6F6ÇÜW'&˜"ó∑&WGW&‚&ˆ÷ó6RÁ&V¶V7BÜW'&˜"ì∑◊“íì∞¢ñbá&W7V«G2Á6ˆ÷Rá#”Á"Á7FGW3””“w&V¶V7FVBríbgf∆ñBÇíbg∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C””◊7W&f6RóFˆ7BÇuñ˜W"7G&V“6˜V∆BÊ˜B&W7V÷R‚G'ívñ‚‚rì∞¢÷V«6Rf˜"Ü6ˆÁ7BV∆V÷VÁBˆb÷VFññV∆V÷VÁBÁW6RÇì∞¢÷6F6á∂ñbáf∆ñBÇíbg∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C””◊7W&f6RóFˆ7BÇuñ˜W"7G&V“6˜V∆BÊ˜B6ÜÊvR∆ñ&6≤‚G'ívñ‚‚rì∑–¢fñÊ∆«ó∂∆ˆ6≈ó'W7ì÷f«6S∑&Vg&W6Öó6ˆÁG&ˆ«2Çì∑–¢–¢Çwó÷∆ˆ6¬ríÊˆÊ6∆ñ6≥“Çì”ÁfˆñBFˆvv∆T∆ˆ6≈7G&V“Çì∞¢gVÊ7Fñˆ‚ñÁEóÜ7FófRó∞¢ÊV¬ÁFˆvv∆TGG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊ór¬7FófRì∞¢Çv'&˜w6W"◊óríÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÇ7FófRíì∞¢Çv'&˜w6W"◊óríÁFWáD6ˆÁFVÁC÷7FófSÚtWÜóBïs¢uñ7GW&Rñ‚ñ7GW&Rs∞¢&Vg&W6Öó6ˆÁG&ˆ«2Çì∞¢ÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç÷f∆ˆFñÊr÷6ÜÊvRríì∞¢–¢gVÊ7Fñˆ‚&ñÊEñ7GW&TñÂñ7GW&RáfñFVÚó∞¢ñbÇfñFVÚó&WGW&„∞¢6ˆÁ7B7ñÊ3“Çì”Á∞¢ñbÇf∆ñBÇó««∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrí”◊fñFVÚó&WGW&„∞¢ñÁEóávó&VEvF6ÖfñFVÙñÂóáfñFVÚíì∞¢”∞¢ñbÇófñFV˜2ÊÜ2áfñFVÚíó∞¢ófñFV˜2ÊFBáfñFVÚì∞¢f˜"Ü6ˆÁ7BGóRˆb≤wvV&∂óG&W6VÁFFñˆÊ÷ˆFV6ÜÊvVBr¬vVÁFW'ñ7GW&VñÁñ7GW&Rr¬v∆VfWñ7GW&VñÁñ7GW&Rr¬w∆ññÊrr¬v∆ˆFVF÷WFFFr¬wW6Rr¬w∆íu“ófñFVÚÊFDWfVÁD∆ó7FVÊW"áGóR«7ñÊ2ì∞¢ÚÚÊFófRï÷íW6RˆÊ«íóG2fñFVÚG&6≤‚÷ó'&˜"∆ˆ6¬VFñÚ¬ÊWfW"&V÷˜FR÷˜fñRñÁWB‡¢6ˆÁ7B÷ó'&˜$VFñÛ“Çì”Á∞¢ñbÇf∆ñBÇó«¬vó&VEvF6ÖfñFVÙñÂóáfñFVÚó««∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrí”◊fñFVÚó&WGW&„∞¢f˜"Ü6ˆÁ7BVFñÚˆb∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆BÁ6ÜF˜u&ˆ˜BÁVW'ï6V∆V7F˜$∆¬ÇvVFñÚríó∞¢G'ó∂ñbáfñFVÚÁW6VBñVFñÚÁW6RÇì∂V«6R&ˆ÷ó6RÁ&W6ˆ«fRÜVFñÚÁ∆íÇííÊ6F6ÇÇÇì”Á∑“ì∑÷6F6á∑–¢–¢”∞¢fñFVÚÊFDWfVÁD∆ó7FVÊW"ÇwW6Rr∆÷ó'&˜$VFñÚì∞¢fñFVÚÊFDWfVÁD∆ó7FVÊW"Çw∆ír∆÷ó'&˜$VFñÚì∞¢–¢7ñÊ2Çì∞¢–¢gVÊ7Fñˆ‚7W˜'G4ÊFófUóáfñFVÚó∞¢ñbÇfñFVÚó&WGW&‚f«6S∞¢G'ó∑&WGW&‚ÇáGóVˆbfñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFS””“vgVÊ7Fñˆ‚rbgfñFVÚÁvV&∂óE7W˜'G5&W6VÁFFñˆ‰÷ˆFSÚ‚Çwñ7GW&R÷ñ‚◊ñ7GW&Rríó«¬ÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TVÊ&∆VBbgGóVˆbfñFVÚÁ&WVW7Eñ7GW&TñÂñ7GW&S””“vgVÊ7Fñˆ‚rbbfñFVÚÊFó6&∆Uñ7GW&TñÂñ7GW&Ríì∑÷6F6á∑&WGW&‚f«6S∑–¢–¢gVÊ7Fñˆ‚6ÂóÇó∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢&WGW&‚áfñFVÚbf6∆ñVÁBbb6WGW&ófFRbbávó&VEvF6ÖfñFVÙñÂóáfñFVÚó«¬á7W˜'G4ÊFófUóáfñFVÚíbgfñFVÚÁ&VGï7FFS„”bbfñFVÚÁW6VBííì∞¢–¢gVÊ7Fñˆ‚7ñÊ4ÊFófUóÇó∞¢ñbÇf∆ñBÇó«∆FWFñ«2ÊÜñFFVÁ««ÇwÊV¬ríÊÜñFFV‚ó&WGW&„∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢ñbáfñFVÚñ&ñÊEñ7GW&TñÂñ7GW&RáfñFVÚì∞¢V«6RñbáÊV¬ÊÜ4GG&ñ'WFRÇvFF◊vF6Ç÷ÊFófR◊óríóñÁEóÜf«6Rì∞¢–¢gVÊ7Fñˆ‚7ñÊ5óˆÂ&WGW&‚Çó∂ñbÜFˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“wfó6ñ&∆Rró7ñÊ4ÊFófUóÇì∑–¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«7ñÊ5óˆÂ&WGW&‚«fñWw˜'D˜FñˆÁ2ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvW6Ü˜rr«7ñÊ5óˆÂ&WGW&‚«fñWw˜'D˜FñˆÁ2ì∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W2r«7ñÊ5óˆÂ&WGW&‚«fñWw˜'D˜FñˆÁ2ì∞¢7ñÊ2gVÊ7Fñˆ‚Fˆvv∆UóÇó∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢ñbÇf∆ñBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4G«¬fñFV˜««óG&Á6óFñˆ‚ó&WGW&„∞¢6ˆÁ7B7FófS◊vó&VEvF6ÖfñFVÙñÂóáfñFVÚì∞¢ñbÇ7FófRbg6WGW&ófFRó∑Fˆ7BÇu6Ü&RFÜR'&˜w6W"&Vf˜&R˜VÊñÊrñ7GW&Rñ‚ñ7GW&R‚rì∑&WGW&„∑–¢ñbÇ7FófRbbÇ6∆ñVÁG««fñFVÚÁ&VGï7FFS√««fñFVÚÁW6VBíó∑Fˆ7BÇtVÊ&∆R∆ñ&6≤&Vf˜&R˜VÊñÊrñ7GW&Rñ‚ñ7GW&R‚rì∑&WGW&„∑–¢ñbÇ7FófRbb7W˜'G4ÊFófUóáfñFVÚíó∑Fˆ7BÇtÊFófRñ7GW&Rñ‚ñ7GW&Ró2VÊfñ∆&∆RÜW&R‚W6R˜˜WBñÁ7FVB‚rì∑&WGW&„∑–¢6ˆÁ7BVÊFñÊs◊∑fñFV˜”∑óG&Á6óFñˆ„◊VÊFñÊs∞¢&ñÊEñ7GW&TñÂñ7GW&RáfñFVÚì∞¢G'ó∞¢ñbáfñFVÚÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&RrbgGóVˆbfñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFS””“vgVÊ7Fñˆ‚ró∞¢fñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇvñÊ∆ñÊRrì∞¢÷V«6RñbÜ7FófRbfFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&Ró∞¢vóBFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇì∞¢÷V«6RñbÇ7FófRbgfñFVÚÁvV&∂óE7W˜'G5&W6VÁFFñˆ‰÷ˆFSÚ‚Çwñ7GW&R÷ñ‚◊ñ7GW&RríbgGóVˆbfñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFS””“vgVÊ7Fñˆ‚ró∞¢fñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇwñ7GW&R÷ñ‚◊ñ7GW&Rrì∞¢÷V«6RñbÇ7FófRbfFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TVÊ&∆VBbgGóVˆbfñFVÚÁ&WVW7Eñ7GW&TñÂñ7GW&S””“vgVÊ7Fñˆ‚ró∞¢vóBfñFVÚÁ&WVW7Eñ7GW&TñÂñ7GW&RÇì∞¢÷V«6W∑Fˆ7BÇuñ7GW&Rñ‚ñ7GW&Ró2VÊfñ∆&∆R‚W6R˜˜WBñÁ7FVB‚rì∑–¢÷6F6á∂ñbáóG&Á6óFñˆ„””◊VÊFñÊrbgf∆ñBÇíóFˆ7BÇuñ7GW&Rñ‚ñ7GW&R6˜V∆BÊ˜B6ÜÊvR‚W6R˜˜WBñbÊVVFVB‚rì∑–¢fñÊ∆«ó∞¢6ˆÁ7B7W'&VÁC◊f∆ñBÇíbg∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì””◊fñFVÛ∞¢ñbáóG&Á6óFñˆ„””◊VÊFñÊróóG&Á6óFñˆ„÷ÁV∆√∞¢ñbÜ7W'&VÁBóñÁEóávó&VEvF6ÖfñFVÙñÂóáfñFVÚíì∞¢V«6Rñbávó&VEvF6ÖfñFVÙñÂóáfñFVÚíó∞¢ÚÚVÊFñÊrÊFófR&WVW7B÷í6ˆ◊∆WFRgFW"FÜó2÷V÷&W"6∆˜6W2˜"&W∆6W2FÜR∆ñW"‡¢G'ó∂ñbáfñFVÚÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&RrófñFVÚÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇvñÊ∆ñÊRrì∂V«6RñbÜFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RñvóBFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇì∑÷6F6á∑–¢–¢–¢–¢Çv'&˜w6W"◊óríÊˆÊ6∆ñ6≥“Çì”ÁfˆñBFˆvv∆UóÇì∞¢gVÊ7Fñˆ‚Fˆvv∆U6Ü&VD÷˜fñRÇó∞¢ñbÇf∆ñBÇó«¬6∆ñVÁG«¬6‰6ˆÁG&ˆƒ÷˜fñW«∆ÊVVG5&V6ˆÊÊV7G«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&„∞¢G'ó∂6∆ñVÁBÁ6VÊDWfVÁBá∑GóS¢v∂WñF˜v‚r∆∂Wì¢rw“ì∂6∆ñVÁBÁ6VÊDWfVÁBá∑GóS¢v∂WóWr∆∂Wì¢rw“ì∑–¢6F6á∑Fˆ7BÇt÷˜fñR6Ü˜'F7WB6˜V∆BÊ˜B&R6VÁB‚FFÜR÷˜fñR6ˆÁG&ˆ«2Fó&V7F«í‚rì∑–¢–¢÷VFñFˆvv∆RÊˆÊ6∆ñ6≥◊Fˆvv∆U6Ü&VD÷˜fñS∞¢Çwó÷÷˜fñRríÊˆÊ6∆ñ6≥◊Fˆvv∆U6Ü&VD÷˜fñS∞¢Çv'&˜w6W"◊∆íríÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇf∆ñBÇó«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&„∞¢6ˆÁ7B7W&f6S◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆C∞¢&ñÊEñ7GW&TñÂñ7GW&Rá7W&f6SÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚríì∞¢6ˆÁ7B÷VFñ‘'&íÊg&ˆ“á7W&f6SÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜$∆¬ÇwfñFVÚ¬VFñÚró«≈µ“ì∞¢ñbÇ6∆ñVÁG«∆ÊVVG5&V6ˆÊÊV7G«¬÷VFñÊ∆VÊwFÇó∞¢ÊVVG5&V6ˆÊÊV7C◊G'VS∞¢vóB&V6˜fW"áG'VRì∞¢&WGW&„∞¢–¢6ˆÁ7B&W7V«G3÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÜ÷VFñÊ÷ÜV∆V÷VÁC”Á∞¢ñbÜV∆V÷VÁBÁFtÊ÷S””“udîDTÚrñV∆V÷VÁBÁ∆ó4ñÊ∆ñÊS◊G'VS∞¢«ïvó&VDVFñÚÜV∆V÷VÁBì∞¢&WGW&‚V∆V÷VÁBÁ∆íÇì∞¢“íì∞¢ñbá7W&f6R”◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆Bó&WGW&„∞¢ñbá&W7V«G2Á6ˆ÷Rá&W7V«C”Á&W7V«BÁ7FGW3””“w&V¶V7FVBríó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u∆ñ&6≤6˜V∆BÊ˜B7F'B‚&WG'íFÜRñ‚÷6ÜB∆ñW"˜"˜V‚FÜR6÷R'&˜w6W"ñ‚ÊWrF"‚s∞¢ÚÚWF˜∆íFVÊñ¬ó2∆ˆ6¬¬Ê˜B&ˆˆbFÜBFÜR6Ü&VB'&˜w6W"Fó66ˆÊÊV7FVB‡¢f∆∆&6≤ÊÜñFFV„÷f«6S∞¢÷V«6W∞¢7FGW2ÁFWáD6ˆÁFVÁC◊6WGW&ófFSÚu&ófFR6WGW‚fñÊó6Ç6ñvÊñÊrñ‚ÊB6∆˜6RÁí66˜VÁB˜"ñ÷VÁB67&VVÁ2&Vf˜&R6Ü&ñÊr‚s¢u6Ü&VB'&˜w6W"6ˆÊÊV7FVB‚s∞¢ñbÇ6WGW&ófFRóÊV¬ÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊vF6Ç◊7G&V“◊∆ññÊrríì∞¢–¢”∞¢6ˆÁ7B&WfñWtVFóF˜#◊Çv'&˜w6W"◊&WfñWr÷VFóF˜"rí«&WfñWtf˜&”◊Çv'&˜w6W"◊FóF∆R÷f˜&“rì∞¢6ˆÁ7B&WfñWtñ÷s◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊&WfñWr÷6˜fW%“rì∞¢∆WB6GW&VD6˜fW#÷ÁV∆√∞¢6ˆÁ7B6GW&T6˜fW#◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷6GW&R÷6˜fW%“rì∞¢gVÊ7Fñˆ‚6Ü˜uV&∆ñ5&WfñWrÜFFó∞¢6GW&VD6˜fW#÷ÁV∆√∞¢&WfñWtf˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VS÷FFÚÁFóF∆W«¬rs∞¢&WfñWtf˜&“ÊV∆V÷VÁG2Ê6˜fW"Áf«VS“rs∞¢&WfñWtf˜&“ÊV∆V÷VÁG2Á&V÷˜fT6˜fW"Ê6ÜV6∂VC÷f«6S∞¢&WfñWtñ÷rÊÜñFFV„“FFÚÊ6˜fW#∞¢ñbÜFFÚÊ6˜fW"ó&WfñWtñ÷rÁ7&3÷FFÊ6˜fW#∂V«6R&WfñWtñ÷rÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢–¢7ñÊ2gVÊ7Fñˆ‚&WfñWu'2áFóF∆R∆6˜fW"ó∞¢6ˆÁ7BWáV7FVC◊6W76ñˆ‰ñC∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VE˜vF6Ö˜V&∆ñ5˜&WfñWrr«∑˜Fá&VCßFá&VB«˜6W76ñˆ„¶WáV7FVB«˜FóF∆SßFóF∆R«ˆ6˜fW#¶6˜fW'“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbáf∆ñBÇíbfWáV7FVC””◊6W76ñˆ‰ñBbf6‰6ˆÁG&ˆƒ÷˜fñRbb6WGW&ófFRó6Ü˜uV&∆ñ5&WfñWrÜFFì∞¢–¢&WfñWtVFóF˜"ÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr∆7ñÊ2Çì”Á∞¢ñbÇ&WfñWtVFóF˜"Ê˜VÁ«¬f∆ñBÇó«¬6‰6ˆÁG&ˆƒ÷˜fñW««6WGW&ófFW«¬6W76ñˆ‰ñBó&WGW&„∞¢6ˆÁ7B'WGFˆ„◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rí∆fVVF&6≥◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VBó&WGW&„∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂fVVF&6≤ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr7W'&VÁB&WfñW~(
bs∞¢G'ó∂vóB&WfñWu'2ÜÁV∆¬∆ÁV∆¬ì∂fVVF&6≤ÁFWáD6ˆÁFVÁC“rs∑÷6F6ÇÜW'"ó∂fVVF&6≤ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'"ì∑÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢6GW&T6˜fW"ÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbÇf∆ñBÇó«¬6‰6ˆÁG&ˆƒ÷˜fñW««6WGW&ófFW«¬6W76ñˆ‰ñG«ƒFFRÊÊ˜rÇì„÷Wáó&W4Bó&WGW&„∞¢6ˆÁ7BfVVF&6≥◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢G'ó∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢ñbÇfñFV˜««fñFVÚÁ&VGï7FFS√'«¬fñFVÚÁfñFVıvñGFá«¬fñFVÚÁfñFVÙÜVñváBóFá&˜rÊWrW'&˜"Çu7F'B∆ññÊrFÜR÷˜fñRfó'7B‚rì∞¢6ˆÁ7B6Áf3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6Áf2rì∂6Áf2ÁvñGFÉ”3#∂6Áf2ÊÜVñváC”É∞¢6ˆÁ7B7GÉ÷6Áf2ÊvWD6ˆÁFWáBÇs&Brì∂7GÇÊfñ∆≈7Gñ∆S“r3bs∂7GÇÊfñ∆≈&V7BÉ√√3#√Éì∞¢6ˆÁ7B66∆S‘÷FÇÊ÷ñ‚É3#˜fñFVÚÁfñFVıvñGFÇ√É˜fñFVÚÁfñFVÙÜVñváBí«s◊fñFVÚÁfñFVıvñGFÇß66∆R∆É◊fñFVÚÁfñFVÙÜVñváBß66∆S∞¢7GÇÊG&tñ÷vRáfñFVÚ¬É3#◊ríÛ"¬ÉÉ÷ÇíÛ"«r∆Çì∞¢∆WBñ÷vS÷ÁV∆√∞¢f˜"Ü6ˆÁ7BV∆óGíˆb≤„Ç¬„cR¬„CR¬„5“ó∂6ˆÁ7BFF÷6Áf2ÁFÙFFU$¬Çvñ÷vRˆßVrr«V∆óGíì∂ñbÜFFÊ∆VÊwFÉ√”cSS3bbfFFÁ7F'G5vóFÇÇvFF¶ñ÷vRˆßVs∂&6ScB¬Ûñ¢Úríó∂ñ÷vS÷FF∂'&V≥∑◊–¢ñbÇñ÷vRóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B7&VFR&WfñWr‚rì∞¢6GW&VD6˜fW#÷ñ÷vS∑&WfñWtf˜&“ÊV∆V÷VÁG2Ê6˜fW"Áf«VS“rs∑&WfñWtf˜&“ÊV∆V÷VÁG2Á&V÷˜fT6˜fW"Ê6ÜV6∂VC÷f«6S∞¢&WfñWtñ÷rÁ7&3÷ñ÷vS∑&WfñWtñ÷rÊÜñFFV„÷f«6S∞¢fVVF&6≤ÁFWáD6ˆÁFVÁC“u&WfñWrFÜR6GW&VBñ÷vR‚6fRFóF∆Rbñ÷vRˆÊ«íñbóBó26fRFÚV&∆ó6Ç‚s∞¢÷6F6á∂fVVF&6≤ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B6GW&RFÜR7W'&VÁBg&÷R‚6Üˆ˜6R&WfñWrñ÷vRñÁ7FVB‚s∑–¢”∞¢&WfñWtf˜&“ÊV∆V÷VÁG2Ê6˜fW"ÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∂6GW&VD6˜fW#÷ÁV∆√∑“ì∞¢7ñÊ2gVÊ7Fñˆ‚6ˆ◊&W75vF6Ñ6˜fW"Üfñ∆Ró∞¢ñbÇ≤vñ÷vRˆßVrr¬vñ÷vR˜Êrr¬vñ÷vR˜vV'u“ÊñÊ6«VFW2Üfñ∆RÁGóRó«∆fñ∆RÁ6ó¶S„£#B£#BóFá&˜rÊWrW'&˜"Çt6Üˆ˜6R•r¬‰r˜"vV%ñ÷vRWFÚ‘"‚rì∞¢6ˆÁ7BW&√’U$¬Ê7&VFTˆ&¶V7EU$¬Üfñ∆Rì∞¢G'ó∞¢6ˆÁ7Bñ÷s÷ÊWrñ÷vRÇì∂ñ÷rÁ7&3◊W&√∂vóBñ÷rÊFV6ˆFRÇì∞¢ñbÇñ÷rÊÊGW&≈vñGFá«¬ñ÷rÊÊGW&ƒÜVñváBóFá&˜rÊWrW'&˜"Çtñ÷vR6˜V∆BÊ˜B&R˜VÊVB‚rì∞¢6ˆÁ7B6Áf3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6Áf2rì∂6Áf2ÁvñGFÉ”3#∂6Áf2ÊÜVñváC”É∞¢6ˆÁ7B7GÉ÷6Áf2ÊvWD6ˆÁFWáBÇs&Brì∂7GÇÊfñ∆≈7Gñ∆S“r3bs∂7GÇÊfñ∆≈&V7BÉ√√3#√Éì∞¢6ˆÁ7B66∆S‘÷FÇÊ÷ñ‚É3#ˆñ÷rÊÊGW&≈vñGFÇ√Éˆñ÷rÊÊGW&ƒÜVñváBì∞¢6ˆÁ7Bs÷ñ÷rÊÊGW&≈vñGFÇß66∆R∆É÷ñ÷rÊÊGW&ƒÜVñváBß66∆S∞¢7GÇÊG&tñ÷vRÜñ÷r¬É3#◊ríÛ"¬ÉÉ÷ÇíÛ"«r∆Çì∞¢f˜"Ü6ˆÁ7BV∆óGíˆb≤„Ç¬„cR¬„CR¬„5“ó∂6ˆÁ7BFF÷6Áf2ÁFÙFFU$¬Çvñ÷vRˆßVrr«V∆óGíì∂ñbÜFFÊ∆VÊwFÉ√”cSS3bó&WGW&‚FF∑–¢Fá&˜rÊWrW'&˜"Çt6Üˆ˜6R6÷∆∆W"ñ÷vR‚rì∞¢÷fñÊ∆«óµU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬áW&¬ì∑–¢–¢&WfñWtf˜&“ÊˆÁ7V&÷óC÷7ñÊ2S”Á∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B'WGFˆ„◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rí∆fVVF&6≥◊&WfñWtf˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢ñbÇf∆ñBÇó«¬6‰6ˆÁG&ˆƒ÷˜fñW««6WGW&ófFW«¬6W76ñˆ‰ñG«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢6ˆÁ7BWáV7FVC◊6W76ñˆ‰ñC∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂fVVF&6≤ÁFWáD6ˆÁFVÁC“u6fñÊr&WfñW~(
bs∞¢G'ó∞¢6ˆÁ7Bfñ∆S◊&WfñWtf˜&“ÊV∆V÷VÁG2Ê6˜fW"Êfñ∆W5≥”∞¢6ˆÁ7B6˜fW#◊&WfñWtf˜&“ÊV∆V÷VÁG2Á&V÷˜fT6˜fW"Ê6ÜV6∂VCÚrs¶fñ∆SˆvóB6ˆ◊&W75vF6Ñ6˜fW"Üfñ∆Rì¶6GW&VD6˜fW#∞¢ñbÇf∆ñBÇó«∆WáV7FVB”◊6W76ñˆ‰ñG«¬6‰6ˆÁG&ˆƒ÷˜fñW««6WGW&ófFRó&WGW&„∞¢vóB&WfñWu'2á&WfñWtf˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VRÁG&ñ“Çí∆6˜fW"ì∞¢ñbáf∆ñBÇíbfWáV7FVC””◊6W76ñˆ‰ñBñfVVF&6≤ÁFWáD6ˆÁFVÁC“u6fVB‚ñ˜W"V&∆ñ2vF6Ç'Gí6&Bvñ∆¬WFFR6Ü˜'F«í‚s∞¢÷6F6ÇÜW'"ó∂ñbáf∆ñBÇíñfVVF&6≤ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'"ì∑÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞¢7F'BÊˆÊ6∆ñ6≥“Çì”Ê6ˆÊÊV7Bá6W76ñˆ‰ñBbb6WGW&ófFSÚw7vóF6Çs¢w7F'Brì∞¢¶ˆñ‚ÊˆÊ6∆ñ6≥“Çì”Ê6ˆÊÊV7BÇv¶ˆñ‚rì∞¢7ñÊ2gVÊ7Fñˆ‚&V6˜fW"Ü÷ÁV√÷f«6Ró∞¢ñbÇf∆ñBÇó«∆FWFñ«2ÊÜñFFVÁ««ÇwÊV¬ríÊÜñFFV‚ó&WGW&„∞¢ÚÚf˜&Vw&˜VÊBˆˆÊ∆ñÊRWfVÁG2◊W7BÊ˜B¶ˆñ‚‚ñF∆R˜"VÊFVB6W76ñˆ‚‡¢ñbÇ÷ÁV¬bb6W76ñˆ‰ñBó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇtˆff∆ñÊR+rvóFñÊrf˜"ñÁFW&ÊWBrì∑&WGW&„∑–¢ñbÑFFRÊÊ˜rÇì„÷Wáó&W4Bó∞¢&W˜'DWáó&VD'&˜w6W%6W76ñˆ‚Çì∞¢ñbÜ÷ÁV¬ñvóB6ˆÊÊV7BÇv¶ˆñ‚rì∞¢&WGW&„∞¢–¢ñbá7G&V÷ñÊrbbÊVVG5&V6ˆÊÊV7Bbf6∆ñVÁBó∂6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇì∑&WGW&„∑–¢ñbá&V6ˆÊÊV7D'W7íó&WGW&„∞¢ñbÜ÷ÁV¬ó∂6∆V%Fñ÷V˜WBá&V6ˆÊÊV7EFñ÷W"ì∑&V6ˆÊÊV7EFñ÷W#÷ÁV∆√∑&V6ˆÊÊV7DGFV◊G3”∑–¢V«6Rñbá&V6ˆÊÊV7EFñ÷W"”÷ÁV∆¬ó&WGW&„∞¢ñbá&WVW7Bó∑66ÜVGV∆U&V6ˆÊÊV7BÇì∑&WGW&„∑–¢ñbá&V6ˆÊÊV7DGFV◊G3„”2ó∑66ÜVGV∆U&V6ˆÊÊV7BÇì∑&WGW&„∑–¢&V6ˆÊÊV7DGFV◊G2≤≥∑&V6ˆÊÊV7D'W7ì◊G'VS∞¢6ˆÁ7BWˆ6É◊&V6ˆÊÊV7DWˆ6Ç∆WáV7FVC◊6W76ñˆ‰ñB«&Wfñ˜W3÷6∆ñVÁC∞¢6ˆÁ7B7W'&VÁC“Çì”ÊWˆ6É””◊&V6ˆÊÊV7DWˆ6ÇbfWáV7FVC””◊6W76ñˆ‰ñBbgf∆ñBÇíbbFWFñ«2ÊÜñFFV‚bbÇwÊV¬ríÊÜñFFV‚bdFFRÊÊ˜rÇì∆Wáó&W4C∞¢6ˆÊÊV7Fñˆ‰Ê˜Fñ6RÇu&V6ˆÊÊV7FñÊ~(
brì∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊ~(
bs∞¢G'ó∞¢ñbá&Wfñ˜W2ó∞¢vóBvó&VEvF6Ö&VEvóFÑFVF∆ñÊRÇÇì”Á&Wfñ˜W2Á&V6ˆÊÊV7BÇí√ì∞¢÷V«6W∞¢ÚÚ&WW6RFÜó2÷V÷&W"w2WÜó7FñÊrWFÜ˜&ó¶VB∆ñÊ≤¬ñÊ6«VFñÊr&ófFR6WGW‡¢ÚÚÊWfW"6∆¬7F'B˜7vóF6Çˆ¶ˆñ‚WFˆ÷Fñ6∆«íGW&ñÊr∆ˆ6¬&V6˜fW'í‡¢6ˆÁ7BW&√÷ÊWrU$¬ÜFó&V7BÊá&Vbì∞¢ñbÇFó&V7BÊÜ4GG&ñ'WFRÇvá&Vbró««W&¬Á&˜Fˆ6ˆ¬”“váGG3¢w««W&¬ÁW6W&Ê÷W««W&¬Á77v˜&G««W&¬Á˜'G«¬W&¬ÊÜ˜7FÊ÷RÊVÊG5vóFÇÇrÊáóW&&V“Ê6ˆ“ró«¬W&¬Á6V&6Ö&◊2ÊvWBÇwFˆ∂V‚ríóFá&˜rÊWrW'&˜"ÇtÊÚf∆ñBWÜó7FñÊr'&˜w6W"∆ñÊ≤‚rì∞¢vóB÷˜VÁD∆ˆ6≈∆ñW"áW&¬∆7W'&VÁBì∞¢–¢÷6F6á∞¢ñbÜ7W'&VÁBÇíó∞¢ñbá&Wfñ˜W2bf6∆ñVÁC””◊&Wfñ˜W2ñ6∆V%∆ñW"Çì∞¢ÊVVG5&V6ˆÊÊV7C◊G'VS∑fñWrÊÜñFFV„÷f«6S∂f∆∆&6≤ÊÜñFFV„÷f«6S∞¢–¢÷fñÊ∆«ó∞¢ñbÜWˆ6É””◊&V6ˆÊÊV7DWˆ6Çó∞¢&V6ˆÊÊV7D'W7ì÷f«6S∞¢ñbÜ7W'&VÁBÇíbb7G&V÷ñÊró66ÜVGV∆U&V6ˆÊÊV7BÇì∞¢–¢–¢–¢gVÊ7Fñˆ‚6ÜV6µv∂U7G&V“Çó∞¢ñbÇf∆ñBÇó«¬6W76ñˆ‰ñG«¬6∆ñVÁG«ƒFFRÊÊ˜rÇì„÷Wáó&W4G«∆FWFñ«2ÊÜñFFVÁ««ÇwÊV¬ríÊÜñFFV‚ó&WGW&„∞¢6ˆÁ7BfñFVÛ◊∆ñW"Êfó'7DV∆V÷VÁD6Üñ∆CÚÁ6ÜF˜u&ˆ˜CÚÁVW'ï6V∆V7F˜"ÇwfñFVÚrì∞¢6ˆÁ7BG&6∑3◊fñFVÛÚÁ7&4ˆ&¶V7CÚÊvWEfñFVıG&6∑3Ú‚Çó«≈µ”∞¢ÚÚFÚÊ˜B&W7V÷RFV∆ñ&W&FV«íW6VB∆ˆ6¬7G&V“‚ˆÊ«íFWFV7BFVB÷VFñG&6≤‡¢ñbáfñFVÛÚÊVÊFVG«¬áG&6∑2Ê∆VÊwFÉ„bgG&6∑2ÊWfW'íáG&6≥”ÁG&6≤Á&VGï7FFS””“vVÊFVBrííó∂ÊVVG5&V6ˆÊÊV7C◊G'VS∑7G&V÷ñÊs÷f«6S∑–¢–¢&WGW&‚∂6∆˜6R∆6ˆÊÊV7B«&V6˜fW"∆6ÜV6µv∂U7G&V“«6WEfˆ«V÷R«Fˆvv∆Uó∆6Âó«&Vg&W6Öó6ˆÁG&ˆ«2«7ñÊ4ÊFófUó∆Fˆ6≥¢Çì”Á6WD6ˆ◊7BÜf«6Rí∆ó5&ófFS¢Çì”Á6WGW&ófFR∆Ü5&ˆˆ”¢Çì”‰FFRÊÊ˜rÇì∆Wáó&W4B¿¢6W76ñˆ‰ñC¢Çì”Á6W76ñˆ‰ñB∆ó57G&V÷ñÊs¢Çì”Á7G&V÷ñÊrbb6∆ñVÁBbdFFRÊÊ˜rÇì∆Wáó&W4G”∞ß–¶gVÊ7Fñˆ‚vó&VEñ˜UGV&TñBáf«VRó∞¢G'ó∞¢6ˆÁ7BS÷ÊWrU$¬Ö7G&ñÊráf«VW«¬rríÁG&ñ“Çíì∞¢ñbáRÁ&˜Fˆ6ˆ¬”“váGG3¢w««RÁW6W&Ê÷W««RÁ77v˜&G««RÁ˜'Bó&WGW&‚ÁV∆√∞¢6ˆÁ7BÉ◊RÊÜ˜7FÊ÷RÁFÙ∆˜vW$66RÇí«◊RÁFÜÊ÷RÁ7∆óBÇrÚríÊfñ«FW"Ñ&ˆˆ∆V‚ì∞¢∆WBñC÷ÁV∆√∞¢ñbÜÉ””“wñ˜WGRÊ&RrbgÊ∆VÊwFÉ”””ññC◊≥”∞¢V«6RñbÖ≤wñ˜WGV&RÊ6ˆ“r¬wwwrÁñ˜WGV&RÊ6ˆ“r¬v“Áñ˜WGV&RÊ6ˆ“u“ÊñÊ6«VFW2ÜÇíó∞¢ñbáRÁFÜÊ÷S””“r˜vF6ÇrññC◊RÁ6V&6Ö&◊2ÊvWBÇwbrì∞¢V«6RñbáÊ∆VÊwFÉ”””"be≤w6Ü˜'G2r¬v∆ófRr¬vV÷&VBu“ÊñÊ6«VFW2á≥“íññC◊≥”∞¢–¢&WGW&‚ıÂ¥’¶◊£”ïÚ’◊≥“BÚÁFW7BÜñG«¬rrìˆñC¶ÁV∆√∞¢÷6F6á∑&WGW&‚ÁV∆√∑–ß–¶gVÊ7Fñˆ‚vó&VEñ˜UGV&T÷&∑WÜ÷W76vR∆'WGFˆ‰∆&V√“.)kbvF6Çñ˜UGV&RfñFVÚ"ó∞¢6ˆÁ7BñC◊vó&VEñ˜UGV&TñBÜ÷W76vRÊ&ˆGíì∞¢ñbÇñBó&WGW&‚rs∞¢&WGW&‚s∆FóbFF◊vó&VB◊ñ˜WGV&S“"r∂ñB≤r#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷∆ˆB◊ñ˜WGV&S‚r∂W66TÖD‘¬Ü'WGFˆ‰∆&V¬í≤s¬ˆ'WGFˆ„‚∆á&Vc“&áGG3¢Ú˜wwrÁñ˜WGV&RÊ6ˆ“˜vF6É˜c“r∂ñB≤r"F&vWC“%ˆ&∆Ê≤"&V√“&Êˆ˜VÊW"Ê˜&VfW'&W"#‰˜V‚ˆ‚ñ˜UGV&S¬ˆ„¬ˆFóc‚s∞ß–¶gVÊ7Fñˆ‚&ñÊEvó&VEñ˜UGV&RÜ∆ˆr«∑∆îˆ‰6∆ñ6≥÷f«6R∆WF˜∆ï&ˆfñ∆T◊W6ñ3÷f«6W”◊∑“ó∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷∆ˆB◊ñ˜WGV&U“ríÊf˜$V6ÇÜ'WGFˆ„”Á∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢6ˆÁ7BÜ˜7C÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊vó&VB◊ñ˜WGV&U“rí∆ñC÷Ü˜7CÚÊFF6WBÁvó&VEñ˜WGV&S∞¢ñbÇıÂ¥’¶◊£”ïÚ’◊≥“BÚÁFW7BÜñG«¬rríó&WGW&„∞¢6ˆÁ7Bg&÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñg&÷Rrì∞¢6ˆÁ7B˜FñˆÁ3÷ÊWrU$≈6V&6Ö&◊2Çì∞¢ñbá∆îˆ‰6∆ñ6≤ó∂˜FñˆÁ2Á6WBÇvWF˜∆ír¬srì∂˜FñˆÁ2Á6WBÇw∆ó6ñÊ∆ñÊRr¬srì∑–¢ñbÇvó&VDVFñÙVÊ&∆VBÇíñ˜FñˆÁ2Á6WBÇv◊WFRr¬srì∞¢g&÷RÁ7&3“váGG3¢Ú˜wwrÁñ˜WGV&R÷Êˆ6ˆˆ∂ñRÊ6ˆ“ˆV÷&VBÚr∂ñB≤Ü˜FñˆÁ2Á6ó¶SÚsÚr∂˜FñˆÁ2ÁFı7G&ñÊrÇì¢rrì∞¢g&÷RÊFF6WBÁvó&VEñ˜WGV&TñC÷ñC∞¢g&÷RÁFóF∆S“uñ˜UGV&RfñFVÚs∂g&÷RÊ∆∆˜s“á∆îˆ‰6∆ñ6≥ÚvWF˜∆ì≤s¢rrí≤vVÊ7'óFVB÷÷VFñ≤ñ7GW&R÷ñ‚◊ñ7GW&S≤gV∆«67&VV‚s∞¢g&÷RÊ∆∆˜tgV∆«67&VV„◊G'VS∂g&÷RÁ&VfW'&W%ˆ∆ñ7ì“w7G&ñ7B÷˜&ñvñ‚◊vÜV‚÷7&˜72÷˜&ñvñ‚s∞¢g&÷RÁ7Gñ∆RÊ775FWáC“wvñGFÉ£S∂÷ñ‚◊vñGFÉ£#É∂÷ñ‚÷ÜVñváC£#É∂7V7B◊&FñÛ£bÛì∂&˜&FW#£≤s∞¢'WGFˆ‚Á&W∆6UvóFÇÜg&÷Rì∞¢”∞¢ñbÜWF˜∆ï&ˆfñ∆T◊W6ñ2bgvó&VDVFñÙVÊ&∆VBÇíbf'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊&ˆfñ∆R÷◊W6ñ5“ríñ'WGFˆ‚ÊˆÊ6∆ñ6≤Çì∞¢“ì∞ß–¶6ˆÁ7Btï$TEıîıUET$Uı%EïÙîÂdïDS“utï$TBvF6Ç'GíñÁfóFFñˆ‚s∞¶6ˆÁ7Btï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDS“utï$TB6Ü&VB'&˜w6W"ñÁfóFFñˆ‚s∞¶6ˆÁ7Btï$TEıtD4Öı5ÙîƒU%ı$TdïÉ“uµtï$TBvF6Ç'Gí7ˆñ∆W%“s∞¶gVÊ7Fñˆ‚vó&VEvF6Ö7ˆñ∆W$&ˆGíÜ&ˆGíó∑&WGW&‚GóVˆb&ˆGì””“w7G&ñÊrrbf&ˆGíÁ7F'G5vóFÇÖtï$TEıtD4Öı5ÙîƒU%ı$TdïÇìˆ&ˆGíÁ6∆ñ6RÖtï$TEıtD4Öı5ÙîƒU%ı$TdïÇÊ∆VÊwFÇì¶ÁV∆√∑–¶6ˆÁ7B6ÜD'V&&∆U7Gñ∆W3’∞¢∑6∑S¢v&ÊÊ÷6ÜB÷'V&&∆Rr∆ñC¢v#ìCfsR÷c63”Cv3r÷V3r”ÜFSFSvcÉÜV3Br∆f÷ñ«ì¢v&ÊÊw“¿¢∑6∑S¢v˜&ÊvR÷6B÷6ÜB÷'V&&∆Rr∆ñC¢sVF6FF2÷&6FR”CÉCÇ”ìc#”SFcFVCcfbr∆f÷ñ«ì¢v˜&ÊvR÷6Bw“¿¢∑6∑S¢wFˆñ∆WB◊W"÷6ÜB÷'V&&∆Rr∆ñC¢scv6##V3"”cVB”Ff6÷#6VR”&3Sì#sf6SBr∆f÷ñ«ì¢wFˆñ∆WB◊W"w“¿¢∑6∑S¢vw&VV‚÷ñwVÊ÷6ÜB÷'V&&∆Rr∆ñC¢vCSìS&r”CCb”CFCr÷6F2÷3ÉS66##sV"r∆f÷ñ«ì¢vw&VV‚÷ñwVÊw“¿¢∑6∑S¢wñÊ≤◊ñr÷6ÜB÷'V&&∆Rr∆ñC¢sC6##Éb”cc&b”FVf"”Ücf”FSìCv#ñ3F2r∆f÷ñ«ì¢wñÊ≤◊ñrw“¿¢∑6∑S¢vf«Vfgí÷Fˆr÷6ÜB÷'V&&∆Rr∆ñC¢v3ÉC#sÜF"”FVb”Cì6B÷ìb”Ü6SìCÉCsCfRr∆f÷ñ«ì¢vf«Vfgí÷Fˆrw“¿¢∑6∑S¢wvó&VB◊7Ffb÷∆ófWvó&R÷6ÜB÷'V&&∆Rr∆ñC¢sÜfCc#SR”ÉÇ”Fcìí”ìfFb”&SÉÉvFFc#Rr∆f÷ñ«ì¢wvó&VB◊7Ffb÷∆ófWvó&Rw“¿¢∑6∑S¢wvó&VB◊7Ffb÷Ê&6áí÷6ÜB÷'V&&∆Rr∆ñC¢sÜfCc#SR”ÉÇ”Fcìí”ìfFb”&SÉÉvFFcRr∆f÷ñ«ì¢wvó&VB◊7Ffb÷Ê&6áíw“¿¢∑6∑S¢wvó&VB◊7Ffb÷6ÜB÷'V&&∆Rr∆ñC¢sÜfCc#SR”ÉÇ”Fcìí”ìfFb”&SÉÉvFFcRr∆f÷ñ«ì¢wvó&VB◊7Ffbw“¿¢∑6∑S¢wFV6Ç÷f˜Ç÷6ÜB÷'V&&∆Rr∆ñC¢v##S#s"”SVB”C#B÷CR”É#Sf3c&2r∆f÷ñ«ì¢wFV6Ç÷f˜Çw“¿¢∑6∑S¢vV∆V7G&ñ2÷W&÷6ÜB÷'V&&∆Rr∆ñC¢vSf3v#Éc”ì62”C#CR÷SñB”FFf#3ì##svbr∆f÷ñ«ì¢vV∆V7G&ñ2÷W&w“¿¢∑6∑S¢v&ˆÊWñ&B÷6ÜB÷'V&&∆Rr∆ñC¢s#svc6b”f&cb”CsìÇ÷&S”CC&cSvFScC6Br∆f÷ñ«ì¢v&ˆÊWñ&Bw“¿¢∑6∑S¢v&∆6≤◊6W'VÁB÷6ÜB÷'V&&∆Rr∆ñC¢vC6ccC÷#ìs”Csñb”ñb÷S&#ñcvC66Br∆f÷ñ«ì¢v&∆6≤◊6W'VÁBw“¿¢∑6∑S¢wvFW&÷V∆ˆ‚÷6ÜB÷'V&&∆Rr∆ñC¢vfcÜcñ#F÷cVb”Cìcb”ÉSr”ìsÜF36&"r∆f÷ñ«ì¢wvFW&÷V∆ˆ‚w“¿¢∑6∑S¢vÊVˆ‚◊7∆GFW"÷6ÜB÷'V&&∆Rr∆ñC¢vSÜcvC3b”c3ñ"”FCs÷#b÷3sf33&F&ír∆f÷ñ«ì¢vÊVˆ‚◊7∆GFW"w“¿¢∑6∑S¢v7&ñ◊6ˆ‚÷&∆ˆˆ“÷6ÜB÷'V&&∆Rr∆ñC¢vCñ#v3b”C6”FSÉí”ÜfS2”cÜ6#ìFSñ#Cr∆f÷ñ«ì¢v7&ñ◊6ˆ‚÷&∆ˆˆ“w“¿¢∑6∑S¢vÊVˆ‚◊VÊ≤÷6ÜB÷'V&&∆Rr∆ñC¢scÉñSSÉ÷Sv&B”Ff2”ÉÉ&R”S3scÉscC32r∆f÷ñ«ì¢vÊVˆ‚◊VÊ≤w“¿¢∑6∑S¢w&VB◊FV6Ç÷6ÜB÷'V&&∆Rr∆ñC¢vF&C#3b”É6VR”CñSÇ”ÉCí”3ÉC3#6VRr∆f÷ñ«ì¢w&VB◊FV6Çw“¿¢∑6∑S¢v6óG'W2÷6ÜB÷'V&&∆Rr∆ñC¢sV#Ü6#f÷363”FCÜB”ÉVfB”FVCCfcfF#rr∆f÷ñ«ì¢v6óG'W2w“¿¢∑6∑S¢vV÷Ú÷∂óGGí÷6ÜB÷'V&&∆Rr∆ñC¢sVìFÉB÷f#fb”CÜcr÷3Sí”ì3v#6É3r∆f÷ñ«ì¢vV÷Ú÷∂óGGíw“¿¢∑6∑S¢vv∆óF6ÜVB÷6ÜB÷'V&&∆Rr∆ñC¢v6FFf2”ÉvB”CVR”Év&"÷#S#3#ñC&br∆f÷ñ«ì¢vv∆óF6ÜVBw“¿¢∑6∑S¢wFÜ˜&‚÷v&FV‚÷6ÜB÷'V&&∆Rr∆ñC¢sìvCSc3”cCÉr”F3Sb”ìSB”SVfs2r∆f÷ñ«ì¢wFÜ˜&‚÷v&FV‚w–•”∞¶gVÊ7Fñˆ‚6ÜEfó6ñ&∆T&ˆGíÜ÷W76vRó∞¢6ˆÁ7B&ˆGì’7G&ñÊrÜ÷W76vRÊ&ˆGó«¬rrì∞¢&WGW&‚Ü÷W76vRÊó5˜FW7Eˆ&˜C””◊G'VW«∆÷W76vRÁ&ˆfñ∆W3ÚÊó5˜FW7Eˆ&˜C””◊G'VRìˆ&ˆGíÁ&W∆6RÇıÂ≈¥í&˜E≈’«2¢ˆí¬rrì¶&ˆGì∞ß–¶gVÊ7Fñˆ‚6ÜE7Fñ6∂W$÷&∑WÜ÷W76vRó∞¢6ˆÁ7B&ˆGì÷6ÜEfó6ñ&∆T&ˆGíÜ÷W76vRì∞¢6ˆÁ7B7ˆñ∆W#◊vó&VEvF6Ö7ˆñ∆W$&ˆGíÜ&ˆGíì∞¢ñbá7ˆñ∆W"”÷ÁV∆¬ó∞¢6ˆÁ7Bf÷ñ«ì÷6ÜD'V&&∆U7Gñ∆W2ÊfñÊBá7Gñ∆S”Á7Gñ∆RÊñC””÷÷W76vRÊ6ÜD'V&&∆TóFV‘ñBìÚÊf÷ñ«ì∞¢6ˆÁ7B÷&∑W“s∆FWFñ«2FF◊vF6Ç÷6ÜB◊7ˆñ∆W#„«7V÷÷'ìÂvF6Ç'Gí7ˆñ∆W"+rFFÚ&WfV√¬˜7V÷÷'ì„«7Gñ∆S“'vÜóFR◊76Sß&R◊w&∂˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∂W66TÖD‘¬á7ˆñ∆W"í≤s¬˜„¬ˆFWFñ«3‚s∞¢&WGW&‚f÷ñ«ìÚs∆Fób6∆73“'&ˆfñ∆R÷6ÜB◊FWáBr∂f÷ñ«í≤r÷6ÜB◊FWáB#‚r∂÷&∑W≤s¬ˆFóc‚s¶÷&∑W∞¢–¢ñbÜ&ˆGì””’tï$TEıîıUET$Uı%EïÙîÂdïDRó∞¢&WGW&‚s«ÂvF6ÇFˆvWFÜW"ñ‚FÜó26ÜC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vó&VB÷¶ˆñ‚◊vF6É“'ñ˜WGV&R#‰¶ˆñ‚vF6Ç'Gì¬ˆ'WGFˆ„‚s∞¢–¢ñbÜ&ˆGì””’tï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDW«∆&ˆGì””“ttï$TB6Ü&VB'&˜w6W"ó2˜V‚ñ‚FÜó26ÜB‚˜V‚vF6Ç'Gí(i"áóW&&V“(i"¶ˆñ‚6Ü&VB'&˜w6W"‚ró∞¢&WGW&‚s«Â6Ü&VBáóW&&V“6W76ñˆ‚ñ‚FÜó26ÜC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊vó&VB÷¶ˆñ‚◊vF6É“&áóW&&V“#‰¶ˆñ‚vF6Ç'Gì¬ˆ'WGFˆ„‚s∞¢–¢6ˆÁ7B÷F6É“ıÂ≈µtï$TB7Fñ6∂W#¢Ö∂◊¢’“≤ï≈“BÚÊWÜV2Ü&ˆGíì∞¢6ˆÁ7B7Fñ6∂W#÷÷F6Çbdˆ&¶V7BÊÜ4˜v‚Ötï$TEÙ4ÑEı5Dî4¥U%2∆÷F6Ö≥“íbetï$TEÙ4ÑEı5Dî4¥U%5∂÷F6Ö≥’”∞¢ñbÇ7Fñ6∂W"ó∞¢6ˆÁ7BFWáC÷VFóF&∆UFWáD÷&∑WÜ&ˆGì””÷÷W76vRÊ&ˆGìˆ÷W76vSß≤‚‚Ê÷W76vR∆&ˆGó“ì∞¢6ˆÁ7Bf÷ñ«ì÷6ÜD'V&&∆U7Gñ∆W2ÊfñÊBá7Gñ∆S”Á7Gñ∆RÊñC””÷÷W76vRÊ6ÜD'V&&∆TóFV‘ñBìÚÊf÷ñ«ì∞¢6ˆÁ7B'V&&∆S÷f÷ñ«ìÚs∆Fób6∆73“'&ˆfñ∆R÷6ÜB◊FWáBr∂f÷ñ«í≤r÷6ÜB◊FWáB#‚r∑FWáB≤s¬ˆFóc‚sßFWáC∞¢&WGW&‚'V&&∆R∑vó&VEñ˜UGV&T÷&∑WÜ÷W76vRì∞¢–¢6ˆÁ7B∂v«óÇ∆∆&V≈”◊7Fñ6∂W#∞¢&WGW&‚s«&ˆ∆S“&ñ÷r"&ñ÷∆&V√“"r∂∆&V¬≤r7Fñ6∂W""7Gñ∆S“&fˆÁB◊6ó¶S£7&V”∂∆ñÊR÷ÜVñváC£„#∂÷&vñ„¢„#W&V“#‚r∂v«óÇ≤s¬˜‚s∞ß–†¶gVÊ7Fñˆ‚6ÜE7Fñ6∂W%ñ6∂W$÷&∑WÇó∞¢&WGW&‚s∆FWFñ«2ñC“&6ÜE7Fñ6∂W%ñ6∂W"#„«7V÷÷'ìÂ7Fñ6∂W'3¬˜7V÷÷'ì„∆Fób&ñ÷∆&V√“%6VÊB7Fñ6∂W"#‚r∞¢ˆ&¶V7BÊVÁG&ñW2Ötï$TEÙ4ÑEı5Dî4¥U%2íÊ÷ÇÖ∂ñB≈∂v«óÇ∆∆&V≈’“ì”‡¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊6VÊB◊7Fñ6∂W#“"r∂ñB≤r"&ñ÷∆&V√“%6VÊBr∂∆&V¬≤r7Fñ6∂W"#‚r∂v«óÇ≤s¬ˆ'WGFˆ„‚p¢íÊ¶ˆñ‚Çrrí≤s¬ˆFóc„∆Fóc„∆∆&V¬6∆73“&fñV∆B#‰FB7W7Fˆ“7Fñ6∂W#∆ñÁWBGóS“&fñ∆R"FF◊7Fñ6∂W"◊W∆ˆB66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√„«6∆73“&ÜñÁB#‰•r¬‰r¬vV%¬˜"tîbWFÚ"‘"„¬˜„«&ˆ∆S“'7FGW2"FF◊7Fñ6∂W"◊7FGW3„¬˜„∆FóbFF÷7W7Fˆ“◊7Fñ6∂W'27Gñ∆S“&Fó7∆ì¶f∆WÉ∂v£áÉ∂f∆WÇ◊w&ßw&#„¬ˆFóc„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊7Fñ6∂W"÷÷˜&RÜñFFV„‰∆ˆB÷˜&S¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFWFñ«3‚s∞ß–†¶gVÊ7Fñˆ‚&ñÊD6ÜE7Fñ6∂W%ñ6∂W"Üf˜&“ó∞¢6ˆÁ7Bñ6∂W#“BÇv6ÜE7Fñ6∂W%ñ6∂W"rì∞¢6ˆÁ7B7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7BñÁWC“BÇv÷W76vT&ˆGírì∞¢ñbáñ6∂W"ñ&ñÊD7W7Fˆ‘6ÜE7Fñ6∂W'2áñ6∂W"«7V&÷óB∆ñÁWBì∞¢ñ6∂W#ÚÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊6VÊB◊7Fñ6∂W%“ríÊf˜$V6ÇÜ'WGFˆ„”Ê'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢6ˆÁ7BñC÷'WGFˆ‚ÊFF6WBÁ6VÊE7Fñ6∂W#∞¢ñbÇˆ&¶V7BÊÜ4˜v‚Ötï$TEÙ4ÑEı5Dî4¥U%2∆ñBó«¬'WGFˆ‚Êó46ˆÊÊV7FVG«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbÜvóB6VÊD6ÜD&ˆGíÇuµtï$TB7Fñ6∂W#¢r∂ñB≤u“r«7V&÷óBíó∞¢ñ6∂W"Ê˜V„÷f«6S∞¢6ˆÁ7BGF6Ü÷VÁG3◊ñ6∂W"Ê6∆˜6W7BÇrÊ6ÜB÷GF6Ü÷VÁG2rì∂ñbÜGF6Ü÷VÁG2ñGF6Ü÷VÁG2Ê˜V„÷f«6S∞¢ñbÜñÁWBÊó46ˆÊÊV7FVBññÁWBÊfˆ7W2Çì∞¢–¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“íì∞ß–†¶6ˆÁ7B5U5DÙ’ı5Dî4¥U%Ùƒî‘ïC”"£#B£#C∞¶gVÊ7Fñˆ‚&ñÊD7W7Fˆ‘6ÜE7Fñ6∂W'2áñ6∂W"«7V&÷óB∆ñÁWBó∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñB«Fá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7B7W'&VÁC“Çì”Áñ6∂W"Êó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””◊W6W"bg7FFRÊ7FófUFá&VC””◊Fá&VC∞¢6ˆÁ7B∆ñ'&'ì◊6"Á7F˜&vRÊg&ˆ“Çv6ÜB◊7Fñ6∂W'2rì∞¢6ˆÁ7BW∆ˆC◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"◊W∆ˆE“rì∞¢6ˆÁ7B7FGW3◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"◊7FGW5“rì∞¢6ˆÁ7B∆ó7C◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF÷7W7Fˆ“◊7Fñ6∂W'5“rì∞¢6ˆÁ7B÷˜&S◊ñ6∂W"ÁVW'ï6V∆V7F˜"Çu∂FF◊7Fñ6∂W"÷÷˜&U“rì∞¢6ˆÁ7BVÊFñÊs÷ÊWr÷Çì∞¢∆WB'W7ì÷f«6R∆ˆfg6WC”∆∆ˆFVC÷f«6S∞†¢7ñÊ2gVÊ7Fñˆ‚∆ˆBá&W6WC÷f«6Ró∞¢ñbÇ7W'&VÁBÇó«∆'W7íó&WGW&„∞¢'W7ì◊G'VS∞¢W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC◊G'VS∞¢ñbá&W6WBó∂ˆfg6WC”∂∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∑–¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊr7W7Fˆ“7Fñ6∂W'>(
bs∞¢G'ó∞¢6ˆÁ7B∆ñ÷óC”#C∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB∆ñ'&'íÊ∆ó7BáW6W"«∂∆ñ÷óB∆ˆfg6WB«6˜'D'ìß∂6ˆ«V÷„¢v7&VFVEˆBr∆˜&FW#¢vFW62w◊“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BFá3÷FFÊfñ«FW"ÜóFV””ÊóFV“ÊñBíÊ÷ÜóFV””ÁW6W"≤rÚr∂óFV“ÊÊ÷Rì∞¢6ˆÁ7B&WfñWw3◊Fá2Ê∆VÊwFÉˆvóB∆ñ'&'íÊ7&VFU6ñvÊVEW&«2áFá2√3cìß∂FF•µ◊”∞¢ñbá&WfñWw2ÊW'&˜"óFá&˜r&WfñWw2ÊW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢f˜"Ü6ˆÁ7B&WfñWrˆb&WfñWw2ÊFF«≈µ“ó∞¢ñbÇ&WfñWrÁ6ñvÊVEW&¬ñ6ˆÁFñÁVS∞¢6ˆÁ7BóFV”÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∞¢óFV“ÊñÊÊW$ÖD‘√“s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"&ñ÷∆&V√“%6VÊB7W7Fˆ“7Fñ6∂W"#„∆ñ÷r«C“""vñGFÉ“#CÇ"ÜVñváC“#CÇ"7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∂ˆ&¶V7B÷fóC¶6ˆÁFñ‚"∆ˆFñÊs“&∆ßí#„¬ˆ'WGFˆ„‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"&ñ÷∆&V√“%&V÷˜fR7W7Fˆ“7Fñ6∂W"#Ï9s¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B∑6VÊB«&V÷˜fU”÷óFV“ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚rì∞¢6VÊBÁVW'ï6V∆V7F˜"Çvñ÷rríÁ7&3◊&WfñWrÁ6ñvÊVEW&√∞¢6VÊBÊˆÊ6∆ñ6≥“Çì”Á6VÊE7Fñ6∂W"á&WfñWrÁFÇ«6VÊB«&V÷˜fRì∞¢&V÷˜fRÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÜ'W7ó«¬7W'&VÁBÇó«¬vóBvó&VDFñ∆ˆrÇu&V÷˜fRFÜó27Fñ6∂W"g&ˆ“ñ˜W"ñ6∂W#Úró«¬7W'&VÁBÇíó&WGW&„∞¢&V÷˜fRÊFó6&∆VC◊6VÊBÊFó6&∆VC◊G'VS∞¢6ˆÁ7B∂W'&˜'”÷vóB∆ñ'&'íÁ&V÷˜fRÖ∑&WfñWrÁFÖ“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&V÷˜fRÊFó6&∆VC◊6VÊBÊFó6&∆VC÷f«6S∑&WGW&„∑–¢VÊFñÊrÊFV∆WFRá&WfñWrÁFÇì∞¢vóB∆ˆBáG'VRì∞¢”∞¢∆ó7BÊVÊBÜóFV“ì∞¢–¢ˆfg6WB≥÷FFÊ∆VÊwFÉ∞¢∆ˆFVC◊G'VS∞¢÷˜&RÊÜñFFV„÷FFÊ∆VÊwFÉ∆∆ñ÷óC∞¢÷˜&RÁFWáD6ˆÁFVÁC“t∆ˆB÷˜&Rs∞¢7FGW2ÁFWáD6ˆÁFVÁC÷∆ó7BÊ6Üñ∆DV∆V÷VÁD6˜VÁCÚrs¢tÊÚ7W7Fˆ“7Fñ6∂W'2ñWB‚s∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∂÷˜&RÊÜñFFV„÷f«6S∂÷˜&RÁFWáD6ˆÁFVÁC“u&WG'ís∑◊–¢fñÊ∆«ó∂'W7ì÷f«6S∑W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC÷f«6S∑–¢–†¢7ñÊ2gVÊ7Fñˆ‚6VÊE7Fñ6∂W"áFÇ«6VÊB«&V÷˜fRó∞¢ñbÇ7W'&VÁBÇó««7V&÷óBÊFó6&∆VG««6VÊBÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢7V&÷óBÊFó6&∆VC◊6VÊBÊFó6&∆VC◊&V÷˜fRÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊr7Fñ6∂W.(
bs∞¢G'ó∞¢∆WBGF6Ü÷VÁC◊VÊFñÊrÊvWBáFÇì∞¢ñbÇGF6Ü÷VÁBó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB∆ñ'&'íÊF˜vÊ∆ˆBáFÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BWáC◊FÇÁ7∆óBÇr‚ríÁ˜Çì∞¢GF6Ü÷VÁC◊Fá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∞¢6ˆÁ7B6ˆÁFVÁEGóS‘ˆ&¶V7BÊ∂Wó2Ñ4ÑEÙî‘tUıEïU2íÊfñÊBáGóS”‰4ÑEÙî‘tUıEïU5∑GóU”””÷WáBì∞¢6ˆÁ7B&W7V«C÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÁW∆ˆBÜGF6Ü÷VÁB∆FF«∂6ˆÁFVÁEGóW“ì∞¢ñbá&W7V«BÊW'&˜"óFá&˜r&W7V«BÊW'&˜#∞¢VÊFñÊrÁ6WBáFÇ∆GF6Ü÷VÁBì∞¢–¢ñbÇ7W'&VÁBÇó«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ïˆ6ÜE˜7Fñ6∂W"r«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶GF6Ü÷VÁG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜR7Fñ6∂W"v26VÁB‚rì∞¢VÊFñÊrÊFV∆WFRáFÇì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢ñ6∂W"Ê˜V„÷f«6S∞¢6ˆÁ7BGF6Ü÷VÁG3◊ñ6∂W"Ê6∆˜6W7BÇrÊ6ÜB÷GF6Ü÷VÁG2rì∂ñbÜGF6Ü÷VÁG2ñGF6Ü÷VÁG2Ê˜V„÷f«6S∞¢ñÁWBÊfˆ7W2Çì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∑7V&÷óBÊFó6&∆VC◊6VÊBÊFó6&∆VC◊&V÷˜fRÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢–†¢W∆ˆBÊˆÊ6ÜÊvS÷7ñÊ2Çì”Á∞¢6ˆÁ7Bfñ∆S◊W∆ˆBÊfñ∆W5≥”∞¢W∆ˆBÁf«VS“rs∞¢ñbÇfñ∆W«¬7W'&VÁBÇó«∆'W7íó&WGW&„∞¢6ˆÁ7BWáC‘4ÑEÙî‘tUıEïU5∂fñ∆RÁGóU”∞¢ñbÇWáG«¬fñ∆RÁ6ó¶W«∆fñ∆RÁ6ó¶S‰5U5DÙ’ı5Dî4¥U%Ùƒî‘ïBó∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R•r¬‰r¬vV%¬˜"tîbWFÚ"‘"‚s∞¢&WGW&„∞¢–¢'W7ì◊G'VS∞¢W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊr7Fñ6∂W.(
bs∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB∆ñ'&'íÁW∆ˆBáW6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáB∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WGW&„∑–¢fñÊ∆«ó∂'W7ì÷f«6S∑W∆ˆBÊFó6&∆VC÷÷˜&RÊFó6&∆VC÷f«6S∑–¢vóB∆ˆBáG'VRì∞¢”∞¢÷˜&RÊˆÊ6∆ñ6≥“Çì”ÁfˆñB∆ˆBÇì∞¢ñ6∂W"ÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”Á∂ñbáñ6∂W"Ê˜V‚bb∆ˆFVBófˆñB∆ˆBÇì∑“ì∞ß–†¶gVÊ7Fñˆ‚WFFUvó&VDßV◊∆FW7BÜ∆ˆs“BÇv6ÜD∆ˆrríó∞¢ñbÇ∆ˆw«¬∆ˆrÊó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7B'WGFˆ„“BÇwvó&VDßV◊∆FW7Brì∂ñbÇ'WGFˆ‚ó&WGW&„∞¢6ˆÁ7Bvì÷∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC„”É∞¢ñbÇvíbf∆ˆrÊFF6WBÁvó&VDÊWt÷W76vRó∞¢FV∆WFR∆ˆrÊFF6WBÁvó&VDÊWt÷W76vS∞¢∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊vó&VB÷ÊWr÷FófñFW%“rìÚÁ&V÷˜fRÇì∞¢∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢–¢'WGFˆ‚ÊÜñFFV„“vì∞¢6ˆÁ7Bfó'7C÷∆ˆrÊFF6WBÁvó&VDÊWt÷W76vS∞¢6ˆÁ7B6˜VÁC÷fó'7C˜7FFRÊ÷W76vW2Êfñ«FW"Ü÷W76vS”‰ÁV÷&W"Ü÷W76vRÊñBì„‘ÁV÷&W"Üfó'7Bíbb÷W76vTó4÷ñÊRÜ÷W76vRííÊ∆VÊwFÉ£∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC÷6˜VÁCÚ~(i2r∂6˜VÁB≤rÊWrr≤Ü6˜VÁC”””Úv÷W76vRs¢v÷W76vW2rì¢~(i2ßV◊FÚ∆FW7Bs∞¢'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆6˜VÁCˆ'WGFˆ‚ÁFWáD6ˆÁFVÁB≤r¬ßV◊FÚ∆FW7Bs¢tßV◊FÚ∆FW7B÷W76vRrì∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VDßV◊∆FW7BÜ∆ˆró∞¢ñbÇ∆ˆró&WGW&„∞¢6ˆÁ7B'WGFˆ„“BÇwvó&VDßV◊∆FW7Brì∂ñbÇ'WGFˆ‚ó&WGW&„∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∑WFFUvó&VDßV◊∆FW7BÜ∆ˆrì∂∆ˆrÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∑”∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r¬Çì”ÁWFFUvó&VDßV◊∆FW7BÜ∆ˆrí«∑76ófSßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv∆ˆBr¬Çì”ÁWFFUvó&VDßV◊∆FW7BÜ∆ˆrí«G'VRì∞¢ñbáGóVˆb&W6ó¶Tˆ'6W'fW"”“wVÊFVfñÊVBró∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr&W6ó¶Tˆ'6W'fW"ÇÇì”Á∂ñbÇ∆ˆrÊó46ˆÊÊV7FVBó∂ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∑&WGW&„∑◊WFFUvó&VDßV◊∆FW7BÜ∆ˆrì∑“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÜ∆ˆrì∞¢–¢WFFUvó&VDßV◊∆FW7BÜ∆ˆrì∞ß–¶gVÊ7Fñˆ‚&VÊFW%Fá&VD÷W76vW2Ü÷ˆFRó∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢ñbÇ∆ˆró&WGW&„∞¢6ˆÁ7Bˆ∆DÜVñváC÷∆ˆrÁ67&ˆ∆ƒÜVñváB∆ˆ∆EF˜÷∆ˆrÁ67&ˆ∆≈F˜∞¢6ˆÁ7BD&˜GFˆ”÷ˆ∆DÜVñváB÷ˆ∆EF˜÷∆ˆrÊ6∆ñVÁDÜVñváC√É∞¢6ˆÁ7B&˜VÊG3÷∆ˆrÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B&VFñÊtÊ6Ü˜#“D&˜GFˆ”ı≤‚‚Ê∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷÷W76vR÷ñE“rï“ÊfñÊBÜÊˆFS”ÊÊˆFRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÊ&˜GFˆ”Ê&˜VÊG2ÁF˜ì¶ÁV∆√∞¢6ˆÁ7B&VFñÊtñC◊&VFñÊtÊ6Ü˜#ÚÊFF6WBÊ6ÜD÷W76vTñC∞¢6ˆÁ7B&VFñÊtˆfg6WC◊&VFñÊtÊ6Ü˜#˜&VFñÊtÊ6Ü˜"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷&˜VÊG2ÁF˜£∞†¢6ˆÁ7B&V7FñˆÁ4VÊ&∆VC÷÷W76vU&V7FñˆÁ4VÊ&∆VBÇì∞¢6ˆÁ7B∆ññÊs÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬ÇvVFñı∂FF◊fˆñ6R÷÷W76vU“rí∆VFñÛ”Â∂VFñÚÊFF6WBÁfˆñ6T÷W76vR∆VFñı“íì∞¢6ˆÁ7Bñ÷vW3÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“rí∆ÊˆFS”Â∂ÊˆFRÊFF6WBÊ6ÜDñ÷vR∆ÊˆFU“íì∞¢6ˆÁ7Bñ˜WGV&U∆ñW'3÷ÊWr÷Ñ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vó&VB◊ñ˜WGV&U“ñg&÷Rrí∆g&÷S”Â∂g&÷RÊ6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“ríÊFF6WBÊ6ÜD÷W76vTñB∆g&÷U“íì∞¢6ˆÁ7B&WfV∆VE7ˆñ∆W'3÷ÊWr6WBÑ'&íÊg&ˆ“Ü∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç÷6ÜB◊7ˆñ∆W%’∂˜VÂ“rí∆ÊˆFS”ÊÊˆFRÊ6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“rìÚÊFF6WBÊ6ÜD÷W76vTñBíì∞¢6ˆÁ7B÷W76vW4'îñC÷ÊWr÷á7FFRÊ÷W76vW2Ê÷Ü÷W76vS”Âµ7G&ñÊrÜ÷W76vRÊñBí∆÷W76vU“íì∞¢∆ˆrÊñÊÊW$ÖD‘√◊7FFRÊ÷W76vW2Ê÷Ü÷W76vS”Á∞¢6ˆÁ7B˜v„÷÷W76vTó4÷ñÊRÜ÷W76vRì∞¢6ˆÁ7B6Â&V7C◊&V7FñˆÁ4VÊ&∆VBbb÷W76vRÁVÁ6VÁEˆC∞¢6ˆÁ7B7FñˆÁ3“÷W76vRÁVÁ6VÁEˆCÚrF&ñÊFWÉ“#"&ñ÷Ü7˜W“&Fñ∆ˆr"&ñ÷∆&V√“$Üˆ∆B˜"&W72VÁFW"f˜"÷W76vR7FñˆÁ2‚"FF÷÷W76vR÷7FñˆÁ3“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r"s¢rs∞¢6ˆÁ7B˜&ñvñÊ√÷÷W76vRÁ&W«ï˜FıˆñCÚÜ÷W76vW4'îñBÊvWBÖ7G&ñÊrÜ÷W76vRÁ&W«ï˜FıˆñBíó«∆÷W76vRÁ&W«íì¶ÁV∆√∞¢6ˆÁ7BV˜FS÷÷W76vRÁ&W«ï˜FıˆñBbb÷W76vRÁVÁ6VÁEˆC¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷ßV◊÷6ÜB◊&W«ì“"r∂W66TÖD‘¬Ü÷W76vRÁ&W«ï˜FıˆñBí≤r#‚r∂W66TÖD‘¬Ü6ÜE&W«î∆&V¬Ü˜&ñvñÊ¬íí≤s¬ˆ'WGFˆ„‚s¢rs∞¢6ˆÁ7BWFÜ˜$ñC÷÷W76vRÊWFÜ˜%ˆñG«∆÷W76vRÁW6W%ˆñG«∆÷W76vRÁ6VÊFW%ˆñC∞¢6ˆÁ7BWFÜ˜$Ê÷S÷W66TÖD‘¬Ü÷W76vRÊFó7∆ïˆÊ÷W«∆÷W76vRÁW6W&Ê÷W«¬t÷V÷&W"rì∞¢6ˆÁ7BWFÜ˜#÷WFÜ˜$ñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷÷W76vR÷WFÜ˜""FF÷6ÜB◊&ˆfñ∆S“"r∂W66TÖD‘¬ÜWFÜ˜$ñBí≤r#‚r∂WFÜ˜$Ê÷R≤s¬ˆ'WGFˆ„‚s¶WFÜ˜$Ê÷S∞¢6ˆÁ7BFófñFW#÷∆ˆrÊFF6WBÁvó&VDÊWt÷W76vS””’7G&ñÊrÜ÷W76vRÊñBìÚs∆FóbFF◊vó&VB÷ÊWr÷FófñFW"&ˆ∆S“'6W&F˜""&ñ÷∆&V√“$ÊWr÷W76vW2"7Gñ∆S“&f∆WÉ¶ÊˆÊS∂∆ñv‚◊6V∆cß7G&WF6É∑FWáB÷∆ñv„¶6VÁFW#∂&˜&FW"÷&∆ˆ6≤◊7F'C£Ç6ˆ∆ñBf"Ç“÷«r÷66VÁB«f"Ç“÷6ˆ÷◊VÊóGí÷66VÁB«f"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rííì∂6ˆ∆˜#ßf"Ç“÷«r÷66VÁB«f"Ç“÷6ˆ÷◊VÊóGí÷66VÁB«f"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rííì∑FFñÊs£gÉ∂fˆÁB◊6ó¶S£'É∂fˆÁB◊vVñváC£s#‰ÊWr÷W76vW3¬ˆFóc‚s¢rs∞¢6ˆÁ7BFFS÷ÊWrFFRÜ÷W76vRÊ7&VFVEˆBì∞¢6ˆÁ7BFñ÷W7F◊‘ÁV÷&W"Êó4fñÊóFRÜFFRÊvWEFñ÷RÇíìÚs«Fñ÷RFFWFñ÷S“"r∂FFRÁFÙï4ı7G&ñÊrÇí≤r"FóF∆S“"r∂W66TÖD‘¬ÜFFRÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤r#‚r∂W66TÖD‘¬ÜFFRÁFÙ∆ˆ6∆UFñ÷U7G&ñÊrÖµ“¬∂Ü˜W#¢vÁV÷W&ñ2r∆÷ñÁWFS¢s"÷FñvóBw“íí≤s¬˜Fñ÷S‚s¢rs∞¢6ˆÁ7BfF#÷6ˆ◊7D÷V÷&W$fF$÷&∑WÜ÷W76vRÊfF%˜W&¬∆WFÜ˜$ñB∆÷W76vRÊFó7∆ïˆÊ÷W«∆÷W76vRÁW6W&Ê÷Rì∞¢&WGW&‚FófñFW"≤s∆Fób6∆73“&6ÜB÷÷W76vR◊&˜rr≤Ü˜v„Úr6ÜB÷÷W76vR◊&˜r÷˜v‚s¢rrí≤r#‚r∂fF"∞¢s∆'Fñ6∆R6∆73“&÷W76vR÷'V&&∆Rr≤Ü˜v„Úr÷W76vR÷˜v‚s¢rrí≤r"FF÷6ÜB÷÷W76vR÷ñC“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r"r≤Ü7FñˆÁ7«¬rF&ñÊFWÉ“"”"rí≤s„∆Fób6∆73“&÷WF#‚r∂WFÜ˜"∂î&˜D&FvRÜ÷W76vRí∑Fñ÷W7F◊≤Ç÷W76vRÁVÁ6VÁEˆCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'vó&VB÷6ˆ◊7B÷÷W76vR÷÷VÁR"FF÷˜V‚÷÷W76vR÷˜FñˆÁ2&ñ÷Ü7˜W“&Fñ∆ˆr"&ñ÷∆&V√“$÷W76vR7FñˆÁ2"FóF∆S“$÷W76vR7FñˆÁ2#Ó(∫Û¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚r∑V˜FR∞¢Ü÷W76vRÁVÁ6VÁEˆCÚs«6∆73“&ÜñÁB÷W76vR◊VÁ6VÁB#‰÷W76vRVÁ6VÁC¬˜‚r¶÷W76vRÊñ÷vU˜FÉÚs∆Fób6∆73“&6ÜB÷ñ÷vR"FF÷6ÜB÷ñ÷vS“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬#‰∆ˆBr≤Ü÷W76vRÊ&ˆGì””“t7W7Fˆ“7Fñ6∂W"sÚw7Fñ6∂W"s¶6ÜDñ÷vT∆&V¬Ü÷W76vRÊñ÷vU˜FÇíí≤s¬ˆ'WGFˆ„„¬ˆFóc‚s¶÷W76vRÁfˆñ6U˜FÉÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊∆í◊fˆñ6S“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#Ó)kb∆ífˆñ6R6∆ó¬ˆ'WGFˆ„‚s¶6ÜE7Fñ6∂W$÷&∑WÜ÷W76vRíí∞¢Ü6Â&V7CÚs«7‚6∆73“'vó&VB÷6ˆ◊7B◊&V7FñˆÁ2"FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG3“"r∂W66TÖD‘¬Ü÷W76vRÊñBí≤r#‚r∑&V7Fñˆ‰6˜VÁD÷&∑WÜ÷W76vRÊñBí≤s¬˜7„‚s¢rrí≤s¬ˆ'Fñ6∆S„¬ˆFóc‚s∞¢“íÊ¶ˆñ‚Çrró«¬s∆Fób6∆73“&V◊Gí6ÜB÷V◊Gí#‰ÊÚ÷W76vW2ñWB‚6íÜV∆∆ÚFÚ7F'BFÜR6ˆÁfW'6Fñˆ‚„¬ˆFóc‚s∞¢f˜"Ü6ˆÁ7B∂ñB∆VFñı“ˆb∆ññÊró∞¢6ˆÁ7B'WGFˆ„÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊∆í◊fˆñ6S“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbÜ'WGFˆ‚ñ'WGFˆ‚Á&W∆6UvóFÇÜVFñÚì∞¢V«6R&V∆V6Ufˆñ6U∆ñW"ÜVFñÚì∞¢–¢f˜"Ü6ˆÁ7B∂ñB∆ÊˆFU“ˆbñ÷vW2ó∞¢6ˆÁ7B∆6VÜˆ∆FW#÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷ñ÷vS“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbá∆6VÜˆ∆FW"ó∆6VÜˆ∆FW"Á&W∆6UvóFÇÜÊˆFRì∞¢V«6R&V∆V6T6ÜDñ÷vRÜÊˆFRì∞¢–¢ñbávó&VDˆ∆FW$÷W76vW2ÁFá&VC””◊7FFRÊ7FófUFá&VBbgvó&VDˆ∆FW$÷W76vW2Ê÷˜&Ró∞¢6ˆÁ7Bˆ∆FW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂ˆ∆FW"ÁGóS“v'WGFˆ‚s∂ˆ∆FW"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂ˆ∆FW"ÊñC“wvó&VDˆ∆FW$÷W76vW4'WGFˆ‚s∂ˆ∆FW"ÁFWáD6ˆÁFVÁC“t∆ˆBˆ∆FW"÷W76vW2s∂ˆ∆FW"ÊFó6&∆VC◊vó&VDˆ∆FW$÷W76vW2Ê'W7ì∂ˆ∆FW"ÊˆÊ6∆ñ6≥÷∆ˆEvó&VDˆ∆FW$÷W76vW3∂∆ˆrÁ&WVÊBÜˆ∆FW"ì∞¢–¢f˜"Ü6ˆÁ7B∂ñB∆g&÷U“ˆbñ˜WGV&U∆ñW'2ó∞¢6ˆÁ7B'WGFˆ„÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66RÜñBí≤r%“∂FF÷∆ˆB◊ñ˜WGV&U“rì∞¢ñbÜ'WGFˆ‚bfg&÷RÊFF6WBÁvó&VEñ˜WGV&TñC””÷'WGFˆ‚Ê6∆˜6W7BÇu∂FF◊vó&VB◊ñ˜WGV&U“ríÊFF6WBÁvó&VEñ˜WGV&Rñ'WGFˆ‚Á&W∆6UvóFÇÜg&÷Rì∞¢–¢f˜"Ü6ˆÁ7BÊˆFRˆb∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF◊vF6Ç÷6ÜB◊7ˆñ∆W%“ríññbá&WfV∆VE7ˆñ∆W'2ÊÜ2ÜÊˆFRÊ6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“rìÚÊFF6WBÊ6ÜD÷W76vTñBíñÊˆFRÊ˜V„◊G'VS∞¢&ñÊD6ÜE&ˆfñ∆W2Ü∆ˆrì∞¢&ñÊEvó&VEñ˜UGV&RÜ∆ˆrì∞¢ñbÜ÷ˆFS””“w&WVÊBrñ∆ˆrÁ67&ˆ∆≈F˜÷ˆ∆EF˜∂∆ˆrÁ67&ˆ∆ƒÜVñváB÷ˆ∆DÜVñváC∞¢V«6RñbÜD&˜GFˆ◊«∆÷ˆFS””“v&˜GFˆ“rñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢V«6R∞¢6ˆÁ7BÊ6Ü˜#◊&VFñÊtñCˆ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66Rá&VFñÊtñBí≤r%“rì¶ÁV∆√∞¢∆ˆrÁ67&ˆ∆≈F˜÷Ê6Ü˜#ˆ∆ˆrÁ67&ˆ∆≈F˜∂Ê6Ü˜"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷∆ˆrÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜◊&VFñÊtˆfg6WC¶ˆ∆EF˜∞¢–¢∆ˆrÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇv6ÜB÷ñ÷vW2◊&VÊFW&VBríì∞¢WFFUvó&VDßV◊∆FW7BÜ∆ˆrì∞¢ñbá&V7FñˆÁ4VÊ&∆VBófˆñB&Vg&W6Ñ÷W76vU&V7FñˆÁ2Çì∞ß–¶gVÊ7Fñˆ‚÷&µFá&VD÷W76vUVÁ6VÁBÜñB∆Bó∞¢f˜"Ü6ˆÁ7BóFV“ˆb7FFRÊ÷W76vW2ó∞¢ñbÖ7G&ñÊrÜóFV“ÊñBì””’7G&ñÊrÜñBíó∂óFV“Ê&ˆGì“rs∂óFV“ÁVÁ6VÁEˆC÷C∑–¢ñbÖ7G&ñÊrÜóFV“Á&W«ìÚÊñBì””’7G&ñÊrÜñBíñóFV“Á&W«ì◊∂ñB«VÁ6VÁEˆC¶G”∞¢–¢ñbÖ7G&ñÊrÜ6ÜE&W«ïF&vWCÚÊñBì””’7G&ñÊrÜñBíó∂6ÜE&W«ïF&vWC÷ÁV∆√∑&VÊFW$6ÜE&W«ïF&vWBÇì∑–¢&VÊFW%Fá&VD÷W76vW2Çì∞ß–¶7ñÊ2gVÊ7Fñˆ‚VÁ6VÊEFá&VD÷W76vRÜñBó∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””’7G&ñÊrÜñBíì∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VC∞¢ñbÇFá&VG«¬÷W76vW«¬÷W76vTó4÷ñÊRÜ÷W76vRó«∆÷W76vRÁVÁ6VÁEˆBó&WGW&„∞¢ñbÇvóBvó&VDFñ∆ˆrÇuVÁ6VÊBFÜó2÷W76vRf˜"WfW'ñˆÊRñ‚FÜR6ÜCÚró««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2ÇwVÁ6VÊEˆ◊ïˆ÷W76vRr«∑˜Fá&VEˆñCßFá&VB«ˆ÷W76vUˆñC¶ñG“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá7FFRÊ7FófUFá&VC””◊Fá&VBñ÷&µFá&VD÷W76vUVÁ6VÁBÜñB∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇíì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶7ñÊ2gVÊ7Fñˆ‚6ÜDñ÷vU&W˜'E&WfñWráFÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÊF˜vÊ∆ˆBáFÇì∞¢ñbÜW'&˜'«¬FFóFá&˜rW'&˜'«∆ÊWrW'&˜"Çtñ÷vRVÊfñ∆&∆R‚rì∞¢6ˆÁ7BW&√’U$¬Ê7&VFTˆ&¶V7EU$¬ÜFFì∞¢G'ó∞¢6ˆÁ7Bñ÷vS÷ÊWrñ÷vRÇì∞¢ñ÷vRÁ7&3◊W&√∞¢vóBñ÷vRÊFV6ˆFRÇì∞¢6ˆÁ7B66∆S‘÷FÇÊ÷ñ‚É√#BÙ÷FÇÊ÷ÇÜñ÷vRÊÊGW&≈vñGFÇ∆ñ÷vRÊÊGW&ƒÜVñváBíì∞¢6ˆÁ7B6Áf3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6Áf2rì∞¢6Áf2ÁvñGFÉ‘÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBÜñ÷vRÊÊGW&≈vñGFÇß66∆Ríì∞¢6Áf2ÊÜVñváC‘÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBÜñ÷vRÊÊGW&ƒÜVñváBß66∆Ríì∞¢6ˆÁ7B6ˆÁFWáC÷6Áf2ÊvWD6ˆÁFWáBÇs&Brì∞¢6ˆÁFWáBÊfñ∆≈7Gñ∆S“r6ffbs∞¢6ˆÁFWáBÊfñ∆≈&V7BÉ√∆6Áf2ÁvñGFÇ∆6Áf2ÊÜVñváBì∞¢6ˆÁFWáBÊG&tñ÷vRÜñ÷vR√√∆6Áf2ÁvñGFÇ∆6Áf2ÊÜVñváBì∞¢6ˆÁ7B&WfñWs÷6Áf2ÁFÙFFU$¬Çvñ÷vRˆßVrr√„Çì∞¢&WGW&‚&W˜'E67&VVÁ6Ü˜EGFW&‚ÁFW7Bá&WfñWrì˜&WfñWs¶ÁV∆√∞¢÷fñÊ∆«ó∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬áW&¬ì∞¢–ß–¶gVÊ7Fñˆ‚˜V‰6ÜD÷W76vTf∆rÜ÷W76vRó∞¢6ˆÁ7BñC÷÷W76vRÊñC∞¢6ˆÁ7B7V&¶V7C÷÷W76vRÊñ÷vU˜FÉÚtñ÷vRs¢t÷W76vRs∞¢6ˆÁ7BFñ∆ˆr“˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇtf∆rr∑7V&¶V7B¬ ¢∆f˜&”‡¢G∂f∆u&V6ˆ‰÷&∑WÇó–¢G∂f∆u&óf7î÷&∑WÇó–¢G∂÷W76vRÊñ÷vU˜FÉÚs«6∆73“&ÜñÁB#‰‚ñ÷vR&WfñWrvñ∆¬&RñÊ6«VFVBvÜV‚fñ∆&∆R‚ñ˜R6‚«6Ú&˜fñFR67&VVÁ6Ü˜B„¬˜‚s¢rw–¢G∑&W˜'E67&VVÁ6Ü˜DfñV∆G”«&ˆ∆S“'7FGW2#„¬˜‡¢∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊB&W˜'C¬ˆ'WGFˆ„‡¢¬ˆf˜&”Êì∞¢6ˆÁ7Bf˜&““Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢&ñÊDf∆tf˜&“ÜFñ∆ˆrì∞¢6ˆÁ7B'WGFˆ‚“f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW2“f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B&W˜'FW"“7FFRÁW6W#ÚÊñC∞¢f˜&“ÊˆÁ7V&÷óB“7ñÊ2WfVÁB”‚∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÜ'WGFˆ‚ÊFó6&∆VB«¬&W˜'FW"«¬7FFRÁW6W#ÚÊñB”“&W˜'FW"í&WGW&„∞¢6ˆÁ7B&V6ˆ‚“f∆u&V6ˆÂf«VRÜf˜&“ì∞¢ñbÇ&V6ˆ‚ó∑7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R&V6ˆ‚f˜"ñ˜W"&W˜'B‚s∑&WGW&„∑–¢'WGFˆ‚ÊFó6&∆VB“G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁB“u6VÊFñÊr&W˜'N(
bs∞¢G'í∞¢∆WB67&VVÁ6Ü˜EˆFF÷vóB&VE&W˜'E67&VVÁ6Ü˜BÜf˜&“ì∞¢ñbÇFñ∆ˆrÊ˜VÁ««7FFRÁW6W#ÚÊñB”◊&W˜'FW"ó&WGW&„∞¢ñbÇ67&VVÁ6Ü˜EˆFFbf÷W76vRÊñ÷vU˜FÇó∞¢67&VVÁ6Ü˜EˆFF÷vóB6ÜDñ÷vU&W˜'E&WfñWrÜ÷W76vRÊñ÷vU˜FÇíÊ6F6ÇÇÇì”ÊÁV∆¬ì∞¢–¢ñbÇFñ∆ˆrÊ˜VÁ««7FFRÁW6W#ÚÊñB”◊&W˜'FW"ó&WGW&„∞¢6ˆÁ7B∂W'&˜'““vóB6"Êg&ˆ“Çv÷V÷&W%˜&ˆfñ∆U˜&W˜'G2ríÊñÁ6W'Bá∂÷W76vUˆñC¶ñB¬&V6ˆ‚¬67&VVÁ6Ü˜EˆFF“ì∞¢ñbÜW'&˜"íFá&˜rW'&˜#∞¢ñbÜFñ∆ˆrÊ˜V‚íFñ∆ˆrÊ6∆˜6RÇì∞¢ñbá7FFRÁW6W#ÚÊñB””“&W˜'FW"íFˆ7Bá7V&¶V7B≤rf∆vvVBf˜"&WfñWr‚rì∞¢“6F6ÇÜW'&˜"í∞¢ñbÇFñ∆ˆrÊ˜V‚«¬7FFRÁW6W#ÚÊñB”“&W˜'FW"í&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁB“W'&˜"Ê6ˆFR””“s#3SRrÚuñ˜R«&VGíf∆vvVBFÜó2r∑7V&¶V7BÁFÙ∆˜vW$66RÇí≤rf˜"&WfñWr‚r¢W'&˜%FWáBÜW'&˜"ì∞¢'WGFˆ‚ÊFó6&∆VB“f«6S∞¢–¢”∞ß–†¶gVÊ7Fñˆ‚6ÜD6˜ñ&∆UFWáBÜ÷W76vRó∞¢ñbÇ÷W76vW«∆÷W76vRÁVÁ6VÁEˆG«∆÷W76vRÊñ÷vU˜Fá«∆÷W76vRÁfˆñ6U˜FÇó&WGW&‚rs∞¢6ˆÁ7B&ˆGì’7G&ñÊrÜ÷W76vRÊ&ˆGó«¬rrì∞¢ñbÇıÂ≈µtï$TB7Fñ6∂W#¢∂◊¢’“µ≈“BÚÁFW7BÜ&ˆGíó«∆&ˆGì””’tï$TEıîıUET$Uı%EïÙîÂdïDW«∆&ˆGì””’tï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDRó&WGW&‚rs∞¢&WGW&‚&ˆGíÁG&ñ“Çìˆ&ˆGì¢rs∞ß–¶7ñÊ2gVÊ7Fñˆ‚˜V‰6ÜD'V&&∆Uñ6∂W"Çó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VB«W6W#◊7FFRÁW6W#ÚÊñC∞¢ñbÇFá&VG«¬W6W'«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷'V&&∆R◊ñ6∂W%“ríó&WGW&„∞¢6ˆÁ7B7W'&VÁC“Çì”Á7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢G'ó∞¢6ˆÁ7B∂FFß66˜R∆W'&˜#ß66˜TW'&˜'”÷vóB6"Êg&ˆ“ÇwFá&VG2ríÁ6V∆V7BÇv6ˆ÷◊VÊóGïˆñBríÊWÇvñBr«Fá&VBíÁ6ñÊv∆RÇì∞¢ñbá66˜TW'&˜"óFá&˜r66˜TW'&˜#∞¢6ˆÁ7B6ñC◊66˜RÊ6ˆ÷◊VÊóGïˆñC∞¢6ˆÁ7B∂ñÁfVÁF˜'í«6V∆V7FñˆÂ”÷vóB&ˆ÷ó6RÊ∆¬Ö∞¢6"Á'2Çv◊ï˜7F˜&UˆñÁfVÁF˜'írí¿¢6ñC˜6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÁ6V∆V7BÇwW&6Ü6UˆñB∆óFV’ˆñBríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W"íÊWÇw6∆˜Br¬v6ÜEˆ'V&&∆RríÊ÷ñ&U6ñÊv∆RÇìß6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇvWVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñBríÊWÇvñBr«W6W"íÁ6ñÊv∆RÇê¢“ì∞¢ñbÇ7W'&VÁBÇó«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷'V&&∆R◊ñ6∂W%“ríó&WGW&„∞¢ñbÜñÁfVÁF˜'íÊW'&˜'««6V∆V7Fñˆ‚ÊW'&˜"óFá&˜rñÁfVÁF˜'íÊW'&˜'««6V∆V7Fñˆ‚ÊW'&˜#∞¢6ˆÁ7BW&6Ü6W3“ÜñÁfVÁF˜'íÊFF«≈µ“íÊfñ«FW"á”Ê6ÜD'V&&∆U7Gñ∆W2Á6ˆ÷Rá7Gñ∆S”Á7Gñ∆RÊñC””◊Êv∆ˆ&≈˜7F˜&UˆóFV◊3ÚÊñBíbbÊv∆ˆ&≈˜7F˜&UˆóFV◊3ÚÁ&WFó&VBì∞¢6ˆÁ7BWVóVC÷6ñC˜6V∆V7Fñˆ‚ÊFFÚÊóFV’ˆñCß6V∆V7Fñˆ‚ÊFFÚÊWVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñC∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu7vóF6Ç6ÜB'V&&∆Rr¬s«6∆73“&ÜñÁB#‚r≤Ü6ñCÚt∆ñW2ˆÊ«íFÚFÜó26ˆ÷◊VÊóGí‚s¢t∆ñW2FÚ∆¬v∆ˆ&¬6ÜG2‚rí≤s¬˜„∆Fób6∆73“'vó&VB÷W7FÜWFñ2÷w&ñB#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'vó&VB÷W7FÜWFñ2◊Fñ∆R"FF÷'V&&∆R÷6Üˆñ6S“""&ñ◊&W76VC“"rµ7G&ñÊrÇWVóVBí≤r#„«7‚6∆73“'vó&VB÷'V&&∆R◊6◊∆R#‰ÜV∆∆Ú¬˜7„„«7G&ˆÊs‰FVfV«C¬˜7G&ˆÊs„¬ˆ'WGFˆ„‚r∑W&6Ü6W2Ê÷á”Á∂6ˆÁ7BóFV”◊Êv∆ˆ&≈˜7F˜&UˆóFV◊2«7Gñ∆S÷6ÜD'V&&∆U7Gñ∆W2ÊfñÊBáÉ”ÁÇÊñC””÷óFV“ÊñBì∑&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'vó&VB÷W7FÜWFñ2◊Fñ∆R"FF÷'V&&∆R÷6Üˆñ6S“"r∂W66TÖD‘¬áÊñBí≤r"&ñ◊&W76VC“"rµ7G&ñÊrÜóFV“ÊñC””÷WVóVBí≤r#„«7‚6∆73“'vó&VB÷'V&&∆R◊6◊∆R&ˆfñ∆R÷6ÜB◊FWáBr∑7Gñ∆RÊf÷ñ«í≤r÷6ÜB◊FWáB#‰ÜV∆∆Ú¬˜7„„«7G&ˆÊs‚r∂W66TÖD‘¬ÜóFV“ÊÊ÷Rí≤s¬˜7G&ˆÊs„«6÷∆√‚r≤ÜóFV“ÊñC””÷WVóVCÚtWVóVBs¢rrí≤s¬˜6÷∆√„¬ˆ'WGFˆ„‚s∑“íÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚r≤ÇW&6Ü6W2Ê∆VÊwFÉÚs«6∆73“&ÜñÁB#Âñ˜RFÚÊ˜B˜v‚Áí6ÜB'V&&∆R6˜6÷WFñ72ñWB‚fó6óBFÜR7F˜&RFÚ'&˜w6R„¬˜‚s¢rrí≤s«&ˆ∆S“'7FGW2"&ñ÷∆ófS“'ˆ∆óFR#„¬˜‚rì∞¢Fñ∆ˆrÊFF6WBÊ6ÜD'V&&∆Uñ6∂W#“rs∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚rì∞¢∆WB6fñÊs÷f«6S∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆WfVÁC”Á∂ñbá6fñÊrñWfVÁBÁ&WfVÁDFVfV«BÇì∑“ì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆfñ∆R◊&W˜'B÷6∆˜6U“ríÊˆÊ6∆ñ6≥“Çì”Á∂ñbÇ6fñÊrñFñ∆ˆrÊ6∆˜6RÇì∑”∞¢f˜"Ü6ˆÁ7B'WGFˆ‚ˆbFñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷'V&&∆R÷6Üˆñ6U“ríñ'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbá6fñÊw«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BW&6Ü6S◊W&6Ü6W2ÊfñÊBá”Â7G&ñÊráÊñBì””÷'WGFˆ‚ÊFF6WBÊ'V&&∆T6Üˆñ6Rì∞¢6ˆÁ7BÊWáC◊W&6Ü6SÚÊv∆ˆ&≈˜7F˜&UˆóFV◊3ÚÊñG«∆ÁV∆√∞¢ñbÜÊWáC””“ÜWVóVG«∆ÁV∆¬íó∂Fñ∆ˆrÊ6∆˜6RÇì∑&WGW&„∑–¢6fñÊs◊G'VS∂6ˆÁG&ˆ«2Êf˜$V6ÇÜ#”Ê"ÊFó6&∆VC◊G'VRì∑7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢G'ó∞¢ñbÜ6ñBó∞¢ñbÜÊWáBó∞¢6ˆÁ7B∂W'&˜#ß&ˆfñ∆TW'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆W2ríÁW6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«W6W%ˆñCßW6W"∆Êñ6∂Ê÷S¢á7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"ríÁ6∆ñ6RÉ√Có“«∂ˆ‰6ˆÊf∆ñ7C¢v6ˆ÷◊VÊóGïˆñB«W6W%ˆñBr∆ñvÊ˜&TGW∆ñ6FW3ßG'VW“ì∞¢ñbá&ˆfñ∆TW'&˜"óFá&˜r&ˆfñ∆TW'&˜#∞¢ñbÇ7W'&VÁBÇíóFá&˜rÊWrW'&˜"Çt6ÜB6ÜÊvVB‚&V˜V‚FÜRñ6∂W"‚rì∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÁW6W'Bá∂6ˆ÷◊VÊóGïˆñC¶6ñB«W6W%ˆñCßW6W"«6∆˜C¢v6ÜEˆ'V&&∆Rr«W&6Ü6UˆñCßW&6Ü6RÊñG“«∂ˆ‰6ˆÊf∆ñ7C¢v6ˆ÷◊VÊóGïˆñB«W6W%ˆñB«6∆˜Bw“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢÷V«6W∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGï˜&ˆfñ∆Uˆ6˜6÷WFñ72ríÊFV∆WFRÇíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇwW6W%ˆñBr«W6W"íÊWÇw6∆˜Br¬v6ÜEˆ'V&&∆Rrì∂ñbÜW'&˜"óFá&˜rW'&˜#∞¢–¢÷V«6W∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ◊ï˜&ˆfñ∆Uˆ6˜6÷WFñ2r«∑ˆóFV’ˆñC¶ÊWáG«∆WVóVB«ˆWVó§&ˆˆ∆V‚ÜÊWáBó“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W"bg7FFRÁ&ˆfñ∆Ró7FFRÁ&ˆfñ∆RÊWVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñC÷ÊWáC∞¢–¢ñbÜ7W'&VÁBÇíó∞¢f˜"Ü6ˆÁ7B“ˆb7FFRÊ÷W76vW2ññbÜ÷W76vTó4÷ñÊRÜ“íñ“Ê6ÜD'V&&∆TóFV‘ñC÷ÊWáC∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢Fˆ7BÜ6ñCÚt6ˆ÷◊VÊóGí6ÜB'V&&∆RWFFVB‚s¢tv∆ˆ&¬6ÜB'V&&∆RWFFVB‚rì∞¢–¢ñbÜFñ∆ˆrÊ˜V‚ñFñ∆ˆrÊ6∆˜6RÇì∞¢÷6F6ÇÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∑6fñÊs÷f«6S∂6ˆÁG&ˆ«2Êf˜$V6ÇÜ#”Ê"ÊFó6&∆VC÷f«6Rì∑–¢”∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–ß–¶gVÊ7Fñˆ‚vó&VEG&Á6∆F&∆T6ÜEFWáBÜ÷W76vRó∞¢6ˆÁ7BFWáC÷6ÜD6˜ñ&∆UFWáBÜ÷W76vRì∞¢&WGW&‚FWáBbgvó&VEvF6Ö7ˆñ∆W$&ˆGíáFWáBì””÷ÁV∆√˜FWáC¢rs∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VD÷W76vUG&Á6∆Fñˆ‚ÜFñ∆ˆr«&VEFWáB∆7W'&VÁBó∞¢6ˆÁ7B'WGFˆ„÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊G&Á6∆FR÷6ÜB◊FWáE“rì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbÇ7W'&VÁBÇó«¬Fñ∆ˆrÊ˜VÁ«¬&VEFWáBÇíó&WGW&„∞¢6ˆÁ7BWÜó7FñÊs÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB◊G&Á6∆FñˆÂ“rì∞¢ñbÜWÜó7FñÊró∂WÜó7FñÊrÊÜñFFV„“WÜó7FñÊrÊÜñFFV„∑&WGW&„∑–¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬ÊFF6WBÊ6ÜEG&Á6∆Fñˆ„“rs∞¢ÊV¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶w&ñC∂v£áÉ∑FFñÊs£áÇs∞¢6ˆÁ7BÜñÁC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂ÜñÁBÊ6∆74Ê÷S“vÜñÁBs∞¢6ˆÁ7B˜&ñvñÊ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwFWáF&Vrì∂˜&ñvñÊ¬Á&VDˆÊ«ì◊G'VS∂˜&ñvñÊ¬Á&˜w3”3∂˜&ñvñÊ¬Áf«VS◊&VEFWáBÇì∂˜&ñvñÊ¬Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t˜&ñvñÊ¬÷W76vRf˜"G&Á6∆Fñˆ‚rì∞¢6ˆÁ7B7FGW3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∑7FGW2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬w7FGW2rì∞¢ÊV¬ÊVÊBÜÜñÁB∆˜&ñvñÊ¬«7FGW2ì∂'WGFˆ‚ÊgFW"áÊV¬ì∞¢ñbáGóVˆbv∆ˆ&≈FÜó2ÂG&Á6∆F˜#ÚÊ7&VFR”“vgVÊ7Fñˆ‚ró∞¢ÜñÁBÁFWáD6ˆÁFVÁC“tñ‚÷G&Á6∆Fñˆ‚ó2VÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚6V∆V7BFÜRFWáBÊBW6Rñ˜W"FWfñ6^(	ó2G&Á6∆FR˜Fñˆ‚ñbˆffW&VB‚s∞¢˜&ñvñÊ¬Êfˆ7W2Çì∑&WGW&„∞¢–¢ÜñÁBÁFWáD6ˆÁFVÁC“uG&Á6∆FR∆ˆ6∆«íW6ñÊrñ˜W"'&˜w6W"‚∆ÊwVvR÷ˆFV¬F˜vÊ∆ˆB÷í&R&WVó&VB‚s∞¢6ˆÁ7B∆Êw3’µ≤vV‚r¬tVÊv∆ó6Çu“≈≤vW2r¬u7Êó6Çu“≈≤vg"r¬tg&VÊ6Çu“≈≤vFRr¬tvW&÷‚u“≈≤vóBr¬tóF∆ñ‚u“≈≤wBr¬u˜'GVwVW6Ru“≈≤v¶r¬t¶ÊW6Ru“≈≤v∂Úr¬t∂˜&V‚u“≈≤w¶Çr¬t6ÜñÊW6RÖ6ñ◊∆ñfñVBíu“≈≤v"r¬t&&ñ2u“≈≤vÜír¬tÜñÊFíu“≈≤w'Rr¬u'W76ñ‚u“≈≤vÊ¬r¬tGWF6Çu“≈≤w¬r¬uˆ∆ó6Çu“≈≤wG"r¬uGW&∂ó6Çu“≈≤wV≤r¬uV∑&ñÊñ‚u’”∞¢6ˆÁ7B÷∂U6V∆V7C“Ü∆&V¬∆ñÊóFñ¬ì”Á∞¢6ˆÁ7Bw&÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆&V¬rì∑w&ÁFWáD6ˆÁFVÁC÷∆&V√∞¢6ˆÁ7B6V∆V7C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V∆V7Brì∑6V∆V7BÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆∆&V¬ì∞¢f˜"Ü6ˆÁ7B∂6ˆFR∆Ê÷U“ˆb∆Êw2ó∂6ˆÁ7B˜Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv˜Fñˆ‚rì∂˜Fñˆ‚Áf«VS÷6ˆFS∂˜Fñˆ‚ÁFWáD6ˆÁFVÁC÷Ê÷S∑6V∆V7BÊVÊBÜ˜Fñˆ‚ì∑–¢6V∆V7BÁf«VS÷ñÊóFñ√∑w&ÊVÊBá6V∆V7Bì∑ÊV¬ÊñÁ6W'D&Vf˜&Ráw&«7FGW2ì∑&WGW&‚6V∆V7C∞¢”∞¢6ˆÁ7B&VfW'&VC“ÜÊfñvF˜"Ê∆ÊwVvW«¬vV‚ríÁ7∆óBÇr“rï≥“ÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7BF&vWC÷÷∂U6V∆V7BÇuG&Á6∆FRFÚr∆∆Êw2Á6ˆ÷RÇÖ∂6ˆFU“ì”Ê6ˆFS””◊&VfW'&VBì˜&VfW'&VC¢vV‚rì∞¢6ˆÁ7B6˜W&6S÷÷∂U6V∆V7BÇt˜&ñvñÊ¬∆ÊwVvRr«F&vWBÁf«VS””“vV‚sÚvW2s¢vV‚rì∞¢6ˆÁ7B'V„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑'V‚ÁGóS“v'WGFˆ‚s∑'V‚Ê6∆74Ê÷S“w&ñ÷'í6÷∆¬s∑'V‚ÁFWáD6ˆÁFVÁC“uG&Á6∆FRs∑ÊV¬ÊñÁ6W'D&Vf˜&Rá'V‚«7FGW2ì∞¢6ˆÁ7B&W7V«C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∑&W7V«BÁ7Gñ∆RÁvÜóFU76S“w&R◊w&s∑&W7V«BÁ7Gñ∆RÊ˜fW&f∆˜uw&“vÁóvÜW&Rs∑ÊV¬ÊVÊBá&W7V«Bì∞¢∆WB6ˆÁG&ˆ∆∆W#÷ÁV∆√∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Ê6ˆÁG&ˆ∆∆W#ÚÊ&˜'BÇí«∂ˆÊ6SßG'VW“ì∞¢'V‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbá'V‚ÊFó6&∆VG«¬7W'&VÁBÇó«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∞¢6ˆÁ7BFWáC◊&VEFWáBÇí∆g&ˆ”◊6˜W&6RÁf«VR«FÛ◊F&vWBÁf«VS∞¢ñbÇFWáBó&WGW&„∞¢˜&ñvñÊ¬Áf«VS◊FWáC∑&W7V«BÁFWáD6ˆÁFVÁC“rs∞¢ñbÜg&ˆ”””◊FÚó∑7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6RGvÚFñffW&VÁB∆ÊwVvW2‚s∑&WGW&„∑–¢'V‚ÊFó6&∆VC◊6˜W&6RÊFó6&∆VC◊F&vWBÊFó6&∆VC◊G'VS∞¢6ˆÁG&ˆ∆∆W#÷ÊWr&˜'D6ˆÁG&ˆ∆∆W"Çì∂∆WBG&Á6∆F˜#∞¢6ˆÁ7B7FófS“Çì”Ê7W'&VÁBÇíbfFñ∆ˆrÊ˜V‚bg&VEFWáBÇì””◊FWáBbb6ˆÁG&ˆ∆∆W"Á6ñvÊ¬Ê&˜'FVC∞¢G'ó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&W&ñÊr∆ˆ6¬G&Á6∆FñˆÓ(
bs∞¢G&Á6∆F˜#÷vóBv∆ˆ&≈FÜó2ÂG&Á6∆F˜"Ê7&VFRá∑6˜W&6T∆ÊwVvS¶g&ˆ“«F&vWD∆ÊwVvSßFÚ«6ñvÊ√¶6ˆÁG&ˆ∆∆W"Á6ñvÊ¬∆÷ˆÊóF˜"Ü“ó∂“ÊFDWfVÁD∆ó7FVÊW"ÇvF˜vÊ∆ˆG&ˆw&W72r∆WfVÁC”Á∂ñbÜ7FófRÇíó7FGW2ÁFWáD6ˆÁFVÁC“u&W&ñÊr∆ÊwVvR÷ˆFV√¢r¥÷FÇÁ&˜VÊBÜWfVÁBÊ∆ˆFVB£í≤rRs∑“ì∑◊“ì∞¢ñbÇ7FófRÇíó&WGW&„∞¢6ˆÁ7BG&Á6∆FVC÷vóBG&Á6∆F˜"ÁG&Á6∆FRáFWáB«∑6ñvÊ√¶6ˆÁG&ˆ∆∆W"Á6ñvÊ«“ì∞¢ñbÜ7FófRÇíó∑&W7V«BÁFWáD6ˆÁFVÁC◊G&Á6∆FVC∑7FGW2ÁFWáD6ˆÁFVÁC“t÷6ÜñÊRG&Á6∆Fñˆ‚+r˜&ñvñÊ¬÷W76vRVÊ6ÜÊvVBs∑–¢÷6F6á∂ñbÜ7FófRÇíó7FGW2ÁFWáD6ˆÁFVÁC“uFÜó2∆ÊwVvRó"˜"∆ˆ6¬G&Á6∆Fñˆ‚ó2VÊfñ∆&∆R‚ñ˜R6‚7Fñ∆¬6V∆V7BFÜR˜&ñvñÊ¬÷W76vR‚s∑–¢fñÊ∆«ó∑G'ó∑G&Á6∆F˜#ÚÊFW7G&˜íÇì∑÷6F6á∑◊'V‚ÊFó6&∆VC◊6˜W&6RÊFó6&∆VC◊F&vWBÊFó6&∆VC÷f«6S∑–¢”∞¢”∞ß–¶gVÊ7Fñˆ‚˜V‰÷W76vT7FñˆÁ2Ü'V&&∆Ró∞¢6ˆÁ7BñC÷'V&&∆SÚÊFF6WBÊ÷W76vT7FñˆÁ2«Fá&VC◊7FFRÊ7FófUFá&VB«W6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÇ'V&&∆SÚÊó46ˆÊÊV7FVG«¬÷W76vW«∆÷W76vRÁVÁ6VÁEˆG«¬BÇv÷W76vT7FñˆÁ2ríó&WGW&„∞¢6ˆÁ7B6Â&V7C÷÷W76vU&V7FñˆÁ4VÊ&∆VBÇí∆˜v„÷÷W76vTó4÷ñÊRÜ÷W76vRì∞¢6ˆÁ7B6V∆V7FVC÷ÊWr6WBÇÜ÷W76vU&V7Fñˆ‰6˜VÁG2ÊvWBÜñBó«≈µ“íÊfñ«FW"á&˜s”Á&˜rÊ÷ñÊRíÊ÷á&˜s”Á&˜rÁ&V7Fñˆ‚íì∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊñC“v÷W76vT7FñˆÁ2s∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷÷W76vR÷7FñˆÁ2s∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬v÷W76vT7FñˆÁ5FóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“&÷W76vT7FñˆÁ5FóF∆R#‰÷W76vR7FñˆÁ3¬ˆÉ#„«6∆73“'vó&VB÷÷W76vR÷7Fñˆ‚◊&WfñWr#‚r∂W66TÖD‘¬Ü6ÜE&W«î∆&V¬Ü÷W76vRíí≤s¬˜„∆f˜&“÷WFÜˆC“&Fñ∆ˆr#‚r∞¢Ü6Â&V7CÚs∆Fób6∆73“'vó&VB◊Vñ6≤◊&V7FñˆÁ2"&ˆ∆S“&w&˜W"&ñ÷∆&V√“%Vñ6≤&V7FñˆÁ2#‚r¥ˆ&¶V7BÊVÁG&ñW2Ñ‘U54tUı$T5DîÙÂ2íÊ÷ÇÖ∑&V7Fñˆ‚∆V÷ˆ¶ï“ì”‡¢s∆'WGFˆ‚GóS“'7V&÷óB"6∆73“&vÜ˜7B"f«VS“'&V7C¢r∑&V7Fñˆ‚≤r"&ñ÷∆&V√“"r∑&V7Fñˆ‚≤r"FóF∆S“"r∑&V7Fñˆ‚≤r"&ñ◊&W76VC“"r∑6V∆V7FVBÊÜ2á&V7Fñˆ‚í≤r#‚r∂V÷ˆ¶í≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s¢rrí∞¢s∆Fób6∆73“'vó&VB÷÷W76vR÷7Fñˆ‚÷∆ó7B#‚r∞¢ÇBÇv÷W76vT&ˆGírìÚs∆'WGFˆ‚GóS“'7V&÷óB"6∆73“&vÜ˜7B"f«VS“'&W«í#Â&W«ì¬ˆ'WGFˆ„‚s¢rrí∞¢Ü6ÜD6˜ñ&∆UFWáBÜ÷W76vRìÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷6˜í÷6ÜB◊FWáC‰6˜í÷W76vS¬ˆ'WGFˆ„‚s¢rrí∞¢ávó&VEG&Á6∆F&∆T6ÜEFWáBÜ÷W76vRìÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF◊G&Á6∆FR÷6ÜB◊FWáCÂG&Á6∆FR÷W76vS¬ˆ'WGFˆ„‚s¢rrí∞¢Ü˜v‚bb÷W76vRÁfˆñ6U˜FÇbb÷W76vRÊñ÷vU˜FÉÚs∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&VFóB#‰VFóB÷W76vS¬ˆ'WGFˆ„‚s¢rrí∞¢Ü˜v„Ús∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&'V&&∆R#Â7vóF6Ç6ÜB'V&&∆S¬ˆ'WGFˆ„‚s¢rrí∞¢Ü˜v„Ús∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“'VÁ6VÊB#ÂVÁ6VÊC¬ˆ'WGFˆ„‚s¢s∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&f∆r#‰f∆rr≤Ü÷W76vRÊñ÷vU˜FÉÚtñ÷vRs¢t÷W76vRrí≤s¬ˆ'WGFˆ„‚rí∞¢s∆'WGFˆ‚6∆73“&vÜ˜7B"f«VS“&6Ê6V¬"WFˆfˆ7W3‰6Ê6V√¬ˆ'WGFˆ„„¬ˆFóc„¬ˆf˜&”‚s∞¢6ˆÁ7B7W'&VÁC“Çì”Á7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢÷˜VÁEvó&VD÷W76vUG&Á6∆Fñˆ‚ÜFñ∆ˆr¬Çì”Ávó&VEG&Á6∆F&∆T6ÜEFWáBá7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBíí∆7W'&VÁBì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6˜í÷6ÜB◊FWáE“rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7Bf«VS÷6ÜD6˜ñ&∆UFWáBá7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBíì∞¢ñbÇf«VRó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÊ7W'&VÁEF&vWC∂'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢vóBÊfñvF˜"Ê6∆ó&ˆ&BÁw&óFUFWáBáf«VRì∞¢ñbÜ7W'&VÁBÇíbfFñ∆ˆrÊ˜V‚ó∑Fˆ7BÇt÷W76vR6˜ñVB‚rì∂Fñ∆ˆrÊ6∆˜6RÇv6Ê6V¬rì∑–¢÷6F6á∞¢ñbÇ7W'&VÁBÇó«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∞¢∆WBfñV∆C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷÷ÁV¬÷6˜ï“rì∞¢ñbÇfñV∆Bó∞¢fñV∆C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwFWáF&Vrì∂fñV∆BÁ&VDˆÊ«ì◊G'VS∂fñV∆BÁ&˜w3”3∂fñV∆BÊFF6WBÊ÷ÁVƒ6˜ì“rs∞¢fñV∆BÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u6V∆V7BÊB6˜í÷W76vRFWáBrì∂'WGFˆ‚ÊgFW"ÜfñV∆Bì∞¢–¢fñV∆BÁf«VS◊f«VS∂fñV∆BÊfˆ7W2Çì∂fñV∆BÁ6V∆V7BÇì∞¢Fˆ7BÇu6V∆V7BÊB6˜íFÜR÷W76vR‚rì∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÜWfVÁBÁF&vWC””÷Fñ∆ˆrñFñ∆ˆrÊ6∆˜6RÇì∑“ì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∞¢6ˆÁ7B7Fñˆ„÷Fñ∆ˆrÁ&WGW&Âf«VS∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢ñbÜ'V&&∆RÊó46ˆÊÊV7FVBñ'V&&∆RÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BóFV”◊7FFRÊ÷W76vW2ÊfñÊBÜ÷W76vS”Â7G&ñÊrÜ÷W76vRÊñBì””÷ñBì∞¢ñbÜ7Fñˆ„””“w&W«írbfóFV“bbóFV“ÁVÁ6VÁEˆBbbBÇv÷W76vT&ˆGíríó∞¢6ÜE&W«ïF&vWC÷óFV”∞¢&VÊFW$6ÜE&W«ïF&vWBÇì∞¢BÇv÷W76vT&ˆGíríÊfˆ7W2Çì∞¢–¢ñbÜ7Fñˆ‚Á7F'G5vóFÇÇw&V7C¢ríbfóFV“bbóFV“ÁVÁ6VÁEˆBó∞¢6ˆÁ7B&V7Fñˆ„÷7Fñˆ‚Á6∆ñ6RÉbì∞¢fˆñB6WD÷W76vU&V7Fñˆ‚ÜñB«&V7Fñˆ‚«6V∆V7FVBÊÜ2á&V7Fñˆ‚íì∞¢–¢ñbÜ7Fñˆ„””“vVFóBrbfóFV“bbóFV“ÁVÁ6VÁEˆBbf÷W76vTó4÷ñÊRÜóFV“íbbóFV“Áfˆñ6U˜FÇbbóFV“Êñ÷vU˜FÇófˆñBVFóDWFÜ˜&VEFWáBÇv÷W76vRr∆ñB∆óFV“Ê&ˆGíì∞¢ñbÜ7Fñˆ„””“v'V&&∆RrbfóFV“bbóFV“ÁVÁ6VÁEˆBbf÷W76vTó4÷ñÊRÜóFV“íófˆñB˜V‰6ÜD'V&&∆Uñ6∂W"Çì∞¢ñbÜ7Fñˆ„””“wVÁ6VÊBrófˆñBVÁ6VÊEFá&VD÷W76vRÜñBì∞¢ñbÜ7Fñˆ„””“vf∆rrbfóFV“bbóFV“ÁVÁ6VÁEˆBbb÷W76vTó4÷ñÊRÜóFV“íñ˜V‰6ÜD÷W76vTf∆rÜóFV“ì∞¢“«∂ˆÊ6SßG'VW“ì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–¶gVÊ7Fñˆ‚GF6Ñ÷W76vT7FñˆÁ2Ü∆ˆró∞¢GF6ÑÜˆ∆D7FñˆÁ2Ü∆ˆr¬u∂FF÷÷W76vR÷7FñˆÁ5“r∆˜V‰÷W76vT7FñˆÁ2«G'VRì∞¢∆WB7vóS÷ÁV∆√∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6á7F'Br∆WfVÁC”Á∞¢7vóS÷ÁV∆√∞¢ñbÜWfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””«∆WfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚∆∆ñÁWB«FWáF&V«6V∆V7B∆∆&V¬∆VFñÚ«fñFVÚríó&WGW&„∞¢6ˆÁ7B'V&&∆S÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷W76vR÷7FñˆÁ5“rí«F˜V6É÷WfVÁBÁF˜V6ÜW5≥”∞¢ñbÇ'V&&∆W««F˜V6ÇÊ6∆ñVÁEÉ√#Bó&WGW&„∞¢7vóS◊∂ñC¶'V&&∆RÊFF6WBÊ÷W76vT7FñˆÁ2«ÉßF˜V6ÇÊ6∆ñVÁEÇ«ìßF˜V6ÇÊ6∆ñVÁEí«C§FFRÊÊ˜rÇó”∞¢“«∑76ófSßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü÷˜fRr∆WfVÁC”Á∞¢ñbá7vóRbbÜWfVÁBÁF˜V6ÜW2Ê∆VÊwFÇ””«ƒ÷FÇÊ'2ÜWfVÁBÁF˜V6ÜW5≥“Ê6∆ñVÁEí◊7vóRÁíì„#Çíó7vóS÷ÁV∆√∞¢“«∑76ófSßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü6Ê6V¬r¬Çì”Á∑7vóS÷ÁV∆√∑“«∑76ófSßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6ÜVÊBr∆WfVÁC”Á∞¢6ˆÁ7B7F'C◊7vóS∑7vóS÷ÁV∆√∞¢6ˆÁ7BF˜V6É÷WfVÁBÊ6ÜÊvVEF˜V6ÜW5≥”∞¢ñbÇ7F'G«¬F˜V6á«ƒFFRÊÊ˜rÇí◊7F'BÁC„CS««F˜V6ÇÊ6∆ñVÁEÇ◊7F'BÁÉ√s«ƒ÷FÇÊ'2áF˜V6ÇÊ6∆ñVÁEí◊7F'BÁíì„#Çó&WGW&„∞¢ñbávñÊF˜rÊvWE6V∆V7Fñˆ‚ÇìÚÁFı7G&ñÊrÇíó&WGW&„∞¢6ˆÁ7B˜&ñvñÊ√◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””◊7F'BÊñBì∞¢ñbÜ˜&ñvñÊ¬bb˜&ñvñÊ¬ÁVÁ6VÁEˆBbbBÇv÷W76vT&ˆGíríó∞¢6ÜE&W«ïF&vWC÷˜&ñvñÊ√∑&VÊFW$6ÜE&W«ïF&vWBÇì≤BÇv÷W76vT&ˆGíríÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞¢–¢“«∑76ófSßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BV˜FS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷ßV◊÷6ÜB◊&W«ï“rì∞¢ñbáV˜FRó∑fˆñBßV◊FÙ6ÜE&W«íÜ∆ˆr«V˜FRÊFF6WBÊßV◊6ÜE&W«íì∑&WGW&„∑–¢6ˆÁ7B&W«î'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚÷6ÜB◊&W«ï“rì∞¢ñbá&W«î'WGFˆ‚ó∞¢6ˆÁ7BñC◊&W«î'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷6ÜB÷÷W76vR÷ñE“ríÊFF6WBÊ6ÜD÷W76vTñC∞¢6ˆÁ7B˜&ñvñÊ√◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÜ˜&ñvñÊ¬bb˜&ñvñÊ¬ÁVÁ6VÁEˆBbbBÇv÷W76vT&ˆGíríó∞¢6ÜE&W«ïF&vWC÷˜&ñvñÊ√∞¢&VÊFW$6ÜE&W«ïF&vWBÇì∞¢BÇv÷W76vT&ˆGíríÊfˆ7W2Çì∞¢–¢&WGW&„∞¢–¢6ˆÁ7Bñ6∂W#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷˜V‚÷÷W76vR◊&V7FñˆÁ5“¬∂FF÷˜V‚÷÷W76vR÷˜FñˆÁ5“rì∞¢ñbáñ6∂W"ó∂˜V‰÷W76vT7FñˆÁ2áñ6∂W"Ê6∆˜6W7BÇu∂FF÷÷W76vR÷7FñˆÁ5“ríì∑&WGW&„∑–¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷W76vR◊&V7FñˆÂ“rì∞¢ñbÜ'WGFˆ‚ófˆñB6WD÷W76vU&V7Fñˆ‚Ü'WGFˆ‚Ê6∆˜6W7BÇu∂FF÷÷W76vR◊&V7Fñˆ‚÷6˜VÁG5“ríÊFF6WBÊ÷W76vU&V7Fñˆ‰6˜VÁG2¿¢'WGFˆ‚ÊFF6WBÊ÷W76vU&V7Fñˆ‚∆'WGFˆ‚ÊvWDGG&ñ'WFRÇv&ñ◊&W76VBrì””“wG'VRrì∞¢“ì∞ß–¶gVÊ7Fñˆ‚GF6ÑÜˆ∆D7FñˆÁ2á66˜R«6V∆V7F˜"∆˜V‚∆ñvÊ˜&T6ˆÁG&ˆ«3÷f«6Ró∞¢6ˆÁ7BF&vWC÷WfVÁC”ÊñvÊ˜&T6ˆÁG&ˆ«2bfWfVÁBÁF&vWBÊ6∆˜6W7BÇ&'WGFˆ‚∆∆ñÁWB«FWáF&V«6V∆V7B∆∆&V¬"ìˆÁV∆√¶WfVÁBÁF&vWBÊ6∆˜6W7Bá6V∆V7F˜"ì∞¢∆WB&W73÷ÁV∆√∞¢6ˆÁ7B6Ê6V√“Çì”Á∞¢ñbá&W72ñ6∆V%Fñ÷V˜WBá&W72ÁFñ÷W"ì∞¢&W73÷ÁV∆√∞¢”∞¢66˜RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”Á∞¢6Ê6V¬Çì∞¢ñbÇWfVÁBÊó5&ñ÷'ó«∆WfVÁBÊ'WGFˆ‚””ó&WGW&„∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆Ró&WGW&„∞¢&W73◊∂ñC¶WfVÁBÁˆñÁFW$ñB«É¶WfVÁBÊ6∆ñVÁEÇ«ì¶WfVÁBÊ6∆ñVÁEí«Fñ÷W#ß6WEFñ÷V˜WBÇÇì”Á∞¢6Ê6V¬Çì∞¢ñbÜñvÊ˜&T6ˆÁG&ˆ«2óvñÊF˜rÊvWE6V∆V7Fñˆ‚ÇìÚÁ&V÷˜fT∆≈&ÊvW2Çì∞¢˜V‚Ü'V&&∆Rì∞¢“√Só”∞¢“ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&÷˜fRr∆WfVÁC”Á∞¢ñbá&W72bfWfVÁBÁˆñÁFW$ñC””◊&W72ÊñBbd÷FÇÊáó˜BÜWfVÁBÊ6∆ñVÁEÇ◊&W72ÁÇ∆WfVÁBÊ6∆ñVÁEí◊&W72Áíì„ñ6Ê6V¬Çì∞¢“ì∞¢f˜"Ü6ˆÁ7BÊ÷Rˆb≤wˆñÁFW'Wr¬wˆñÁFW&6Ê6V¬r¬wˆñÁFW&∆VfRr¬w67&ˆ∆¬r¬vG&w7F'Bu“ó66˜RÊFDWfVÁD∆ó7FVÊW"ÜÊ÷R∆6Ê6V¬ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"Çv6ˆÁFWáF÷VÁRr∆WfVÁC”Á∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆Ró&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6Ê6V¬Çì∞¢˜V‚Ü'V&&∆Rì∞¢“ì∞¢66˜RÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∞¢6ˆÁ7B'V&&∆S◊F&vWBÜWfVÁBì∞¢ñbÇ'V&&∆W«¬≤tVÁFW"r¬rr¬t6ˆÁFWáD÷VÁRu“ÊñÊ6«VFW2ÜWfVÁBÊ∂WííbbÜWfVÁBÁ6ÜñgD∂WíbfWfVÁBÊ∂Wì””“tcríó&WGW&„∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢6Ê6V¬Çì∞¢˜V‚Ü'V&&∆Rì∞¢“ì∞ß–¶6ˆÁ7BdÙî4UÙ%T4¥UC“v6ÜB◊fˆñ6R÷6∆ó2s∞¶6ˆÁ7BdÙî4UÙdı$‘E3◊∞¢vVFñÚ˜vV&“s¢wvV&“r¬vVFñÚˆˆvrs¢vˆvrr¬vVFñÚˆ◊Bs¢v”Fpß”∞¶6ˆÁ7BdÙî4UÙƒî‘ïC”R£#B£#C∞¶gVÊ7Fñˆ‚&V∆V6Ufˆñ6U∆ñW"ÜVFñÚó∞¢VFñÚÁW6RÇì∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬ÜVFñÚÁ7&2ì∞¢VFñÚÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞ß–¶7ñÊ2gVÊ7Fñˆ‚∆ïfˆñ6T6∆óÜ'WGFˆ‚∆∆ˆr«Fá&VBó∞¢6ˆÁ7BñC÷'WGFˆ‚ÊFF6WBÁ∆ïfˆñ6S∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBì∞¢ñbÇ÷W76vSÚÁfˆñ6U˜Fá«∆÷W76vRÁVÁ6VÁEˆG««7FFRÊ7FófUFá&VB”◊Fá&VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrfˆñ6R6∆ó(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“ÖdÙî4UÙ%T4¥UBíÊF˜vÊ∆ˆBÜ÷W76vRÁfˆñ6U˜FÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ∆ˆrÊó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊Fá&VG«¿¢7FFRÊ÷W76vW2Á6ˆ÷RÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ñBbbóFV“ÁVÁ6VÁEˆBíó&WGW&„∞¢6ˆÁ7BF&vWC÷∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊∆í◊fˆñ6S“"r¥552ÊW66RÜñBí≤r%“rì∞¢ñbÇF&vWBó&WGW&„∞¢6ˆÁ7BVFñÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvVFñÚrì∞¢VFñÚÊ6ˆÁG&ˆ«3◊G'VS∞¢VFñÚÁ&V∆ˆC“v÷WFFFs∞¢VFñÚÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬ufˆñ6R6∆órì∞¢VFñÚÊFF6WBÁfˆñ6T÷W76vS÷ñC∞¢6ˆÁ7BWáFVÁ6ñˆ„÷÷W76vRÁfˆñ6U˜FÇÁ7∆óBÇr‚ríÁ˜ÇíÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7B÷ñ÷S‘ˆ&¶V7BÊ∂Wó2ÖdÙî4UÙdı$‘E2íÊfñÊBáGóS”ÂdÙî4UÙdı$‘E5∑GóU”””÷WáFVÁ6ñˆ‚ì∞¢VFñÚÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬Ü÷ñ÷SˆÊWr&∆ˆ"Ö∂FF“«∑GóS¶÷ñ÷W“ì¶FFì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆ñ&6≤s∑÷6F6ÇÜRó∑◊–¢VFñÚÊ◊WFVC÷f«6S∂VFñÚÁfˆ«V÷S”∞¢«ïvó&VDVFñÚÜVFñÚì∞¢VFñÚÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∑Fˆ7BÇuFÜó2fˆñ6R6∆ó6˜V∆BÊ˜B&RFV6ˆFVB‚G'í&V6˜&FñÊrÊWr6∆ó‚rì∑“«∂ˆÊ6SßG'VW“ì∞¢F&vWBÁ&W∆6UvóFÇÜVFñÚì∞¢G'ó∂vóBVFñÚÁ∆íÇì∑÷6F6ÇÜW'"ó∑Fˆ7BÜW'"ÊÊ÷S””“tÊ˜D∆∆˜vVDW'&˜"sÚuF∆íˆ‚FÜRVFñÚ∆ñW"FÚ∆ó7FV‚‚s¢ufˆñ6R∆ñ&6≤fñ∆VB‚F∆íFÚ&WG'í‚rì∑–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ'WGFˆ‚Êó46ˆÊÊV7FVBó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“~)kb∆ífˆñ6R6∆ós∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢–ß–¶gVÊ7Fñˆ‚GF6Öfˆñ6U&V6˜&FW"áÊV¬∆∆ˆr«Fá&VBó∞¢6ˆÁ7B&V6˜&C◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊&V6˜&B◊fˆñ6U“rì∞¢6ˆÁ7B7FGW3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊fˆñ6R◊7FGW5“rì∞¢6ˆÁ7B&WfñWs◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊fˆñ6R◊&WfñWu“rì∞¢6ˆÁ7B∆ñW#◊&WfñWrÁVW'ï6V∆V7F˜"ÇvVFñÚrì∞¢∆ñW"ÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∑7FGW2ÁFWáD6ˆÁFVÁC“tVFñÚ&WfñWr6˜V∆BÊ˜B&R∆ñVB‚Fó66&BÊB&V6˜&Bvñ‚‚s∑“ì∞¢6ˆÁ7B6VÊC◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF◊6VÊB◊fˆñ6U“rì∞¢6ˆÁ7BFó66&C◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷Fó66&B◊fˆñ6U“rì∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆÊÊV7FVC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢∆WB&V6˜&FW#÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷V˜WC÷ÁV∆¬∆G&gC÷ÁV∆√∞¢6ˆÁ7B&V∆V6T÷ñ3“Çì”Á∞¢6∆V%Fñ÷V˜WBáFñ÷V˜WBì∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢7G&V”÷ÁV∆√∞¢”∞¢6ˆÁ7B6∆V$G&gC“Çì”Á∞¢ñbÜG&gBïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬ÜG&gBÁ&WfñWrì∞¢∆ñW"ÁW6RÇì∞¢∆ñW"Á&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢G&gC÷ÁV∆√∞¢&WfñWrÊÜñFFV„◊G'VS∞¢”∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáÊV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró&V6˜&FW"Á7F˜Çì∞¢&V∆V6T÷ñ2Çì∞¢6∆V$G&gBÇì∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬ÇvVFñı∂FF◊fˆñ6R÷÷W76vU“ríÊf˜$V6Çá&V∆V6Ufˆñ6U∆ñW"ì∞¢“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÇBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VW“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊∆í◊fˆñ6U“rì∞¢ñbÜ'WGFˆ‚bb'WGFˆ‚ÊFó6&∆VBófˆñB∆ïfˆñ6T6∆óÜ'WGFˆ‚∆∆ˆr«Fá&VBì∞¢“ì∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñ«¬vñÊF˜r‰÷VFñ&V6˜&FW"ó∞¢&V6˜&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“ufˆñ6R&V6˜&FñÊró2VÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚s∞¢–¢&V6˜&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró∞¢&V6˜&BÊFó6&∆VC◊G'VS∞¢&V6˜&FW"Á7F˜Çì∞¢&WGW&„∞¢–¢&V6˜&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆∆˜r÷ñ7&˜ÜˆÊR66W72FÚ&V6˜&B‚s∞¢G'ó∞¢∆ñW"ÁW6RÇì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆í÷ÊB◊&V6˜&Bs∑÷6F6ÇÜRó∑◊–¢7G&V”÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VW“ì∞¢ñbÇ7G&V“ÊvWDVFñıG&6∑2ÇíÁ6ˆ÷RáG&6≥”ÁG&6≤ÊVÊ&∆VBbgG&6≤Á&VGï7FFS””“v∆ófRríóFá&˜rÊWrW'&˜"ÇtÊÚ7FófR÷ñ7&˜ÜˆÊRG&6≤rì∞¢ñbÇ6ˆÊÊV7FVBÇíó∑&V∆V6T÷ñ2Çì∑&WGW&„∑–¢6ˆÁ7B&VfW'&VC’≤vVFñÚˆ◊Br¬vVFñÚ˜vV&”∂6ˆFV73÷˜W2r¬vVFñÚˆˆvs∂6ˆFV73÷˜W2u“ÊfñÊBáGóS”‰÷VFñ&V6˜&FW"Êó5GóU7W˜'FVBáGóRíì∞¢&V6˜&FW#÷ÊWr÷VFñ&V6˜&FW"á7G&V“«&VfW'&VC˜∂÷ñ÷UGóSß&VfW'&VG”ßVÊFVfñÊVBì∞¢6ˆÁ7B6áVÊ∑3’µ”∞¢∆WBfñ∆VC÷f«6S∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"ÇvFFfñ∆&∆Rr∆WfVÁC”Á∂ñbÜWfVÁBÊFFÁ6ó¶Rñ6áVÊ∑2ÁW6ÇÜWfVÁBÊFFì∑“ì∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∞¢fñ∆VC◊G'VS∑&V∆V6T÷ñ2Çì∞¢ñbÜ6ˆÊÊV7FVBÇíó∑&V6˜&BÁFWáD6ˆÁFVÁC“u&V6˜&Bfˆñ6R6∆ós∑&V6˜&BÊFó6&∆VC÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6˜&FñÊrfñ∆VB‚G'ívñ‚‚s∑–¢“«∂ˆÊ6SßG'VW“ì∞¢&V6˜&FW"ÊFDWfVÁD∆ó7FVÊW"Çw7F˜r¬Çì”Á∞¢6ˆÁ7B&V6˜&FVD÷ñ÷S◊&V6˜&FW#ÚÊ÷ñ÷UGóS∞¢&V∆V6T÷ñ2Çì∞¢&V6˜&FW#÷ÁV∆√∞¢ñbÇ6ˆÊÊV7FVBÇó«∆fñ∆VBó&WGW&„∞¢6ˆÁ7B÷ñ÷S“Ü6áVÊ∑5≥”ÚÁGóW««&V6˜&FVD÷ñ÷W««&VfW'&VG«¬rríÁ7∆óBÇs≤rï≥“ÁFÙ∆˜vW$66RÇì∞¢6ˆÁ7BWáFVÁ6ñˆ„’dÙî4UÙdı$‘E5∂÷ñ÷U”∞¢6ˆÁ7B6∆ó÷ÊWr&∆ˆ"Ü6áVÊ∑2«∑GóS¶÷ñ÷W“ì∞¢&V6˜&BÁFWáD6ˆÁFVÁC“u&V6˜&Bfˆñ6R6∆ós∞¢ñbÇWáFVÁ6ñˆÁ«¬6∆óÁ6ó¶W«∆6∆óÁ6ó¶SÂdÙî4UÙƒî‘ïBó∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“uFÜó2&V6˜&FñÊr6˜V∆BÊ˜B&RW6VB‚G'í6Ü˜'FW"6∆ó‚s∞¢&WGW&„∞¢–¢G&gC◊∂6∆ó«&WfñWs•U$¬Ê7&VFTˆ&¶V7EU$¬Ü6∆óí«FÉßFá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ‚«W∆ˆFVC¶f«6W”∞¢∆ñW"Ê◊WFVC÷f«6S∑∆ñW"Áfˆ«V÷S”∞¢∆ñW"Á7&3÷G&gBÁ&WfñWs∑∆ñW"Ê∆ˆBÇì∞¢ñbÜÊfñvF˜"ÊVFñı6W76ñˆ‚ó∑G'ó∂ÊfñvF˜"ÊVFñı6W76ñˆ‚ÁGóS“w∆ñ&6≤s∑÷6F6ÇÜRó∑◊–¢&WfñWrÊÜñFFV„÷f«6S∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WfñWrñ˜W"fˆñ6R6∆ó&Vf˜&R6VÊFñÊr‚s∞¢“«∂ˆÊ6SßG'VW“ì∞¢&V6˜&FW"Á7F'BÇì∞¢&V6˜&BÁFWáD6ˆÁFVÁC“u7F˜&V6˜&FñÊrs∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&V6˜&FñÊr+rWFÚc6V6ˆÊG2s∞¢Fñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”Á∞¢ñbá&V6˜&FW#ÚÁ7FFS””“w&V6˜&FñÊrró∑&V6˜&BÊFó6&∆VC◊G'VS∑&V6˜&FW"Á7F˜Çì∑–¢“√cì∞¢÷6F6ÇÜW'&˜"ó∞¢&V∆V6T÷ñ2Çì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜"ÊÊ÷S””“tÊ˜D∆∆˜vVDW'&˜"sÚt÷ñ7&˜ÜˆÊR66W72v2FVÊñVB‚s¢t6˜V∆BÊ˜B7F'B&V6˜&FñÊr‚s∞¢–¢–¢“ì∞¢Fó66&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∞¢6∆V$G&gBÇì∞¢7FGW2ÁFWáD6ˆÁFVÁC“rs∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢“ì∞¢6VÊBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∞¢ñbÇG&gG««6VÊBÊFó6&∆VG«¬6ˆÊÊV7FVBÇó«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7B6∆ó÷G&gC∞¢6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊrfˆñ6R6∆ó(
bs∞¢G'ó∞¢ñbÇ6∆óÁW∆ˆFVBó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“ÖdÙî4UÙ%T4¥UBíÁW∆ˆBÜ6∆óÁFÇ∆6∆óÊ6∆ó«∂6ˆÁFVÁEGóS¶6∆óÊ6∆óÁGóR«W6W'C¶f«6W“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6∆óÁW∆ˆFVC◊G'VS∞¢–¢ñbÇ6ˆÊÊV7FVBÇíó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ï˜fˆñ6Uˆ6∆ór«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶6∆óÁFá“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜRfˆñ6R6∆óv26VÁB‚rì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢6∆V$G&gBÇì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC“ufˆñ6R6∆ó6VÁB‚s∞¢6ˆÁ7BGF6Ü÷VÁG3◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB÷GF6Ü÷VÁG2rì∂ñbÜGF6Ü÷VÁG2ñGF6Ü÷VÁG2Ê˜V„÷f«6S∞¢&V6˜&BÊFó6&∆VC÷f«6S∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ6ˆÊÊV7FVBÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B6VÊBfˆñ6R6∆ó‚r∂W'&˜%FWáBÜW'&˜"ì∑6VÊBÊfˆ7W2Çì∑–¢÷fñÊ∆«ó∑6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢“ì∞ß–¶6ˆÁ7B4ÑEÙî‘tUÙ%T4¥UC“v6ÜB÷ñ÷vW2s∞¶6ˆÁ7B4ÑEÙî‘tUıEïU3◊≤vñ÷vRˆßVrs¢vßrr¬vñ÷vR˜Êrs¢wÊrr¬vñ÷vR˜vV's¢wvV'r¬vñ÷vRˆvñbs¢vvñbw”∞¶6ˆÁ7B4ÑEÙî‘tUÙƒî‘ïC”£#B£#C∞†¶gVÊ7Fñˆ‚6ÜDñ÷vT∆&V¬áFÇó∞¢&WGW&‚FÇÊVÊG5vóFÇÇrÊvñbrìÚttîbs¢wÜ˜FÚs∞ß–¶gVÊ7Fñˆ‚&V∆V6T6ÜDñ÷vRÜÊˆFRó∞¢6ˆÁ7Bñ÷vS÷ÊˆFRÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢ñbÜñ÷vRïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬Üñ÷vRÁ7&2ì∞ß–¶gVÊ7Fñˆ‚GF6Ñ6ÜDñ÷vW2áÊV¬∆∆ˆr«Fá&VBó∞¢6ˆÁ7Bñ6≥◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊ñ6≤÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7BñÁWC◊ÊV¬ÁVW'ï6V∆V7F˜"ÇvñÁWBrì∞¢6ˆÁ7B7FGW3◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B&WfñWs◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB÷ñ÷vR◊&WfñWu“rì∞¢6ˆÁ7Bñ÷vS◊&WfñWrÁVW'ï6V∆V7F˜"Çvñ÷rrì∞¢6ˆÁ7B6VÊC◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF◊6VÊB÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7BFó66&C◊&WfñWrÁVW'ï6V∆V7F˜"Çu∂FF÷Fó66&B÷6ÜB÷ñ÷vU“rì∞¢6ˆÁ7Bf˜&”◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB◊vñÊF˜rrìÚÁVW'ï6V∆V7F˜"Çr6÷W76vTf˜&“rì∞¢6ˆÁ7BW6W#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B6ˆÊÊV7FVC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W#∞¢∆WBG&gC÷ÁV∆√∞¢6ˆÁ7B6∆V$G&gC“Çì”Á∞¢ñbÜG&gBïU$¬Á&Wfˆ∂Tˆ&¶V7EU$¬Üñ÷vRÁ7&2ì∞¢ñ÷vRÁ&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢G&gC÷ÁV∆√∞¢&WfñWrÊÜñFFV„◊G'VS∞¢”∞¢6ˆÁ7BVWVS÷ÊWr6WBÇì∞¢∆WB7FófTF˜vÊ∆ˆG3”∞¢gVÊ7Fñˆ‚VÁVWVRÜÊˆFR«&ñ˜&óGì÷f«6Ró∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVBó&WGW&„∞¢ñbá&ñ˜&óGíó∑VWVRÊFV∆WFRÜÊˆFRì∂6ˆÁ7B&W7C’≤‚‚ÁVWVU”∑VWVRÊ6∆V"Çì∑VWVRÊFBÜÊˆFRì∑&W7BÊf˜$V6ÇÜóFV””ÁVWVRÊFBÜóFV“íì∑–¢V«6RVWVRÊFBÜÊˆFRì∞¢G&ñ‚Çì∞¢–¢gVÊ7Fñˆ‚G&ñ‚Çó∞¢vÜñ∆RÜ6ˆÊÊV7FVBÇíbf7FófTF˜vÊ∆ˆG3√2bgVWVRÁ6ó¶Ró∞¢6ˆÁ7BÊˆFS◊VWVRÁf«VW2ÇíÊÊWáBÇíÁf«VS∑VWVRÊFV∆WFRÜÊˆFRì∞¢ñbÇÊˆFRÊó46ˆÊÊV7FVBñ6ˆÁFñÁVS∞¢7FófTF˜vÊ∆ˆG2≤≥∞¢fˆñB∆ˆBÜÊˆFRíÊfñÊ∆«íÇÇì”Á∂7FófTF˜vÊ∆ˆG2“”∂G&ñ‚Çì∑“ì∞¢–¢–¢6ˆÁ7B∆ˆC÷7ñÊ2ÊˆFS”Á∞¢6ˆÁ7B'WGFˆ„÷ÊˆFRÁVW'ï6V∆V7F˜"Çv'WGFˆ‚rì∞¢6ˆÁ7B÷W76vS◊7FFRÊ÷W76vW2ÊfñÊBÜóFV””Â7G&ñÊrÜóFV“ÊñBì””÷ÊˆFRÊFF6WBÊ6ÜDñ÷vRì∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVG«¬'WGFˆÁ«∆'WGFˆ‚ÊFó6&∆VG«¬÷W76vSÚÊñ÷vU˜Fá«∆÷W76vRÁVÁ6VÁEˆBó&WGW&„∞¢6ˆÁ7B7Fñ6∂W#÷÷W76vRÊ&ˆGì””“t7W7Fˆ“7Fñ6∂W"s∞¢6ˆÁ7B∆&V√◊7Fñ6∂W#Úw7Fñ6∂W"s¶6ÜDñ÷vT∆&V¬Ü÷W76vRÊñ÷vU˜FÇì∞¢'WGFˆ‚ÊFF6WBÊGFV◊FVC“wG'VRs∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrr∂∆&V¬≤~(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÊF˜vÊ∆ˆBÜ÷W76vRÊñ÷vU˜FÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ6ˆÊÊV7FVBÇó«¬ÊˆFRÊó46ˆÊÊV7FVBó&WGW&„∞¢6ˆÁ7B&V6VófVC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñ÷rrì∞¢&V6VófVBÊFV6ˆFñÊs“v7ñÊ2s∞¢&V6VófVBÊ«C◊7Fñ6∂W#Út7W7Fˆ“7Fñ6∂W"s¶∆&V√””“ttîbsÚtÊñ÷FVBtîbs¢uÜ˜FÚGF6Ü÷VÁBs∞¢ñbá7Fñ6∂W"ó∑&V6VófVBÁ7Gñ∆RÊ÷ÖvñGFÉ“sCGÇs∑&V6VófVBÁ7Gñ∆RÊ÷ÑÜVñváC“sCGÇs∑&V6VófVBÁ7Gñ∆RÊˆ&¶V7DfóC“v6ˆÁFñ‚s∑–¢&V6VófVBÊFDWfVÁD∆ó7FVÊW"ÇvW'&˜"r¬Çì”Á∞¢U$¬Á&Wfˆ∂Tˆ&¶V7EU$¬á&V6VófVBÁ7&2ì∞¢ñbá&V6VófVBÊó46ˆÊÊV7FVBó∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&WG'ír∂∆&V√∞¢&V6VófVBÁ&W∆6UvóFÇÜ'WGFˆ‚ì∞¢–¢“«∂ˆÊ6SßG'VW“ì∞¢6ˆÁ7BÊV$&˜GFˆ”÷∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC√É∞¢&V6VófVBÊFDWfVÁD∆ó7FVÊW"Çv∆ˆBr¬Çì”Á∞¢ñbÜÊV$&˜GFˆ“bg&V6VófVBÊó46ˆÊÊV7FVBbf∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC«&V6VófVBÊˆfg6WDÜVñváB≥Éñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢“«∂ˆÊ6SßG'VW“ì∞¢&V6VófVBÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬ÜFFì∞¢'WGFˆ‚Á&W∆6UvóFÇá&V6VófVBì∞¢÷6F6ÇÜW'&˜"ó∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&WG'ír∂∆&V√∞¢–¢”∞¢6ˆÁ7Bfó6ñ&∆S÷ÊWrñÁFW'6V7Fñˆ‰ˆ'6W'fW"ÜVÁG&ñW3”Á∞¢f˜"Ü6ˆÁ7BVÁG'íˆbVÁG&ñW2ó∞¢ñbÜVÁG'íÊó4ñÁFW'6V7FñÊró∑fó6ñ&∆RÁVÊˆ'6W'fRÜVÁG'íÁF&vWBì∂VÁVWVRÜVÁG'íÁF&vWBì∑–¢–¢“«∑&ˆ˜C¶∆ˆw“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6ÜB÷ñ÷vW2◊&VÊFW&VBr¬Çì”Á∞¢fó6ñ&∆RÊFó66ˆÊÊV7BÇì∞¢ñbávó&VD6ÜDFó7∆ï&Vg2ÇíÊ÷VFñ””“v÷ÁV¬ró∑VWVRÊ6∆V"Çì∑&WGW&„∑–¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“'WGFˆ„¶Ê˜BÉ¶Fó6&∆VBíríÊf˜$V6ÇÜ'WGFˆ„”Á∞¢ñbÇ'WGFˆ‚ÊFF6WBÊGFV◊FVBófó6ñ&∆RÊˆ'6W'fRÜ'WGFˆ‚Á&VÁDV∆V÷VÁBì∞¢“ì∞¢“ì∞¢∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BÊˆFS÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷6ÜB÷ñ÷vU“'WGFˆ‚rìÚÁ&VÁDV∆V÷VÁC∞¢ñbÜÊˆFRñVÁVWVRÜÊˆFR«G'VRì∞¢“ì∞¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∞¢ñbáÊV¬Êó46ˆÊÊV7FVBó&WGW&„∞¢ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∞¢fó6ñ&∆RÊFó66ˆÊÊV7BÇì∞¢VWVRÊ6∆V"Çì∞¢6∆V$G&gBÇì∞¢∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷ñ÷vU“ríÊf˜$V6Çá&V∆V6T6ÜDñ÷vRì∞¢“ì∞¢ˆ'6W'fW"Êˆ'6W'fRÇBÇwfñWrrí«∂6Üñ∆D∆ó7CßG'VW“ì∞¢ñ6≤ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÊñÁWBÊ6∆ñ6≤Çíì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∞¢6ˆÁ7Bfñ∆S÷ñÁWBÊfñ∆W5≥”∞¢ñÁWBÁf«VS“rs∞¢ñbÇfñ∆Ró&WGW&„∞¢6ˆÁ7BWáFVÁ6ñˆ„‘4ÑEÙî‘tUıEïU5∂fñ∆RÁGóU”∞¢ñbÇWáFVÁ6ñˆÁ«¬fñ∆RÁ6ó¶W«∆fñ∆RÁ6ó¶S‰4ÑEÙî‘tUÙƒî‘ïBó∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R•r¬‰r¬vV%¬˜"tîbWFÚ‘"‚s∞¢&WGW&„∞¢–¢6∆V$G&gBÇì∞¢G&gC◊∂fñ∆R«FÉßFá&VB≤rÚr∑W6W"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ‚«W∆ˆFVC¶f«6W”∞¢ñ÷vRÁ7&3’U$¬Ê7&VFTˆ&¶V7EU$¬Üfñ∆Rì∞¢&WfñWrÊÜñFFV„÷f«6S∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WfñWrñ˜W"r∂6ÜDñ÷vT∆&V¬ÜG&gBÁFÇí≤r‚F6VÊB˜"6VÊBGF6Ü÷VÁB‚FWáBó2˜FñˆÊ¬ÊB7Fó2ñ‚ñ˜W"G&gB‚s∞¢“ì∞¢Fó66&BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∂6∆V$G&gBÇì∑7FGW2ÁFWáD6ˆÁFVÁC“rs∑ñ6≤Êfˆ7W2Çì∑“ì∞¢7ñÊ2gVÊ7Fñˆ‚6VÊDGF6Ü÷VÁBÇó∞¢ñbÇG&gG«¬6ˆÊÊV7FVBÇó««6VÊBÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7BGF6Ü÷VÁC÷G&gC∞¢6ˆÁ7B∆&V√÷6ÜDñ÷vT∆&V¬ÜGF6Ü÷VÁBÁFÇì∞¢ñ6≤ÊFó6&∆VC◊6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6VÊFñÊrr∂∆&V¬≤~(
bs∞¢G'ó∞¢ñbÇGF6Ü÷VÁBÁW∆ˆFVBó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEÙî‘tUÙ%T4¥UBíÁW∆ˆBÜGF6Ü÷VÁBÁFÇ∆GF6Ü÷VÁBÊfñ∆R«∂6ˆÁFVÁEGóS¶GF6Ü÷VÁBÊfñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢GF6Ü÷VÁBÁW∆ˆFVC◊G'VS∞¢–¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çw6VÊEˆ◊ïˆ6ÜEˆñ÷vRr«∑˜Fá&VEˆñCßFá&VB«˜FÉ¶GF6Ü÷VÁBÁFá“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7B6VÁC‘'&íÊó4'&íÜFFìˆFF≥”¶FF∞¢ñbÇ6VÁCÚÊñBóFá&˜rÊWrW'&˜"Çt6˜V∆BÊ˜B6ˆÊfó&“FÜRGF6Ü÷VÁBv26VÁB‚rì∞¢ñbÜ6ˆÊÊV7FVBÇíó∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"w’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢6∆V$G&gBÇì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷∆&V√””“ttîbsÚttîb6VÁB‚s¢uÜ˜FÚ6VÁB‚s∞¢6ˆÁ7BGF6Ü÷VÁG3◊ÊV¬Ê6∆˜6W7BÇrÊ6ÜB÷GF6Ü÷VÁG2rì∂ñbÜGF6Ü÷VÁG2ñGF6Ü÷VÁG2Ê˜V„÷f«6S∞¢ñ6≤ÊFó6&∆VC÷f«6S∞¢ñ6≤Êfˆ7W2Çì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜ6ˆÊÊV7FVBÇíó7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B6VÊBr∂∆&V¬≤r‚r∂W'&˜%FWáBÜW'&˜"ì∞¢÷fñÊ∆«ó∑ñ6≤ÊFó6&∆VC◊6VÊBÊFó6&∆VC÷Fó66&BÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–¢–¢6VÊBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«6VÊDGF6Ü÷VÁBì∞¢ñbÜf˜&“ñf˜&“Á6VÊEVÊFñÊt6ÜDñ÷vS“Çì”Á∞¢ñbÇG&gBó&WGW&‚f«6S∞¢fˆñB6VÊDGF6Ü÷VÁBÇì∞¢&WGW&‚G'VS∞¢”∞ß–¶gVÊ7Fñˆ‚WFFT6ÜE&V¶ˆñ‰'WGFˆ‚Çó∞¢6ˆÁ7B'WGFˆ„“BÇ&ñÁfóFUVW$'F‚"ì∞¢ñbÇ'WGFˆ‚ó&WGW&„∞¢6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBí«VW#◊Fá&VCÚÁ&V¶ˆñÂVW#∞¢'WGFˆ‚ÊÜñFFV„“VW#∞¢ñbÇVW"ó∂FV∆WFR'WGFˆ‚ÊFF6WBÁVW$ñC∑&WGW&„∑–¢ñbÜ'WGFˆ‚ÊFF6WBÁVW$ñC””◊VW"ÊñBó&WGW&„∞¢'WGFˆ‚ÊFF6WBÁVW$ñC◊VW"ÊñC∞¢'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“$ñÁfóFR"∑VW"ÁW6W&Ê÷R≤"FÚ6ÜB#∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFá&VBÊñBí≤"ˆñÁfóFR"¬%ı5B"«∑W6W%ˆñCßVW"ÊñG“ì∞¢Fˆ7Bá&W7V«BÁVÊFñÊsÚ$6ÜB&WVW7B«&VGíVÊFñÊr‚#¢$ñÁfóFFñˆ‚6VÁB‚FÜWí6‚&V¶ˆñ‚gFW"66WFñÊr‚"ì∞¢÷6F6ÇÜW'&˜"ó∞¢Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–¶∆WB6ÜEfñWw˜'EvñGFÉ”∆6ÜEfñWw˜'E&W7DÜVñváC”∞¶gVÊ7Fñˆ‚vó&VEvF6Ñ6ÜDÜVñváBáF˜«fñWw˜'EF˜∆ÜVñváB∆Fˆ6∑2ó∞¢6ˆÁ7B&˜GFˆ”◊fñWw˜'EF˜∂ÜVñváC∞¢∆WB∆ñ÷óC÷&˜GFˆ”∞¢f˜"Ü6ˆÁ7BFˆ6≤ˆbFˆ6∑2ó∞¢ñbÜFˆ6≤ÊÜVñváC„bfFˆ6≤ÁvñGFÉ„bfFˆ6≤ÁF˜„◊fñWw˜'EF˜∂ÜVñváBÛ"bfFˆ6≤ÁF˜∆&˜GFˆ“bfFˆ6≤Ê&˜GFˆ”„÷&˜GFˆ“”ñ∆ñ÷óC‘÷FÇÊ÷ñ‚Ü∆ñ÷óB∆Fˆ6≤ÁF˜ì∞¢–¢&WGW&‚÷FÇÊ÷ÇÉƒ÷FÇÊf∆ˆ˜"Ü∆ñ÷óB‘÷FÇÊ÷ÇáfñWw˜'EF˜«F˜ííì∞ß–¶gVÊ7Fñˆ‚WFFUvF6Ñ6ÜDÜVñváBÜ6ÜB«fñWw˜'B«vñGFÇ∆ÜVñváB∆Ê˜&÷≈66∆Ró∞¢ñbÇÊ˜&÷≈66∆W««vñGFÉ„Có«¬6ÜBÁVW'ï6V∆V7F˜"Çr7vó&VEvF6Ö'Gì¶Ê˜BÖ∂ÜñFFVÂ“≈∂FF◊FÜVFW%“í∂FF◊vF6Ç◊ÊV≈”¶Ê˜BÖ∂ÜñFFVÂ“író«∆6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB÷∂Wñ&ˆ&B÷˜V‚ríó∞¢6ÜBÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vF6Ç÷6ÜB÷ÜVñváBrì∑&WGW&„∞¢–¢6ˆÁ7BFˆ6∑3‘'&íÊg&ˆ“ÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬Çr6‚ÁF'2¬66ˆ÷◊VÊóGîFˆ6≤¬66ˆ÷◊VÊóGï6V7FñˆÂF'2¬66ˆ÷◊VÊóGîÊfñvFñˆ‚rííÊ÷ÜÊˆFS”ÊÊˆFRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíì∞¢6ˆÁ7Bfñ∆&∆S◊vó&VEvF6Ñ6ÜDÜVñváBÜ6ÜBÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜«fñWw˜'CÚÊˆfg6WEF˜«√∆ÜVñváB∆Fˆ6∑2ì∞¢ñbÜfñ∆&∆S„ñ6ÜBÁ7Gñ∆RÁ6WE&˜W'GíÇr“◊vF6Ç÷6ÜB÷ÜVñváBr∆fñ∆&∆R≤wÇrì∞¢V«6R6ÜBÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊vF6Ç÷6ÜB÷ÜVñváBrì∞ß–¶gVÊ7Fñˆ‚WFFT6ÜD∂Wñ&ˆ&BÇó∞¢6ˆÁ7BfñWw˜'C◊vñÊF˜rÁfó7V≈fñWw˜'C∞¢6ˆÁ7BvñGFÉ◊fñWw˜'CÚÁvñGFá««vñÊF˜rÊñÊÊW%vñGFÇ∆ÜVñváC◊fñWw˜'CÚÊÜVñváG««vñÊF˜rÊñÊÊW$ÜVñváC∞¢6ˆÁ7Bfˆ7W6VC“BÇv÷W76vT&ˆGíríbfFˆ7V÷VÁBÊ7FófTV∆V÷VÁC””“BÇv÷W76vT&ˆGírì∞¢6ˆÁ7BÊ˜&÷≈66∆S“fñWw˜'G«ƒ÷FÇÊ'2áfñWw˜'BÁ66∆R”ì√„S∞¢ñbÜÊ˜&÷≈66∆Ró∞¢ñbÑ÷FÇÊ'2ávñGFÇ÷6ÜEfñWw˜'EvñGFÇì„#Bó∂6ÜEfñWw˜'EvñGFÉ◊vñGFÉ∂6ÜEfñWw˜'E&W7DÜVñváC÷ÜVñváC∑–¢ñbÇfˆ7W6VBñ6ÜEfñWw˜'E&W7DÜVñváC÷ÜVñváC∞¢V«6R6ÜEfñWw˜'E&W7DÜVñváC‘÷FÇÊ÷ÇÜ6ÜEfñWw˜'E&W7DÜVñváB∆ÜVñváBì∞¢–¢6ˆÁ7B6ÜC“BÇwfñWrrìÚÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜rrì∞¢ñbÇ6ÜBó&WGW&„∞¢6ˆÁ7BvF6ÖÊV√÷6ÜBÁVW'ï6V∆V7F˜"Çr7vó&VEvF6Ö'Gì¶Ê˜BÖ∂ÜñFFVÂ“í∂FF◊vF6Ç◊ÊV≈”¶Ê˜BÖ∂ÜñFFVÂ“írì∞¢ÚÚˆÊ«í7FófFRGóñÊr÷ˆFRf˜"&V¬fñWw˜'B6ˆÁG&7Fñˆ‚¬Ê˜B&WFñÊVBfˆ7W0¢ÚÚgFW"FÜRîı2∂Wñ&ˆ&Bó2Fó6÷ó76VB‚G&6≤FÜR&R÷∂Wñ&ˆ&Bfó6ñ&∆RÜVñváB‡¢6ˆÁ7B∂Wñ&ˆ&Efó6ñ&∆S÷fˆ7W6VBbfÊ˜&÷≈66∆Rbd÷FÇÊ÷ÇávñÊF˜rÊñÊÊW$ÜVñváB÷ÜVñváB∆6ÜEfñWw˜'E&W7DÜVñváB÷ÜVñváBì„∞¢6ˆÁ7BvF6ÖGóñÊs÷∂Wñ&ˆ&Efó6ñ&∆RbbvF6ÖÊV¬bgvñGFÉ√”CíbbÜ÷F6Ñ÷VFñÇráˆñÁFW#¶6ˆ'6RíríÊ÷F6ÜW7««vñGFÉ√”cì∞¢6ˆÁ7B∂Wñ&ˆ&D˜V„◊vF6ÖGóñÊw«¬Ü∂Wñ&ˆ&Efó6ñ&∆RbgvñGFÉ√”cì∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢6ˆÁ7BÊV$&˜GFˆ”÷∆ˆrbf∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC√É∞¢6ˆÁ7Bˆ∆EF˜÷∆ˆsÚÁ67&ˆ∆≈F˜«v4˜V„÷6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB÷∂Wñ&ˆ&B÷˜V‚rí«v5vF6ÖGóñÊs÷6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB◊vF6Ç◊GóñÊrrì∞¢ñbÜ∂Wñ&ˆ&D˜V‚ó∞¢6ÜBÁ7Gñ∆RÁ6WE&˜W'GíÇr“÷6ÜB◊fñWw˜'B◊F˜r¬áfñWw˜'CÚÊˆfg6WEF˜«√í≤wÇrì∞¢6ÜBÁ7Gñ∆RÁ6WE&˜W'GíÇr“÷6ÜB◊fñWw˜'B÷ÜVñváBrƒ÷FÇÊf∆ˆ˜"ÜÜVñváBí≤wÇrì∞¢–¢6ÜBÊ6∆74∆ó7BÁFˆvv∆RÇv6ÜB÷∂Wñ&ˆ&B÷˜V‚r∆∂Wñ&ˆ&D˜V‚ì∞¢6ÜBÊ6∆74∆ó7BÁFˆvv∆RÇv6ÜB◊vF6Ç◊GóñÊrr«vF6ÖGóñÊrì∞¢WFFUvF6Ñ6ÜDÜVñváBÜ6ÜB«fñWw˜'B«vñGFÇ∆ÜVñváB∆Ê˜&÷≈66∆Rì∞¢ñbávF6ÖGóñÊr”◊v5vF6ÖGóñÊró∞¢&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”Á∞¢ñbÇ6ÜBÊó46ˆÊÊV7FVG«∆6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB◊vF6Ç◊GóñÊrrí”◊vF6ÖGóñÊró&WGW&„∞¢6ÜBÁ67&ˆ∆≈F˜◊vF6ÖGóñÊsˆ6ÜBÁ67&ˆ∆ƒÜVñváC£∞¢“ì∞¢–¢ñbÜ∆ˆrbf∂Wñ&ˆ&D˜V‚”◊v4˜V‚ó∞¢∆ˆrÁ67&ˆ∆≈F˜÷ÊV$&˜GFˆ”ˆ∆ˆrÁ67&ˆ∆ƒÜVñváC¶ˆ∆EF˜∞¢&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”Á∂ñbÜ∆ˆrÊó46ˆÊÊV7FVBbf6ÜBÊ6∆74∆ó7BÊ6ˆÁFñÁ2Çv6ÜB÷∂Wñ&ˆ&B÷˜V‚rì””÷∂Wñ&ˆ&D˜V‚ñ∆ˆrÁ67&ˆ∆≈F˜÷ÊV$&˜GFˆ”ˆ∆ˆrÁ67&ˆ∆ƒÜVñváC¶ˆ∆EF˜∑“ì∞¢–ß–¶∆WBvó&VD∂Wñ&ˆ&Dg&÷S÷ÁV∆√∞¶gVÊ7Fñˆ‚VWVUvó&VD∂Wñ&ˆ&EWFFRÇó∞¢ñbávó&VD∂Wñ&ˆ&Dg&÷R”÷ÁV∆¬ó&WGW&„∞¢vó&VD∂Wñ&ˆ&Dg&÷S◊&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”Á∑vó&VD∂Wñ&ˆ&Dg&÷S÷ÁV∆√∑WFFT6ÜD∂Wñ&ˆ&BÇì∑“ì∞ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«VWVUvó&VD∂Wñ&ˆ&EWFFRì∞ßvñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw&W6ó¶Rr«VWVUvó&VD∂Wñ&ˆ&EWFFRì∞ßvñÊF˜rÁfó7V≈fñWw˜'CÚÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r«VWVUvó&VD∂Wñ&ˆ&EWFFRì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6ñ‚r∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWBÊñC””“v÷W76vT&ˆGíróWFFT6ÜD∂Wñ&ˆ&BÇì∞ß“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W6˜WBr∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWBÊñC””“v÷W76vT&ˆGíró&WVW7DÊñ÷Fñˆ‰g&÷RáWFFT6ÜD∂Wñ&ˆ&Bì∞ß“ì∞ßWFFT6ÜD∂Wñ&ˆ&BÇì∞†¶gVÊ7Fñˆ‚6ÜDG&gD∂WíáW6W"«Fá&VBó∑&WGW&‚wvó&VC¶6ÜB÷G&gC¢r∑W6W"≤s¢r∑Fá&VC∑–¶gVÊ7Fñˆ‚&VD6ÜDG&gBÜ∂Wíó∑G'ó∑&WGW&‚∆ˆ6≈7F˜&vRÊvWDóFV“Ü∂Wíó«¬rs∑÷6F6á∑&WGW&‚rs∑◊–¶gVÊ7Fñˆ‚w&óFT6ÜDG&gBÜ∂Wí«f«VRó∑G'ó∂ñbáf«VRÁG&ñ“Çíñ∆ˆ6≈7F˜&vRÁ6WDóFV“Ü∂Wí«f«VRì∂V«6R∆ˆ6≈7F˜&vRÁ&V÷˜fTóFV“Ü∂Wíì∑÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6ÜBG&gB7F˜&vRVÊfñ∆&∆Rr∆W'&˜"ì∑◊–¶gVÊ7Fñˆ‚&ñÊD6ÜDG&gBÜñÁWB«W6W"«Fá&VBó∞¢ñbÇñÁWG«¬W6W'«¬Fá&VBó&WGW&„∞¢6ˆÁ7B∂Wì÷6ÜDG&gD∂WíáW6W"«Fá&VBì∞¢ñÁWBÁf«VS◊&VD6ÜDG&gBÜ∂Wíì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr¬Çì”Áw&óFT6ÜDG&gBÜ∂Wí∆ñÁWBÁf«VRíì∞ß–¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGï6∆˜t÷ˆFRÜ6ˆ÷◊VÊóGíó∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇW6W$ñG«¬6ˆ÷◊VÊóGî6ˆÁFVÁEW&÷ó76ñˆ‰VÊ&∆VBÇw6∆˜uˆ÷ˆFRríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇ$6ˆ÷◊VÊóGí6∆˜r÷ˆFR"∆∆f˜&“6∆73“'6WGFñÊw2÷f˜&“#‡¢«6∆73“&ÜñÁB#Â6WG2Ü˜rˆgFV‚V6Ç÷V÷&W"6‚6VÊB÷W76vRñ‚V6ÇˆbFÜó26ˆ÷◊VÊóGû(	ó26ÜG2„¬˜‡¢∆∆&V¬6∆73“&fñV∆B#ÂFñ÷R&WGvVV‚÷W76vW3«6V∆V7BÊ÷S“&ñÁFW'f¬#‡¢∆˜Fñˆ‚f«VS“##‰ˆfc¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#R#„R6V6ˆÊG3¬ˆ˜Fñˆ„‡¢∆˜Fñˆ‚f«VS“##„6V6ˆÊG3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#3#„36V6ˆÊG3¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢∆∆&V¬6∆73“&fñV∆B#‰GW&Fñˆ„«6V∆V7BÊ÷S“&GW&Fñˆ‚#‡¢∆˜Fñˆ‚f«VS“#R#„R÷ñÁWFW3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#3#„3÷ñÁWFW3¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“#c#„Ü˜W#¬ˆ˜Fñˆ„‡¢¬˜6V∆V7C„¬ˆ∆&V√‡¢∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB"Fó6&∆VCÂ6fR6∆˜r÷ˆFS¬ˆ'WGFˆ„„«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#‰∆ˆFñÊ~(
c¬˜‡¢¬ˆf˜&”Êì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Ç&f˜&“"ì∞¢6ˆÁ7B∂ñÁFW'f¬∆GW&FñˆÁ”÷f˜&“ÊV∆V÷VÁG3∞¢6ˆÁ7B7V&÷óC÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∞¢6ˆÁ7B7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊W6W$ñBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñC∞¢6ˆÁ7BñÁC÷FF”Á∞¢ñÁFW'f¬Áf«VS’7G&ñÊrÜFFÊñÁFW'f≈˜6V6ˆÊG2ì∞¢GW&Fñˆ‚ÊFó6&∆VC“FFÊñÁFW'f≈˜6V6ˆÊG3∞¢7FGW2ÁFWáD6ˆÁFVÁC÷FFÊñÁFW'f≈˜6V6ˆÊG3Ú$7FófRVÁFñ¬"∂ÊWrFFRÜFFÊWáó&W5ˆBíÁFÙ∆ˆ6∆UFñ÷U7G&ñÊrÇì¢%6∆˜r÷ˆFRó2ˆfb‚#∞¢”∞¢ñÁFW'f¬ÊˆÊ6ÜÊvS“Çì”Á∂GW&Fñˆ‚ÊFó6&∆VC÷ñÁFW'f¬Áf«VS””“##∑”∞¢fˆñBÜ7ñÊ2Çì”Á∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç&6ˆ÷◊VÊóGï˜6∆˜uˆ÷ˆFU˜7FGW2"«∑ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGíÊñG“«∂vWCßG'VW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñÁBÜFFì∞¢7V&÷óBÊFó6&∆VC÷f«6S∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢“íÇì∞¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ7W'&VÁBÇó««7V&÷óBÊFó6&∆VBó&WGW&„∞¢7V&÷óBÊFó6&∆VC÷ñÁFW'f¬ÊFó6&∆VC◊G'VS∞¢6ˆÁ7B6V∆V7FVC‘ÁV÷&W"ÜñÁFW'f¬Áf«VRì∞¢6ˆÁ7B÷ñÁWFW3‘ÁV÷&W"ÜGW&Fñˆ‚Áf«VRì∞¢GW&Fñˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç'6WEˆ6ˆ÷◊VÊóGï˜6∆˜uˆ÷ˆFR"«∑ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGíÊñB«ˆñÁFW'f≈˜6V6ˆÊG3ß6V∆V7FVB«ˆ÷ñÁWFW3¶÷ñÁWFW7“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜ7W'&VÁBÇíóñÁBÜFFì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∞¢ñbÜ7W'&VÁBÇíó∞¢7V&÷óBÊFó6&∆VC÷ñÁFW'f¬ÊFó6&∆VC÷f«6S∞¢GW&Fñˆ‚ÊFó6&∆VC÷ñÁFW'f¬Áf«VS””“##∞¢–¢–¢”∞ß–†¶gVÊ7Fñˆ‚7FófT6ÜE6∆˜t÷ˆFRáFá&VBó∞¢6ˆÁ7B7FGW3“BÇ&6ÜE6∆˜t÷ˆFR"ì∞¢&WGW&‚7FGW3ÚÁ6∆˜t÷ˆFSÚÁFá&VC””◊Fá&VBbg7FGW2Á6∆˜t÷ˆFRÁW6W$ñC””◊7FFRÁW6W#ÚÊñC˜7FGW3¶ÁV∆√∞ß–†¶gVÊ7Fñˆ‚ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ó∞¢6ˆÁ7BFF◊7FGW2Á6∆˜t÷ˆFS∞¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢6ˆÁ7B&V÷ñÊñÊs‘÷FÇÊ6Vñ¬ÇÑ÷FÇÊ÷ñ‚ÜFFÁ&VGîB∆FFÊWáó&W4Bí÷Ê˜ríÛì∞¢6ˆÁ7B7FófS÷FFÊñÁFW'f√„bfFFÊWáó&W4CÊÊ˜s∞¢6ˆÁ7B÷W76vS“7FófSÚ"#ß&V÷ñÊñÊs„ ¢Ú%6∆˜r÷ˆFR+rñ˜R6‚6VÊBvñ‚ñ‚"∑&V÷ñÊñÊr≤'2 ¢¢%6∆˜r÷ˆFR+r"∂FFÊñÁFW'f¬≤'2&WGvVV‚÷W76vW2+r&VGí#∞¢ñbá7FGW2ÁFWáD6ˆÁFVÁB”÷÷W76vRó7FGW2ÁFWáD6ˆÁFVÁC÷÷W76vS∞¢7FGW2ÊÜñFFV„“7FófS∞ß–†¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBó∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBì∞¢ñbÇ7FGW2ó&WGW&„∞¢6ˆÁ7B÷ˆFS◊7FGW2Á6∆˜t÷ˆFS∞¢6ˆÁ7B&WVW7C“≤∂÷ˆFRÁ&WVW7C∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Ç&6ÜE˜6∆˜uˆ÷ˆFU˜7FGW2"«∑˜Fá&VCßFá&VG“«∂vWCßG'VW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÜ7FófT6ÜE6∆˜t÷ˆFRáFá&VBí”◊7FGW7««&WVW7B”÷÷ˆFRÁ&WVW7Bó&WGW&„∞¢6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∞¢÷ˆFRÊñÁFW'f√‘ÁV÷&W"ÜFFÊñÁFW'f≈˜6V6ˆÊG2ì∞¢÷ˆFRÊWáó&W4C÷Ê˜r¥ÁV÷&W"ÜFFÊ7FófU˜6V6ˆÊG2í£∞¢÷ˆFRÁ&VGîC÷Ê˜r¥ÁV÷&W"ÜFFÁ&V÷ñÊñÊu˜6V6ˆÊG2í£∞¢ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞¢÷6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Ç$6ÜB6∆˜r÷ˆFR7FGW2VÊfñ∆&∆R"∆W'&˜"ì∑–ß–†¶gVÊ7Fñˆ‚÷˜VÁD6ÜE6∆˜t÷ˆFRáfñWr«Fá&VBó∞¢6ˆÁ7B7FGW3◊fñWrÁVW'ï6V∆V7F˜"Ç"66ÜE6∆˜t÷ˆFR"ì∞¢ñbÇ7FGW7«¬Fá&VCÚÊ6ˆ÷◊VÊóGïˆñG«¬7FFRÁW6W"ó&WGW&„∞¢7FGW2Á6∆˜t÷ˆFS◊∑Fá&VCßFá&VBÊñB«W6W$ñCß7FFRÁW6W"ÊñB«&WVW7C£∆ñÁFW'f√£∆Wáó&W4C£«&VGîC£”∞¢fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBÊñBì∞ß–†¶gVÊ7Fñˆ‚6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBó∞¢6ˆÁ7B÷ˆFS÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBìÚÁ6∆˜t÷ˆFS∞¢ñbÇ÷ˆFSÚÊñÁFW'f¬ó&WGW&‚f«6S∞¢6ˆÁ7B&V÷ñÊñÊs‘÷FÇÊ6Vñ¬ÇÑ÷FÇÊ÷ñ‚Ü÷ˆFRÁ&VGîB∆÷ˆFRÊWáó&W4Bí◊W&f˜&÷Ê6RÊÊ˜rÇííÛì∞¢ñbá&V÷ñÊñÊs√”ó&WGW&‚f«6S∞¢Fˆ7BÇ%6∆˜r÷ˆFRó2ˆ‚‚G'ívñ‚ñ‚"∑&V÷ñÊñÊr≤"6V6ˆÊG2‚"ì∞¢&WGW&‚G'VS∞ß–†¶gVÊ7Fñˆ‚6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBó∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRáFá&VBì∞¢ñbÇ7FGW2ó&WGW&„∞¢6ˆÁ7B÷ˆFS◊7FGW2Á6∆˜t÷ˆFS∞¢ñbÜ÷ˆFRÊñÁFW'f¬ñ÷ˆFRÁ&VGîC◊W&f˜&÷Ê6RÊÊ˜rÇí∂÷ˆFRÊñÁFW'f¬£∞¢ñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞ß–†ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”Á∞¢ñbÜFˆ7V÷VÁBÊÜñFFV‚ó&WGW&„∞¢6ˆÁ7B7FGW3÷7FófT6ÜE6∆˜t÷ˆFRá7FFRÊ7FófUFá&VBì∞¢ñbá7FGW2óñÁD6ÜE6∆˜t÷ˆFRá7FGW2ì∞ß“√ì∞ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”Á∞¢ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRá7FFRÊ7FófUFá&VBì∞ß“√ì∞†¶6ˆÁ7B4ÑEı$ÙÙ’Ù%EÙ%T4¥UC“v6ÜB◊&ˆˆ“÷'Bs∞¶7ñÊ2gVÊ7Fñˆ‚÷˜VÁD÷V÷&W%&ˆˆ‘÷ÊvV÷VÁBávñÊF˜tV∆V÷VÁB«Fá&VBó∞¢ñbÇvñÊF˜tV∆V÷VÁG««Fá&VCÚÊ∂ñÊB”“vw&˜Ww«¬Fá&VBÁ&ˆˆ’ˆÊ÷W««Fá&VBÊFó&V7Eˆ&6ÜófVBó&WGW&„∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÁvñÊF˜tV∆V÷VÁBÊó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBÊñBbg7FFRÁW6W#ÚÊñC””◊VñC∞¢6ˆÁ7B&WVW7C“Ü7Fñˆ„“vvWBr«F&vWC÷ÁV∆¬∆wVñFV∆ñÊW3÷ÁV∆¬∆ÊÊ˜VÊ6V÷VÁC÷ÁV∆¬ì”Á6"Á'2Çwvó&VEˆ÷V÷&W%˜&ˆˆ’ˆ÷ÊvV÷VÁBr«∑˜Fá&VEˆñCßFá&VBÊñB«ˆ7Fñˆ„¶7Fñˆ‚«˜F&vWCßF&vWB«ˆwVñFV∆ñÊW3¶wVñFV∆ñÊW2«ˆÊÊ˜VÊ6V÷VÁC¶ÊÊ˜VÊ6V÷VÁG“ì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB&WVW7BÇì∞¢ñbÜW'&˜'«¬7W'&VÁBÇíó&WGW&„∞¢∆WB&ˆˆ”÷FF∞¢6ˆÁ7Bñ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑ñ‚Ê6∆74Ê÷S“vÜñÁBs∑ñ‚Á7Gñ∆RÊ775FWáC“v÷&vñ„£GÇ'É∑vÜóFR◊76Sß&R◊w&∂˜fW&f∆˜r◊w&¶ÁóvÜW&S∂÷Ç÷ÜVñváC£s'É∂˜fW&f∆˜s¶WFÛ∂f∆WÇ◊6á&ñÊ≥£s∞¢vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çr66ÜD∆ˆrrìÚÊ&Vf˜&Ráñ‚ì∞¢gVÊ7Fñˆ‚ñÁBÇó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B7V'FóF∆S◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çr7vó&VD6ÜE&ˆˆ’FóF∆R6÷∆¬rì∞¢6ˆÁ7B6˜VÁC◊&ˆˆ“Ê÷V÷&W'3ÚÊ∆VÊwFÉ∞¢ñbá7V'FóF∆Rbf6˜VÁBó7V'FóF∆RÁFWáD6ˆÁFVÁC“tw&˜W6ÜB+rr∂6˜VÁBÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rr≤Ü6˜VÁC”””Úv÷V÷&W"s¢v÷V÷&W'2rì∞¢ñ‚ÊÜñFFV„“&ˆˆ“ÊÊÊ˜VÊ6V÷VÁC∑ñ‚ÁFWáD6ˆÁFVÁC◊&ˆˆ“ÊÊÊ˜VÊ6V÷VÁCÚ	˘8¬r∑&ˆˆ“ÊÊÊ˜VÊ6V÷VÁC¢rs∞¢–¢ñÁBÇì∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÇ÷VÁRó&WGW&„∞¢6ˆÁ7B÷ÊvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ÊvRÁGóS“v'WGFˆ‚s∂÷ÊvRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ÊvRÁFWáD6ˆÁFVÁC“u&ˆˆ“Ü˜7G2bwVñFV∆ñÊW2s∂÷VÁRÊVÊBÜ÷ÊvRì∞¢÷ÊvRÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢÷ÊvRÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7Bg&W6É÷vóB&WVW7BÇì∂ñbÜg&W6ÇÊW'&˜"óFá&˜rg&W6ÇÊW'&˜#∂ñbÇ7W'&VÁBÇíó&WGW&„∑&ˆˆ”÷g&W6ÇÊFF∑ñÁBÇì∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&ˆˆ“Ü˜7G2bwVñFV∆ñÊW2r¬s∆FóbFF◊&ˆˆ“÷÷ÊvV÷VÁB÷6ˆÁFVÁC„¬ˆFóc„«&ˆ∆S“'7FGW2#„¬˜‚rì∞¢6ˆÁ7BÜ˜7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷÷ÊvV÷VÁB÷6ˆÁFVÁE“rí«7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢∆WB'W7ì÷f«6S∞¢gVÊ7Fñˆ‚G&rÇó∞¢6ˆÁ7B÷V÷&W'3◊&ˆˆ“Ê÷V÷&W'7«≈µ”∞¢Ü˜7BÊñÊÊW$ÖD‘√“s«6∆73“&ÜñÁB#‰Ü˜7B6ˆÁG&ˆ«2˜vÊW'6ÜóÊB&ˆ∆W2‚6Ú÷Ü˜7G26‚WFFRwVñFV∆ñÊW2ÊBÊÊ˜VÊ6V÷VÁG2„¬˜„∆Fób7Gñ∆S“&÷Ç÷ÜVñváC£3WfÉ∂˜fW&f∆˜s¶WFÚ#‚r∂÷V÷&W'2Ê÷Ü””‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆#‚r∂W66TÖD‘¬Ü“ÊÊ÷Rí≤s¬ˆ#„«6÷∆√‚r∂W66TÖD‘¬Ü“Á&ˆ∆Rí≤s¬˜6÷∆√„¬ˆFóc‚ríÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚r∞¢Çá&ˆˆ“Êó5ˆÜ˜7G««&ˆˆ“Êó5ˆ6ˆÜ˜7BìÚs∆f˜&“FF◊&ˆˆ“◊'V∆W3„∆∆&V¬6∆73“&fñV∆B#‰wVñFV∆ñÊW3«FWáF&VÊ÷S“&wVñFV∆ñÊW2"÷Ü∆VÊwFÉ“##"&˜w3“#B#‚r∂W66TÖD‘¬á&ˆˆ“ÊwVñFV∆ñÊW2í≤s¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#ÂñÊÊVBÊÊ˜VÊ6V÷VÁC«FWáF&VÊ÷S“&ÊÊ˜VÊ6V÷VÁB"÷Ü∆VÊwFÉ“#"&˜w3“#2#‚r∂W66TÖD‘¬á&ˆˆ“ÊÊÊ˜VÊ6V÷VÁBí≤s¬˜FWáF&V„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRwVñFV∆ñÊW2bÊÊ˜VÊ6V÷VÁC¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢s«7Gñ∆S“'vÜóFR◊76Sß&R◊w&#‚r∂W66TÖD‘¬á&ˆˆ“ÊwVñFV∆ñÊW7«¬tÊÚ&ˆˆ“wVñFV∆ñÊW2rí≤s¬˜‚rí∞¢á&ˆˆ“Êó5ˆÜ˜7CÚs∆f˜&“FF◊&ˆˆ“◊&ˆ∆W3„∆∆&V¬6∆73“&fñV∆B#Â&ˆˆ“÷V÷&W#«6V∆V7BÊ÷S“'F&vWB"&WVó&VC„∆˜Fñˆ‚f«VS“"#‰6Üˆ˜6R÷V÷&W#¬ˆ˜Fñˆ„‚r∂÷V÷&W'2Êfñ«FW"Ü””Ê“ÊñB”◊VñBíÊ÷Ü””‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬Ü“ÊñBí≤r#‚r∂W66TÖD‘¬Ü“ÊÊ÷Rí≤r+rr∂W66TÖD‘¬Ü“Á&ˆ∆Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&ˆ∆R÷7Fñˆ„“&ˆñÁB#‰ˆñÁB6Ú÷Ü˜7C¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&ˆ∆R÷7Fñˆ„“'&V÷˜fR#Â&V÷˜fR6Ú÷Ü˜7C¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&ˆ∆R÷7Fñˆ„“'G&Á6fW"#ÂG&Á6fW"Ü˜7C¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rrì∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ÜÊvRÜ7Fñˆ‚«F&vWC÷ÁV∆¬∆wVñFV∆ñÊW3÷ÁV∆¬∆ÊÊ˜VÊ6V÷VÁC÷ÁV∆¬ó∞¢ñbÜ'W7ó«¬Fñ∆ˆrÊ˜VÁ«¬7W'&VÁBÇíó&WGW&„∂'W7ì◊G'VS∂Ü˜7BÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ#”Ê"ÊFó6&∆VC◊G'VRì∑7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢G'ó∞¢6ˆÁ7B&W7V«C÷vóB&WVW7BÜ7Fñˆ‚«F&vWB∆wVñFV∆ñÊW2∆ÊÊ˜VÊ6V÷VÁBì∂ñbá&W7V«BÊW'&˜"óFá&˜r&W7V«BÊW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∑&ˆˆ”◊&W7V«BÊFF∑Fá&VBÊ7&VFVEˆ'ì◊&ˆˆ“ÊÜ˜7EˆñC∑ñÁBÇì∂ñbÜFñ∆ˆrÊ˜V‚ó∂G&rÇì∑7FGW2ÁFWáD6ˆÁFVÁC“u&ˆˆ“WFFVB‚s∑–¢÷6F6ÇÜW'&˜"ó∂ñbÜFñ∆ˆrÊ˜V‚ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂Ü˜7BÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ#”Ê"ÊFó6&∆VC÷f«6Rì∑–¢–¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆WfVÁC”Á∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6ˆÁ7Bf˜&”÷WfVÁBÁF&vWC∂ñbÜf˜&“Ê÷F6ÜW2Çu∂FF◊&ˆˆ“◊'V∆W5“ríófˆñB6ÜÊvRÇw6WGFñÊw2r∆ÁV∆¬∆f˜&“ÊV∆V÷VÁG2ÊwVñFV∆ñÊW2Áf«VR∆f˜&“ÊV∆V÷VÁG2ÊÊÊ˜VÊ6V÷VÁBÁf«VRì∑“ì∞¢Ü˜7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7B#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊&ˆ∆R÷7FñˆÂ“rì∂ñbÇ'«∆'W7íó&WGW&„∞¢6ˆÁ7BF&vWC÷"Ê6∆˜6W7BÇvf˜&“ríÊV∆V÷VÁG2ÁF&vWBÁf«VS∂ñbÇF&vWBó∑7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6R&ˆˆ“÷V÷&W"‚s∑&WGW&„∑–¢ñbÜ"ÊFF6WBÁ&ˆ∆T7Fñˆ„””“wG&Á6fW"rbbvóBvó&VDFñ∆ˆrÇuG&Á6fW"FÜó2&ˆˆ“FÚFÜR6V∆V7FVB÷V÷&W#Úñ˜Rvñ∆¬∆˜6RÜ˜7BW&÷ó76ñˆÁ2‚ríó&WGW&„∞¢fˆñB6ÜÊvRÜ"ÊFF6WBÁ&ˆ∆T7Fñˆ‚«F&vWBì∞¢“ì∞¢G&rÇì∞¢÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑÷fñÊ∆«ó∂÷ÊvRÊFó6&∆VC÷f«6S∑–¢”∞ß–¶7ñÊ2gVÊ7Fñˆ‚÷˜VÁD6ÜE&ˆˆ‘V&Ê6RávñÊF˜tV∆V÷VÁB«Fá&VBó∞¢ñbÇvñÊF˜tV∆V÷VÁG«¬Fá&VG«¬≤v6ˆ÷◊VÊóGír¬vw&˜Wu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBíó&WGW&„∞¢6ˆÁ7BfñWvW#◊7FFRÁW6W#ÚÊñC∞¢6ˆÁ7B7W'&VÁC“Çì”ÁvñÊF˜tV∆V÷VÁBÊó46ˆÊÊV7FVBbg7FFRÊ7FófUFá&VC””◊Fá&VBÊñBbg7FFRÁW6W#ÚÊñC””◊fñWvW#∞¢∆WBV&Ê6R∆ñ÷vW3◊∑”∞†¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ÜE˜&ˆˆ’ˆV&Ê6RríÁ6V∆V7BÇvFW67&óFñˆ‚∆6˜fW%˜FÇ∆&6∂w&˜VÊE˜FÇríÊWÇwFá&VEˆñBr«Fá&VBÊñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B&W6ˆ«fVC÷vóB&W6ˆ«fU&ˆˆ‘'BÖ∂FFÚÊ6˜fW%˜FÇ∆FFÚÊ&6∂w&˜VÊE˜FÖ“ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢V&Ê6S÷FF∞¢ñ÷vW3◊&W6ˆ«fVC∞¢6ˆÁ7B&ÊÊW#◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷6˜fW%“rì∞¢6ˆÁ7B7V÷÷'ì◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷FW67&óFñˆÂ“rì∞¢6ˆÁ7B∆ˆs◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çr66ÜD∆ˆrrì∞¢ñbÜñ÷vW5∂FFÚÊ6˜fW%˜FÖ“ñ&ÊÊW"Á7&3÷ñ÷vW5∂FFÊ6˜fW%˜FÖ”∞¢V«6R&ÊÊW"Á&V÷˜fTGG&ñ'WFRÇw7&2rì∞¢&ÊÊW"ÊÜñFFV„“ñ÷vW5∂FFÚÊ6˜fW%˜FÖ”∞¢6ˆÁ7BFW67&óFñˆ„÷FFˆFFÊFW67&óFñˆ„ßFá&VBÁV&∆ñ5ˆ6ÜEˆFW67&óFñˆ„∞¢7V÷÷'íÁFWáD6ˆÁFVÁC÷FW67&óFñˆÁ«¬rs∞¢7V÷÷'íÊÜñFFV„“FW67&óFñˆ„∞¢6ˆÁ7BfF#◊vñÊF˜tV∆V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷fF%“rì∞¢ñbÜfF"ó∞¢fF"Á7Gñ∆RÊ&6∂w&˜VÊDñ÷vS÷&ÊÊW"ÊÜñFFV„Úrs¢wW&¬Çr¥•4Ù‚Á7G&ñÊvñgíÜ&ÊÊW"Á7&2í≤rís∞¢fF"Ê6∆74∆ó7BÁFˆvv∆RÇvÜ2◊&ˆˆ“÷fF"r¬&ÊÊW"ÊÜñFFV‚ì∞¢–¢6ˆÁ7BñÊfÛ◊7V÷÷'íÊ6∆˜6W7BÇrÊ6ÜB◊&ˆˆ“÷ñÊfÚrì∞¢6ˆÁ7BV◊Gì÷ñÊfÛÚÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷ñÊfÚ÷V◊Gï“rì∂ñbÜV◊GíñV◊GíÊÜñFFV„“Ü&ÊÊW"ÊÜñFFV‚bg7V÷÷'íÊÜñFFV‚ì∞¢ñbÜñ÷vW5∂FFÚÊ&6∂w&˜VÊE˜FÖ“ó∞¢∆ˆrÁ7Gñ∆RÁ6WE&˜W'GíÇr“◊&ˆˆ“÷'Gv˜&≤r¬wW&¬Çr¥•4Ù‚Á7G&ñÊvñgíÜñ÷vW5∂FFÊ&6∂w&˜VÊE˜FÖ“í≤rírì∞¢∆ˆrÊ6∆74∆ó7BÊFBÇvÜ2◊&ˆˆ“÷'Gv˜&≤rì∞¢÷V«6W∞¢∆ˆrÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇr“◊&ˆˆ“÷'Gv˜&≤rì∞¢∆ˆrÊ6∆74∆ó7BÁ&V÷˜fRÇvÜ2◊&ˆˆ“÷'Gv˜&≤rì∞¢–¢–¢G'ó∞¢6ˆÁ7B∂66W75”÷vóB&ˆ÷ó6RÊ∆¬Ö∑6"Á'2Çv6Âˆ÷ÊvUˆ6ÜE˜&ˆˆ’ˆV&Ê6Rr«∑˜Fá&VEˆñCßFá&VBÊñG“í«&Vg&W6ÇÇï“ì∞¢ñbÇ7W'&VÁBÇó«∆66W72ÊW'&˜'«∆66W72ÊFF”◊G'VRó&WGW&„∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÇ÷VÁRó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“u&ˆˆ“V&Ê6Rs∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Ê˜V‰6ÜE&ˆˆ‘V&Ê6TVFóF˜"áFá&VB∆V&Ê6R∆ñ÷vW2∆7W'&VÁB«&Vg&W6Çì∞¢÷VÁRÊVÊBÜ'WGFˆ‚ì∞¢ñbáFá&VBÁ&ˆˆ’ˆÊ÷Ró∞¢6ˆÁ7B÷ÊvS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢÷ÊvRÁGóS“v'WGFˆ‚s∂÷ÊvRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂÷ÊvRÁFWáD6ˆÁFVÁC“t÷ÊvR6ÜB&ˆˆ“s∞¢÷ÊvRÊˆÊ6∆ñ6≥“Çì”Ê˜V‰÷V÷&W$6ÜE&ˆˆ‘∆ó7FñÊráFá&VB∆7W'&VÁBì∞¢÷VÁRÊVÊBÜ÷ÊvRì∞¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíñ6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B∆ˆB&ˆˆ“V&Ê6Rr∆W'&˜"ì∑–ß–†¶gVÊ7Fñˆ‚˜V‰6ÜE&ˆˆ‘V&Ê6TVFóF˜"áFá&VB∆V&Ê6R∆ñ÷vW2∆7W'&VÁB«&Vg&W6Çó∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BfñV∆G3’µ≤v6˜fW"r¬t&ÊÊW"6˜fW"u“≈≤v&6∂w&˜VÊBr¬t6ÜB&6∂w&˜VÊBu’”∞¢6ˆÁ7B7F'FñÊtFW67&óFñˆ„“ÜV&Ê6SˆV&Ê6RÊFW67&óFñˆ„ßFá&VBÁV&∆ñ5ˆ6ÜEˆFW67&óFñˆ‚ó«¬rs∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&ˆˆ“V&Ê6Rr¿¢s∆f˜&”„∆∆&V¬6∆73“&fñV∆B#Â&ˆˆ“FW67&óFñˆ„«FWáF&VÊ÷S“&FW67&óFñˆ‚"÷Ü∆VÊwFÉ“#3"&˜w3“#2#‚r∂W66TÖD‘¬á7F'FñÊtFW67&óFñˆ‚í≤s¬˜FWáF&V„¬ˆ∆&V√‚r∞¢fñV∆G2Ê÷ÇÖ∂∂Wí∆∆&V≈“ì”Á∞¢6ˆÁ7BW&√÷ñ÷vW5∂V&Ê6SÚÂ∂∂Wí≤u˜FÇu’”∞¢&WGW&‚s∆∆&V¬6∆73“&fñV∆B#‚r∂∆&V¬≤s∆ñÁWBGóS“&fñ∆R"Ê÷S“"r∂∂Wí≤r"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb#„¬ˆ∆&V√‚r∞¢áW&√Ús∆fñwW&R6∆73“&6ˆ÷◊VÊóGí÷'Gv˜&≤◊&WfñWr#„∆fñv6Fñˆ„‰7W'&VÁBr∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s¬ˆfñv6Fñˆ„„∆ñ÷r7&3“"r∂W66TÖD‘¬áW&¬í≤r"«C“"#„¬ˆfñwW&S„∆∆&V√„∆ñÁWBGóS“&6ÜV6∂&˜Ç"Ê÷S“'&V÷˜fUÚr∂∂Wí≤r#‚&V÷˜fR7W'&VÁBr∂∆&V¬ÁFÙ∆˜vW$66RÇí≤s¬ˆ∆&V√‚s¢rrí∞¢6ˆ÷◊VÊóGî'Gv˜&µ&WfñWt÷&∑WÜ∂Wíì∞¢“íÊ¶ˆñ‚Çrrí≤s«6∆73“&ÜñÁB#‰•r¬‰r¬vV%¬˜"tîbWFÚ‘"„¬˜„«&ˆ∆S“'7FGW2#„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6fRV&Ê6S¬ˆ'WGFˆ„„¬ˆf˜&”‚rì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rí∆'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rí«7FGW3÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7BW∆ˆFVC÷ÊWrvV¥÷Çì∞¢6ˆÁ7BfñWvW#◊7FFRÁW6W"ÊñC∞¢f˜"Ü6ˆÁ7B∂∂Wï“ˆbfñV∆G2ó∞¢6ˆÁ7BñÁWC÷f˜&“ÊV∆V÷VÁG5∂∂Wï“«&V÷˜fS÷f˜&“ÊV∆V÷VÁG5≤w&V÷˜fUÚr∂∂Wï”∞¢6ˆÁ7BWFFS÷&ñÊD6ˆ÷◊VÊóGî'Gv˜&µ&WfñWrÜñÁWB∆Fñ∆ˆrÁVW'ï6V∆V7F˜"Çr66ˆ÷◊VÊóGî'Gv˜&µ&WfñWr“r∂∂Wííì∞¢ñbá&V÷˜fRó∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∂ñbÜñÁWBÊfñ∆W5≥“ó&V÷˜fRÊ6ÜV6∂VC÷f«6S∑“ì∞¢&V÷˜fRÊˆÊ6ÜÊvS“Çì”Á∂ñbá&V÷˜fRÊ6ÜV6∂VBññÁWBÁf«VS“rs∑WFFRÇì∑”∞¢–¢–¢f˜&“ÊˆÁ7V&÷óC÷7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbÇ7W'&VÁBÇó«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊrV&Ê6^(
bs∞¢G'ó∞¢6ˆÁ7BFW67&óFñˆ„÷f˜&“ÊV∆V÷VÁG2ÊFW67&óFñˆ‚Áf«VRÁG&ñ“Çì∞¢6ˆÁ7B&WVW7C◊∑˜Fá&VEˆñCßFá&VBÊñB«ˆFW67&óFñˆ„¶FW67&óFñˆ„””◊7F'FñÊtFW67&óFñˆ‚bfV&Ê6SˆÁV∆√¶FW67&óFñˆÁ”∞¢6ˆÁ7B6Üˆñ6W3÷fñV∆G2Ê÷ÇÖ∂∂Wï“ì”Â∂∂Wí∆f˜&“ÊV∆V÷VÁG5∂∂Wï“Êfñ∆W5≥“∆f˜&“ÊV∆V÷VÁG5≤w&V÷˜fUÚr∂∂Wï”ÚÊ6ÜV6∂VE“ì∞¢f˜"Ü6ˆÁ7B∂∂Wí∆fñ∆R«&V÷˜fU“ˆb6Üˆñ6W2ó∞¢∆WBFÉ÷ÁV∆√∞¢ñbÜfñ∆Ró∞¢6ˆÁ7BWáFVÁ6ñˆ„÷6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Rì∞¢FÉ◊W∆ˆFVBÊvWBÜfñ∆Rì∞¢ñbÇFÇó∞¢FÉ◊Fá&VBÊñB≤rÚr∑fñWvW"≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáFVÁ6ñˆ„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“Ñ4ÑEı$ÙÙ’Ù%EÙ%T4¥UBíÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóW“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢W∆ˆFVBÁ6WBÜfñ∆R«FÇì∞¢–¢–¢&WVW7E≤wÚr∂∂Wí≤u˜FÇu”◊FÉ∞¢&WVW7E≤wˆ6ÜÊvUÚr∂∂Wï”‘&ˆˆ∆V‚Üfñ∆W««&V÷˜fRì∞¢–¢ñbÇ7W'&VÁBÇó«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Á'2Çw6WEˆ6ÜE˜&ˆˆ’ˆV&Ê6Rr«&WVW7Bì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢ñbÜ7W'&VÁBÇíó∞¢Fˆ7BÇu&ˆˆ“V&Ê6R6fVB‚rì∞¢vóB&Vg&W6ÇÇì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢ñbÜFñ∆ˆrÊ˜V‚ó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢V«6RñbÜ7W'&VÁBÇíóFˆ7BÇu6fVB‚&V˜V‚FÜR6ÜBFÚ&Vg&W6ÇóG2V&Ê6R‚rì∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–†¶gVÊ7Fñˆ‚÷˜VÁEvó&VD÷VÁFñˆÂ7VvvW7FñˆÁ2áfñWr«Fá&VBó∞¢6ˆÁ7BñÁWC◊fñWrÁVW'ï6V∆V7F˜"Çr6÷W76vT&ˆGírí∆f˜&”◊fñWrÁVW'ï6V∆V7F˜"Çr6÷W76vTf˜&“rì∞¢ñbÇñÁWG«¬f˜&◊«¬Fá&VBó&WGW&„∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑ÊV¬ÊñC“wvó&VD÷VÁFñˆÂ7VvvW7FñˆÁ2s∑ÊV¬ÊÜñFFV„◊G'VS∞¢ÊV¬Á7Gñ∆RÊ775FWáC“vf∆WÉ¶ÊˆÊS∂÷Ç÷ÜVñváC¶÷ñ‚É#VGfÇ√ÉÇì∂˜fW&f∆˜s¶WFÛ∂˜fW'67&ˆ∆¬÷&VÜfñ˜#¶6ˆÁFñ„∂&6∂w&˜VÊC¢3∂&˜&FW"◊F˜£Ç6ˆ∆ñBf"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rì∑FFñÊs£GÇáÇs∞¢ÊV¬Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬vw&˜Wrì∑ÊV¬Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t÷VÁFñˆ‚7VvvW7FñˆÁ2rì∞¢f˜&“Ê&Vf˜&RáÊV¬ì∂ñÁWBÁ6WDGG&ñ'WFRÇv&ñ÷6ˆÁG&ˆ«2r«ÊV¬ÊñBì∞¢∆WB÷F6ÜW3’µ“∆7FófS”«Fˆ∂V„÷ÁV∆√∞¢6ˆÁ7B6∆˜6S“Çì”Á∑ÊV¬ÊÜñFFV„◊G'VS∂÷F6ÜW3’µ”∑Fˆ∂V„÷ÁV∆√∑ÊV¬Á&W∆6T6Üñ∆G&V‚Çì∑”∞¢6ˆÁ7B6V∆V7C÷ñÊFWÉ”Á∞¢6ˆÁ7BW'6ˆ„÷÷F6ÜW5∂ñÊFWÖ”∂ñbÇW'6ˆÁ«¬Fˆ∂V‚ó&WGW&„∞¢6ˆÁ7BVÊC÷ñÁWBÁ6V∆V7FñˆÂ7F'C∞¢ñbÜVÊB”◊Fˆ∂V‚ÊVÊG«∆ñÁWBÁf«VRÁ6∆ñ6RáFˆ∂V‚Á7F'B∆VÊBí”◊Fˆ∂V‚Á&ró∂6∆˜6RÇì∑&WGW&„∑–¢6ˆÁ7B÷VÁFñˆ„“ıÂµ«¥«’«¥Á’Ú’“≤ÉÛ•¬Âµ«¥«’«¥Á’Ú’“≤í¢B˜RÁFW7BáW'6ˆ‚ÊÊ÷RìÚtr∑W'6ˆ‚ÊÊ÷R≤rs¢t"r∑W'6ˆ‚ÊÊ÷R≤r"s∞¢ñÁWBÁ6WE&ÊvUFWáBÜ÷VÁFñˆ‚«Fˆ∂V‚Á7F'B∆VÊB¬vVÊBrì∞¢6∆˜6RÇì∂ñÁWBÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∂ñÁWBÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇvñÁWBr«∂'V&&∆W3ßG'VW“íì∞¢”∞¢6ˆÁ7BG&t7FófS“Çì”Á∞¢ÊV¬ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÇÜ'WGFˆ‚∆ñÊFWÇì”Á∂'WGFˆ‚Á7Gñ∆RÊ&6∂w&˜VÊC÷ñÊFWÉ””÷7FófSÚr6fffffcs¢wG&Á7&VÁBs∑“ì∞¢”∞¢6ˆÁ7BG&s“Çì”Á∞¢ñbÜFˆ7V÷VÁBÊ7FófTV∆V÷VÁB”÷ñÁWG«∆ñÁWBÁ6V∆V7FñˆÂ7F'B”÷ñÁWBÁ6V∆V7Fñˆ‰VÊBó∂6∆˜6RÇì∑&WGW&„∑–¢6ˆÁ7BVÊC÷ñÁWBÁ6V∆V7FñˆÂ7F'B∆÷F6É÷ñÁWBÁf«VRÁ6∆ñ6RÉ∆VÊBíÊ÷F6ÇÇÚÉÛ•Á≈«2íÑµÂ«4◊≥√C“íB˜Rì∞¢ñbÇ÷F6Çó∂6∆˜6RÇì∑&WGW&„∑–¢6ˆÁ7B&s÷÷F6Ö≥“«VW'ì◊&rÁ6∆ñ6RÉíÁFÙ∆ˆ6∆T∆˜vW$66RÇì∞¢6ˆÁ7B'îñC÷ÊWr÷Çì∞¢6ˆÁ7BFC“ÜñB∆Ê÷Rì”Á∞¢ñbÇñG«≈7G&ñÊrÜñBì””’7G&ñÊrá7FFRÁW6W#ÚÊñBó«¬Ê÷W«∆'îñBÊÜ2Ö7G&ñÊrÜñBííó&WGW&„∞¢Ê÷S’7G&ñÊrÜÊ÷RíÁG&ñ“Çì∂ñbÇÊ÷W«∆Ê÷RÊñÊ6«VFW2Çtró«∆Ê÷RÊñÊ6«VFW2Çr"ró«¬ıµ«%∆Â“ÚÁFW7BÜÊ÷Ríó&WGW&„∞¢'îñBÁ6WBÖ7G&ñÊrÜñBí«∂ñC•7G&ñÊrÜñBí∆Ê÷W“ì∞¢”∞¢ñbÇFá&VBÊ6ˆ÷◊VÊóGïˆñBbbFá&VBÊ6ˆ÷◊VÊóGîñBñFBáFá&VBÊFó&V7EVW#ÚÊñB«Fá&VBÊFó&V7EVW#ÚÁW6W&Ê÷Rì∞¢f˜"Ü6ˆÁ7B÷W76vRˆb≤‚‚Á7FFRÊ÷W76vW5“Á&WfW'6RÇíó∞¢ñbÇ÷W76vRÁVÁ6VÁEˆBñFBÜ÷W76vRÊWFÜ˜%ˆñG«∆÷W76vRÁW6W%ˆñG«∆÷W76vRÁ6VÊFW%ˆñB∆÷W76vRÁW6W&Ê÷Rì∞¢–¢÷F6ÜW3’≤‚‚Ê'îñBÁf«VW2Çï“Êfñ«FW"á”ÁÊÊ÷RÁFÙ∆ˆ6∆T∆˜vW$66RÇíÊñÊ6«VFW2áVW'íííÁ6˜'BÇÜ∆"ì”‰ÁV÷&W"Ü"ÊÊ÷RÁFÙ∆ˆ6∆T∆˜vW$66RÇíÁ7F'G5vóFÇáVW'ííí‘ÁV÷&W"ÜÊÊ÷RÁFÙ∆ˆ6∆T∆˜vW$66RÇíÁ7F'G5vóFÇáVW'ííííÁ6∆ñ6RÉ√bì∞¢ñbÇ÷F6ÜW2Ê∆VÊwFÇó∂6∆˜6RÇì∑&WGW&„∑–¢Fˆ∂V„◊∑7F'C¶VÊB◊&rÊ∆VÊwFÇ∆VÊB«&w”∂7FófS”∞¢6ˆÁ7B∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂∆&V¬Ê6∆74Ê÷S“vÜñÁBs∂∆&V¬ÁFWáD6ˆÁFVÁC“t÷VÁFñˆ‚&V6VÁB6ÜB'Fñ6óÁG2s∂∆&V¬Á7Gñ∆RÊ÷&vñ„“sGÇs∞¢ÊV¬Á&W∆6T6Üñ∆G&V‚Ü∆&V¬ì∞¢f˜"Ü6ˆÁ7B∂ñÊFWÇ«W'6ˆÂ“ˆb÷F6ÜW2ÊVÁG&ñW2Çíó∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“tr∑W'6ˆ‚ÊÊ÷S∞¢'WGFˆ‚Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∑FWáB÷∆ñv„¶∆VgC∂÷ñ‚÷ÜVñváC£CÉ∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∞¢'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”ÊWfVÁBÁ&WfVÁDFVfV«BÇíì∂'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á6V∆V7BÜñÊFWÇì∑ÊV¬ÊVÊBÜ'WGFˆ‚ì∞¢–¢ÊV¬ÊÜñFFV„÷f«6S∂G&t7FófRÇì∞¢”∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr∆G&rì∂ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆G&rì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv∂WóWr∆WfVÁC”Á∂ñbÖ≤t'&˜t∆VgBr¬t'&˜u&ñváBr¬tÜˆ÷Rr¬tVÊBu“ÊñÊ6«VFW2ÜWfVÁBÊ∂WííñG&rÇì∑“ì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r∆WfVÁC”Á∞¢ñbáÊV¬ÊÜñFFVÁ«∆WfVÁBÊó46ˆ◊˜6ñÊró&WGW&„∞¢ñbÜWfVÁBÊ∂Wì””“tW66Rró∂WfVÁBÁ&WfVÁDFVfV«BÇì∂6∆˜6RÇì∑–¢V«6RñbÜWfVÁBÊ∂Wì””“t'&˜tF˜v‚w«∆WfVÁBÊ∂Wì””“t'&˜uWró∂WfVÁBÁ&WfVÁDFVfV«BÇì∂7FófS“Ü7FófR≤ÜWfVÁBÊ∂Wì””“t'&˜tF˜v‚sÛ¶÷F6ÜW2Ê∆VÊwFÇ”ííV÷F6ÜW2Ê∆VÊwFÉ∂G&t7FófRÇì∑–¢V«6RñbÜWfVÁBÊ∂Wì””“tVÁFW"rbbWfVÁBÁ6ÜñgD∂Wíó∂WfVÁBÁ&WfVÁDFVfV«BÇì∑6V∆V7BÜ7FófRì∑–¢“ì∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"Çv&«W"r∆WfVÁC”Á∂ñbÇÊV¬Ê6ˆÁFñÁ2ÜWfVÁBÁ&V∆FVEF&vWBíñ6∆˜6RÇì∑“ì∞¢f˜&“ÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆6∆˜6Rì∞ß–¶gVÊ7Fñˆ‚÷˜VÁD6ÜD6ˆ◊˜6W%6Ü˜'F7WG2áfñWró∞¢6ˆÁ7Bf˜&”◊fñWrÁVW'ï6V∆V7F˜"Çr6÷W76vTf˜&“rí∆GF6Ü÷VÁG3◊fñWrÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷GF6Ü÷VÁG2rì∞¢6ˆÁ7B7Fñ6∂W'3◊fñWrÁVW'ï6V∆V7F˜"Çr66ÜE7Fñ6∂W%ñ6∂W"rí«fˆñ6S◊fñWrÁVW'ï6V∆V7F˜"Çu∂FF◊&V6˜&B◊fˆñ6U“rì∞¢ñbÇf˜&◊«¬GF6Ü÷VÁG7«¬7Fñ6∂W'7«¬fˆñ6W«∆f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷6ÜB◊6Ü˜'F7WE“ríó&WGW&„∞¢GF6Ü÷VÁG2ÊñC“v6ÜDGF6Ü÷VÁEÊV¬s∞¢6ˆÁ7Bñ6ˆÁ3◊∞¢GF6Ü÷VÁG3¢s«FÇC“$”"WcD”R&ÉB"Û‚r¿¢7Fñ6∂W'3¢s∆6ó&6∆R7É“#""7ì“#""#“#í"Û„«FÇC“$”ÇF3"2b2Ç”íñÇ„”RñÇ„"Û‚r¿¢fˆñ6S¢s«&V7BÉ“#í"ì“#2"vñGFÉ“#b"ÜVñváC“#""'É“#2"Û„«FÇC“$”RcrrBb””"óc4”í#&Éb"Û‚r¿¢6VÊC¢s«FÇC“&”BBrÇ”rÇB”Ç”B”Ö§”Ç&É2"Û‚p¢”∞¢6ˆÁ7B7fs÷∂Wì”‚s«7fr&ñ÷ÜñFFV„“'G'VR"fñWt&˜É“##B#B"vñGFÉ“##"ÜVñváC“##"fñ∆√“&ÊˆÊR"7G&ˆ∂S“&7W'&VÁD6ˆ∆˜""7G&ˆ∂R◊vñGFÉ“#„Ç"7G&ˆ∂R÷∆ñÊV6“'&˜VÊB"7G&ˆ∂R÷∆ñÊV¶ˆñ„“'&˜VÊB#‚r∂ñ6ˆÁ5∂∂Wï“≤s¬˜7fs‚s∞¢6ˆÁ7B'WGFˆ„“Ü∂Wí∆∆&V¬∆6ˆÁG&ˆ«2ì”Á∞¢6ˆÁ7BV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢V¬ÁGóS“v'WGFˆ‚s∂V¬Ê6∆74Ê÷S“wvó&VB÷6ÜB◊6Ü˜'F7WBs∂V¬ÊFF6WBÊ6ÜE6Ü˜'F7WC÷∂Wì∞¢V¬Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆∆&V¬ì∂V¬ÁFóF∆S÷∆&V√∂V¬Á6WDGG&ñ'WFRÇv&ñ÷6ˆÁG&ˆ«2r∆6ˆÁG&ˆ«2ì∞¢V¬ÊñÊÊW$ÖD‘√◊7frÜ∂Wíì∞¢&WGW&‚V√∞¢”∞¢6ˆÁ7BFC÷'WGFˆ‚ÇvGF6Ü÷VÁG2r¬tGF6Ü÷VÁG2r¬v6ÜDGF6Ü÷VÁEÊV¬rì∞¢6ˆÁ7B6VÊC÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rí∆ñÁWC÷f˜&“ÁVW'ï6V∆V7F˜"ÇwFWáF&Vrì∞¢6ˆÁ7BÜ˜F˜3◊fñWrÁVW'ï6V∆V7F˜"Çr66ÜDñ÷vUFˆˆ«2rí«fˆñ6UÊV√◊fñWrÁVW'ï6V∆V7F˜"Çr66ÜEfˆñ6UFˆˆ«2rì∞¢ñbÇ6VÊG«¬ñÁWG«¬Ü˜F˜7«¬fˆñ6UÊV¬ó&WGW&„∞¢6VÊBÊ6∆74∆ó7BÊFBÇwvó&VB÷6ÜB◊6VÊBrì∑6VÊBÊñÊÊW$ÖD‘√◊7frÇw6VÊBrì∑6VÊBÁFóF∆S“u6VÊB÷W76vRs∞¢f˜&“Á&WVÊBÜFBì∞¢GF6Ü÷VÁG2Á7Gñ∆RÊ775FWáC“vf∆WÉ¶ÊˆÊS∂÷Ç÷ÜVñváC¶÷ñ‚É3fGfÇ√#ÉÇì∂˜fW&f∆˜r◊ì¶WFÛ∂˜fW'67&ˆ∆¬÷&VÜfñ˜#¶6ˆÁFñ„∑FFñÊs£GÇáÇs∞¢6ˆÁ7B7V÷÷'ì÷GF6Ü÷VÁG2ÁVW'ï6V∆V7F˜"Çw7V÷÷'írì∑7V÷÷'íÁFWáD6ˆÁFVÁC“t6∆˜6RGF6Ü÷VÁG2s∑7V÷÷'íÁ7Gñ∆RÊ775FWáC“vfˆÁB◊6ó¶S£'É∑FFñÊs£GÇ∑FWáB÷∆ñv„ß&ñváBs∞¢6ˆÁ7BFˆˆ«3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑Fˆˆ«2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬vw&˜Wrì∑Fˆˆ«2Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tGF6Ü÷VÁBGóRrì∞¢Fˆˆ«2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£GÉ∑FFñÊs£'Ç∂∆ñv‚÷óFV◊3¶6VÁFW"s∞¢6ˆÁ7BÊW3◊∑Ü˜F˜2«7Fñ6∂W'2«fˆñ6Sßfˆñ6UÊV«”∞¢∆WB6V∆V7FVC“wÜ˜F˜2s∞¢6ˆÁ7B6Üˆñ6W3’µ≤wÜ˜F˜2r¬uÜ˜FÚÚtîbu“≈≤w7Fñ6∂W'2r¬u7Fñ6∂W'2u“≈≤wfˆñ6Rr¬ufˆñ6R6∆óu’”∞¢f˜"Ü6ˆÁ7B∂∂Wí∆∆&V≈“ˆb6Üˆñ6W2ó∞¢ÚÚ&WW6RFÜR˜&ñvñÊ¬W∆ˆB'WGFˆ‚6ÚÜ˜FÚÚtîb˜VÁ2FÜRñ6∂W"Fó&V7F«í‡¢6ˆÁ7B6ˆÁG&ˆ√÷∂Wì””“wÜ˜F˜2s˜Ü˜F˜2ÁVW'ï6V∆V7F˜"Çu∂FF◊ñ6≤÷6ÜB÷ñ÷vU“rì¶Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6ˆÁG&ˆ¬ÁGóS“v'WGFˆ‚s∂6ˆÁG&ˆ¬Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢6ˆÁG&ˆ¬ÊFF6WBÊGF6Ü÷VÁEGóS÷∂Wì∂6ˆÁG&ˆ¬ÁFWáD6ˆÁFVÁC÷∆&V√∂6ˆÁG&ˆ¬Á7Gñ∆RÊ775FWáC“vf∆WÉ£∂÷ñ‚◊vñGFÉ£∂÷ñ‚÷ÜVñváC£CGÉ∑vÜóFR◊76S¶Ê˜&÷√∂&˜&FW#£∂&˜Ç◊6ÜF˜s¶ÊˆÊS∂fˆÁB◊6ó¶S£7Çs∞¢6ˆÁG&ˆ¬Á6WDGG&ñ'WFRÇv&ñ÷6ˆÁG&ˆ«2r«ÊW5∂∂Wï“ÊñBì∑Fˆˆ«2ÊVÊBÜ6ˆÁG&ˆ¬ì∞¢6ˆÁG&ˆ¬ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢ñbá&V6˜&FñÊrÇíbf∂Wí”“wfˆñ6Rró∂WfVÁBÁ&WfVÁDFVfV«BÇì∂WfVÁBÁ7F˜ñ÷÷VFñFU&˜vFñˆ‚Çì∑Fˆ7BÇu7F˜&V6˜&FñÊr&Vf˜&R7vóF6ÜñÊrGF6Ü÷VÁG2‚rì∑&WGW&„∑–¢6V∆V7FVC÷∂Wì∑ñÁBÇì∞¢“«G'VRì∞¢–¢7V÷÷'íÊgFW"áFˆˆ«2ì∞¢gVÊ7Fñˆ‚&V6˜&FñÊrÇó∑&WGW&‚fˆñ6RÁFWáD6ˆÁFVÁBÁG&ñ“Çì””“u7F˜&V6˜&FñÊrw««fˆñ6UÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF◊fˆñ6R◊7FGW5“rìÚÁFWáD6ˆÁFVÁC””“t∆∆˜r÷ñ7&˜ÜˆÊR66W72FÚ&V6˜&B‚s∑–¢gVÊ7Fñˆ‚ñÁBÇó∞¢ñbá&V6˜&FñÊrÇíó6V∆V7FVC“wfˆñ6Rs∞¢FBÁ6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÜGF6Ü÷VÁG2Ê˜V‚íì∞¢f˜"Ü6ˆÁ7B∂∂Wí«ÊU“ˆbˆ&¶V7BÊVÁG&ñW2áÊW2íóÊRÁ7Gñ∆RÊFó7∆ì÷∂Wì””◊6V∆V7FVCÚrs¢vÊˆÊRs∞¢f˜"Ü6ˆÁ7B6ˆÁG&ˆ¬ˆbFˆˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríó∞¢6ˆÁ7B7FófS÷6ˆÁG&ˆ¬ÊFF6WBÊGF6Ü÷VÁEGóS””◊6V∆V7FVC∂6ˆÁG&ˆ¬Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ7FófRíì∞¢6ˆÁG&ˆ¬Ê6∆74∆ó7BÁFˆvv∆RÇw&ñ÷'ír∆7FófRì∂6ˆÁG&ˆ¬Ê6∆74∆ó7BÁFˆvv∆RÇvvÜ˜7Br¬7FófRì∞¢–¢ñbÜGF6Ü÷VÁG2Ê˜V‚bg6V∆V7FVC””“w7Fñ6∂W'2ró7Fñ6∂W'2Ê˜V„◊G'VS∞¢–¢6ˆÁ7B&V∆V6T∂Wñ&ˆ&C“Çì”Á∂ñbÜFˆ7V÷VÁBÊ7FófTV∆V÷VÁC””÷ñÁWBññÁWBÊ&«W"Çì∑WFFT6ÜD∂Wñ&ˆ&BÇì∑”∞¢FBÊˆÊ6∆ñ6≥“Çì”Á∞¢ñbÜGF6Ü÷VÁG2Ê˜V‚bg&V6˜&FñÊrÇíó∑Fˆ7BÇu7F˜&V6˜&FñÊr&Vf˜&R6∆˜6ñÊrGF6Ü÷VÁG2‚rì∑&WGW&„∑–¢&V∆V6T∂Wñ&ˆ&BÇì∂GF6Ü÷VÁG2Ê˜V„“GF6Ü÷VÁG2Ê˜V„∑ñÁBÇì∞¢”∞¢GF6Ü÷VÁG2ÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”Á∞¢ñbÇGF6Ü÷VÁG2Ê˜V‚bg&V6˜&FñÊrÇíó∂GF6Ü÷VÁG2Ê˜V„◊G'VS∑&WGW&„∑–¢ñÁBÇì∞¢“ì∞¢6ˆÁ7B&W6ó¶TñÁWC“Çì”Á∞¢ñÁWBÁ7Gñ∆RÊÜVñváC“sCGÇs∞¢ñÁWBÁ7Gñ∆RÊÜVñváC‘÷FÇÊ÷ñ‚É#ƒ÷FÇÊ÷ÇÉCB∆ñÁWBÁ67&ˆ∆ƒÜVñváB≥"íí≤wÇs∞¢ñÁWBÁ7Gñ∆RÊ˜fW&f∆˜uì÷ñÁWBÁ67&ˆ∆ƒÜVñváC„#ÚvWFÚs¢vÜñFFV‚s∞¢”∞¢ñÁWBÊFDWfVÁD∆ó7FVÊW"ÇvñÁWBr«&W6ó¶TñÁWBì∞¢6ˆÁ7B6VÊDˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"ÇÇì”Á∑&W6ó¶TñÁWBÇì∑“ì∑6VÊDˆ'6W'fW"Êˆ'6W'fRá6VÊB«∂GG&ñ'WFW3ßG'VR∆GG&ñ'WFTfñ«FW#•≤vFó6&∆VBu◊“ì∞¢&W6ó¶TñÁWBÇì∑ñÁBÇì∞ß–¶gVÊ7Fñˆ‚6ÜE&ˆˆ‘ñFVÁFóGíáFá&VBó∞¢6ˆÁ7BÊ÷S◊Fá&VCÚÁ&ˆˆ’ˆÊ÷W««Fá&VCÚÁV&∆ñ5ˆ6ÜEˆÊ÷W««Fá&VCÚÁFóF∆W«¬t6ˆÁfW'6Fñˆ‚s∞¢6ˆÁ7B6˜VÁC‘ÁV÷&W"áFá&VCÚÊ÷V÷&W%ˆ6˜VÁCÛ˜Fá&VCÚÁ'Fñ6óÁEˆ6˜VÁBì∞¢6ˆÁ7BGóS◊Fá&VCÚÊ∂ñÊC””“v6ˆ÷◊VÊóGísÚuV&∆ñ26ÜBsßFá&VCÚÊ∂ñÊC””“vw&˜WsÚtw&˜W6ÜBs¢t6ˆÁfW'6Fñˆ‚s∞¢6ˆÁ7BFWFñ√÷6˜VÁC„ˆ6˜VÁBÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rr≤Ü6˜VÁC”””Úv÷V÷&W"s¢v÷V÷&W'2rìßFá&VCÚÊ6ˆ÷◊VÊóGïˆñC˜7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊÊ÷S¢rs∞¢6ˆÁ7B7V'FóF∆S÷FWFñ√˜GóR≤r+rr∂FWFñ√ßGóS∞¢&WGW&‚s∆FóbñC“'vó&VD6ÜE&ˆˆ’FóF∆R"6∆73“'vó&VB◊&ˆˆ“÷ñFVÁFóGí#„«7‚6∆73“&6ÜB◊vñÊF˜r÷fF""FF◊&ˆˆ“÷fF"&ñ÷ÜñFFV„“'G'VR#‚r∞¢W66TÖD‘¬Ñ'&íÊg&ˆ“ÜÊ÷Rï≥“ÁFıWW$66RÇíí≤s¬˜7„„«7‚6∆73“'vó&VB◊&ˆˆ“÷Ê÷R#„«7G&ˆÊs‚r∂W66TÖD‘¬ÜÊ÷Rí∞¢s¬˜7G&ˆÊs„«6÷∆√‚r∂W66TÖD‘¬á7V'FóF∆Rí≤s¬˜6÷∆√„¬˜7„„¬ˆFóc‚s∞ß–†¶gVÊ7Fñˆ‚&VÊFW%Fá&VBÇó∑WFFT6ˆ÷◊VÊóGï6ñFV&"Çì∂6ˆÁ7Bc“BÇ'fñWr"ì∂6ˆÁ7BFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”ÁBÊñC””◊7FFRÊ7FófUFá&VBì∑bÊñÊÊW$ÖD‘√÷«6V7Fñˆ‚6∆73“&6ÜB◊vñÊF˜rG∑Fá&VCÚÊ6ˆ÷◊VÊóGïˆñCÚ"6ˆ÷◊VÊóGí÷6ÜB◊vñÊF˜r#¢"'“#„∆ÜVFW"6∆73“&6ÜB◊vñÊF˜r÷ÜVFW""ñC“'vó&VD6ÜDÜVFW"#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷&6≤"ñC“&&6¥6ÜG2"&ñ÷∆&V√“$&6≤FÚ÷W76vW2#„«7fr&ñ÷ÜñFFV„“'G'VR"fñWt&˜É“##B#B"vñGFÉ“##""ÜVñváC“##""fñ∆√“&ÊˆÊR"7G&ˆ∂S“&7W'&VÁD6ˆ∆˜""7G&ˆ∂R◊vñGFÉ“#""7G&ˆ∂R÷∆ñÊV6“'&˜VÊB"7G&ˆ∂R÷∆ñÊV¶ˆñ„“'&˜VÊB#„«FÇC“&”RR”rrrr"Û„¬˜7fs„¬ˆ'WGFˆ„„∆Fób6∆73“&6ÜB◊vñÊF˜r◊FóF∆R#‚G∂Fó&V7D6ÜDñFVÁFóGíáFá&VBó«∆6ÜE&ˆˆ‘ñFVÁFóGíáFá&VBó”¬ˆFóc‚G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚrs¶∆Fób6∆73“&6ÜB◊vñÊF˜r÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷'WGFˆ‚"ñC“&ñÁfóFTfˆ∆∆˜vW'4'F‚#‰ñÁfóFR÷V÷&W'3¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&∆VfT6ÜD'F‚#‰∆VfR6ÜC¬ˆ'WGFˆ„„¬ˆFócÊ”¬ˆÜVFW#‚G∑Fá&VBbe≤v6ˆ÷◊VÊóGír¬vw&˜Wu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBìÚs∆Fñ∆ˆr6∆73“&6&B6ÜB◊&ˆˆ“÷ñÊfÚvó&VB÷6ÜB◊6WGFñÊw2÷Fñ∆ˆr"ñC“'vó&VD6ÜE&ˆˆ‘ñÊfÚ"&ñ÷∆&V∆∆VF'ì“'vó&VB◊&ˆˆ“÷ñÊfÚ÷ÜVFñÊr#„∆É"ñC“'vó&VB◊&ˆˆ“÷ñÊfÚ÷ÜVFñÊr#Â&ˆˆ“ñÊf˜&÷Fñˆ„¬ˆÉ#„∆ñ÷r6∆73“'vó&VB÷6ÜB◊&ˆˆ“÷6˜fW""FF◊&ˆˆ“÷6˜fW"«C“$6ÜB&ˆˆ“6˜fW""ÜñFFV„„«6∆73“'vó&VB÷6ÜB◊&ˆˆ“÷FW67&óFñˆ‚"FF◊&ˆˆ“÷FW67&óFñˆ‚ÜñFFV„„¬˜„«6∆73“&ÜñÁB"FF◊&ˆˆ“÷ñÊfÚ÷V◊Gì‰ÊÚ&ˆˆ“FW67&óFñˆ‚˜"6˜fW"Ü2&VV‚6WB„¬˜„∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚6∆73“&vÜ˜7B#‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”„¬ˆFñ∆ˆs‚s¢rw”«6V7Fñˆ‚6∆73“&6ÜB÷ñÁfóFR◊ÊV¬"ñC“&ñÁfóFTfˆ∆∆˜vW'5ÊV¬"ÜñFFV„„¬˜6V7Fñˆ„‚G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚs«6∆73“&ÜñÁB#‰&6ÜófVB6ˆÁfW'6Fñˆ‚+r&VB÷ˆÊ«ì¬˜‚s¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷'WGFˆ‚"ñC“&ñÁfóFUVW$'F‚"ÜñFFV„‰ñÁfóFRFÚ6ÜC¬ˆ'WGFˆ„‚w”∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"ñC“&˜V‰6ÜD÷W76vU6V&6Ç#Â6V&6Ç÷W76vW3¬ˆ'WGFˆ„‚G∑Fá&VBbbFá&VBÊFó&V7Eˆ&6ÜófVBbbáFá&VBÊñC””“vVìv#s÷cs#b”C#&B”ÉS2”36Ffcsv&fSCw«¬Üó4v∆ˆ&≈Fá&VBáFá&VBíbgFá&VBÊFó&V7EVW#ÚÊó5˜FW7Eˆ&˜Bíì¢s∆Fñ∆ˆr6∆73“&6&Bvó&VB÷6ÜB◊6WGFñÊw2÷Fñ∆ˆr"ñC“'vó&VDï&W«î6ˆÁG&ˆ«2"&ñ÷∆&V∆∆VF'ì“'vó&VB÷í◊&W∆ñW2÷ÜVFñÊr#„∆É"ñC“'vó&VB÷í◊&W∆ñW2÷ÜVFñÊr#‰í6ÜB&W∆ñW2r≤áFá&VBÊ6ˆ÷◊VÊóGïˆñCÚr+rVÊ&∆VB'íFVfV«Bs¢r+r˜FñˆÊ¬rí≤s¬ˆÉ#„«‚r≤áFá&VBÊ6ˆ÷◊VÊóGïˆñCÚuFÜó2V&∆ñ2&˜B&ˆˆ“W6W2˜V‰íFÚ&W7ˆÊBFÚÊWr÷W76vW2'íFVfV«B‚WFÚ#B&V6VÁBV∆ñvñ&∆RFWáB÷W76vW2÷í&R&ˆ6W76VB‚Fó6&∆Rí&W∆ñW2BÁíFñ÷RFÚWÜ6«VFRñ˜W"÷W76vW2‚s¢tVÊ&∆Rí&W∆ñW2FÚ∆WBFÜR∆&V∆VB&˜B&W7ˆÊBFÚgWGW&R÷W76vW2‚˜V‰í&V6VófW2WFÚ6óÇ&V6VÁB˜FVB÷ñ‚FWáB÷W76vW2‚Fó6&∆RBÁíFñ÷R‚rí≤s¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF÷í÷6ˆÁ6VÁC“&ˆ‚#‚r≤áFá&VBÊ6ˆ÷◊VÊóGïˆñCÚu&R÷VÊ&∆Rí&W∆ñW2s¢tVÊ&∆Rí&W∆ñW2rí≤s¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷í÷6ˆÁ6VÁC“&ˆfb#‰Fó6&∆Rí&W∆ñW3¬ˆ'WGFˆ„„¬ˆFóc„«&ˆ∆S“'7FGW2"FF÷í÷6ˆÁ6VÁB◊7FGW3„¬˜„∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚6∆73“&vÜ˜7B#‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”„¬ˆFñ∆ˆs‚s¢rw”«ñC“'vó&VD6ÜD6ˆÊÊV7Fñˆ‚"6∆73“&ÜñÁB"&ˆ∆S“'7FGW2"ÜñFFV‚7Gñ∆S“&f∆WÉ¶ÊˆÊS∑FFñÊs£WÇ'É∂÷&vñ„£#„¬˜„∆Fób6∆73“&6ÜB÷∆ˆr"ñC“&6ÜD∆ˆr"F&ñÊFWÉ“"”"&ñ÷∆&V√“$6ÜB÷W76vW2#„¬ˆFóc„∆Fób7Gñ∆S“'˜6óFñˆ„ß&V∆FófS∂f∆WÉ¶ÊˆÊS∂ÜVñváC£∑¢÷ñÊFWÉ£"#„∆'WGFˆ‚GóS“&'WGFˆ‚"ñC“'vó&VDßV◊∆FW7B"6∆73“&vÜ˜7B6÷∆¬"ÜñFFV‚7Gñ∆S“'˜6óFñˆ„¶'6ˆ«WFS∂&˜GFˆ”£áÉ∑&ñváC£'É∂&˜&FW#£Ç6ˆ∆ñBf"Ç“÷«r÷66VÁB«f"Ç“÷6ˆ÷◊VÊóGí÷66VÁB«f"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rííì∂&˜&FW"◊&FóW3ßf"Ç“÷«r◊&FóW2√áÇì∂&6∂w&˜VÊC¢3∂6ˆ∆˜#¢6ffc∂÷ñ‚÷ÜVñváC£CGÉ∂÷Ç◊vñGFÉ¶6∆2ÉR“#GÇì∑FFñÊs£áÇ'É∑vÜóFR◊76S¶Ê˜&÷√∂˜fW&f∆˜r◊w&¶ÁóvÜW&S∂&˜Ç◊6ÜF˜s£'ÇÇ3í#Ó(i2ßV◊FÚ∆FW7C¬ˆ'WGFˆ„„¬ˆFóc„«ñC“&6ÜE6∆˜t÷ˆFR"6∆73“&ÜñÁB"ÜñFFV„„¬˜‚G∑Fá&VBbfó4v∆ˆ&≈Fá&VBáFá&VBíbbFá&VBÊFó&V7Eˆ&6ÜófVBbgFá&VBÊFó&V7EVW#ÚÊó5˜FW7Eˆ&˜CÚs∆FóbñC“'vó&VD&˜EGóñÊr"ÜñFFV‚&ˆ∆S“'7FGW2"7Gñ∆S“&6ˆ∆˜#ßf"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rì∑FFñÊs£GÇ'É∂fˆÁB◊6ó¶S£'Ç#„«7‚&ñ÷ÜñFFV„“'G'VR"6∆73“'vó&VB◊GóñÊr÷F˜G2#Ó)xÚ)xÚ)xÛ¬˜7„‚«7‚FF◊GóñÊr÷Ê÷S„¬˜7„„¬ˆFóc‚s¢rw“G∑Fá&VCÚÊFó&V7Eˆ&6ÜófVCÚrs¶∆f˜&“ñC“&÷W76vTf˜&“"6∆73“&6ÜB÷6ˆ◊˜6W"#„«FWáF&VñC“&÷W76vT&ˆGí"÷Ü∆VÊwFÉ“#C"&˜w3“#"∆6VÜˆ∆FW#“%w&óFR÷W76v^(
b"&ñ÷∆&V√“%w&óFR÷W76vR#„¬˜FWáF&V„∆'WGFˆ‚6∆73“'&ñ÷'í"GóS“'7V&÷óB"&ñ÷∆&V√“%6VÊB÷W76vR#Â6VÊC¬ˆ'WGFˆ„„¬ˆf˜&”„∆FWFñ«26∆73“&6ÜB÷GF6Ü÷VÁG2#„«7V÷÷'ìÓ˚»≤«7„‰GF6Ü÷VÁG3¬˜7„„¬˜7V÷÷'ì‚G∂6ÜE7Fñ6∂W%ñ6∂W$÷&∑WÇó”∆Fób6∆73“&6ÜB÷ñ÷vR◊Fˆˆ«2"ñC“&6ÜDñ÷vUFˆˆ«2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊ñ6≤÷6ÜB÷ñ÷vSÂÜ˜FÚÚtîc¬ˆ'WGFˆ„‡¢∆ñÁWBGóS“&fñ∆R"66WC“&ñ÷vRˆßVr∆ñ÷vR˜Êr∆ñ÷vR˜vV'∆ñ÷vRˆvñb"ÜñFFV„‡¢«7‚6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#„¬˜7„‡¢∆Fób6∆73“&6ÜB÷ñ÷vR◊&WfñWr"FF÷6ÜB÷ñ÷vR◊&WfñWrÜñFFV„‡¢∆ñ÷r«C“$GF6Ü÷VÁB&WfñWr#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF◊6VÊB÷6ÜB÷ñ÷vSÂ6VÊBGF6Ü÷VÁC¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷Fó66&B÷6ÜB÷ñ÷vS‰Fó66&C¬ˆ'WGFˆ„‡¢¬ˆFóc„¬ˆFóc„∆Fób6∆73“&6ÜB◊fˆñ6R◊Fˆˆ«2"ñC“&6ÜEfˆñ6UFˆˆ«2#‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊&V6˜&B◊fˆñ6SÂ&V6˜&Bfˆñ6R6∆ó¬ˆ'WGFˆ„‡¢«7‚6∆73“&ÜñÁB"&ˆ∆S“'7FGW2"FF◊fˆñ6R◊7FGW3„¬˜7„‡¢∆Fób6∆73“'fˆñ6R◊&WfñWr"FF◊fˆñ6R◊&WfñWrÜñFFV„„∆VFñÚ6ˆÁG&ˆ«2&V∆ˆC“&÷WFFF"&ñ÷∆&V√“%fˆñ6R6∆ó&WfñWr#„¬ˆVFñÛ‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF◊6VÊB◊fˆñ6SÂ6VÊBfˆñ6R6∆ó¬ˆ'WGFˆ„‡¢∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷Fó66&B◊fˆñ6S‰Fó66&C¬ˆ'WGFˆ„„¬ˆFóc„¬ˆFóc„¬ˆFWFñ«3Ê”¬˜6V7Fñˆ„Ê∂ñbáFá&VBbbFá&VBÊFó&V7Eˆ&6ÜófVBñ÷˜VÁEvó&VEvF6Ö'GíÇì∂÷˜VÁEvó&VD6∆ƒ'WGFˆÁ2áFá&VBì∂÷˜VÁEvó&VDw&˜W÷VFñ'WGFˆ‚áFá&VBì∂ñbáFá&VBbbFá&VBÊFó&V7Eˆ&6ÜófVBóvó&VD6ÜD÷VFñ÷VÁRÇì∂&ñÊD6ÜE&ˆfñ∆W2ábì≤BÇ&&6¥6ÜG2"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á∞¢ñbÜó5vó&VDñÊ&˜Ö&˜WFRávó&VE&˜WFTÜó7F˜'íÊBÇ”ííó∑fˆñBvó&VDvÙ&6≤Çì∑&WGW&„∑–¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírófˆñB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv6ÜG2rì∞¢V«6RÊbÇ&6ÜG2"«∂6ÜE6V7Fñˆ„ß7FFRÊv∆ˆ&ƒ6ÜE6V7FñˆÁ“ì∞ß“ì∑bÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷í÷6ˆÁ6VÁE“ríÊf˜$V6ÇÜ'F„”Ê'F‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2Çì”Á∂6ˆÁ7BVÊ&∆S÷'F‚ÊFF6WBÊî6ˆÁ6VÁC””“vˆ‚s∂6ˆÁ7BÊV√÷'F‚Ê6∆˜6W7BÇr7vó&VDï&W«î6ˆÁG&ˆ«2rì∂6ˆÁ7B7FGW3◊ÊV√ÚÁVW'ï6V∆V7F˜"Çu∂FF÷í÷6ˆÁ6VÁB◊7FGW5“rì∂ñbÜvóB6VÊD6ÜD&ˆGíÜVÊ&∆SÚrˆíˆ‚s¢rˆíˆfbr∆'F‚¬Çì”Á∂ñbá7FGW2ó7FGW2ÁFWáD6ˆÁFVÁC÷VÊ&∆SÚtí&W∆ñW2VÊ&∆VBf˜"ñ˜W"ÊWáB÷W76vW2‚s¢tí&W∆ñW2Fó6&∆VBf˜"ñ˜W"÷W76vW2‚s∑“íó∂ñbÜVÊ&∆RóFˆ7BÇtí&W∆ñW2VÊ&∆VB‚6VÊBÊWr÷W76vRFÚ6ÜB‚rì∂V«6RFˆ7BÇtí&W∆ñW2Fó6&∆VB‚rì∑◊“íì≤BÇv˜V‰6ÜD÷W76vU6V&6ÇríÊˆÊ6∆ñ6≥÷˜V‰6ÜD÷W76vU6V&6É∑WFFT6ÜE&V¶ˆñ‰'WGFˆ‚Çì≤BÇ&ñÁfóFTfˆ∆∆˜vW'4'F‚"ìÚÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"«Fˆvv∆Tfˆ∆∆˜vW$ñÁfóFUÊV¬ì≤BÇ&∆VfT6ÜD'F‚"ìÚÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BFñC◊7FFRÊ7FófUFá&VB∆6ñC◊Fá&VCÚÊ6ˆ÷◊VÊóGïˆñC∂ñbÇvóBvó&VDFñ∆ˆrÇ$∆VfRFÜó26ÜCÚñ˜Rvñ∆¬ÊÚ∆ˆÊvW"&V6VófRóG2÷W76vW2‚"«∂ÜVFñÊs¢$∆VfR6ÜB"∆66WD∆&V√¢$∆VfR6ÜB'“ó««7FFRÊ7FófUFá&VB”◊FñBó&WGW&„∂6ˆÁ7B'F„“BÇ&∆VfT6ÜD'F‚"ì∂ñbÇ'FÁ«∆'F‚ÊFó6&∆VBó&WGW&„∂'F‚ÊFó6&∆VC◊G'VS∑G'ó∂vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆ∆VfR"¬%ı5B"«∑“ì∑7FFRÊ7FófUFá&VC÷ÁV∆√∑G'ó∑6W76ñˆÂ7F˜&vRÁ&V÷˜fTóFV“Ç'vó&VC¶∆7EFá&VB"ì∑÷6F6ÇÜRó∑÷vóB∆ˆEFá&VG2Çì∂ñbÜ6ñBbg7FFRÊ7FófT6ˆ÷◊VÊóGíñ˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Ç&6ÜG2"ì∂V«6RÊbÇ&6ÜG2"«∂6ÜE6V7Fñˆ„ßFá&VCÚÊ∂ñÊC””“&w&˜W#Ú&w&˜W2#¢&Fó&V7B'“ì∑Fˆ7BÇ%ñ˜R∆VgBFÜR6ÜB‚"ì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∂'F‚ÊFó6&∆VC÷f«6S∑◊“ì∂ñbÇFá&VCÚÊFó&V7Eˆ&6ÜófVBó≤BÇ&÷W76vTf˜&“"íÊFDWfVÁD∆ó7FVÊW"Ç'7V&÷óB"«6VÊD÷W76vRì∂&ñÊD6ÜDG&gBÇBÇ&÷W76vT&ˆGí"í«7FFRÁW6W#ÚÊñB«7FFRÊ7FófUFá&VBì∂&ñÊD6ÜE7Fñ6∂W%ñ6∂W"ÇBÇ&÷W76vTf˜&“"íì∂GF6Ñ÷W76vT7FñˆÁ2ÇBÇv6ÜD∆ˆrríì∑&VÊFW$6ÜE&W«ïF&vWBÇì∂GF6Öfˆñ6U&V6˜&FW"ÇBÇv6ÜEfˆñ6UFˆˆ«2rí¬BÇv6ÜD∆ˆrrí«7FFRÊ7FófUFá&VBì∂GF6Ñ6ÜDñ÷vW2ÇBÇv6ÜDñ÷vUFˆˆ«2rí¬BÇv6ÜD∆ˆrrí«7FFRÊ7FófUFá&VBì∂÷˜VÁD6ÜD6ˆ◊˜6W%6Ü˜'F7WG2ábì∂6ˆÁ7BGF6Ü÷VÁG3◊bÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷GF6Ü÷VÁG2rí∆6ˆ◊˜6W#◊bÁVW'ï6V∆V7F˜"Çr6÷W76vTf˜&“rì∂ñbÜGF6Ü÷VÁG2bf6ˆ◊˜6W"ñ6ˆ◊˜6W"Ê&Vf˜&RÜGF6Ü÷VÁG2ì∂÷˜VÁEvó&VD÷VÁFñˆÂ7VvvW7FñˆÁ2áb«Fá&VBì∂÷˜VÁEvó&VD6ÜE6VÊE7FGW2ÇBÇv÷W76vTf˜&“ríì∑◊&VÊFW%Fá&VD÷W76vW2Çì∂÷˜VÁEvó&VDßV◊∆FW7BÇBÇv6ÜD∆ˆrríì∂«ïvó&VD6ÜDFó7∆ï&Vg2Çì∞¢÷˜VÁD6ÜE6∆˜t÷ˆFRáb«Fá&VBì∞¢fˆñB÷˜VÁD6ÜE&ˆˆ‘V&Ê6RábÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜rrí«Fá&VBì∞¢fˆñB÷˜VÁD÷V÷&W%&ˆˆ‘÷ÊvV÷VÁBábÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜rrí«Fá&VBíÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚Çu&ˆˆ“÷ÊvV÷VÁBVÊfñ∆&∆Rr∆W'&˜"íì∞¢ÚÚ∂VWFÜR6ˆ◊˜6W"ñ‚∆6R&WGvVV‚&W76ñÊr6VÊBÊB7V&÷óGFñÊrFÜRf˜&“‡¢bÁVW'ï6V∆V7F˜"ÇrÊ6ÜB÷6ˆ◊˜6W"'WGFˆÂ∑GóS“'7V&÷óB%“rìÚÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r∆WfVÁC”Á∞¢ñbÜWfVÁBÊ7W'&VÁEF&vWBÊ6∆˜6W7BÇrÊ6ÜB÷∂Wñ&ˆ&B÷˜V‚ríñWfVÁBÁ&WfVÁDFVfV«BÇì∞¢“ì∞¢WFFT6ÜD∂Wñ&ˆ&BÇì∞¢ñbÇFá&VCÚÊ6ˆ÷◊VÊóGïˆñBbgvñÊF˜rÊ÷F6Ñ÷VFñÇráˆñÁFW#¶fñÊRíríÊ÷F6ÜW2íBÇ&÷W76vT&ˆGí"ìÚÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚Fˆvv∆Tfˆ∆∆˜vW$ñÁfóFUÊV¬Çó∞¢6ˆÁ7BÊV√“BÇ&ñÁfóFTfˆ∆∆˜vW'5ÊV¬"ì∂ñbÇÊV¬ó&WGW&„∂ñbÇÊV¬ÊÜñFFV‚ó∑ÊV¬ÊÜñFFV„◊G'VS∑&WGW&„∑◊ÊV¬ÊÜñFFV„÷f«6S∞¢6ˆÁ7BFñC◊7FFRÊ7FófUFá&VB∆6ˆ÷◊VÊóGì“7FFRÁFá&VG2ÊfñÊBáC”Â7G&ñÊráBÊñBì””’7G&ñÊráFñBíìÚÊ6ˆ÷◊VÊóGïˆñC∞¢ÊV¬ÊñÊÊW$ÖD‘√“s∆Fób6∆73“&6ÜB÷ñÁfóFR÷ÜVFñÊr#„«7G&ˆÊs‰ñÁfóFRr≤Ü6ˆ÷◊VÊóGìÚt6ˆ÷◊VÊóGís¢tv∆ˆ&¬rí≤r÷V÷&W'3¬˜7G&ˆÊs„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&6ÜB÷ñÁfóFR÷6∆˜6R"ñC“&6∆˜6Tfˆ∆∆˜vW$ñÁfóFR"&ñ÷∆&V√“$6∆˜6R#Ï9s¬ˆ'WGFˆ„„¬ˆFóc‚r∂ñÁfóFU6˜W&6T÷&∑WÇí≤s∆ñÁWBGóS“'6V&6Ç"ñC“&6ÜDñÁfóFU6V&6Ç"&ñ÷∆&V√“%6V&6ÇñÁfóFVW2"∆6VÜˆ∆FW#“%6V&6Çñ˜W"fˆ∆∆˜vW'2#„∆FóbñC“&6ÜDñÁfóFT6Üˆñ6W2"7Gñ∆S“&÷Ç÷ÜVñváC£#ÉÉ∂˜fW&f∆˜s¶WFÚ"&ñ÷∆ófS“'ˆ∆óFR#„¬ˆFóc„«6∆73“&ÜñÁB"ñC“&6ÜDñÁfóFT6˜VÁB#„6V∆V7FVC¬˜„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"ñC“'6VÊE6V∆V7FVDñÁfóFW2"Fó6&∆VCÂ6VÊB6ÜB&WVW7G3¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B∆ó7C“BÇ&6ÜDñÁfóFT6Üˆñ6W2"í«6V&6É“BÇ&6ÜDñÁfóFU6V&6Ç"í∆'F„“BÇ'6VÊE6V∆V7FVDñÁfóFW2"í«6V∆V7FVC÷ÊWr6WBÇí«6VÁC÷ÊWr6WBÇì∂∆WB6VÊFñÊs÷f«6R«&ˆw&W73“"#∞¢6ˆÁ7B7FGW3“BÇ&6ÜDñÁfóFT6˜VÁB"í∆6∆˜6S“BÇ&6∆˜6Tfˆ∆∆˜vW$ñÁfóFR"ì∞¢7FGW2Á6WDGG&ñ'WFRÇ'&ˆ∆R"¬'7FGW2"ì∞¢6ˆÁ7BWFFS“Çì”Á∂ñbÇÊV¬Êó46ˆÊÊV7FVG«¬'F‚Êó46ˆÊÊV7FVBó&WGW&„∑7FGW2ÁFWáD6ˆÁFVÁC◊6V∆V7FVBÁ6ó¶R≤"6V∆V7FVB#∂'F‚ÊFó6&∆VC◊6VÊFñÊw«¬6V∆V7FVBÁ6ó¶S∂'F‚ÁFWáD6ˆÁFVÁC◊6VÊFñÊsÚ%6VÊFñÊ~(
b#¢%6VÊB6ÜB&WVW7G2#∂'F‚Á6WDGG&ñ'WFRÇ&&ñ÷'W7í"≈7G&ñÊrá6VÊFñÊríì∂6∆˜6RÊFó6&∆VC◊6VÊFñÊs∂∆ó7BÁVW'ï6V∆V7F˜$∆¬Ç%∂FF÷ñÁfóFR÷6Üˆñ6U“"íÊf˜$V6ÇÜ3”Ê2ÊFó6&∆VC◊6VÊFñÊw««6VÁBÊÜ2Ü2ÊFF6WBÊñÁfóFT6Üˆñ6Ríì∑”∞¢6ˆÁ7BG&s÷÷˜VÁDñÁfóFTFó&V7F˜'íá∂Ü˜7CßÊV¬∆∆ó7B«6V&6Ç∆6ˆ÷◊VÊóGí«FÉ¢"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆfˆ∆∆˜vW'2"«&VÊFW#¶””ÊñÁfóFT6ÜV6∂&˜Ö&˜rÜ“«6V∆V7FVB«6VÁBí∆&ñÊC¢Çì”Á∂∆ó7BÁVW'ï6V∆V7F˜$∆¬Ç%∂FF÷ñÁfóFR÷6Üˆñ6U“"íÊf˜$V6ÇÜ3”Ê2ÊˆÊ6ÜÊvS“Çì”Á∂ñbá6VÊFñÊró∂2Ê6ÜV6∂VC◊6V∆V7FVBÊÜ2Ü2ÊFF6WBÊñÁfóFT6Üˆñ6Rì∑&WGW&„∑◊&ˆw&W73“"#∂ñbÜ2Ê6ÜV6∂VBó6V∆V7FVBÊFBÜ2ÊFF6WBÊñÁfóFT6Üˆñ6Rì∂V«6R6V∆V7FVBÊFV∆WFRÜ2ÊFF6WBÊñÁfóFT6Üˆñ6Rì∑WFFRÇì∑“ì∑WFFRÇì∑◊“ì∞¢6∆˜6RÊˆÊ6∆ñ6≥“Çì”Á∂ñbÇ6VÊFñÊróÊV¬ÊÜñFFV„◊G'VS∑”∞¢'F‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbá6VÊFñÊw«¬6V∆V7FVBÁ6ó¶Ró&WGW&„∞¢6ˆÁ7BñG3’≤‚‚Á6V∆V7FVE“∆fñ«W&W3’µ”∂∆WB6˜VÁC”«VÊFñÊs”∆FˆÊS”∞¢6VÊFñÊs◊G'VS∑WFFRÇì∞¢G'ó∞¢f˜"Ü6ˆÁ7BñBˆbñG2ó∞¢ñbá7FFRÊ7FófUFá&VB”◊FñG«¬'F‚Êó46ˆÊÊV7FVBñ'&V≥∞¢G'ó∂6ˆÁ7B&W7V«C÷vóBíÇ"˜Fá&VG2Ú"∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFñBí≤"ˆñÁfóFR"¬%ı5B"«∑W6W%ˆñC¶ñG“ì∑6VÁBÊFBÜñBì∑6V∆V7FVBÊFV∆WFRÜñBì∂ñbá&W7V«BÁVÊFñÊróVÊFñÊr≤≥∂V«6R6˜VÁB≤≥∑–¢6F6ÇÜRó∂fñ«W&W2ÁW6ÇÜW'&˜%FWáBÜRíì∑–¢FˆÊR≤≥∑WFFRÇì∞¢–¢÷fñÊ∆«ó∞¢6VÊFñÊs÷f«6S∞¢ñbá7FFRÊ7FófUFá&VC””◊FñBbf'F‚Êó46ˆÊÊV7FVBó∞¢&ˆw&W73÷6˜VÁB≤"ñÁfóFFñˆ‚"≤Ü6˜VÁC”””Ú"#¢'2"í≤"6VÁB"≤áVÊFñÊsÚ"¬"∑VÊFñÊr≤"«&VGíVÊFñÊr#¢""í≤Üfñ«W&W2Ê∆VÊwFÉÚ"¬"∂fñ«W&W2Ê∆VÊwFÇ≤"fñ∆VC¢"µ≤‚‚ÊÊWr6WBÜfñ«W&W2ï“Ê¶ˆñ‚Ç#≤"ì¢""ì∞¢G&rÇì∑WFFRÇì∑Fˆ7Bá&ˆw&W72ì∞¢ñbÜFˆÊS””÷ñG2Ê∆VÊwFÇbbfñ«W&W2Ê∆VÊwFÇóÊV¬ÊÜñFFV„◊G'VS∞¢–¢–¢”∞ß–†¶7ñÊ2gVÊ7Fñˆ‚6VÊD6ÜD&ˆGíÜ&ˆGí∆'WGFˆ‚∆gFW%6VÊB«&W«ì÷ÁV∆¬«6VÊDñC÷ÁV∆¬ó∞¢6ˆÁ7BFá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇ&ˆGó«¬Fá&VG«¬W6W$ñG«∆'WGFˆ‚ÊFó6&∆VG«∆6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&‚f«6S∞¢'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢∆WB6VÁC∞¢ñbá6VÊDñBó∞¢6ˆÁ7B∆ˆˆ∑W“Çì”Á6"Êg&ˆ“Çv÷W76vW2ríÁ6V∆V7BÇvñB«Fá&VEˆñB∆WFÜ˜%ˆñB∆&ˆGí∆7&VFVEˆB«&W«ï˜FıˆñB«VÁ6VÁEˆB∆VFóFVEˆB∆6∆ñVÁE˜6VÊEˆñBríÊWÇwFá&VEˆñBr«Fá&VBíÊWÇvWFÜ˜%ˆñBr«W6W$ñBíÊWÇv6∆ñVÁE˜6VÊEˆñBr«6VÊDñBíÊ÷ñ&U6ñÊv∆RÇì∞¢6ˆÁ7B&ñ˜#÷vóB∆ˆˆ∑WÇì∂ñbá&ñ˜"ÊW'&˜"óFá&˜r&ñ˜"ÊW'&˜#∞¢ñbá&ñ˜"ÊFFó6VÁC◊&ñ˜"ÊFF∞¢V«6W∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv÷W76vW2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VB∆WFÜ˜%ˆñCßW6W$ñB∆&ˆGí«&W«ï˜FıˆñCß&W«ìÚÊñG«∆ÁV∆¬∆6∆ñVÁE˜6VÊEˆñCß6VÊDñG“íÁ6V∆V7BÇvñB«Fá&VEˆñB∆WFÜ˜%ˆñB∆&ˆGí∆7&VFVEˆB«&W«ï˜FıˆñB∆6∆ñVÁE˜6VÊEˆñBríÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"ó∞¢6ˆÁ7B&V6˜fW&VC÷vóB∆ˆˆ∑WÇì∂ñbá&V6˜fW&VBÊW'&˜'«¬&V6˜fW&VBÊFFóFá&˜rW'&˜#∞¢6VÁC◊&V6˜fW&VBÊFF∞¢÷V«6R6VÁC÷FF∞¢–¢÷V«6Rñbá&W«íó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv÷W76vW2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VB∆WFÜ˜%ˆñCßW6W$ñB∆&ˆGí«&W«ï˜FıˆñCß&W«íÊñG“ê¢Á6V∆V7BÇvñB«Fá&VEˆñB∆WFÜ˜%ˆñB∆&ˆGí∆7&VFVEˆB«&W«ï˜FıˆñBríÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6VÁC◊≤‚‚ÊFF«&W«ó”∞¢÷V«6R6VÁC÷vóBíÜ˜Fá&VG2ÚG∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFá&VBó“ˆ÷W76vW6¬uı5Br«∂&ˆGó“ì∞¢ÚÚW6RFÜR6÷R66˜VB6˜6÷WFñ72∆ˆFW"f˜"ÊWv«í6VÁB÷W76vW2¬ñÊ6«VFñÊr&W∆ñW2‡¢ÚÚFÜR6VÊB«&VGí7V66VVFVB¬6Ú∆ˆˆ∑Wfñ«W&R◊W7BÊ˜BG&ñvvW"GW∆ñ6FR6VÊB‡¢∆WBáñG&FVC∞¢ñbá6VÁCÚÊñB÷ÁV∆¬bg7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢G'óµ∂áñG&FVE”÷vóB∆ˆEFá&VD÷W76vW2áFá&VB∆ÁV∆¬∆ÁV∆¬«6VÁBÊñBì∑–¢6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çu6VÁB÷W76vRáñG&Fñˆ‚fñ∆VBr∆W'&˜"ì∑–¢–¢ñbá7FFRÊ7FófUFá&VC””◊Fá&VBbg7FFRÁW6W#ÚÊñC””◊W6W$ñBó∞¢6ˆÁ7B&Wfñ˜W4˜v„◊7FFRÊ÷W76vW2Á6∆ñ6RÇíÁ&WfW'6RÇíÊfñÊBÜ””Â7G&ñÊrÜ“ÁFá&VEˆñBì””’7G&ñÊráFá&VBíbf÷W76vTó4÷ñÊRÜ“íbdˆ&¶V7BÊÜ4˜v‚Ü“¬v6ÜD'V&&∆TóFV‘ñBríì∞¢6ˆÁ7B∂Ê˜vÂFá&VC◊7FFRÁFá&VG2ÊfñÊBáC”Â7G&ñÊráBÊñBì””’7G&ñÊráFá&VBíì∞¢6ˆÁ7Bf∆∆&6≥◊&Wfñ˜W4˜v„˜∂6ÜD'V&&∆TóFV‘ñCß&Wfñ˜W4˜v‚Ê6ÜD'V&&∆TóFV‘ñG”¶∂Ê˜vÂFá&VBbdˆ&¶V7BÊÜ4˜v‚Ü∂Ê˜vÂFá&VB¬v6ˆ÷◊VÊóGïˆñBríbb∂Ê˜vÂFá&VBÊ6ˆ÷◊VÊóGïˆñC˜∂6ÜD'V&&∆TóFV‘ñCß7FFRÁ&ˆfñ∆SÚÊWVóVEˆ6ÜEˆ'V&&∆UˆóFV’ˆñG«∆ÁV∆«”ß∑”∞¢6ˆÁ7BWÜó7FñÊs◊7FFRÊ÷W76vW2ÊfñÊBÜ””Â7G&ñÊrÜ“ÊñBì””’7G&ñÊrá6VÁCÚÊñBíì∞¢÷W&vUFá&VD÷W76vW2Ö∑≤‚‚Êf∆∆&6≤¬‚‚Á6VÁB«W6W&Ê÷Sß7FFRÁ&ˆfñ∆SÚÁW6W&Ê÷W«¬t÷V÷&W"r∆fF%˜W&√ß7FFRÁ&ˆfñ∆SÚÊfF%˜W&¬¬‚‚ÊáñG&FVB¬‚‚ÊWÜó7FñÊw’“ì∞¢6ÜE6∆˜t÷ˆFT÷W76vU6VÁBáFá&VBì∞¢gFW%6VÊCÚ‚Çì∞¢&VÊFW%Fá&VD÷W76vW2Çì∞¢–¢&WGW&‚G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢ñbá7FFRÁW6W#ÚÊñC””◊W6W$ñBóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢&WGW&‚f«6S∞¢÷fñÊ∆«ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑fˆñB&Vg&W6Ñ6ÜE6∆˜t÷ˆFRáFá&VBì∑–ß–†¶gVÊ7Fñˆ‚ñÁEvó&VD6ÜD6ˆÊÊV7Fñˆ‚á7FGW2ó∞¢6ˆÁ7BÊˆFS“BÇwvó&VD6ÜD6ˆÊÊV7Fñˆ‚rì∂ñbÇÊˆFRó&WGW&„∞¢ÊˆFRÊÜñFFV„◊7FGW3””“v6ˆÊÊV7FVBw««7FGW3””“wˆ∆∆ñÊrs∂ÊˆFRÁFWáD6ˆÁFVÁC◊7FGW3””“vˆff∆ñÊRsÚtˆff∆ñÊR+rG&gG2&R∂WBˆ‚FÜó2FWfñ6Rs¢u&V6ˆÊÊV7FñÊr+r6ÜV6∂ñÊrf˜"ÊWr÷W76vW>(
bs∞ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VD6ÜE6VÊE7FGW2Üf˜&“ó∞¢ñbÇf˜&“ó&WGW&„∞¢6ˆÁ7B7FGW3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑7FGW2ÊñC“wvó&VD6ÜE6VÊE7FGW2s∑7FGW2ÊÜñFFV„◊G'VS∑7FGW2Á7Gñ∆RÊ775FWáC“wFFñÊs£gÇ'É∂f∆WÉ¶ÊˆÊS∂fˆÁB◊6ó¶S£'É∂6ˆ∆˜#¢6ff33∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∑7FGW2Á6WDGG&ñ'WFRÇw&ˆ∆Rr¬w7FGW2rì∂f˜&“Ê&Vf˜&Rá7FGW2ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚6VÊD÷W76vRÜRó∞¢RÁ&WfVÁDFVfV«BÇì∞¢6ˆÁ7Bf˜&”÷RÊ7W'&VÁEF&vWB∆ñÁWC“BÇv÷W76vT&ˆGírí∆'WGFˆ„÷f˜&“ÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rí«7FGW3“BÇwvó&VD6ÜE6VÊE7FGW2rì∞¢6ˆÁ7B&ˆGì÷ñÁWBÁf«VRÁG&ñ“Çí«W6W#◊7FFRÁW6W#ÚÊñB«Fá&VC◊7FFRÊ7FófUFá&VC∞¢ñbÜ'WGFˆ‚ÊFó6&∆VG«∆f˜&“ÊFF6WBÁ6VÊD6ÜV6∂ñÊw«¬W6W'«¬Fá&VBó&WGW&„∞¢ñbÜf˜&“Á6VÊEVÊFñÊt6ÜDñ÷vSÚ‚Çíó&WGW&„∞¢ñbÇ&ˆGíó&WGW&„∞¢6ˆÁ7B∂Wì÷6ÜDG&gD∂WíáW6W"«Fá&VBí∆˜&ñvñÊ√÷ñÁWBÁf«VR«&W«ì÷6ÜE&W«ïF&vWC∞¢6ˆÁ7B7W'&VÁC“Çì”Êf˜&“Êó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””◊W6W"bg7FFRÊ7FófUFá&VC””◊Fá&VC∞¢6ˆÁ7B6Ü˜s÷÷W76vS”Á∂ñbá7FGW2bf7W'&VÁBÇíó∑7FGW2ÊÜñFFV„“÷W76vS∑7FGW2ÁFWáD6ˆÁFVÁC÷÷W76vS∑◊”∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑6Ü˜rÇtˆff∆ñÊR‚÷W76vR6fVB2G&gB‚F6VÊBvÜV‚6ˆÊÊV7FVB‚rì∑&WGW&„∑–¢ñbÜ6ÜE6∆˜t÷ˆFU&WfVÁG56VÊBáFá&VBíó&WGW&„∞¢6ˆÁ7BVÊFñÊt∂Wì÷∂Wí≤sßVÊFñÊr◊6VÊBs∞¢∆WBGFV◊C÷f˜&“Êfñ∆VD6ÜE6VÊC∞¢ñbÇGFV◊Bó∑G'ó∂GFV◊C‘•4Ù‚Á'6RÜ∆ˆ6≈7F˜&vRÊvWDóFV“áVÊFñÊt∂Wíó«¬vÁV∆¬rì∑÷6F6á∑◊–¢6ˆÁ7B&W«îñC’7G&ñÊrá&W«ìÚÊñG«¬rrì∞¢ñbÜGFV◊CÚÊ&ˆGí”÷&ˆGó«∆GFV◊CÚÁ&W«îñB”◊&W«îñG«¬ıÂ≥”ñ÷b’◊≥3g“BˆíÁFW7BÜGFV◊CÚÊñG«¬rríó∞¢GFV◊C◊∂ñC¶7'óFÚÁ&ÊFˆ’UTîBÇí∆&ˆGí«&W«îñG”∞¢–¢f˜&“Êfñ∆VD6ÜE6VÊC÷GFV◊C∞¢G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“áVÊFñÊt∂Wíƒ•4Ù‚Á7G&ñÊvñgíÜGFV◊Bíì∑÷6F6á∑–¢6Ü˜rÇu6VÊFñÊ~(
brì∞¢6ˆÁ7B6VÁC÷vóB6VÊD6ÜD&ˆGíÜ&ˆGí∆'WGFˆ‚¬Çì”Á∞¢ñbÜñÁWBÁf«VS””÷˜&ñvñÊ¬ññÁWBÁf«VS“rs∞¢ñbÜ6ÜE&W«ïF&vWC””◊&W«íó∂6ÜE&W«ïF&vWC÷ÁV∆√∑&VÊFW$6ÜE&W«ïF&vWBÇì∑–¢“«&W«í∆GFV◊BÊñBì∞¢ñbá6VÁBó∞¢FV∆WFRf˜&“Êfñ∆VD6ÜE6VÊC∑6Ü˜rÇrrì∞¢G'ó∂ñbÑ•4Ù‚Á'6RÜ∆ˆ6≈7F˜&vRÊvWDóFV“áVÊFñÊt∂Wíó«¬vÁV∆¬rìÚÊñC””÷GFV◊BÊñBñ∆ˆ6≈7F˜&vRÁ&V÷˜fTóFV“áVÊFñÊt∂Wíì∑÷6F6á∑–¢ñbá&VD6ÜDG&gBÜ∂Wíì””÷˜&ñvñÊ¬ów&óFT6ÜDG&gBÜ∂Wí¬rrì∞¢÷V«6RñbÜ7W'&VÁBÇíó6Ü˜rÇu6VÊBÊ˜B6ˆÊfó&÷VB‚G&gB&WFñÊVB‚F6VÊBFÚ&WG'í6fV«í‚rì∞ß–¶gVÊ7Fñˆ‚˜V‰WFÇÜ÷ˆFS“&∆ˆvñ‚"ó∂6ˆÁ7BFñ∆ˆs“BÇ&WFÑFñ∆ˆr"ì∂ñbÇFñ∆ˆró&WGW&„∂6ˆÁ7B&Vvó7FW#÷÷ˆFS””“'&Vvó7FW"#≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“"#≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„◊&Vvó7FW#≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„“&Vvó7FW#≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC◊&Vvó7FW#Ú$7&VFR66˜VÁB#¢$∆ˆrñ‚#∂ñbÇFñ∆ˆrÊ˜V‚ó∂ñbáGóVˆbFñ∆ˆrÁ6Ü˜t÷ˆF√””“&gVÊ7Fñˆ‚"ñFñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∂V«6RFñ∆ˆrÁ6WDGG&ñ'WFRÇ&˜V‚"¬""ì∑◊–¢BÇ&66˜VÁD'F‚"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á∂ñbÇ7FFRÁW6W"ó∂˜V‰WFÇÇì∑&WGW&„∑÷ÊbÇ'&ˆfñ∆R"«∂f˜&6Tv∆ˆ&√ßG'VW“ì∑vñÊF˜rÁ67&ˆ∆≈FÚá∑F˜£∆&VÜfñ˜#¢&WFÚ'“ì∑“ì∞¢BÇ'6Ü˜u&Vvó7FW""íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„◊G'VS≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„÷f«6S≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC“$7&VFR66˜VÁB'“ì∞¢BÇ'6Ü˜t∆ˆvñ‚"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"¬Çì”Á≤BÇ'&Vvó7FW$f˜&“"íÊÜñFFV„◊G'VS≤BÇ&∆ˆvñ‰f˜&“"íÊÜñFFV„÷f«6S≤BÇ&WFÖFóF∆R"íÁFWáD6ˆÁFVÁC“$∆ˆrñ‚'“ì∞¢BÇ'&W6VÊD6ˆÊfó&“"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BV÷ñ√“BÇ'&VtV÷ñ¬"íÁf«VRÁG&ñ“Çì∂ñbÇV÷ñ««¬V÷ñ¬ÊñÊ6«VFW2Ç$"íó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$VÁFW"ñ˜W"&Vvó7G&Fñˆ‚V÷ñ¬FG&W72fó'7B‚#∑&WGW&„∑÷6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁ&W6VÊBá∑GóS¢'6ñvÁW"∆V÷ñ¬∆˜FñˆÁ3ß∂V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W◊“ì≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢$ñbFÜó266˜VÁBó2vóFñÊr6ˆÊfó&÷Fñˆ‚¬g&W6ÇfW&ñfñ6Fñˆ‚V÷ñ¬Ü2&VV‚&WVW7FVB‚6ÜV6≤ñ˜W"ñÊ&˜Ç‚#∑“ì∞¢BÇ&∆ˆvñÂ7V&÷óB"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂ñbÇBÇ&∆ˆvñ‰GV«B"íÊ6ÜV6∂VBó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%tï$TBó2f˜"GV«G2vVBÇ˜"ˆ∆FW"‚#∑&WGW&„∑÷6ˆÁ7BV÷ñ√“BÇ&∆ˆvñ‰Ê÷R"íÁf«VRÁG&ñ“Çì∂ñbÇV÷ñ¬ÊñÊ6«VFW2Ç$"íó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%∆V6R6ñv‚ñ‚vóFÇFÜRV÷ñ¬FG&W72ˆ‚ñ˜W"tï$TB66˜VÁB‚#∑&WGW&„∑÷6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁ6ñv‰ñÂvóFÖ77v˜&Bá∂V÷ñ¬«77v˜&C¢BÇ&∆ˆvñÂ77v˜&B"íÁf«VW“ì∂ñbÜW'&˜"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜"Ê÷W76vS∑&WGW&„∑“BÇ&WFÑFñ∆ˆr"íÊ6∆˜6RÇì∑Fˆ7BÇ%vV∆6ˆ÷R&6≤FÚtï$TB‚"ì∂vóB&Vg&W6ÖW6W"Çì∂ñbÇvó&VD÷ñÁFVÊÊ6UW6VBÇíñvóBÜ7ñÊ2Çì”Á∂ñbÇvóB˜VÂ6Ü&VEvF6Ö'GíÇíñvóB˜VÂ6Ü&VD6ˆ÷◊VÊóGï˜7BÇì∑“íÇíÊ6F6ÇÜW'&˜#”ÁFˆ7BÜW'&˜%FWáBÜW'&˜"ííó“ì∞¢BÇ'&Vvó7FW%7V&÷óB"íÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆7ñÊ2Çì”Á∂6ˆÁ7BFˆ#“BÇ'&VtFˆ""íÁf«VS∂ñbÇBÇ'&Vt6ˆÊfó&“"íÊ6ÜV6∂VG«¬Fˆ"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$VÁFW"ñ˜W"FFRˆb&ó'FÇÊB6ˆÊfó&“óB‚#∑&WGW&„∑÷6ˆÁ7B&ó'FÉ÷ÊWrFFRÜFˆ"≤%C££"ì∂6ˆÁ7B7WFˆfc÷ÊWrFFRÇì∂7WFˆfbÁ6WDÜ˜W'2É√√√ì∂7WFˆfbÁ6WDgV∆≈ñV"Ü7WFˆfbÊvWDgV∆≈ñV"Çí”Çì∂ñbÜ&ó'FÉÊ7WFˆfbó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%ñ˜R◊W7B&RB∆V7BÇFÚ¶ˆñ‚tï$TB‚#∑&WGW&„∑÷6ˆÁ7BFó7∆ïˆÊ÷S“BÇ'&VtFó7∆îÊ÷R"íÁf«VRÁG&ñ“Çì∂ñbÇFó7∆ïˆÊ÷W«∆Fó7∆ïˆÊ÷RÊ∆VÊwFÉ„#ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$VÁFW"W6W&Ê÷Rˆb(	3#6Ü&7FW'2‚#∑&WGW&„∑÷6ˆÁ7BW6W&Ê÷S“BÇ'&VuW6W""íÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂ñbÇıÂ∂◊£”ïı◊≥2√#“BÚÁFW7BáW6W&Ê÷Ríó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“%W6W"îB◊W7B&R>(	3#6Ü&7FW'2Ü∆WGFW'2¬ÁV÷&W'2¬VÊFW'66˜&W2í‚#∑&WGW&„∑÷6ˆÁ7B∂FF∆W'&˜'”÷vóB6"ÊWFÇÁ6ñvÂWá∂V÷ñ√¢BÇ'&VtV÷ñ¬"íÁf«VRÁG&ñ“Çí«77v˜&C¢BÇ'&Vu77v˜&B"íÁf«VR∆˜FñˆÁ3ß∂FFß∑W6W&Ê÷R∆Fó7∆ïˆÊ÷R∆FFUˆˆeˆ&ó'FÉ¶Fˆ'“∆V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W◊“ì∂ñbÜW'&˜"ó≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC÷W'&˜"Ê÷W76vS∑&WGW&„∑÷ñbÜFFÁ6W76ñˆ‚ó≤BÇ&WFÑFñ∆ˆr"íÊ6∆˜6RÇì∑Fˆ7BÇ%ñ˜W"tï$TB66˜VÁBó2&VGí‚"ì∂vóB&Vg&W6ÖW6W"Çì∑÷V«6W≤BÇ&WFÖ7FGW2"íÁFWáD6ˆÁFVÁC“$6ÜV6≤ñ˜W"V÷ñ¬f˜"FÜR6ˆÊfó&÷Fñˆ‚∆ñÊ≤¬FÜV‚∆ˆrñ‚FÚtï$TB‚#∑◊“ì∞¶7ñÊ2gVÊ7Fñˆ‚6fT&ñˆw&áíÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂ñbÇ7FFRÁW6W"ó&WGW&„∞¢6ˆÁ7B&ñÛ“BÇ'&ˆfñ∆T&ñÚ"íÁf«VRÁG&ñ“Çì∂6ˆÁ7B'WGFˆ„“BÇ&&ñÙf˜&“"ìÚÁVW'ï6V∆V7F˜"Çv'WGFˆÂ∑GóS“'7V&÷óB%“rì∞¢ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC◊G'VS∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“%6fñÊ~(
b#∑–¢G'ó∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁWFFRá∂&ñ˜“íÊWÇ&ñB"«7FFRÁW6W"ÊñBì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢vóB∆ˆE&ˆfñ∆RÇì∑Fˆ7BÇ%ñ˜W"&ñˆw&áíÜ2&VV‚WFFVB‚"ì∑&VÊFW"Çì∞¢÷6F6ÇÜW'"ó∑Fˆ7BÜW'&˜%FWáBÜW'"íì∂ñbÜ'WGFˆ‚ó∂'WGFˆ‚ÊFó6&∆VC÷f«6S∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“%6fR&ñˆw&áí#∑◊–ß–¶7ñÊ2gVÊ7Fñˆ‚6fUW6W&Ê÷RÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7BW6W&Ê÷S“BÇ'6WGFñÊw5W6W&Ê÷R"íÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbÇıÂ∂◊£”ïı◊≥2√#“BÚÁFW7BáW6W&Ê÷Ríó∑7FGW2ÁFWáD6ˆÁFVÁC“%W6W"îB◊W7B&R>(	3#6Ü&7FW'2W6ñÊr∆WGFW'2¬ÁV÷&W'2¬˜"VÊFW'66˜&W2‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%6fñÊrW6W"îN(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Ç'&ˆfñ∆W2"íÁWFFRá∑W6W&Ê÷W“íÊWÇ&ñB"«7FFRÁW6W"ÊñBì∞¢ñbÜW'&˜"ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜"Ê6ˆFS””“##3SR#Ú%FÜBW6W"îBó2«&VGíF∂V‚‚∆V6R6Üˆ˜6RÊ˜FÜW"‚#¶W'&˜"Ê÷W76vS∑&WGW&„∑–¢vóB∆ˆE&ˆfñ∆RÇì∑7FGW2ÁFWáD6ˆÁFVÁC“%W6W"îBWFFVB‚#∑&VÊFW"Çì∞ß–¶7ñÊ2gVÊ7Fñˆ‚6fTV÷ñ¬ÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7BV÷ñ√“BÇ'6WGFñÊw4V÷ñ¬"íÁf«VRÁG&ñ“Çì∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbÇV÷ñ¬ó∑7FGW2ÁFWáD6ˆÁFVÁC“$VÁFW"f∆ñBV÷ñ¬FG&W72‚#∑&WGW&„∑–¢ñbÜV÷ñ¬ÁFÙ∆˜vW$66RÇì””’7G&ñÊrá7FFRÁW6W"ÊV÷ñ««¬""íÁFÙ∆˜vW$66RÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“%FÜBó2«&VGíñ˜W"7W'&VÁBV÷ñ¬FG&W72‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%&WVW7FñÊrV÷ñ¬6ÜÊv^(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁWFFUW6W"á∂V÷ñ«“«∂V÷ñ≈&VFó&V7EFÛßvñÊF˜rÊ∆ˆ6Fñˆ‚Ê˜&ñvñ‚∑vñÊF˜rÊ∆ˆ6Fñˆ‚ÁFÜÊ÷W“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢$6ˆÊfó&÷Fñˆ‚&WVW7FVB‚6ÜV6≤ñ˜W"V÷ñ¬ñÊ&˜ÇÜÊB7“fˆ∆FW"íÊBfˆ∆∆˜r7W&6^(	ó26ˆÊfó&÷Fñˆ‚ñÁ7G'V7FñˆÁ2‚ñ˜W"FG&W72÷íÊ˜B6ÜÊvRVÁFñ¬6ˆÊfó&÷VB‚#∞ß–¶7ñÊ2gVÊ7Fñˆ‚6fU77v˜&BÜRó∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B77v˜&C“BÇ'6WGFñÊw577v˜&B"íÁf«VS∂6ˆÁ7B6ˆÊfó&”“BÇ'6WGFñÊw577v˜&D6ˆÊfó&“"íÁf«VS∂6ˆÁ7B7FGW3“BÇ'6WGFñÊw57FGW2"ì∞¢ñbá77v˜&BÊ∆VÊwFÉ√Çó∑7FGW2ÁFWáD6ˆÁFVÁC“%W6RB∆V7BÇ6Ü&7FW'2f˜"ñ˜W"77v˜&B‚#∑&WGW&„∑–¢ñbá77v˜&B”÷6ˆÊfó&“ó∑7FGW2ÁFWáD6ˆÁFVÁC“%FÜR77v˜&G2FÚÊ˜B÷F6Ç‚#∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC“%WFFñÊr77v˜&N(
b#∞¢6ˆÁ7B∂W'&˜'”÷vóB6"ÊWFÇÁWFFUW6W"á∑77v˜&G“ì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜#ˆW'&˜"Ê÷W76vS¢%77v˜&BWFFVB7V66W76gV∆«í‚#∞¢ñbÇW'&˜"ó≤BÇ'6WGFñÊw577v˜&B"íÁf«VS“"#≤BÇ'6WGFñÊw577v˜&D6ˆÊfó&“"íÁf«VS“"#∑–ß–¶7ñÊ2gVÊ7Fñˆ‚∆ˆv˜WBÇó∂Fˆ7V÷VÁBÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB◊7F˜÷∆ófR÷÷VFñríì∂6∆V%vó&VEvF6Ö&WGW&‚Çì∂ñbá7FFRÁ&V«Fñ÷T6ÜÊÊV¬ó∂vóB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÁ&V«Fñ÷T6ÜÊÊV¬ì∑7FFRÁ&V«Fñ÷T6ÜÊÊV√÷ÁV∆√∑÷ñbá7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV¬ó∂vóB6"Á&V÷˜fT6ÜÊÊV¬á7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV¬ì∑7FFRÊÊ˜Fñfñ6Fñˆ‰6ÜÊÊV√÷ÁV∆√∑÷vóB6"ÊWFÇÁ6ñv‰˜WBÇì∑7FFRÁW6W#÷ÁV∆√∑7FFRÁ&ˆfñ∆S÷ÁV∆√∑7FFRÊ6ˆ÷◊VÊóFñW3’µ”∑7FFRÁFá&VG3’µ”∑Fˆ7BÇ$∆ˆvvVB˜WB‚"ì∂ÊbÇ&Üˆ÷R"ó–ß6"ÊWFÇÊˆ‰WFÖ7FFT6ÜÊvRÇÜWfVÁB«6W76ñˆ‚ì”Á∞¢ñbÜWfVÁC””“tî‰ïDî≈ı4U54îÙ‚w«¬ÜWfVÁB”“uU4U%ıUDDTBrbg7FFRÁW6W#ÚÊñC””◊6W76ñˆ„ÚÁW6W#ÚÊñBíó&WGW&„∞¢6WEFñ÷V˜WBÇÇì”Á∂ñbÇvó&VE&W7F˜&ñÊu&˜WFRó&Vg&W6ÖW6W"ÇíÊ6F6ÇÜW'&˜#”Ê6ˆÁ6ˆ∆RÁv&‚ÜW'&˜"íì∑“√ì∞ß“ì∞¶6ˆÁ7Btï$TEı$ıUDUÙ¥Uì“wvó&VCß&˜WFSßc"s∞¶6ˆÁ7Btï$TEÙ$4µı5D4µÙ¥Uì“wvó&VC¶&6≤◊7F6≥ßcs∞¶6ˆÁ7Btï$TEÙ$4µı5D4µÙƒî‘ïC”C∞¶∆WBvó&VE&W7F˜&ñÊu&˜WFS◊G'VS∞¶∆WBvó&VD&6¥'W7ì÷f«6S∞¶∆WBvó&VE&˜WFTÜó7F˜'ì’µ”∞¶∆WBvó&VD∆7E&˜WFS÷ÁV∆√∞¶∆WBvó&VD'&˜w6W$FWFÉ”∞¶∆WBvó&VD'&˜w6W$Üó7F˜'ï&VGì÷f«6S∞¶∆WBvó&VD'&˜w6W%&W7F˜&S’&ˆ÷ó6RÁ&W6ˆ«fRÇì∞¶∆WBvó&VD'&˜w6W%&W7F˜&U6WVVÊ6S”∞¶gVÊ7Fñˆ‚vó&VD'&˜w6W$VÁG'íáW6W$ñB∆VÁG'ì÷Üó7F˜'íÁ7FFSÚÁvó&VE&˜WFRó∞¢&WGW&‚VÁG'ìÚÁ&˜WFSÚÁW6W$ñC””◊W6W$ñBbgGóVˆbVÁG'íÁ&˜WFRÁvS””“w7G&ñÊrrb`¢ÁV÷&W"Êó56fTñÁFVvW"ÜVÁG'íÊFWFÇíbfVÁG'íÊFWFÉ„”ˆVÁG'ì¶ÁV∆√∞ß–¶gVÊ7Fñˆ‚w&óFUvó&VD'&˜w6W%&˜WFRá&˜WFR«W6Çó∞¢6ˆÁ7BFWFÉ◊W6É˜vó&VD'&˜w6W$FWFÇ≥ßvó&VD'&˜w6W$FWFÉ∞¢6ˆÁ7BVÁG'ì◊∑&˜WFR∆FWFÇ∆&6µ7F6≥ßvó&VE&˜WFTÜó7F˜'ó”∞¢G'ó∞¢ñbÇW6Çbgvó&VD'&˜w6W$Üó7F˜'ï&VGíbd•4Ù‚Á7G&ñÊvñgíÜÜó7F˜'íÁ7FFSÚÁvó&VE&˜WFRì””‘•4Ù‚Á7G&ñÊvñgíÜVÁG'ííó&WGW&„∞¢6ˆÁ7BÊWáC◊≤‚‚ÊÜó7F˜'íÁ7FFR«vó&VE&˜WFS¶VÁG'ó”∞¢ñbáW6ÇñÜó7F˜'íÁW6Ö7FFRÜÊWáB¬rrì∞¢V«6RÜó7F˜'íÁ&W∆6U7FFRÜÊWáB¬rrì∞¢vó&VD'&˜w6W$FWFÉ÷FWFÉ∞¢vó&VD'&˜w6W$Üó7F˜'ï&VGì◊G'VS∞¢÷6F6ÇÜW'&˜"ó∞¢vó&VD'&˜w6W$FWFÉ”∞¢vó&VD'&˜w6W$Üó7F˜'ï&VGì÷f«6S∞¢6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B6fRtï$TB'&˜w6W"Üó7F˜'ír∆W'&˜"ì∞¢–ß–¶gVÊ7Fñˆ‚vó&VE&˜WFTñFVÁFóGíá&˜WFRó∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑&˜WFRÁW6W$ñB«&˜WFRÁvR«&˜WFRÊ6ˆ÷◊VÊóGîñB«&˜WFRÊ6ˆ÷◊VÊóGï6V7Fñˆ‚«&˜WFRÊ6ˆ÷◊VÊóGî÷ÊvW$˜V‚«&˜WFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V‚«&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñB«&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊR«&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñB«&˜WFRÊ÷V÷&W$ñB«&˜WFRÁFá&VDñB«&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚«&˜WFRÊFó66˜fW'î÷ˆFR«&˜WFRÁ6ˆ6ñ≈F"«&˜WFRÊVFóD66˜VÁD˜V‚«&˜WFRÁ7F˜&U6V7Fñˆ‚«&˜WFRÊvñgEF&vWB«&˜WFRÁ6Ê7GV'î6ˆ◊Êñˆ‰ñB«&˜WFRÁ6Ê7GV'ïfñWu“ì∞ß–¶6ˆÁ7Bvó&VE67&ˆ∆≈˜6óFñˆÁ3÷ÊWr÷Çì∞¶gVÊ7Fñˆ‚vó&VE67&ˆ∆ƒ∂Wíá&˜WFRó∞¢&WGW&‚•4Ù‚Á7G&ñÊvñgíÖ∑vó&VE&˜WFTñFVÁFóGíá&˜WFRí«&˜WFRÊ6ˆ÷◊VÊóGîfVVEvR«&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvU“ì∞ß–¶gVÊ7Fñˆ‚&V÷V÷&W%vó&VE67&ˆ∆¬Çó∞¢ñbávó&VE&W7F˜&ñÊu&˜WFW««vó&VD&6¥'W7ó«¬vó&VD∆7E&˜WFRó&WGW&„∞¢6ˆÁ7BFá&VDñC◊vó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñG««vó&VD∆7E&˜WFRÁFá&VDñC∞¢6ˆÁ7B∆ˆs◊Fá&VDñBbgFá&VDñC””◊7FFRÊ7FófUFá&VCÚBÇv6ÜD∆ˆrrì¶ÁV∆√∞¢6ˆÁ7B&˜VÊG3÷∆ˆsÚÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∞¢6ˆÁ7B÷W76vS÷&˜VÊG3ı≤‚‚Ê∆ˆrÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷6ÜB÷÷W76vR÷ñE“rï“ÊfñÊBÜÊˆFS”ÊÊˆFRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÊ&˜GFˆ”Ê&˜VÊG2ÁF˜ì¶ÁV∆√∞¢6ˆÁ7B∂Wì◊vó&VE67&ˆ∆ƒ∂Wíávó&VD∆7E&˜WFRì∞¢vó&VE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRÜ∂Wíì∞¢vó&VE67&ˆ∆≈˜6óFñˆÁ2Á6WBÜ∂Wí«∞¢F˜ßvñÊF˜rÁ67&ˆ∆≈í¿¢6ÜEF˜¶∆ˆsÚÁ67&ˆ∆≈F˜ÛˆÁV∆¬¿¢÷W76vTñC¶÷W76vSÚÊFF6WBÊ6ÜD÷W76vTñB¿¢÷W76vTˆfg6WC¶÷W76vSˆ÷W76vRÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷&˜VÊG2ÁF˜£ ¢“ì∞¢ñbávó&VE67&ˆ∆≈˜6óFñˆÁ2Á6ó¶S„óvó&VE67&ˆ∆≈˜6óFñˆÁ2ÊFV∆WFRávó&VE67&ˆ∆≈˜6óFñˆÁ2Ê∂Wó2ÇíÊÊWáBÇíÁf«VRì∞ß–¶7ñÊ2gVÊ7Fñˆ‚&W7F˜&Uvó&VE67&ˆ∆¬á&˜WFRó∞¢6ˆÁ7B˜6óFñˆ„◊vó&VE67&ˆ∆≈˜6óFñˆÁ2ÊvWBávó&VE67&ˆ∆ƒ∂Wíá&˜WFRíì∞¢ñbÇ˜6óFñˆ‚ó&WGW&„∞¢6ˆÁ7B6WVVÊ6S◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6R«W6W$ñC◊7FFRÁW6W#ÚÊñG«∆ÁV∆¬«vS◊7FFRÁvR∆6ˆ÷◊VÊóGîñC◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB∆7FófUFá&VC◊7FFRÊ7FófUFá&VC∞¢6ˆÁ7B7W'&VÁC“Çì”Á6WVVÊ6S””◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6Rbbá7FFRÁW6W#ÚÊñG«∆ÁV∆¬ì””◊W6W$ñBbg7FFRÁvS””◊vRbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGîñBbg7FFRÊ7FófUFá&VC””÷7FófUFá&VC∞¢ñbá&˜WFRÁW6W$ñB”◊W6W$ñG«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B∆ˆs“BÇv6ÜD∆ˆrrì∞¢6ˆÁ7BFá&VDñC◊&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñG««&˜WFRÁFá&VDñC∞¢ñbÜ∆ˆrbgFá&VDñBbg7FFRÊ7FófUFá&VC””◊Fá&VDñBbg˜6óFñˆ‚Ê6ÜEF˜”÷ÁV∆¬ó∞¢6ˆÁ7B6V∆V7F˜#◊˜6óFñˆ‚Ê÷W76vTñCÚu∂FF÷6ÜB÷÷W76vR÷ñC“"r¥552ÊW66Rá˜6óFñˆ‚Ê÷W76vTñBí≤r%“s¶ÁV∆√∞¢∆WBÊ6Ü˜#◊6V∆V7F˜#ˆ∆ˆrÁVW'ï6V∆V7F˜"á6V∆V7F˜"ì¶ÁV∆√∞¢f˜"Ü∆WBvS”∑6V∆V7F˜"bbÊ6Ü˜"bgvó&VDˆ∆FW$÷W76vW2Ê÷˜&RbgvS√∑vR≤≤ó∞¢6ˆÁ7Bfó'7C◊7FFRÊ÷W76vW5≥”ÚÊñC∞¢vóB∆ˆEvó&VDˆ∆FW$÷W76vW2Çì∞¢ñbÇ7W'&VÁBÇó«¬∆ˆrÊó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊Fá&VDñBó&WGW&„∞¢Ê6Ü˜#÷∆ˆrÁVW'ï6V∆V7F˜"á6V∆V7F˜"ì∞¢ñbá7FFRÊ÷W76vW5≥”ÚÊñC””÷fó'7Bñ'&V≥∞¢–¢∆ˆrÁ67&ˆ∆≈F˜÷Ê6Ü˜#ˆ∆ˆrÁ67&ˆ∆≈F˜∂Ê6Ü˜"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜÷∆ˆrÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇíÁF˜◊˜6óFñˆ‚Ê÷W76vTˆfg6WCß˜6óFñˆ‚Ê6ÜEF˜∞¢–¢ñbÜ7W'&VÁBÇíóvñÊF˜rÁ67&ˆ∆≈FÚá∑F˜ß˜6óFñˆ‚ÁF˜∆&VÜfñ˜#¢vñÁ7FÁBw“ì∞ß–¶∆WBvó&VE67&ˆ∆ƒg&÷S÷ÁV∆√∞¶gVÊ7Fñˆ‚VWVUvó&VE67&ˆ∆≈6Ê6Ü˜BÇó∞¢ñbávó&VE67&ˆ∆ƒg&÷R”÷ÁV∆«««vó&VE&W7F˜&ñÊu&˜WFW««vó&VD&6¥'W7ó«¬vó&VD∆7E&˜WFRó&WGW&„∞¢6ˆÁ7B&˜WFS◊vó&VD∆7E&˜WFS∞¢vó&VE67&ˆ∆ƒg&÷S◊&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”Á∑vó&VE67&ˆ∆ƒg&÷S÷ÁV∆√∂ñbávó&VD∆7E&˜WFS””◊&˜WFRó&V÷V÷&W%vó&VE67&ˆ∆¬Çì∑“ì∞ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw67&ˆ∆¬r∆WfVÁC”Á∞¢ñbÜWfVÁBÁF&vWC””÷Fˆ7V÷VÁG«∆WfVÁBÁF&vWC””“BÇv6ÜD∆ˆrríóVWVUvó&VE67&ˆ∆≈6Ê6Ü˜BÇì∞ß“«∂6GW&SßG'VR«76ófSßG'VW“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«&V÷V÷&W%vó&VE67&ˆ∆¬«G'VRì∞¶gVÊ7Fñˆ‚WFFUvó&VD&6¥'WGFˆ‚Çó∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD&6¥'WGFˆ‚rì∞¢ñbÜ'WGFˆ‚ñ'WGFˆ‚ÊÜñFFV„“vó&VE&˜WFTÜó7F˜'íÊ∆VÊwFá««vó&VD&6¥'W7ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚vó&VDvÙ&6≤Çó∞¢ñbÜv∆ˆ&≈&ˆfñ∆U&WfñWró∂6∆˜6Tv∆ˆ&≈&ˆfñ∆U&WfñWráG'VRì∑&WGW&„∑–¢ñbávó&VD&6¥'W7ó«¬vó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÇó&WGW&„∞¢ñbávó&VD'&˜w6W$Üó7F˜'ï&VGíbgvó&VD'&˜w6W$FWFÉ„ó∞¢Üó7F˜'íÊ&6≤Çì∞¢&WGW&„∞¢–¢6ˆÁ7B&˜WFS◊vó&VE&˜WFTÜó7F˜'íÁ˜Çì∞¢ñbá&˜WFRÁW6W$ñB”“á7FFRÁW6W#ÚÊñG«∆ÁV∆¬íó∑vó&VE&˜WFTÜó7F˜'ì’µ”∑6fUvó&VE&˜WFRÇì∑&WGW&„∑–¢vó&VD&6¥'W7ì◊G'VS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢G'ó∂ñbÜvóB&W7F˜&Uvó&VE&˜WFRá&˜WFRíñvóB&W7F˜&Uvó&VE67&ˆ∆¬á&˜WFRì∂V«6RÊbÇvÜˆ÷Rrì∑–¢6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∑vó&VD∆7E&˜WFS÷ÁV∆√∑vó&VD&6¥'W7ì÷f«6S∑6fUvó&VE&˜WFRÇì∑WFFUvó&VD&6¥'WGFˆ‚Çì∑–ß–†¶gVÊ7Fñˆ‚ó5vó&VDñÊ&˜Ö&˜WFRá&˜WFRó∞¢&WGW&‚&˜WFSÚÁvS””“v6ÜG2rbb&˜WFRÁFá&VDñBbb≤vFó&V7Br¬vw&˜W2u“ÊñÊ6«VFW2á&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚ì∞ß–¶gVÊ7Fñˆ‚6fUvó&VE&˜WFRá&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'ì÷f«6Ró∞¢ñbávó&VE&W7F˜&ñÊu&˜WFW««vó&VD&6¥'W7íó&WGW&„∞¢6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÁvS””“v6ˆ÷◊VÊóGír∆6ˆ÷◊VÊóGï&ˆfñ∆TñC÷6ˆ÷◊VÊóGì˜7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC¶ÁV∆√∞¢6ˆÁ7B&˜WFS◊∞¢W6W$ñCß7FFRÁW6W#ÚÊñG«∆ÁV∆¬¿¢vSß7FFRÁvR¿¢6ˆ÷◊VÊóGîñC¶6ˆ÷◊VÊóGì˜7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC¶ÁV∆¬¿¢6ˆ÷◊VÊóGï6V7Fñˆ„¶6ˆ÷◊VÊóGì˜7FFRÊ6ˆ÷◊VÊóGïF#¶ÁV∆¬¿¢6ˆ÷◊VÊóGîfVVEvS¶6ˆ÷◊VÊóGíbgvó&VDfVVEvRÁ66˜S””÷6ˆ÷◊VÊóGîfVVEvU66˜Rá7FFRÁW6W#ÚÊñB«7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñB«7FFRÊ6ˆ÷◊VÊóGïF"ì˜vó&VDfVVEvRÁvS¶ÁV∆¬¿¢6ˆ÷◊VÊóGîFó&V7F˜'ïvS¶6ˆ÷◊VÊóGíbg7FFRÊ6ˆ÷◊VÊóGïF#””“v÷V÷&W'2rbgvó&VDFó&V7F˜'ïvRÁ66˜S””◊7FFRÁW6W#ÚÊñB≤s¢r∑7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC˜vó&VDFó&V7F˜'ïvRÁvS¶ÁV∆¬¿¢6ˆ÷◊VÊóGî÷ÊvW$˜V„¶6ˆ÷◊VÊóGíbg7FFRÊ÷ÊvW$˜V‚¿¢6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V„¶6ˆ÷◊VÊóGíbg7FFRÊ∆VFW&&ˆ&D˜V‚¿¢6ˆ÷◊VÊóGï&ˆfñ∆TñB¿¢6ˆ÷◊VÊóGïvñ∂îñC¶6ˆ÷◊VÊóGìÚBÇv6ˆ÷◊VÊóGïvñ∂ï&VFW"rìÚÊFF6WBÁvñ∂îñC¶ÁV∆¬¿¢6ˆ÷◊VÊóGï&ˆfñ∆UÊS¶6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊSÚÁW6W$ñC””÷6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRÊ6ñC””◊7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC˜7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRÁÊS¶ÁV∆¬¿¢6ˆ÷◊VÊóGïFá&VDñC¶6ˆ÷◊VÊóGíbg7FFRÊ6ˆ÷◊VÊóGïF#””“v6ÜG2rbb6ˆ÷◊VÊóGï&ˆfñ∆TñC˜7FFRÊ7FófUFá&VC¶ÁV∆¬¿¢÷V÷&W$ñCß7FFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rs˜7FFRÁfñWvñÊu&ˆfñ∆SÚÊñC¶ÁV∆¬¿¢Fá&VDñCß7FFRÁvS””“v6ÜG2s˜7FFRÊ7FófUFá&VC¶ÁV∆¬¿¢v∆ˆ&ƒ6ÜE6V7Fñˆ„ß7FFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚¿¢Fó66˜fW'î÷ˆFSß7FFRÊFó66˜fW'î÷ˆFR¿¢6ˆ6ñ≈F#ß7FFRÁ&ˆfñ∆U6ˆ6ñ≈F"¿¢VFóD66˜VÁD˜V„ß7FFRÁvS””“w&ˆfñ∆Rrbg7FFRÊVFóD66˜VÁD˜V‚¿¢7F˜&U6V7Fñˆ„ßvó&VE7F˜&U6V7Fñˆ‚¿¢vñgEF&vWCß7FFRÁvS””“w7F˜&Rrbgvó&VE7F˜&U6V7Fñˆ„””“vvñgG2s˜vó&VDvñgEF&vWC¶ÁV∆¬¿¢6Ê7GV'î6ˆ◊Êñˆ‰ñCß7FFRÁvS””“wWG2s˜7FFRÁñˆ∂î∆ó7FñÊt6ˆ◊Êñˆ‰ñC¶ÁV∆¬¿¢6Ê7GV'ïfñWsß7FFRÁñˆ∂ï6Ê7GV'ïfñWp¢”∞¢6ˆÁ7B66˜VÁD6ÜÊvVC◊vó&VD∆7E&˜WFRbgvó&VD∆7E&˜WFRÁW6W$ñB”◊&˜WFRÁW6W$ñC∞¢6ˆÁ7B6ÜÊvVC◊vó&VD∆7E&˜WFRbb66˜VÁD6ÜÊvVBbgvó&VE&˜WFTñFVÁFóGíávó&VD∆7E&˜WFRí”◊vó&VE&˜WFTñFVÁFóGíá&˜WFRì∞¢6ˆÁ7B&W∆6S◊&W∆6TñÊ&˜Ñ6ˆ÷◊VÊóGîVÁG'ì””◊G'VRbf6ÜÊvVBbfó5vó&VDñÊ&˜Ö&˜WFRávó&VE&˜WFTÜó7F˜'íÊBÇ”ííb`¢vó&VD∆7E&˜WFRÁvS””“v6ˆ÷◊VÊóGírbgvó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGï6V7Fñˆ„””“v6ÜG2rbbvó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBb`¢&˜WFRÁvS””“v6ˆ÷◊VÊóGírbg&˜WFRÊ6ˆ÷◊VÊóGîñC””◊vó&VD∆7E&˜WFRÊ6ˆ÷◊VÊóGîñBbd&ˆˆ∆V‚á&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBì∞¢ñbÜ66˜VÁD6ÜÊvVBó∑vó&VE&˜WFTÜó7F˜'ì’µ”∑vó&VD'&˜w6W$FWFÉ”∑–¢V«6RñbÜ6ÜÊvVBbb&W∆6Ró∞¢vó&VE&˜WFTÜó7F˜'íÁW6Çávó&VD∆7E&˜WFRì∞¢ñbávó&VE&˜WFTÜó7F˜'íÊ∆VÊwFÉÂtï$TEÙ$4µı5D4µÙƒî‘ïBóvó&VE&˜WFTÜó7F˜'íÁ6ÜñgBÇì∞¢–¢vó&VD∆7E&˜WFS◊&˜WFS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢w&óFUvó&VD'&˜w6W%&˜WFRá&˜WFR∆6ÜÊvVBbb&W∆6Rbgvó&VD'&˜w6W$Üó7F˜'ï&VGíì∞¢G'ó∞¢6W76ñˆÂ7F˜&vRÁ6WDóFV“Ötï$TEı$ıUDUÙ¥Uíƒ•4Ù‚Á7G&ñÊvñgíá&˜WFRíì∞¢6W76ñˆÂ7F˜&vRÁ6WDóFV“Ötï$TEÙ$4µı5D4µÙ¥Uíƒ•4Ù‚Á7G&ñÊvñgíávó&VE&˜WFTÜó7F˜'ííì∞¢–¢6F6ÇÜW'&˜"ó∂6ˆÁ6ˆ∆RÁv&‚Çt6˜V∆BÊ˜B6fRtï$TB&˜WFRr∆W'&˜"ì∑–ß–¶gVÊ7Fñˆ‚f∆ñEvó&VD&6µ7F6≤á&˜WFW2«W6W$ñBó∞¢&WGW&‚'&íÊó4'&íá&˜WFW2ì˜&˜WFW2Êfñ«FW"á&˜WFS”Á&˜WFSÚÁW6W$ñC””◊W6W$ñBbgGóVˆb&˜WFRÁvS””“w7G&ñÊrríÁ6∆ñ6RÇ’tï$TEÙ$4µı5D4µÙƒî‘ïBì•µ”∞ß–¶gVÊ7Fñˆ‚&VEvó&VD&6µ7F6≤áW6W$ñBó∞¢G'ó∞¢6ˆÁ7B&˜WFW3‘•4Ù‚Á'6Rá6W76ñˆÂ7F˜&vRÊvWDóFV“Ötï$TEÙ$4µı5D4µÙ¥Uíó«¬uµ“rì∞¢&WGW&‚f∆ñEvó&VD&6µ7F6≤á&˜WFW2«W6W$ñBì∞¢÷6F6ÇÜW'&˜"ó∑&WGW&‚µ”∑–ß–¶gVÊ7Fñˆ‚&VEvó&VE&˜WFRÇó∞¢G'ó∞¢6ˆÁ7B&˜WFS‘•4Ù‚Á'6Rá6W76ñˆÂ7F˜&vRÊvWDóFV“Ötï$TEı$ıUDUÙ¥Uíó«¬vÁV∆¬rì∞¢ñbá&˜WFRó&WGW&‚&˜WFS∞¢&WGW&‚∞¢vSß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7EvRró«¬vÜˆ÷Rr¿¢6ˆ÷◊VÊóGîñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGírí¿¢6ˆ÷◊VÊóGï&ˆfñ∆TñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶∆7D6ˆ÷◊VÊóGï&ˆfñ∆Rrí¿¢÷V÷&W$ñCß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶˜VÊVD÷V÷&W"rí¿¢v∆ˆ&ƒ6ÜE6V7Fñˆ„ß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VC¶v∆ˆ&ƒ6ÜE6V7Fñˆ‚rí¿¢7F˜&U6V7Fñˆ„ß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VCß7F˜&U6V7Fñˆ‚rí¿¢6Ê7GV'ïfñWsß6W76ñˆÂ7F˜&vRÊvWDóFV“Çwvó&VCß6Ê7GV'ïfñWrrê¢”∞¢÷6F6ÇÜW'&˜"ó∑&WGW&‚∑vS¢vÜˆ÷Rw”∑–ß–ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çw˜7FFRr∆WfVÁC”Á∞¢ñbávó&VE&W7F˜&ñÊu&˜WFRó&WGW&„∞¢6ˆÁ7B6WVVÊ6S“≤∑vó&VD'&˜w6W%&W7F˜&U6WVVÊ6S∞¢6ˆÁ7BVÁG'ì÷WfVÁBÁ7FFSÚÁvó&VE&˜WFS∞¢vó&VD&6¥'W7ì◊G'VS∑WFFUvó&VD&6¥'WGFˆ‚Çì∞¢vó&VD'&˜w6W%&W7F˜&S◊vó&VD'&˜w6W%&W7F˜&RÁFÜV‚Ü7ñÊ2Çì”Á∞¢ñbá6WVVÊ6R”◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6Ró&WGW&„∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñG«∆ÁV∆√∞¢6ˆÁ7BF&vWC◊vó&VD'&˜w6W$VÁG'íáW6W$ñB∆VÁG'ìÛ˜∑“ì∞¢vó&VD'&˜w6W$FWFÉ◊F&vWCÚÊFWFá«√∞¢vó&VE&˜WFTÜó7F˜'ì◊f∆ñEvó&VD&6µ7F6≤áF&vWCÚÊ&6µ7F6≤«W6W$ñBì∞¢G'ó∞¢ñbáF&vWBbfvóB&W7F˜&Uvó&VE&˜WFRáF&vWBÁ&˜WFRíó∞¢ñbá6WVVÊ6S””◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6RñvóB&W7F˜&Uvó&VE67&ˆ∆¬áF&vWBÁ&˜WFRì∞¢÷V«6RÊbÇvÜˆ÷Rrì∞¢÷6F6ÇÜW'&˜"ó∞¢Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∞¢ÊbÇvÜˆ÷Rrì∞¢÷fñÊ∆«ó∞¢ñbá6WVVÊ6S””◊vó&VD'&˜w6W%&W7F˜&U6WVVÊ6Ró∞¢vó&VD∆7E&˜WFS÷ÁV∆√∞¢vó&VD&6¥'W7ì÷f«6S∞¢6fUvó&VE&˜WFRÇì∞¢–¢–¢“ì∞ß“ì∞ßvñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«6fUvó&VE&˜WFRì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÜFˆ7V÷VÁBÁfó6ñ&ñ∆óGï7FFS””“vÜñFFV‚ró6fUvó&VE&˜WFRÇì∑“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁVWVT÷ñ7&˜F6≤á6fUvó&VE&˜WFRí«G'VRì∞¶7ñÊ2gVÊ7Fñˆ‚&W7F˜&Uvó&VE&˜WFRá&˜WFRó∞¢ñbÑˆ&¶V7BÊÜ4˜v‚á&˜WFR¬wW6W$ñBríbg&˜WFRÁW6W$ñB”“á7FFRÁW6W#ÚÊñG«∆ÁV∆¬íó&WGW&‚f«6S∞¢ñbÇ7FFRÁW6W"be≤v÷V÷&W"◊&ˆfñ∆Rr¬w&ˆfñ∆R◊6ˆ6ñ¬r¬vv∆ˆ&¬÷÷V÷&W'2r¬v6ˆ÷◊VÊóGír¬vÊ˜Fñfñ6FñˆÁ2r¬v6ÜG2u“ÊñÊ6«VFW2á&˜WFRÁvRíó&WGW&‚f«6S∞¢ñbá&˜WFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rrbg&˜WFRÊ÷V÷&W$ñBó∞¢vóB˜V‰÷V÷&W%&ˆfñ∆Rá&˜WFRÊ÷V÷&W$ñBì∞¢&WGW&‚7FFRÁvS””“v÷V÷&W"◊&ˆfñ∆Rs∞¢–¢ñbá&˜WFRÁvS””“v6ˆ÷◊VÊóGírbg&˜WFRÊ6ˆ÷◊VÊóGîñBó∞¢ñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbg&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊRó7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊS◊∂6ñCß&˜WFRÊ6ˆ÷◊VÊóGîñB«W6W$ñCß&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«ÊSß&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊW”∞¢6ˆÁ7B6V7Fñˆ„◊&˜WFRÊ6ˆ÷◊VÊóGï6V7FñˆÁ«¬v∆FW7Bs∞¢vó&VDfVVEvS◊∑66˜S¶6ˆ÷◊VÊóGîfVVEvU66˜Rá7FFRÁW6W"ÊñB«&˜WFRÊ6ˆ÷◊VÊóGîñB«6V7Fñˆ‚í«vSß&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîfVVEvRó”∞¢ñbá6V7Fñˆ„””“v÷V÷&W'2ró∞¢vó&VDFó&V7F˜'ïvS◊∑66˜Sß7FFRÁW6W"ÊñB≤s¢r∑&˜WFRÊ6ˆ÷◊VÊóGîñB«vSß&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvRó”∞¢–¢6ˆÁ7B&W7F˜&UFá&VDñC◊6V7Fñˆ„””“v6ÜG2rbb&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbb&˜WFRÊ6ˆ÷◊VÊóGî÷ÊvW$˜V„˜&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñC¶ÁV∆√∞¢vóB˜V‰6ˆ÷◊VÊóGíá&˜WFRÊ6ˆ÷◊VÊóGîñB«6V7Fñˆ‚«∑&W7F˜&UFá&VDñG“ì∞¢ñbÇ7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró&WGW&‚G'VS∞¢ñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbbá6V7Fñˆ‚”“w&ˆfñ∆Rw««&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB”◊7FFRÁW6W"ÊñBíó∞¢vóB˜V‰6ˆ÷◊VÊóGî÷V÷&W%&ˆfñ∆Rá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñB«&˜WFRÊ6ˆ÷◊VÊóGîñBì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñC””◊7FFRÁW6W"ÊñG««6V7Fñˆ„””“w&ˆfñ∆Rró∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çw&ˆfñ∆Rrì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGî÷ÊvW$˜V‚be≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ríó∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv÷ÊvW"rì∞¢÷V«6RñbÇ&W7F˜&UFá&VDñBbe≤v6ÜG2r¬vÊ˜Fñfñ6FñˆÁ2u“ÊñÊ6«VFW2á6V7Fñˆ‚íó∞¢vóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚á6V7Fñˆ‚ì∞¢–¢ñbá&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñBó∞¢6ˆÁ7BVÁG&ñW3÷6ˆ÷◊VÊóGîfVVE˜7G2Çwvñ∂ír«7FFRÁ˜7G2«7FFRÊ6ˆ÷◊VÊóGï˜7D6ˆ∆∆V7FñˆÁ2ì∞¢6ˆÁ7B7W'&VÁC÷VÁG&ñW2ÊfñÊBá˜7C”Á˜7BÊñC””◊&˜WFRÊ6ˆ÷◊VÊóGïvñ∂îñBì∞¢ñbÜ7W'&VÁBñ˜V‰6ˆ÷◊VÊóGïvñ∂íá7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbg7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆UÊSÚÁÊR”“w6fVBs¢VÁG&ñW2Êfñ«FW"á˜7C”Á˜7BÊWFÜ˜%ˆñC””÷7W'&VÁBÊWFÜ˜%ˆñBì¶VÁG&ñW2∆7W'&VÁBÊñBì∞¢÷V«6Rñbá&˜WFRÊ6ˆ÷◊VÊóGî∆VFW&&ˆ&D˜V‚bb7FFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbb7FFRÊ7FófUFá&VBñvóB˜V‰6ˆ÷◊VÊóGî∆VFW&&ˆ&BÇì∞¢ñbá6V7Fñˆ„””“v÷V÷&W'2rbb&˜WFRÊ6ˆ÷◊VÊóGï&ˆfñ∆TñBbf6ˆ÷◊VÊóGîFó&V7F˜'ï&˜w2Çì””◊VÊFVfñÊVBó∞¢vóB&Vg&W6Ñ6ˆ÷◊VÊóGîFó&V7F˜'íá7FFRÊ7FófT6ˆ÷◊VÊóGí∆f«6R«&W7F˜&VD6ˆ÷◊VÊóGïvRá&˜WFRÊ6ˆ÷◊VÊóGîFó&V7F˜'ïvRíì∞¢–¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“vv∆ˆ&¬÷÷V÷&W'2ró∞¢7FFRÁvS“vv∆ˆ&¬÷÷V÷&W'2s∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜$∆¬ÇrÁF"ríÊf˜$V6ÇáF#”ÁF"Ê6∆74∆ó7BÁFˆvv∆RÇv7FófRr«F"ÊFF6WBÁvS””“vÜˆ÷Rríì∞¢&VÊFW"Çì∞¢vóB∆ˆDv∆ˆ&ƒ÷V÷&W$Fó&V7F˜'íáG'VRì∞¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“vÊ˜Fñfñ6FñˆÁ2ró∂vóB˜V‰Ê˜Fñfñ6FñˆÁ2Çì∑&WGW&‚G'VS∑–¢ñbá&˜WFRÁvS””“w&ˆfñ∆R◊6ˆ6ñ¬ró∞¢7FFRÁvS“w&ˆfñ∆R◊6ˆ6ñ¬s∞¢7FFRÁ&ˆfñ∆U6ˆ6ñ≈F#◊&˜WFRÁ6ˆ6ñ≈F'«¬vfˆ∆∆˜vñÊrs∞¢&VÊFW"Çì∞¢&WGW&‚G'VS∞¢–¢ñbÑˆ&¶V7BÊÜ4˜v‚Ö$ÙdîƒUıtU2«&˜WFRÁvRíó∞¢ñbÇ7FFRÁW6W"ó&WGW&‚f«6S∞¢Êbá&˜WFRÁvRì∞¢&WGW&‚G'VS∞¢–¢ñbá&˜WFRÁvS””“v6ÜG2ró∞¢ÊbÇv6ÜG2r«∂6ÜE6V7Fñˆ„•≤vv∆ˆ&¬r¬v6ˆ÷◊VÊóFñW2r¬vFó&V7Br¬vw&˜W2r¬v∆¬u“ÊñÊ6«VFW2á&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ‚ì˜&˜WFRÊv∆ˆ&ƒ6ÜE6V7Fñˆ„¢v∆¬r∆∆ˆD6ÜDñÊ&˜É¶f«6W“ì∞¢vóB∆ˆEFá&VG2Çì∞¢ñbá7FFRÁFá&VG2Á6ˆ÷RáFá&VC”ÁFá&VBÊñC””◊&˜WFRÁFá&VDñBbfó4v∆ˆ&≈Fá&VBáFá&VBííñvóB˜VÂFá&VBá&˜WFRÁFá&VDñBì∞¢&WGW&‚G'VS∞¢–¢6ˆÁ7BvW3’≤vÜˆ÷Rr¬vFó66˜fW"r¬v∆¬÷6ˆ÷◊VÊóFñW2r¬wñ˜W"÷6ˆ÷◊VÊóFñW2r¬wWG2r¬w7F˜&Rr¬w&ˆfñ∆Rr¬v6ˆ÷◊VÊóFñW2r¬wV˜∆Rr¬v7&VFRr¬v'Vw2r¬vfVGW&W2r¬vfVGW&R◊f˜FñÊru”∞¢ñbÇvW2ÊñÊ6«VFW2á&˜WFRÁvRó«¬Ö≤v'Vw2r¬vfVGW&W2u“ÊñÊ6«VFW2á&˜WFRÁvRíbbvó&VE7Ffd66W72íó&WGW&‚f«6S∞¢ñbá&˜WFRÁvS””“w&ˆfñ∆Rró7FFRÊVFóD66˜VÁD˜V„“&˜WFRÊVFóD66˜VÁD˜V„∞¢Êbá&˜WFRÁvR«∞¢Fó66˜fW'î÷ˆFSß&˜WFRÊFó66˜fW'î÷ˆFW«¬rr¿¢7F˜&U6V7Fñˆ„•≤w&ˆfñ∆Rr¬wñˆ∂ír¬vvñgG2u“ÊñÊ6«VFW2á&˜WFRÁ7F˜&U6V7Fñˆ‚ì˜&˜WFRÁ7F˜&U6V7Fñˆ„¢vÜˆ÷Rr¿¢vñgEF&vWCß&˜WFRÊvñgEF&vWG«∆ÁV∆¬¿¢6Ê7GV'î6ˆ◊Êñˆ‰ñCß&˜WFRÁ6Ê7GV'î6ˆ◊Êñˆ‰ñB¿¢6Ê7GV'ïfñWs•≤v˜vÊVBr¬w7V÷÷ˆ‚r¬w˜VÊBr¬vWÜ6ÜÊvRr¬vGVV«2r¬v6ˆ◊VÊFóV“r¬vWáVFóFñˆÁ2u“ÊñÊ6«VFW2á&˜WFRÁ6Ê7GV'ïfñWrì˜&˜WFRÁ6Ê7GV'ïfñWsß&˜WFRÁ6Ê7GV'ïfñWs””“vGVV¬◊&W7V«G2sÚvGVV«2s¢vÜˆ÷Rp¢“ì∞¢&WGW&‚G'VS∞ß–¶7ñÊ2gVÊ7Fñˆ‚ñÊóBÇó∞¢6ˆÁ7B&˜WFS◊&VEvó&VE&˜WFRÇì∞¢ñbá&˜WFRÊ6ˆ÷◊VÊóGïFá&VDñBíBÇwfñWrríÊñÊÊW$ÖD‘√“s«6∆73“&V◊Gí"&ˆ∆S“'7FGW2#Â&V˜VÊñÊrñ˜W"6ˆÁfW'6FñˆÓ(
c¬˜‚s∞¢G'ó∞¢vóB&ˆ÷ó6RÊ∆¬Ö∑&Vg&W6ÖW6W"Çí∆6ÜV6µvó&VE7Ffe&7FW$'Gv˜&≤Çï“ì∞¢ñbávó&VD÷ñÁFVÊÊ6UW6VBÇíó&WGW&„∞¢WFFT6ˆ÷◊VÊóGîÊfñvFñˆ‚Çì∞¢6ˆÁ7BW6W$ñC◊7FFRÁW6W#ÚÊñG«∆ÁV∆√∞¢ñbÇvóB˜VÂ6Ü&VEvF6Ö'GíÇíbbvóB˜VÂ6Ü&VD6ˆ÷◊VÊóGï˜7BÇíó∞¢6ˆÁ7BVÁG'ì◊vó&VD'&˜w6W$VÁG'íáW6W$ñBì∞¢ñbÜvóB&W7F˜&Uvó&VE&˜WFRÜVÁG'ìÚÁ&˜WFW««&˜WFRíó∞¢ñbÜVÁG'íó∞¢vó&VD'&˜w6W$FWFÉ÷VÁG'íÊFWFÉ∞¢vó&VE&˜WFTÜó7F˜'ì◊f∆ñEvó&VD&6µ7F6≤ÜVÁG'íÊ&6µ7F6≤«W6W$ñBì∞¢÷V«6Rñbá&˜WFRÁW6W$ñC””◊W6W$ñBóvó&VE&˜WFTÜó7F˜'ì◊&VEvó&VD&6µ7F6≤áW6W$ñBì∞¢÷V«6RÊbÇvÜˆ÷Rrì∞¢–¢÷6F6ÇÜW'&˜"ó∞¢6ˆÁ6ˆ∆RÊW'&˜"Çutï$TB7F'GWfñ∆VBr∆W'&˜"ì∞¢&VÊFW"Çì∞¢÷fñÊ∆«ó∞¢vó&VE&W7F˜&ñÊu&˜WFS÷f«6S∞¢ñbÇvó&VD÷ñÁFVÊÊ6UW6VBÇíó6fUvó&VE&˜WFRÇì∞¢–ß–¶ñbÇ'6W'fñ6Uv˜&∂W""ñ‚ÊfñvF˜"óvñÊF˜rÊFDWfVÁD∆ó7FVÊW"Ç&∆ˆB"¬Çì”ÊÊfñvF˜"Á6W'fñ6Uv˜&∂W"Á&Vvó7FW"Ç"‚˜7rÊß2"íÊ6F6ÇÇÇì”Á∑“íì∞†¶6ˆÁ7Bvó&VE&V∆V6TÊ˜FW3’∞¢∂FFS¢s##b”"”Br∆∆&V√¢tFV6V÷&W"B¬##br∆VÁG&ñW3•∞¢≤u6Ü&VBfˆ∆FW"r¬t˜V‚6Ü&VBfˆ∆FW"ñ‚6ˆ÷◊VÊóGíFÚ'&˜w6RÜ˜F˜2ÊBtîg2‚6Üˆ˜6R‚∆'V“vÜV‚W∆ˆFñÊr¬÷˜fRñ˜W"WÜó7FñÊrÜ˜F˜2&WGvVV‚∆'V◊2¬˜"f∆r‚ñ÷vRf˜"÷ˆFW&F˜'2‚u“¿¢≤t7W7Fˆ“6ÜB7Fñ6∂W'2r¬t˜V‚7Fñ6∂W'2ñ‚6ÜBFÚ6fRÊB&WW6Rñ˜W"˜v‚•r¬‰r¬vV%¬˜"tîb7Fñ6∂W'2WFÚ"‘"‚u–¢◊“¿¢∂FFS¢s##b”"”2r∆∆&V√¢tFV6V÷&W"2¬##br∆VÁG&ñW3•∞¢≤t6ˆ÷◊VÊóGíVóß¶W2r¬u∆íˆÊRVW7Fñˆ‚BFñ÷Rñ‚6∆76ñ2¬Fñ÷VB¬˜"ÜV∆¬÷ˆFR‚FÜRVó¢&Ê∂ñÊw2W6Rñ˜W"fó'7B6ˆ◊∆WFVBGFV◊B‚u“¿¢≤uñˆ∂í6&R&ˆÊG2r¬t6&Rˆ‚6W&FRFó2FÚVÊ∆ˆ6≤f÷ñ∆ñ"¬G'W7FVB¬ÊB∂ñÊG&VB‚FÜ˜6RFñW'2FB"R¬BR¬ÊBbRÖÊBˆñÁG2FÚ6&R◊6ÜVWB7FñˆÁ2ÊB6∂ñ∆«2‚u“¿¢≤tFó&V7B6ÜG2r¬tfñÊB6ˆÁfW'6FñˆÁ2'íFÜR˜FÜW"÷V÷&W.(	ó2Ü˜FÚÊBf∆r÷W76vR˜"ñ÷vRg&ˆ“óG2˜FñˆÁ2÷VÁR‚u“¿¢≤uñ˜W"6ˆ÷◊VÊóFñW2r¬tÜˆ÷RW6W2ñ˜W"7W7Fˆ“6ˆ÷◊VÊóGí˜&FW"ÊB6∂ó2FÜR&V6VÁB6ˆ÷◊VÊóFñW2∆ó7B‚u–¢◊“¿¢∂FFS¢s##b”"”"r∆∆&V√¢tFV6V÷&W""¬##br∆VÁG&ñW3•∞¢≤uvF6Ç'Gír¬u7F'Bñ˜UGV&R'GíñÁ6ñFR6ÜBÊB˜7B¶ˆñ‚vF6Ç'GíñÁfóFFñˆ‚‚áóW&&V“ˆffW'2ñ‚÷6ÜB∆ñ&6≤¬W'6ˆÊ¬ñÊ6Ç¶ˆˆ“¬÷˜f&∆R÷ñÊí◊∆ñW"¬ÊB‚˜FñˆÊ¬6W&FRvñÊF˜rf˜"FÜR6÷R&ˆˆ“‚u“¿¢≤tÊ˜Fñfñ6FñˆÁ2r¬t÷&≤v∆ˆ&¬ÊB6ˆ÷◊VÊóGíÊ˜Fñfñ6FñˆÁ22&VB6W&FV«í‚ñÁ6ñFR6ˆ÷◊VÊóGí¬FÜR'WGFˆ‚∆ñW2FÚFÜB6ˆ÷◊VÊóGí‚VÊFñÊr6ÜB&WVW7G27Fífó6ñ&∆R‚u“¿¢≤t◊íñˆ∂ír¬u6˜'Bñ˜W"6ˆ◊ÊñˆÁ2'í&&óGí¬∆WfV¬¬˜"Ê÷R‚fVVB¬G&ñ‚¬ÊB&W7B6Ü˜rvÜV‚FÜWû(	ó&R&VGíÊB6˜VÁBF˜v‚vÜñ∆RFÜWí&V6Ü&vR‚u“¿¢≤tí&˜B&FvW2r¬t∆ˆˆ≤f˜"FÜRí&˜B∆&V¬ñ‚6ÜG2¬ˆ‚&ˆfñ∆W2¬ÊBñ‚÷V÷&W"∆ó7G2‚u–¢◊“¿¢∂FFS¢s##b””#ír∆∆&V√¢tÊ˜fV÷&W"#í¬##br∆VÁG&ñW3•∞¢≤uñˆ∂íÜˆ∆∆˜rr¬t'&˜w6RFÜRñˆ∂í6ˆ◊VÊFóV“'íÊ÷R˜"&&óGíÊB6VRV6Ç7V6ñW>(	íw&˜wFÇ7FvW2‚u“¿¢≤tGVV¬&VÊr¬t˜V‚&GF∆RÜó7F˜'íFÚ&WfñWr&W7V«G2ÊB&˜VÊB∆ˆw2¬˜"fñ«FW"'í&˜BÊB÷V÷&W"GVV«2‚u“¿¢≤u&ˆfñ∆W2r¬u&ˆfñ∆RÜ˜F˜2W6R6ó&7V∆"g&÷W2¬ñ∆«W7G&FVBÊ÷R&FvW2fóB∆ˆÊvW"Ê÷W2¬ÊBW6W&Ê÷W2ÜfR#÷6Ü&7FW"∆ñ÷óB‚u“¿¢≤tÊfñvFñˆ‚r¬t'&˜w6W"&6≤ÊBf˜'v&B&W7F˜&Rtï$TB67&VVÁ2¬ñÊ6«VFñÊr7F˜&RvñgBvW2‚u“¿¢≤tÊ˜Fñfñ6FñˆÁ2r¬t∆ˆBˆ∆FW"v∆ˆ&¬ÊB6ˆ÷◊VÊóGíÊ˜Fñfñ6FñˆÁ2vÜñ∆RÊWrˆÊW2'&ófR‚u–¢◊–•”∞†¶gVÊ7Fñˆ‚˜VÂvó&VD6ÜÊvV∆ˆrá&WGW&‰fˆ7W2ó∞¢ñbÜFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷Fñ∆ˆrs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V∆∆VF'ír¬wvó&VD6ÜÊvV∆ˆuFóF∆Rrì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É"ñC“'vó&VD6ÜÊvV∆ˆuFóF∆R#ÂvÜN(	ó2ÊWrñ‚tï$TC¬ˆÉ#‚r∞¢vó&VE&V∆V6TÊ˜FW2Ê÷á&V∆V6S”‚s«6V7Fñˆ„„∆É3„«Fñ÷RFFWFñ÷S“"r∂W66TÖD‘¬á&V∆V6RÊFFRí≤r#‚r∂W66TÖD‘¬á&V∆V6RÊ∆&V¬í≤s¬˜Fñ÷S„¬ˆÉ3„«V√‚r∞¢&V∆V6RÊVÁG&ñW2Ê÷ÇÖ∑FóF∆R∆FWFñ≈“ì”‚s∆∆ì„«7G&ˆÊs‚r∂W66TÖD‘¬áFóF∆Rí≤s¬˜7G&ˆÊs‚+rr∂W66TÖD‘¬ÜFWFñ¬í≤s¬ˆ∆ì‚ríÊ¶ˆñ‚Çrrí≤s¬˜V√„¬˜6V7Fñˆ„‚ríÊ¶ˆñ‚Çrrí∞¢s∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í"WFˆfˆ7W3‰6∆˜6S¬ˆ'WGFˆ„„¬ˆf˜&”‚s∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∂Fñ∆ˆrÁ&V÷˜fRÇì∑&WGW&‰fˆ7W2Êfˆ7W2Çì∑“«∂ˆÊ6SßG'VW“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∞¢Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∞ß–†¶gVÊ7Fñˆ‚˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2Ü÷ˆFR∆6ˆ÷◊VÊóGì÷ÁV∆¬ó∞¢6ˆÁ7B7F˜#◊7FFRÁW6W#ÚÊñC∞¢ñbÇ7F˜"«¬Ü6ˆ÷◊VÊóGíbf6ˆ÷◊VÊóGíÊ˜vÊW%ˆñB”÷7F˜"íó&WGW&„∞¢6ˆÁ7B7Ffc÷÷ˆFS””“w7Ffb÷∆ó7Br¬6ˆFW3÷÷ˆFS””“v6ˆFR÷∆ó7Bs∞¢6ˆÁ7B6ÊFñFFW3◊7FfcÚá7FFRÊ÷ˆFW&Fñˆ‰÷V÷&W'7«≈µ“íÊfñ«FW"Ü÷V÷&W#”Ê÷V÷&W"Á&ˆ∆S””“v÷V÷&W"rbb÷V÷&W"Ê&ÊÊVBì•µ”∞¢6ˆÁ7BFóF∆S◊7FfcÚt÷ÊvR7FfbñÁfóFFñˆÁ2s¶6ˆFW3Út6ˆ÷◊VÊóGíñÁfóFR6ˆFW2s¶÷ˆFS””“w&VFVV“sÚu&VFVV“6ˆ÷◊VÊóGíñÁfóFR6ˆFRs¢u7FfbñÁfóFFñˆÁ2s∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆráFóF∆R∆ ¢G∑7Ffg«∆6ˆFW3Ús«6∆73“&ÜñÁB#‰ñÁfóFFñˆÁ2Wáó&RgFW"6WfV‚Fó2„¬˜‚s¢rw–¢G∂6ˆFW3Ús«6∆73“&ÜñÁB#‰ÁñˆÊRvóFÇ‚7FófR6ˆFR6‚¶ˆñ‚FÜó26ˆ÷◊VÊóGí„¬˜‚s¢rw–¢G∑7Ffbbf6ÊFñFFW2Ê∆VÊwFÉˆ∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR÷ˆFW&F˜#«6V∆V7BÊ÷S“&÷V÷&W""&WVó&VC‡¢∆˜Fñˆ‚f«VS“""6V∆V7FVBFó6&∆VC‰6Üˆ˜6R÷V÷&W#¬ˆ˜Fñˆ„‡¢G∂6ÊFñFFW2Ê÷Ü÷V÷&W#”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W%ˆñBí≤r#‚r∂W66TÖD‘¬Ü÷V÷&W"ÁW6W&Ê÷Rí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrró–¢¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#Â6VÊBñÁfóFFñˆ„¬ˆ'WGFˆ„„¬ˆf˜&”Ê¢rw–¢G∂6ˆFW3Ús∆f˜&”„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰7&VFR6ˆFS¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rw–¢G∂÷ˆFS””“w&VFVV“sÚs∆f˜&”„∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR6ˆFS∆ñÁWBÊ÷S“&6ˆFR"&WVó&VB÷Ü∆VÊwFÉ“#3b"WFˆ6ˆ◊∆WFS“&ˆfb"WFˆ6óF∆ó¶S“&ÊˆÊR"7V∆∆6ÜV6≥“&f«6R#„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰¶ˆñ‚6ˆ÷◊VÊóGì¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rw–¢«&ˆ∆S“'7FGW2#„¬˜„∆FóbFF÷6ˆ÷◊VÊóGí÷ñÁfóFR÷∆ó7C„¬ˆFócÊì∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆∆ó7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆ÷◊VÊóGí÷ñÁfóFR÷∆ó7E“rì∞¢ñbá7Ffbbf6ˆ÷◊VÊóGíñ&ñÊE7Ffd÷V÷&W$∆ñÊ∑2ÜFñ∆ˆr∆6ˆ÷◊VÊóGíì∞¢6ˆÁ7Bf˜&”÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çvf˜&“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””÷7F˜"bbÇ6ˆ÷◊VÊóGó««7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBì∞¢∆WB'W7ì÷f«6S∞¢6ˆÁ7B'WGFˆ„“Ü7Fñˆ‚∆ñB∆∆&V¬ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷ñÁfóFR÷7Fñˆ„“"r∂7Fñˆ‚≤r"FF÷ñÁfóFR÷ñC“"r∂W66TÖD‘¬ÜñBí≤r#‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚s∞¢7ñÊ2gVÊ7Fñˆ‚&WVW7BÜ7Fñˆ‚∆WáG&◊∑“ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ˆ÷◊VÊóGïˆñÁfóFUˆ7Fñˆ‚r«∑ˆ7Fñˆ„¶7Fñˆ‚«ˆ6ˆ÷◊VÊóGì¶6ˆ÷◊VÊóGìÚÊñG«∆ÁV∆¬¬‚‚ÊWáG&“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢&WGW&‚FF∞¢–¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢ñbÜ÷ˆFS””“w&VFVV“w«¬7W'&VÁBÇíó&WGW&„∞¢∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∞¢7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊrñÁfóFFñˆÁ>(
bs∞¢6ˆÁ7B&˜w3÷vóB&WVW7BÜ÷ˆFRì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢7FGW2ÁFWáD6ˆÁFVÁC◊&˜w2Ê∆VÊwFÉÚrs¶6ˆFW3ÚtÊÚ7FófRñÁfóFR6ˆFW2‚s¢tÊÚVÊFñÊr7FfbñÁfóFFñˆÁ2‚s∞¢∆ó7BÊñÊÊW$ÖD‘√◊&˜w2Ê÷á&˜s”Á∞¢6ˆÁ7B∆&V√÷6ˆFW3Ús∆∆&V¬6∆73“&fñV∆B#‰ñÁfóFR6ˆFS∆ñÁWB&VFˆÊ«íf«VS“"r∂W66TÖD‘¬á&˜rÊ6ˆFRí≤r#„¬ˆ∆&V√‚sß7Ffcˆ6ˆ÷◊VÊóGï7Ffd÷V÷&W$∆ñÊ≤Ü6ÊFñFFW2ÊfñÊBÜ””Ê“ÁW6W%ˆñC””◊&˜rÊ÷V÷&W"ó««∑W6W%ˆñCß&˜rÊ÷V÷&W"«W6W&Ê÷Sß&˜rÊÊ÷W“«G'VRì¢s«7G&ˆÊs‚r∂W66TÖD‘¬á&˜rÊÊ÷W«¬utï$TB÷V÷&W"rí≤s¬˜7G&ˆÊs‚s∞¢6ˆÁ7B7FñˆÁ3◊7Ffcˆ'WGFˆ‚Çw7Ffb÷6Ê6V¬r«&˜rÊ÷V÷&W"¬t6Ê6V¬ñÁfóFFñˆ‚rê¢¶6ˆFW3ˆ'WGFˆ‚Çv6˜ír«&˜rÊ6ˆFR¬t6˜í6ˆFRrí∂'WGFˆ‚Çv6ˆFR◊&Wfˆ∂Rr«&˜rÊ6ˆFR¬u&Wfˆ∂R6ˆFRrê¢¶'WGFˆ‚Çv66WBr«&˜rÊ6ˆ÷◊VÊóGí¬t66WBrí∂'WGFˆ‚ÇvFV6∆ñÊRr«&˜rÊ6ˆ÷◊VÊóGí¬tFV6∆ñÊRrì∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B#‚r∂∆&V¬≤s«6∆73“&ÜñÁB#‰Wáó&W2r∂W66TÖD‘¬ÜÊWrFFRá&˜rÊWáó&W2íÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤s¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#‚r∂7FñˆÁ2≤s¬ˆFóc„¬ˆ'Fñ6∆S‚s∞¢“íÊ¶ˆñ‚Çrrì∞¢–¢7ñÊ2gVÊ7Fñˆ‚'V‚Ü7Fñˆ‚∆WáG&ó∞¢ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢'W7ì◊G'VS∞¢6ˆÁ7B6ˆÁG&ˆ«3’≤‚‚ÊFñ∆ˆrÁVW'ï6V∆V7F˜$∆¬Çvf˜&“'WGFˆ‚¬∂FF÷ñÁfóFR÷7FñˆÂ“rï”∞¢6ˆÁG&ˆ«2Êf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VRì∞¢G'ó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u6fñÊ~(
bs∞¢6ˆÁ7B&W7V«C÷vóB&WVW7BÜ7Fñˆ‚∆WáG&ì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbÜ7Fñˆ„””“w&VFVV“ró∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢Fˆ7BÇt6ˆ÷◊VÊóGíñÁfóFR66WFVB‚rì∞¢vóB∆ˆD6ˆ÷◊VÊóFñW2Çì∞¢ñbá7FFRÁW6W#ÚÊñC””÷7F˜"ñvóB˜V‰6ˆ÷◊VÊóGíá&W7V«BÊ6ˆ÷◊VÊóGíì∞¢&WGW&„∞¢–¢ñbÜ7Fñˆ„””“v66WBró∞¢Fˆ7BÇt÷ˆFW&F˜"ñÁfóFFñˆ‚66WFVB‚rì∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷WáG&Áˆ6ˆ÷◊VÊóGíñvóB˜V‰6ˆ÷◊VÊóGíÜWáG&Áˆ6ˆ÷◊VÊóGíì∞¢–¢ñbÜ7Fñˆ„””“w7Ffb÷ñÁfóFRróFˆ7BÇt÷ˆFW&F˜"ñÁfóFFñˆ‚6VÁB‚rì∞¢vóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂6ˆÁG&ˆ«2Êf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6Rì∑–¢–¢ñbÜf˜&“ñf˜&“ÊˆÁ7V&÷óC÷WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∞¢ñbá7FfbófˆñB'V‚Çw7Ffb÷ñÁfóFRr«∑ˆ÷V÷&W#¶f˜&“ÊV∆V÷VÁG2Ê÷V÷&W"Áf«VW“ì∞¢V«6RñbÜ6ˆFW2ófˆñB'V‚Çv6ˆFR÷7&VFRrì∞¢V«6W∞¢6ˆÁ7B6ˆFS÷f˜&“ÊV∆V÷VÁG2Ê6ˆFRÁf«VRÁG&ñ“Çì∞¢ñbÇıÂ≥”ñ÷e◊≥á“ÉÛ¢’≥”ñ÷e◊≥G“ó≥7“’≥”ñ÷e◊≥'“BˆíÁFW7BÜ6ˆFRíó∞¢7FGW2ÁFWáD6ˆÁFVÁC“tVÁFW"f∆ñB6ˆ÷◊VÊóGíñÁfóFR6ˆFR‚s∞¢&WGW&„∞¢–¢fˆñB'V‚Çw&VFVV“r«∑ˆ6ˆFS¶6ˆFW“ì∞¢–¢”∞¢∆ó7BÊˆÊ6∆ñ6≥÷7ñÊ2WfVÁC”Á∞¢6ˆÁ7BF&vWC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷ñÁfóFR÷7FñˆÂ“rì∞¢ñbÇF&vWG«∆'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B∂ñÁfóFT7Fñˆ„¶7Fñˆ‚∆ñÁfóFTñC¶ñG”◊F&vWBÊFF6WC∞¢ñbÜ7Fñˆ„””“v6˜író∞¢G'ó∂vóBÊfñvF˜"Ê6∆ó&ˆ&BÁw&óFUFWáBÜñBì∑Fˆ7BÇtñÁfóFR6ˆFR6˜ñVB‚rì∑–¢6F6á∂6ˆÁ7BñÁWC◊F&vWBÊ6∆˜6W7BÇv'Fñ6∆RríÁVW'ï6V∆V7F˜"ÇvñÁWBrì∂ñÁWBÊfˆ7W2Çì∂ñÁWBÁ6V∆V7BÇì∑–¢&WGW&„∞¢–¢6ˆÁ7B∂Wì◊7FfcÚwˆ÷V÷&W"s¶6ˆFW3Úwˆ6ˆFRs¢wˆ6ˆ÷◊VÊóGís∞¢fˆñB'V‚Ü7Fñˆ‚«µ∂∂Wï”¶ñG“ì∞¢”∞¢fˆñB∆ˆBÇíÊ6F6ÇÜW'&˜#”Á∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–†¶7ñÊ2gVÊ7Fñˆ‚˜V‰v∆ˆ&ƒ6ˆ÷◊VÊóGî÷ÊvW"Çó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇVñG«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇt6ˆ÷◊VÊóGí÷ÊvW"r¬s«6∆73“&ÜñÁB#‰6Üˆ˜6R6ˆ÷◊VÊóGíñ˜R&RWFÜ˜&ó¶VBFÚ÷ÊvR„¬˜„∆∆&V¬6∆73“&fñV∆B#Â6V&6Ç6ˆ÷◊VÊóFñW3∆ñÁWBGóS“'6V&6Ç"FF÷÷ÊvW"◊6V&6Ç∆6VÜˆ∆FW#“$6ˆ÷◊VÊóGíÊ÷R#„¬ˆ∆&V√„«&ˆ∆S“'7FGW2"&ñ÷∆ófS“'ˆ∆óFR#‰∆ˆFñÊr6ˆ÷◊VÊóFñW>(
c¬˜„∆FóbFF÷÷ÊvW"÷6ˆ÷◊VÊóFñW3„¬ˆFóc‚rì∞¢6ˆÁ7BÜ˜7C÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷÷ÊvW"÷6ˆ÷◊VÊóFñW5“rí«7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí«6V&6É÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷÷ÊvW"◊6V&6Ö“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊VñC∞¢∆WB&˜w3’µ“∆'W7ì÷f«6S∞¢6ˆÁ7BG&s“Çì”Á∂6ˆÁ7B◊6V&6ÇÁf«VRÁG&ñ“ÇíÁFÙ∆˜vW$66RÇì∂Ü˜7BÊñÊÊW$ÖD‘√◊&˜w2Êfñ«FW"Ü3”Â7G&ñÊrÜ2ÊÊ÷W«¬rríÁFÙ∆˜vW$66RÇíÊñÊ6«VFW2áííÊ÷Ü3”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷&vñ„¢„W&V“∑FWáB÷∆ñv„¶∆VgB"FF÷÷ÊvW"÷6ˆ÷◊VÊóGì“"r∂W66TÖD‘¬Ü2ÊñBí≤r#‚r∂W66TÖD‘¬Ü2ÊÊ÷W«¬t6ˆ÷◊VÊóGírí≤r«6÷∆√Ï+rr∂W66TÖD‘¬Ü2Ê÷ÊvW%&ˆ∆S””“v˜vÊW"sÚt˜vÊW"s¢t∆VFW"rí≤s¬˜6÷∆√„¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ÷F6ÜñÊr6ˆ÷◊VÊóFñW2FÚ÷ÊvR„¬˜‚s∑”∞¢6V&6ÇÊˆÊñÁWC÷G&s∞¢G'ó∞¢vóB∆ˆD6ˆ÷◊VÊóFñW2Çì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B6ÊFñFFW3◊7FFRÊ6ˆ÷◊VÊóFñW2Êfñ«FW"Ü3”Ávó&VE7Ffd66W77«∆2Ê˜vÊW%ˆñC””◊VñG«∆2Ê¶ˆñÊVG«≈≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2Ü2Á&ˆ∆Ríì∞¢∆WBfñ«W&W3”∞¢f˜"Ü∆WBˆfg6WC”∂ˆfg6WC∆6ÊFñFFW2Ê∆VÊwFÉ∂ˆfg6WB≥”Çó∞¢6ˆÁ7B&F6É÷vóB&ˆ÷ó6RÊ∆≈6WGF∆VBÜ6ÊFñFFW2Á6∆ñ6RÜˆfg6WB∆ˆfg6WB≥ÇíÊ÷Ü7ñÊ23”Á∞¢6ˆÁ7B&ˆ∆S÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ2ÊñBí≤r˜&ˆ∆Rrì∞¢&WGW&‚&ˆ∆RÊó5ˆ&ÊÊVBbe≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á&ˆ∆RÁ&ˆ∆Rì˜≤‚‚Ê2∆÷ÊvW%&ˆ∆Sß&ˆ∆RÁ&ˆ∆W”¶ÁV∆√∞¢“íì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢fñ«W&W2≥÷&F6ÇÊfñ«FW"áÉ”ÁÇÁ7FGW3””“w&V¶V7FVBríÊ∆VÊwFÉ∞¢&˜w2ÁW6ÇÇ‚‚Ê&F6ÇÊfñ«FW"áÉ”ÁÇÁ7FGW3””“vgV∆fñ∆∆VBrbgÇÁf«VRíÊ÷áÉ”ÁÇÁf«VRíì∞¢–¢&˜w2Á6˜'BÇÜ∆"ì”Â7G&ñÊrÜÊÊ÷RíÊ∆ˆ6∆T6ˆ◊&RÖ7G&ñÊrÜ"ÊÊ÷Rííì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷fñ«W&W3Úu6ˆ÷R6ˆ÷◊VÊóGíW&÷ó76ñˆÁ26˜V∆BÊ˜B&R6ÜV6∂VB‚&V˜V‚FÜR÷ÊvW"FÚ&WG'í‚s¢rs∞¢G&rÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑&WGW&„∑–¢Ü˜7BÊˆÊ6∆ñ6≥÷7ñÊ2WfVÁC”Á∞¢6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷ÊvW"÷6ˆ÷◊VÊóGï“rì∞¢ñbÇ'WGFˆÁ«∆'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B3◊&˜w2ÊfñÊBá&˜s”Á&˜rÊñC””÷'WGFˆ‚ÊFF6WBÊ÷ÊvW$6ˆ÷◊VÊóGíì∂ñbÇ2ó&WGW&„∞¢'W7ì◊G'VS∂'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∞¢6ˆÁ7B&ˆ∆S÷vóBíÇrˆ6ˆ÷◊VÊóFñW2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBÜ2ÊñBí≤r˜&ˆ∆Rrì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢ñbá&ˆ∆RÊó5ˆ&ÊÊVG«¬≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á&ˆ∆RÁ&ˆ∆RíóFá&˜rÊWrW'&˜"Çuñ˜RÊÚ∆ˆÊvW"ÜfRW&÷ó76ñˆ‚FÚ÷ÊvRFÜó26ˆ÷◊VÊóGí‚rì∞¢Fñ∆ˆrÊ6∆˜6RÇì∞¢vóB˜V‰6ˆ÷◊VÊóGíÜ2ÊñBì∞¢ñbá7FFRÁW6W#ÚÊñC””◊VñBbg7FFRÁvS””“v6ˆ÷◊VÊóGírbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷2ÊñBbe≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆RíñvóB˜V‰6ˆ÷◊VÊóGï6V7Fñˆ‚Çv÷ÊvW"rì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∂V«6Rñbá7FFRÁW6W#ÚÊñC””◊VñBóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞ß–¶gVÊ7Fñˆ‚ñÁ7F∆≈vó&VDv∆ˆ&ƒG&vW"Çó∞¢6ˆÁ7B'&ÊC÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÁF˜&"Ê'&ÊBrì∞¢ñbÇ'&ÊG«∆Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VDv∆ˆ&ƒ÷VÁT'WGFˆ‚ríó&WGW&„∞¢Fˆ7V÷VÁBÊ&ˆGíÊ6∆74∆ó7BÊFBÇwvó&VB÷Ü2÷v∆ˆ&¬÷÷VÁRrì∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÊñC“wvó&VDv∆ˆ&ƒ÷VÁT'WGFˆ‚s∂'WGFˆ‚ÁGóS“v'WGFˆ‚s∂'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7Bs∂'WGFˆ‚ÁFWáD6ˆÁFVÁC“~)ãs∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t˜V‚tï$TBÊfñvFñˆ‚rì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷Ü7˜Wr¬vFñ∆ˆrrì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rrì∞¢'&ÊBÊ&Vf˜&RÜ'WGFˆ‚ì∞¢6ˆÁ7B&6≥÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂&6≤ÊñC“wvó&VD&6¥'WGFˆ‚s∂&6≤ÁGóS“v'WGFˆ‚s∂&6≤Ê6∆74Ê÷S“vvÜ˜7Bs∂&6≤ÁFWáD6ˆÁFVÁC“~(is∂&6≤Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬tvÚ&6≤rì∂&6≤ÊÜñFFV„◊G'VS∂&6≤ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«vó&VDvÙ&6≤ì∂'&ÊBÊ&Vf˜&RÜ&6≤ì∞†¢6ˆÁ7BG&vW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∂G&vW"ÊñC“wvó&VDv∆ˆ&ƒ÷VÁRs∂G&vW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬utï$TBÊfñvFñˆ‚rì∞¢G&vW"Á7Gñ∆RÊ775FWáC“v÷&vñ„£WFÚ∂ÜVñváC£S∂÷Ç÷ÜVñváC£S∑vñGFÉ¶÷ñ‚É3#Ç√ÉWgrì∂÷Ç◊vñGFÉ£ÉWgs∂&˜&FW"◊&FóW3£∂˜fW&f∆˜s¶WFÚs∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜG&vW"ì∞¢gVÊ7Fñˆ‚˜V‚Çó∞¢ñbÜG&vW"Ê˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7BvT'WGFˆ„“Ö∂∂Wí∆∆&V¬∆ñ6ˆÂ“ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"FF◊vó&VB÷G&vW"◊vS“"r∂∂Wí≤r"r≤á7FFRÁvS””÷∂WìÚv&ñ÷7W'&VÁC“'vR"s¢rrí≤s„«7‚6∆73“'vó&VB÷G&vW"÷ñ6ˆ‚"&ñ÷ÜñFFV„“'G'VR#‚r∂ñ6ˆ‚≤s¬˜7„‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚s∞¢6ˆÁ7B7Fñˆ„“ÜGG&ñ'WFR∆∆&V¬∆ñ6ˆ‚ì”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"r∂GG&ñ'WFR≤s„«7‚6∆73“'vó&VB÷G&vW"÷ñ6ˆ‚"&ñ÷ÜñFFV„“'G'VR#‚r∂ñ6ˆ‚≤s¬˜7„‚r∂∆&V¬≤s¬ˆ'WGFˆ„‚s∞¢6ˆÁ7BfVVF&6≥“á7FFRÁW6W#˜vT'WGFˆ‚Ö≤vfVGW&R◊f˜FñÊrr¬tfVGW&Rf˜FñÊrr¬~)…2u“ì¢rrí∂7Fñˆ‚ÇvFF◊vó&VB÷6ÜÊvV∆ˆrr¬uvÜN(	ó2ÊWrr¬~) rrí≤á7FFRÁW6W#ˆ7Fñˆ‚ÇvFF◊vó&VB÷◊í◊&W˜'G2r¬t◊í&W˜'G2r¬~)jBrí∂7Fñˆ‚ÇvFF◊vó&VB÷◊í÷Fó66ó∆ñÊRr¬t◊íFó66ó∆ñÊ'í&V6˜&G2r¬~)jBrì¢rrì∞¢6ˆÁ7B7FfdfVVF&6≥◊vó&VE7Ffd66W73˜vT'WGFˆ‚Ö≤vfVGW&W2r¬tFBfVGW&W2r¬r≤u“í∑vT'WGFˆ‚Ö≤v'Vw2r¬u&W˜'B'Vrr¬ru“ì¢rs∞¢6ˆÁ7B÷ˆFW&Fñˆ„“ávó&VE7Ffd66W73ˆ7Fñˆ‚ÇvFF◊vó&VB÷f∆r÷6VÁFW"r¬tf∆r6VÁFW"r∂f∆t&FvT÷&∑WÇí¬~)©rí∂7Fñˆ‚ÇvFF◊vó&VB÷W66∆FVB◊˜7G2r¬tW66∆FVB˜7B&W˜'G2r¬rrí∂7Fñˆ‚ÇvFF◊vó&VB÷Fó66ó∆ñÊ'í÷V«2r¬tFó66ó∆ñÊ'íV«2r¬~)xrrì¢rrì∞¢6ˆÁ7B6ˆ÷◊VÊóGïFˆˆ«3“á7FFRÁW6W"bbávó&VE7Ffd66W77««7FFRÊ6ˆ÷◊VÊóFñW2Á6ˆ÷RÜ3”Ê2Ê˜vÊW%ˆñC””◊7FFRÁW6W"ÊñG«∆2Ê¶ˆñÊVBíìˆ7Fñˆ‚ÇvFF◊vó&VB÷6ˆ÷◊VÊóGí÷÷ÊvW"r¬t6ˆ÷◊VÊóGí÷ÊvW"r¬~)ãrrì¢rrì∞¢6ˆÁ7BF÷ñÊó7G&Fñˆ„“ávó&VD÷ñÁFVÊÊ6SÚÊ6Âˆ÷ÊvSˆ7Fñˆ‚ÇvFF◊vó&VB÷÷ñÁFVÊÊ6Rr¬t÷ñÁFVÊÊ6R÷ˆFRr¬~)©írì¢rrí≤ávó&VE7Ffd66W73ˆ7Fñˆ‚ÇvFF◊'VÊR÷G&gB◊&WfñWrr¬u'VÊRG&gB&WfñWrr¬~) rrì¢rrì∞¢6ˆÁ7BñÁfóFFñˆÁ3◊7FFRÁW6W#ˆ7Fñˆ‚ÇvFF◊vó&VB÷ñÁfóFW3“'&V6VófVB"r¬u7FfbñÁfóFFñˆÁ2r¬~)»írí∂7Fñˆ‚ÇvFF◊vó&VB÷ñÁfóFW3“'&VFVV“"r¬u&VFVV“6ˆ÷◊VÊóGíñÁfóFR6ˆFRr¬r≤rì¢rs∞¢G&vW"ÊñÊÊW$ÖD‘√“s∆ÜVFW"6∆73“'vó&VB÷G&vW"÷ÜVFW"#„∆'WGFˆ‚6∆73“'vó&VB÷v∆ˆ&¬÷÷VÁR÷'&ÊB"GóS“&'WGFˆ‚"FF◊vó&VB÷G&vW"◊vS“&Üˆ÷R"&ñ÷∆&V√“%tï$TB(	Bv∆ˆ&¬Üˆ÷R#Âtï$TC¬ˆ'WGFˆ„„∆f˜&“÷WFÜˆC“&Fñ∆ˆr#„∆'WGFˆ‚6∆73“&vÜ˜7B"&ñ÷∆&V√“$6∆˜6RÊfñvFñˆ‚#Ï9s¬ˆ'WGFˆ„„¬ˆf˜&”„¬ˆÜVFW#„∆Êb6∆73“&6ˆ÷◊VÊóGí◊6ñFR÷∆ñÊ∑2vó&VB÷G&vW"◊67&ˆ∆¬"&ñ÷∆&V√“$v∆ˆ&¬ÊfñvFñˆ‚#‚r≤s∆Fób6∆73“'vó&VB÷G&vW"◊&ñ÷'í"FF÷G&vW"◊6V7Fñˆ„“&7W7Fˆ÷ó¶Fñˆ‚#„∆Fób6∆73“'vó&VB÷G&vW"÷óFV◊2#„¬ˆFóc„¬ˆFóc‚r∑vó&VDG&vW$w&˜WÇvv∆ˆ&¬r¬v6ˆ÷◊VÊóGí◊Fˆˆ«2r¬t6ˆ÷◊VÊóGíFˆˆ«2r∆ñÁfóFFñˆÁ2∂6ˆ÷◊VÊóGïFˆˆ«2í∑vó&VDG&vW$w&˜WÇvv∆ˆ&¬r¬vfVVF&6≤r¬u7W˜'Bf◊≤WFFW2r∆fVVF&6≤í∑vó&VDG&vW$w&˜WÇvv∆ˆ&¬r¬v÷ˆFW&Fñˆ‚r¬u7FfbFˆˆ«2r∆÷ˆFW&Fñˆ‚∑7FfdfVVF&6≤∂F÷ñÊó7G&Fñˆ‚í≤s¬ˆÊc‚s∞¢WFFUvó&VD6ÜD&FvW2Çì∂G&vW"Á6Ü˜t÷ˆF¬Çì∂'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬wG'VRrì∑fˆñB&Vg&W6Ñf∆t6VÁFW$&FvW2Çì∞¢–¢'WGFˆ‚ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆˜V‚ì∞¢G&vW"ÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Ê'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rríì∞¢G&vW"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7BF&vWC÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷G&vW"◊vU“rì∞¢ñbáF&vWBó∂G&vW"Ê6∆˜6RÇì∂ñbáF&vWBÊFF6WBÁvó&VDG&vW%vS””“vÜˆ÷Rró∂vÙv∆ˆ&ƒÜˆ÷RÇì∑&WGW&„∑÷ÊbáF&vWBÊFF6WBÁvó&VDG&vW%vR«∂f˜&6Tv∆ˆ&√ßG'VW“ì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB◊VÊófW'6¬◊6V&6Ö“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VDÜˆ÷U6V&6ÇÇì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷6ˆ÷◊VÊóGí÷÷ÊvW%“ríó∂G&vW"Ê6∆˜6RÇì∑fˆñB˜V‰v∆ˆ&ƒ6ˆ÷◊VÊóGî÷ÊvW"Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷÷ñÁFVÊÊ6U“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VD÷ñÁFVÊÊ6U6WGFñÊw2Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷6ÜÊvV∆ˆu“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VD6ÜÊvV∆ˆrÜ'WGFˆ‚ì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊'VÊR÷G&gB◊&WfñWu“ríó∂G&vW"Ê6∆˜6RÇì∑fˆñB˜VÂ'VÊTG&gE&WfñWrÇì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷f∆r÷6VÁFW%“ríó∂G&vW"Ê6∆˜6RÇì∂˜V‰f∆t6VÁFW"Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷÷ˆFW&FñˆÂ“ríó∂G&vW"Ê6∆˜6RÇì∂˜V‰÷V÷&W%&ˆfñ∆U&W˜'G2Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷W66∆FVB◊˜7G5“ríó∂G&vW"Ê6∆˜6RÇì∂˜V‰W66∆FVE˜7E&W˜'G2Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷◊í◊&W˜'G5“ríó∂G&vW"Ê6∆˜6RÇì∂˜V‰◊ï7V&÷óGFVE&W˜'G2Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷◊í÷Fó66ó∆ñÊU“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VDFó66ó∆ñÊ'î6VÁFW"Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷Fó66ó∆ñÊ'í÷V«5“ríó∂G&vW"Ê6∆˜6RÇì∂˜VÂvó&VDFó66ó∆ñÊ'îV«2Çì∑&WGW&„∑–¢6ˆÁ7BñÁfóFW3÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷ñÁfóFW5“rì∞¢ñbÜñÁfóFW2ó∂G&vW"Ê6∆˜6RÇì∂˜V‰6ˆ÷◊VÊóGîñÁfóFFñˆÁ2ÜñÁfóFW2ÊFF6WBÁvó&VDñÁfóFW2ì∑&WGW&„∑–¢6ˆÁ7B7Fñˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷G&vW"÷7FñˆÂ“rì∞¢ñbÜ7Fñˆ‚ó∂G&vW"Ê6∆˜6RÇì≤BÜ7Fñˆ‚ÊFF6WBÁvó&VDG&vW$7Fñˆ‚ìÚÊ6∆ñ6≤Çì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWC””÷G&vW"ó∂6ˆÁ7B&V7C÷G&vW"ÊvWD&˜VÊFñÊt6∆ñVÁE&V7BÇì∂ñbÜWfVÁBÊ6∆ñVÁEÉÁ&V7BÁ&ñváBñG&vW"Ê6∆˜6RÇì∑–¢“ì∞¢∆WB7F'C÷ÁV∆√∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6á7F'Br∆WfVÁC”Á∂6ˆÁ7BC÷WfVÁBÁF˜V6ÜW5≥”∑7F'C÷WfVÁBÁF˜V6ÜW2Ê∆VÊwFÉ”””bgC˜∑ÉßBÊ6∆ñVÁEÇ«ìßBÊ6∆ñVÁEó”¶ÁV∆√∑“«∑76ófSßG'VW“ì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6ÜVÊBr∆WfVÁC”Á∞¢6ˆÁ7B˜&ñvñ„◊7F'C∑7F'C÷ÁV∆√∂6ˆÁ7BC÷WfVÁBÊ6ÜÊvVEF˜V6ÜW5≥”∂ñbÇ˜&ñvñÁ«¬Bó&WGW&„∞¢6ˆÁ7BGÉ◊BÊ6∆ñVÁEÇ÷˜&ñvñ‚ÁÇ∆Gì◊BÊ6∆ñVÁEí÷˜&ñvñ‚Áì∞¢ñbÑ÷FÇÊ'2ÜGíì„SRó&WGW&„∞¢ñbÜGÉ¬”ÉRó∂ñbÜG&vW"Ê˜V‚ñG&vW"Ê6∆˜6RÇì∂V«6RñbÇBÇv6ˆ÷◊VÊóGî÷VÁRrìÚÊ˜V‚íBÇv6ˆ÷◊VÊóGî÷VÁRríÊ6∆˜6RÇì∑–¢ñbÜ˜&ñvñ‚ÁÉ√#"bfGÉ„ÉRbbFˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂˜VÂ“ríó∞¢ñbá7FFRÁvS””“v6ˆ÷◊VÊóGírbbBÇv6ˆ÷◊VÊóGî÷VÁT'WGFˆ‚rìÚÊÜñFFV‚íBÇv6ˆ÷◊VÊóGî÷VÁT'WGFˆ‚ríÊ6∆ñ6≤Çì∂V«6R˜V‚Çì∞¢–¢“«∑76ófSßG'VW“ì∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwF˜V6Ü6Ê6V¬r¬Çì”Á∑7F'C÷ÁV∆√∑“«∑76ófSßG'VW“ì∞ß–¶ñÁ7F∆≈vó&VDv∆ˆ&ƒG&vW"Çì∞†¶ñÊóBÇíÊ6F6ÇÜS”Á∂6ˆÁ6ˆ∆RÊW'&˜"ÜRì∑&VÊFW"Çó“ì∞ß6WDñÁFW'f¬ÇÇì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Övó&VD÷ñÁFVÊÊ6RÇì∑“√#ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr¬Çì”Á∂ñbÇFˆ7V÷VÁBÊÜñFFV‚ófˆñB&Vg&W6Övó&VD÷ñÁFVÊÊ6RÇì∑“ì∞¶7ñÊ2gVÊ7Fñˆ‚÷˜VÁD6ˆ÷◊VÊóGî6ˆÁFW7G2Ü6ñBó∞¢6ˆÁ7BWfVÁG3“BÇv6ˆ÷◊VÊóGîWfVÁG5ÊV¬rí«VñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇWfVÁG7«¬VñBó&WGW&„∞¢6ˆÁ7BÜ˜7C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∂Ü˜7BÊ6∆74Ê÷S“v6&Bs∂WfVÁG2ÊgFW"ÜÜ˜7Bì∞¢6ˆÁ7B7W'&VÁC“Çì”ÊÜ˜7BÊó46ˆÊÊV7FVBbg7FFRÁW6W#ÚÊñC””◊VñBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ñC∞¢6ˆÁ7B&WVW7C“Ü7Fñˆ„“v∆ó7Br∆ñC÷ÁV∆¬«ñ∆ˆC◊∑“ì”Á6"Á'2Çwvó&VEˆ6ˆ÷◊VÊóGïˆ6ˆÁFW7G2r«∑ˆ6ˆ÷◊VÊóGïˆñC¶6ñB«ˆ7Fñˆ„¶7Fñˆ‚«ˆ6ˆÁFW7EˆñC¶ñB«˜ñ∆ˆCßñ∆ˆG“ì∞¢∆WB'W7ì÷f«6R«&˜w3’µ”∞¢Ü˜7BÊñÊÊW$ÖD‘√“s∆É#Ô	¯¯b6Ü∆∆VÊvW2f◊≤6ˆÁFW7G3¬ˆÉ#„«6∆73“&ÜñÁB"&ˆ∆S“'7FGW2#‰∆ˆFñÊr6ˆÁFW7G>(
c¬˜„∆FóbFF÷6ˆÁFW7B÷6ˆÁFVÁC„¬ˆFóc‚s∞¢6ˆÁ7B6ˆÁFVÁC÷Ü˜7BÁVW'ï6V∆V7F˜"Çu∂FF÷6ˆÁFW7B÷6ˆÁFVÁE“rí«7FGW3÷Ü˜7BÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢6ˆÁ7B7Ffc’≤v˜vÊW"r¬v÷ˆBu“ÊñÊ6«VFW2á7FFRÊ7FófT6ˆ÷◊VÊóGï&ˆ∆Ró««7FFRÊ7FófT6ˆ÷◊VÊóGî˜vÊW#∞¢6ˆÁ7BFFS◊f«VS”ÊW66TÖD‘¬ÜÊWrFFRáf«VRíÁFÙ∆ˆ6∆U7G&ñÊrÇíì∞¢gVÊ7Fñˆ‚G&rÇó∞¢6ˆÁ7BÊ˜s‘FFRÊÊ˜rÇì∞¢6ˆÁFVÁBÊñÊÊW$ÖD‘√“á7FfcÚs∆FWFñ«3„«7V÷÷'ì‰7&VFR6ˆÁFW7C¬˜7V÷÷'ì„∆f˜&“FF÷6ˆÁFW7B÷7&VFS„∆∆&V¬6∆73“&fñV∆B#ÂFóF∆S∆ñÁWBÊ÷S“'FóF∆R"÷Ü∆VÊwFÉ“##"&WVó&VC„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#Â'V∆W2f◊≤FW67&óFñˆ„«FWáF&VÊ÷S“&FW67&óFñˆ‚"÷Ü∆VÊwFÉ“#3#„¬˜FWáF&V„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#Â7V&÷ó76ñˆ‚FVF∆ñÊS∆ñÁWBGóS“&FFWFñ÷R÷∆ˆ6¬"Ê÷S“&VÁG&ñW2"&WVó&VC„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#Âf˜FñÊrFVF∆ñÊS∆ñÁWBGóS“&FFWFñ÷R÷∆ˆ6¬"Ê÷S“'f˜FñÊr"&WVó&VC„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#ÂvñÊÊW"&ó¶Ráñ˜W"ˆñÁG2ì∆ñÁWBGóS“&ÁV÷&W""Ê÷S“'&ó¶R"÷ñ„“#"÷É“#"f«VS“#"&WVó&VC„¬ˆ∆&V√„«6∆73“&ÜñÁB#Â&ó¶RˆñÁG2&R&W6W'fVBg&ˆ“ñ˜W"v∆∆WBB7&VFñˆ‚ÊB&VgVÊFVBñb6Ê6V∆∆VB˜"ÊÚV∆ñvñ&∆Rf˜FW2‚FñW2vÚFÚFÜRV&∆ñW7BVÁG'í„¬˜„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í#‰7&VFR6ˆÁFW7C¬ˆ'WGFˆ„„¬ˆf˜&”„¬ˆFWFñ«3‚s¢rrí∞¢á&˜w2Ê÷Ü3”Á∞¢6ˆÁ7B7V&÷óGFñÊs÷2Á7FGW3””“v˜V‚rbfÊ˜sƒFFRÁ'6RÜ2ÊVÁG&ñW5ˆVÊBí«f˜FñÊs÷2Á7FGW3””“v˜V‚rbb7V&÷óGFñÊrbfÊ˜sƒFFRÁ'6RÜ2Áf˜FñÊuˆVÊBí∆VÊFVC÷2Á7FGW3””“v˜V‚rbb7V&÷óGFñÊrbbf˜FñÊs∞¢6ˆÁ7BÜ6S÷2Á7FGW2”“v˜V‚sˆ2Á7FGW3””“v6∆˜6VBsÚu&W7V«G2s¢t6Ê6V∆∆VBsß7V&÷óGFñÊsÚt66WFñÊrVÁG&ñW2sßf˜FñÊsÚuf˜FñÊr˜V‚s¢tvóFñÊr&W7V«G2s∞¢6ˆÁ7B˜vÂ˜7G3“á7FFRÁ˜7G7«≈µ“íÊfñ«FW"á”ÁÊWFÜ˜%ˆñC””◊VñBbbÇÊ6ˆ÷◊VÊóGïˆñG««Ê6ˆ÷◊VÊóGïˆñC””÷6ñBíbbÁ&V÷˜fVBì∞¢6ˆÁ7BvñÊÊW#÷2ÊVÁG&ñW2ÊfñÊBÜS”ÊRÁW6W%ˆñC””÷2ÁvñÊÊW%ˆñBì∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B"FF÷6ˆÁFW7B÷ñC“"r∂W66TÖD‘¬Ü2ÊñBí≤r#„∆Fób6∆73“'6V7Fñˆ‚÷ÜVB#„∆É3‚r∂W66TÖD‘¬Ü2ÁFóF∆Rí≤s¬ˆÉ3„«7‚6∆73“'ñ∆¬#‚r∑Ü6R≤s¬˜7„„¬ˆFóc„«7Gñ∆S“'vÜóFR◊76Sß&R◊w&∂˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∂W66TÖD‘¬Ü2ÊFW67&óFñˆ‚í≤s¬˜„«6∆73“&ÜñÁB#Â&ó¶S¢r¥ÁV÷&W"Ü2Á&ó¶RíÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rˆñÁG2+rVÁG&ñW26∆˜6Rr∂FFRÜ2ÊVÁG&ñW5ˆVÊBí≤r+rf˜FñÊr6∆˜6W2r∂FFRÜ2Áf˜FñÊuˆVÊBí≤s¬˜‚r∞¢Ü2Á7FGW3””“v6∆˜6VBsÚs«„∆#ÂvñÊÊW#£¬ˆ#‚r∂W66TÖD‘¬ávñÊÊW#ÚÊÊ÷W«¬Ü2ÁvñÊÊW%ˆñCÚuvñÊÊW"VÊfñ∆&∆Rs¢tÊÚV∆ñvñ&∆Rf˜FW2ríí≤s¬˜‚s¢rrí∞¢s∆ÉC‰VÁG&ñW2Çr∂2ÊVÁG&ñW2Ê∆VÊwFÇ≤rì¬ˆÉC‚r≤Ü2ÊVÁG&ñW2Ê÷ÜS”‚s∆Fób6∆73“&÷ˆFW&Fñˆ‚◊&˜r#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆÁFW7B◊˜7C“"r∂W66TÖD‘¬ÜRÁ˜7EˆñBí≤r#‚r∂W66TÖD‘¬ÜRÁFóF∆W«¬u˜7Brí≤s¬ˆ'WGFˆ„„«7„‚r∂W66TÖD‘¬ÜRÊÊ÷W«¬t÷V÷&W"rí≤s¬˜7„‚r≤áf˜FñÊrbfRÁW6W%ˆñB”◊VñBbf2Ê7&VF˜%ˆñB”◊VñCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆÁFW7B◊f˜FS“"r∂W66TÖD‘¬ÜRÁW6W%ˆñBí≤r"&ñ◊&W76VC“"rµ7G&ñÊrÜ2Ê◊ï˜f˜FS””÷RÁW6W%ˆñBí≤r#‚r≤Ü2Ê◊ï˜f˜FS””÷RÁW6W%ˆñCÚuf˜FVBs¢uf˜FRrí≤s¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚ríÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚVÁG&ñW2ñWB„¬˜‚rí∞¢á7V&÷óGFñÊrbf2Ê7&VF˜%ˆñB”◊VñCÚs∆f˜&“FF÷6ˆÁFW7B÷VÁG'ì„∆∆&V¬6∆73“&fñV∆B#Â7V&÷óBˆÊRˆbñ˜W"˜7G3«6V∆V7BÊ÷S“'˜7B"&WVó&VC„∆˜Fñˆ‚f«VS“"#‰6Üˆ˜6R˜7C¬ˆ˜Fñˆ„‚r∂˜vÂ˜7G2Ê÷á”‚s∆˜Fñˆ‚f«VS“"r∂W66TÖD‘¬áÊñBí≤r#‚r∂W66TÖD‘¬áÁFóF∆W«¬u˜7Brí≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“'7V&÷óB"6∆73“'&ñ÷'í6÷∆¬#Â7V&÷óBÚ&W∆6RVÁG'ì¬ˆ'WGFˆ„„¬ˆf˜&”‚s¢rrí∞¢Ü2Ê6Âˆ÷ÊvRbf2Á7FGW3””“v˜V‚sÚs∆Fób6∆73“&6&B÷7FñˆÁ2#‚r≤ÜVÊFVCÚs∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í6÷∆¬"FF÷6ˆÁFW7B÷7Fñˆ„“&6∆˜6R#‰fñÊ∆ó¶RvñÊÊW#¬ˆ'WGFˆ„‚s¢rrí≤s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆÁFW7B÷7Fñˆ„“&6Ê6V¬#‰6Ê6V¬6ˆÁFW7C¬ˆ'WGFˆ„„¬ˆFóc‚s¢rrí≤s¬ˆ'Fñ6∆S‚s∞¢“íÊ¶ˆñ‚Çrró«¬s«6∆73“&ÜñÁB#‰ÊÚ6ˆ÷◊VÊóGí6ˆÁFW7G2ñWB„¬˜‚rí≤s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6ˆÁFW7B◊&Vg&W6ÉÂ&Vg&W6Ç6ˆÁFW7G3¬ˆ'WGFˆ„‚s∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ÜÊvRÜ7Fñˆ‚∆ñC÷ÁV∆¬«ñ∆ˆC◊∑“ó∞¢ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∂'W7ì◊G'VS∂6ˆÁFVÁBÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ#”Ê"ÊFó6&∆VC◊G'VRì∑7FGW2ÁFWáD6ˆÁFVÁC“t∆ˆFñÊ~(
bs∞¢G'ó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB&WVW7BÜ7Fñˆ‚∆ñB«ñ∆ˆBì∂ñbÜW'&˜"óFá&˜rW'&˜#∂ñbÇ7W'&VÁBÇíó&WGW&„∑&˜w3‘'&íÊó4'&íÜFFìˆFF•µ”∂G&rÇì∑7FGW2ÁFWáD6ˆÁFVÁC÷7Fñˆ„””“v∆ó7BsÚrs¢t6ˆÁFW7BWFFVB‚s∂ñbÜ7Fñˆ„””“v7&VFRw«∆7Fñˆ„””“v6∆˜6Rw«∆7Fñˆ„””“v6Ê6V¬rófˆñB∆ˆDv∆ˆ&≈7F˜&RÇíÊ6F6ÇÇÇì”Á∑“ì∑–¢6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂'W7ì÷f«6S∂6ˆÁFVÁBÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ#”Ê"ÊFó6&∆VC÷f«6Rì∑–¢–¢6ˆÁFVÁBÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2WfVÁC”Á∞¢WfVÁBÁ&WfVÁDFVfV«BÇì∂ñbÜ'W7ó«¬7W'&VÁBÇíó&WGW&„∂6ˆÁ7Bf˜&”÷WfVÁBÁF&vWC∞¢ñbÜf˜&“Ê÷F6ÜW2Çu∂FF÷6ˆÁFW7B÷7&VFU“ríó∞¢6ˆÁ7Bc÷f˜&“ÊV∆V÷VÁG2«&ó¶S‘ÁV÷&W"ÜbÁ&ó¶RÁf«VRí∆VÁG&ñW3÷ÊWrFFRÜbÊVÁG&ñW2Áf«VRí«f˜FñÊs÷ÊWrFFRÜbÁf˜FñÊrÁf«VRì∞¢ñbÇÁV÷&W"Êó4fñÊóFRÜVÁG&ñW2ÊvWEFñ÷RÇíó«¬ÁV÷&W"Êó4fñÊóFRáf˜FñÊrÊvWEFñ÷RÇííó∑7FGW2ÁFWáD6ˆÁFVÁC“t6Üˆ˜6Rf∆ñBFFW2‚s∑&WGW&„∑–¢ñbÇvóBvó&VDFñ∆ˆrÇt7&VFRFÜó26ˆÁFW7BÊB&W6W'fRr∑&ó¶RÁFÙ∆ˆ6∆U7G&ñÊrÇí≤rˆñÁG2g&ˆ“ñ˜W"v∆∆WCÚr«∂FÊvW#¶f«6W“íó&WGW&„∞¢fˆñB6ÜÊvRÇv7&VFRr∆ÁV∆¬«∑FóF∆S¶bÁFóF∆RÁf«VR∆FW67&óFñˆ„¶bÊFW67&óFñˆ‚Áf«VR∆VÁG&ñW5ˆVÊC¶VÁG&ñW2ÁFÙï4ı7G&ñÊrÇí«f˜FñÊuˆVÊCßf˜FñÊrÁFÙï4ı7G&ñÊrÇí«&ó¶W“ì∞¢÷V«6RñbÜf˜&“Ê÷F6ÜW2Çu∂FF÷6ˆÁFW7B÷VÁG'ï“ríófˆñB6ÜÊvRÇvVÁFW"r∆f˜&“Ê6∆˜6W7BÇu∂FF÷6ˆÁFW7B÷ñE“ríÊFF6WBÊ6ˆÁFW7DñB«∑˜7EˆñC¶f˜&“ÊV∆V÷VÁG2Á˜7BÁf«VW“ì∞¢“ì∞¢6ˆÁFVÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7B#÷WfVÁBÁF&vWBÊ6∆˜6W7BÇv'WGFˆ‚rì∂ñbÇ'«∆'W7ó«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BñC÷"Ê6∆˜6W7BÇu∂FF÷6ˆÁFW7B÷ñE“rìÚÊFF6WBÊ6ˆÁFW7DñC∞¢ñbÜ"ÊÜ4GG&ñ'WFRÇvFF÷6ˆÁFW7B◊&Vg&W6ÇríófˆñB6ÜÊvRÇv∆ó7Brì∞¢V«6RñbÜ"ÊFF6WBÊ6ˆÁFW7Ef˜FRófˆñB6ÜÊvRÇwf˜FRr∆ñB«∂VÁG&ÁEˆñC¶"ÊFF6WBÊ6ˆÁFW7Ef˜FW“ì∞¢V«6RñbÜ"ÊFF6WBÊ6ˆÁFW7D7Fñˆ‚ó∂ñbÜvóBvó&VDFñ∆ˆrÜ"ÊFF6WBÊ6ˆÁFW7D7Fñˆ„””“v6Ê6V¬sÚt6Ê6V¬FÜó26ˆÁFW7BÊB&VgVÊBóG2&ó¶SÚs¢tfñÊ∆ó¶RFÜRÜñvÜW7B◊f˜FVBV∆ñvñ&∆RVÁG'íÊBv&BFÜR&W6W'fVB&ó¶SÚríófˆñB6ÜÊvRÜ"ÊFF6WBÊ6ˆÁFW7D7Fñˆ‚∆ñBì∑–¢V«6RñbÜ"ÊFF6WBÊ6ˆÁFW7E˜7Bó∂6ˆÁ7B˜7C◊7FFRÁ˜7G2ÊfñÊBá”ÁÊñC””÷"ÊFF6WBÊ6ˆÁFW7E˜7Bì∑G'ó∂vóB&WfVƒ6ˆ÷◊VÊóGï˜7BÜ6ñB∆"ÊFF6WBÊ6ˆÁFW7E˜7B«˜7Bbfó46ˆ÷◊VÊóGïvñ∂íá˜7BìÚwvñ∂ís¢v∆FW7Br«VñBì∑÷6F6ÇÜW'&˜"ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∑◊–¢“ì∞¢vóB6ÜÊvRÇv∆ó7Brì∞ß–¶7ñÊ2gVÊ7Fñˆ‚&ñÊD6ˆ÷◊VÊóGîWfVÁG2Ü6ñBó∞¢6ˆÁ7BÊV√“BÇv6ˆ÷◊VÊóGîWfVÁG5ÊV¬rí«VñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇÊV««¬VñBó&WGW&„∞¢6ˆÁ7B∆ó7C◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷∆ó7E“rí∆f˜&”◊ÊV¬ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷f˜&’“rì∞¢6ˆÁ7B7W'&VÁC“Çì”ÁÊV¬Êó46ˆÊÊV7FVBbg7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ñBbg7FFRÁW6W#ÚÊñC””◊VñC∞¢6ˆÁ7B÷ˆÁFÑˆc÷FFS”ÊÊWrFFRÜFFRÊvWDgV∆≈ñV"Çí∆FFRÊvWD÷ˆÁFÇÇí√ì∞¢∆WB÷ˆÁFÉ÷÷ˆÁFÑˆbÜÊWrFFRÇíí«6V∆V7FVDFì÷ÁV∆¬∆fñ«FW#“wW6ˆ÷ñÊrr∆WfVÁG3’µ“∆GFVÊFñÊs÷ÊWr÷Çí∆6˜VÁG3÷ÊWr÷Çí∆6˜fW'3÷ÊWr÷Çí«'7gW'&˜#÷f«6R∆vVÊW&Fñˆ„”∆VFóFñÊs÷ÁV∆√∞¢6ˆÁ7B6FVv˜&ñW3◊∂vVÊW&√¢tvVÊW&¬r¬wvF6Ç◊'Gís¢uvF6Ç'Gír∆v÷ñÊs¢tv÷ñÊrr∆6ˆÁFW7C¢t6ˆÁFW7Br¬v6ˆ÷◊VÊóGí÷÷VWGWs¢t6ˆ÷◊VÊóGí÷VWGWr∆7&VFófS¢t7&VFófRr∆˜FÜW#¢t˜FÜW"w”∞¢gVÊ7Fñˆ‚&W6WDWfVÁDVFóF˜"Çó∂VFóFñÊs÷ÁV∆√∂ñbÇf˜&“ó&WGW&„∂f˜&“Á&W6WBÇì∂f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÁFWáD6ˆÁFVÁC“t7&VFRWfVÁBs∂f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷WÜóB÷WfVÁB÷VFóE“ríÊÜñFFV„◊G'VS∂f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷VFóB÷ÜñÁE“ríÊÜñFFV„◊G'VS∂f˜&“ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷WfVÁB◊&WVE“ríÊf˜$V6ÇÜV√”ÊV¬ÊÜñFFV„÷f«6Rì∂f˜&“ÊV∆V÷VÁG2Ê6˜fW"ÊFó6&∆VC÷f«6S∂f˜&“ÊV∆V÷VÁG2Ê6˜fW"Ê6∆˜6W7BÇv∆&V¬ríÊÜñFFV„÷f«6S∑–¢gVÊ7Fñˆ‚VFóDWfVÁBÜWfVÁBó∂ñbÇf˜&◊«¬WfVÁG«∆WfVÁBÊ6Ê6V∆∆VEˆG«ƒFFRÁ'6RÜWfVÁBÁ7F'G5ˆBì√‘FFRÊÊ˜rÇíó&WGW&„∂VFóFñÊs÷WfVÁBÊñC∂f˜&“ÊV∆V÷VÁG2ÁFóF∆RÁf«VS÷WfVÁBÁFóF∆S∂f˜&“ÊV∆V÷VÁG2ÊFW67&óFñˆ‚Áf«VS÷WfVÁBÊFW67&óFñˆÁ«¬rs∂f˜&“ÊV∆V÷VÁG2Ê6FVv˜'íÁf«VS÷WfVÁBÊ6FVv˜'ó«¬vvVÊW&¬s∂6ˆÁ7B∆ˆ6√÷ÊWrFFRÜWfVÁBÁ7F'G5ˆBì∂∆ˆ6¬Á6WD÷ñÁWFW2Ü∆ˆ6¬ÊvWD÷ñÁWFW2Çí÷∆ˆ6¬ÊvWEFñ÷W¶ˆÊTˆfg6WBÇíì∂f˜&“ÊV∆V÷VÁG2Á7F'G2Áf«VS÷∆ˆ6¬ÁFÙï4ı7G&ñÊrÇíÁ6∆ñ6RÉ√bì∂f˜&“ÊV∆V÷VÁG2Ê6˜fW"Áf«VS“rs∂f˜&“ÊV∆V÷VÁG2Ê6˜fW"ÊFó6&∆VC◊G'VS∂f˜&“ÊV∆V÷VÁG2Ê6˜fW"Ê6∆˜6W7BÇv∆&V¬ríÊÜñFFV„◊G'VS∂f˜&“ÁVW'ï6V∆V7F˜$∆¬Çu∂FF÷WfVÁB◊&WVE“ríÊf˜$V6ÇÜV√”ÊV¬ÊÜñFFV„◊G'VRì∂f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷VFóB÷ÜñÁE“ríÊÜñFFV„÷f«6S∂f˜&“ÁVW'ï6V∆V7F˜"Çu∂FF÷WÜóB÷WfVÁB÷VFóE“ríÊÜñFFV„÷f«6S∂f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“ríÁFWáD6ˆÁFVÁC“u6fR6ÜÊvW2s∂f˜&“Á67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢w7F'Bw“ì∂f˜&“ÊV∆V÷VÁG2ÁFóF∆RÊfˆ7W2Çì∑–¢f˜&”ÚÁVW'ï6V∆V7F˜"Çu∂FF÷WÜóB÷WfVÁB÷VFóE“rìÚÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r«&W6WDWfVÁDVFóF˜"ì∞¢6ˆÁ7B6∆VÊF#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂6∆VÊF"Ê6∆74Ê÷S“v6ˆ÷◊VÊóGí÷WfVÁB÷6∆VÊF"s∂∆ó7BÊ&Vf˜&RÜ6∆VÊF"ì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂6ˆÁG&ˆ«2Ê6∆74Ê÷S“v6&Bs∂6ˆÁG&ˆ«2Á7Gñ∆RÊ÷&vñ„“sÇs∂6ˆÁG&ˆ«2ÊñÊÊW$ÖD‘√“s∆∆&V¬6∆73“&fñV∆B#Â6Ü˜rWfVÁG3«6V∆V7BFF÷WfVÁB÷fñ«FW#„∆˜Fñˆ‚f«VS“'W6ˆ÷ñÊr#ÂW6ˆ÷ñÊrFÜó2÷ˆÁFÉ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“&∆¬#‰∆¬FÜó2÷ˆÁFÉ¬ˆ˜Fñˆ„„∆˜Fñˆ‚f«VS“''7g#‰◊í%5e2FÜó2÷ˆÁFÉ¬ˆ˜Fñˆ„„¬˜6V∆V7C„¬ˆ∆&V√„∆∆&V¬6∆73“&fñV∆B#‰6FVv˜'ì«6V∆V7BFF÷WfVÁB÷6FVv˜'ì„∆˜Fñˆ‚f«VS“"#‰∆¬6FVv˜&ñW3¬ˆ˜Fñˆ„‚r¥ˆ&¶V7BÊVÁG&ñW2Ü6FVv˜&ñW2íÊ÷ÇÖ∂∂Wí∆∆&V≈“ì”‚s∆˜Fñˆ‚f«VS“"r∂∂Wí≤r#‚r∂∆&V¬≤s¬ˆ˜Fñˆ„‚ríÊ¶ˆñ‚Çrrí≤s¬˜6V∆V7C„¬ˆ∆&V√„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷WfVÁB÷6∆V#Â6Ü˜r∆¬Fó3¬ˆ'WGFˆ„„«6∆73“&ÜñÁB"FF÷WfVÁB◊6V∆V7Fñˆ„„¬˜‚s∂6∆VÊF"ÊgFW"Ü6ˆÁG&ˆ«2ì∞¢6ˆÁ7B6V∆V7F˜#÷6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷fñ«FW%“rí∆6FVv˜'îfñ«FW#÷6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷6FVv˜'ï“rí∆6∆V#÷6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB÷6∆V%“rí«6V∆V7Fñˆ„÷6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜"Çu∂FF÷WfVÁB◊6V∆V7FñˆÂ“rì∞¢gVÊ7Fñˆ‚&VÊFW$6∆VÊF"Çó∞¢6ˆÁ7BFó3÷ÊWr÷Çì∂f˜"Ü6ˆÁ7BWfVÁBˆbWfVÁG2ó∂6ˆÁ7BC÷ÊWrFFRÜWfVÁBÁ7F'G5ˆBíÊvWDFFRÇì∂Fó2Á6WBÜB¬ÜFó2ÊvWBÜBó«√í≥ì∑–¢6ˆÁ7B6˜VÁC÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí≥√íÊvWDFFRÇí«FˆFì÷ÊWrFFRÇí«6÷T÷ˆÁFÉ÷÷ˆÁFÇÊvWD÷ˆÁFÇÇì””◊FˆFíÊvWD÷ˆÁFÇÇíbf÷ˆÁFÇÊvWDgV∆≈ñV"Çì””◊FˆFíÊvWDgV∆≈ñV"Çì∞¢6∆VÊF"ÊñÊÊW$ÖD‘√“s∆Fób7Gñ∆S“&Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂ßW7Fñgí÷6ˆÁFVÁCß76R÷&WGvVV„∂v£gÉ∂f∆WÇ◊w&ßw&#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷÷ˆÁFÉ“"”"&ñ÷∆&V√“%&Wfñ˜W2÷ˆÁFÇ#Ó(ì¬ˆ'WGFˆ„„∆#‚r∂W66TÖD‘¬Ü÷ˆÁFÇÁFÙ∆ˆ6∆TFFU7G&ñÊráVÊFVfñÊVB«∂÷ˆÁFÉ¢v∆ˆÊrr«ñV#¢vÁV÷W&ñ2w“íí≤s¬ˆ#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷÷ˆÁFÉ“#"&ñ÷∆&V√“$ÊWáB÷ˆÁFÇ#Ó(£¬ˆ'WGFˆ„„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷WfVÁB◊FˆFìÂFˆFì¬ˆ'WGFˆ„„¬ˆFóc„∆Fób7Gñ∆S“&Fó7∆ì¶w&ñC∂w&ñB◊FV◊∆FR÷6ˆ«V÷Á3ß&WVBÉr∆÷ñÊ÷ÇÉ√g"íì∂v£7É∑FWáB÷∆ñv„¶6VÁFW"#‚rµ≤u7Rr¬t÷Úr¬uGRr¬uvRr¬uFÇr¬tg"r¬u6u“Ê÷ÜC”‚s«6÷∆√‚r∂B≤s¬˜6÷∆√‚ríÊ¶ˆñ‚Çrrí≤s«7„„¬˜7„‚rÁ&WVBÜ÷ˆÁFÇÊvWDFíÇíí¥'&íÊg&ˆ“á∂∆VÊwFÉ¶6˜VÁG“¬ÖÚ∆íì”Á∂6ˆÁ7BFì÷í≥∆„÷Fó2ÊvWBÜFíó«√∆6Ü˜6V„◊6V∆V7FVDFì””÷Fí∆ó5FˆFì◊6÷T÷ˆÁFÇbfFì””◊FˆFíÊvWDFFRÇì∑&WGW&‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“"r≤Ü6Ü˜6V„Úw&ñ÷'ís¢vvÜ˜7Brí≤r6÷∆¬"7Gñ∆S“'FFñÊs£gÇ∂÷ñ‚◊vñGFÉ£≤r≤Ü„ÚvfˆÁB◊vVñváC¶&ˆ∆C∂&˜&FW#£Ç6ˆ∆ñB7W'&VÁD6ˆ∆˜#≤s¢rrí≤r"FF÷WfVÁB÷Fì“"r∂Fí≤r"&ñ◊&W76VC“"r∂6Ü˜6V‚≤r"&ñ÷∆&V√“"r∂W66TÖD‘¬ÜÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí∆FííÁFÙ∆ˆ6∆TFFU7G&ñÊrÇíí≤r¬r∂‚≤rWfVÁG2"r≤Üó5FˆFìÚr&ñ÷7W'&VÁC“&FFR"s¢rrí≤s‚r∂Fí≤Ü„Úr(
"s¢rrí≤s¬ˆ'WGFˆ„‚s∑“íÊ¶ˆñ‚Çrrí≤s¬ˆFóc‚s∞¢6∆V"ÊÜñFFV„◊6V∆V7FVDFì””÷ÁV∆√∑6V∆V7Fñˆ‚ÁFWáD6ˆÁFVÁC◊6V∆V7FVDFì””÷ÁV∆√Út6Üˆ˜6RFíFÚfñ«FW"FÜR6∆VÊF"‚s¶ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí«6V∆V7FVDFííÁFÙ∆ˆ6∆TFFU7G&ñÊráVÊFVfñÊVB«∑vVV∂Fì¢v∆ˆÊrr∆÷ˆÁFÉ¢v∆ˆÊrr∆Fì¢vÁV÷W&ñ2w“ì∞¢–¢gVÊ7Fñˆ‚&VÊFW$∆ó7BÇó∞¢6ˆÁ7BÊ˜s‘FFRÊÊ˜rÇì∞¢6ˆÁ7Bfó6ñ&∆S÷WfVÁG2Êfñ«FW"ÜS”‚Ç6FVv˜'îfñ«FW"Áf«VW«∆6FVv˜'îfñ«FW"Áf«VS””÷RÊ6FVv˜'ííbbá6V∆V7FVDFì””÷ÁV∆««∆ÊWrFFRÜRÁ7F'G5ˆBíÊvWDFFRÇì””◊6V∆V7FVDFííbbÜfñ«FW#””“v∆¬w«¬Üfñ«FW#””“w'7gsˆGFVÊFñÊrÊÜ2ÜRÊñBì¢RÊ6Ê6V∆∆VEˆBbdFFRÁ'6RÜRÁ7F'G5ˆBìÊÊ˜rííì∞¢6ˆÁ7Bv&ÊñÊs◊'7gW'&˜#Ús«6∆73“&ÜñÁB"&ˆ∆S“&∆W'B#‰6˜V∆BÊ˜B∆ˆBñ˜W"%5e2‚&Vg&W6ÇWfVÁG2FÚG'ívñ‚„¬˜‚s¢rs∞¢∆ó7BÊñÊÊW$ÖD‘√◊v&ÊñÊr∑fó6ñ&∆RÊ÷ÜS”Á∞¢6ˆÁ7BW6ˆ÷ñÊs“RÊ6Ê6V∆∆VEˆBbdFFRÁ'6RÜRÁ7F'G5ˆBìÊÊ˜r«7FGW3÷GFVÊFñÊrÊvWBÜRÊñBí«7FG3÷6˜VÁG2ÊvWBÜRÊñBí∆6˜fW#÷6˜fW'2ÊvWBÜRÊ6˜fW%˜FÇì∞¢6ˆÁ7B7FñˆÁ3“'7gW'&˜"bgW6ˆ÷ñÊsÚs∆Fób7Gñ∆S“&Fó7∆ì¶f∆WÉ∂v£gÉ∂f∆WÇ◊w&ßw&∂÷&vñ‚◊F˜£Ç#‚rµ≤vvˆñÊrr¬vñÁFW&W7FVBu“Ê÷Ü6Üˆñ6S”‚s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“"r≤á7FGW3””÷6Üˆñ6SÚw&ñ÷'ís¢vvÜ˜7Brí≤r6÷∆¬"FF◊'7g“"r∂W66TÖD‘¬ÜRÊñBí≤r"FF◊'7g÷6Üˆñ6S“"r∂6Üˆñ6R≤r"&ñ◊&W76VC“"r≤á7FGW3””÷6Üˆñ6Rí≤r#‚r≤Ü6Üˆñ6S””“vvˆñÊrsÚtvˆñÊrs¢tñÁFW&W7FVBrí≤á7FGW3””÷6Üˆñ6SÚr)…2s¢rrí≤s¬ˆ'WGFˆ„‚ríÊ¶ˆñ‚Çrrí≤á7FGW3Ús∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF◊'7g“"r∂W66TÖD‘¬ÜRÊñBí≤r"FF◊'7g÷6Üˆñ6S“'vóFÜG&r#ÂvóFÜG&s¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆFóc‚s¢rs∞¢&WGW&‚s∆'Fñ6∆R6∆73“&6&B"7Gñ∆S“&÷&vñ„£Ç∑FFñÊs£'Ç"F&ñÊFWÉ“"”"FF÷6∆VÊF"÷WfVÁC“"r∂W66TÖD‘¬ÜRÊñBí≤r#‚r≤Ü6˜fW#Ús∆ñ÷r∆ˆFñÊs“&∆ßí"«C“""7&3“"r∂W66TÖD‘¬Ü6˜fW"í≤r"7Gñ∆S“'vñGFÉ£S∂7V7B◊&FñÛ£bÛì∂ˆ&¶V7B÷fóC¶6˜fW#∂&˜&FW"◊&FóW3£áÉ∂÷&vñ‚÷&˜GFˆ”£áÇ#‚s¢rrí≤s∆Fóc„«6÷∆¬6∆73“&ÜñÁB#‚r∂W66TÖD‘¬Ü6FVv˜&ñW5∂RÊ6FVv˜'ï◊«¬tvVÊW&¬rí≤r+rr≤ÜRÊ6Ê6V∆∆VEˆCÚt6Ê6V∆∆VBsßW6ˆ÷ñÊsÚá7FGW3””“vvˆñÊrsÚtvˆñÊr+r&V÷ñÊFW"R÷ñÁWFW2&Vf˜&Rsß7FGW3””“vñÁFW&W7FVBsÚtñÁFW&W7FVB+rÊÚ&V÷ñÊFW"s¢uW6ˆ÷ñÊrWfVÁBrì¢u7BWfVÁBrí≤ÜRÁ6W&ñW5ˆ6˜VÁC„Úr+rr∂RÁ6W&ñW5˜˜6óFñˆ‚≤rÚr∂RÁ6W&ñW5ˆ6˜VÁB≤r&V7W'&ñÊrFFW2s¢rrí≤s¬˜6÷∆√„∆É3‚r∂W66TÖD‘¬ÜRÁFóF∆Rí≤s¬ˆÉ3„«6∆73“&ÜñÁB#‚r∂W66TÖD‘¬ÜÊWrFFRÜRÁ7F'G5ˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇíí≤r+r∆ˆ6¬Fñ÷S¬˜„«7Gñ∆S“'vÜóFR◊76Sß&R◊w&∂˜fW&f∆˜r◊w&¶ÁóvÜW&R#‚r∂W66TÖD‘¬ÜRÊFW67&óFñˆÁ«¬rrí≤s¬˜‚r≤á7FG3Ús«6∆73“&ÜñÁB#‚r¥ÁV÷&W"á7FG2ÊvˆñÊrí≤rvˆñÊr+rr¥ÁV÷&W"á7FG2ÊñÁFW&W7FVBí≤rñÁFW&W7FVC¬˜‚s¢rrí≤s¬ˆFóc‚r∂7FñˆÁ2≤Üf˜&“bgW6ˆ÷ñÊsÚr∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷VFóB÷WfVÁC“"r∂W66TÖD‘¬ÜRÊñBí≤r#‰VFóBWfVÁC¬ˆ'WGFˆ„‚∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B6÷∆¬"FF÷6Ê6V¬÷WfVÁC“"r∂W66TÖD‘¬ÜRÊñBí≤r#‰6Ê6V¬WfVÁC¬ˆ'WGFˆ„‚s¢rrí≤s¬ˆ'Fñ6∆S‚s∞¢“íÊ¶ˆñ‚Çrrí≤áfó6ñ&∆RÊ∆VÊwFÉÚrs¢s«6∆73“&ÜñÁB#‚r≤Üfñ«FW#””“w'7gsÚtÊÚ%5e2ñ‚FÜó26V∆V7Fñˆ‚‚s¢tÊÚWfVÁG2ñ‚FÜó26V∆V7Fñˆ‚‚rí≤s¬˜‚rì∞¢–¢7ñÊ2gVÊ7Fñˆ‚∆ˆBÇó∞¢6ˆÁ7B6W“≤∂vVÊW&Fñˆ‚∆g&ˆ”÷ÊWrFFRÜ÷ˆÁFÇí«VÁFñ√÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí≥√ì∞¢∆ó7BÁFWáD6ˆÁFVÁC“t∆ˆFñÊrWfVÁG>(
bs∂WfVÁG3’µ”∂GFVÊFñÊs÷ÊWr÷Çì∂6˜VÁG3÷ÊWr÷Çì∂6˜fW'3÷ÊWr÷Çì∑&VÊFW$6∆VÊF"Çì∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÁ6V∆V7BÇvñB«FóF∆R∆FW67&óFñˆ‚«7F'G5ˆB∆6FVv˜'í∆6˜fW%˜FÇ∆6Ê6V∆∆VEˆB«6W&ñW5ˆñB«6W&ñW5ˆ6˜VÁB«6W&ñW5˜˜6óFñˆ‚«&WVEˆg&WVVÊ7íríÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊwFRÇw7F'G5ˆBr∆g&ˆ“ÁFÙï4ı7G&ñÊrÇííÊ«BÇw7F'G5ˆBr«VÁFñ¬ÁFÙï4ı7G&ñÊrÇííÊ˜&FW"Çw7F'G5ˆBríÊ∆ñ÷óBÉ#ì∞¢ñbÇ7W'&VÁBÇó««6W”÷vVÊW&Fñˆ‚ó&WGW&„∂ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ˆÁ7BñG3“ÜFF«≈µ“íÊ÷ÜS”ÊRÊñBí«Fá3’≤‚‚ÊÊWr6WBÇÜFF«≈µ“íÊ÷ÜS”ÊRÊ6˜fW%˜FÇíÊfñ«FW"Ñ&ˆˆ∆V‚íï”∞¢6ˆÁ7B∑&W7ˆÁ6R«F˜F«2∆ñ÷vW5”÷vóB&ˆ÷ó6RÊ∆¬Ö∂ñG2Ê∆VÊwFÉ˜6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁE˜'7g2ríÁ6V∆V7BÇvWfVÁEˆñB«7FGW2ríÊWÇwW6W%ˆñBr«VñBíÊñ‚ÇvWfVÁEˆñBr∆ñG2ìß∂FF•µ“∆W'&˜#¶ÁV∆«“∆ñG2Ê∆VÊwFÉ˜6"Á'2ÇvWfVÁEˆGFVÊFÊ6Uˆ6˜VÁG2r«∑ˆñG3¶ñG7“ìß∂FF•µ“∆W'&˜#¶ÁV∆«“«Fá2Ê∆VÊwFÉ˜6"Á7F˜&vRÊg&ˆ“ÇvWfVÁB÷6˜fW'2ríÊ7&VFU6ñvÊVEW&«2áFá2√3cìß∂FF•µ“∆W'&˜#¶ÁV∆«’“ì∞¢ñbÇ7W'&VÁBÇó««6W”÷vVÊW&Fñˆ‚ó&WGW&„∞¢WfVÁG3÷FF«≈µ”∂GFVÊFñÊs÷ÊWr÷Çá&W7ˆÁ6RÊFF«≈µ“íÊ÷á#”Â∑"ÊWfVÁEˆñB«"Á7FGW5“íì∂6˜VÁG3÷ÊWr÷ÇáF˜F«2ÊFF«≈µ“íÊ÷á#”Â∑"ÊWfVÁEˆñB«%“íì∂6˜fW'3÷ÊWr÷ÇÜñ÷vW2ÊFF«≈µ“íÊfñ«FW"áÉ”ÁÇÁ6ñvÊVEW&¬íÊ÷áÉ”Â∑ÇÁFÇ«ÇÁ6ñvÊVEW&≈“íì∑'7gW'&˜#“&W7ˆÁ6RÊW'&˜#∞¢&VÊFW$6∆VÊF"Çì∑&VÊFW$∆ó7BÇì∞¢ñbÜWfVÁG2Ê∆VÊwFÉ”””#ó∂6ˆÁ7BÊ˜FS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂Ê˜FRÊ6∆74Ê÷S“vÜñÁBs∂Ê˜FRÁFWáD6ˆÁFVÁC“u6Ü˜vñÊrFÜRfó'7B#WfVÁG2FÜó2÷ˆÁFÇ‚s∂∆ó7BÊVÊBÜÊ˜FRì∑–¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíbg6W””÷vVÊW&Fñˆ‚ó∂∆ó7BÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B∆ˆBWfVÁG2‚s∂6ˆÁ7B&WG'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑&WG'íÁGóS“v'WGFˆ‚s∑&WG'íÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑&WG'íÁFWáD6ˆÁFVÁC“u&WG'ís∑&WG'íÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”ÁfˆñB∆ˆBÇíì∂∆ó7BÊVÊBá&WG'íì∑◊–¢–¢ÊV¬ÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊&WfV¬÷WfVÁBr∆7ñÊ2WfVÁC”Á∞¢6ˆÁ7BFFS÷ÊWrFFRÜWfVÁBÊFWFñ¬Á7F'G5ˆBì∂ñbÇÁV÷&W"Êó4fñÊóFRÜFFRÊvWEFñ÷RÇííó&WGW&„∞¢÷ˆÁFÉ÷÷ˆÁFÑˆbÜFFRì∑6V∆V7FVDFì÷FFRÊvWDFFRÇì∂fñ«FW#“v∆¬s∑6V∆V7F˜"Áf«VS÷fñ«FW#∂6FVv˜'îfñ«FW"Áf«VS“rs∞¢vóB∆ˆBÇì∞¢ñbÇ7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7B&˜s÷∆ó7BÁVW'ï6V∆V7F˜"Çu∂FF÷6∆VÊF"÷WfVÁC“"r¥552ÊW66RÜWfVÁBÊFWFñ¬ÊñBí≤r%“rì∞¢ñbá&˜ró∑&˜rÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∑&˜rÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢v6VÁFW"w“ì∑–¢V«6RFˆ7BÇuFÜó2WfVÁBó2ÊÚ∆ˆÊvW"fñ∆&∆R‚rì∞¢“ì∞¢f˜&”ÚÊFDWfVÁD∆ó7FVÊW"Çw7V&÷óBr∆7ñÊ2S”Á∞¢RÁ&WfVÁDFVfV«BÇì∂6ˆÁ7B#÷f˜&“ÁVW'ï6V∆V7F˜"Çu∑GóS“'7V&÷óB%“rì∂ñbÜ"ÊFó6&∆VG«¬7W'&VÁBÇíó&WGW&„∂"ÊFó6&∆VC◊G'VS∞¢∆WBW∆ˆFVEFÉ÷ÁV∆¬«V&∆ó6ÜVC÷f«6S∂6ˆÁ7BVFóFñÊtñC÷VFóFñÊs∞¢G'ó∂6ˆÁ7Bc÷ÊWrf˜&‘FFÜf˜&“í∆FFS÷ÊWrFFRÜbÊvWBÇw7F'G2ríì∂ñbÇÁV÷&W"Êó4fñÊóFRÜFFRÊvWEFñ÷RÇíó«∆FFS√÷ÊWrFFRÇíóFá&˜rÊWrW'&˜"Çt6Üˆ˜6RgWGW&RFFR‚rì∞¢6ˆÁ7BFóF∆S’7G&ñÊrÜbÊvWBÇwFóF∆RrííÁG&ñ“Çì∂ñbÇFóF∆RóFá&˜rÊWrW'&˜"ÇtVÁFW"‚WfVÁBFóF∆R‚rì∞¢6ˆÁ7Bfñ∆S÷bÊvWBÇv6˜fW"rí∆6FVv˜'ì’7G&ñÊrÜbÊvWBÇv6FVv˜'író«¬vvVÊW&¬rí∆FW67&óFñˆ„’7G&ñÊrÜbÊvWBÇvFW67&óFñˆ‚ró«¬rrì∞¢ñbÜVFóFñÊtñBó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÁWFFRá∑FóF∆R∆FW67&óFñˆ‚∆6FVv˜'í«7F'G5ˆC¶FFRÁFÙï4ı7G&ñÊrÇó“íÊWÇvñBr∆VFóFñÊtñBíÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÁ6V∆V7BÇvñBrì∂ñbÜW'&˜"óFá&˜rW'&˜#∂ñbÇFFÚÊ∆VÊwFÇóFá&˜rÊWrW'&˜"ÇtWfVÁBv2Ê˜BWFFVB‚óB÷íÜfR7F'FVB˜"&VV‚6Ê6V∆∆VB‚rì∂ñbÜ7W'&VÁBÇíó∑&W6WDWfVÁDVFóF˜"Çì∂÷ˆÁFÉ÷÷ˆÁFÑˆbÜFFRì∑6V∆V7FVDFì÷FFRÊvWDFFRÇì∂fñ«FW#“wW6ˆ÷ñÊrs∑6V∆V7F˜"Áf«VS÷fñ«FW#∂6FVv˜'îfñ«FW"Áf«VS“rs∂vóB∆ˆBÇì∑Fˆ7BÇtWfVÁBWFFVB‚%5e÷V÷&W'2&RÊ˜FñfñVBñbFÜRFñ÷R6ÜÊvW2‚rì∑◊&WGW&„∑–¢ñbÜfñ∆RñÁ7FÊ6Vˆbfñ∆Rbffñ∆RÁ6ó¶Ró∂ñbÜfñ∆RÁ6ó¶S„R£#B£#BóFá&˜rÊWrW'&˜"Çt6˜fW"ñ÷vR◊W7B&RR‘"˜"6÷∆∆W"‚rì∂6ˆÁ7BWáC÷6ˆ÷◊VÊóGîñ÷vTWáFVÁ6ñˆ‚Üfñ∆Rí«FÉ◊VñB≤rÚr∂6ñB≤rÚr∂7'óFÚÁ&ÊFˆ’UTîBÇí≤r‚r∂WáC∂6ˆÁ7B∂W'&˜'”÷vóB6"Á7F˜&vRÊg&ˆ“ÇvWfVÁB÷6˜fW'2ríÁW∆ˆBáFÇ∆fñ∆R«∂6ˆÁFVÁEGóS¶fñ∆RÁGóR«W6W'C¶f«6W“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑W∆ˆFVEFÉ◊FÉ∑–¢ñbÇ7W'&VÁBÇíóFá&˜rÊWrW'&˜"ÇtWfVÁB7&VFñˆ‚ñÁFW''WFVB‚rì∞¢6ˆÁ7B&WVC’7G&ñÊrÜbÊvWBÇw&WVBró«¬vÊˆÊRrí«7FW3◊∂Fñ«ì£«vVV∂«ì£r∆&óvVV∂«ì£G”∂6ˆÁ7B6˜VÁC◊&WVC””“vÊˆÊRsÛ§ÁV÷&W"ÜbÊvWBÇvˆ67W'&VÊ6W2ríì∂ñbá&WVB”“vÊˆÊRrbbÇ7FW5∑&WVE◊«¬ÁV÷&W"Êó4ñÁFVvW"Ü6˜VÁBó«∆6˜VÁC√'«∆6˜VÁC„ÇíóFá&˜rÊWrW'&˜"Çt6Üˆ˜6R"FÚÇ&V7W'&ñÊrFFW2‚rì∞¢6ˆÁ7B6W&ñW3÷6˜VÁC„ˆ7'óFÚÁ&ÊFˆ’UTîBÇì¶ÁV∆¬«&˜w3‘'&íÊg&ˆ“á∂∆VÊwFÉ¶6˜VÁG“¬ÖÚ∆íì”Á∂6ˆÁ7Bˆ67W'&VÊ6S÷ÊWrFFRÜFFRì∂ñbÜíñˆ67W'&VÊ6RÁ6WDFFRÜˆ67W'&VÊ6RÊvWDFFRÇí∂íß7FW5∑&WVE“ì∑&WGW&‚∂6ˆ÷◊VÊóGïˆñC¶6ñB«FóF∆R∆FW67&óFñˆ‚«7F'G5ˆC¶ˆ67W'&VÊ6RÁFÙï4ı7G&ñÊrÇí∆6FVv˜'í∆6˜fW%˜FÉßW∆ˆFVEFÇ«6W&ñW5ˆñCß6W&ñW2«6W&ñW5ˆ6˜VÁC¶6˜VÁB«6W&ñW5˜˜6óFñˆ„¶í≥«&WVEˆg&WVVÊ7ìß&WVG”∑“ì∞¢6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÊñÁ6W'Bá&˜w2ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑V&∆ó6ÜVC◊G'VS∞¢ñbÜ7W'&VÁBÇíó∑&W6WDWfVÁDVFóF˜"Çì∂÷ˆÁFÉ÷÷ˆÁFÑˆbÜFFRì∑6V∆V7FVDFì÷FFRÊvWDFFRÇì∂fñ«FW#“wW6ˆ÷ñÊrs∑6V∆V7F˜"Áf«VS÷fñ«FW#∂6FVv˜'îfñ«FW"Áf«VS“rs∂vóB∆ˆBÇì∑Fˆ7BÜ6˜VÁC„ˆ6˜VÁB≤r&V7W'&ñÊrWfVÁG27&VFVB‚s¢tWfVÁB7&VFVB‚rì∑–¢÷6F6ÇÜRó∂ñbáW∆ˆFVEFÇbbV&∆ó6ÜVBñvóB6"Á7F˜&vRÊg&ˆ“ÇvWfVÁB÷6˜fW'2ríÁ&V÷˜fRÖ∑W∆ˆFVEFÖ“íÊ6F6ÇÇÇì”Á∑“ì∂ñbÜ7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜRíì∑÷fñÊ∆«ó∂"ÊFó6&∆VC÷f«6S∑–¢“ì∞¢6ˆÁ7BVÊFñÊs÷ÊWr6WBÇì∞¢∆ó7BÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆7ñÊ2S”Á∞¢6ˆÁ7BVFóC÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷VFóB÷WfVÁE“rì∂ñbÜVFóBbf7W'&VÁBÇíó∂VFóDWfVÁBÜWfVÁG2ÊfñÊBÜWfVÁC”ÊWfVÁBÊñC””÷VFóBÊFF6WBÊVFóDWfVÁBíì∑&WGW&„∑–¢6ˆÁ7B#÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷6Ê6V¬÷WfVÁE“≈∂FF◊'7g“rì∂ñbÇ'«∆"ÊFó6&∆VG«¬7W'&VÁBÇíó&WGW&„∞¢6ˆÁ7BñC÷"ÊFF6WBÊ6Ê6VƒWfVÁG«∆"ÊFF6WBÁ'7g∂ñbáVÊFñÊrÊÜ2ÜñBíó&WGW&„∑VÊFñÊrÊFBÜñBì∂"ÊFó6&∆VC◊G'VS∞¢G'ó∞¢ñbÜ"ÊFF6WBÊ6Ê6VƒWfVÁBó∂ñbÇvóBvó&VDFñ∆ˆrÇt6Ê6V¬FÜó2ˆ67W'&VÊ6RÊBÊ˜Fñgí÷V÷&W'2vÜÚ%5e(	ñCÚró«¬7W'&VÁBÇíó&WGW&„∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁG2ríÁWFFRá∂6Ê6V∆∆VEˆC¶ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇó“íÊWÇv6ˆ÷◊VÊóGïˆñBr∆6ñBíÊWÇvñBr∆ñBíÁ6V∆V7BÇvñBrì∂ñbÜW'&˜'«¬FFÚÊ∆VÊwFÇóFá&˜rW'&˜'«∆ÊWrW'&˜"ÇtWfVÁBv2Ê˜B6Ê6V∆∆VB‚rì∂ñbÜ7W'&VÁBÇíó∂ñbÜVFóFñÊs””÷ñBó&W6WDWfVÁDVFóF˜"Çì∑Fˆ7BÇtWfVÁB6Ê6V∆∆VB‚%5e÷V÷&W'2Ê˜FñfñVB‚rì∑◊–¢V«6R∂6ˆÁ7B6Üˆñ6S÷"ÊFF6WBÁ'7g6Üˆñ6R«&ñ˜#÷GFVÊFñÊrÊvWBÜñBì∂ñbÜ6Üˆñ6S””◊&ñ˜"ó&WGW&„∂6ˆÁ7B&6S◊6"Êg&ˆ“Çv6ˆ÷◊VÊóGïˆWfVÁE˜'7g2rì∂6ˆÁ7B&W7V«C÷6Üˆñ6S””“wvóFÜG&rsˆvóB&6RÊFV∆WFRÇíÊWÇvWfVÁEˆñBr∆ñBíÊWÇwW6W%ˆñBr«VñBíÁ6V∆V7BÇvWfVÁEˆñBrìß&ñ˜#ˆvóB&6RÁWFFRá∑7FGW3¶6Üˆñ6W“íÊWÇvWfVÁEˆñBr∆ñBíÊWÇwW6W%ˆñBr«VñBíÁ6V∆V7BÇvWfVÁEˆñBrì¶vóB&6RÊñÁ6W'Bá∂WfVÁEˆñC¶ñB«W6W%ˆñCßVñB«7FGW3¶6Üˆñ6W“íÁ6V∆V7BÇvWfVÁEˆñBrì∂ñbá&W7V«BÊW'&˜"óFá&˜r&W7V«BÊW'&˜#∂ñbÇ&W7V«BÊFFÚÊ∆VÊwFÇóFá&˜rÊWrW'&˜"Çu%5ev2Ê˜BWFFVB‚rì∂ñbÜ7W'&VÁBÇíóFˆ7BÜ6Üˆñ6S””“wvóFÜG&rsÚu%5evóFÜG&v‚‚s¶6Üˆñ6S””“vvˆñÊrsÚtvˆñÊr6ˆÊfó&÷VB‚&V÷ñÊFW"R÷ñÁWFW2&Vf˜&RFÜRWfVÁB‚s¢t÷&∂VBñÁFW&W7FVB‚ÊÚ&V÷ñÊFW"vñ∆¬&R6VÁB‚rì∑–¢ñbÜ7W'&VÁBÇíñvóB∆ˆBÇì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ7W'&VÁBÇíóFˆ7BÜW'&˜%FWáBÜW'&˜"íì∑÷fñÊ∆«ó∑VÊFñÊrÊFV∆WFRÜñBì∂"ÊFó6&∆VC÷f«6S∑–¢“ì∞¢6∆VÊF"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆S”Á∂ñbÇ7W'&VÁBÇíó&WGW&„∂6ˆÁ7BFì÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷WfVÁB÷Fï“rí∆Êc÷RÁF&vWBÊ6∆˜6W7BÇu∂FF÷÷ˆÁFÖ“rì∂ñbÜFíó∂6ˆÁ7BC‘ÁV÷&W"ÜFíÊFF6WBÊWfVÁDFíì∑6V∆V7FVDFì◊6V∆V7FVDFì””÷CˆÁV∆√¶C∑&VÊFW$6∆VÊF"Çì∑&VÊFW$∆ó7BÇì∑&WGW&„∑÷ñbÜÊbó∂÷ˆÁFÉ÷ÊWrFFRÜ÷ˆÁFÇÊvWDgV∆≈ñV"Çí∆÷ˆÁFÇÊvWD÷ˆÁFÇÇí¥ÁV÷&W"ÜÊbÊFF6WBÊ÷ˆÁFÇí√ì∑6V∆V7FVDFì÷ÁV∆√∑fˆñB∆ˆBÇì∑&WGW&„∑÷ñbÜRÁF&vWBÊ6∆˜6W7BÇu∂FF÷WfVÁB◊FˆFï“ríó∂6ˆÁ7BFˆFì÷ÊWrFFRÇì∂÷ˆÁFÉ÷÷ˆÁFÑˆbáFˆFíì∑6V∆V7FVDFì◊FˆFíÊvWDFFRÇì∑fˆñB∆ˆBÇì∑◊“ì∞¢6V∆V7F˜"ÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr¬Çì”Á∂fñ«FW#◊6V∆V7F˜"Áf«VS∑&VÊFW$∆ó7BÇì∑“ì∂6FVv˜'îfñ«FW"ÊFDWfVÁD∆ó7FVÊW"Çv6ÜÊvRr«&VÊFW$∆ó7Bì∞¢6∆V"ÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r¬Çì”Á∑6V∆V7FVDFì÷ÁV∆√∑&VÊFW$6∆VÊF"Çì∑&VÊFW$∆ó7BÇì∑“ì∞¢vóB∆ˆBÇì∞ß–†ß∂6ˆÁ7B7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇ'7Gñ∆R"ì∑7Gñ∆RÁFWáD6ˆÁFVÁC“%∆‚Áñˆ∂í÷ñÁfóFR◊7vóF6á∂Fó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂ßW7Fñgí÷6ˆÁFVÁCß76R÷&WGvVV„∂v£áÉ∑˜6óFñˆ„ß&V∆FófS∑FFñÊs£ÇGÉ∂fˆÁB◊6ó¶S£GÉ∂fˆÁB◊vVñváC£s∂7W'6˜#ßˆñÁFW#∂f∆WÇ◊w&ßw&“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWG∑˜6óFñˆ„¶'6ˆ«WFS∂˜6óGì£∑vñGFÉ£É∂ÜVñváC£á“Áñˆ∂í÷ñÁfóFR◊G&6∑∂Fó7∆ì¶&∆ˆ6≥∑˜6óFñˆ„ß&V∆FófS∂f∆WÉ¶ÊˆÊS∑vñGFÉ£SgÉ∂ÜVñváC£3'É∂&˜&FW"◊&FóW3£#É∂&6∂w&˜VÊC¢3∂&˜&FW#£Ç6ˆ∆ñB6Ffc#C∑G&Á6óFñˆ„¶&6∂w&˜VÊB„'7“Áñˆ∂í÷ñÁfóFR◊G&6≥¶gFW'∂6ˆÁFVÁC•¬%¬#∑˜6óFñˆ„¶'6ˆ«WFS∑F˜£GÉ∂∆VgC£GÉ∑vñGFÉ£#'É∂ÜVñváC£#'É∂&6∂w&˜VÊCßvÜóFS∂&˜&FW"◊&FóW3£SS∑G&Á6óFñˆ„ßG&Á6f˜&“„'7“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶6ÜV6∂VB≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂&6∂w&˜VÊC¢3CssÉ“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶6ÜV6∂VB≤Áñˆ∂í÷ñÁfóFR◊G&6≥¶gFW'∑G&Á6f˜&”ßG&Á6∆FUÇÉ#GÇó“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶fˆ7W2◊fó6ñ&∆R≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂˜WF∆ñÊS£'Ç6ˆ∆ñBvÜóFS∂˜WF∆ñÊR÷ˆfg6WC£7á“Áñˆ∂í÷ñÁfóFR◊7vóF6ÇñÁWC¶Fó6&∆VB≤Áñˆ∂í÷ñÁfóFR◊G&6∑∂˜6óGì¢„SW’∆‚#∂Fˆ7V÷VÁBÊÜVBÊVÊBá7Gñ∆Rì∑–†¶7ñÊ2gVÊ7Fñˆ‚˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bó∂6ˆÁ7BñC÷6&BÊFF6WBÊ˜V‰˜vÊVEñˆ∂ì∂ÊbÇ'WG2"«∑6Ê7GV'ïfñWs¢&˜vÊVB'“ì∑G'ó∂vóB∆ˆEWE&Fó6RÇì∂ñbá7FFRÁvR”“'WG2'««7FFRÁñˆ∂ï6Ê7GV'ïfñWr”“&˜vÊVB"ó&WGW&„∑&VÊFW%WE&Fó6RÇì∑&WVW7DÊñ÷Fñˆ‰g&÷RÇÇì”ÊFˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF÷˜vÊVB◊ñˆ∂ì“"r¥552ÊW66RÜñBí≤r%“rìÚÁ67&ˆ∆ƒñÁFıfñWrá∂&∆ˆ6≥¢&6VÁFW""∆&VÜfñ˜#¢'6÷ˆ˜FÇ'“íì∑÷6F6ÇÜRó∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊–¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Ç&6∆ñ6≤"∆S”Á∂6ˆÁ7B6&C÷RÁF&vWBÊ6∆˜6W7CÚ‚Ç%∂FF÷˜V‚÷˜vÊVB◊ñˆ∂ï“"ì∂ñbÜ6&Bñ˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bì∑“ì∂Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Ç&∂WñF˜v‚"∆S”Á∂6ˆÁ7B6&C÷RÁF&vWBÊ6∆˜6W7CÚ‚Ç%∂FF÷˜V‚÷˜vÊVB◊ñˆ∂ï“"ì∂ñbÜ6&BbbÜRÊ∂Wì””“$VÁFW"'«∆RÊ∂Wì””“""íó∂RÁ&WfVÁDFVfV«BÇì∂˜V‰&ˆÊFVD˜vÊVEñˆ∂íÜ6&Bì∑◊“ì∞†¢ÚÚ6Ü˜rˆÊ«í6W'fW"÷6ˆÊfó&÷VBí&ˆ6W76ñÊrñ‚FÜR7W'&VÁF«í˜V‚6ˆÁfW'6Fñˆ‚‡¶∆WBvó&VEGóñÊt'W7ì÷f«6S∞¶7ñÊ2gVÊ7Fñˆ‚&Vg&W6Övó&VD&˜EGóñÊrÇó∞¢6ˆÁ7BV√÷Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇwvó&VD&˜EGóñÊrrí«FñC◊7FFRÊ7FófUFá&VB«VñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇV««¬FñG«¬VñG««vó&VEGóñÊt'W7ó«∆Fˆ7V÷VÁBÊÜñFFV‚ó&WGW&„∞¢vó&VEGóñÊt'W7ì◊G'VS∞¢G'ó∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çwvó&VEˆ&˜E˜GóñÊu˜7FGW2r«∑˜Fá&VEˆñCßFñG“ì∞¢ñbÇV¬Êó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊FñG««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∞¢V¬ÊÜñFFV„“W'&˜'««GóVˆbFF”“w7G&ñÊrw«¬FF∞¢V¬ÁVW'ï6V∆V7F˜"Çu∂FF◊GóñÊr÷Ê÷U“ríÁFWáD6ˆÁFVÁC÷V¬ÊÜñFFV„Úrs¶FF≤ró2GóñÊ~(
bs∞¢÷6F6á∂ñbÜV¬Êó46ˆÊÊV7FVBñV¬ÊÜñFFV„◊G'VS∑÷fñÊ∆«ó∑vó&VEGóñÊt'W7ì÷f«6S∑–ß–ßvñÊF˜rÁ6WDñÁFW'f¬ÇÇì”ÁfˆñB&Vg&W6Övó&VD&˜EGóñÊrÇí√Sì∞¶6ˆÁ7Bvó&VEGóñÊu7Gñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7Gñ∆Rrì∞ßvó&VEGóñÊu7Gñ∆RÁFWáD6ˆÁFVÁC“t∂Wñg&÷W2vó&VEGóñÊuV«6W≥R√W∂˜6óGì¢„3W”SW∂˜6óGì£◊“Ávó&VB◊GóñÊr÷F˜G7∂Fó7∆ì¶ñÊ∆ñÊR÷&∆ˆ6≥∂Êñ÷Fñˆ„ßvó&VEGóñÊuV«6R2ñÊfñÊóFS∂∆WGFW"◊76ñÊs£'á“÷VFñá&VfW'2◊&VGV6VB÷÷˜Fñˆ„ß&VGV6Ró≤Ávó&VB◊GóñÊr÷F˜G7∂Êñ÷Fñˆ„¶ÊˆÊW◊“s∞¶Fˆ7V÷VÁBÊÜVBÊVÊBávó&VEGóñÊu7Gñ∆Rì∞†¶∆WBvó&VD6∆ƒ'W7ì÷f«6R«vó&VD6∆ƒFñ∆ˆs÷ÁV∆¬«vó&VD6∆≈7F'FñÊs÷f«6S∞¶∆WBvó&VE&ñÊwFˆÊT6ˆÁFWáC÷ÁV∆¬«vó&VE&ñÊwFˆÊUFñ÷W#÷ÁV∆√∞¶gVÊ7Fñˆ‚VÊ∆ˆ6µvó&VE&ñÊwFˆÊRÇó∞¢ñbÇvó&VDVFñÙVÊ&∆VBÇíó&WGW&„∞¢G'ó∂6ˆÁ7BVFñÛ◊vñÊF˜r‰VFñÙ6ˆÁFWáG««vñÊF˜rÁvV&∂óDVFñÙ6ˆÁFWáC∂ñbÇVFñÚó&WGW&„∞¢vó&VE&ñÊwFˆÊT6ˆÁFWáCÛÛ÷ÊWrVFñÚÇì∂ñbávó&VE&ñÊwFˆÊT6ˆÁFWáBÁ7FFS””“w7W7VÊFVBrófˆñBvó&VE&ñÊwFˆÊT6ˆÁFWáBÁ&W7V÷RÇíÊ6F6ÇÇÇì”Á∑“ì∑÷6F6á∑–ß–¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&F˜v‚r«VÊ∆ˆ6µvó&VE&ñÊwFˆÊR«∑76ófSßG'VW“ì∞¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv∂WñF˜v‚r«VÊ∆ˆ6µvó&VE&ñÊwFˆÊR«∑76ófSßG'VW“ì∞¶gVÊ7Fñˆ‚7F˜vó&VE&ñÊwFˆÊRÇó∂6∆V$ñÁFW'f¬ávó&VE&ñÊwFˆÊUFñ÷W"ì∑vó&VE&ñÊwFˆÊUFñ÷W#÷ÁV∆√∑–¶gVÊ7Fñˆ‚7F'Evó&VE&ñÊwFˆÊRÇó∞¢7F˜vó&VE&ñÊwFˆÊRÇì∞¢gVÊ7Fñˆ‚&ñÊrÇó∞¢6ˆÁ7B7GÉ◊vó&VE&ñÊwFˆÊT6ˆÁFWáC∂ñbÇvó&VDVFñÙVÊ&∆VBÇó«∆7GÉÚÁ7FFR”“w'VÊÊñÊrró&WGW&„∞¢G'ó∂f˜"Ü6ˆÁ7B∂FV∆í∆á•“ˆbµ≥√CC“≈≤„#2√SSE’“ó∞¢6ˆÁ7B˜63÷7GÇÊ7&VFT˜66ñ∆∆F˜"Çí∆vñ„÷7GÇÊ7&VFTvñ‚Çí∆C÷7GÇÊ7W'&VÁEFñ÷R∂FV∆ì∞¢˜62ÁGóS“w6ñÊRs∂˜62Êg&WVVÊ7íÁf«VS÷á£∂vñ‚Êvñ‚Á6WEf«VTEFñ÷RÉ∆Bì∂vñ‚Êvñ‚Ê∆ñÊV%&◊Fıf«VTEFñ÷RÇ„Ç∆B≤„#Rì∂vñ‚Êvñ‚Ê∆ñÊV%&◊Fıf«VTEFñ÷RÉ∆B≤„"ì∂˜62Ê6ˆÊÊV7BÜvñ‚ì∂vñ‚Ê6ˆÊÊV7BÜ7GÇÊFW7FñÊFñˆ‚ì∂˜62Á7F'BÜBì∂˜62Á7F˜ÜB≤„#ì∞¢◊÷6F6á∑–¢–¢&ñÊrÇì∑vó&VE&ñÊwFˆÊUFñ÷W#◊6WDñÁFW'f¬á&ñÊr√##ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚vó&VD6ÜV6¥Fó&V7D6∆ƒ÷V÷&W'6ÜóáFá&VB«VñBó∞¢6ˆÁ7BVW#◊Fá&VBÊFó&V7EVW#∞¢6ˆÁ7B7W'&VÁC“Çì”Á7FFRÁW6W#ÚÊñC””◊VñBbg7FFRÊ7FófUFá&VC””◊Fá&VBÊñC∞¢ñbÇ7W'&VÁBÇó«¬VW#ÚÊñBó&WGW&‚f«6S∞¢ñbáFá&VBÊ∂ñÊB”“vF“w««Fá&VBÊFó&V7Eˆ&6ÜófVBó∑Fˆ7BÇt˜V‚‚7FófR&ófFR6ÜBFÚ÷∂RFó&V7B6∆¬‚rì∑&WGW&‚f«6S∑–¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“ÇwFá&VEˆ÷V÷&W'2ríÁ6V∆V7BÇwW6W%ˆñBríÊWÇwFá&VEˆñBr«Fá&VBÊñBíÊó2ÇvÜñFFVÂˆBr∆ÁV∆¬ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢ñbÇ7W'&VÁBÇíó&WGW&‚f«6S∞¢6ˆÁ7B÷V÷&W'3÷ÊWr6WBÇÜFF«≈µ“íÊ÷Ü””Ê“ÁW6W%ˆñBíì∞¢ñbÜ÷V÷&W'2Á6ó¶S”””"bf÷V÷&W'2ÊÜ2áVñBíbf÷V÷&W'2ÊÜ2áVW"ÊñBíó&WGW&‚G'VS∞¢ñbÇ÷V÷&W'2ÊÜ2áVñBíó∑Fˆ7BÇu&V¶ˆñ‚FÜó26ÜB&Vf˜&R÷∂ñÊr6∆¬‚rì∑&WGW&‚f«6S∑–¢ñbÇ÷V÷&W'2ÊÜ2áVW"ÊñBíó∞¢6ˆÁ7BFñ∆ˆs÷˜VÂ&ˆfñ∆U&W˜'DFñ∆ˆrÇu&ófFR6ÜBñÊ7FófRr¬s«FF÷6∆¬◊&V¶ˆñ‚÷÷W76vS„¬˜„∆Fób6∆73“&6&B÷7FñˆÁ2#„∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“'&ñ÷'í"FF÷6∆¬◊&V¶ˆñ‚÷ñÁfóFS‰ñÁfóFRFÚ&V¶ˆñ„¬ˆ'WGFˆ„„¬ˆFóc„«&ˆ∆S“'7FGW2#„¬˜‚rì∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6∆¬◊&V¶ˆñ‚÷÷W76vU“ríÁFWáD6ˆÁFVÁC“áVW"ÁW6W&Ê÷W«¬uFÜó2÷V÷&W"rí≤ró2Ê˜B7FófRñ‚FÜó2&ófFR6ˆÁfW'6Fñˆ‚‚˜FÜW"6Ü&VBw&˜W6ÜG2&R6W&FR‚6VÊB&V¶ˆñ‚&WVW7BFÚ&W7F˜&R&ófFR6∆«2‚s∞¢6ˆÁ7BñÁfóFS÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷6∆¬◊&V¶ˆñ‚÷ñÁfóFU“rí«7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rì∞¢ñÁfóFRÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢ñbÇ7W'&VÁBÇó«∆ñÁfóFRÊFó6&∆VG«¬Fñ∆ˆrÊ˜V‚ó&WGW&„∂ñÁfóFRÊFó6&∆VC◊G'VS∞¢G'ó∂6ˆÁ7B&W7V«C÷vóBíÇr˜Fá&VG2Úr∂VÊ6ˆFUU$î6ˆ◊ˆÊVÁBáFá&VBÊñBí≤rˆñÁfóFRr¬uı5Br«∑W6W%ˆñCßVW"ÊñG“ì∞¢ñbÜFñ∆ˆrÊ˜V‚ó∑7FGW2ÁFWáD6ˆÁFVÁC◊&W7V«BÁVÊFñÊsÚt6ÜB&WVW7Bó2«&VGíVÊFñÊr‚s¢tñÁfóFFñˆ‚6VÁB‚ñ˜R6‚6∆¬gFW"FÜWí66WB‚s∂ñÁfóFRÁFWáD6ˆÁFVÁC“tñÁfóFFñˆ‚VÊFñÊrs∑–¢÷6F6ÇÜRó∂ñbÜFñ∆ˆrÊ˜V‚ó∑7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜRì∂ñÁfóFRÊFó6&∆VC÷f«6S∑◊–¢”∞¢&WGW&‚f«6S∞¢–¢Fˆ7BÇtFó&V7B6∆«2&WVó&R‚7FófRGvÚ÷÷V÷&W"&ófFR6ÜB‚rì∑&WGW&‚f«6S∞ß–¶gVÊ7Fñˆ‚vó&VDFó&V7D6∆ƒW'&˜"ÜW'&˜"ó∞¢&WGW&‚W'&˜#ÚÊ6ˆFS””“sC#SsÚt6∆¬VÊfñ∆&∆R‚&˜FÇ÷V÷&W'2◊W7B&R7FófRñ‚FÜR6ÜBÊB∆∆˜vVBFÚ6ˆÁF7BV6Ç˜FÜW"‚s¶W'&˜%FWáBÜW'&˜"ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚˜VÂvó&VE67&VVÂ6Ü&ñÊráFá&VB∆6ˆÁG&ˆ¬ó∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVG««7FFRÊ7FófUFá&VB”◊Fá&VBÊñG«¬7FFRÁW6W#ÚÊñBó&WGW&„∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWDFó7∆î÷VFñó∑Fˆ7BÇuFÜó2FWfñ6R˜"'&˜w6W"6ÊÊ˜B'&ˆF67BóG267&VV‚‚67&VV‚6Ü&ñÊr&WVó&W2'&˜w6W"vóFÇ67&VV‚6GW&R7W˜'B‚rì∑&WGW&„∑–¢ñbÖ≤vw&˜Wr¬v6ˆ÷◊VÊóGíu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBíbbFá&VBÊFó&V7EVW#ÚÊñBó∂˜VÂvó&VDw&˜W÷VFñáFá&VBÊñB«∑&VfW%67&VV„ßG'VW“ì∑&WGW&„∑–¢ñbÇFá&VBÊFó&V7EVW#ÚÊñG««Fá&VBÊFó&V7EVW"Êó5˜FW7Eˆ&˜Bó∑Fˆ7BÇu67&VV‚6Ü&ñÊró2fñ∆&∆RvóFÇ˜FÜW"÷V÷&W'2ñ‚∆ófR6ÜB‚rì∑&WGW&„∑–¢ñbávó&VD6∆≈7F'FñÊw««vó&VD6∆ƒFñ∆ˆsÚÊ˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’’∂˜VÂ“ríó∑Fˆ7BÇuñ˜R«&VGíÜfR‚7FófR6∆¬˜"∆ófR&ˆˆ“‚rì∑&WGW&„∑–¢6ˆÁ7BVñC◊7FFRÁW6W"ÊñC∑vó&VD6∆≈7F'FñÊs◊G'VS∂6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VS∞¢G'ó∂ñbÇvóBvó&VD6ÜV6¥Fó&V7D6∆ƒ÷V÷&W'6ÜóáFá&VB«VñBíó&WGW&„∂6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VBÊñB∆6∆∆W%ˆñCßVñB∆6∆∆VUˆñCßFá&VBÊFó&V7EVW"ÊñB∆÷ˆFS¢w67&VV‚w“íÁ6V∆V7BÇíÁ6ñÊv∆RÇì∂ñbÜW'&˜"óFá&˜rW'&˜#∂ñbá7FFRÁW6W#ÚÊñC””◊VñBó6Ü˜uvó&VD6∆ƒFñ∆ˆrÜFF«VñBì∑÷6F6ÇÜRó∑Fˆ7Bávó&VDFó&V7D6∆ƒW'&˜"ÜRíì∑÷fñÊ∆«ó∑vó&VD6∆≈7F'FñÊs÷f«6S∂6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6S∑–ß–¶gVÊ7Fñˆ‚÷˜VÁEvó&VD6∆ƒ'WGFˆÁ2áFá&VBó∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVG«¬Fá&VBÊFó&V7EVW#ÚÊñG««Fá&VBÊFó&V7EVW"Êó5˜FW7Eˆ&˜Bó&WGW&„∞¢6ˆÁ7B7FñˆÁ3◊vó&VD6ÜD÷VFñ÷VÁRÇì∂ñbÇ7FñˆÁ2ó&WGW&„∞¢6ˆÁ7B6∆ƒ'WGFˆÁ3÷ÊWr÷Çì∞¢f˜"Ü6ˆÁ7B÷ˆFRˆb≤wfˆñ6Rr¬wfñFVÚu“ó∞¢6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÁFWáD6ˆÁFVÁC÷÷ˆFS””“wfñFVÚsÚ~)j2fñFVÚ6∆¬s¢~)à‚fˆñ6R6∆¬s∂6∆ƒ'WGFˆÁ2Á6WBÜ÷ˆFR∆"ì∞¢"ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∂ñbávó&VD6∆≈7F'FñÊw««vó&VD6∆ƒFñ∆ˆsÚÊ˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’’∂˜VÂ“ríó∑Fˆ7BÇuñ˜R«&VGíÜfR‚7FófR6∆¬˜"∆ófR&ˆˆ“‚rì∑&WGW&„∑◊vó&VD6∆≈7F'FñÊs◊G'VS∂"ÊFó6&∆VC◊G'VS∑G'ó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∂ñbÇVñG««7FFRÊ7FófUFá&VB”◊Fá&VBÊñBó&WGW&„∞¢ñbÇvóBvó&VD6ÜV6¥Fó&V7D6∆ƒ÷V÷&W'6ÜóáFá&VB«VñBíó&WGW&„∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÊñÁ6W'Bá∑Fá&VEˆñCßFá&VBÊñB∆6∆∆W%ˆñCßVñB∆6∆∆VUˆñCßFá&VBÊFó&V7EVW"ÊñB∆÷ˆFW“íÁ6V∆V7BÇíÁ6ñÊv∆RÇì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∂ñbá7FFRÁW6W#ÚÊñC””◊VñBó6Ü˜uvó&VD6∆ƒFñ∆ˆrÜFF«VñBì∞¢÷6F6ÇÜRó∑Fˆ7Bávó&VDFó&V7D6∆ƒW'&˜"ÜRíì∑÷fñÊ∆«ó∑vó&VD6∆≈7F'FñÊs÷f«6S∂"ÊFó6&∆VC÷f«6S∑◊”∞¢7FñˆÁ2ÊñÁ6W'D&Vf˜&RÜ"∆7FñˆÁ2ÁVW'ï6V∆V7F˜"Çu∂FF◊vF6Ç÷˜VÂ“¬6∆VfT6ÜD'F‚ríì∞¢–¢6ˆÁ7BÜó7F˜'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFWFñ«2rì∂Üó7F˜'íÊ6∆74Ê÷S“v6&Bs∂Üó7F˜'íÁ7Gñ∆RÊ775FWáC“v÷&vñ„£GÇ∑FFñÊs£gÇÉ∂÷Ç÷ÜVñváC£3GfÉ∂˜fW&f∆˜s¶WFÛ∂f∆WÉ¶ÊˆÊRs∞¢6ˆÁ7B7V÷÷'ì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7V÷÷'írì∑7V÷÷'íÁFWáD6ˆÁFVÁC“t6∆¬Üó7F˜'ís∂Üó7F˜'íÊVÊBá7V÷÷'íì∞¢6ˆÁ7B∆ó7C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂Üó7F˜'íÊVÊBÜ∆ó7Bì∞¢Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇrÊ6ÜB◊vñÊF˜rÊ6ÜB◊vñÊF˜r÷ÜVFW"rìÚÊgFW"ÜÜó7F˜'íì∞¢∆WB&WVW7C”∞¢7ñÊ2gVÊ7Fñˆ‚&Vg&W6ÇÇó∞¢6ˆÁ7B6W“≤∑&WVW7B«VñC◊7FFRÁW6W#ÚÊñC∂ñbÇVñG«¬Üó7F˜'íÊ˜V‚ó&WGW&„∞¢∆ó7BÁFWáD6ˆÁFVÁC“t∆ˆFñÊr6∆¬Üó7F˜'û(
bs∞¢G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁ6V∆V7BÇvñB∆6∆∆W%ˆñB∆6∆∆VUˆñB∆÷ˆFR«7FGW2∆7&VFVEˆB∆Wáó&W5ˆBríÊWÇwFá&VEˆñBr«Fá&VBÊñBíÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉ#ì∞¢ñbá6W”◊&WVW7G«¬Üó7F˜'íÊó46ˆÊÊV7FVG««7FFRÊ7FófUFá&VB”◊Fá&VBÊñG««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∞¢∆ó7BÁ&W∆6T6Üñ∆G&V‚Çì∂ñbÜW'&˜"óFá&˜rW'&˜#∂ñbÇFFÚÊ∆VÊwFÇó∂∆ó7BÁFWáD6ˆÁFVÁC“tÊÚ6∆«2ñWB‚s∑&WGW&„∑–¢f˜"Ü6ˆÁ7B6∆¬ˆbFFó∞¢6ˆÁ7BñÊ6ˆ÷ñÊs÷6∆¬Ê6∆∆VUˆñC””◊VñB∆Wáó&VC÷6∆¬Á7FGW3””“w&ñÊvñÊrrbdFFRÁ'6RÜ6∆¬ÊWáó&W5ˆBì√‘FFRÊÊ˜rÇì∞¢6ˆÁ7B∆&V√÷Wáó&VCÚÜñÊ6ˆ÷ñÊsÚt÷ó76VB6∆¬s¢tÊÚÁ7vW"rì¶6∆¬Á7FGW3””“vFV6∆ñÊVBsÚtFV6∆ñÊVB6∆¬s¶6∆¬Á7FGW3””“vVÊFVBsÚt6∆¬VÊFVBs¶6∆¬Á7FGW3””“v66WFVBsÚt66WFVB6∆¬s¢u&ñÊvñÊrs∞¢6ˆÁ7B&˜s÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑&˜rÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£áÇ∂&˜&FW"÷&˜GFˆ”£Ç6ˆ∆ñB3332s∞¢6ˆÁ7BFWFñ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂FWFñ¬Á7Gñ∆RÊ775FWáC“vf∆WÉ£∂÷ñ‚◊vñGFÉ£s∞¢6ˆÁ7BÊ÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∂Ê÷RÁFWáD6ˆÁFVÁC“ÜñÊ6ˆ÷ñÊsÚ~(iís¢~(irrí∂∆&V¬≤r+rr≤Ü6∆¬Ê÷ˆFS””“w67&VV‚sÚu67&VV‚6Ü&ñÊrs¶6∆¬Ê÷ˆFS””“wfñFVÚsÚufñFVÚs¢ufˆñ6Rrì∂ñbÜWáó&VBbfñÊ6ˆ÷ñÊrñÊ÷RÁ7Gñ∆RÊ6ˆ∆˜#“r6fccsís∞¢6ˆÁ7BFñ÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∑Fñ÷RÊ6∆74Ê÷S“v÷WFs∑Fñ÷RÁFWáD6ˆÁFVÁC÷ÊWrFFRÜ6∆¬Ê7&VFVEˆBíÁFÙ∆ˆ6∆U7G&ñÊrÇì∂FWFñ¬ÊVÊBÜÊ÷R«Fñ÷Rì∑&˜rÊVÊBÜFWFñ¬ì∞¢ñbÜWáó&VG«≈≤vVÊFVBr¬vFV6∆ñÊVBu“ÊñÊ6«VFW2Ü6∆¬Á7FGW2íó∞¢6ˆÁ7B6∆∆&6≥÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂6∆∆&6≤ÁGóS“v'WGFˆ‚s∂6∆∆&6≤Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂6∆∆&6≤ÁFWáD6ˆÁFVÁC÷6∆¬Ê÷ˆFS””“w67&VV‚sÚu6Ü&R67&VV‚s¢t6∆¬&6≤s∂6∆∆&6≤ÊˆÊ6∆ñ6≥“Çì”Ê6∆¬Ê÷ˆFS””“w67&VV‚s˜fˆñB˜VÂvó&VE67&VVÂ6Ü&ñÊráFá&VB∆6∆∆&6≤ì¶6∆ƒ'WGFˆÁ2ÊvWBÜ6∆¬Ê÷ˆFRìÚÊ6∆ñ6≤Çì∑&˜rÊVÊBÜ6∆∆&6≤ì∞¢–¢∆ó7BÊVÊBá&˜rì∞¢–¢÷6F6á∂ñbÜÜó7F˜'íÊó46ˆÊÊV7FVBbg6W””◊&WVW7Bñ∆ó7BÁFWáD6ˆÁFVÁC“t6∆¬Üó7F˜'íVÊfñ∆&∆R‚s∑–¢–¢Üó7F˜'íÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”Á∂ñbÜÜó7F˜'íÊ˜V‚ófˆñB&Vg&W6ÇÇì∑“ì∞¢Üó7F˜'íÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷6∆¬÷Üó7F˜'í◊&Vg&W6Çr¬Çì”Á∂ñbÜÜó7F˜'íÊ˜V‚ófˆñB&Vg&W6ÇÇì∑“ì∂Üó7F˜'íÊFF6WBÁvó&VD6∆ƒÜó7F˜'ì“rs∞¢6ˆÁ7BÜó7F˜'î'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂Üó7F˜'î'WGFˆ‚ÁGóS“v'WGFˆ‚s∂Üó7F˜'î'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂Üó7F˜'î'WGFˆ‚ÁFWáD6ˆÁFVÁC“t6∆¬Üó7F˜'ís∂Üó7F˜'î'WGFˆ‚ÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“v6∆¬÷Üó7F˜'ís∂Üó7F˜'î'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr¬vf«6Rrì∂Üó7F˜'î'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂Üó7F˜'íÊ˜V„“Üó7F˜'íÊ˜V„∂ñbÜÜó7F˜'íÊ˜V‚ó7V÷÷'íÊfˆ7W2á∑&WfVÁE67&ˆ∆√ßG'VW“ì∑”∂Üó7F˜'íÊFDWfVÁD∆ó7FVÊW"ÇwFˆvv∆Rr¬Çì”ÊÜó7F˜'î'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ÷WáÊFVBr≈7G&ñÊrÜÜó7F˜'íÊ˜V‚ííì∂7FñˆÁ2ÊVÊBÜÜó7F˜'î'WGFˆ‚ì∞ß–¶gVÊ7Fñˆ‚6Ü˜uvó&VD6∆ƒFñ∆ˆrÜ6∆¬«VñBó∞¢ñbÇ≤wfˆñ6Rr¬wfñFVÚr¬w67&VV‚u“ÊñÊ6«VFW2Ü6∆¬Ê÷ˆFRíó&WGW&„∞¢6ˆÁ7B67&VV‰ˆÊ«ì÷6∆¬Ê÷ˆFS””“w67&VV‚s∞¢ñbá7FFRÁW6W#ÚÊñB”◊VñG««vó&VD6∆ƒFñ∆ˆsÚÊ˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’’∂˜VÂ“ríó&WGW&„∞¢6ˆÁ7BC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∑vó&VD6∆ƒFñ∆ˆs÷C∂BÊ6∆74Ê÷S“v6&Bs∂BÁ7Gñ∆RÊ775FWáC“v÷Ç◊vñGFÉ£ìgs∑vñGFÉ£3cÉ∂&6∂w&˜VÊC¢3∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñBf"Ç“÷ÊVˆ‚◊ñÊ≤¬6fc3f#Rì∂&˜&FW"◊&FóW3£gÉ∑FFñÊs£#Çs∞¢6ˆÁ7BñÊ6ˆ÷ñÊs÷6∆¬Ê6∆∆VUˆñC””◊VñC∞¢BÊñÊÊW$ÖD‘√“s∆É"7Gñ∆S“'FWáB÷∆ñv„¶6VÁFW#∂6ˆ∆˜#¢6fc3f#R#„¬ˆÉ#„«6V7Fñˆ‚FF÷6∆¬÷fF"7Gñ∆S“&Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂÷&vñ„£'Ç#„¬˜6V7Fñˆ„„«7G&ˆÊrFF÷6∆¬÷Ê÷R7Gñ∆S“&Fó7∆ì¶&∆ˆ6≥∑FWáB÷∆ñv„¶6VÁFW#∂fˆÁB◊6ó¶S£„#W&V“#Âtï$TB÷V÷&W#¬˜7G&ˆÊs„«&ˆ∆S“'7FGW2"7Gñ∆S“'FWáB÷∆ñv„¶6VÁFW"#„¬˜„∆FóbFF÷6∆¬÷'WGFˆÁ27Gñ∆S“&Fó7∆ì¶f∆WÉ∂ßW7Fñgí÷6ˆÁFVÁC¶6VÁFW#∂v£É∂f∆WÇ◊w&ßw&#„¬ˆFóc‚s∞¢BÁVW'ï6V∆V7F˜"ÇvÉ"ríÁFWáD6ˆÁFVÁC◊67&VV‰ˆÊ«ìÚÜñÊ6ˆ÷ñÊsÚtñÊ6ˆ÷ñÊr67&VV‚6Ü&ñÊr&WVW7Bs¢t˜WFvˆñÊr67&VV‚6Ü&ñÊr&WVW7Brì¢ÜñÊ6ˆ÷ñÊsÚtñÊ6ˆ÷ñÊrs¢t˜WFvˆñÊrrí∂6∆¬Ê÷ˆFR≤r6∆¬s∞¢6ˆÁ7B7FGW3÷BÁVW'ï6V∆V7F˜"Çwrí∆'WGFˆÁ3÷BÁVW'ï6V∆V7F˜"Çu∂FF÷6∆¬÷'WGFˆÁ5“rì∞¢7FGW2ÁFWáD6ˆÁFVÁC◊67&VV‰ˆÊ«ìÚÜñÊ6ˆ÷ñÊsÚt÷V÷&W"vÁG2FÚ6Ü&RFÜVó"67&VV‚‚s¢uvóFñÊrf˜"fñWvW.(
brì¢ÜñÊ6ˆ÷ñÊsÚu&ñÊvñÊ~(
bs¢t6∆∆ñÊ~(
brì∞¢6ˆÁ7BVW#÷ñÊ6ˆ÷ñÊsˆ6∆¬Ê6∆∆W%ˆñC¶6∆¬Ê6∆∆VUˆñC∞¢6ˆÁ7BfF#÷BÁVW'ï6V∆V7F˜"Çu∂FF÷6∆¬÷fF%“rì∂fF"ÊñÊÊW$ÖD‘√◊&ˆfñ∆U˜'G&óD÷&∑WÜÁV∆¬∆ÁV∆¬¬rr«VW"ì∞¢∆WBFñ÷W"∆'W7ì÷f«6R∆÷VFñ÷ÁV∆¬∆÷ñÊì÷f«6R∆÷V÷&W$Ê÷S“utï$TB÷V÷&W"r∆6∆˜6VC÷f«6R∆Wáó&W3‘FFRÁ'6RÜ6∆¬ÊWáó&W5ˆBí«ˆ∆∆ñÊt6∆√÷f«6S∞¢6ˆÁ7B&#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∞¢&"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t7FófR6∆¬rì∂&"ÊÜñFFV„◊G'VS∞¢&"Á7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶fóÜVC∂ñÁ6WB÷ñÊ∆ñÊS£áÉ∂&˜GFˆ”¶6∆2ÉsgÇ≤VÁbá6fR÷&V÷ñÁ6WB÷&˜GFˆ“√Çíì∑¢÷ñÊFWÉ£∂Fó7∆ì¶ÊˆÊS∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£áÇ'É∂&6∂w&˜VÊC¢3ììì∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñB6fc3f#S∂&˜&FW"◊&FóW3£GÉ∂&˜Ç◊6ÜF˜s£GÇáÇ3#∂÷Ç◊vñGFÉ£S#É∂÷&vñ‚÷ñÊ∆ñÊS¶WFÚs∞¢6ˆÁ7BWáÊC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂WáÊBÁGóS“v'WGFˆ‚s∂WáÊBÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂WáÊBÁ7Gñ∆RÊ775FWáC“vf∆WÉ£∂÷ñ‚◊vñGFÉ£∑FWáB÷∆ñv„¶∆VgC∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∂&"ÊVÊBÜWáÊBì∞¢6ˆÁ7B◊WFS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂◊WFRÁGóS“v'WGFˆ‚s∂◊WFRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂◊WFRÊÜñFFV„◊G'VS∂◊WFRÁFWáD6ˆÁFVÁC“t◊WFRs∂&"ÊVÊBÜ◊WFRì∞¢6ˆÁ7BÜÊwW÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂ÜÊwWÁGóS“v'WGFˆ‚s∂ÜÊwWÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂ÜÊwWÁ7Gñ∆RÊ6ˆ∆˜#“r6fccsís∂ÜÊwWÁFWáD6ˆÁFVÁC◊67&VV‰ˆÊ«ìÚtVÊB67&VV‚6Ü&ñÊrs¢tVÊB6∆¬s∂&"ÊVÊBÜÜÊwWì∞¢gVÊ7Fñˆ‚ñÁD&"Çó∞¢WáÊBÁFWáD6ˆÁFVÁC“á67&VV‰ˆÊ«ìÚu67&VV‚6Ü&ñÊrs¶6∆¬Ê÷ˆFS””“wfñFVÚsÚufñFVÚ6∆¬s¢ufˆñ6R6∆¬rí≤r+rr∂÷V÷&W$Ê÷R≤r+rr∑7FGW2ÁFWáD6ˆÁFVÁB≤r+rWáÊBs∞¢6ˆÁ7B÷ñ3÷÷VFñÚÊ÷ñ57FFRÇì∂◊WFRÊÜñFFV„÷÷ñ3”÷ÁV∆√∂◊WFRÁFWáD6ˆÁFVÁC÷÷ñ3””÷f«6SÚuVÊ◊WFRs¢t◊WFRs∂◊WFRÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜ÷ñ3””÷f«6Ríì∞¢–¢6ˆÁ7Bˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"áñÁD&"ì∂ˆ'6W'fW"Êˆ'6W'fRá7FGW2«∂6Üñ∆D∆ó7CßG'VR∆6Ü&7FW$FFßG'VR«7V'G&VSßG'VW“ì∞¢gVÊ7Fñˆ‚÷ñÊñ÷ó¶RÇó∞¢ñbÜ÷ñÊó«∆6∆¬Á7FGW2”“v66WFVBw«¬BÊ˜V‚ó&WGW&„∞¢BÊ6∆˜6RÇì∂BÁ6Ü˜rÇì∂BÁ7Gñ∆RÊFó7∆ì“vÊˆÊRs∂÷ñÊì◊G'VS∂&"ÊÜñFFV„÷f«6S∂&"Á7Gñ∆RÊFó7∆ì“vf∆WÇs∑ñÁD&"Çì∞¢–¢gVÊ7Fñˆ‚&W7F˜&RÇó∞¢ñbÇ÷ñÊó«¬BÊó46ˆÊÊV7FVBó&WGW&„∞¢&"ÊÜñFFV„◊G'VS∂&"Á7Gñ∆RÊFó7∆ì“vÊˆÊRs∂BÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇvFó7∆írì∂BÊ6∆˜6RÇì∂BÁ6Ü˜t÷ˆF¬Çì∂÷ñÊì÷f«6S∞¢–¢WáÊBÊˆÊ6∆ñ6≥◊&W7F˜&S∂◊WFRÊˆÊ6∆ñ6≥“Çì”Á∂÷VFñÚÁFˆvv∆T÷ñ2Çì∑ñÁD&"Çì∑”∂ÜÊwWÊˆÊ6∆ñ6≥“Çì”ÁfˆñBG&Á6óFñˆ‚ÇvVÊFVBrì∞¢6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷R∆fF%˜W&¬∆WVóVEˆg&÷UˆóFV’ˆñBríÊWÇvñBr«VW"íÊ÷ñ&U6ñÊv∆RÇíÁFÜV‚Çá∂FF“ì”Á∂ñbÇBÊó46ˆÊÊV7FVBó&WGW&„∂÷V÷&W$Ê÷S÷FFÚÁW6W&Ê÷W«∆÷V÷&W$Ê÷S∂BÁVW'ï6V∆V7F˜"Çu∂FF÷6∆¬÷Ê÷U“ríÁFWáD6ˆÁFVÁC÷÷V÷&W$Ê÷S∂fF"ÊñÊÊW$ÖD‘√◊&ˆfñ∆U˜'G&óD÷&∑WÜFFÚÊfF%˜W&¬∆FFÚÊWVóVEˆg&÷UˆóFV’ˆñB¬rr«VW"ì∑ñÁD&"Çì∑“íÊ6F6ÇÇÇì”Á∑“ì∞¢÷˜VÁEvó&VD∆ófT7FófóGï&˜rÜ&"¬vFó&V7B÷6∆¬rì∞¢gVÊ7Fñˆ‚7F'D÷VFñÇó∞¢ñbÜ÷VFñó&WGW&„∑7F˜vó&VE&ñÊwFˆÊRÇì∂÷VFñ◊vó&VD6ˆÊÊV7D÷VFñÜ6∆¬«VñB∆B«7FGW2∆'WGFˆÁ2¬Çì”ÁfˆñBG&Á6óFñˆ‚ÇvVÊFVBríì∞¢6ˆÁ7B÷ñÊñ÷ó¶T'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂÷ñÊñ÷ó¶T'WGFˆ‚ÁGóS“v'WGFˆ‚s∂÷ñÊñ÷ó¶T'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7Bs∂÷ñÊñ÷ó¶T'WGFˆ‚ÁFWáD6ˆÁFVÁC“t÷ñÊñ÷ó¶Rs∂÷ñÊñ÷ó¶T'WGFˆ‚ÊˆÊ6∆ñ6≥÷÷ñÊñ÷ó¶S∂'WGFˆÁ2Á&WVÊBÜ÷ñÊñ÷ó¶T'WGFˆ‚ì∞¢ñÁD&"Çì∞¢–¢gVÊ7Fñˆ‚6∆˜6RÇó∂ñbÜ6∆˜6VBó&WGW&„∂6∆˜6VC◊G'VS∑7F˜vó&VE&ñÊwFˆÊRÇì∂÷VFñÚÁ7F˜Çì∂6∆V$ñÁFW'f¬áFñ÷W"ì∂ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∂&"Á&V÷˜fRÇì∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆6∆˜6Rì∂BÊ6∆˜6RÇì∂BÁ&V÷˜fRÇì∂ñbávó&VD6∆ƒFñ∆ˆs””÷Bóvó&VD6∆ƒFñ∆ˆs÷ÁV∆√∂Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"Çu∂FF◊vó&VB÷6∆¬÷Üó7F˜'ï“rìÚÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB÷6∆¬÷Üó7F˜'í◊&Vg&W6Çríì∑–¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆6∆˜6Rì∞¢7ñÊ2gVÊ7Fñˆ‚G&Á6óFñˆ‚ÜÊWáBó∞¢ñbÜ'W7ó«∆6∆˜6VG««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∞¢ñbÜÊWáC””“v66WFVBrbdFFRÊÊ˜rÇì„÷Wáó&W2ó∑Fˆ7BÇuFÜó26∆¬Ü2Wáó&VB‚rì∂6∆˜6RÇì∑&WGW&„∑–¢'W7ì◊G'VS∂6ˆÁ7BWáV7FVC÷6∆¬Á7FGW3∞¢ñbÜÊWáB”“v66WFVBrñ6∆˜6RÇì∞¢G'ó∞¢∆WBVW'ì◊6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁWFFRá∑7FGW3¶ÊWáG“íÊWÇvñBr∆6∆¬ÊñBì∞¢ñbÜÊWáC””“v66WFVBw«∆ÊWáC””“vFV6∆ñÊVBróVW'ì◊VW'íÊWÇw7FGW2r¬w&ñÊvñÊrríÊwBÇvWáó&W5ˆBr∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇíì∞¢V«6RVW'ì◊VW'íÊñ‚Çw7FGW2r≈≤w&ñÊvñÊrr¬v66WFVBu“ì∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóBVW'íÁ6V∆V7BÇvñBríÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜW'&˜'«¬FFóFá&˜rW'&˜'«∆ÊWrW'&˜"Çt6∆¬ÊÚ∆ˆÊvW"fñ∆&∆Rrì∞¢ñbÜÊWáC””“v66WFVBrbb6∆˜6VBbg7FFRÁW6W#ÚÊñC””◊VñBó∂6∆¬Á7FGW3“v66WFVBs∂'WGFˆÁ2Á&W∆6T6Üñ∆G&V‚Çì∂FBá67&VV‰ˆÊ«ìÚtVÊB67&VV‚6Ü&ñÊrs¢tVÊB6∆¬r¬vVÊFVBrì∑7F'D÷VFñÇì∑–¢÷6F6ÇÜRó∂ñbÜ6∆˜6VBóFˆ7BÇt6∆¬6∆˜6VBˆ‚FÜó2FWfñ6R‚6W'fW"7FGW26˜V∆BÊ˜B&R6ˆÊfó&÷VB‚rì∂V«6W∑7FGW2ÁFWáD6ˆÁFVÁC“t6˜V∆BÊ˜B66WB6∆√¢r∂W'&˜%FWáBÜRí≤r‚G'í66WBvñ‚‚s∑Fˆ7BÜW'&˜%FWáBÜRíì∑◊–¢fñÊ∆«ó∂'W7ì÷f«6S∑–¢–¢gVÊ7Fñˆ‚FBÜ∆&V¬∆ÊWáBó∂6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S÷ÊWáC””“v66WFVBsÚw&ñ÷'ís¢vvÜ˜7Bs∂"ÁFWáD6ˆÁFVÁC÷∆&V√∂"ÊˆÊ6∆ñ6≥“Çì”ÁfˆñBG&Á6óFñˆ‚ÜÊWáBì∂'WGFˆÁ2ÊVÊBÜ"ì∑–¢ñbÜñÊ6ˆ÷ñÊró∂FBá67&VV‰ˆÊ«ìÚt66WB67&VV‚6Ü&ñÊrs¶6∆¬Ê÷ˆFS””“wfñFVÚsÚt66WBfñFVÚ6∆¬Ü6÷W&ˆfbís¢t66WBr¬v66WFVBrì∂FBÇtFV6∆ñÊRr¬vFV6∆ñÊVBrì∑÷V«6RFBÇt6Ê6V¬r¬vVÊFVBrì∞¢BÊFDWfVÁD∆ó7FVÊW"Çv6Ê6V¬r∆S”Á∂RÁ&WfVÁDFVfV«BÇì∑fˆñBG&Á6óFñˆ‚ÜñÊ6ˆ÷ñÊrbf6∆¬Á7FGW3””“w&ñÊvñÊrsÚvFV6∆ñÊVBs¢vVÊFVBrì∑“ì∞¢Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜBì∂BÁ6Ü˜t÷ˆF¬Çì∂ñbÜñÊ6ˆ÷ñÊrbf6∆¬Á7FGW3””“w&ñÊvñÊrró7F'Evó&VE&ñÊwFˆÊRÇì∞¢Fñ÷W#◊6WDñÁFW'f¬Ü7ñÊ2Çì”Á∂ñbÜ'W7ó«∆6∆˜6VG««ˆ∆∆ñÊt6∆¬ó&WGW&„∂ñbá7FFRÁW6W#ÚÊñB”◊VñBó∂6∆˜6RÇì∑&WGW&„∑–¢ˆ∆∆ñÊt6∆√◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁ6V∆V7BÇw7FGW2∆Wáó&W5ˆBríÊWÇvñBr∆6∆¬ÊñBíÊ÷ñ&U6ñÊv∆RÇì∞¢ñbÜ6∆˜6VG«∆'W7ó««7FFRÁW6W#ÚÊñB”◊VñBó&WGW&„∞¢ñbÜW'&˜"ó∂ñbÜ6∆¬Á7FGW3””“w&ñÊvñÊrrbdFFRÊÊ˜rÇì„÷Wáó&W2ñ6∆˜6RÇì∑&WGW&„∑–¢ñbÇFF«≈≤vVÊFVBr¬vFV6∆ñÊVBu“ÊñÊ6«VFW2ÜFFÁ7FGW2ó«¬ÜFFÁ7FGW3””“w&ñÊvñÊrrbdFFRÁ'6RÜFFÊWáó&W5ˆBì√‘FFRÊÊ˜rÇííó∂6∆˜6RÇì∑&WGW&„∑–¢ñbÜFFÁ7FGW3””“v66WFVBrbf6∆¬Á7FGW2”“v66WFVBró∂6∆¬Á7FGW3“v66WFVBs∂'WGFˆÁ2Á&W∆6T6Üñ∆G&V‚Çì∂FBá67&VV‰ˆÊ«ìÚtVÊB67&VV‚6Ü&ñÊrs¢tVÊB6∆¬r¬vVÊFVBrì∑7F'D÷VFñÇì∑–¢÷6F6á∂ñbÜ6∆¬Á7FGW3””“w&ñÊvñÊrrbdFFRÊÊ˜rÇì„÷Wáó&W2ñ6∆˜6RÇì∑÷fñÊ∆«ó∑ˆ∆∆ñÊt6∆√÷f«6S∑◊“√#ì∞ß–¶7ñÊ2gVÊ7Fñˆ‚ˆ∆≈vó&VDñÊ6ˆ÷ñÊt6∆«2Çó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∂ñbÇVñG««vó&VD6∆ƒ'W7ó««vó&VD6∆≈7F'FñÊw««vó&VD6∆ƒFñ∆ˆsÚÊ˜VÁ«∆Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’’∂˜VÂ“ríó&WGW&„∞¢vó&VD6∆ƒ'W7ì◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ∆ófUˆ6∆«2ríÁ6V∆V7BÇvñB«Fá&VEˆñB∆6∆∆W%ˆñB∆6∆∆VUˆñB∆÷ˆFR«7FGW2∆Wáó&W5ˆBríÊWÇv6∆∆VUˆñBr«VñBíÊñ‚Çv÷ˆFRr≈≤wfˆñ6Rr¬wfñFVÚr¬w67&VV‚u“íÊWÇw7FGW2r¬w&ñÊvñÊrríÊwBÇvWáó&W5ˆBr∆ÊWrFFRÇíÁFÙï4ı7G&ñÊrÇííÊ˜&FW"Çv7&VFVEˆBr«∂66VÊFñÊs¶f«6W“íÊ∆ñ÷óBÉì∞¢ñbÇW'&˜"bfFFÚÊ∆VÊwFÇbg7FFRÁW6W#ÚÊñC””◊VñBó6Ü˜uvó&VD6∆ƒFñ∆ˆrÜFF≥“«VñBì∞¢÷6F6á∑÷fñÊ∆«ó∑vó&VD6∆ƒ'W7ì÷f«6S∑–ß–ß6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆≈vó&VDñÊ6ˆ÷ñÊt6∆«2Çí√#Sì∞†¶7ñÊ2gVÊ7Fñˆ‚Fˆvv∆Uvó&VE67&VVÂ&WfñWuïá∆ñW"ó∞¢G'ó∞¢ñbÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TV∆V÷VÁC””◊∆ñW"ó∂vóBFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇì∑&WGW&„∑–¢ñbá∆ñW"ÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&Rró∑∆ñW"ÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇvñÊ∆ñÊRrì∑&WGW&„∑–¢ñbá∆ñW"ÁvV&∂óE7W˜'G5&W6VÁFFñˆ‰÷ˆFSÚ‚Çwñ7GW&R÷ñ‚◊ñ7GW&Rríó∑∆ñW"ÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇwñ7GW&R÷ñ‚◊ñ7GW&Rrì∑&WGW&„∑–¢ñbÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TVÊ&∆VBbg∆ñW"Á&WVW7Eñ7GW&TñÂñ7GW&Ró∂vóB∆ñW"Á&WVW7Eñ7GW&TñÂñ7GW&RÇì∑&WGW&„∑–¢Fˆ7BÇuñ7GW&Rñ‚ñ7GW&Ró2Ê˜Bfñ∆&∆Rf˜"FÜó267&VV‚6Ü&Rˆ‚FÜó2FWfñ6R‚rì∞¢÷6F6á∑Fˆ7BÇuñ7GW&Rñ‚ñ7GW&R6˜V∆BÊ˜B7F'Bf˜"FÜó267&VV‚6Ü&Rˆ‚FÜó2FWfñ6R‚rì∑–ß–¶gVÊ7Fñˆ‚6∆˜6Uvó&VE67&VVÂ&WfñWuïá∆ñW"ó∞¢ñbÇ∆ñW"ó&WGW&„∞¢G'ó∞¢ñbÜFˆ7V÷VÁBÁñ7GW&TñÂñ7GW&TV∆V÷VÁC””◊∆ñW"ófˆñBFˆ7V÷VÁBÊWÜóEñ7GW&TñÂñ7GW&RÇíÊ6F6ÇÇÇì”Á∑“ì∞¢ñbá∆ñW"ÁvV&∂óE&W6VÁFFñˆ‰÷ˆFS””“wñ7GW&R÷ñ‚◊ñ7GW&Rró∆ñW"ÁvV&∂óE6WE&W6VÁFFñˆ‰÷ˆFRÇvñÊ∆ñÊRrì∞¢÷6F6á∑–ß–¶gVÊ7Fñˆ‚vó&VD6ˆÊÊV7D÷VFñÜ6∆¬«VñB∆Fñ∆ˆr«7FGW2∆'WGFˆÁ2∆VÊBó∞¢ñbÇ≤wfˆñ6Rr¬wfñFVÚr¬w67&VV‚u“ÊñÊ6«VFW2Ü6∆¬Ê÷ˆFRíóFá&˜rW'&˜"ÇuVÁ7W˜'FVB÷VFñ6W76ñˆ‚rì∞¢6ˆÁ7B67&VV‰ˆÊ«ì÷6∆¬Ê÷ˆFS””“w67&VV‚r«fñFVÙ6∆√÷6∆¬Ê÷ˆFS””“wfñFVÚr«&VfW%67&VV„◊67&VV‰ˆÊ«íbf6∆¬Ê6∆∆W%ˆñC””◊VñC∞¢ñbáfñFVÙ6∆¬bf6∆¬Á7FGW2”“v66WFVBróFá&˜rW'&˜"Çt66WBFÜRfñFVÚ6∆¬fó'7B‚rì∞¢ñbáfñFVÙ6∆¬ñFñ∆ˆrÊFF6WBÁvó&VD66WFVEfñFVÙ6∆√“wG'VRs∞¢∆WB7F˜VC÷f«6R«3÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷W#÷ÁV∆¬∆FVF∆ñÊS÷ÁV∆¬«ˆ∆∆ñÊs÷f«6R∆7W'6˜#”«VWVVC’µ“∆f6ñÊs“wW6W"r«7vóF6ÜñÊs÷f«6R∆÷ñ4'WGFˆ„÷ÁV∆¬«&V6˜fW'ïFñ÷W#÷ÁV∆¬«&V6˜fW'îGFV◊G3”∆6ˆÊÊV7FVDˆÊ6S÷f«6R«6ñvÊƒW'&˜'3”«&W7F'FñÊs÷f«6S∞¢∆WB67&VVÂ7G&V”÷ÁV∆¬«6Ü&ñÊs÷f«6R«fñFVı6VÊFW#÷ÁV∆¬∆VFñı6VÊFW#÷ÁV∆¬∆6÷W&'WGFˆ„÷ÁV∆¬∆÷ñ4'W7ì÷f«6S∞¢6ˆÁ7BÊV√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶w&ñC∂v£áÉ∂÷&vñ„£'Çs∞¢6ˆÁ7B&V÷˜FS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBá67&VV‰ˆÊ«ó««fñFVÙ6∆√ÚwfñFVÚs¢vVFñÚrì∞¢6ˆÁ7B6÷W&&WfñWs◊fñFVÙ6∆√ˆFˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwfñFVÚrì¶ÁV∆√∞¢ñbÜ6÷W&&WfñWró∂6÷W&&WfñWrÊWF˜∆ì◊G'VS∂6÷W&&WfñWrÁ∆ó4ñÊ∆ñÊS◊G'VS∂6÷W&&WfñWrÊ◊WFVC◊G'VS∂6÷W&&WfñWrÊÜñFFV„◊G'VS∂6÷W&&WfñWrÁ7Gñ∆RÊ775FWáC“wvñGFÉ£ìgÉ∂÷Ç÷ÜVñváC£#É∂ˆ&¶V7B÷fóC¶6˜fW#∂&˜&FW"◊&FóW3£áÉ∂&6∂w&˜VÊC¢3ccbs∂6÷W&&WfñWrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬uñ˜W"6÷W&&WfñWrrì∑–¢&V÷˜FRÊWF˜∆ì◊G'VS∑&V÷˜FRÁ∆ó4ñÊ∆ñÊS◊G'VS∑&V÷˜FRÁ7Gñ∆RÊ775FWáC“wvñGFÉ£S∂÷Ç÷ÜVñváC£##É∂&6∂w&˜VÊC¢3∂&˜&FW"◊&FóW3£áÇs∞¢ñbÇ&VfW%67&VV‚óÊV¬ÊVÊBá&V÷˜FRì∂ñbÜ6÷W&&WfñWróÊV¬ÊVÊBÜ6÷W&&WfñWrì∂'WGFˆÁ2Ê&Vf˜&RáÊV¬ì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂6ˆÁG&ˆ«2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£áÉ∂f∆WÇ◊w&ßw&s∑ÊV¬ÊVÊBÜ6ˆÁG&ˆ«2ì∞¢gVÊ7Fñˆ‚'WGFˆ‚Ü∆&V¬∆f‚ó∂6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÁFWáD6ˆÁFVÁC÷∆&V√∂"ÊˆÊ6∆ñ6≥÷f„∂6ˆÁG&ˆ«2ÊVÊBÜ"ì∑&WGW&‚#∑–¢gVÊ7Fñˆ‚∆ófRÇó∑&WGW&‚7F˜VBbfFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊VñC∑–¢gVÊ7Fñˆ‚7F˜Çó∂ñbá7F˜VBó&WGW&„∑7F˜VC◊G'VS∂6∆V$ñÁFW'f¬áFñ÷W"ì∂6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∂6∆V%Fñ÷V˜WBá&V6˜fW'ïFñ÷W"ì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW$ˆÊ∆ñÊRì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çvˆff∆ñÊRr«&V6˜fW$ˆff∆ñÊRì∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW$ˆÊ∆ñÊRì∑3ÚÊ6∆˜6RÇì∑67&VVÂ7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∂6∆˜6Uvó&VE67&VVÂ&WfñWuïá&V÷˜FRì∑&V÷˜FRÁ7&4ˆ&¶V7C÷ÁV∆√∂ñbÜ6÷W&&WfñWró∂6÷W&&WfñWrÁ7&4ˆ&¶V7C÷ÁV∆√∂6÷W&&WfñWrÊÜñFFV„◊G'VS∑÷FV∆WFRFñ∆ˆrÊFF6WBÁvó&VD66WFVEfñFVÙ6∆√∂6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∑–¢gVÊ7Fñˆ‚fñ¬ÜRó∂ñbÇ∆ófRÇíó&WGW&„∑7FGW2ÁFWáD6ˆÁFVÁC’7G&ñÊrÜSÚÊ÷W76vW«∆Rì∑7F˜Çì∑–¢7ñÊ2gVÊ7Fñˆ‚6VÊBÜ∂ñÊB«ñ∆ˆBó∂ñbÇ∆ófRÇíó&WGW&„∂6ˆÁ7B∂W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ6∆≈˜6ñvÊ«2ríÊñÁ6W'Bá∂6∆≈ˆñC¶6∆¬ÊñB«6VÊFW%ˆñCßVñB∆∂ñÊB«ñ∆ˆG“ì∂ñbÜW'&˜"óFá&˜rW'&˜#∑–¢gVÊ7Fñˆ‚66ÜVGV∆U&V6˜fW'íÜFV∆ì”#Só∞¢ñbÇ∆ófRÇó«¬7««&V6˜fW'ïFñ÷W"”÷ÁV∆¬ó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑&V6˜fW$ˆff∆ñÊRÇì∑&WGW&„∑–¢&V6˜fW'ïFñ÷W#◊6WEFñ÷V˜WBÜ7ñÊ2Çì”Á∞¢&V6˜fW'ïFñ÷W#÷ÁV∆√∞¢ñbÇ∆ófRÇó«¬7««2Ê6ˆÊÊV7FñˆÂ7FFS””“v6ˆÊÊV7FVBró&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑&V6˜fW$ˆff∆ñÊRÇì∑&WGW&„∑–¢ñbÜ6∆¬Ê6∆∆W%ˆñB”◊VñBó∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊr(	BvóFñÊrf˜"FÜR6∆∆W.(
bs∞¢FVF∆ñÊSÛÛ◊6WEFñ÷V˜WBÇÇì”Á∂ñbÜ∆ófRÇíbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBrñfñ¬ÑW'&˜"ÇuVÊ&∆RFÚ&V6ˆÊÊV7B‚VÊBFÜR6∆¬ÊB6∆¬vñ‚‚ríì∑“√CSì∞¢&WGW&„∞¢–¢ñbá&W7F'FñÊw««2Á6ñvÊ∆ñÊu7FFR”“w7F&∆Rró∞¢FVF∆ñÊSÛÛ◊6WEFñ÷V˜WBÇÇì”Á∂ñbÜ∆ófRÇíbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBrñfñ¬ÑW'&˜"ÇuVÊ&∆RFÚ&V6ˆÊÊV7B‚VÊBFÜR6∆¬ÊB6∆¬vñ‚‚ríì∑“√CSì∞¢&WGW&„∞¢–¢ñbá&V6˜fW'îGFV◊G3„”"ó∂fñ¬ÑW'&˜"ÇuVÊ&∆RFÚ&V6ˆÊÊV7B‚G'íÊ˜FÜW"ÊWGv˜&≤˜"6∆¬vñ‚‚ríì∑&WGW&„∑–¢&V6˜fW'îGFV◊G2≤≥∑&W7F'FñÊs◊G'VS∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7FñÊrÇr∑&V6˜fW'îGFV◊G2≤rÛ"û(
bs∞¢G'ó∞¢6ˆÁ7BˆffW#÷vóB2Ê7&VFTˆffW"á∂ñ6U&W7F'CßG'VW“ì∞¢ñbÇ∆ófRÇíó&WGW&„∞¢vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜˆffW"ì∞¢vóB6VÊBÇvˆffW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∞¢÷6F6ÇÜW'&˜"ó∂ñbÜ∆ófRÇíó∑7FGW2ÁFWáD6ˆÁFVÁC“u&V6ˆÊÊV7Fñˆ‚ñÁFW''WFVB‚vóFñÊrf˜"FÜRÊWGv˜&æ(
bs∂ñbá2Á6ñvÊ∆ñÊu7FFS””“vÜfR÷∆ˆ6¬÷ˆffW"róG'ó∂vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚á∑GóS¢w&ˆ∆∆&6≤w“ì∑÷6F6á∑◊◊–¢fñÊ∆«ó∑&W7F'FñÊs÷f«6S∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑&V6˜fW$ˆff∆ñÊRÇì∑&WGW&„∑–¢ñbÜ∆ófRÇíbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró∞¢6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∞¢FVF∆ñÊS◊6WEFñ÷V˜WBÇÇì”Á∂FVF∆ñÊS÷ÁV∆√∂ñbÜ∆ófRÇíbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró66ÜVGV∆U&V6˜fW'íÉì∑“√#ì∞¢–¢“∆FV∆íì∞¢–¢gVÊ7Fñˆ‚&V6˜fW$ˆff∆ñÊRÇó∂ñbÇ∆ófRÇó«¬2ó&WGW&„∂6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∂FVF∆ñÊS÷ÁV∆√∂6∆V%Fñ÷V˜WBá&V6˜fW'ïFñ÷W"ì∑&V6˜fW'ïFñ÷W#÷ÁV∆√∑7FGW2ÁFWáD6ˆÁFVÁC“tˆff∆ñÊR(	BvóFñÊrf˜"ñÁFW&ÊWN(
bs∑–¢gVÊ7Fñˆ‚&V6˜fW$ˆÊ∆ñÊRÇó∂ñbÇ∆ófRÇó«¬7«∆Fˆ7V÷VÁBÊÜñFFVÁ«¬ÊfñvF˜"Êˆ‰∆ñÊRó&WGW&„∑fˆñBˆ∆¬Çì∂ñbá2Ê6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró66ÜVGV∆U&V6˜fW'íÉì∂V«6R7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FVBs∑–¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW$ˆÊ∆ñÊRì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çvˆff∆ñÊRr«&V6˜fW$ˆff∆ñÊRì∂Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW$ˆÊ∆ñÊRì∞¢7ñÊ2gVÊ7Fñˆ‚ˆ∆¬Çó∂ñbÇ∆ófRÇíó∑7F˜Çì∑&WGW&„∑÷ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑&V6˜fW$ˆff∆ñÊRÇì∑&WGW&„∑÷ñbáˆ∆∆ñÊró&WGW&„∑ˆ∆∆ñÊs◊G'VS∑G'ó∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Êg&ˆ“Çwvó&VEˆ6∆≈˜6ñvÊ«2ríÁ6V∆V7BÇvñB∆∂ñÊB«ñ∆ˆBríÊWÇv6∆≈ˆñBr∆6∆¬ÊñBíÊÊWÇw6VÊFW%ˆñBr«VñBíÊwBÇvñBr∆7W'6˜"íÊ˜&FW"ÇvñBríÊ∆ñ÷óBÉì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢6ñvÊƒW'&˜'3”∞¢f˜"Ü6ˆÁ7B6ñrˆbFF«≈µ“ó∂ñbÇ∆ófRÇíó&WGW&„∞¢ñbá6ñrÊ∂ñÊC””“vñ6Rró∂ñbá2Á&V÷˜FTFW67&óFñˆ‚ó∑G'ó∂vóB2ÊFDñ6T6ÊFñFFRá6ñrÁñ∆ˆBì∑÷6F6ÇÜW'&˜"ó∂ñbÜW'&˜"ÊÊ÷R”“t˜W&Fñˆ‰W'&˜"róFá&˜rW'&˜#≤Ú¢6ÊFñFFRf˜"7WW'6VFVBî4RvVÊW&Fñˆ‚¢˜◊÷V«6RVWVVBÁW6Çá6ñrÁñ∆ˆBì∑–¢V«6RñbÇá6ñrÊ∂ñÊC””“vˆffW"rbf6∆¬Ê6∆∆VUˆñC””◊VñBó«¬á6ñrÊ∂ñÊC””“vÁ7vW"rbf6∆¬Ê6∆∆W%ˆñC””◊VñBíó∂vóB2Á6WE&V÷˜FTFW67&óFñˆ‚á6ñrÁñ∆ˆBì∂f˜"Ü6ˆÁ7B2ˆbVWVVBó∑G'ó∂vóB2ÊFDñ6T6ÊFñFFRÜ2ì∑÷6F6ÇÜW'&˜"ó∂ñbÜW'&˜"ÊÊ÷R”“t˜W&Fñˆ‰W'&˜"róFá&˜rW'&˜#∑◊◊VWVVC’µ”∂ñbá6ñrÊ∂ñÊC””“vˆffW"ró∂ñbáfñFVÙ6∆¬ó∂f˜"Ü6ˆÁ7BG"ˆb2ÊvWEG&Á66VófW'2Çíó∂ñbáG"Á&V6VófW"ÁG&6≤Ê∂ñÊC””“vVFñÚrñVFñı6VÊFW#◊G"Á6VÊFW#∂ñbáG"Á&V6VófW"ÁG&6≤Ê∂ñÊC””“wfñFVÚrófñFVı6VÊFW#◊G"Á6VÊFW#∑G"ÊFó&V7Fñˆ„“w6VÊG&V7bs∑÷ñbÜ÷ñ4'WGFˆ‚ñ÷ñ4'WGFˆ‚ÊFó6&∆VC“VFñı6VÊFW#∂ñbÜ6÷W&'WGFˆ‚ñ6÷W&'WGFˆ‚ÊFó6&∆VC“fñFVı6VÊFW#∑÷vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTÁ7vW"Çíì∂vóB6VÊBÇvÁ7vW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∑◊–¢7W'6˜#◊6ñrÊñC∞¢–¢÷6F6ÇÜRó∂ñbÜ∆ófRÇíbb≤∑6ñvÊƒW'&˜'3„”2ó∑7FGW2ÁFWáD6ˆÁFVÁC“u6ñvÊ∆ñÊrñÁFW''WFVB(	B&WG'ññÊ~(
bs∂ñbÜ6ˆÊÊV7FVDˆÊ6Rbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró66ÜVGV∆U&V6˜fW'íÇì∑◊÷fñÊ∆«ó∑ˆ∆∆ñÊs÷f«6S∑◊–¢7ñÊ2gVÊ7Fñˆ‚6ˆÊÊV7BÜWfVÁBó∂6ˆÁ7B6ˆÁG&ˆ√÷WfVÁCÚÊ7W'&VÁEF&vWC∂ñbÇ∆ófRÇó««7«∆6ˆÁG&ˆ√ÚÊFó6&∆VBó&WGW&„∂f˜"Ü6ˆÁ7B"ˆb6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríñ"ÊFó6&∆VC◊G'VS∑G'ó∞¢ñbÇvñÊF˜rÂ%D5VW$6ˆÊÊV7FñˆÁ«¬Ç67&VV‰ˆÊ«íbbfñFVÙ6∆¬bbÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñó«¬á&VfW%67&VV‚bbÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWDFó7∆î÷VFñíóFá&˜rW'&˜"ÇuFÜó2'&˜w6W"FˆW2Ê˜B7W˜'BFÜó2÷VFñ6W76ñˆ‚‚rì∞¢7FGW2ÁFWáD6ˆÁFVÁC◊fñFVÙ6∆√Út6ˆÊÊV7FñÊr(	B6÷W&ÊB÷ñ7&˜ÜˆÊRˆfn(
bs¢u&WVW7FñÊr÷VFñW&÷ó76ñˆÓ(
bs∞¢ñbá&VfW%67&VV‚ó∞¢6ˆÁ7B6GW&S÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWDFó7∆î÷VFñá∑fñFVÛßG'VR∆VFñÛ¶f«6W“ì∞¢ñbÇ∆ófRÇíó∂6GW&RÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑–¢67&VVÂ7G&V”÷6GW&S∑6Ü&ñÊs◊G'VS∞¢–¢6ˆÁ7B7Vó&VC◊67&VV‰ˆÊ«ó««fñFVÙ6∆√ˆÊWr÷VFñ7G&V“Çì¶vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶f«6W“ì∞¢ñbÇ∆ófRÇíó∂7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑67&VVÂ7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑–¢7G&V”÷7Vó&VC∞¢ñbÜ6÷W&&WfñWrbg7G&V“ÊvWEfñFVıG&6∑2ÇíÊ∆VÊwFÇó∂6÷W&&WfñWrÁ7&4ˆ&¶V7C÷ÊWr÷VFñ7G&V“á7G&V“ÊvWEfñFVıG&6∑2Çíì∂6÷W&&WfñWrÊÜñFFV„÷f«6S∑–¢ñbá6Ü&ñÊró∂6ˆÁ7BG&6≥◊67&VVÂ7G&V“ÊvWEfñFVıG&6∑2Çï≥”∂ñbÇG&6∑««G&6≤Á&VGï7FFS””“vVÊFVBróFá&˜rW'&˜"ÇtÊÚ7FófR67&VV‚6V∆V7FVB‚rì∑7G&V“ÊFEG&6≤áG&6≤ì∑–¢3÷ÊWr%D5VW$6ˆÊÊV7Fñˆ‚á∂ñ6U6W'fW'3•∑∑W&«3¢w7GV„ß7GV‚Ê6∆˜VFf∆&RÊ6ˆ”£3CsÇw’◊“ì∞¢7G&V“ÊvWEG&6∑2ÇíÊf˜$V6ÇáC”Á∂6ˆÁ7B6VÊFW#◊2ÊFEG&6≤áB«7G&V“ì∂ñbáBÊ∂ñÊC””“wfñFVÚrófñFVı6VÊFW#◊6VÊFW#∑“ì∞¢ñbáfñFVÙ6∆¬bf6∆¬Ê6∆∆W%ˆñC””◊VñBó∂VFñı6VÊFW#◊2ÊFEG&Á66VófW"ÇvVFñÚr«∂Fó&V7Fñˆ„¢w6VÊG&V7bw“íÁ6VÊFW#∑fñFVı6VÊFW#◊2ÊFEG&Á66VófW"ÇwfñFVÚr«∂Fó&V7Fñˆ„¢w6VÊG&V7bw“íÁ6VÊFW#∑–¢ñbá&VfW%67&VV‚ó∂6ˆÁ7BG#◊2ÊvWEG&Á66VófW'2ÇíÊfñÊBáC”ÁBÁ6VÊFW#””◊fñFVı6VÊFW"ì∂ñbáG"óG"ÊFó&V7Fñˆ„“w6VÊFˆÊ«ís∂6ˆÁ7BG&6≥◊67&VVÂ7G&V“ÊvWEfñFVıG&6∑2Çï≥”∑G&6≤ÊˆÊVÊFVC÷VÊC≤ñbáG&6≤Á&VGï7FFS””“vVÊFVBró∂VÊBÇì∑&WGW&„∑◊–¢2ÊˆÁG&6≥÷S”Á∂ñbÇ∆ófRÇíó&WGW&„∂ñbáfñFVÙ6∆¬ó∂6ˆÁ7B&V6VófVC◊&V÷˜FRÁ7&4ˆ&¶V7G«∆ÊWr÷VFñ7G&V“Çì∂ñbÇ&V6VófVBÊvWEG&6∑2ÇíÊñÊ6«VFW2ÜRÁG&6≤íó&V6VófVBÊFEG&6≤ÜRÁG&6≤ì∑&V÷˜FRÁ7&4ˆ&¶V7C◊&V6VófVC∑÷V«6R&V÷˜FRÁ7&4ˆ&¶V7C÷RÁ7G&V◊5≥◊«∆ÊWr÷VFñ7G&V“Ö∂RÁG&6µ“ì∑&V÷˜FRÁ∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑”∞¢2ÊˆÊñ6V6ÊFñFFS÷S”Á∂ñbÜRÊ6ÊFñFFRó6VÊBÇvñ6Rr∆RÊ6ÊFñFFRÁFÙ•4Ù‚ÇííÊ6F6ÇÇÇì”Á∂ñbÜ∆ófRÇíbg3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró66ÜVGV∆U&V6˜fW'íÇì∑“ì∑”∞¢2ÊˆÊ6ˆÊÊV7FñˆÁ7FFV6ÜÊvS“Çì”Á∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbá2Ê6ˆÊÊV7FñˆÂ7FFS””“v6ˆÊÊV7FVBró∞¢6ˆÊÊV7FVDˆÊ6S◊G'VS∑&V6˜fW'îGFV◊G3”∂6∆V%Fñ÷V˜WBÜFVF∆ñÊRì∂FVF∆ñÊS÷ÁV∆√∂6∆V%Fñ÷V˜WBá&V6˜fW'ïFñ÷W"ì∑&V6˜fW'ïFñ÷W#÷ÁV∆√∑7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FVBs∞¢÷V«6Rñbá2Ê6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBw««2Ê6ˆÊÊV7FñˆÂ7FFS””“vFó66ˆÊÊV7FVBró∞¢7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7Fñˆ‚ñÁFW''WFVB(	B&V6ˆÊÊV7FñÊ~(
bs∞¢ñbÜ6ˆÊÊV7FVDˆÊ6Ró66ÜVGV∆U&V6˜fW'íá2Ê6ˆÊÊV7FñˆÂ7FFS””“vfñ∆VBsÛ£3ì∞¢–¢”∞¢6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∞¢gVÊ7Fñˆ‚WFFT÷ñ2Çó∂6ˆÁ7BC◊7G&V”ÚÊvWDVFñıG&6∑2Çï≥”∂ñbáBbf÷ñ4'WGFˆ‚ñ÷ñ4'WGFˆ‚ÁFWáD6ˆÁFVÁC◊BÊVÊ&∆VCÚt◊WFRs¢uVÊ◊WFRs∑–¢ñbÇ67&VV‰ˆÊ«íbbfñFVÙ6∆¬ñ÷ñ4'WGFˆ„÷'WGFˆ‚Çt◊WFRr¬Çì”Á∂6ˆÁ7BC◊7G&V”ÚÊvWDVFñıG&6∑2Çï≥”∂ñbáBó∑BÊVÊ&∆VC“BÊVÊ&∆VC∑WFFT÷ñ2Çì∑◊“ì∞¢ñbáfñFVÙ6∆¬ó∞¢÷ñ4'WGFˆ„÷'WGFˆ‚ÇuGW&‚÷ñ7&˜ÜˆÊRˆ‚r∆7ñÊ2WfVÁC”Á∞¢ñbÇWfVÁBÊó5G'W7FVG«¬∆ófRÇó«¬VFñı6VÊFW'«∆÷ñ4'W7íó&WGW&„∂÷ñ4'W7ì◊G'VS∂÷ñ4'WGFˆ‚ÊFó6&∆VC◊G'VS∂∆WB7Vó&VC÷ÁV∆√∞¢G'ó∂6ˆÁ7BWÜó7FñÊs◊7G&V“ÊvWDVFñıG&6∑2Çï≥”∂ñbÜWÜó7FñÊró∂WÜó7FñÊrÁ7F˜Çì∑7G&V“Á&V÷˜fUG&6≤ÜWÜó7FñÊrì∂÷ñ4'WGFˆ‚ÁFWáD6ˆÁFVÁC“uGW&‚÷ñ7&˜ÜˆÊRˆ‚s∂vóBVFñı6VÊFW"Á&W∆6UG&6≤ÜÁV∆¬ì∑–¢V«6W∂7Vó&VC÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶f«6W“ì∂6ˆÁ7BG&6≥÷7Vó&VBÊvWDVFñıG&6∑2Çï≥”∂ñbÇ∆ófRÇó«¬G&6≤ó∂7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑÷vóBVFñı6VÊFW"Á&W∆6UG&6≤áG&6≤ì∂ñbÇ∆ófRÇíó∑G&6≤Á7F˜Çì∑&WGW&„∑◊7G&V“ÊFEG&6≤áG&6≤ì∂÷ñ4'WGFˆ‚ÁFWáD6ˆÁFVÁC“t◊WFR÷ñ7&˜ÜˆÊRs∑◊–¢6F6ÇÜW'&˜"ó∂7Vó&VCÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∂ñbÜ∆ófRÇíóFˆ7BÇt÷ñ7&˜ÜˆÊRÊ˜BVÊ&∆VB‚ñ˜R6‚7Fñ∆¬&V6VófRFÜR6∆¬‚rì∑÷fñÊ∆«ó∂÷ñ4'W7ì÷f«6S∂÷ñ4'WGFˆ‚ÊFó6&∆VC“VFñı6VÊFW#∑–¢“ì∂÷ñ4'WGFˆ‚ÊFó6&∆VC“VFñı6VÊFW#∞¢∆WB6÷W&'W7ì÷f«6S∂6÷W&'WGFˆ„÷'WGFˆ‚ÇuGW&‚6÷W&ˆ‚r∆7ñÊ2WfVÁC”Á∞¢ñbÇWfVÁBÊó5G'W7FVG«¬∆ófRÇó«¬fñFVı6VÊFW'«∆6÷W&'W7íó&WGW&„∂6÷W&'W7ì◊G'VS∂6÷W&'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢G'ó∂6ˆÁ7BWÜó7FñÊs◊7G&V“ÊvWEfñFVıG&6∑2Çï≥”∂ñbÜWÜó7FñÊró∂WÜó7FñÊrÁ7F˜Çì∑7G&V“Á&V÷˜fUG&6≤ÜWÜó7FñÊrì∂6÷W&&WfñWrÁ7&4ˆ&¶V7C÷ÁV∆√∂6÷W&&WfñWrÊÜñFFV„◊G'VS∂6÷W&'WGFˆ‚ÁFWáD6ˆÁFVÁC“uGW&‚6÷W&ˆ‚s∂vóBfñFVı6VÊFW"Á&W∆6UG&6≤ÜÁV∆¬ì∑–¢V«6W∂6ˆÁ7B6GW&S÷vóBvñÊF˜rÁvó&VE&WVW7D6∆ƒ6÷W&ÜWfVÁB∆f«6Rì∂6ˆÁ7BG&6≥÷6GW&RÊvWEfñFVıG&6∑2Çï≥”∂ñbÇ∆ófRÇó«¬G&6≤ó∂6GW&RÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑◊G'ó∂vóBfñFVı6VÊFW"Á&W∆6UG&6≤áG&6≤ì∂ñbÇ∆ófRÇíó∑G&6≤Á7F˜Çì∑&WGW&„∑◊7G&V“ÊFEG&6≤áG&6≤ì∂6÷W&&WfñWrÁ7&4ˆ&¶V7C÷ÊWr÷VFñ7G&V“Ö∑G&6µ“ì∂6÷W&&WfñWrÊÜñFFV„÷f«6S∂6÷W&'WGFˆ‚ÁFWáD6ˆÁFVÁC“uGW&‚6÷W&ˆfbs∑÷6F6ÇÜW'&˜"ó∑G&6≤Á7F˜Çì∑Fá&˜rW'&˜#∑◊–¢÷6F6ÇÜW'&˜"ó∂ñbÜ∆ófRÇíóFˆ7BÇt6÷W&Ê˜BVÊ&∆VB‚ñ˜R6‚7Fñ∆¬&V6VófRFÜR6∆¬‚rì∑÷fñÊ∆«ó∂6÷W&'W7ì÷f«6S∂6÷W&'WGFˆ‚ÊFó6&∆VC“fñFVı6VÊFW#∑–¢“ì∂6÷W&'WGFˆ‚ÊFF6WBÁvó&VEfñFVÙ6ˆÁ6VÁC“wG'VRs∂6÷W&'WGFˆ‚ÊFó6&∆VC“fñFVı6VÊFW#∞¢–¢ñbá&VfW%67&VV‚ó∂'WGFˆ‚Çu7F˜6Ü&ñÊrr∆VÊBì∑–¢V«6W∂ñbá67&VV‰ˆÊ«íñ'WGFˆ‚Çuñ7GW&Rñ‚ñ7GW&Rr¬Çì”ÁfˆñBFˆvv∆Uvó&VE67&VVÂ&WfñWuïá&V÷˜FRíì∂'WGFˆ‚ÇtVÊ&∆R∆ñ&6≤r¬Çì”Á&V÷˜FRÁ∆íÇíÊ6F6ÇÇÇì”Á∑7FGW2ÁFWáD6ˆÁFVÁC“u∆ñ&6≤VÊfñ∆&∆Rs∑“íì∑–¢7FGW2ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊrFó&V7F«û(
bs∂FVF∆ñÊS◊6WEFñ÷V˜WBÇÇì”Á∂FVF∆ñÊS÷ÁV∆√∂ñbá3ÚÊ6ˆÊÊV7FñˆÂ7FFR”“v6ˆÊÊV7FVBró66ÜVGV∆U&V6˜fW'íÉì∑“√CSì∞¢Fñ÷W#◊6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆¬Çí√ì∞¢ñbÜ6∆¬Ê6∆∆W%ˆñC””◊VñBó∂vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTˆffW"Çíì∂vóB6VÊBÇvˆffW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∑–¢vóBˆ∆¬Çì∞¢÷6F6ÇÜRó∞¢ÚÚ÷ñ7&˜ÜˆÊRW&÷ó76ñˆ‚fñ«W&R6Ü˜V∆BÊ˜B7G&ÊB‚66WFVBfˆñ6R6∆¬‡¢ÚÚ∂VWFÜRWÜó7FñÊr6ˆÊÊV7B'WGFˆ‚fñ∆&∆R6ÚFÜR÷V÷&W"6‚&WG'í‡¢ñbÇ2bb67&VV‰ˆÊ«íbbfñFVÙ6∆¬bf∆ófRÇíó∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑7G&V”÷ÁV∆√∞¢7FGW2ÁFWáD6ˆÁFVÁC“t÷ñ7&˜ÜˆÊRVÊfñ∆&∆R(	B6ÜV6≤W&÷ó76ñˆ‚ÊBG'ívñ‚‚s∞¢6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ#”Ê"ÊFó6&∆VC÷f«6Rì∞¢÷V«6W∂fñ¬ÜRì∂ñbá67&VV‰ˆÊ«ó««fñFVÙ6∆¬ñVÊBÇì∑–¢◊–¢ñbáfñFVÙ6∆¬ó∑fˆñB6ˆÊÊV7BÇì∑–¢V«6R'WGFˆ‚á67&VV‰ˆÊ«ìÚá&VfW%67&VV„Úu7F'B67&VV‚6Ü&ñÊrs¢uvF6Ç67&VV‚rì¢t6ˆÊÊV7B÷ñ7&˜ÜˆÊRr∆WfVÁC”ÁfˆñB6ˆÊÊV7BÜWfVÁBíì∞¢ñbÇfñFVÙ6∆¬ó7FGW2ÁFWáD6ˆÁFVÁC◊67&VV‰ˆÊ«ìÚá&VfW%67&VV„Út66WFVB(	BF7F'B67&VV‚6Ü&ñÊr‚ÊÚ6÷W&˜"÷ñ7&˜ÜˆÊR‚s¢t66WFVB(	BFvF6Ç67&VV‚‚ÊÚ6÷W&˜"÷ñ7&˜ÜˆÊR‚rì¢t66WFVB(	BF6ˆÊÊV7B÷ñ7&˜ÜˆÊRFÚ7F'B‚s∞¢&WGW&‚∑7F˜∆÷ñ57FFS¢Çì”Á7F˜VCˆÁV∆√ß7G&V”ÚÊvWDVFñıG&6∑2Çï≥”ÚÊVÊ&∆VCÛˆÁV∆¬«Fˆvv∆T÷ñ3¢Çì”Á∂ñbÇ7F˜VBó∂ñbáfñFVÙ6∆¬ó∂6ˆÁ7BG&6≥◊7G&V”ÚÊvWDVFñıG&6∑2Çï≥”∂ñbáG&6≤ó∑G&6≤Á7F˜Çì∑7G&V“Á&V÷˜fUG&6≤áG&6≤ì∑fˆñBVFñı6VÊFW#ÚÁ&W∆6UG&6≤ÜÁV∆¬íÊ6F6ÇÇÇì”Á∑“ì∂ñbÜ÷ñ4'WGFˆ‚ñ÷ñ4'WGFˆ‚ÁFWáD6ˆÁFVÁC“uGW&‚÷ñ7&˜ÜˆÊRˆ‚s∑◊÷V«6R÷ñ4'WGFˆ„ÚÊ6∆ñ6≤Çì∑◊◊”∞ß–††¶gVÊ7Fñˆ‚÷˜VÁEvó&VDw&˜W÷VFñ'WGFˆ‚áFá&VBó∞¢ñbÇFá&VG««Fá&VBÊFó&V7Eˆ&6ÜófVG«¬≤vw&˜Wr¬v6ˆ÷◊VÊóGíu“ÊñÊ6«VFW2áFá&VBÊ∂ñÊBíó&WGW&„∞¢6ˆÁ7B÷VÁS◊vó&VD6ÜD÷VFñ÷VÁRÇì∞¢ñbÇ÷VÁW«∆÷VÁRÁVW'ï6V∆V7F˜"Çu∂FF÷w&˜W÷÷VFñ“ríó&WGW&„∞¢6ˆÁ7B'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢'WGFˆ‚ÁGóS“v'WGFˆ‚s∞¢'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∞¢'WGFˆ‚ÊFF6WBÊw&˜W÷VFñ“rs∞¢'WGFˆ‚ÁFWáD6ˆÁFVÁC“tw&˜Wfˆñ6Rs∞¢'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Ê˜VÂvó&VDw&˜W÷VFñáFá&VBÊñB«∑fˆñ6TˆÊ«ìßG'VW“ì∞¢÷VÁRÁ&WVÊBÜ'WGFˆ‚ì∞¢6ˆÁ7B∆ófS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂∆ófRÁGóS“v'WGFˆ‚s∂∆ófRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂∆ófRÊFF6WBÊ6ÜD÷VÁT7Fñˆ„“v∆ófR◊ÊV¬s∂∆ófRÁFWáD6ˆÁFVÁC“tvÚƒïdRs∂∆ófRÊˆÊ6∆ñ6≥“Çì”Ê˜VÂvó&VDw&˜W÷VFñáFá&VBÊñB«∑&VfW%ÊV√ßG'VW“ì∂÷VÁRÊVÊBÜ∆ófRì∞ß–†¶gVÊ7Fñˆ‚÷˜VÁEvó&VD∆ófU7FvRá∂Fñ∆ˆr∆÷VFñ∆6ˆÁG&ˆ«2«Fá&VDñB«VñB∆Ü˜7B∆∆ófR∆vWEG&6≤«ÊVƒ÷ˆFS÷f«6W“ó∞¢6ˆÁ7BÜVFñÊs÷Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇvÉ"rì∞¢ÜVFñÊrÁFWáD6ˆÁFVÁC÷Ü˜7CÚuñ˜R&RƒïdRs¢tƒïdRs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆Ü˜7CÚt∆ófR'&ˆF67B÷ˆÊóF˜"s¢uvF6Ç∆ófW7G&V“rì∞¢Fñ∆ˆrÁ7Gñ∆RÊ775FWáC“wvñGFÉ¶÷ñ‚Éìggr√SCÇì∂÷Ç◊vñGFÉ£ìggs∂÷Ç÷ÜVñváC¶6∆2ÉGfÇ“#GÇ“VÁbá6fR÷&V÷ñÁ6WB◊F˜√Çíì∂˜fW&f∆˜s¶WFÛ∂˜fW'67&ˆ∆¬÷&VÜfñ˜#¶6ˆÁFñ„∂&6∂w&˜VÊC¢3C∂6ˆ∆˜#¢6ffc∑FFñÊs£'Çs∞¢6ˆÁ7BñÊfÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∂ñÊfÚÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂f∆WÇ◊w&ßw&∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∂÷&vñ„£GÇÇs∞¢6ˆÁ7B∆ófS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∂∆ófRÁFWáD6ˆÁFVÁC“~)xÚƒïdRs∂∆ófRÁ7Gñ∆RÊ775FWáC“v&6∂w&˜VÊC¢6#É#3c∂6ˆ∆˜#¢6ffc∂&˜&FW"◊&FóW3£GÉ∑FFñÊs£GÇáÉ∂fˆÁB◊6ó¶S£'Çs∞¢6ˆÁ7B6˜VÁC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rí∆6ˆÊÊV7Fñˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6÷∆¬rì∂6˜VÁBÁFWáD6ˆÁFVÁC“t6ÜV6∂ñÊrfñWvW'>(
bs∂6ˆÊÊV7Fñˆ‚ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊ~(
bs∂6ˆÊÊV7Fñˆ‚Á7Gñ∆RÊ775FWáC“vf∆WÇ÷&6ó3£S∂6ˆ∆˜#¢6FFBs∞¢ñÊfÚÊVÊBÜ∆ófR∆6˜VÁB∆6ˆÊÊV7Fñˆ‚ì∂÷VFñÊ&Vf˜&RÜñÊfÚì∞¢÷VFñÁ7Gñ∆RÊw&ñEFV◊∆FT6ˆ«V÷Á3◊ÊVƒ÷ˆFSÚw&WVBÉ"∆÷ñÊ÷ÇÉ√g"íís¢sg"s∞¢6ˆÁ7B6ˆ÷÷VÁG3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∂6ˆ÷÷VÁG2Á7Gñ∆RÊ775FWáC“v&˜&FW"◊F˜£Ç6ˆ∆ñB6fffffc#c∂÷&vñ‚◊F˜£áÉ∑FFñÊr◊F˜£áÉ∂Fó7∆ì¶w&ñC∂v£gÇs∞¢6ˆÁ7B∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∂∆&V¬ÁFWáD6ˆÁFVÁC“t∆ófR6ÜBs∞¢6ˆÁ7BÊ˜FS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6÷∆¬rì∂Ê˜FRÁFWáD6ˆÁFVÁC“t÷W76vW2ÊB&V7FñˆÁ2V"ñ‚FÜR&ˆˆ“6ÜB‚s∞¢6ˆÁ7B∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂∆ˆrÁ6WDGG&ñ'WFRÇw&ˆ∆Rr¬v∆ˆrrì∂∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t∆ófR6ÜB÷W76vW2rì∂∆ˆrÁ7Gñ∆RÊ775FWáC“v÷ñ‚÷ÜVñváC£cGÉ∂÷Ç÷ÜVñváC£#FGfÉ∂˜fW&f∆˜s¶WFÛ∂˜fW'67&ˆ∆¬÷&VÜfñ˜#¶6ˆÁFñ„∂Fó7∆ì¶f∆WÉ∂f∆WÇ÷Fó&V7Fñˆ„¶6ˆ«V÷„∂v£GÉ∂fˆÁB◊6ó¶S£7Çs∞¢6ˆÁ7Bf˜&”÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvf˜&“rì∂f˜&“Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£gÉ∂∆ñv‚÷óFV◊3¶6VÁFW"s∞¢6ˆÁ7BñÁWC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñÁWBrì∂ñÁWBÁGóS“wFWáBs∂ñÁWBÁ∆6VÜˆ∆FW#“t6ˆ÷÷VÁN(
bs∂ñÁWBÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t∆ófR6ˆ÷÷VÁBrì∂ñÁWBÊ÷Ñ∆VÊwFÉ”∂ñÁWBÁ7Gñ∆RÊ775FWáC“v÷ñ‚◊vñGFÉ£∂f∆WÉ£∑vñGFÉ£s∞¢6ˆÁ7B6VÊC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑6VÊBÁGóS“w7V&÷óBs∑6VÊBÊ6∆74Ê÷S“w&ñ÷'í6÷∆¬s∑6VÊBÁFWáD6ˆÁFVÁC“u6VÊBs∞¢6ˆÁ7BÜV'C÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂ÜV'BÁGóS“v'WGFˆ‚s∂ÜV'BÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂ÜV'BÁFWáD6ˆÁFVÁC“~)öRs∂ÜV'BÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u6VÊBÜV'B&V7Fñˆ‚FÚ6ÜBrì∞¢f˜&“ÊVÊBÜñÁWB«6VÊB∆ÜV'Bì∂6ˆ÷÷VÁG2ÊVÊBÜ∆&V¬∆Ê˜FR∆∆ˆr∆f˜&“ì∂6ˆÁG&ˆ«2Ê&Vf˜&RÜ6ˆ÷÷VÁG2ì∞¢∆WB6ñvÊGW&S“rr∆Fó7˜6VC÷f«6R«&WfñWs÷ÁV∆¬«&WfñWuFñ÷W#÷ÁV∆¬«&WfñWufW'6ñˆ„”«&ˆ&S÷ÁV∆¬«6Ê6Ü˜D'WGFˆ„÷ÁV∆√∞¢6ˆÁ7B7W'&VÁC“Çì”‚Fó7˜6VBbf∆ófRÇíbg7FFRÁW6W#ÚÊñC””◊VñBbg7FFRÊ7FófUFá&VC””◊Fá&VDñC∞¢gVÊ7Fñˆ‚&Vg&W6Ñ6ÜBÇó∞¢6ˆÁ7Bfñ∆&∆S÷7W'&VÁBÇì∂6ˆ÷÷VÁG2ÊÜñFFV„“fñ∆&∆S∂ñbÇfñ∆&∆Ró∂∆ˆrÁ&W∆6T6Üñ∆G&V‚Çì∑6ñvÊGW&S“rs∂ñÁWBÁf«VS“rs∑&WGW&„∑–¢6ˆÁ7B&˜w3◊7FFRÊ÷W76vW2Êfñ«FW"Ü””‚“ÁVÁ6VÁEˆBbbÇ“ÁFá&VEˆñG«≈7G&ñÊrÜ“ÁFá&VEˆñBì””’7G&ñÊráFá&VDñBííbe7G&ñÊrÜ“Ê&ˆGó«¬rríÁG&ñ“ÇííÁ6∆ñ6RÇ”ÇíÊ÷Ü””Á∞¢6ˆÁ7B&ˆGì÷6ÜEfó6ñ&∆T&ˆGíÜ“ì∞¢&WGW&‚µ7G&ñÊrÜ“ÊñBí≈7G&ñÊrÜ“ÁW6W&Ê÷W«∆“Á&ˆfñ∆W3ÚÁW6W&Ê÷W«¬t÷V÷&W"rí«vó&VEvF6Ö7ˆñ∆W$&ˆGíÜ&ˆGíí”÷ÁV∆√ÚuµvF6Ç'Gí7ˆñ∆W%“s¶&ˆGì””’tï$TEıîıUET$Uı%EïÙîÂdïDW«∆&ˆGì””’tï$TEı4Ñ$TEÙ%$ıu4U%ÙîÂdïDSÚuµvF6Ç'GíñÁfóFFñˆÂ“s¶&ˆGï”∞¢“ì∞¢6ˆÁ7BÊWáC‘•4Ù‚Á7G&ñÊvñgíá&˜w2ì∂ñbÜÊWáC””◊6ñvÊGW&Ró&WGW&„∑6ñvÊGW&S÷ÊWáC∞¢6ˆÁ7BD&˜GFˆ”÷∆ˆrÁ67&ˆ∆ƒÜVñváB÷∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÊ6∆ñVÁDÜVñváC√3#∂∆ˆrÁ&W∆6T6Üñ∆G&V‚Çì∞¢f˜"Ü6ˆÁ7B≤∆Ê÷R∆&ˆGï“ˆb&˜w2ó∂6ˆÁ7B∆ñÊS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂∆ñÊRÁ7Gñ∆RÊ775FWáC“v˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∂6ˆÁ7BvÜÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∑vÜÚÁFWáD6ˆÁFVÁC÷Ê÷R≤rs∑vÜÚÁ7Gñ∆RÊ6ˆ∆˜#“r6CCCs∂∆ñÊRÊVÊBávÜÚ∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÜ&ˆGííì∂∆ˆrÊVÊBÜ∆ñÊRì∑–¢ñbÇ&˜w2Ê∆VÊwFÇó∂6ˆÁ7BV◊Gì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6÷∆¬rì∂V◊GíÁFWáD6ˆÁFVÁC“tÊÚ÷W76vW2ñWB‚s∂∆ˆrÊVÊBÜV◊Gíì∑–¢ñbÜD&˜GFˆ“ñ∆ˆrÁ67&ˆ∆≈F˜÷∆ˆrÁ67&ˆ∆ƒÜVñváC∞¢–¢7ñÊ2gVÊ7Fñˆ‚˜7BÜ&ˆGí∆'WGFˆ‚∆6∆V#÷f«6Ró∂ñbÇ7W'&VÁBÇó«¬&ˆGíÁG&ñ“Çó«∆'WGFˆ‚ÊFó6&∆VBó&WGW&„∂6ˆÁ7B˜&ñvñÊ√÷ñÁWBÁf«VS∂vóB6VÊD6ÜD&ˆGíÜ&ˆGíÁG&ñ“Çí∆'WGFˆ‚¬Çì”Á∂ñbÜ6∆V"bfñÁWBÁf«VS””÷˜&ñvñÊ¬ññÁWBÁf«VS“rs∑&Vg&W6Ñ6ÜBÇì∑“ì∑–¢f˜&“ÊˆÁ7V&÷óC÷S”Á∂RÁ&WfVÁDFVfV«BÇì∑fˆñB˜7BÜñÁWBÁf«VR«6VÊB«G'VRì∑”∞¢ÜV'BÊˆÊ6∆ñ6≥“Çì”ÁfˆñB˜7BÇ~)⁄N˚àÚr∆ÜV'Bì∞¢gVÊ7Fñˆ‚6∆V%&WfñWrÇó∞¢&WfñWufW'6ñˆ‚≤≥∂6∆V%Fñ÷V˜WBá&WfñWuFñ÷W"ì∑&WfñWuFñ÷W#÷ÁV∆√∞¢ñbá&ˆ&Ró∑&ˆ&RÁW6RÇì∑&ˆ&RÁ7&4ˆ&¶V7C÷ÁV∆√∑&ˆ&RÁ&V÷˜fRÇì∑&ˆ&S÷ÁV∆√∑–¢ñbá&WfñWró∑&WfñWrÁvñGFÉ”∑&WfñWrÊÜVñváC”∑&WfñWrÁ&V÷˜fRÇì∑&WfñWs÷ÁV∆√∑–¢ñbá6Ê6Ü˜D'WGFˆ‚ó6Ê6Ü˜D'WGFˆ‚ÊFó6&∆VC÷f«6S∞¢–¢ñbÜÜ˜7BbbÊVƒ÷ˆFRó∞¢6ˆÁ7BÜñÁC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6÷∆¬rì∂ÜñÁBÁFWáD6ˆÁFVÁC“u&WfñWró26ñÊv∆R∆ˆ6¬g&÷R¬Ê˜BfñWvW"&V6˜&FñÊr‚óB÷í'&ñVf«íV"ñ‚‚VÁFó&R◊67&VV‚'&ˆF67B‚s∂ÜñÁBÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∂6ˆ∆˜#¢6&&#∂÷&vñ‚÷&˜GFˆ”£gÇs∞¢6Ê6Ü˜D'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑6Ê6Ü˜D'WGFˆ‚ÁGóS“v'WGFˆ‚s∑6Ê6Ü˜D'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑6Ê6Ü˜D'WGFˆ‚ÁFWáD6ˆÁFVÁC“ufñWr'&ˆF67B6Ê6Ü˜Bs∑6Ê6Ü˜D'WGFˆ‚Á7Gñ∆RÊ÷&vñ‰&˜GFˆ”“sgÇs∂÷VFñÊ&Vf˜&Rá6Ê6Ü˜D'WGFˆ‚∆ÜñÁBì∞¢6Ê6Ü˜D'WGFˆ‚ÊˆÊ6∆ñ6≥÷7ñÊ2Çì”Á∞¢6∆V%&WfñWrÇì∂6ˆÁ7BG&6≥÷vWEG&6≤Çì∂ñbÇ7W'&VÁBÇó«¬G&6∑««G&6≤Á&VGï7FFR”“v∆ófRw««G&6≤Ê◊WFVBó∑Fˆ7BÇtÊÚ7FófR67&VV‚g&÷Ró2fñ∆&∆R‚rì∑&WGW&„∑–¢6ˆÁ7BfW'6ñˆ„◊&WfñWufW'6ñˆ„∑6Ê6Ü˜D'WGFˆ‚ÊFó6&∆VC◊G'VS∞¢6ˆÁ7BfñFVÛ÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwfñFVÚrì∑&ˆ&S◊fñFVÛ∑fñFVÚÊ◊WFVC◊G'VS∑fñFVÚÁ∆ó4ñÊ∆ñÊS◊G'VS∑fñFVÚÊFó6&∆Uñ7GW&TñÂñ7GW&S◊G'VS∑fñFVÚÁ7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶fóÜVC∑vñGFÉ£É∂ÜVñváC£É∂˜6óGì£∑ˆñÁFW"÷WfVÁG3¶ÊˆÊRs∂Fñ∆ˆrÊVÊBáfñFVÚì∞¢∆WBFñ÷V˜WC∞¢G'ó∞¢fñFVÚÁ7&4ˆ&¶V7C÷ÊWr÷VFñ7G&V“Ö∑G&6µ“ì∞¢6ˆÁ7BFVF∆ñÊS÷ÊWr&ˆ÷ó6RÇÖÚ«&V¶V7Bì”Á∑Fñ÷V˜WC◊6WEFñ÷V˜WBÇÇì”Á&V¶V7BÑW'&˜"ÇtÊÚg&÷Rfñ∆&∆Rríí√3Sì∑“ì∞¢vóB&ˆ÷ó6RÁ&6RÖ≤Ü7ñÊ2Çì”Á∂vóBfñFVÚÁ∆íÇì∂ñbáfñFVÚÁ&VGï7FFS√"ñvóBÊWr&ˆ÷ó6Rá&W6ˆ«fS”ÁfñFVÚÊFDWfVÁD∆ó7FVÊW"Çv∆ˆFVFFFr«&W6ˆ«fR«∂ˆÊ6SßG'VW“íì∑“íÇí∆FVF∆ñÊU“ì∞¢ñbÇ7W'&VÁBÇó««fW'6ñˆ‚”◊&WfñWufW'6ñˆÁ«∆vWEG&6≤Çí”◊G&6∑««G&6≤Ê◊WFVG«¬fñFVÚÁfñFVıvñGFá«¬fñFVÚÁfñFVÙÜVñváBó&WGW&„∞¢6ˆÁ7B6Áf3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv6Áf2rì∂6Áf2ÁvñGFÉ‘÷FÇÊ÷ñ‚ÉCÉ«fñFVÚÁfñFVıvñGFÇì∂6Áf2ÊÜVñváC‘÷FÇÊ÷ÇÉƒ÷FÇÁ&˜VÊBÜ6Áf2ÁvñGFÇßfñFVÚÁfñFVÙÜVñváB˜fñFVÚÁfñFVıvñGFÇíì∂6Áf2ÊvWD6ˆÁFWáBÇs&BríÊG&tñ÷vRáfñFVÚ√√∆6Áf2ÁvñGFÇ∆6Áf2ÊÜVñváBì∞¢6Áf2Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬u6ñÊv∆R÷g&÷R'&ˆF67B&WfñWrrì∂6Áf2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷Ç÷ÜVñváC£3&GfÉ∂ˆ&¶V7B÷fóC¶6ˆÁFñ„∂÷&vñ‚÷&˜GFˆ”£gÇs∑&WfñWs÷6Áf3∂ÜñÁBÊgFW"Ü6Áf2ì∞¢&WfñWuFñ÷W#◊6WEFñ÷V˜WBÜ6∆V%&WfñWr√Éì∞¢÷6F6á∂ñbÜ7W'&VÁBÇíbgfW'6ñˆ„””◊&WfñWufW'6ñˆ‚óFˆ7BÇt'&ˆF67Bg&÷R6˜V∆BÊ˜B&R&WfñWvVBˆ‚FÜó2'&˜w6W"‚rì∑–¢fñÊ∆«ó∂6∆V%Fñ÷V˜WBáFñ÷V˜WBì∑fñFVÚÁW6RÇì∑fñFVÚÁ7&4ˆ&¶V7C÷ÁV∆√∑fñFVÚÁ&V÷˜fRÇì∂ñbá&ˆ&S””◊fñFVÚó&ˆ&S÷ÁV∆√∂ñbáfW'6ñˆ„””◊&WfñWufW'6ñˆ‚ó6Ê6Ü˜D'WGFˆ‚ÊFó6&∆VC÷f«6S∑–¢”∞¢–¢6ˆÁ7Bfó6ñ&ñ∆óGì“Çì”Á∂ñbÜFˆ7V÷VÁBÊÜñFFV‚ñ6∆V%&WfñWrÇì∑”∞¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«fó6ñ&ñ∆óGíì∞¢&WGW&‚∑WFFRá∑fñWvW'2∆6ˆÊÊV7FVB«G&6≤«7FGW7“ó∂ñbÜFó7˜6VBó&WGW&„∂6˜VÁBÁFWáD6ˆÁFVÁC◊fñWvW'3”÷ÁV∆√Út6ÜV6∂ñÊrfñWvW'>(
bsßfñWvW'2≤rvF6ÜñÊrs∂ñbÜÜ˜7BbbÊVƒ÷ˆFRó∂∆ófRÁFWáD6ˆÁFVÁC“G&6∑««G&6≤Á&VGï7FFR”“v∆ófRsÚ~)xÚ5DıTBsßG&6≤Ê◊WFVCÚ~)xÚU4TBs¢~)xÚƒïdRs∂6ˆÊÊV7Fñˆ‚ÁFWáD6ˆÁFVÁC“G&6∑««G&6≤Á&VGï7FFR”“v∆ófRsÚu67&VV‚6GW&R7F˜VBsßG&6≤Ê◊WFVCÚu67&VV‚6GW&RW6VBs¢Ü6ˆÊÊV7FVC”÷ÁV∆√Út6ÜV6∂ñÊr6ˆÊÊV7FñˆÁ>(
bs¶6ˆÊÊV7FVB≤r6ˆÊÊV7FVBfñWvW"r≤Ü6ˆÊÊV7FVC”””Úrs¢w2ríí≤á7FGW3Úr+rr∑7FGW3¢rrì∑÷V«6R6ˆÊÊV7Fñˆ‚ÁFWáD6ˆÁFVÁC◊7FGW7«¬t6ˆÊÊV7FñÊ~(
bs∑&Vg&W6Ñ6ÜBÇì∑“∆6∆V%&WfñWr∆Fó7˜6RÇó∂Fó7˜6VC◊G'VS∂6∆V%&WfñWrÇì∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«fó6ñ&ñ∆óGíì∑◊”∞ß–¶gVÊ7Fñˆ‚˜VÂvó&VDw&˜W÷VFñáFá&VDñB«∑vF6Ö6∆˜C÷ÁV∆¬«&VfW%67&VV„÷f«6R«fˆñ6TˆÊ«ì÷f«6R«&VfW%ÊV√÷f«6W”◊∑“ó∞¢6ˆÁ7BVñC◊7FFRÁW6W#ÚÊñC∞¢ñbÇVñG««7FFRÊ7FófUFá&VB”◊Fá&VDñBó&WGW&„∞¢ñbávó&VD6∆≈7F'FñÊw««vó&VD6∆ƒFñ∆ˆsÚÊ˜V‚ó∑Fˆ7BÇtVÊBñ˜W"Fó&V7B6∆¬&Vf˜&R¶ˆñÊñÊr∆ófR&ˆˆ“‚rì∑&WGW&„∑–¢6ˆÁ7BWÜó7FñÊs÷Fˆ7V÷VÁBÁVW'ï6V∆V7F˜"ÇvFñ∆ˆu∂FF÷w&˜W÷÷VFñ◊&ˆˆ’“rì∂ñbÜWÜó7FñÊró∂WÜó7FñÊrÊFó7F6ÑWfVÁBÜÊWrWfVÁBÇwvó&VB÷WáÊB◊&ˆˆ“ríì∑&WGW&„∑–¢6ˆÁ7BFñ∆ˆs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFñ∆ˆrrì∞¢Fñ∆ˆrÊ6∆74Ê÷S“wvó&VB÷Fñ∆ˆrs∞¢Fñ∆ˆrÊFF6WBÊw&˜W÷VFñ&ˆˆ”“rs∞¢6ˆÁ7B&ˆˆ’FóF∆S◊vF6Ö6∆˜CÚuvF6Ç'Gífˆñ6R6ÜBsß&VfW%ÊV√ÚtƒïdRÊV¬sß&VfW%67&VV„Úu67&VV‚6Ü&ñÊrsßfˆñ6TˆÊ«ìÚtw&˜Wfˆñ6Rs¢tw&˜Wfˆñ6Rb67&VV‚6Ü&ñÊrs∞¢Fñ∆ˆrÁ6WDGG&ñ'WFRÇv&ñ÷∆&V¬r«&ˆˆ’FóF∆Rì∞¢Fñ∆ˆrÊñÊÊW$ÖD‘√“s∆É#„¬ˆÉ#„«&ˆ∆S“'7FGW2#‰6ÜV6∂ñÊrf˜"&ˆˆﬁ(
c¬˜‚r∞¢s∆FóbFF◊&ˆˆ“÷÷VFñ„¬ˆFóc„∆Fób6∆73“&6&B÷7FñˆÁ2"FF◊&ˆˆ“÷6ˆÁG&ˆ«3„¬ˆFóc‚r∞¢s∆'WGFˆ‚GóS“&'WGFˆ‚"6∆73“&vÜ˜7B"FF÷WÜóB◊&ˆˆ”‰6∆˜6S¬ˆ'WGFˆ„‚s∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇvÉ"ríÁFWáD6ˆÁFVÁC◊&ˆˆ’FóF∆S∞¢6ˆÁ7B7FGW3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∑&ˆ∆S“'7FGW2%“rí∆÷VFñ÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷÷VFñ“rì∞¢6ˆÁ7B6ˆÁG&ˆ«3÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF◊&ˆˆ“÷6ˆÁG&ˆ«5“rí∆WÜóC÷Fñ∆ˆrÁVW'ï6V∆V7F˜"Çu∂FF÷WÜóB◊&ˆˆ’“rì∞¢ñbávF6Ö6∆˜Bó∞¢Fñ∆ˆrÁVW'ï6V∆V7F˜"ÇvÉ"ríÁFWáD6ˆÁFVÁC“uvF6Ç'Gífˆñ6R6ÜBs∞¢Fñ∆ˆrÁ7Gñ∆RÊ775FWáC“w˜6óFñˆ„ß&V∆FófS∂ñÁ6WC¶WFÛ∑vñGFÉ£S∂÷Ç◊vñGFÉ£S∂÷Ç÷ÜVñváC¶ÊˆÊS∂÷&vñ„£gÇ∑FFñÊs£É∂&6∂w&˜VÊC¢3ììì∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñB3#&C6VS∂&˜&FW"◊&FóW3£Çs∞¢–¢6ˆÁ7BVW'3÷ÊWr÷Çí«Fñ∆W3÷ÊWr÷Çì∞¢6ˆÁ7Bfˆñ6Ufˆ«V÷T∂Wì÷vó&VCßvF6Ç◊fˆñ6R◊fˆ«V÷S¢G∑VñG÷∆GV6¥∂Wì÷vó&VCßvF6Ç◊fˆñ6R÷GV6∂ñÊs¢G∑VñG÷∂∆WBfˆñ6Ufˆ«V÷S”∆GV6¥VÊ&∆VC◊G'VR∆GV6¥7FófS÷f«6R∆∆7Efˆñ6TC“‘ñÊfñÊóGì∞¢6ˆÁ7B&ÊGvñGFÑ∂Wì÷vó&VCßvF6Ç◊fˆñ6R÷FF◊6fW#¢G∑VñG÷∂∆WB∆˜t&ÊGvñGFÉ÷f«6S∑G'ó∂ñbávF6Ö6∆˜Bñ∆˜t&ÊGvñGFÉ÷∆ˆ6≈7F˜&vRÊvWDóFV“Ü&ÊGvñGFÑ∂Wíì””“vˆ‚s∑÷6F6á∑–¢6ˆÁ7BñÊFófñGVƒ∂Wì÷vó&VCßvF6Ç÷ñÊFófñGV¬◊fˆ«V÷S¢G∑VñG÷«GD∂Wì÷vó&VCßvF6Ç◊W6Ç◊FÚ◊F∆≥¢G∑VñG÷∂∆WBñÊFófñGV≈fˆ«V÷W3◊∑“«W6ÖFıF∆≥÷f«6R«GE&V∆V6S÷ÁV∆√∞¢ñbávF6Ö6∆˜Bó∑G'ó∂6ˆÁ7B6fVC‘•4Ù‚Á'6RÜ∆ˆ6≈7F˜&vRÊvWDóFV“ÜñÊFófñGVƒ∂Wíó«¬w∑“rì∂ñbá6fVBbgGóVˆb6fVC””“vˆ&¶V7Brbb'&íÊó4'&íá6fVBíññÊFófñGV≈fˆ«V÷W3◊6fVC∑W6ÖFıF∆≥÷∆ˆ6≈7F˜&vRÊvWDóFV“áGD∂Wíì””“vˆ‚s∑÷6F6á∑◊–¢gVÊ7Fñˆ‚÷V÷&W%fˆ«V÷RÜVÁG'íó∂6ˆÁ7B„÷ñÊFófñGV≈fˆ«V÷W5∂VÁG'íÁW6W$ñE”∑&WGW&‚GóVˆb„””“vÁV÷&W"rbdÁV÷&W"Êó4fñÊóFRÜ‚ìÙ÷FÇÊ÷ÇÉƒ÷FÇÊ÷ñ‚É∆‚íì£∑–¢gVÊ7Fñˆ‚«î÷V÷&W%fˆ«V÷RÜVÁG'íó∂ñbÇvF6Ö6∆˜G«¬VÁG'íÁ∆ñW'«∆VÁG'íÁ6V∆bó&WGW&„∂6ˆÁ7Bvñ„◊fˆñ6Ufˆ«V÷R¶÷V÷&W%fˆ«V÷RÜVÁG'íì∑G'ó∂VÁG'íÁ∆ñW"Áfˆ«V÷S÷vñ„∂VÁG'íÁ∆ñW"Ê◊WFVC÷vñ„”””∑÷6F6á∑◊–¢gVÊ7Fñˆ‚6fT÷V÷&W%fˆ«V÷RÜVÁG'í«f«VRó∂ñbÇVÁG'íÁW6W$ñBó&WGW&„∂ñÊFófñGV≈fˆ«V÷W5∂VÁG'íÁW6W$ñE”◊f«VS∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“ÜñÊFófñGVƒ∂Wíƒ•4Ù‚Á7G&ñÊvñgíÜñÊFófñGV≈fˆ«V÷W2íì∑÷6F6á∑÷f˜"Ü6ˆÁ7B˜FÜW"ˆbFñ∆W2Áf«VW2ÇíññbÜ˜FÜW"ÁW6W$ñC””÷VÁG'íÁW6W$ñBó∂ñbÜ˜FÜW"Áfˆ«V÷U6∆ñFW"ñ˜FÜW"Áfˆ«V÷U6∆ñFW"Áf«VS’7G&ñÊrÑ÷FÇÁ&˜VÊBáf«VR£íì∂ñbÜ˜FÜW"Ê◊WFT'WGFˆ‚ñ˜FÜW"Ê◊WFT'WGFˆ‚ÁFWáD6ˆÁFVÁC◊f«VS”””ÚuVÊ◊WFRs¢t◊WFRs∂«î÷V÷&W%fˆ«V÷RÜ˜FÜW"ì∑◊–¢gVÊ7Fñˆ‚V&∆ó6ÑGV6∂ñÊrÜ7FófRó∞¢ñbÇvF6Ö6∆˜G«∆7FófS””÷GV6¥7FófRó&WGW&„∞¢GV6¥7FófS÷7FófS∑vF6Ö6∆˜BÊFó7F6ÑWfVÁBÜÊWr7W7Fˆ‘WfVÁBÇwvó&VB◊vF6Ç◊fˆñ6R◊7V∂ñÊrr«∂FWFñ√¶7FófW“íì∞¢–¢ñbávF6Ö6∆˜Bó∞¢G'ó∂GV6¥VÊ&∆VC÷∆ˆ6≈7F˜&vRÊvWDóFV“ÜGV6¥∂Wíí”“vˆfbs∑÷6F6á∑–¢G'ó∂6ˆÁ7Bc÷∆ˆ6≈7F˜&vRÊvWDóFV“áfˆñ6Ufˆ«V÷T∂Wíì∂ñbáb”÷ÁV∆¬bdÁV÷&W"Êó4fñÊóFRÑÁV÷&W"ábííófˆñ6Ufˆ«V÷S‘÷FÇÊ÷ÇÉƒ÷FÇÊ÷ñ‚ÉƒÁV÷&W"ábííì∑÷6F6á∑–¢6ˆÁ7B∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆&V¬rì∂∆&V¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£GÇs∂∆&V¬ÁFWáD6ˆÁFVÁC“ufˆñ6Rfˆ«V÷Rs∞¢6ˆÁ7B6∆ñFW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñÁWBrì∑6∆ñFW"ÁGóS“w&ÊvRs∑6∆ñFW"Ê÷ñ„“ss∑6∆ñFW"Ê÷É“ss∑6∆ñFW"Áf«VS’7G&ñÊrÑ÷FÇÁ&˜VÊBáfˆñ6Ufˆ«V÷R£íì∑6∆ñFW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬ufˆñ6Rfˆ«V÷Rrì∑6∆ñFW"Á7Gñ∆RÊf∆WÉ“ss∂∆&V¬ÊVÊBá6∆ñFW"ì∂Fñ∆ˆrÊñÁ6W'D&Vf˜&RÜ∆&V¬∆÷VFñì∞¢6∆ñFW"ÊˆÊñÁWC“Çì”Á∑fˆñ6Ufˆ«V÷S‘ÁV÷&W"á6∆ñFW"Áf«VRíÛ∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“áfˆñ6Ufˆ«V÷T∂Wí≈7G&ñÊráfˆñ6Ufˆ«V÷Ríì∑÷6F6á∑÷f˜"Ü6ˆÁ7BVÁG'íˆbFñ∆W2Áf«VW2Çíñ«î÷V÷&W%fˆ«V÷RÜVÁG'íì∑”∞¢6ˆÁ7BGV6¥∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆&V¬rì∂GV6¥∆&V¬Ê6∆74Ê÷S“v÷WFs∂GV6¥∆&V¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∑FFñÊs£GÇs∞¢6ˆÁ7BGV6µFˆvv∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñÁWBrì∂GV6µFˆvv∆RÁGóS“v6ÜV6∂&˜Çs∂GV6µFˆvv∆RÊ6ÜV6∂VC÷GV6¥VÊ&∆VC∂GV6¥∆&V¬ÊVÊBÜGV6µFˆvv∆R∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇt∆˜vW"÷˜fñRfˆ«V÷RvÜV‚V˜∆R7V≤ríì∂Fñ∆ˆrÊñÁ6W'D&Vf˜&RÜGV6¥∆&V¬∆÷VFñì∞¢GV6µFˆvv∆RÊˆÊ6ÜÊvS“Çì”Á∂GV6¥VÊ&∆VC÷GV6µFˆvv∆RÊ6ÜV6∂VC∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“ÜGV6¥∂Wí∆GV6¥VÊ&∆VCÚvˆ‚s¢vˆfbrì∑÷6F6á∑÷ñbÇGV6¥VÊ&∆VBó∂∆7Efˆñ6TC“‘ñÊfñÊóGì∑V&∆ó6ÑGV6∂ñÊrÜf«6Rì∑◊”∞¢6ˆÁ7BFF∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆&V¬rì∂FF∆&V¬Ê6∆74Ê÷S“v÷WFs∂FF∆&V¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∑FFñÊs£GÇs∂6ˆÁ7BFFFˆvv∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñÁWBrì∂FFFˆvv∆RÁGóS“v6ÜV6∂&˜Çs∂FFFˆvv∆RÊ6ÜV6∂VC÷∆˜t&ÊGvñGFÉ∂FF∆&V¬ÊVÊBÜFFFˆvv∆R∆Fˆ7V÷VÁBÊ7&VFUFWáDÊˆFRÇufˆñ6RFF6fW"ríì∂Fñ∆ˆrÊñÁ6W'D&Vf˜&RÜFF∆&V¬∆÷VFñì∞¢FFFˆvv∆RÊˆÊ6ÜÊvS“Çì”Á∂∆˜t&ÊGvñGFÉ÷FFFˆvv∆RÊ6ÜV6∂VC∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“Ü&ÊGvñGFÑ∂Wí∆∆˜t&ÊGvñGFÉÚvˆ‚s¢vˆfbrì∑÷6F6á∑÷f˜"Ü6ˆÁ7BVW"ˆbVW'2Áf«VW2ÇíófˆñB«ïfˆñ6T&ÊGvñGFÇáVW"ì∑”∞¢–¢÷VFñÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶w&ñC∂w&ñB◊FV◊∆FR÷6ˆ«V÷Á3ß&WVBÜWFÚ÷fóB∆÷ñÊ÷ÇÜ÷ñ‚ÉCÇ√Rí√g"íì∂v£áÉ∂∆ñv‚÷óFV◊3ß7F'Bs∞¢∆WB6W76ñˆ„÷ÁV∆¬«7G&V”÷ÁV∆¬«Fñ÷W#÷ÁV∆¬∆7W'6˜#”«ˆ∆∆ñÊs÷f«6R∆Fó7˜6VC÷f«6R«fˆñ6T6ˆÁFWáC÷ÁV∆¬«7V∂W%Fñ÷W#÷ÁV∆¬«67&VVÂ7G&V”÷ÁV∆¬«6Ü&ñÊs÷f«6R∆÷ñÊì÷f«6R∆÷ñ46ˆÁG&ˆ√÷ÁV∆¬«&ˆˆ‘fñ«W&W3”«67&VVÂ&W7V÷S÷ÁV∆¬∆∆ófU7FvS÷ÁV∆¬∆∆ófUfñWvW$6˜VÁC÷ÁV∆¬«ÊV≈7FFS“wfñWvW"r«ÊVƒ∂ñÊC÷ÁV∆¬«ÊVƒ6ˆÜ˜7C÷f«6R«ÊV≈Tì÷ÁV∆¬«ÊV≈&WfñWs÷ÁV∆¬«ÊVƒ'W7ì÷f«6R«ÊV≈6ñvÊGW&S“rr«ÊV≈V˜∆S’µ”∞¢6ˆÁ7B&#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∂&"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬t7FófRw&˜W&ˆˆ“rì∂&"Á7Gñ∆RÊ775FWáC“w˜6óFñˆ„¶fóÜVC∂ñÁ6WB÷ñÊ∆ñÊS£áÉ∂&˜GFˆ”¶6∆2ÉsgÇ≤VÁbá6fR÷&V÷ñÁ6WB÷&˜GFˆ“√Çíì∑¢÷ñÊFWÉ£∂Fó7∆ì¶ÊˆÊS∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£áÉ∑FFñÊs£áÇ'É∂&6∂w&˜VÊC¢3ììì∂6ˆ∆˜#¢6ffc∂&˜&FW#£Ç6ˆ∆ñB3#&C6VS∂&˜&FW"◊&FóW3£GÉ∂&˜Ç◊6ÜF˜s£GÇáÇ3#∂÷Ç◊vñGFÉ£S#É∂÷&vñ‚÷ñÊ∆ñÊS¶WFÚs∞¢6ˆÁ7BWáÊC÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂WáÊBÁGóS“v'WGFˆ‚s∂WáÊBÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂WáÊBÁ7Gñ∆RÊ775FWáC“vf∆WÉ£∑FWáB÷∆ñv„¶∆VgC∂÷ñ‚◊vñGFÉ£∂˜fW&f∆˜r◊w&¶ÁóvÜW&Rs∞¢6ˆÁ7B◊WFS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂◊WFRÁGóS“v'WGFˆ‚s∂◊WFRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂◊WFRÊÜñFFV„◊G'VS∞¢6ˆÁ7B∆VfS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂∆VfRÁGóS“v'WGFˆ‚s∂∆VfRÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂∆VfRÁ7Gñ∆RÊ6ˆ∆˜#“r6fccsís∂∆VfRÁFWáD6ˆÁFVÁC“t∆VfRs∂&"ÊVÊBÜWáÊB∆◊WFR∆∆VfRì∞¢gVÊ7Fñˆ‚ñÁD&"Çó∞¢WáÊBÁFWáD6ˆÁFVÁC“á6W76ñˆ„ÚÊ÷ˆFS””“wÊV¬sÚtƒïdRÊV¬sß6W76ñˆ„ÚÊ÷ˆFS””“v∆ófRsÚu67&VV‚6Ü&ñÊrs¢tw&˜Wfˆñ6Rrí≤r+rr∑7FGW2ÁFWáD6ˆÁFVÁB≤r+rWáÊBs∞¢6ˆÁ7B÷ñ3◊7G&V”ÚÊvWDVFñıG&6∑2Çï≥”∂◊WFRÊÜñFFV„“÷ñ3∂◊WFRÁFWáD6ˆÁFVÁC÷÷ñ3ÚÊVÊ&∆VCÚt◊WFRs¢uVÊ◊WFRs∂◊WFRÁ6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÇ÷ñ2bb÷ñ2ÊVÊ&∆VBíì∂∆VfRÁFWáD6ˆÁFVÁC◊6W76ñˆ„ÚÊÜ˜7C””◊VñCÚtVÊB&ˆˆ“s¢t∆VfRs∞¢–¢6ˆÁ7B&$ˆ'6W'fW#÷ÊWr◊WFFñˆ‰ˆ'6W'fW"áñÁD&"ì∂&$ˆ'6W'fW"Êˆ'6W'fRá7FGW2«∂6Üñ∆D∆ó7CßG'VR∆6Ü&7FW$FFßG'VR«7V'G&VSßG'VW“ì∞¢gVÊ7Fñˆ‚÷ñÊñ÷ó¶RÇó∞¢ñbávF6Ö6∆˜G«∆÷ñÊó«¬6W76ñˆÁ«¬∆ófRÇíó&WGW&„∞¢∆ófU7FvSÚÊ6∆V%&WfñWrÇì∂Fñ∆ˆrÊ6∆˜6RÇì∂Fñ∆ˆrÁ6Ü˜rÇì∂Fñ∆ˆrÁ7Gñ∆RÊFó7∆ì“vÊˆÊRs∂÷ñÊì◊G'VS∂&"Á7Gñ∆RÊFó7∆ì“vf∆WÇs∑ñÁD&"Çì∞¢–¢gVÊ7Fñˆ‚&W7F˜&RÇó∞¢ñbÇ÷ñÊó«¬∆ófRÇíó&WGW&„∞¢&"Á7Gñ∆RÊFó7∆ì“vÊˆÊRs∂Fñ∆ˆrÁ7Gñ∆RÁ&V÷˜fU&˜W'GíÇvFó7∆írì∂Fñ∆ˆrÊ6∆˜6RÇì∂Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∂÷ñÊì÷f«6S∞¢–¢WáÊBÊˆÊ6∆ñ6≥◊&W7F˜&S∂◊WFRÊˆÊ6∆ñ6≥“Çì”Á∂÷ñ46ˆÁG&ˆ√ÚÊ6∆ñ6≤Çì∑ñÁD&"Çì∑”∂∆VfRÊˆÊ6∆ñ6≥“Çì”Á∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑”∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çwvó&VB÷WáÊB◊&ˆˆ“r«&W7F˜&Rì∞¢ñbÇvF6Ö6∆˜Bñ÷˜VÁEvó&VD∆ófT7FófóGï&˜rÜ&"¬vw&˜W◊&ˆˆ“rì∞¢gVÊ7Fñˆ‚Fñ∆Tf˜"ÜñB∆Ê÷R«W6W$ñBó∞¢ñbáFñ∆W2ÊÜ2ÜñBíó&WGW&‚Fñ∆W2ÊvWBÜñBì∞¢6ˆÁ7BFñ∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑Fñ∆RÁ7Gñ∆RÊ775FWáC“v÷ñ‚◊vñGFÉ£∑FFñÊs£áÉ∂&˜&FW#£Ç6ˆ∆ñB3333∂&˜&FW"◊&FóW3£É∂&6∂w&˜VÊC¢3∑FWáB÷∆ñv„¶6VÁFW"s∞¢6ˆÁ7BfF#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂fF"Á7Gñ∆RÊ775FWáC“wvñGFÉ£C'É∂ÜVñváC£C'É∂÷&vñ„£WFÚGÉ∂Fó7∆ì¶w&ñC∑∆6R÷óFV◊3¶6VÁFW#∂&˜&FW"◊&FóW3£SS∂˜fW&f∆˜s¶ÜñFFV„∂&6∂w&˜VÊC¢3##"s∂fF"ÁFWáD6ˆÁFVÁC“urs∞¢6ˆÁ7BFóF∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∑FóF∆RÁFWáD6ˆÁFVÁC÷Ê÷S∑FóF∆RÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∂˜fW&f∆˜r◊w&¶ÁóvÜW&S∂fˆÁB◊6ó¶S¢„ÉW&V“s∞¢6ˆÁ7BñÊFñ6F˜#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwrì∂ñÊFñ6F˜"Ê6∆74Ê÷S“v÷WFs∂ñÊFñ6F˜"ÁFWáD6ˆÁFVÁC“t6ˆÊÊV7FñÊ~(
bs∂ñÊFñ6F˜"Á7Gñ∆RÊ÷&vñ„“sGÇs∞¢Fñ∆RÊVÊBÜfF"«FóF∆R∆ñÊFñ6F˜"ì∂÷VFñÊVÊBáFñ∆Rì∞¢6ˆÁ7BVÁG'ì◊∑Fñ∆R∆fF"«FóF∆R∆ñÊFñ6F˜"«6˜W&6S¶ÁV∆¬∆Ê«ó6W#¶ÁV∆¬«6◊∆W3¶ÁV∆¬«G&6≥¶ÁV∆¬«∆ñW#¶ÁV∆¬«V≥£«W6W$ñB«6V∆c¶ñC””“w6V∆bw”∞¢ñbávF6Ö6∆˜BbfñB”“w6V∆brbgW6W$ñBó∞¢6ˆÁ7B∆&V√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv∆&V¬rì∂∆&V¬Ê6∆74Ê÷S“v÷WFs∂∆&V¬ÁFWáD6ˆÁFVÁC“tñÊFófñGV¬fˆ«V÷Rs∂∆&V¬Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∂÷&vñ‚◊F˜£gÇs∞¢6ˆÁ7B6∆ñFW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñÁWBrì∑6∆ñFW"ÁGóS“w&ÊvRs∑6∆ñFW"Ê÷ñ„“ss∑6∆ñFW"Ê÷É“ss∑6∆ñFW"Áf«VS’7G&ñÊrÑ÷FÇÁ&˜VÊBÜ÷V÷&W%fˆ«V÷RÜVÁG'íí£íì∑6∆ñFW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r¬ufˆñ6Rfˆ«V÷Rf˜"r∂Ê÷Rì∑6∆ñFW"Á7Gñ∆RÁvñGFÉ“sRs∂∆&V¬ÊVÊBá6∆ñFW"ì∞¢6ˆÁ7B◊WFT'WGFˆ„÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂◊WFT'WGFˆ‚ÁGóS“v'WGFˆ‚s∂◊WFT'WGFˆ‚Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂◊WFT'WGFˆ‚ÁFWáD6ˆÁFVÁC÷÷V÷&W%fˆ«V÷RÜVÁG'íì”””ÚuVÊ◊WFRs¢t◊WFRs∞¢∆WB&Wfñ˜W3÷÷V÷&W%fˆ«V÷RÜVÁG'íó«√∑6∆ñFW"ÊˆÊñÁWC“Çì”Á∂6ˆÁ7Bf«VS‘ÁV÷&W"á6∆ñFW"Áf«VRíÛ∂ñbáf«VS„ó&Wfñ˜W3◊f«VS∑6fT÷V÷&W%fˆ«V÷RÜVÁG'í«f«VRì∑”∞¢◊WFT'WGFˆ‚ÊˆÊ6∆ñ6≥“Çì”Á∂6ˆÁ7Bf«VS÷÷V÷&W%fˆ«V÷RÜVÁG'íì∂ñbáf«VS„ó∑&Wfñ˜W3◊f«VS∑6fT÷V÷&W%fˆ«V÷RÜVÁG'í√ì∑÷V«6R6fT÷V÷&W%fˆ«V÷RÜVÁG'í«&Wfñ˜W2ì∑”∞¢VÁG'íÁfˆ«V÷U6∆ñFW#◊6∆ñFW#∂VÁG'íÊ◊WFT'WGFˆ„÷◊WFT'WGFˆ„∑Fñ∆RÊVÊBÜ∆&V¬∆◊WFT'WGFˆ‚ì∞¢–¢Fñ∆W2Á6WBÜñB∆VÁG'íì∞¢ñbáW6W$ñBófˆñB6"Êg&ˆ“Çw&ˆfñ∆W2ríÁ6V∆V7BÇwW6W&Ê÷R∆fF%˜W&¬ríÊWÇvñBr«W6W$ñBíÊ÷ñ&U6ñÊv∆RÇíÁFÜV‚Çá∂FF“ì”Á∞¢ñbÇFñ∆RÊó46ˆÊÊV7FVG«¬FFó&WGW&„∞¢ñbÜFFÁW6W&Ê÷RóFóF∆RÁFWáD6ˆÁFVÁC÷FFÁW6W&Ê÷R≤ÜñC””“w6V∆bsÚráñ˜Rís¢rrì∞¢ñbÜFFÊfF%˜W&¬ó∂6ˆÁ7Bñ÷vS÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvñ÷rrì∂ñ÷vRÁ7&3÷FFÊfF%˜W&√∂ñ÷vRÊ«C“rs∂ñ÷vRÁ7Gñ∆RÊ775FWáC“wvñGFÉ£S∂ÜVñváC£S∂ˆ&¶V7B÷fóC¶6˜fW"s∂fF"Á&W∆6T6Üñ∆G&V‚Üñ÷vRì∑–¢“íÊ6F6ÇÇÇì”Á∑“ì∞¢&WGW&‚VÁG'ì∞¢–¢gVÊ7Fñˆ‚vF6Ö7V∂W"ÜVÁG'í«6˜W&6U7G&V“ó∞¢ñbÇ6˜W&6U7G&V”ÚÊvWDVFñıG&6∑2ÇíÊ∆VÊwFá«¬fˆñ6T6ˆÁFWáBó&WGW&„∞¢G'ó∞¢VÁG'íÁ6˜W&6SÚÊFó66ˆÊÊV7BÇì∂VÁG'íÁ6˜W&6S◊fˆñ6T6ˆÁFWáBÊ7&VFT÷VFñ7G&V’6˜W&6Rá6˜W&6U7G&V“ì∞¢VÁG'íÊÊ«ó6W#◊fˆñ6T6ˆÁFWáBÊ7&VFTÊ«ó6W"Çì∂VÁG'íÊÊ«ó6W"ÊfgE6ó¶S”#Sc∂VÁG'íÁ6◊∆W3÷ÊWrVñÁCÑ'&íÉ#Sbì∞¢VÁG'íÁ6˜W&6RÊ6ˆÊÊV7BÜVÁG'íÊÊ«ó6W"ì∂VÁG'íÁG&6≥◊6˜W&6U7G&V“ÊvWDVFñıG&6∑2Çï≥”∞¢÷6F6á∑–¢–¢gVÊ7Fñˆ‚WFFU7V∂W'2Çó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢∆WB6ˆ÷VˆÊU7V∂ñÊs÷f«6S∞¢f˜"Ü6ˆÁ7B∂ñB∆VÁG'ï“ˆbFñ∆W2ó∞¢∆WB∆WfV√”∞¢ñbÜVÁG'íÊÊ«ó6W"bgfˆñ6T6ˆÁFWáCÚÁ7FFS””“w'VÊÊñÊrrbfVÁG'íÁG&6≥ÚÊVÊ&∆VBbbVÁG'íÁG&6≤Ê◊WFVBó∞¢VÁG'íÊÊ«ó6W"ÊvWD'óFUFñ÷TFˆ÷ñ‰FFÜVÁG'íÁ6◊∆W2ì∞¢f˜"Ü6ˆÁ7B6◊∆RˆbVÁG'íÁ6◊∆W2ñ∆WfV¬≥“á6◊∆R”#Çí¢£#∞¢∆WfV√‘÷FÇÁ7'BÜ∆WfV¬ˆVÁG'íÁ6◊∆W2Ê∆VÊwFÇíÛ#É∞¢–¢VÁG'íÁV≥‘÷FÇÊ÷ÇÜ∆WfV¬∆VÁG'íÁV≤¢„s"ì∞¢6ˆÁ7B7V∂ñÊs÷VÁG'íÁV≥‚„#S∞¢ñbá7V∂ñÊrbfVÁG'íÁG&6≥ÚÊVÊ&∆VBbbVÁG'íÁG&6≤Ê◊WFVBbbÜñC””“w6V∆bw«¬áfˆñ6Ufˆ«V÷R¶÷V÷&W%fˆ«V÷RÜVÁG'íì„bbVÁG'íÁ∆ñW#ÚÊ◊WFVBííó6ˆ÷VˆÊU7V∂ñÊs◊G'VS∞¢VÁG'íÁFñ∆RÁ7Gñ∆RÊ&˜&FW$6ˆ∆˜#◊7V∂ñÊsÚr66Sc3Rs¢r3332s∞¢ñbá6W76ñˆ„ÚÊ÷ˆFS””“wÊV¬ró∂VÁG'íÊñÊFñ6F˜"ÁFWáD6ˆÁFVÁC÷VÁG'íÁÊV≈&ˆ∆W«¬ÜVÁG'íÁ6V∆cÚá6W76ñˆ‚ÊÜ˜7C””◊VñCÚtÜ˜7BsßÊVƒ6ˆÜ˜7CÚt6Ú÷Ü˜7Bs¢twVW7Brì¢twVW7Brì∂6ˆÁFñÁVS∑–¢ñbÜVÁG'íÁ6V∆bbg6W76ñˆ„ÚÊ÷ˆFS””“v∆ófRró∂6ˆÁ7BG&6≥◊67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥”∂VÁG'íÊñÊFñ6F˜"ÁFWáD6ˆÁFVÁC“6Ü&ñÊw««G&6≥ÚÁ&VGï7FFS””“vVÊFVBsÚu67&VV‚6Ü&ñÊr7F˜VBsßG&6≥ÚÊ◊WFVCÚu67&VV‚6Ü&ñÊrW6VBs¢u6Ü&ñÊrñ˜W"67&VV‚s∑÷V«6RVÁG'íÊñÊFñ6F˜"ÁFWáD6ˆÁFVÁC÷VÁG'íÁG&6≤bbVÁG'íÁG&6≤ÊVÊ&∆VCÚt÷ñ2ˆfbsß7V∂ñÊsÚu7V∂ñÊrs¶VÁG'íÁG&6≥Út6ˆÊÊV7FVBs¶VÁG'íÁ∆ñW#Út6ˆÊÊV7FVBs¢t6ˆÊÊV7FñÊ~(
bs∞¢–¢ñbávF6Ö6∆˜Bó∂6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∂ñbÜGV6¥VÊ&∆VBbg6ˆ÷VˆÊU7V∂ñÊrñ∆7Efˆñ6TC÷Ê˜s∑V&∆ó6ÑGV6∂ñÊrÜGV6¥VÊ&∆VBbfÊ˜r÷∆7Efˆñ6TC√ÉSì∑–¢–¢gVÊ7Fñˆ‚&V÷˜fUFñ∆RÜñBó∞¢6ˆÁ7BVÁG'ì◊Fñ∆W2ÊvWBÜñBì∂ñbÇVÁG'íó&WGW&„∞¢VÁG'íÁ6˜W&6SÚÊFó66ˆÊÊV7BÇì∂6∆˜6Uvó&VE67&VVÂ&WfñWuïÜVÁG'íÁ∆ñW"ì∂VÁG'íÁFñ∆RÁ&V÷˜fRÇì∑Fñ∆W2ÊFV∆WFRÜñBì∞¢–¢6ˆÁ7B∆ófS“Çì”‚Fó7˜6VBbfFñ∆ˆrÊó46ˆÊÊV7FVBbfFñ∆ˆrÊ˜V‚bg7FFRÁW6W#ÚÊñC””◊VñBbbÇÇvF6Ö6∆˜Bbb6W76ñˆ‚ó««7FFRÊ7FófUFá&VC””◊Fá&VDñBì∞¢6ˆÁ7B&WVW7C÷7ñÊ2Ü7Fñˆ‚∆&w3◊∑“ì”Á∞¢6ˆÁ7B∂FF∆W'&˜'”÷vóB6"Á'2Çv6ÜEˆ÷VFñ˜&ˆˆ“r«∑˜Fá&VCßFá&VDñB«ˆ7Fñˆ„¶7Fñˆ‚¬‚‚Ê&w7“ì∞¢ñbÜW'&˜"óFá&˜rW'&˜#∞¢&WGW&‚FF∞¢”∞¢6ˆÁ7B'WGFˆ„“Ü∆&V¬∆7Fñˆ‚ì”Á∞¢6ˆÁ7B6ˆÁG&ˆ√÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∞¢6ˆÁG&ˆ¬ÁGóS“v'WGFˆ‚s∂6ˆÁG&ˆ¬Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂6ˆÁG&ˆ¬ÁFWáD6ˆÁFVÁC÷∆&V√∂6ˆÁG&ˆ¬ÊˆÊ6∆ñ6≥÷7Fñˆ„∞¢6ˆÁG&ˆ«2ÊVÊBÜ6ˆÁG&ˆ¬ì∑&WGW&‚6ˆÁG&ˆ√∞¢”∞¢6ˆÁ7B&ˆˆ’&WVW7C“Ü7Fñˆ‚∆&w3◊∑“ì”Á&WVW7BÜ7Fñˆ‚«∑ˆ6ˆÊÊV7Fñˆ„ß6W76ñˆ‚Ê6ˆÊÊV7Fñˆ‚¬‚‚Ê&w7“ì∞¢gVÊ7Fñˆ‚G&˜VW"ÜñBó∞¢6ˆÁ7BVW#◊VW'2ÊvWBÜñBì∞¢ñbÇVW"ó&WGW&„∞¢VW'2ÊFV∆WFRÜñBì∞¢6∆V%Fñ÷V˜WBáVW"Á&WG'ïFñ÷W"ì∑VW"Á2Ê6∆˜6RÇì∞¢VW"Á∆ñW#ÚÁ&V÷˜fRÇì∑&V÷˜fUFñ∆RÜñBì∞¢–¢gVÊ7Fñˆ‚6∆VÁWÇó∞¢ñbÜFó7˜6VBó&WGW&„∞¢Fó7˜6VC◊G'VS∞¢∆ófU7FvSÚÊFó7˜6RÇì∂∆ófU7FvS÷ÁV∆√∂FV∆WFRFñ∆ˆrÊFF6WBÁvó&VD&˜fVD∆ófUÊV√∂FV∆WFRFñ∆ˆrÊFF6WBÁvó&VD∆ófU7F'C∞¢GE&V∆V6SÚ‚Çì∞¢V&∆ó6ÑGV6∂ñÊrÜf«6Rì∞¢Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆6∆VÁWì∂&$ˆ'6W'fW"ÊFó66ˆÊÊV7BÇì∂&"Á&V÷˜fRÇì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW%&ˆˆ“ì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwvW6Ü˜rr«&V6˜fW%&ˆˆ“ì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çvfˆ7W2r«&V6˜fW%&ˆˆ“ì∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW%&ˆˆ“ì∂6∆V$ñÁFW'f¬áFñ÷W"ì∂6∆V$ñÁFW'f¬á7V∂W%Fñ÷W"ì∑fˆñBfˆñ6T6ˆÁFWáCÚÊ6∆˜6RÇíÊ6F6ÇÇÇì”Á∑“ì∞¢f˜"Ü6ˆÁ7BñBˆbVW'2Ê∂Wó2ÇíñG&˜VW"ÜñBì∑&V÷˜fUFñ∆RÇw6V∆brì∑67&VVÂ7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢ñbá6W76ñˆ‚bg7FFRÁW6W#ÚÊñC””◊VñBófˆñB&ˆˆ’&WVW7BÇv∆VfRríÊ6F6ÇÇÇì”Á∑“ì∞¢Fñ∆ˆrÁ&V÷˜fRÇì∞¢–¢gVÊ7Fñˆ‚FE∆ñW"áfñFVÚ∆∆&V¬∆VÁG'íó∞¢6ˆÁ7B∆ñW#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBáfñFVÛÚwfñFVÚs¢vVFñÚrì∞¢∆ñW"ÊWF˜∆ì◊G'VS∑∆ñW"Á∆ó4ñÊ∆ñÊS◊G'VS∑∆ñW"Ê6ˆÁG&ˆ«3◊G'VS∞¢ñbávF6Ö6∆˜Bó∆ñW"Ê6ˆÁG&ˆ«3÷f«6S∞¢∆ñW"Á6WDGG&ñ'WFRÇv&ñ÷∆&V¬r∆∆&V¬ì∞¢∆ñW"Á7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷Ç÷ÜVñváC£CVGfÉ∂÷&vñ„£áÇs∞¢VÁG'íÁ∆ñW#◊∆ñW#∂«î÷V÷&W%fˆ«V÷RÜVÁG'íì∂VÁG'íÁFñ∆RÊVÊBá∆ñW"ì∞¢ñbáfñFVÚbbVÁG'íÁ6V∆bó∞¢6ˆÁ7Bó÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∑óÁGóS“v'WGFˆ‚s∑óÊ6∆74Ê÷S“vvÜ˜7B6÷∆¬s∑óÁFWáD6ˆÁFVÁC“uñ7GW&Rñ‚ñ7GW&Rs∞¢óÊˆÊ6∆ñ6≥“Çì”ÁfˆñBFˆvv∆Uvó&VE67&VVÂ&WfñWuïá∆ñW"ì∞¢ñbá6W76ñˆ„ÚÊ÷ˆFS””“wÊV¬róóÊFF6WBÁÊV≈ó“wG'VRs∞¢VÁG'íÁFñ∆RÊVÊBáóì∞¢–¢&WGW&‚∆ñW#∞¢–¢7ñÊ2gVÊ7Fñˆ‚6ñvÊ¬áVW"∆∂ñÊB«ñ∆ˆBó∞¢ñbÜ∆ófRÇíbgVW'2ÊvWBáVW"ÊñBì””◊VW"ñvóB&ˆˆ’&WVW7BÇw6ñvÊ¬r«∑˜VW#ßVW"ÊñB«ˆ∂ñÊC¶∂ñÊB«˜ñ∆ˆCßñ∆ˆG“ì∞¢–¢7ñÊ2gVÊ7Fñˆ‚«ïfˆñ6T&ÊGvñGFÇáVW"ó∞¢ñbÇvF6Ö6∆˜G«¬∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∞¢f˜"Ü6ˆÁ7B6VÊFW"ˆbVW"Á2ÊvWE6VÊFW'2Çíó∞¢ñbá6VÊFW"ÁG&6≥ÚÊ∂ñÊB”“vVFñÚw«¬6VÊFW"Á6WE&÷WFW'2ñ6ˆÁFñÁVS∞¢G'ó∂6ˆÁ7B&◊3◊6VÊFW"ÊvWE&÷WFW'2Çì∂ñbÇ&◊2ÊVÊ6ˆFñÊw3ÚÊ∆VÊwFÇñ6ˆÁFñÁVS∂f˜"Ü6ˆÁ7BVÊ6ˆFñÊrˆb&◊2ÊVÊ6ˆFñÊw2ó∂ñbÜ∆˜t&ÊGvñGFÇñVÊ6ˆFñÊrÊ÷Ñ&óG&FS”#∂V«6RFV∆WFRVÊ6ˆFñÊrÊ÷Ñ&óG&FS∑÷vóB6VÊFW"Á6WE&÷WFW'2á&◊2ì∑÷6F6á∑–¢–¢–¢gVÊ7Fñˆ‚ÊVƒ&˜fVBÇó∑&WGW&‚6W76ñˆ„ÚÊ÷ˆFS””“wÊV¬rbgÊV≈7FFS””“v&˜fVBs∑–¢gVÊ7Fñˆ‚ÊVƒ'WGFˆ‚á&VÁB∆∆&V¬∆ÜÊF∆W"∆6ˆÁ6VÁC÷f«6Ró∂6ˆÁ7B#÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇv'WGFˆ‚rì∂"ÁGóS“v'WGFˆ‚s∂"Ê6∆74Ê÷S“vvÜ˜7B6÷∆¬s∂"ÁFWáD6ˆÁFVÁC÷∆&V√∂"ÊˆÊ6∆ñ6≥÷ÜÊF∆W#∂ñbÜ6ˆÁ6VÁBñ"ÊFF6WBÁvó&VEfñFVÙ6ˆÁ6VÁC“wG'VRs∑&VÁBÊVÊBÜ"ì∑&WGW&‚#∑–¢7ñÊ2gVÊ7Fñˆ‚7ñÊ5ÊV≈G&6∑2áVW"ó∞¢ñbÇ∆ófRÇó««6W76ñˆ„ÚÊ÷ˆFR”“wÊV¬w««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∞¢f˜"Ü6ˆÁ7BG"ˆbVW"Á2ÊvWEG&Á66VófW'2Çíó∞¢6ˆÁ7B∂ñÊC◊G"Á&V6VófW"ÁG&6≤Ê∂ñÊC∞¢6ˆÁ7BG&6≥◊ÊVƒ&˜fVBÇì˜7G&V”ÚÊvWEG&6∑2ÇíÊfñÊBáC”ÁBÊ∂ñÊC””÷∂ñÊBbgBÁ&VGï7FFS””“v∆ófRró«∆ÁV∆√¶ÁV∆√∞¢ñbáG"Á6VÊFW"ÁG&6≤”◊G&6≤ñvóBG"Á6VÊFW"Á&W∆6UG&6≤áG&6≤ì∞¢–¢–¢gVÊ7Fñˆ‚7F˜ÊVƒ÷VFñÇó∞¢ñbá6W76ñˆ„ÚÊ÷ˆFR”“wÊV¬ró&WGW&„∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑7G&V”÷ÁV∆√∞¢ñbáÊV≈&WfñWró∑ÊV≈&WfñWrÁ7&4ˆ&¶V7C÷ÁV∆√∑ÊV≈&WfñWrÁ&V÷˜fRÇì∑ÊV≈&WfñWs÷ÁV∆√∑–¢&V÷˜fUFñ∆RÇw6V∆brì∂÷ñ46ˆÁG&ˆ√÷ÁV∆√∞¢f˜"Ü6ˆÁ7BVW"ˆbVW'2Áf«VW2ÇíófˆñB7ñÊ5ÊV≈G&6∑2áVW"íÊ6F6ÇÇÇì”Á∑“ì∞¢ÊV≈6ñvÊGW&S“rs∞¢–¢gVÊ7Fñˆ‚GF6ÖÊVƒ÷VFñÜ7Vó&VB∆∂ñÊBó∞¢7G&V”÷7Vó&VC∂6ˆÁ7B6V∆c◊Fñ∆Tf˜"Çw6V∆br¬uñ˜Rr«VñBì∑6V∆bÁFñ∆RÊÜñFFV„÷f«6S∑vF6Ö7V∂W"á6V∆b«7G&V“ì∞¢ñbÜ∂ñÊC””“wfñFVÚró∑ÊV≈&WfñWs÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇwfñFVÚrì∑ÊV≈&WfñWrÊWF˜∆ì◊G'VS∑ÊV≈&WfñWrÁ∆ó4ñÊ∆ñÊS◊G'VS∑ÊV≈&WfñWrÊ◊WFVC◊G'VS∑ÊV≈&WfñWrÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶&∆ˆ6≥∑vñGFÉ£S∂÷Ç÷ÜVñváC£#ÜGfÉ∂ˆ&¶V7B÷fóC¶6ˆÁFñ‚s∑ÊV≈&WfñWrÁ7&4ˆ&¶V7C÷ÊWr÷VFñ7G&V“á7G&V“ÊvWEfñFVıG&6∑2Çíì∑6V∆bÁFñ∆RÊVÊBáÊV≈&WfñWrì∑fˆñBÊV≈&WfñWrÁ∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑–¢–¢7ñÊ2gVÊ7Fñˆ‚7F'EÊVƒ÷VFñÜWfVÁB∆∂ñÊBó∞¢ñbÇWfVÁBÊó5G'W7FVG«¬ÊVƒ&˜fVBÇó««ÊVƒ'W7ó««7G&V◊«∆∂ñÊC””“wfñFVÚrbg6W76ñˆ‚ÊÜ˜7B”◊VñBbgÊVƒ∂ñÊB”“wfñFVÚró&WGW&„∞¢ÊVƒ'W7ì◊G'VS∂6ˆÁ7B6ˆÁG&ˆ√÷WfVÁBÊ7W'&VÁEF&vWC∂6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VS∞¢∆WB7Vó&VC∞¢G'ó∞¢7Vó&VC÷∂ñÊC””“wfñFVÚsˆvóBvñÊF˜rÁvó&VE&WVW7D6∆ƒ6÷W&ÜWfVÁB«G'VRì¶vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶f«6W“ì∞¢ñbÇ∆ófRÇó«¬ÊVƒ&˜fVBÇíó∂7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑–¢6ˆÁ7B&W7V«C÷vóB&ˆˆ’&WVW7BÇwÊV≈˜V&∆ó6Çr«∑ˆ∂ñÊC¶∂ñÊG“ì∞¢ñbÇ&W7V«CÚÊˆ∑«¬∆ófRÇó«¬ÊVƒ&˜fVBÇíó∂7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑–¢GF6ÖÊVƒ÷VFñÜ7Vó&VB∆∂ñÊBì∞¢vóB&ˆ÷ó6RÊ∆¬Ö≤‚‚ÁVW'2Áf«VW2Çï“Ê÷áVW#”Á7ñÊ5ÊV≈G&6∑2áVW"íÊ6F6ÇÇÇì”Á∑“ííì∞¢÷6F6ÇÜRó∂ñbÜ7Vó&VBbg7G&V“”÷7Vó&VBñ7Vó&VBÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∂ñbÜ∆ófRÇíóFˆ7BÜW'&˜%FWáBÜRíì∑–¢fñÊ∆«ó∑ÊVƒ'W7ì÷f«6S∂6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6S∑ÊV≈6ñvÊGW&S“rs∂ñbÜ∆ófRÇíóñÁEÊV¬Çì∑–¢–¢7ñÊ2gVÊ7Fñˆ‚ÊVƒ7Fñˆ‚Ü7Fñˆ‚∆&w3◊∑“ó∞¢ñbÇ∆ófRÇó««6W76ñˆ„ÚÊ÷ˆFR”“wÊV¬w««ÊVƒ'W7íó&WGW&„∞¢ÊVƒ'W7ì◊G'VS∞¢G'ó∞¢ñbÜ7Fñˆ„””“wÊV≈ˆ6Ê6V¬ró7F˜ÊVƒ÷VFñÇì∞¢6ˆÁ7B&W7V«C÷vóB&ˆˆ’&WVW7BÜ7Fñˆ‚∆&w2ì∂ñbÇ&W7V«CÚÊˆ≤óFá&˜rW'&˜"ÇuÊV¬&WVW7Bó2ÊÚ∆ˆÊvW"fñ∆&∆R‚rì∞¢ñbÜ7Fñˆ„””“wÊV≈ˆ6Ê6V¬ró∑ÊV≈7FFS“wfñWvW"s∑ÊVƒ∂ñÊC÷ÁV∆√∑ÊVƒ6ˆÜ˜7C÷f«6S∂FV∆WFRFñ∆ˆrÊFF6WBÁvó&VD&˜fVD∆ófUÊV√∑–¢ñbÜ7Fñˆ„””“wÊV≈˜&WVW7Bró∑ÊV≈7FFS“w&WVW7FVBs∑ÊVƒ∂ñÊC÷&w2Áˆ∂ñÊC∑–¢ÊV≈6ñvÊGW&S“rs∞¢÷6F6ÇÜRó∂ñbÜ∆ófRÇíóFˆ7BÜW'&˜%FWáBÜRíì∑–¢fñÊ∆«ó∑ÊVƒ'W7ì÷f«6S∂ñbÜ∆ófRÇíó∑ñÁEÊV¬Çì∑fˆñBˆ∆¬Çì∑◊–¢–¢gVÊ7Fñˆ‚ñÁEÊV¬Çó∞¢ñbÇÊV≈Tó«¬∆ófRÇíó&WGW&„∞¢6ˆÁ7BÜ˜7C◊6W76ñˆ‚ÊÜ˜7C””◊VñB∆&˜fVC◊ÊVƒ&˜fVBÇí∆÷ÊvW#÷Ü˜7G««ÊVƒ6ˆÜ˜7Bbf&˜fVC∞¢ñbÜ&˜fVBñFñ∆ˆrÊFF6WBÁvó&VD&˜fVD∆ófUÊV√“wG'VRs∂V«6RFV∆WFRFñ∆ˆrÊFF6WBÁvó&VD&˜fVD∆ófUÊV√∞¢6ˆÁ7B&WVW7FVC÷÷ÊvW#˜ÊV≈V˜∆RÊfñ«FW"á”ÁÁÊV≈˜7FFS””“w&WVW7FVBrì•µ”∞¢6ˆÁ7BwVW7G3÷÷ÊvW#˜ÊV≈V˜∆RÊfñ«FW"á”ÁÁÊV≈˜7FFS””“v&˜fVBrbgÁW6W"”◊6W76ñˆ‚ÊÜ˜7Bì•µ”∞¢6ˆÁ7B6ñvÊGW&S‘•4Ù‚Á7G&ñÊvñgíÖ∑ÊV≈7FFR«ÊVƒ∂ñÊB«ÊVƒ6ˆÜ˜7B¬7G&V“«7G&V”ÚÊvWDVFñıG&6∑2Çï≥”ÚÊVÊ&∆VB«&WVW7FVBÊ÷á”Â∑ÊñB«ÊÊ÷R«ÁÊV≈ˆ∂ñÊE“í∆wVW7G2Ê÷á”Â∑ÊñB«ÊÊ÷R«ÁÊV≈ˆ6ˆÜ˜7E“ï“ì∞¢ñbá6ñvÊGW&S””◊ÊV≈6ñvÊGW&Ró&WGW&„∑ÊV≈6ñvÊGW&S◊6ñvÊGW&S∑ÊV≈TíÁ&W∆6T6Üñ∆G&V‚Çì∞¢6ˆÁ7BFóF∆S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7G&ˆÊrrì∑FóF∆RÁFWáD6ˆÁFVÁC÷Ü˜7CÚtÜ˜7B6ˆÁG&ˆ«2sßÊVƒ6ˆÜ˜7CÚt6Ú÷Ü˜7B6ˆÁG&ˆ«2s¶&˜fVCÚuñ˜W"ÊV¬6ˆÁG&ˆ«2sßÊV≈7FFS””“w&WVW7FVBsÚuvóFñÊrf˜"Ü˜7B&˜f¬s¢u&WVW7BFÚ¶ˆñ‚ƒïdRs∑ÊV≈TíÊVÊBáFóF∆Rì∞¢6ˆÁ7B7FñˆÁ3÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∂7FñˆÁ2Á7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂v£gÉ∂f∆WÇ◊w&ßw&s∑ÊV≈TíÊVÊBÜ7FñˆÁ2ì∞¢ñbÜ&˜fVBó∞¢ñbÇ7G&V“ó∂ñbÜÜ˜7G««ÊVƒ∂ñÊC””“wfñFVÚróÊVƒ'WGFˆ‚Ü7FñˆÁ2¬t¶ˆñ‚vóFÇfñFVÚr∆WfVÁC”ÁfˆñB7F'EÊVƒ÷VFñÜWfVÁB¬wfñFVÚrí«G'VRì∑ÊVƒ'WGFˆ‚Ü7FñˆÁ2¬t¶ˆñ‚VFñÚˆÊ«ír∆WfVÁC”ÁfˆñB7F'EÊVƒ÷VFñÜWfVÁB¬vVFñÚríì∑–¢V«6W∞¢÷ñ46ˆÁG&ˆ√◊ÊVƒ'WGFˆ‚Ü7FñˆÁ2«7G&V“ÊvWDVFñıG&6∑2Çï≥”ÚÊVÊ&∆VCÚt◊WFR÷ñ2s¢uVÊ◊WFR÷ñ2r¬Çì”Á∂6ˆÁ7BC◊7G&V”ÚÊvWDVFñıG&6∑2Çï≥”∂ñbáBó∑BÊVÊ&∆VC“BÊVÊ&∆VC∑ñÁD&"Çì∑ÊV≈6ñvÊGW&S“rs∑ñÁEÊV¬Çì∑◊“ì∞¢ÊVƒ'WGFˆ‚Ü7FñˆÁ2¬u7F˜◊í÷VFñr¬Çì”Á∑7F˜ÊVƒ÷VFñÇì∑ñÁEÊV¬Çì∑“ì∞¢–¢ñbÇÜ˜7BóÊVƒ'WGFˆ‚Ü7FñˆÁ2¬t∆VfRÊV¬r¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈ˆ6Ê6V¬ríì∞¢÷V«6RñbáÊV≈7FFS””“w&WVW7FVBróÊVƒ'WGFˆ‚Ü7FñˆÁ2¬t6Ê6V¬&WVW7Br¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈ˆ6Ê6V¬ríì∞¢V«6W∑ÊVƒ'WGFˆ‚Ü7FñˆÁ2¬u&WVW7BfñFVÚr¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈˜&WVW7Br«∑ˆ∂ñÊC¢wfñFVÚw“íì∑ÊVƒ'WGFˆ‚Ü7FñˆÁ2¬u&WVW7BVFñÚˆÊ«ír¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈˜&WVW7Br«∑ˆ∂ñÊC¢vVFñÚw“íì∑–¢f˜"Ü6ˆÁ7BW'6ˆ‚ˆb&WVW7FVBó∂6ˆÁ7B&˜s÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑&˜rÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∂f∆WÇ◊w&ßw&s∂6ˆÁ7BÊ÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂Ê÷RÁFWáD6ˆÁFVÁC◊W'6ˆ‚ÊÊ÷R≤r+rr≤áW'6ˆ‚ÁÊV≈ˆ∂ñÊC””“wfñFVÚsÚufñFVÚs¢tVFñÚˆÊ«írì∂Ê÷RÁ7Gñ∆RÊf∆WÉ“ss∑&˜rÊVÊBÜÊ÷Rì∑ÊVƒ'WGFˆ‚á&˜r¬t&˜fRr¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈ˆ&˜fRr«∑˜VW#ßW'6ˆ‚ÊñG“íì∑ÊVƒ'WGFˆ‚á&˜r¬tFV6∆ñÊRr¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈ˆFV6∆ñÊRr«∑˜VW#ßW'6ˆ‚ÊñG“íì∑ÊV≈TíÊVÊBá&˜rì∑–¢f˜"Ü6ˆÁ7BW'6ˆ‚ˆbwVW7G2ó∂6ˆÁ7B&˜s÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇvFóbrì∑&˜rÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶f∆WÉ∂∆ñv‚÷óFV◊3¶6VÁFW#∂v£gÉ∂f∆WÇ◊w&ßw&s∂6ˆÁ7BÊ÷S÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw7‚rì∂Ê÷RÁFWáD6ˆÁFVÁC◊W'6ˆ‚ÊÊ÷R≤áW'6ˆ‚ÁÊV≈ˆ6ˆÜ˜7CÚr+r6Ú÷Ü˜7Bs¢r+rwVW7Brì∂Ê÷RÁ7Gñ∆RÊf∆WÉ“ss∑&˜rÊVÊBÜÊ÷Rì∂ñbÜÜ˜7BóÊVƒ'WGFˆ‚á&˜r«W'6ˆ‚ÁÊV≈ˆ6ˆÜ˜7CÚu&V÷˜fR6Ú÷Ü˜7Bs¢t÷∂R6Ú÷Ü˜7Br¬Çì”ÁfˆñBÊVƒ7Fñˆ‚áW'6ˆ‚ÁÊV≈ˆ6ˆÜ˜7CÚwÊV≈˜&Wfˆ∂Rs¢wÊV≈ˆˆñÁBr«∑˜VW#ßW'6ˆ‚ÊñG“íì∂ñbÜÜ˜7G«¬W'6ˆ‚ÁÊV≈ˆ6ˆÜ˜7BóÊVƒ'WGFˆ‚á&˜r¬u&V÷˜fRwVW7Br¬Çì”ÁfˆñBÊVƒ7Fñˆ‚ÇwÊV≈˜&V÷˜fRr«∑˜VW#ßW'6ˆ‚ÊñG“íì∑ÊV≈TíÊVÊBá&˜rì∑–¢–¢gVÊ7Fñˆ‚ñÁEÊV≈VW"áVW"«W'6ˆ‚ó∞¢ñbá6W76ñˆ„ÚÊ÷ˆFR”“wÊV¬ró&WGW&„∞¢VW"ÁÊVƒ&˜fVC◊W'6ˆ‚ÁÊV≈˜7FFS””“v&˜fVBs∑VW"ÁÊVƒ∂ñÊC◊W'6ˆ‚ÁÊV≈ˆ∂ñÊC∑VW"ÊVÁG'íÁFñ∆RÊÜñFFV„“VW"ÁÊVƒ&˜fVC∞¢VW"ÊVÁG'íÁÊV≈&ˆ∆S◊W'6ˆ‚ÁW6W#””◊6W76ñˆ‚ÊÜ˜7CÚtÜ˜7BsßW'6ˆ‚ÁÊV≈ˆ6ˆÜ˜7CÚt6Ú÷Ü˜7BsßVW"ÁÊVƒ&˜fVCÚtwVW7Bs¢ufñWvW"s∑VW"ÊVÁG'íÊñÊFñ6F˜"ÁFWáD6ˆÁFVÁC◊VW"ÊVÁG'íÁÊV≈&ˆ∆S∞¢ñbÇVW"ÁÊVƒ&˜fVBó∂ñbáVW"Á∆ñW"ó∑VW"Á∆ñW"Á7&4ˆ&¶V7C÷ÁV∆√∑VW"Á∆ñW"Ê◊WFVC◊G'VS∑◊&WGW&„∑–¢6ˆÁ7BñÊ6ˆ÷ñÊs◊VW"Á&V6VófVC∂ñbÇñÊ6ˆ÷ñÊró&WGW&„∞¢6ˆÁ7BG&6∑3÷ñÊ6ˆ÷ñÊrÊvWEG&6∑2ÇíÊfñ«FW"áC”ÁBÊ∂ñÊC””“vVFñÚw««BÊ∂ñÊC””“wfñFVÚrbgW'6ˆ‚ÁÊV≈ˆ∂ñÊC””“wfñFVÚrì∞¢ÚÚ‚&˜f¬f˜"fñFVÚó2W&÷ó76ñˆ‚FÚW6R6÷W&¬Ê˜B&ˆˆbFÜ@¢ÚÚFÜRwVW7B6Ü˜6RFÚV&∆ó6ÇˆÊR‚6Ü˜rfñFVÚˆÊ«ívÜñ∆RóBó2'&ófñÊr‡¢6ˆÁ7BfñFVÛ◊W'6ˆ‚ÁÊV≈ˆ∂ñÊC””“wfñFVÚrbgG&6∑2Á6ˆ÷RáC”ÁBÊ∂ñÊC””“wfñFVÚrbgBÁ&VGï7FFS””“v∆ófRrbbBÊ◊WFVBì∞¢ñbáVW"Á∆ñW"bbáVW"Á∆ñW"ÁFtÊ÷S””“udîDTÚrí”◊fñFVÚó∂6∆˜6Uvó&VE67&VVÂ&WfñWuïáVW"Á∆ñW"ì∑VW"Á∆ñW"Á7&4ˆ&¶V7C÷ÁV∆√∑VW"Á∆ñW"Á&V÷˜fRÇì∑VW"ÊVÁG'íÁFñ∆RÁVW'ï6V∆V7F˜"Çu∂FF◊ÊV¬◊ó“rìÚÁ&V÷˜fRÇì∑VW"Á∆ñW#÷ÁV∆√∑VW"ÊVÁG'íÁ∆ñW#÷ÁV∆√∑–¢ñbÇVW"Á∆ñW"bgG&6∑2Ê∆VÊwFÇó∑VW"Á∆ñW#÷FE∆ñW"áfñFVÚ«W'6ˆ‚ÊÊ÷W«¬utï$TB÷V÷&W"r«VW"ÊVÁG'íì∑–¢ñbáVW"Á∆ñW"ó∂6ˆÁ7B&ñ˜#◊VW"Á∆ñW"Á7&4ˆ&¶V7CÚÊvWEG&6∑2Çó«≈µ”∂ñbá&ñ˜"Ê∆VÊwFÇ”◊G&6∑2Ê∆VÊwFá««G&6∑2Á6ˆ÷RáC”‚&ñ˜"ÊñÊ6«VFW2áBííóVW"Á∆ñW"Á7&4ˆ&¶V7C÷ÊWr÷VFñ7G&V“áG&6∑2ì∑VW"Á∆ñW"Ê◊WFVC÷f«6S∑VW"Á∆ñW"ÊÜñFFV„“G&6∑2Ê∆VÊwFÉ∑fˆñBVW"Á∆ñW"Á∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑–¢–¢gVÊ7Fñˆ‚VW$6ˆÊÊV7FVBáVW"ó∑&WGW&‚VW"Á2Ê6ˆÊÊV7FñˆÂ7FFS””“v6ˆÊÊV7FVBw«¬Ö≤v6ˆÊÊV7FVBr¬v6ˆ◊∆WFVBu“ÊñÊ6«VFW2áVW"Á2Êñ6T6ˆÊÊV7FñˆÂ7FFRíbgVW"Á2Ê6ˆÊÊV7FñˆÂ7FFR”“vfñ∆VBrì∑–¢gVÊ7Fñˆ‚VW$ñÁFW''WFVBáVW"ó∑&WGW&‚≤vfñ∆VBr¬vFó66ˆÊÊV7FVBu“ÊñÊ6«VFW2áVW"Á2Ê6ˆÊÊV7FñˆÂ7FFRó«≈≤vfñ∆VBr¬vFó66ˆÊÊV7FVBu“ÊñÊ6«VFW2áVW"Á2Êñ6T6ˆÊÊV7FñˆÂ7FFRì∑–¢gVÊ7Fñˆ‚WFFT∆ófU7FvRÇó∂ñbÇ∆ófU7FvW«¬6W76ñˆ‚ó&WGW&„∂∆ófU7FvRÁWFFRá∑fñWvW'3¶∆ófUfñWvW$6˜VÁB∆6ˆÊÊV7FVCß6W76ñˆ‚ÊÜ˜7C””◊VñCı≤‚‚ÁVW'2Áf«VW2Çï“Êfñ«FW"áVW$6ˆÊÊV7FVBíÊ∆VÊwFÉ¶ÁV∆¬«G&6≥ß67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥“«7FGW3ß7FGW2ÁFWáD6ˆÁFVÁG“ì∑–¢7ñÊ2gVÊ7Fñˆ‚6ˆÊÊV7BáW'6ˆ‚ó∞¢6ˆÁ7B3÷ÊWr%D5VW$6ˆÊÊV7Fñˆ‚á∂ñ6U6W'fW'3•∑∑W&«3¢w7GV„ß7GV‚Ê6∆˜VFf∆&RÊ6ˆ”£3CsÇw’◊“ì∞¢6ˆÁ7BVÁG'ì◊Fñ∆Tf˜"áW'6ˆ‚ÊñB«W'6ˆ‚ÊÊ÷W«¬utï$TB÷V÷&W"r«W'6ˆ‚ÁW6W"ì∞¢6ˆÁ7BˆffW'3◊6W76ñˆ‚Ê÷ˆFS””“v∆ófRs˜6W76ñˆ‚ÊÜ˜7C””◊VñCß6W76ñˆ‚Ê6ˆÊÊV7Fñˆ„«W'6ˆ‚ÊñC∞¢6ˆÁ7BVW#◊∂ñCßW'6ˆ‚ÊñB«2∆ñ6S•µ“«∆ñW#¶ÁV∆¬∆VÁG'í∆ˆffW'2«&WG'ïFñ÷W#¶ÁV∆¬«&WG&ñW3£«&W7F'FñÊs¶f«6R«ÊVƒ&˜fVCßW'6ˆ‚ÁÊV≈˜7FFS””“v&˜fVBr«&V6VófVC¶ÁV∆«”∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬rñVÁG'íÁFñ∆RÊÜñFFV„“VW"ÁÊVƒ&˜fVC∞¢VW'2Á6WBáW'6ˆ‚ÊñB«VW"ì∞¢2ÊˆÊñ6V6ÊFñFFS÷WfVÁC”Á∞¢ñbÜWfVÁBÊ6ÊFñFFRófˆñB6ñvÊ¬áVW"¬vñ6Rr∆WfVÁBÊ6ÊFñFFRÁFÙ•4Ù‚ÇííÊ6F6ÇÜW'&˜#”Á∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞¢”∞¢2ÊˆÁG&6≥÷WfVÁC”Á∞¢ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬ró∞¢VW"Á&V6VófVCÛÛ÷ÊWr÷VFñ7G&V“Çì∂ñbÇVW"Á&V6VófVBÊvWEG&6∑2ÇíÊñÊ6«VFW2ÜWfVÁBÁG&6≤íóVW"Á&V6VófVBÊFEG&6≤ÜWfVÁBÁG&6≤ì∞¢ñbÜWfVÁBÁG&6≤Ê∂ñÊC””“wfñFVÚró∞¢6ˆÁ7B&Vg&W6É“Çì”Á∂ñbÜ∆ófRÇíbgVW'2ÊvWBáVW"ÊñBì””◊VW"óñÁEÊV≈VW"áVW"«ÊV≈V˜∆RÊfñÊBá”ÁÊñC””◊W'6ˆ‚ÊñBó««W'6ˆ‚ì∑”∞¢WfVÁBÁG&6≤ÊFDWfVÁD∆ó7FVÊW"Çv◊WFRr«&Vg&W6Çì∂WfVÁBÁG&6≤ÊFDWfVÁD∆ó7FVÊW"ÇwVÊ◊WFRr«&Vg&W6Çì∂WfVÁBÁG&6≤ÊFDWfVÁD∆ó7FVÊW"ÇvVÊFVBr«&Vg&W6Çì∞¢–¢ñÁEÊV≈VW"áVW"«ÊV≈V˜∆RÊfñÊBá”ÁÊñC””◊W'6ˆ‚ÊñBó««W'6ˆ‚ì∑&WGW&„∞¢–¢VW"Á∆ñW#ÛÛ÷FE∆ñW"á6W76ñˆ‚Ê÷ˆFS””“v∆ófRr«W'6ˆ‚ÊÊ÷W«¬utï$TB÷V÷&W"r∆VÁG'íì∞¢ñbÜWfVÁBÁ7G&V◊5≥“óVW"Á∆ñW"Á7&4ˆ&¶V7C÷WfVÁBÁ7G&V◊5≥”∞¢V«6W∞¢VW"Á∆ñW"Á7&4ˆ&¶V7CÛÛ÷ÊWr÷VFñ7G&V“Çì∞¢VW"Á∆ñW"Á7&4ˆ&¶V7BÊFEG&6≤ÜWfVÁBÁG&6≤ì∞¢–¢vF6Ö7V∂W"ÜVÁG'í«VW"Á∆ñW"Á7&4ˆ&¶V7Bì∑fˆñBVW"Á∆ñW"Á∆íÇíÊ6F6ÇÇÇì”Á∑“ì∞¢”∞¢6ˆÁ7B6ˆÊÊV7Fñˆ‰6ÜÊvVC“Çì”Á∞¢ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∞¢ñbáVW$6ˆÊÊV7FVBáVW"íó∂6∆V%Fñ÷V˜WBáVW"Á&WG'ïFñ÷W"ì∑VW"Á&WG'ïFñ÷W#÷ÁV∆√∑VW"Á&WG&ñW3”∑fˆñB«ïfˆñ6T&ÊGvñGFÇáVW"ì∑–¢V«6RñbáVW$ñÁFW''WFVBáVW"íó66ÜVGV∆UVW%&V6˜fW'íáVW"ì∞¢”∑2ÊˆÊ6ˆÊÊV7FñˆÁ7FFV6ÜÊvS÷6ˆÊÊV7Fñˆ‰6ÜÊvVC∑2ÊˆÊñ6V6ˆÊÊV7FñˆÁ7FFV6ÜÊvS÷6ˆÊÊV7Fñˆ‰6ÜÊvVC∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬ró∂ñbÜˆffW'2ó∑2ÊFEG&Á66VófW"ÇvVFñÚr«∂Fó&V7Fñˆ„¢w6VÊG&V7bw“ì∑2ÊFEG&Á66VófW"ÇwfñFVÚr«∂Fó&V7Fñˆ„¢w6VÊG&V7bw“ì∂vóB7ñÊ5ÊV≈G&6∑2áVW"ì∑◊–¢V«6R7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”Á2ÊFEG&6≤áG&6≤«7G&V“íì∞¢ñbÜˆffW'2ó∞¢vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTˆffW"Çíì∞¢vóB6ñvÊ¬áVW"¬vˆffW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∞¢–¢–¢gVÊ7Fñˆ‚66ÜVGV∆UVW%&V6˜fW'íáVW"∆FV∆ì”#Só∞¢ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW'««VW"Á&WG'ïFñ÷W"”÷ÁV∆««¬VW"ÊˆffW'2ó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑7FGW2ÁFWáD6ˆÁFVÁC“tˆff∆ñÊR(	BvóFñÊrf˜"ñÁFW&ÊWN(
bs∑&WGW&„∑–¢VW"Á&WG'ïFñ÷W#◊6WEFñ÷V˜WBÜ7ñÊ2Çì”Á∞¢VW"Á&WG'ïFñ÷W#÷ÁV∆√∞¢ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW'««VW$6ˆÊÊV7FVBáVW"íó&WGW&„∞¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑7FGW2ÁFWáD6ˆÁFVÁC“tˆff∆ñÊR(	BvóFñÊrf˜"ñÁFW&ÊWN(
bs∑&WGW&„∑–¢ñbáVW"Á&WG&ñW3„”2ó∑7FGW2ÁFWáD6ˆÁFVÁC“tVW"6ˆÊÊV7Fñˆ‚fñ∆VB‚G'í&V6ˆÊÊV7FñÊrfˆñ6R‚s∑&WGW&„∑–¢ñbáVW"Á&W7F'FñÊró∑66ÜVGV∆UVW%&V6˜fW'íáVW"√Cì∑&WGW&„∑–¢ñbáVW"Á2Á6ñvÊ∆ñÊu7FFR”“w7F&∆Rró∑G'ó∂ñbáVW"Á2Á6ñvÊ∆ñÊu7FFS””“vÜfR÷∆ˆ6¬÷ˆffW"rñvóBVW"Á2Á6WD∆ˆ6ƒFW67&óFñˆ‚á∑GóS¢w&ˆ∆∆&6≤w“ì∑÷6F6á∑÷ñbáVW"Á2Á6ñvÊ∆ñÊu7FFR”“w7F&∆Rró∑VW"Á&WG&ñW2≤≥∑66ÜVGV∆UVW%&V6˜fW'íáVW"√Éì∑&WGW&„∑◊–¢VW"Á&W7F'FñÊs◊G'VS∑VW"Á&WG&ñW2≤≥∞¢G'ó∂6ˆÁ7BˆffW#÷vóBVW"Á2Ê7&VFTˆffW"á∂ñ6U&W7F'CßG'VW“ì∂ñbÇ∆ófRÇó««VW'2ÊvWBáVW"ÊñBí”◊VW"ó&WGW&„∂vóBVW"Á2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜˆffW"ì∂vóB6ñvÊ¬áVW"¬vˆffW"r«VW"Á2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∑–¢6F6á∑÷fñÊ∆«ó∑VW"Á&W7F'FñÊs÷f«6S∑–¢ñbÜ∆ófRÇíbbVW$6ˆÊÊV7FVBáVW"íó66ÜVGV∆UVW%&V6˜fW'íáVW"√Sì∞¢“∆FV∆íì∞¢–¢∆WB∆7E&V6˜fW'ì“‘ñÊfñÊóGì∞¢gVÊ7Fñˆ‚&V6˜fW%&ˆˆ“Çó∂ñbÇ∆ófRÇó«¬6W76ñˆÁ«∆Fˆ7V÷VÁBÊÜñFFVÁ«¬ÊfñvF˜"Êˆ‰∆ñÊRó&WGW&„∂6ˆÁ7BÊ˜s◊W&f˜&÷Ê6RÊÊ˜rÇì∂ñbÜÊ˜r÷∆7E&V6˜fW'ì√Có&WGW&„∂∆7E&V6˜fW'ì÷Ê˜s∑&ˆˆ‘fñ«W&W3”∑fˆñBˆ∆¬Çì∂f˜"Ü6ˆÁ7BVW"ˆbVW'2Áf«VW2ÇíññbÇVW$6ˆÊÊV7FVBáVW"íó∑VW"Á&WG&ñW3”∂6∆V%Fñ÷V˜WBáVW"Á&WG'ïFñ÷W"ì∑VW"Á&WG'ïFñ÷W#÷ÁV∆√∑66ÜVGV∆UVW%&V6˜fW'íáVW"√ì∑÷ñbá6W76ñˆ‚Ê÷ˆFS””“v∆ófRró∂f˜"Ü6ˆÁ7BVÁG'íˆbFñ∆W2Áf«VW2ÇíññbÜVÁG'íÁ∆ñW#ÚÁW6VBófˆñBVÁG'íÁ∆ñW"Á∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑◊–¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇvˆÊ∆ñÊRr«&V6˜fW%&ˆˆ“ì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvW6Ü˜rr«&V6˜fW%&ˆˆ“ì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çvfˆ7W2r«&V6˜fW%&ˆˆ“ì∂Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«&V6˜fW%&ˆˆ“ì∞¢7ñÊ2gVÊ7Fñˆ‚ˆ∆¬Çó∞¢ñbÇ∆ófRÇíó∂6∆VÁWÇì∑&WGW&„∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑7FGW2ÁFWáD6ˆÁFVÁC“tˆff∆ñÊR(	BvóFñÊrf˜"ñÁFW&ÊWN(
bs∑&WGW&„∑–¢ñbáˆ∆∆ñÊró&WGW&„∞¢ˆ∆∆ñÊs◊G'VS∞¢G'ó∞¢6ˆÁ7BWFFS÷vóB&ˆˆ’&WVW7BÇwˆ∆¬r«∑ˆ7W'6˜#¶7W'6˜'“ì∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÇWFFRó∑Fˆ7BÇuFÜó2∆ófR&ˆˆ“Ü2VÊFVB‚rì∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑&WGW&„∑–¢&ˆˆ‘fñ«W&W3”∞¢6ˆÁ7Bfó6ñ&∆S◊WFFRÁVW'3∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬ró∑ÊV≈V˜∆S◊fó6ñ&∆S∑ÊV≈7FFS◊WFFRÁÊV≈˜7FFW«¬wfñWvW"s∑ÊVƒ∂ñÊC◊WFFRÁÊV≈ˆ∂ñÊG«∆ÁV∆√∑ÊVƒ6ˆÜ˜7C◊WFFRÁÊV≈ˆ6ˆÜ˜7C””◊G'VS∂ñbÇÊVƒ&˜fVBÇíbg7G&V“ó7F˜ÊVƒ÷VFñÇì∑ñÁEÊV¬Çì∑–¢ñbÖ≤v∆ófRr¬wÊV¬u“ÊñÊ6«VFW2á6W76ñˆ‚Ê÷ˆFRíó∂6ˆÁ7BfñWvW$ñG3÷ÊWr6WBáfó6ñ&∆RÊfñ«FW"áW'6ˆ„”ÁW'6ˆ‚ÁW6W"”◊6W76ñˆ‚ÊÜ˜7BíÊ÷áW'6ˆ„”ÁW'6ˆ‚ÁW6W"íì∂ñbá6W76ñˆ‚ÊÜ˜7B”◊VñBófñWvW$ñG2ÊFBáVñBì∂∆ófUfñWvW$6˜VÁC◊fñWvW$ñG2Á6ó¶S∑–¢6ˆÁ7B'Fñ6óÁG3◊6W76ñˆ‚Ê÷ˆFS””“wÊV¬s˜fó6ñ&∆RÊfñ«FW"áW'6ˆ„”ÁÊVƒ&˜fVBÇó««W'6ˆ‚ÁÊV≈˜7FFS””“v&˜fVBrìß6W76ñˆ‚Ê÷ˆFS””“wfˆñ6Rw««6W76ñˆ‚ÊÜ˜7C””◊VñC˜fó6ñ&∆Sßfó6ñ&∆RÊfñ«FW"áW'6ˆ„”ÁW'6ˆ‚ÁW6W#””◊6W76ñˆ‚ÊÜ˜7Bì∞¢6ˆÁ7BñG3÷ÊWr6WBá'Fñ6óÁG2Ê÷áW'6ˆ„”ÁW'6ˆ‚ÊñBíì∞¢f˜"Ü6ˆÁ7BñBˆbVW'2Ê∂Wó2ÇíññbÇñG2ÊÜ2ÜñBíñG&˜VW"ÜñBì∞¢f˜"Ü6ˆÁ7BW'6ˆ‚ˆb'Fñ6óÁG2ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÇVW'2ÊÜ2áW'6ˆ‚ÊñBíñvóB6ˆÊÊV7BáW'6ˆ‚ì∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬ró∂6ˆÁ7BVW#◊VW'2ÊvWBáW'6ˆ‚ÊñBì∂ñbáVW"óñÁEÊV≈VW"áVW"«W'6ˆ‚ì∑–¢–¢f˜"Ü6ˆÁ7B÷W76vRˆbWFFRÁ6ñvÊ«2ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢7W'6˜#÷÷W76vRÊñC∞¢6ˆÁ7BVW#◊VW'2ÊvWBÜ÷W76vRÁ6VÊFW"ì∞¢ñbÇVW"ñ6ˆÁFñÁVS∞¢6ˆÁ7B3◊VW"Á3∞¢G'ó∞¢ñbÜ÷W76vRÊ∂ñÊC””“vñ6Rró∞¢ñbá2Á&V÷˜FTFW67&óFñˆ‚ñvóB2ÊFDñ6T6ÊFñFFRÜ÷W76vRÁñ∆ˆBíÊ6F6ÇÜW'&˜#”Á∂ñbÜW'&˜"ÊÊ÷R”“t˜W&Fñˆ‰W'&˜"róFá&˜rW'&˜#∑“ì∞¢V«6RVW"Êñ6RÁW6ÇÜ÷W76vRÁñ∆ˆBì∞¢÷V«6W∞¢vóB2Á6WE&V÷˜FTFW67&óFñˆ‚Ü÷W76vRÁñ∆ˆBì∞¢f˜"Ü6ˆÁ7Bñ6RˆbVW"Êñ6RñvóB2ÊFDñ6T6ÊFñFFRÜñ6RíÊ6F6ÇÇÇì”Á∑“ì∞¢VW"Êñ6S’µ”∞¢ñbÜ÷W76vRÊ∂ñÊC””“vˆffW"ró∞¢ñbá6W76ñˆ‚Ê÷ˆFS””“wÊV¬rñvóB7ñÊ5ÊV≈G&6∑2áVW"ì∞¢vóB2Á6WD∆ˆ6ƒFW67&óFñˆ‚ÜvóB2Ê7&VFTÁ7vW"Çíì∞¢vóB6ñvÊ¬áVW"¬vÁ7vW"r«2Ê∆ˆ6ƒFW67&óFñˆ‚ÁFÙ•4Ù‚Çíì∞¢–¢–¢÷6F6ÇÜW'&˜"ó∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢–¢6ˆÁ7BñÁFW''WFVC’≤‚‚ÁVW'2Áf«VW2Çï“Á6ˆ÷RáVW$ñÁFW''WFVBì∞¢6ˆÁ7BWÜÜW7FVC’≤‚‚ÁVW'2Áf«VW2Çï“Á6ˆ÷RáVW#”ÁVW"ÊˆffW'2bgVW"Á&WG&ñW3„”2bbVW$6ˆÊÊV7FVBáVW"íì∞¢7FGW2ÁFWáD6ˆÁFVÁC÷WÜÜW7FVCÚtVW"6ˆÊÊV7Fñˆ‚fñ∆VB(	B&V6ˆÊÊV7FñÊrs¶ñÁFW''WFVCÚt6ˆÊÊV7Fñˆ‚ñÁFW''WFVB(	B&V6ˆÊÊV7FñÊ~(
bsß6W76ñˆ‚Ê÷ˆFS””“wÊV¬sÚá6W76ñˆ‚ÊÜ˜7C””◊VñCÚtÜ˜7FñÊrƒïdRsßÊVƒ6ˆÜ˜7CÚt6Ú÷Ü˜7FñÊrƒïdRsßÊVƒ&˜fVBÇìÚtˆ‚FÜRƒïdRÊV¬s¢uvF6ÜñÊrƒïdRrìß6W76ñˆ‚Ê÷ˆFS””“v∆ófRs¢á6W76ñˆ‚ÊÜ˜7C””◊VñCÚÇ6Ü&ñÊsÚu67&VV‚6Ü&ñÊr7F˜VB+rF&W7V÷R6Ü&ñÊrsß67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥”ÚÊ◊WFVCÚu67&VV‚6Ü&ñÊrW6VB'í'&˜w6W"+r&WGW&‚FÚtï$TB˜"&W6V∆V7Bñ˜W"67&VV‚sß67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥”ÚÊvWE6WGFñÊw3Ú‚ÇíÊFó7∆ï7W&f6S””“v'&˜w6W"sÚu6Ü&ñÊr'&˜w6W"F"ˆÊ«í+rr∑fó6ñ&∆RÊ∆VÊwFÇ≤rvF6ÜñÊrs¢u6Ü&ñÊr67&VV‚+rr∑fó6ñ&∆RÊ∆VÊwFÇ≤rvF6ÜñÊrrì¢uvF6ÜñÊr67&VV‚rì†¢áfó6ñ&∆RÊ∆VÊwFÇ≥í≤rñ‚fˆñ6R6ÜBs∞¢÷6F6ÇÜW'&˜"ó∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbÜW'&˜#ÚÊ6ˆFS””“sC#Sw«∆W'&˜#ÚÁ7FGW3”””C«∆W'&˜#ÚÁ7FGW3”””C2ó∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑&WGW&„∑–¢ñbÇÊfñvF˜"Êˆ‰∆ñÊRó∑7FGW2ÁFWáD6ˆÁFVÁC“tˆff∆ñÊR(	BvóFñÊrf˜"ñÁFW&ÊWN(
bs∑&WGW&„∑–¢ñbÇ≤∑&ˆˆ‘fñ«W&W3„”bbg6W76ñˆ‚Ê÷ˆFS””“wfˆñ6Rró∑Fˆ7BÇt∆ófR&ˆˆ“6ˆÊÊV7Fñˆ‚∆˜7B‚∆V6R&V¶ˆñ‚‚rì∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC◊6W76ñˆ‚Ê÷ˆFS””“v∆ófRsÚu67&VV‚◊6Ü&ñÊr6ˆÊÊV7Fñˆ‚ñÁFW''WFVB(	B&WG'ññÊrvóFÜ˜WBVÊFñÊrFÜR&ˆˆﬁ(
bs¢u&ˆˆ“6ˆÊÊV7Fñˆ‚ñÁFW''WFVB(	B&WG'ññÊ~(
bs∞¢÷fñÊ∆«ó∑ˆ∆∆ñÊs÷f«6S∑WFFT∆ófU7FvRÇì∑–¢–¢7ñÊ2gVÊ7Fñˆ‚VÁFW"Ü7Fñˆ‚∆÷ˆFR∆Ü˜7B«67&VV‰ˆÊ«ì÷f«6R∆∆ófU7F'C÷ÁV∆¬ó∞¢ñbÇ∆ófRÇó««6W76ñˆÁ««ÊVƒ'W7íó&WGW&„∞¢6ˆÁ7B7F'FñÊuÊV√÷7Fñˆ„””“w7F'Brbf÷ˆFS””“wÊV¬s∞¢ñbá7F'FñÊuÊV¬bbÇ∆ófU7F'CÚÊWfVÁCÚÊó5G'W7FVG«¬≤wfñFVÚr¬vVFñÚu“ÊñÊ6«VFW2Ü∆ófU7F'BÊ∂ñÊBííó&WGW&„∞¢∆WBVÊFñÊt6GW&S÷ÁV∆√∞¢ñbá7F'FñÊuÊV¬óÊVƒ'W7ì◊G'VS∞¢ñbÜ÷ˆFS””“v∆ófRrbbÜ7Fñˆ„””“w7F'Bw«∆Ü˜7C””◊VñBíó67&VV‰ˆÊ«ì◊G'VS∞¢6ˆÁ7BV&∆ó6ÜñÊs÷÷ˆFR”“wÊV¬rbbÜ÷ˆFS””“wfˆñ6Rw«∆7Fñˆ„””“w7F'Bw«∆Ü˜7C””◊VñBì∞¢6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC◊G'VRì∞¢G'ó∞¢6ˆÁ7BVFñÛ◊vñÊF˜r‰VFñÙ6ˆÁFWáG««vñÊF˜rÁvV&∂óDVFñÙ6ˆÁFWáC∞¢ñbÑVFñÚbbfˆñ6T6ˆÁFWáBó∑G'ó∑fˆñ6T6ˆÁFWáC÷ÊWrVFñÚÇì∑fˆñBfˆñ6T6ˆÁFWáBÁ&W7V÷RÇíÊ6F6ÇÇÇì”Á∑“ì∑÷6F6á∑◊–¢ñbáfˆñ6T6ˆÁFWáBbg7V∂W%Fñ÷W#””÷ÁV∆¬ó7V∂W%Fñ÷W#◊6WDñÁFW'f¬áWFFU7V∂W'2√Éì∞¢ñbÇvñÊF˜rÂ%D5VW$6ˆÊÊV7Fñˆ‚óFá&˜rÊWrW'&˜"Çt∆ófR&ˆˆ◊2&RVÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚rì∞¢ñbá7F'FñÊuÊV¬ó∞¢7FGW2ÁFWáD6ˆÁFVÁC÷∆ófU7F'BÊ∂ñÊC””“wfñFVÚsÚt∆∆˜r6÷W&ÊB÷ñ7&˜ÜˆÊRFÚvÚƒïd^(
bs¢t∆∆˜r÷ñ7&˜ÜˆÊRFÚvÚƒïd^(
bs∞¢VÊFñÊt6GW&S÷∆ófU7F'BÊ∂ñÊC””“wfñFVÚsˆvóBvñÊF˜rÁvó&VE&WVW7D6∆ƒ6÷W&Ü∆ófU7F'BÊWfVÁB«G'VRì¶vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛßG'VR«fñFVÛ¶f«6W“ì∞¢FV∆WFRFñ∆ˆrÊFF6WBÁvó&VD∆ófU7F'C∞¢ñbÇ∆ófRÇíó∑VÊFñÊt6GW&RÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∑&WGW&„∑–¢ñbÇVÊFñÊt6GW&RÊvWDVFñıG&6∑2ÇíÁ6ˆ÷RáC”ÁBÁ&VGï7FFS””“v∆ófRró«¬Ü∆ófU7F'BÊ∂ñÊC””“wfñFVÚrbbVÊFñÊt6GW&RÊvWEfñFVıG&6∑2ÇíÁ6ˆ÷RáC”ÁBÁ&VGï7FFS””“v∆ófRrííóFá&˜rW'&˜"ÇuFÜR6V∆V7FVB÷VFñó2VÊfñ∆&∆R‚G'ívñ‚‚rì∞¢–¢ñbáV&∆ó6ÜñÊró∞¢ñbÇ67&VV‰ˆÊ«íbbÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWEW6W$÷VFñóFá&˜rÊWrW'&˜"ÇuFÜó2'&˜w6W"6ÊÊ˜B66W72ñ˜W"÷ñ7&˜ÜˆÊR‚rì∞¢7FGW2ÁFWáD6ˆÁFVÁC“u&WVW7FñÊr÷VFñW&÷ó76ñˆÓ(
bs∞¢ñbá67&VV‰ˆÊ«íó∞¢ñbÇÊfñvF˜"Ê÷VFñFWfñ6W3ÚÊvWDFó7∆î÷VFñóFá&˜rÊWrW'&˜"Çu67&VV‚6Ü&ñÊró2VÊfñ∆&∆Rñ‚FÜó2'&˜w6W"‚rì∞¢67&VVÂ7G&V”÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWDFó7∆î÷VFñá∑fñFVÛß∂Fó7∆ï7W&f6S¢v÷ˆÊóF˜"w“∆VFñÛ¶f«6W“ì∞¢ñbÇ∆ófRÇíó∑67&VVÂ7G&V“ÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑&WGW&„∑–¢–¢7G&V”◊67&VV‰ˆÊ«ìˆÊWr÷VFñ7G&V“Çì¶vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWEW6W$÷VFñá∂VFñÛß∂V6ÜÙ6Ê6V∆∆Fñˆ„ßG'VR∆Êˆó6U7W&W76ñˆ„ßG'VR∆WFÙvñ‰6ˆÁG&ˆ√ßG'VW“«fñFVÛ¶f«6W“ì∞¢ñbÇ∆ófRÇíó∑7G&V“ÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑67&VVÂ7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑&WGW&„∑–¢ñbá67&VV‰ˆÊ«íó∂6ˆÁ7BG&6≥◊67&VVÂ7G&V“ÊvWEfñFVıG&6∑2Çï≥”∂ñbÇG&6∑««G&6≤Á&VGï7FFS””“vVÊFVBróFá&˜rÊWrW'&˜"ÇtÊÚ7FófR67&VV‚6V∆V7FVB‚rì∑7G&V“ÊFEG&6≤áG&6≤ì∑6Ü&ñÊs◊G'VS∑–¢ñbávF6Ö6∆˜BbgW6ÖFıF∆≤ó7G&V“ÊvWDVFñıG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤ÊVÊ&∆VC÷f«6Rì∞¢–¢6W76ñˆ„÷vóB&WVW7BÜ7Fñˆ‚«∑ˆ÷ˆFS¶÷ˆFW“ì∞¢ñbÇ∆ófRÇíó∞¢VÊFñÊt6GW&SÚÊvWEG&6∑2ÇíÊf˜$V6ÇáC”ÁBÁ7F˜Çíì∞¢ñbá6W76ñˆ‚bg7FFRÁW6W#ÚÊñC””◊VñBófˆñB&ˆˆ’&WVW7BÇv∆VfRríÊ6F6ÇÇÇì”Á∑“ì∞¢&WGW&„∞¢–¢ñbÇ6W76ñˆ‚óFá&˜rÊWrW'&˜"ÇuFÜó2&ˆˆ“Ü2VÊFVB‚&V˜V‚FÜR÷VÁRFÚ7F'BÊ˜FÜW"‚rì∞¢ñbá7F'FñÊuÊV¬ó∞¢ÊV≈7FFS◊6W76ñˆ‚ÁÊV≈˜7FFW«¬wfñWvW"s∞¢ñbÇÊVƒ&˜fVBÇó««6W76ñˆ‚ÊÜ˜7B”◊VñBóFá&˜rW'&˜"ÇtÜ˜7BWFÜ˜&ó¶Fñˆ‚ó2VÊfñ∆&∆R‚rì∞¢6ˆÁ7B&W7V«C÷vóB&ˆˆ’&WVW7BÇwÊV≈˜V&∆ó6Çr«∑ˆ∂ñÊC¶∆ófU7F'BÊ∂ñÊG“ì∞¢ñbÇ&W7V«CÚÊˆ∑«¬∆ófRÇó«¬ÊVƒ&˜fVBÇíóFá&˜rW'&˜"ÇuVÊ&∆RFÚ7F'BƒïdR‚rì∞¢–¢6ˆÁG&ˆ«2Á&W∆6T6Üñ∆G&V‚Çì∞¢WÜóBÁFWáD6ˆÁFVÁC◊6W76ñˆ‚ÊÜ˜7C””◊VñCÚtVÊB&ˆˆ“s¢t∆VfR&ˆˆ“s∞¢ñbÖ≤v∆ófRr¬wÊV¬u“ÊñÊ6«VFW2Ü÷ˆFRíbbvF6Ö6∆˜Bó∂∆ófU7FvS÷÷˜VÁEvó&VD∆ófU7FvRá∂Fñ∆ˆr∆÷VFñ∆6ˆÁG&ˆ«2«Fá&VDñB«VñB∆Ü˜7Cß6W76ñˆ‚ÊÜ˜7C””◊VñB∆∆ófR∆vWEG&6≥¢Çì”Á67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥“«ÊVƒ÷ˆFS¶÷ˆFS””“wÊV¬w“ì∑WFFT∆ófU7FvRÇì∑–¢ñbÜ÷ˆFS””“wÊV¬ró∑ÊV≈7FFS◊6W76ñˆ‚ÁÊV≈˜7FFW«¬wfñWvW"s∑ÊVƒ∂ñÊC◊6W76ñˆ‚ÁÊV≈ˆ∂ñÊG«∆ÁV∆√∑ÊVƒ6ˆÜ˜7C◊6W76ñˆ‚ÁÊV≈ˆ6ˆÜ˜7C””◊G'VS∂ñbá7F'FñÊuÊV¬ó∑ÊVƒ∂ñÊC÷∆ófU7F'BÊ∂ñÊC∂GF6ÖÊVƒ÷VFñáVÊFñÊt6GW&R∆∆ófU7F'BÊ∂ñÊBì∑VÊFñÊt6GW&S÷ÁV∆√∑7FGW2ÁFWáD6ˆÁFVÁC“tÜ˜7FñÊrƒïdRs∑◊ÊV≈Tì÷Fˆ7V÷VÁBÊ7&VFTV∆V÷VÁBÇw6V7Fñˆ‚rì∑ÊV≈TíÁ7Gñ∆RÊ775FWáC“vFó7∆ì¶w&ñC∂v£áÉ∂÷&vñ„£áÇs∂6ˆÁG&ˆ«2Ê&Vf˜&RáÊV≈Tíì∑ñÁEÊV¬Çì∑–¢ñbÇvF6Ö6∆˜Bñ'WGFˆ‚Çt÷ñÊñ÷ó¶Rr∆÷ñÊñ÷ó¶Rì∞¢ñbávF6Ö6∆˜Bñ'WGFˆ‚Çu&V6ˆÊÊV7Bfˆñ6Rr¬Çì”Á∂∆7E&V6˜fW'ì“‘ñÊfñÊóGì∑&V6˜fW%&ˆˆ“Çì∂ñbáfˆñ6T6ˆÁFWáCÚÁ7FFS””“w7W7VÊFVBrófˆñBfˆñ6T6ˆÁFWáBÁ&W7V÷RÇíÊ6F6ÇÇÇì”Á∑“ì∂f˜"Ü6ˆÁ7BVÁG'íˆbFñ∆W2Áf«VW2ÇíññbÜVÁG'íÁ∆ñW"bbVÁG'íÁ6V∆bófˆñBVÁG'íÁ∆ñW"Á∆íÇíÊ6F6ÇÇÇì”Á∑“ì∑“ì∞¢ñbá7G&V“bf÷ˆFR”“wÊV¬ró∞¢6ˆÁ7B6V∆c◊Fñ∆Tf˜"Çw6V∆br¬uñ˜Rr«VñBì∑vF6Ö7V∂W"á6V∆b«7G&V“ì∞¢6ˆÁ7BVFñÛ◊7G&V“ÊvWDVFñıG&6∑2Çï≥”∞¢ñbÜVFñÚó∞¢÷ñ46ˆÁG&ˆ√÷'WGFˆ‚ÜVFñÚÊVÊ&∆VCÚt◊WFR÷ñ2s¢uVÊ◊WFR÷ñ2r∆WfVÁC”Á∞¢VFñÚÊVÊ&∆VC“VFñÚÊVÊ&∆VC∂WfVÁBÊ7W'&VÁEF&vWBÁFWáD6ˆÁFVÁC÷VFñÚÊVÊ&∆VCÚt◊WFR÷ñ2s¢uVÊ◊WFR÷ñ2s∑ñÁD&"Çì∞¢“ì∞¢ñbávF6Ö6∆˜Bó∞¢6ˆÁ7B÷ˆFT'WGFˆ„÷'WGFˆ‚ÇuW6Ç◊FÚ◊F∆≤r¬Çì”Á∑&V∆V6RÇì∑W6ÖFıF∆≥“W6ÖFıF∆≥∂VFñÚÊVÊ&∆VC÷f«6S∑G'ó∂∆ˆ6≈7F˜&vRÁ6WDóFV“áGD∂Wí«W6ÖFıF∆≥Úvˆ‚s¢vˆfbrì∑÷6F6á∑◊ñÁBÇì∑“ì∞¢6ˆÁ7BF∆≥÷'WGFˆ‚ÇtÜˆ∆BFÚF∆≤r¬Çì”Á∑“ì∑F∆≤Á7Gñ∆RÁF˜V6Ñ7Fñˆ„“vÊˆÊRs∑F∆≤Á7Gñ∆RÁW6W%6V∆V7C“vÊˆÊRs∑F∆≤Á7Gñ∆RÁvV&∂óEW6W%6V∆V7C“vÊˆÊRs∞¢∆WBÜV∆C÷f«6R«ˆñÁFW#÷ÁV∆¬∆∂WîÜV∆C÷ÁV∆√∞¢gVÊ7Fñˆ‚ñÁBÇó∂÷ˆFT'WGFˆ‚ÁFWáD6ˆÁFVÁC◊W6ÖFıF∆≥ÚuW6Ç◊FÚ◊F∆≥¢ˆ‚s¢uW6Ç◊FÚ◊F∆≥¢ˆfbs∂÷ˆFT'WGFˆ‚Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊráW6ÖFıF∆≤íì∂÷ñ46ˆÁG&ˆ¬ÊÜñFFV„◊W6ÖFıF∆≥∂÷ñ46ˆÁG&ˆ¬ÁFWáD6ˆÁFVÁC÷VFñÚÊVÊ&∆VCÚt◊WFR÷ñ2s¢uVÊ◊WFR÷ñ2s∑F∆≤ÊÜñFFV„“W6ÖFıF∆≥∑F∆≤ÁFWáD6ˆÁFVÁC÷ÜV∆CÚuF∆∂ñÊ~(
bs¢tÜˆ∆BFÚF∆≤s∑F∆≤Á6WDGG&ñ'WFRÇv&ñ◊&W76VBr≈7G&ñÊrÜÜV∆Bíì∑–¢gVÊ7Fñˆ‚7F'BÇó∂ñbÇ∆ófRÇó«¬W6ÖFıF∆∑«∆Fˆ7V÷VÁBÊÜñFFV‚ó&WGW&„∂ÜV∆C◊G'VS∂VFñÚÊVÊ&∆VC◊G'VS∑ñÁBÇì∑–¢gVÊ7Fñˆ‚&V∆V6RÇó∂ñbÇÜV∆BbbW6ÖFıF∆≤ó&WGW&„∂ÜV∆C÷f«6S∑ˆñÁFW#÷ÁV∆√∂∂WîÜV∆C÷ÁV∆√∂VFñÚÊVÊ&∆VC÷f«6S∑ñÁBÇì∑–¢gVÊ7Fñˆ‚fó6ñ&ñ∆óGíÇó∂ñbÜFˆ7V÷VÁBÊÜñFFV‚ó&V∆V6RÇì∑–¢F∆≤ÊˆÁˆñÁFW&F˜v„÷S”Á∂ñbÇRÊó5&ñ÷'ó«∆RÊ'WGFˆ‚””«∆ÜV∆G«¬W6ÖFıF∆≤ó&WGW&„∂RÁ&WfVÁDFVfV«BÇì∑ˆñÁFW#÷RÁˆñÁFW$ñC∑G'ó∑F∆≤Á6WEˆñÁFW$6GW&RáˆñÁFW"ì∑÷6F6á∑◊7F'BÇì∑”∞¢6ˆÁ7BˆñÁFW$VÊC÷S”Á∂ñbáˆñÁFW#””÷RÁˆñÁFW$ñBó&V∆V6RÇì∑”∑F∆≤ÊˆÁˆñÁFW'W◊ˆñÁFW$VÊC∑F∆≤ÊˆÁˆñÁFW&6Ê6V√◊ˆñÁFW$VÊC∑F∆≤ÊˆÊ∆˜7GˆñÁFW&6GW&S◊ˆñÁFW$VÊC∞¢F∆≤ÊˆÊ6ˆÁFWáF÷VÁS÷S”ÊRÁ&WfVÁDFVfV«BÇì∞¢F∆≤ÊˆÊ∂WñF˜v„÷S”Á∂ñbÇÜRÊ∂Wì””“rw«∆RÊ∂Wì””“tVÁFW"ríbgW6ÖFıF∆≤ó∂RÁ&WfVÁDFVfV«BÇì∂ñbÇRÁ&WVBbbÜV∆Bó∂∂WîÜV∆C÷RÊ∂Wì∑7F'BÇì∑◊◊”∞¢F∆≤ÊˆÊ∂WóW÷S”Á∂ñbÜRÊ∂Wì””÷∂WîÜV∆Bó∂RÁ&WfVÁDFVfV«BÇì∑&V∆V6RÇì∑◊”∑F∆≤ÊˆÊ&«W#◊&V∆V6S∞¢vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW'Wr«ˆñÁFW$VÊBì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwˆñÁFW&6Ê6V¬r«ˆñÁFW$VÊBì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"Çv&«W"r«&V∆V6Rì∑vñÊF˜rÊFDWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«&V∆V6Rì∂Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«fó6ñ&ñ∆óGíì∞¢GE&V∆V6S“Çì”Á∑&V∆V6RÇì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwˆñÁFW'Wr«ˆñÁFW$VÊBì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwˆñÁFW&6Ê6V¬r«ˆñÁFW$VÊBì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çv&«W"r«&V∆V6Rì∑vñÊF˜rÁ&V÷˜fTWfVÁD∆ó7FVÊW"ÇwvVÜñFRr«&V∆V6Rì∂Fˆ7V÷VÁBÁ&V÷˜fTWfVÁD∆ó7FVÊW"Çwfó6ñ&ñ∆óGñ6ÜÊvRr«fó6ñ&ñ∆óGíì∑”∞¢ñÁBÇì∞¢–¢–¢ñbÜ÷ˆFS””“v∆ófRró∞¢6V∆bÊñÊFñ6F˜"ÁFWáD6ˆÁFVÁC“u6Ü&ñÊrñ˜W"67&VV‚s∞¢ñbá67&VV‰ˆÊ«íó∞¢6ˆÁ7B7F˜6Ü&ñÊs“Çì”Á∂ñbÜ∆ófRÇíó∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑◊”∞¢'WGFˆ‚Çu7F˜6Ü&ñÊrr«7F˜6Ü&ñÊrì∞¢gVÊ7Fñˆ‚vF6Ö67&VVÂG&6≤áG&6≤ó∞¢G&6≤ÊˆÊVÊFVC“Çì”Á∞¢ñbÇ∆ófRÇó««67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥“”◊G&6≤ó&WGW&„∞¢6Ü&ñÊs÷f«6S∑7FGW2ÁFWáD6ˆÁFVÁC“u67&VV‚6Ü&ñÊr7F˜VB+rF&W7V÷R6Ü&ñÊrs∞¢ñbá67&VVÂ&W7V÷Ró∑67&VVÂ&W7V÷RÁFWáD6ˆÁFVÁC“u&W7V÷R6Ü&ñÊrs∑67&VVÂ&W7V÷RÊÜñFFV„÷f«6S∑–¢”∞¢G&6≤ÊˆÊ◊WFS“Çì”Á∂ñbÜ∆ófRÇíbg6Ü&ñÊrbg67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥”””◊G&6≤ó∑7FGW2ÁFWáD6ˆÁFVÁC“u67&VV‚6Ü&ñÊrW6VB'í'&˜w6W"+r&WGW&‚FÚtï$TB˜"&W6V∆V7Bñ˜W"67&VV‚s∂ñbá67&VVÂ&W7V÷Ró∑67&VVÂ&W7V÷RÁFWáD6ˆÁFVÁC“u&W6V∆V7B67&VV‚s∑67&VVÂ&W7V÷RÊÜñFFV„÷f«6S∑◊◊”∞¢G&6≤ÊˆÁVÊ◊WFS“Çì”Á∂ñbÜ∆ófRÇíbg6Ü&ñÊrbg67&VVÂ7G&V”ÚÊvWEfñFVıG&6∑2Çï≥”””◊G&6≤ó∑7FGW2ÁFWáD6ˆÁFVÁC“u6Ü&ñÊrñ˜W"67&VV‚s∂ñbá67&VVÂ&W7V÷Ró67&VVÂ&W7V÷RÊÜñFFV„◊G'VS∂∆7E&V6˜fW'ì“‘ñÊfñÊóGì∑&V6˜fW%&ˆˆ“Çì∑◊”∞¢ñbáG&6≤Á&VGï7FFS””“vVÊFVBróG&6≤ÊˆÊVÊFVBÇì∞¢–¢67&VVÂ&W7V÷S÷'WGFˆ‚Çu&W7V÷R6Ü&ñÊrr∆7ñÊ2Çì”Á∞¢67&VVÂ&W7V÷RÊFó6&∆VC◊G'VS∞¢∆WB6GW&S∞¢G'ó∞¢6GW&S÷vóBÊfñvF˜"Ê÷VFñFWfñ6W2ÊvWDFó7∆î÷VFñá∑fñFVÛß∂Fó7∆ï7W&f6S¢v÷ˆÊóF˜"w“∆VFñÛ¶f«6W“ì∞¢ñbÇ∆ófRÇíó∂6GW&RÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑&WGW&„∑–¢6ˆÁ7BÊWáC÷6GW&RÊvWEfñFVıG&6∑2Çï≥“«&Wfñ˜W46GW&S◊67&VVÂ7G&V“«&Wfñ˜W3◊&Wfñ˜W46GW&SÚÊvWEfñFVıG&6∑2Çï≥”∞¢ñbÇÊWáG«∆ÊWáBÁ&VGï7FFS””“vVÊFVBróFá&˜rW'&˜"ÇtÊÚ7FófR67&VV‚6V∆V7FVB‚rì∞¢6ˆÁ7B&W∆6V÷VÁG3’≤‚‚ÁVW'2Áf«VW2Çï“Ê÷Ü7ñÊ2VW#”Á∞¢6ˆÁ7B6VÊFW#◊VW"Á2ÊvWE6VÊFW'2ÇíÊfñÊBÜóFV””ÊóFV“ÁG&6≥””◊&Wfñ˜W2ì∞¢ñbá6VÊFW"óG'ó∂vóB6VÊFW"Á&W∆6UG&6≤ÜÊWáBì∑÷6F6á∂G&˜VW"áVW"ÊñBì∑–¢“ì∞¢7G&V“Á&V÷˜fUG&6≤á&Wfñ˜W2ì∑7G&V“ÊFEG&6≤ÜÊWáBì∑67&VVÂ7G&V”÷6GW&S∑6Ü&ñÊs◊G'VS∞¢vF6Ö67&VVÂG&6≤ÜÊWáBì∑67&VVÂ&W7V÷RÊÜñFFV„◊G'VS∞¢vóB&ˆ÷ó6RÊ∆¬á&W∆6V÷VÁG2ì∞¢&Wfñ˜W46GW&SÚÊvWEG&6∑3Ú‚ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢ñbÜ∆ófRÇíófˆñBˆ∆¬Çì∞¢÷6F6ÇÜW'&˜"ó∂6GW&SÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑–¢fñÊ∆«ó∂ñbá67&VVÂ&W7V÷Ró67&VVÂ&W7V÷RÊFó6&∆VC÷f«6S∑–¢“ì∞¢67&VVÂ&W7V÷RÊÜñFFV„◊G'VS∑vF6Ö67&VVÂG&6≤á67&VVÂ7G&V“ÊvWEfñFVıG&6∑2Çï≥“ì∞¢ñbá6Ü&ñÊró7FGW2ÁFWáD6ˆÁFVÁC“u6Ü&ñÊrñ˜W"67&VV‚s∞¢–¢–¢–¢Fñ÷W#◊6WDñÁFW'f¬ÇÇì”ÁfˆñBˆ∆¬Çí√Éì∞¢fˆñBˆ∆¬Çì∞¢÷6F6ÇÜW'&˜"ó∞¢VÊFñÊt6GW&SÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∞¢67&VVÂ7G&V”ÚÊvWEG&6∑2ÇíÊf˜$V6ÇáG&6≥”ÁG&6≤Á7F˜Çíì∑67&VVÂ7G&V”÷ÁV∆√∑6Ü&ñÊs÷f«6S∞¢7G&V”÷ÁV∆√∞¢ñbÜ∆ófRÇíó∞¢ñbá7F'FñÊuÊV¬bg6W76ñˆ‚ó∑Fˆ7BÜW'&˜%FWáBÜW'&˜"íì∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑&WGW&„∑–¢ñbá7F'FñÊuÊV¬ñFñ∆ˆrÊFF6WBÁvó&VD∆ófU7F'C“wG'VRs∞¢7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∞¢6ˆÁG&ˆ«2ÁVW'ï6V∆V7F˜$∆¬Çv'WGFˆ‚ríÊf˜$V6ÇÜ6ˆÁG&ˆ√”Ê6ˆÁG&ˆ¬ÊFó6&∆VC÷f«6Rì∞¢–¢÷fñÊ∆«ó∂ñbá7F'FñÊuÊV¬óÊVƒ'W7ì÷f«6S∑–¢–¢Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çwvó&VB◊7F˜÷∆ófR÷÷VFñr∆6∆VÁWì∞¢Fñ∆ˆrÊFDWfVÁD∆ó7FVÊW"Çv6∆˜6Rr¬Çì”Á∂ñbÇFñ∆ˆrÊ˜V‚ñ6∆VÁWÇì∑“ì∞¢WÜóBÊˆÊ6∆ñ6≥“Çì”Á∂Fñ∆ˆrÊ6∆˜6RÇì∂6∆VÁWÇì∑”∞¢ñbávF6Ö6∆˜Bó∑vF6Ö6∆˜BÊVÊBÜFñ∆ˆrì∂Fñ∆ˆrÁ6Ü˜rÇì∑÷V«6W∂Fˆ7V÷VÁBÊ&ˆGíÊVÊBÜFñ∆ˆrì∂Fñ∆ˆrÁ6Ü˜t÷ˆF¬Çì∑–¢fˆñB&WVW7BÇw7FGW2ríÁFÜV‚á&ˆˆ””Á∞¢ñbÇ∆ófRÇíó&WGW&„∞¢ñbá&ˆˆ“ó∞¢ñbÇávF6Ö6∆˜G««fˆñ6TˆÊ«ííbg&ˆˆ“Ê÷ˆFR”“wfˆñ6Rró∑7FGW2ÁFWáD6ˆÁFVÁC“á&ˆˆ“Ê÷ˆFS””“wÊV¬sÚtƒïdR'&ˆF67Bs¢u67&VV‚6Ü&ñÊrrí≤ró2«&VGí7FófRñ‚FÜó26ÜB‚w&˜Wfˆñ6Ró2VÊfñ∆&∆RVÁFñ¬óBVÊG2‚s∑&WGW&„∑–¢ñbá&VfW%67&VV‚bg&ˆˆ“Ê÷ˆFR”“v∆ófRró∑7FGW2ÁFWáD6ˆÁFVÁC“tÊ˜FÜW"∆ófR&ˆˆ“ó27FófRñ‚FÜó26ÜB‚s∑&WGW&„∑–¢ñbá&VfW%ÊV¬bg&ˆˆ“Ê÷ˆFR”“wÊV¬ró∑7FGW2ÁFWáD6ˆÁFVÁC◊&ˆˆ“Ê÷ˆFS””“wfˆñ6RsÚtVÊBFÜRw&˜Wfˆñ6R&ˆˆ“&Vf˜&RvˆñÊrƒïdR‚s¢tVÊB67&VV‚6Ü&ñÊr&Vf˜&RvˆñÊrƒïdR‚s∑&WGW&„∑–¢7FGW2ÁFWáD6ˆÁFVÁC◊&ˆˆ“Ê÷ˆFS””“wÊV¬sÚ~)xÚƒïdR(	BwVW7BÊV¬sß&ˆˆ“Ê÷ˆFS””“v∆ófRsÚ~)xÚƒïdR(	B67&VV‚6Ü&ñÊró2'VÊÊñÊr‚s¢tw&˜Wfˆñ6R6ÜBó2˜V‚‚s∞¢'WGFˆ‚á&ˆˆ“Ê÷ˆFS””“wfˆñ6RsÚt¶ˆñ‚fˆñ6R6ÜBsß&ˆˆ“Ê÷ˆFS””“wÊV¬sÚt¶ˆñ‚ƒïdRsß&ˆˆ“ÊÜ˜7C””◊VñCÚu&W7V÷R67&VV‚6Ü&ñÊrs¢uvF6Ç67&VV‚6Ü&Rr¬Çì”ÁfˆñBVÁFW"Çv¶ˆñ‚r«&ˆˆ“Ê÷ˆFR«&ˆˆ“ÊÜ˜7Bíì∞¢÷V«6W∞¢7FGW2ÁFWáD6ˆÁFVÁC◊&VfW%ÊV√Út6Üˆ˜6RÜ˜rFÚvÚƒïdR‚ñ˜W"6÷W&ó2ˆÊ«íW6VBf˜"∆ófRfñFVÚ‚sß&VfW%67&VV„Úu6Ü&Rñ˜W"67&VV‚vóFÇFÜó26ÜB‚ÊÚ6÷W&˜"÷ñ7&˜ÜˆÊR66W72‚sßfˆñ6TˆÊ«ìÚu7F'Bw&˜Wfˆñ6R6ÜB‚s¢u7F'Bfˆñ6R6ÜB˜"6Ü&Rñ˜W"67&VV‚‚s∞¢ñbá&VfW%ÊV¬bbvF6Ö6∆˜Bó∂Fñ∆ˆrÊFF6WBÁvó&VD∆ófU7F'C“wG'VRs∂6ˆÁ7BfñFVÛ÷'WGFˆ‚Çu7F'B∆ófRfñFVÚr∆WfVÁC”ÁfˆñBVÁFW"Çw7F'Br¬wÊV¬r∆ÁV∆¬∆f«6R«∂WfVÁB∆∂ñÊC¢wfñFVÚw“íì∑fñFVÚÊFF6WBÁvó&VEfñFVÙ6ˆÁ6VÁC“wG'VRs∑fñFVÚÊ6∆74Ê÷S“w&ñ÷'ís∂'WGFˆ‚Çu7F'BVFñÚ‘ˆÊ«íƒïdRr∆WfVÁC”ÁfˆñBVÁFW"Çw7F'Br¬wÊV¬r∆ÁV∆¬∆f«6R«∂WfVÁB∆∂ñÊC¢vVFñÚw“íì∑&WGW&„∑–¢ñbá&VfW%67&VV‚bbvF6Ö6∆˜Bñ'WGFˆ‚Çu7F'B67&VV‚6Ü&ñÊrr¬Çì”ÁfˆñBVÁFW"Çw7F'Br¬v∆ófRr∆ÁV∆¬«G'VRíì∞¢ñbÇ&VfW%67&VV‚ñ'WGFˆ‚Çu7F'Bfˆñ6R6ÜBr¬Çì”ÁfˆñBVÁFW"Çw7F'Br¬wfˆñ6Rríì∞¢ ¢ñbÇ&VfW%67&VV‚bbvF6Ö6∆˜Bbbfˆñ6TˆÊ«íñ'WGFˆ‚Çu7F'B67&VV‚6Ü&ñÊrr¬Çì”ÁfˆñBVÁFW"Çw7F'Br¬v∆ófRr∆ÁV∆¬«G'VRíì∞¢–¢“íÊ6F6ÇÜW'&˜#”Á∂ñbÜ∆ófRÇíó7FGW2ÁFWáD6ˆÁFVÁC÷W'&˜%FWáBÜW'&˜"ì∑“ì∞ß–†¢ÚÚ÷V÷&W"&W˜'BÜó7F˜'íW6W2Ê'&˜rWFÜVÁFñ6FVBFF&6R∆ˆˆ∑W‡¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂ñbÇWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷◊í◊7V&÷óGFVB◊&W˜'G5“ríó&WGW&„∂Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇv6ˆ÷◊VÊóGî÷VÁRrìÚÊ6∆˜6RÇì∂˜V‰◊ï7V&÷óGFVE&W˜'G2Çì∑“ì∞†¢ÚÚ&W˜'B6ˆÁG&ˆ«2&RFV∆VvFVB6Ú&W&VÊFW&VB6ˆ÷÷VÁG2ÊB6ˆ÷◊VÊóGíÜVFW'2&V÷ñ‚W6&∆R‡¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∞¢6ˆÁ7Bf∆s÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷f∆r÷∂ñÊE“rì∞¢ñbÜf∆ró∂WfVÁBÁ&WfVÁDFVfV«BÇì∂˜V‰WáFVÊFVDf∆rÜf∆rÊFF6WBÁvó&VDf∆t∂ñÊB∆f∆rÊFF6WBÁvó&VDf∆tñB≈tï$TEÙdƒuÙ¥î‰EÙƒ$T≈5∂f∆rÊFF6WBÁvó&VDf∆t∂ñÊE◊«¬v6ˆÁFVÁBrì∑&WGW&„∑–¢ñbÜWfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF◊vó&VB÷6ˆ÷◊VÊóGí÷f∆r÷6VÁFW%“ríbg7FFRÊ7FófT6ˆ÷◊VÊóGíó∂Fˆ7V÷VÁBÊvWDV∆V÷VÁD'îñBÇv6ˆ÷◊VÊóGî÷VÁRrìÚÊ6∆˜6RÇì∂˜V‰f∆t6VÁFW"á7FFRÊ7FófT6ˆ÷◊VÊóGíì∑–ß“ì∞†¶Fˆ7V÷VÁBÊFDWfVÁD∆ó7FVÊW"Çv6∆ñ6≤r∆WfVÁC”Á∂6ˆÁ7B'WGFˆ„÷WfVÁBÁF&vWBÊ6∆˜6W7BÇu∂FF÷6ˆ÷◊VÊóGí◊˜7B÷W66∆FU“rì∂6ˆÁ7B6ˆ÷◊VÊóGì◊7FFRÊ7FófT6ˆ÷◊VÊóGì∂ñbÇ'WGFˆÁ«¬6ˆ÷◊VÊóGíó&WGW&„∂˜VÂ&W˜'DW66∆Fñˆ‚Çw&W˜'G2r∆'WGFˆ‚ÊFF6WBÊ6ˆ÷◊VÊóGï˜7DW66∆FR∆6ˆ÷◊VÊóGí∆7ñÊ2Çì”Á∂ñbá7FFRÊ7FófT6ˆ÷◊VÊóGìÚÊñC””÷6ˆ÷◊VÊóGíÊñBñvóB˜V‰6ˆ÷◊VÊóGíÜ6ˆ÷◊VÊóGíÊñB¬v÷ˆFW&Fñˆ‚rì∑“ì∑“ì∞