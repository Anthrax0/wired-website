(() => {
"use strict";
const inbox="WIREDAdministration@gmail.com";
// Release gate: only enable after the public policy, trusted rate-limiting gateway,
// real staff alerts, CAPTCHA privacy review and end-to-end tests are approved.
// Configure public site key only; never include server secrets in this file.
const intake=Object.freeze({enabled:false,endpoint:"",sitekey:""});
const online=Boolean(intake.enabled&&intake.sitekey&&/^https:\/\//.test(intake.endpoint));
let captchaLoad;
function loadCaptcha(){
 if(window.turnstile?.render)return Promise.resolve(window.turnstile);
 if(captchaLoad)return captchaLoad;
 captchaLoad=new Promise((resolve,reject)=>{
 const script=document.createElement("script");
 script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
 script.async=true;
 const timeout=setTimeout(()=>{script.remove();reject(Error("Verification unavailable"));},15000);
 script.onload=()=>{clearTimeout(timeout);if(window.turnstile?.render)resolve(window.turnstile);else reject(Error("Verification unavailable"));};
 script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error("Verification unavailable"));};
 document.head.append(script);
 }).catch(error=>{captchaLoad=null;throw error;});
 return captchaLoad;
}
if(online){const notice=document.querySelector("[data-intake-notice]");if(notice)notice.textContent="Submit a request securely or prepare an email to WIRED Administration. Keep the receipt after confirmed submission. Do not send sensitive attachments.";}

const standard=[{name:"email",label:"Your reply email",type:"email",max:254},{name:"subject",label:"Subject",max:150},{name:"description",label:"Brief description (no sensitive attachments)",type:"textarea",max:3000}];
const location={name:"location",label:"WIRED content URL or post, chat, or member identifier",type:"textarea",max:1500};
const types=[
{id:"support",title:"General support & legal inquiries",fields:standard},
{id:"abuse",title:"Safety & abuse report",fields:[standard[0],location,{...standard[2],label:"What happened? Include only information needed to locate and understand the report."}]},
{id:"intimate",title:"Nonconsensual intimate image removal",intro:"For a person depicted in intimate content shared without consent, or their authorized representative. Do not attach or re-upload the image. You may prepare an email or use secure submission when available.",fields:[standard[0],{name:"relationship",label:"I am",options:["The person depicted","An authorized representative"]},location,{name:"authority",label:"If representing someone, briefly explain your authority",max:500,optional:true},{name:"goodfaith",label:"I have a good-faith belief that the intimate content was published without the depicted person's consent.",type:"checkbox"},{name:"signature",label:"Electronic signature",max:200}]},
{id:"copyright",title:"Copyright & DMCA inquiries",intro:"General copyright inquiries only. The designated DMCA agent and formal notice/counter-notice procedures are not yet configured.",fields:[standard[0],location,standard[2]]},
{id:"privacy",title:"Privacy & account data requests",intro:"WIRED may need to verify your identity securely before fulfilling a request. Do not email identity documents or passwords.",fields:[standard[0],{name:"request",label:"Request type",options:["Access my data","Correct my data","Delete my account/data","Other privacy request"]},{name:"account",label:"WIRED user ID (if applicable)",max:150,optional:true},standard[2]]},
{id:"security",title:"Security vulnerability report",intro:"Report responsibly. Do not include credentials, access tokens, private keys, or other members' personal information.",fields:[standard[0],{name:"feature",label:"Affected feature",max:150},standard[2]]}
];
const root=document.getElementById("requests");
const element=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
for(const type of types){
const panel=element("details");panel.id=type.id;
panel.append(element("summary",type.title));
if(type.intro)panel.append(element("p",type.intro));
const form=element("form");form.method="post";const controls=[];
for(const field of type.fields){
const label=element("label"),control=element(field.options?"select":field.type==="textarea"?"textarea":"input");
control.name=field.name;control.required=!field.optional;
if(field.options){for(const value of field.options){const option=element("option",value);option.value=value;control.append(option);}}
else if(field.type!=="textarea")control.type=field.type||"text";
if(field.max)control.maxLength=field.max;
if(field.type==="checkbox"){label.className="check";label.append(control,element("span",field.label));}
else{label.append(element("span",field.label),control);}
form.append(label);controls.push([field,control]);
}
const prepare=element("button","Prepare email draft");prepare.type="submit";form.append(prepare);
const result=element("div");result.hidden=true;
const output=element("textarea");output.className="draft-output";output.readOnly=true;
output.setAttribute("aria-label","Prepared email text");
const copy=element("button","Copy draft");copy.type="button";
const email=element("a","Open email app");email.href="mailto:"+inbox+"?subject="+encodeURIComponent("WIRED: "+type.title);
const status=element("p");status.setAttribute("role","status");status.className="muted";
const actions=element("div");actions.className="actions";actions.append(copy,email);
result.append(element("p","Copy the draft, open your email app, paste it into the message and send it to WIRED Administration. Nothing has been submitted yet."),output,actions,status);
form.append(result);
form.addEventListener("submit",event=>{
event.preventDefault();
if(!form.reportValidity())return;
output.value=type.title+"\n\n"+controls.map(([field,control])=>field.label+": "+(field.type==="checkbox"?(control.checked?"Confirmed":"Not confirmed"):control.value.trim())).join("\n\n");
result.hidden=false;status.textContent="Draft prepared locally. No report has been submitted.";output.focus();
});
form.addEventListener("input",()=>{result.hidden=true;output.value="";status.textContent="";});
copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(output.value);status.textContent="Draft copied. Send it using your email app.";}catch{output.focus();output.select();status.textContent="Select and copy the draft manually.";}});

