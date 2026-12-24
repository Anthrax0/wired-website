// Review candidate. Deploy as a public edge function only after isolated tests,
// verified alert delivery, staff workflow, rate limits, and approved policies.
// No report content or credentials should be written to logs.
const categories = {
 support: {email:254,subject:150,description:3000},
 abuse: {email:254,location:1500,description:3000},
 intimate: {email:254,relationship:80,location:1500,authority:500,goodfaith:0,signature:200},
 copyright: {email:254,location:1500,description:3000},
 privacy: {email:254,request:80,account:150,description:3000},
 security: {email:254,feature:150,description:3000}
} as const;
const optional = new Set(["authority","account"]);
const json = (status:number, value:unknown, origin:string) => new Response(JSON.stringify(value), {
 status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Vary":"Origin"}
});
async function readBody(req:Request) {
 const reader=req.body?.getReader();
 if(!reader) throw Error("empty");
 const decoder=new TextDecoder("utf-8",{fatal:true});let size=0,body="";
 try {while(true){const {done,value}=await reader.read();if(done)break;
 size+=value.byteLength;if(size>24000){await reader.cancel();throw Error("large");}
 body+=decoder.decode(value,{stream:true});}body+=decoder.decode();return JSON.parse(body);}
 finally{reader.releaseLock();}
}
Deno.serve(async(req)=>{
 const origin=req.headers.get("Origin")||"";
 const allowed=(Deno.env.get("WIRED_LEGAL_ALLOWED_ORIGINS")||"").split(",").map(s=>s.trim()).filter(Boolean);
 if(!origin||!allowed.includes(origin)) return new Response(null,{status:403});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type","Access-Control-Max-Age":"600","Vary":"Origin"}});
 if(req.method!=="POST")return json(405,{error:"Method not allowed"},origin);
 if(!req.headers.get("Content-Type")?.startsWith("application/json"))return json(415,{error:"JSON required"},origin);
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),secret=Deno.env.get("WIRED_LEGAL_TURNSTILE_SECRET"),host=Deno.env.get("WIRED_LEGAL_TURNSTILE_HOST");
 // A trusted gateway must enforce source/global throttling before this
 // function. The release operator must verify that separately; CAPTCHA
 // and the database's secondary email cap are not substitutes.
 if(Deno.env.get("WIRED_LEGAL_INTAKE_ENABLED")!=="true"||!url||!key||!secret||!host)return json(503,{error:"Online submission is not available. Contact WIRED Administration."},origin);
 try {
 const body=await readBody(req);
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.category!=="string"||!Object.hasOwn(categories,body.category)||typeof body.captcha!=="string"||!body.captcha||body.captcha.length>2048||!body.fields||typeof body.fields!=="object"||Array.isArray(body.fields))return json(400,{error:"Invalid request"},origin);
 const fields=body.fields as Record<string,unknown>;
 const rules=categories[body.category as keyof typeof categories] as Record<string,number>;
 if(Object.keys(fields).some(k=>!Object.hasOwn(rules,k)))return json(400,{error:"Invalid fields"},origin);
 const details:Record<string,string|boolean>={};
 for(const [name,max] of Object.entries(rules)){
 const v=fields[name];
 if(max===0){if(v!==true)return json(400,{error:"Confirmation required"},origin);details[name]=true;continue;}
 if(optional.has(name)&&(v===undefined||v===""))continue;
 if(typeof v!=="string"||!v.trim()||v.length>max)return json(400,{error:"Check required fields"},origin);
 details[name]=v.trim();
 }
 const email=String(details.email);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json(400,{error:"Invalid reply email"},origin);
 delete details.email;
 if(body.category==="intimate"&&(!["The person depicted","An authorized representative"].includes(String(details.relationship))||(details.relationship==="An authorized representative"&&!details.authority)))return json(400,{error:"Confirm your relationship to the person depicted"},origin);
 if(body.category==="privacy"&&!["Access my data","Correct my data","Delete my account/data","Other privacy request"].includes(String(details.request)))return json(400,{error:"Invalid privacy request"},origin);
 const captchaResponse=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret,response:body.captcha}),signal:AbortSignal.timeout(7000)});
 if(!captchaResponse.ok)return json(503,{error:"Verification unavailable"},origin);
 const verified=await captchaResponse.json();
 if(verified.success!==true||verified.hostname!==host||verified.action!=="wired_legal_intake")return json(400,{error:"Verification failed; please retry"},origin);
 const stored=await fetch(url+"/rest/v1/rpc/wired_submit_legal_request",{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_category:body.category,p_reply_email:email,p_details:details}),signal:AbortSignal.timeout(8000)});
 if(!stored.ok){const e=await stored.json().catch(()=>null);return json(e?.code==="P0001"?429:503,{error:"Request not confirmed. Please retry or contact WIRED Administration."},origin);}
 const receipt=await stored.json();
 if(typeof receipt!=="string"||!/^[0-9a-f-]{36}$/i.test(receipt))return json(503,{error:"Request not confirmed. Contact WIRED Administration."},origin);
 return json(201,{receipt},origin);
 }catch{return json(503,{error:"Request not confirmed. Please retry or contact WIRED Administration."},origin);}
});
