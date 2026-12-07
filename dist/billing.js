'use strict';
const billingApi=body=>cloudFetch('/functions/v1/billing',{method:'POST',body:JSON.stringify(body)});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-billing]');if(!b)return;
 const plan=b.dataset.billing;
 if(!session){authModal();return}
 b.disabled=true;
 const status=$('billingStatus');
 if(status)status.textContent='Checking test billing…';
 try{
 const data=await billingApi(plan==='status'?{action:'status'}:{action:'create',plan});
 if(data.checkout_url){const u=new URL(data.checkout_url);if(u.protocol!=='https:'||!['rzp.io','razorpay.com'].includes(u.hostname))throw new Error('Unexpected checkout URL');modal('Razorpay test checkout','<p>No real money will be charged. Complete payment in Razorpay test mode only.</p><p><a target="_blank" rel="noopener noreferrer" href="'+esc(u.href)+'">Open Razorpay test checkout</a></p><p>Return to Pricing and refresh your test subscription status.</p>')}
 if(status)status.textContent=plan==='status'?'Test plan: '+data.plan+' · '+data.status:'Test checkout created. Open the link.';
 }catch(err){if(status)status.textContent=err.message;else toast(err.message)}finally{b.disabled=false}
},true);
