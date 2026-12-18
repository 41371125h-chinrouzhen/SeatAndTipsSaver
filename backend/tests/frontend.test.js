import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const source=readFileSync(new URL('../../app-api.js',import.meta.url),'utf8');
function prototype(role){
 const elements=new Map();const get=selector=>{if(!elements.has(selector))elements.set(selector,{innerHTML:'',value:'',textContent:'',style:{},addEventListener(){}});return elements.get(selector)};
 const ctx={document:{body:{dataset:{page:role}},querySelector:get,activeElement:null},location:{protocol:'http:',hostname:'localhost',href:`http://localhost:8000/${role}.html?table=T1`,search:'?table=T1'},window:{SEATSAVER_API_BASE:'http://localhost:3001'},URL,URLSearchParams,console,Date,Number,Math,Set,Map,Promise,Intl,setInterval(){},setTimeout(){return 1},clearTimeout(){},crypto:{randomUUID:()=> 'test-id'},SSQRCode:class{addData(){}make(){}getModuleCount(){return 1}isDark(){return true}},SSQRError:{M:0}};
 vm.createContext(ctx);vm.runInContext(source,ctx);return {ctx,get};
}
const trow={id:'table-uuid',code:'T1',name:'Window 2-Top',dining_session_id:'session-uuid',bill_cents:'32000',first_response_minutes:2};
test('Admin view renders database-backed table, tips and finance',()=>{
 const {ctx,get}=prototype('admin');vm.runInContext(`user={name:'Admin',role:'admin'};model={dash:{occupied_tables:1,tip_cents:'3800',avg_rating:'5',members:1},tables:${JSON.stringify([trow])},links:{'table-uuid':{customerUrl:'http://localhost:8000/customer.html?table=T1',staffUrl:'http://localhost:8000/waiter.html?table=T1'}},staff:[],shifts:[],logs:[],transactions:[],allocations:[],settlements:[],ratings:[],members:[],reservations:[],disputes:[],audit:[]};render();`,ctx);
 assert.match(get('#app').innerHTML,/Occupied Tables/);vm.runInContext(`tab='tables';render()`,ctx);assert.match(get('#app').innerHTML,/Fixed Staff URL/);
});
test('Waiter view requires grant and displays expiry',()=>{
 const {ctx,get}=prototype('waiter');vm.runInContext(`user={name:'Waiter A',role:'waiter'};model={currentTable:${JSON.stringify(trow)},earnings:{pendingCents:0,settledCents:0},logs:[],sessionLogs:[],quote:{percent:12,estimatedTipCents:3840,reasons:['Fast']}};sessionId='session-uuid';activeGrant={dining_session_id:'session-uuid',expires_at:new Date(Date.now()+300000).toISOString()};render()`,ctx);
 assert.match(get('#app').innerHTML,/Submit Verified Service/);assert.match(get('#app').innerHTML,/15 minutes/);
});
test('Customer view has server-backed checkout options',()=>{
 const {ctx,get}=prototype('customer');vm.runInContext(`user={name:'Customer',role:'customer'};tab='dining';model={member:{display_name:'C',phone:'0',points:0},reservations:[],currentTable:{code:'T1',name:'Window',open:true,claimed:true,sessionId:'session-uuid'},quote:{percent:12,estimatedTipCents:3840,reasons:['Fast']},bill:{billCents:32000},sessionLogs:[]};sessionId='session-uuid';render()`,ctx);
 assert.match(get('#app').innerHTML,/Simulated Online Checkout/);assert.match(get('#app').innerHTML,/Suggested 12%/);
});
