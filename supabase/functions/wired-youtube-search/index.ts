import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:"Sign in to search."},401);
 const body=await req.json().catch(()=>null);
 const q=typeof body?.query==="string"?body.query.trim():"";
 if(q.length<2||q.length>100)return json({error:"Enter a search from 2 to 100 characters."},400);
 try{
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user)return json({error:"Sign in to search."},401);
  const key=Deno.env.get("YOUTUBE_API_KEY");
  if(!key)return json({error:"In-app search is not configured yet. Open YouTube search or paste a video link.",code:"not_configured"},503);
  const reserved=await db.rpc("wired_reserve_youtube_search",{p_actor:user.id});
  if(reserved.error)return json({error:"Search temporarily unavailable."},503);
  if(!reserved.data)return json({error:"Search limit reached for today. Open YouTube search or paste a link.",code:"quota"},429);
  const url=new URL("https://www.googleapis.com/youtube/v3/search");
  for(const [k,v] of Object.entries({part:"snippet",type:"video",q,maxResults:"12",videoEmbeddable:"true",videoSyndicated:"true",safeSearch:"strict",key}))url.searchParams.set(k,v);
  const result=await fetch(url,{signal:AbortSignal.timeout(8000)});
  if(!result.ok)return json({error:"YouTube search is temporarily unavailable. Try a link instead."},502);
  const data=await result.json();
  const videos=(Array.isArray(data.items)?data.items:[]).filter((v:any)=>/^[A-Za-z0-9_-]{11}$/.test(v?.id?.videoId||"")).map((v:any)=>({id:v.id.videoId,title:String(v.snippet?.title||"YouTube video").slice(0,300),channel:String(v.snippet?.channelTitle||"").slice(0,100)}));
  return json({videos});
 }catch{return json({error:"Could not complete the search."},500);}
});