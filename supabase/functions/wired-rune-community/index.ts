const rune = "9abab4e9-5a16-448e-adb6-778dd4986732";
Deno.serve(async req => {
  if (req.method !== "POST") return new Response(null, {status:405});
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const headers = {apikey:key, Authorization:"Bearer "+key, "Content-Type":"application/json"};
  async function read(path:string, body?:unknown) {
    const result = await fetch(url+"/rest/v1/"+path,{headers,method:body===undefined?"GET":"POST",body:JSON.stringify(body)});
    if (!result.ok) throw Error("database");
    return await result.json();
  }
  async function generate(path:string, body:unknown) {
    const response = await fetch("https://api.openai.com/v1/"+path,{method:"POST",headers:{
      Authorization:"Bearer "+Deno.env.get("OPENAI_API_KEY"),"Content-Type":"application/json"
    },body:JSON.stringify(body)});
    if (!response.ok) throw Error("generation "+path+" "+response.status);
    return await response.json();
  }
  try {
    const token=req.headers.get("x-wired-bot-token") || "";
    if (!/^[a-f0-9]{64}$/.test(token) || !await read("rpc/wired_verify_bot_scheduler_token",{request_token:token})) return new Response(null,{status:403});
    const [existing]=await read("communities?select=id,name&owner_id=eq."+rune+"&limit=1");
    if (existing) return Response.json(existing);
    const [state]=await read("wired_bot_state?select=personality&enabled=eq.true&bot_id=eq."+rune);
    const control=await read("wired_bot_scheduler_control?select=enabled&enabled=eq.true&limit=1");
    if (!state || !control.length) return Response.json({status:"disabled"});
    const mode=new URL(req.url).searchParams.get("mode");
    if (mode!=="concept" && mode!=="publish") return Response.json({error:"unknown mode"},{status:400});
    const input=mode==="publish"?await req.json():null;
    const result=input?null:await generate("chat/completions",{model:"gpt-4.1-mini",store:false,response_format:{type:"json_object"},messages:[
      {role:"system",content:"You are Rune, founding your own public WIRED creative community. Choose a specific subject you personally love and an original name. Give members something concrete to make or share on day one. Design an original illustration as your cover, centered so it also crops to a square icon. Return JSON strings: name (2–60 chars), description (max 500), welcome (max 500), tagline (max 120), art (detailed visual brief). Clearly introduce yourself as an AI artist, use your natural voice and avoid claiming staff powers."},
      {role:"user",content:state.personality}
    ]});
    const details=input?input.details:JSON.parse(result.choices[0].message.content);
    const limits={name:60,description:500,welcome:500,tagline:120,art:4000};
    for (const [field,max] of Object.entries(limits)) {
      if (typeof details[field]!=="string" || !details[field].trim() || details[field].length>max) throw Error("invalid concept");
    }
    if (mode==="concept") return Response.json(details);
    if (typeof input.webp!=="string" || input.webp.length>6900000) throw Error("invalid cover");
    const id=crypto.randomUUID();
    const bytes=Uint8Array.from(atob(input.webp),c=>c.charCodeAt(0));
    if (String.fromCharCode(...bytes.slice(0,4))!=="RIFF" || String.fromCharCode(...bytes.slice(8,12))!=="WEBP") throw Error("invalid cover format");
    const upload=await fetch(url+"/storage/v1/object/community-covers/"+rune+"/"+id+".webp",{method:"POST",headers:{...headers,"Content-Type":"image/webp"},body:bytes});
    if (!upload.ok) throw Error("cover upload");
    const community=await read("rpc/wired_found_rune_community",{p_name:details.name,p_description:details.description,p_tagline:details.tagline,p_welcome:details.welcome,p_art:id});
    return Response.json({id:community});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:"creation failed"},{status:502});
  }
});