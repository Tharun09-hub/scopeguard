import { createClient } from "npm:@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!;
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const allowed=Deno.env.get("APP_ORIGIN")||"";
const db=createClient(url,secret,{auth:{persistSession:false}});
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":allowed,"Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"}});
const hash=async(t:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==allowed)return json({error:"Origin forbidden"},403);
 if(req.method==="OPTIONS")return json({});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
 const body=await req.json();
 if(body.action==="create"||body.action==="list"){
  const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer /i,"");
  const {data:{user},error}=await db.auth.getUser(bearer);
  if(error||!user)return json({error:"Sign in required"},401);
  if(body.action==="list"){
   const {data,error}=await db.from("client_approvals").select("request_id,decision,approver_name,comments,decided_at,expires_at,snapshot").eq("owner_id",user.id);
   if(error)throw error;return json({approvals:data});
  }
  if(typeof body.requestId!=="string"||body.requestId.length>100)return json({error:"Invalid request"},400);
  const {data:row,error:readErr}=await db.from("workspace_state").select("data").eq("owner_id",user.id).single();
  if(readErr||!row)return json({error:"Save your workspace first"},404);
  const r=row.data?.changes?.find((r:any)=>r.id===body.requestId);
  const p=row.data?.projects?.find((p:any)=>p.id===r?.project);
  if(!r||!p||typeof r.amount!=="number"||r.amount<0||!Number.isFinite(r.amount)||!["INR","USD","EUR","GBP"].includes(p.currency))return json({error:"Invalid saved change request"},400);
  if(!["Draft","Sent","Viewed"].includes(r.status))return json({error:"Only pending requests can be shared"},409);
  const snapshot={title:String(r.title).slice(0,300),details:String(r.details).slice(0,15000),project:String(p.name).slice(0,300),client:String(p.client).slice(0,300),amount:r.amount,currency:p.currency,hours:r.hours};
  const raw=token(), token_hash=await hash(raw), expires_at=new Date(Date.now()+7*86400000).toISOString();
  const {data:existing}=await db.from("client_approvals").select("id,decision").eq("owner_id",user.id).eq("request_id",r.id).maybeSingle();
  if(existing?.decision)return json({error:"This request already has a final decision"},409);
  let error2;
  if(existing){const {data,error}=await db.from("client_approvals").update({token_hash,expires_at,snapshot}).eq("id",existing.id).is("decision",null).select("id");if(error||data?.length!==1)return json({error:"Request already decided or could not be updated"},409)}
  else{const {error}=await db.from("client_approvals").insert({owner_id:user.id,request_id:r.id,token_hash,expires_at,snapshot});error2=error}
  if(error2)return json({error:"Could not create link; retry"},409);
  return json({token:raw,expires_at});
 }
 if(typeof body.token!=="string"||!/^[0-9a-f]{64}$/.test(body.token))return json({error:"Invalid approval link"},404);
 const token_hash=await hash(body.token);
 const {data:r,error}=await db.from("client_approvals").select("id,snapshot,decision,decided_at,expires_at").eq("token_hash",token_hash).maybeSingle();
 if(error||!r||Date.parse(r.expires_at)<=Date.now())return json({error:"Invalid or expired approval link"},404);
 if(body.action==="view")return json({snapshot:r.snapshot,decision:r.decision,decided_at:r.decided_at,expires_at:r.expires_at});
 if(body.action!=="decide"||!["Approved","Rejected"].includes(body.decision)||typeof body.name!=="string"||!body.name.trim()||body.name.length>150||typeof body.comments!=="string"||body.comments.length>2000)return json({error:"Invalid decision"},400);
 const {data:changed,error:writeErr}=await db.from("client_approvals").update({decision:body.decision,approver_name:body.name.trim(),comments:body.comments,decided_at:new Date().toISOString()}).eq("id",r.id).eq("token_hash",token_hash).is("decision",null).gt("expires_at",new Date().toISOString()).select("decision,decided_at");
 if(writeErr||changed?.length!==1)return json({error:"Already decided or expired"},409);
 return json(changed[0]);
 }catch{return json({error:"Approval service unavailable"},500)}
});
