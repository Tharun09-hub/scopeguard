'use strict';
const CLOUD_URL="https://zacmqpdlmustkkkthlqg.supabase.co", CLOUD_KEY="sb_publishable_op19OD83UXyUhtqbP_6dEA_lPX5NQxH";
let session=null, cloudQueue=Promise.resolve(), cloudVersion=null, cloudFailed=false;
async function cloudFetch(path,opts={},token=session?.access_token){
 const res=await fetch(CLOUD_URL+path,{...opts,headers:{apikey:CLOUD_KEY,Authorization:'Bearer '+(token||CLOUD_KEY),'Content-Type':'application/json',...opts.headers}});
 const raw=await res.text();let body;try{body=JSON.parse(raw)}catch{body=raw}
 if(!res.ok)throw new Error(body?.msg||body?.message||body?.error_description||body?.error||'Request failed ('+res.status+')');return body;
}
async function cloudAccount(email,password,signup){
 const body=await cloudFetch('/auth/v1/'+(signup?'signup':'token?grant_type=password'),{method:'POST',body:JSON.stringify({email,password})},null);
 if(!body.access_token){toast('Check your email for confirmation, then sign in.');return}
 session=body;cloudFailed=false;if(typeof approvalRows!=='undefined')approvalRows=[];
 const rows=await cloudFetch('/rest/v1/workspace_state?select=data,updated_at&owner_id=eq.'+encodeURIComponent(session.user.id));
 cloudVersion=rows[0]?.updated_at||null;
 state=rows[0]?.data||{projects:[],alerts:[],changes:[],settings:{workspace:'My workspace',currency:'INR'},activity:[]};selected=state.projects[0]?.id||'';result=null;
 $('modal').close();go('Overview');toast('Signed in to cloud workspace');if(typeof syncApprovals==='function'){await syncApprovals(false);render()}
}
function cloudSave(){
 const snapshot=JSON.stringify(state);const owner=session?.user.id;
 cloudQueue=cloudQueue.then(async()=>{if(!session||session.user.id!==owner||cloudFailed)return;try{
 const now=new Date().toISOString();
 if(cloudVersion){const rows=await cloudFetch('/rest/v1/workspace_state?owner_id=eq.'+encodeURIComponent(owner)+'&updated_at=eq.'+encodeURIComponent(cloudVersion)+'&select=updated_at',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data:JSON.parse(snapshot),updated_at:now})});if(rows.length!==1)throw new Error('Workspace changed in another tab; sign in again to reload.');cloudVersion=rows[0].updated_at}
 else{const rows=await cloudFetch('/rest/v1/workspace_state?select=updated_at',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({owner_id:owner,data:JSON.parse(snapshot),updated_at:now})});cloudVersion=rows[0].updated_at}
 }catch(e){cloudFailed=true;toast('Cloud save failed: '+e.message+'. Export your workspace before reloading.')}})
}
function authModal(){modal('Access your cloud workspace','<form id="authForm"><label>Email</label><input name="email" type="email" required autocomplete="email"><label>Password</label><input name="password" type="password" required minlength="8" autocomplete="current-password"><p class="muted">Cloud mode stores data in your authenticated Supabase workspace. Do not upload confidential contracts until the service has been reviewed.</p><div class="row"><button class="primary" name="mode" value="login">Sign in</button><button name="mode" value="signup">Create account</button></div></form>')}
document.addEventListener('submit',async e=>{if(e.target.id!=='authForm')return;e.preventDefault();e.stopImmediatePropagation();const form=e.target;const f=new FormData(form);const signup=e.submitter?.value==='signup';for(const b of form.querySelectorAll('button'))b.disabled=true;try{await cloudAccount(f.get('email'),f.get('password'),signup)}catch(err){session=null;toast(err.message)}finally{for(const b of form.querySelectorAll('button'))b.disabled=false}},true);
document.addEventListener('click',async e=>{const b=e.target.closest('[data-cloud]');if(!b)return;const a=b.dataset.cloud;if(a==='auth')authModal();if(a==='logout'){await cloudQueue;if(cloudFailed&&!confirm('Some changes were not saved. Leave cloud mode?'))return;try{await cloudFetch('/auth/v1/logout',{method:'POST'})}catch{}session=null;cloudVersion=null;cloudFailed=false;if(typeof approvalRows!=='undefined')approvalRows=[];try{state=JSON.parse(localStorage.getItem('scopeguard-v1'))||structuredClone(seed)}catch{state=structuredClone(seed)}selected=state.projects[0]?.id||'';result=null;go('Landing')}
 if(a==='liveAnalyze'){const p=$('analysisProject').value,msg=$('message').value.trim();const status=$('aiStatus');const note=t=>{if(status)status.textContent=t;else toast(t)};if(!p||!msg)return note('Select a project and enter a request.');if(!$('aiConsent')?.checked)return note('Tick the consent checkbox before analyzing.');if(!project(p)?.scope?.trim())return note('Approve a scope baseline in Projects before analyzing.');b.disabled=true;note('Analyzing with Gemini…');try{await cloudQueue;if(cloudFailed)throw new Error('Cloud save failed');const data=await cloudFetch('/functions/v1/analyze-scope',{method:'POST',body:JSON.stringify({projectId:p,message:msg})});selected=p;result={...data,message:msg,project:p};render()}catch(err){note('Live AI error: '+err.message)}finally{b.disabled=false}}
},true);