if(online){
 const secure=element("button","Start secure submission");secure.type="button";
 const verification=element("div");verification.hidden=true;
 const submit=element("button","Submit request");submit.type="button";submit.hidden=true;submit.disabled=true;
 const feedback=element("p");feedback.setAttribute("role","status");
 const cancel=element("button","Cancel verification");cancel.type="button";cancel.hidden=true;
 form.append(secure,verification,submit,cancel,feedback);
 let widget=null,token="",busy=false,generation=0,loading=false;
 function stopVerification(){
  generation++;loading=false;token="";submit.disabled=true;submit.hidden=true;cancel.hidden=true;secure.hidden=false;
  if(widget!==null){try{window.turnstile?.remove(widget);}catch{}widget=null;}
  verification.replaceChildren();verification.hidden=true;
 }
 function check(){
  const relationship=controls.find(([field])=>field.name==="relationship")?.[1];
  const authority=controls.find(([field])=>field.name==="authority")?.[1];
  if(authority)authority.required=relationship?.value==="An authorized representative";
  return form.reportValidity();
 }
 secure.addEventListener("click",async()=>{
  if(busy||loading||!check())return;
  loading=true;const attempt=++generation;secure.hidden=true;cancel.hidden=false;feedback.textContent="Loading verification…";
  try{
   const turnstile=await loadCaptcha();
   if(attempt!==generation)return;
   verification.hidden=false;submit.hidden=false;
   widget=turnstile.render(verification,{sitekey:intake.sitekey,action:"wired_legal_intake","response-field":false,callback:value=>{if(attempt===generation){token=value;submit.disabled=busy;feedback.textContent="Verification complete. Submit when ready.";}},"expired-callback":()=>{if(attempt===generation){token="";submit.disabled=true;feedback.textContent="Verification expired. Please verify again.";}},"error-callback":()=>{if(attempt===generation){stopVerification();feedback.textContent="Verification unavailable. Retry or use the email option.";}}});
  }catch{if(attempt===generation){stopVerification();feedback.textContent="Verification unavailable. Retry or use the email option.";}}
  finally{if(attempt===generation)loading=false;}
 });
 cancel.onclick=()=>{if(!busy){stopVerification();feedback.textContent="Verification canceled. Nothing was submitted.";}};
 submit.onclick=async()=>{
  if(busy||!token||!check())return;
  busy=true;submit.disabled=true;cancel.disabled=true;prepare.disabled=true;feedback.textContent="Submitting request…";
  const fields=Object.fromEntries(controls.map(([field,control])=>[field.name,field.type==="checkbox"?control.checked:control.value.trim()]));
  const captcha=token;token="";
  for(const [,control] of controls)control.disabled=true;
  try{
   const response=await fetch(intake.endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({category:type.id,fields,captcha}),credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)});
   const receipt=await response.json();
   if(response.status!==201||typeof receipt?.receipt!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receipt.receipt))throw Error("Unconfirmed");
   form.reset();result.hidden=true;output.value="";status.textContent="";
   feedback.textContent="Request received. Save this receipt: "+receipt.receipt+". WIRED Administration will review your request.";
  }catch{feedback.textContent="Submission not confirmed. Your request may or may not have arrived. Keep the details and contact WIRED Administration if needed; avoid repeated submissions.";}
  finally{busy=false;stopVerification();cancel.disabled=false;prepare.disabled=false;for(const [,control] of controls)control.disabled=false;}
 };
}

panel.append(form);root.append(panel);
}
if(window.location.hash){const target=document.getElementById(window.location.hash.slice(1));if(target?.tagName==="DETAILS")target.open=true;}
})();
