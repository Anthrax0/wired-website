import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const token=req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:"Sign in first."},401);
 const body=await req.json().catch(()=>null);
 if(typeof body?.report!=="string"||!uuid.test(body.report))return json({error:"Invalid report."},400);
 try{
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user)return json({error:"Sign in first."},401);
  const run=(phase:string)=>db.rpc("wired_staff_watch_shutdown",{p_actor:user.id,p_report:body.report,p_phase:phase});
  const prepared=await run("prepare");
  if(prepared.error)return json({error:prepared.error.code==="42501"?"Administrator access required.":"Could not authorize shutdown."},prepared.error.code==="42501"?403:500);
  if(prepared.data?.state==="stopped")return json({state:"stopped"});
  if(prepared.data?.state!=="provider")return json({error:"The reported party has ended, changed, or is unavailable."},409);
  const id=prepared.data.session_id;
  if(typeof id!=="string"||!uuid.test(id))return json({error:"Invalid shared browser session."},502);
  const key=Deno.env.get("HYPERBEAM_API_KEY");
  if(!key)return json({error:"Shared browser shutdown is not configured."},503);
  const stopped=await fetch("https://engine.hyperbeam.com/v0/vm/"+id,{method:"DELETE",headers:{Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)});
  if(!stopped.ok&&![404,410].includes(stopped.status))return json({error:"The provider did not confirm shutdown. Retry or contact support."},502);
  const finished=await run("finish");
  if(finished.error||finished.data?.state!=="stopped")return json({error:"The provider session ended, but the WIRED report update could not be confirmed."},502);
  return json({state:"stopped"});
 }catch{return json({error:"Could not complete the emergency shutdown."},500);}
});