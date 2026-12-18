// Runs a real network/API workflow with independently logged-in accounts.
// Does NOT prove physical device compatibility or onsite presence.
// Creates disposable data in the TARGET database, so use a private staging DB.
import {randomBytes} from 'node:crypto';
const base=(process.env.SMOKE_BASE_URL||'').replace(/\/$/,'');
const adminEmail=process.env.SMOKE_ADMIN_EMAIL,adminPassword=process.env.SMOKE_ADMIN_PASSWORD;
if(!base||!adminEmail||!adminPassword||!/^https:\/\//.test(base)){console.error('Set SMOKE_BASE_URL=https://..., SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD for your private staging deployment.');process.exit(2)}
let cookie='';
const unique=()=>randomBytes(7).toString('hex');
async function request(path,{method='GET',body,token,extra={}}={}){
 const res=await fetch(base+path,{method,redirect:'manual',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{'Authorization':`Bearer ${token}`}:{}) ,...(cookie?{'Cookie':cookie}:{}),...extra},...(body?{body:JSON.stringify(body)}:{})});
 const data=res.status===204?null:await res.json().catch(()=>({}));return {status:res.status,data};
}
function expect(result,status,msg){if(result.status!==status)throw Error(`${msg}: expected ${status}, got ${result.status} ${JSON.stringify(result.data)}`);return result.data}
async function main(){
 // First enter private staging cookie gate if configured. This is a separate password from application login.
 if(process.env.SMOKE_STAGE_USER&&process.env.SMOKE_STAGE_PASSWORD){
  const r=await fetch(base+'/staging-login',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:process.env.SMOKE_STAGE_USER,password:process.env.SMOKE_STAGE_PASSWORD})});
  if(r.status!==303)throw Error(`Staging gate failed: ${r.status}`);
  cookie=r.headers.get('set-cookie')?.split(';')[0]||'';if(!cookie)throw Error('No staging cookie returned');
 }
 expect(await request('/ready'),200,'Database ready');
 const admin=expect(await request('/v1/auth/login',{method:'POST',body:{email:adminEmail,password:adminPassword}}),200,'Admin login');
 const adminToken=admin.token;let tables=expect(await request('/v1/tables',{token:adminToken}),200,'Admin tables');
 let available=tables.find(t=>!t.dining_session_id);if(!available)throw Error('No available table: run against a clean staging DB');
 const suffix=unique();const password='S3cr3t!'+unique()+unique();
 const waiterEmail=`smoke-waiter-${suffix}@example.test`;const customerEmail=`smoke-customer-${suffix}@example.test`;
 const waiterRecord=expect(await request('/v1/staff',{token:adminToken,method:'POST',body:{name:`Smoke Waiter ${suffix}`,email:waiterEmail,password,role:'waiter'}}),201,'Create waiter');
 const waiterId=waiterRecord.id;
 expect(await request('/v1/shifts',{token:adminToken,method:'POST',body:{waiterId,startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+3600000).toISOString()}}),201,'Create shift');
 expect(await request('/v1/auth/register-customer',{method:'POST',body:{name:'Smoke Customer',email:customerEmail,password,phone:'09'+unique().slice(0,8),seatPreference:'Window'}}),201,'Customer registration');
 const waiter=expect(await request('/v1/auth/login',{method:'POST',body:{email:waiterEmail,password}}),200,'Waiter login');
 const customer=expect(await request('/v1/auth/login',{method:'POST',body:{email:customerEmail,password}}),200,'Customer login');
 // Different tokens stand in for independent device sessions; never use shared client memory.
 const waiterToken=waiter.token,customerToken=customer.token;
 expect(await request('/v1/admin/dashboard',{token:waiterToken}),403,'Waiter admin permission denied');
 const session=expect(await request(`/v1/tables/${available.id}/sessions`,{token:adminToken,method:'POST',body:{billCents:32000,firstResponseMinutes:2}}),201,'Open session');
 const links=expect(await request(`/v1/tables/${available.id}/links`,{token:adminToken}),200,'Stable links');
 if(!links.staffUrl.includes(`table=${available.code}`))throw Error('Unexpected staff link');
 const before=expect(await request(`/v1/customer/table/${available.code}`,{token:customerToken}),200,'Customer table view');
 if(before.claimed)throw Error('Customer unexpected pre-claim permission');
 expect(await request(`/v1/dining-sessions/${session.id}/bill`,{token:customerToken}),403,'Bill blocked before claim');
 expect(await request(`/v1/customer/table/${available.code}/claim`,{token:customerToken,method:'POST'}),200,'Customer check in');
 const waiterGrant=expect(await request('/v1/staff-access/activate',{token:waiterToken,method:'POST',body:{tableCode:available.code}}),201,'15-minute grant');
 const duration=(new Date(waiterGrant.expiresAt)-new Date(waiterGrant.activatedAt))/60000;
 if(Math.abs(duration-15)>0.1)throw Error('Grant duration is not 15 minutes');
 expect(await request(`/v1/dining-sessions/${session.id}/service-logs`,{token:waiterToken,method:'POST',body:{duties:[1,4]}}),201,'Submit duties');
 const quote=expect(await request(`/v1/dining-sessions/${session.id}/tip-quote`,{token:customerToken}),200,'Tip quote');
 if(quote.percent!==13)throw Error(`Tip expected 13%, actual ${quote.percent}`);
 const key=randomBytes(16).toString('hex');
 const tx=expect(await request(`/v1/dining-sessions/${session.id}/checkout`,{token:customerToken,method:'POST',body:{tipCents:quote.estimatedTipCents,allocationRule:'equal'},extra:{'Idempotency-Key':key}}),201,'Simulated checkout');
 const duplicate=expect(await request(`/v1/dining-sessions/${session.id}/checkout`,{token:customerToken,method:'POST',body:{tipCents:quote.estimatedTipCents,allocationRule:'equal'},extra:{'Idempotency-Key':key}}),201,'Idempotent repeat');
 if(tx.id!==duplicate.id)throw Error('Duplicate checkout transaction');
 expect(await request(`/v1/dining-sessions/${session.id}/reviews`,{token:customerToken,method:'POST',body:{stars:5,tags:['Friendly'],comment:'Cross-client smoke'}}),201,'Customer review');
 const review=expect(await request(`/v1/customer/review-pending`,{token:customerToken}),200,'Pending review cleared');if(review)throw Error('Review still pending');
 const earnings=expect(await request('/v1/waiter/earnings',{token:waiterToken}),200,'Waiter earnings');
 if(Number(earnings.pendingCents)<quote.estimatedTipCents)throw Error('Waiter tip attribution missing');
 const member=expect(await request('/v1/members/me',{token:customerToken}),200,'Member points');if(member.points!==10)throw Error(`Points expected 10, got ${member.points}`);
 const dashboard=expect(await request('/v1/admin/dashboard',{token:adminToken}),200,'Admin dashboard');
 if(Number(dashboard.tip_cents)<quote.estimatedTipCents)throw Error('Admin missing transaction');
 console.log(JSON.stringify({result:'PASS',table:available.code,sessionId:session.id,tipPercent:quote.percent,tipCents:quote.estimatedTipCents,grantMinutes:duration,memberPoints:member.points,checks:'admin/waiter/customer simulated separate network clients'},null,2));
}
main().catch(e=>{console.error('CROSS-CLIENT SMOKE FAILED:',e.message);process.exitCode=1});
