(() => {
"use strict";
const inbox="WIREDAdministration@gmail.com";
const standard=[{name:"email",label:"Your reply email",type:"email",max:254},{name:"subject",label:"Subject",max:150},{name:"description",label:"Brief description (no sensitive attachments)",type:"textarea",max:3000}];
const location={name:"location",label:"WIRED content URL or post, chat, or member identifier",type:"textarea",max:1500};
const types=[
{id:"support",title:"General support & legal inquiries",fields:standard},
{id:"abuse",title:"Safety & abuse report",fields:[standard[0],location,{...standard[2],label:"What happened? Include only information needed to locate and understand the report."}]},
{id:"intimate",title:"Nonconsensual intimate image removal",intro:"For a person depicted in intimate content shared without consent, or their authorized representative. Do not attach or re-upload the image. This preview is an email preparation aid; the dedicated removal and receipt system is not yet available.",fields:[standard[0],{name:"relationship",label:"I am",options:["The person depicted","An authorized representative"]},location,{name:"authority",label:"If representing someone, briefly explain your authority",max:500,optional:true},{name:"goodfaith",label:"I have a good-faith belief that the intimate content was published without the depicted person's consent.",type:"checkbox"},{name:"signature",label:"Electronic signature",max:200}]},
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
const form=element("form");const controls=[];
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
panel.append(form);root.append(panel);
}
if(window.location.hash){const target=document.getElementById(window.location.hash.slice(1));if(target?.tagName==="DETAILS")target.open=true;}
})();
