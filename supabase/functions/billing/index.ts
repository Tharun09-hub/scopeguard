import { createClient } from "npm:@supabase/supabase-js@2";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
const origin=Deno.env.get("APP_ORIGIN")||"";
const key=Deno.env.get("RAZORPAY_KEY_ID")||"", secret=Deno.env.get("RAZORPAY_KEY_SECRET")||"";
const plans:Record<string,{id:string,amount:number}>={freelancer:{id:Deno.env.get("RAZORPAY_PLAN_FREELANCER")||"",amount:99900},agency:{id:Deno.env.get("RAZORPAY_PLAN_AGENCY")||"",amount:299900},business:{id:Deno.env.get("RAZORPAY_PLAN_BUSINESS")||"",amount:799900}};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"}});
async function api(path:string,options:RequestInit={}){
 if(!key.startsWith("rzp_test_")||!secret)throw new Error("Test Razorpay credentials are not configured");
 const r=await fetch("https://api.razorpay.com/v1/"+path,{...options,headers:{Authorization:"Basic "+btoa(key+":"+secret),"Content-Type":"application/json"},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error("Razorpay test API error: "+r.status);return await r.json();
}
async function refresh(id:string){const sub=await api("subscriptions/"+encodeURIComponent(id));const plan=Object.keys(plans).find(k=>plans[k].id===sub.plan_id);if(!plan)throw new Error("Unknown plan");
 const active=sub.status==="active"&&Number(sub.paid_count)>0&&Number(sub.current_end)>Date.now()/1000;
 const status=active?"active":String(sub.status);
 const paid_until=active?new Date(sub.current_end*1000).toISOString():null;
 const {error}=await db.from("billing_subscriptions").update({status,paid_until,updated_at:new Date().toISOString()}).eq("provider_id",id).eq("plan",plan);if(error)throw error;return {status,paid_until};
}
async function verify(raw:string,signature:string){const s=Deno.env.get("RAZORPAY_WEBHOOK_SECRET");if(!s||!/^([0-9a-f]{64})$/.test(signature))return false;const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(s),{name:"HMAC",hash:"SHA-256"},false,["verify"]);return crypto.subtle.verify("HMAC",k,new Uint8Array(signature.match(/../g)!.map(x=>parseInt(x,16))),new TextEncoder().encode(raw))}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return json({});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
 const raw=await req.text();if(raw.length>500000)return json({error:"Payload too large"},413);
 const sig=req.headers.get("x-razorpay-signature");
 if(sig){if(!await verify(raw,sig))return json({error:"Invalid signature"},401);const event=JSON.parse(raw),id=event.payload?.subscription?.entity?.id;if(typeof id==="string"){const {data}=await db.from("billing_subscriptions").select("provider_id").eq("provider_id",id).maybeSingle();if(data)await refresh(id)}return json({ok:true})}
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return json({error:"Origin forbidden"},403);
 const bearer=(req.headers.get("Authorization")||"").replace(/^Bearer /i,"");
 const {data:{user},error}=await db.auth.getUser(bearer);if(error||!user)return json({error:"Sign in required"},401);
 const body=JSON.parse(raw);
 const {data:existing,error:readError}=await db.from("billing_subscriptions").select("plan,provider_id,status,paid_until,checkout_url").eq("owner_id",user.id).maybeSingle();if(readError)throw readError;
 if(body.action==="status"){if(existing?.provider_id){const r=await refresh(existing.provider_id);return json({...existing,...r,test:true})}return json({plan:"free",status:existing?.status||"free",test:true})}
 if(body.action!=="create"||!Object.hasOwn(plans,body.plan))return json({error:"Invalid plan"},400);
 if(!key.startsWith("rzp_test_")||!secret||!plans[body.plan].id)return json({error:"Razorpay test setup is not complete"},503);
 if(existing)return json({error:"A subscription already exists. Refresh status or contact support to change plans."},409);
 const chosen=plans[body.plan];const providerPlan=await api("plans/"+encodeURIComponent(chosen.id));if(providerPlan.period!=="monthly"||providerPlan.interval!==1||providerPlan.item?.amount!==chosen.amount||providerPlan.item?.currency!=="INR")return json({error:"Test plan price mismatch"},409);
 const {error:lock}=await db.from("billing_subscriptions").insert({owner_id:user.id,plan:body.plan});if(lock)return json({error:"Checkout already started"},409);
 const sub=await api("subscriptions",{method:"POST",body:JSON.stringify({plan_id:chosen.id,total_count:12,quantity:1,customer_notify:0})});
 if(!sub.id||!/^https:\/\/(rzp\.io|razorpay\.com)\//.test(sub.short_url||""))throw new Error("Unexpected checkout response");
 const {error:write}=await db.from("billing_subscriptions").update({provider_id:sub.id,checkout_url:sub.short_url,status:sub.status}).eq("owner_id",user.id);if(write)throw write;
 return json({checkout_url:sub.short_url,test:true});
 }catch(e){return json({error:e instanceof Error?e.message:"Billing unavailable"},502)}
});
