// Review candidate only. Integrate into the authenticated global staff route
// after SQL, MFA enrollment, alerting, and permission tests have passed.
// Pass the existing authenticated Supabase client, never a service key.
// Render only text nodes; never render reporter-supplied HTML or clickable URLs.
export function mountWiredLegalQueue(root,client){
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const title=node("h2","Legal & Safety Reports");
 const hint=node("p","Restricted to human WIRED owners and administrators with verified two-factor authentication.");
 const filter=node("select");filter.setAttribute("aria-label","Filter reports");
 for(const [value,label] of [["open","Unresolved"],["new","New"],["reviewing","Under review"],["resolved","Resolved"],["all","All reports"]]){
 const opt=node("option",label);opt.value=value;filter.append(opt);}
 const refresh=node("button","Refresh");refresh.type="button";
 const counts=node("p");counts.setAttribute("aria-live","polite");
 const message=node("p");message.setAttribute("role","status");
 const list=node("section"),detail=node("section");
 detail.setAttribute("aria-label","Report details");
 const prev=node("button","Previous"),next=node("button","Next");
 prev.type=next.type="button";
 root.replaceChildren(title,hint,counts,filter,refresh,message,list,prev,next,detail);
 const labels={support:"Support / legal inquiry",abuse:"Safety & abuse",intimate:"Intimate image removal",copyright:"Copyright",privacy:"Privacy / account data",security:"Security vulnerability"};
 const statusLabels={new:"New",reviewing:"Under review",resolved:"Resolved"};
 let offset=0,active=true,sequence=0,viewSequence=0,selected=null;
 function clearDetail(){viewSequence++;selected=null;detail.replaceChildren();}
 function fail(){counts.textContent='';clearDetail();list.replaceChildren();prev.disabled=next.disabled=true;message.textContent="Unable to access reports. Verify your WIRED staff permissions and two-factor session, or try again.";}
 async function load(){
 const token=++sequence;clearDetail();counts.textContent='';list.replaceChildren();prev.disabled=next.disabled=true;message.textContent="Loading reports…";
 try{
 const {data,error}=await client.rpc("wired_legal_staff_list",{p_status:filter.value,p_offset:offset});
 if(!active||token!==sequence)return;
 if(error||!Array.isArray(data)){fail();return;}
 void client.rpc('wired_legal_staff_counts').then(({data:totals,error:countError})=>{if(!active||token!==sequence)return;if(!countError&&totals&&['unresolved','new','priority'].every(k=>Number.isSafeInteger(totals[k])&&totals[k]>=0))counts.textContent=totals.unresolved+' unresolved · '+totals.new+' new · '+totals.priority+' priority';}).catch(()=>{});
 message.textContent=data.length?"Showing "+(offset+1)+"–"+(offset+data.length):"No reports in this view.";
 for(const row of data){
 const article=node("article");article.className="settings-form";const heading=node("h3",labels[row.category]||"Report");
 const received=node("p","Received: "+new Date(row.received_at).toLocaleString());
 const status=node("p",statusLabels[row.status]||"Unknown status");
 const open=node("button","Review report");open.type="button";
 open.addEventListener("click",()=>void view(row.id));
 article.append(heading,received,status);
 if(row.category==="intimate"&&row.status!=="resolved"){
 const deadline=node("p","48-hour reference: "+new Date(Date.parse(row.received_at)+48*3600000).toLocaleString()+" (verify applicable legal deadline).");
 article.append(deadline);}
 article.append(open);list.append(article);}
 prev.disabled=offset===0;next.disabled=data.length!==25;
 }catch{if(active&&token===sequence)fail();}
 }
 async function view(id){
 clearDetail();const token=viewSequence,loadToken=sequence;detail.append(node("p","Loading report…"));
 try{
 const {data,error}=await client.rpc("wired_legal_staff_view",{p_id:id});
 if(!active||token!==viewSequence||loadToken!==sequence)return;
 if(error||!data||data.id!==id){fail();return;}
 selected=data;detail.replaceChildren(node("h3",labels[data.category]||"Report"),node("p","Receipt: "+data.id),node("p","Reply email: "+data.reply_email),node("p","Received: "+new Date(data.received_at).toLocaleString()),node("p","Status: "+(statusLabels[data.status]||"Unknown")));
 for(const [key,value] of Object.entries(data.details||{})){detail.append(node("h4",key),node("p",typeof value==="boolean"?(value?"Confirmed":"Not confirmed"):String(value)));}
 const close=node("button","Close report");close.type="button";close.onclick=clearDetail;detail.append(close);
 const nextStatus=data.status==="new"?"reviewing":data.status==="reviewing"?"resolved":data.status==="resolved"?"reviewing":null;
 if(nextStatus){const action=node("button",nextStatus==="resolved"?"Mark resolved":data.status==="resolved"?"Reopen report":"Begin review");action.type="button";
 action.onclick=async()=>{
 if(!active||selected?.id!==id)return;
 if(nextStatus==="resolved"&&!confirm("Confirm the request has been handled and any necessary response and legal steps are complete."))return;
 action.disabled=true;try{
 const {error,data:result}=await client.rpc("wired_legal_staff_status",{p_id:id,p_expected:data.status,p_next:nextStatus});
 if(!active||token!==viewSequence||loadToken!==sequence)return;
 if(error||result!==nextStatus){clearDetail();message.textContent="Status update not confirmed. Refresh before trying again.";return;}
 await load();
 }catch{if(active&&token===viewSequence){clearDetail();message.textContent="Status update not confirmed. Refresh before trying again.";}}
 };detail.append(action);}
 }catch{if(active&&token===viewSequence&&loadToken===sequence)fail();}
 }
 filter.onchange=()=>{offset=0;void load();};refresh.onclick=()=>void load();
 prev.onclick=()=>{offset=Math.max(0,offset-25);void load();};
 next.onclick=()=>{offset+=25;void load();};
 // Host must call cleanup on sign-out, role change, route exit, or backgrounding.
 void load();
 return ()=>{active=false;sequence++;clearDetail();root.replaceChildren();};
}
