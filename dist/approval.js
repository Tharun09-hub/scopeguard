'use strict';
const approvalApi=(body,authenticated=true)=>cloudFetch('/functions/v1/client-approval',{method:'POST',body:JSON.stringify(body)},authenticated?session?.access_token:null);
let approvalRows=[];
async function syncApprovals(show=true){
 if(!session)return;
 try{await cloudQueue;const res=await approvalApi({action:'list'});approvalRows=res.approvals||[];let changed=false;for(const a of approvalRows){const r=state.changes.find(r=>r.id===a.request_id);if(r&&a.decision&&r.status!==a.decision){r.status=a.decision;changed=true}}if(changed)save();if(show){render();toast('Client decisions refreshed.')}}catch(e){if(show)toast('Could not refresh decisions: '+e.message)}
}
function approvalDetails(id){const a=approvalRows.find(r=>r.request_id===id);return a?'<div class="evidence"><strong>Client approval record</strong><p>'+esc(a.decision||'Awaiting decision')+'</p><p>'+esc(a.approver_name||'')+'</p><p>'+esc(a.comments||'')+'</p><small>'+esc(a.decided_at||a.expires_at)+'</small></div>':''}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-approval]');if(!b)return;
 const a=b.dataset.approval;
 if(a==='refresh'){await syncApprovals();return}
 if(a==='share'){
  b.disabled=true;try{await cloudQueue;if(cloudFailed)throw new Error('Cloud save failed.');const r=await approvalApi({action:'create',requestId:b.dataset.id});const href=location.origin+location.pathname+'#approval='+r.token;const row=state.changes.find(x=>x.id===b.dataset.id);if(row){row.status='Sent';save()}$('modal').close();modal('Secure client link','<p>Share this link with the intended client only. It expires in seven days. Generating another link invalidates this one. Anyone holding it can submit one decision.</p><label>Approval link</label><input id="approvalLink" readonly value="'+esc(href)+'"><button type="button" data-approval="copy">Copy link</button><p class="muted">Identity is self-reported, not independently verified.</p>');render()}catch(err){toast(err.message)}finally{b.disabled=false}
 }
 if(a==='copy'){try{await navigator.clipboard.writeText($('approvalLink').value);toast('Link copied')}catch{$('approvalLink').select();toast('Copy the selected link manually')}}
},true);
async function clientPortal(raw){
 const app=$('app');app.innerHTML='<div class="landing"><header>'+brand()+'</header><main><div class="panel"><h1>Client change request</h1><p>Loading secure request…</p></div></main></div>';
 try{
 const res=await approvalApi({action:'view',token:raw},false),s=res.snapshot;
 app.innerHTML='<div class="landing"><header>'+brand()+badge('Client portal')+'</header><main><div class="panel"><h1>'+esc(s.title)+'</h1><p class="muted">'+esc(s.project)+' · '+esc(s.client)+'</p><div class="metric green">'+money(s.amount,s.currency)+'</div><p>Estimated work: '+esc(s.hours)+' hours</p><h2>Requested change</h2><div class="evidence">'+esc(s.details)+'</div><p class="muted">Expires '+esc(new Date(res.expires_at).toLocaleString())+'</p>'+(res.decision?'<h2>Decision recorded: '+esc(res.decision)+'</h2>':'<form id="clientDecision"><label>Your name</label><input name="name" maxlength="150" required><label>Comments (optional)</label><textarea maxlength="2000" name="comments"></textarea><label><input type="checkbox" name="consent" required style="width:auto"> I have reviewed this change and understand the decision is recorded.</label><div class="row"><button name="decision" value="Approved" class="primary">Approve</button><button name="decision" value="Rejected">Reject</button></div><p role="status" id="decisionStatus"></p></form>')+'<p class="muted">Link possession and self-reported name are recorded; this is not verified identity or a legal electronic signature.</p><button type="button" onclick="window.print()">Print / save PDF</button></div></main></div>';
 const form=$('clientDecision');if(form)form.addEventListener('submit',async e=>{e.preventDefault();e.stopImmediatePropagation();const f=new FormData(form);const decision=e.submitter?.value;if(!decision)return;for(const b of form.querySelectorAll('button'))b.disabled=true;try{await approvalApi({action:'decide',token:raw,name:f.get('name'),comments:f.get('comments'),decision},false);await clientPortal(raw)}catch(err){$('decisionStatus').textContent=err.message;for(const b of form.querySelectorAll('button'))b.disabled=false}});
 }catch(err){app.innerHTML='<div class="landing"><main><div class="panel"><h1>Unable to open change request</h1><p>'+esc(err.message)+'</p><p>Ask the sender for a new link.</p></div></main></div>'}
}
const approvalToken=location.hash.match(/^#approval=([0-9a-f]{64})$/)?.[1];
if(approvalToken)clientPortal(approvalToken);
