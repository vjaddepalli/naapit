// Real API + desktop web UI + the production mobile client/domain modules.
// Runs in Node, not on Android. Native device acceptance is a separate checklist.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createClient} from '../mobile/src/client.mjs';
import {blank,createBody,createOutbox} from '../mobile/src/domain.mjs';
import {transcriptDraft} from '../shared/transcript.js';
const {chromium}=await import(process.env.NAAPIT_PLAYWRIGHT_MODULE?pathToFileURL(process.env.NAAPIT_PLAYWRIGHT_MODULE).href:'playwright');
const data=new Map(),storage={get:async k=>data.get(k),set:async(k,v)=>data.set(k,v)};
let losePayment=false;
const transport=async(url,options)=>{const r=await fetch(url,options);if(losePayment&&url.endsWith('/payments')&&options.method==='POST'&&r.ok){losePayment=false;throw Error('Injected response loss after server committed');}return r;};
const options={base:process.env.NAAPIT_BASE_URL||'http://127.0.0.1:8080/api',fetcher:transport,storage};
let mobile=createClient(options),owner=await mobile.login(process.env.NAAPIT_TEST_EMAIL,process.env.NAAPIT_TEST_PASSWORD);
await mobile.request('/shop',{name:'Fictional mobile interoperability',language:'en',version:owner.shop.version},'PUT');
const id=randomUUID(),draft={...blank(id),...transcriptDraft('పేరు లక్ష్మి, ఫోన్ నంబర్ 9000012345, ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300, మొత్తం 1200.',id)};
assert.equal(draft.customer,'లక్ష్మి');assert.equal(draft.phone,'9000012345');assert.equal(draft.quotedPrice,'1200');draft.customer+=' '+id.slice(0,8);draft.bust='35.5';draft.quotedPrice='1200';draft.advance='500';draft.deliveryDate='2031-06-19';
const [saved,retried]=await Promise.all([mobile.request('/orders',createBody(draft),'POST'),mobile.request('/orders',createBody(draft),'POST')]);assert.deepEqual(saved,retried);
const browser=await chromium.launch({headless:true,executablePath:process.env.NAAPIT_CHROME||undefined});
try{
 const page=await browser.newPage();await page.goto(process.env.NAAPIT_WEB_URL||'http://localhost:5173');
 await page.locator('input[name=email]').fill(process.env.NAAPIT_TEST_EMAIL);await page.locator('input[name=password]').fill(process.env.NAAPIT_TEST_PASSWORD);
 await page.getByRole('button',{name:/^(Sign in|సైన్ ఇన్)$/}).click();
 await page.getByRole('button',{name:'Orders',exact:true}).click();await page.locator('[name=search]').fill(draft.customer);await page.getByRole('button',{name:'Search',exact:true}).click();
 await page.getByRole('button',{name:new RegExp(draft.customer)}).click();await page.getByRole('button',{name:'Edit / Reschedule',exact:true}).click();
 assert.equal(await page.locator('[name=bust]').inputValue(),'35.5');await page.locator('[name=deliveryDate]').fill('2031-06-20');await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByText('Changes saved.',{exact:true}).waitFor();
 for(const [label,status] of [['Start work','IN_PROGRESS'],['Mark Ready','READY']]){await page.getByRole('button',{name:label,exact:true}).click();await page.getByRole('button',{name:'Confirm status',exact:true}).click();await page.locator('.status.'+status).waitFor();}
 // Fresh client instance uses the saved session, as after app restart.
 mobile=createClient(options);const fresh=await mobile.request('/orders/'+id);assert.equal(fresh.deliveryDate,'2031-06-20');assert.equal(fresh.status,'READY');assert.equal(fresh.bust,35.5);
 await page.getByRole('button',{name:'Mark Delivered',exact:true}).click();await page.getByRole('button',{name:'Confirm status',exact:true}).click();await page.locator('.status.DELIVERED').waitFor();
 assert.equal((await mobile.request('/orders/'+id)).totalPaid,500);
 const payment={requestId:randomUUID(),amount:'700.00',method:'UPI',note:'Fictional mobile collection'};
 losePayment=true;await assert.rejects(createOutbox(storage).send('pending',payment,p=>mobile.request('/orders/'+id+'/payments',p,'POST')));
 mobile=createClient(options);const result=await createOutbox(storage).send('pending',null,p=>mobile.request('/orders/'+id+'/payments',p,'POST'));
 assert.equal(result.order.totalPaid,1200);assert.equal(result.payments.filter(p=>p.requestId===payment.requestId).length,1);assert.equal(result.payments.length,2);
 await page.reload();await page.getByText('Paid in full.',{exact:true}).waitFor();
 assert.ok((await mobile.request('/orders?q='+encodeURIComponent(draft.customer))).some(o=>o.id===id));
 await mobile.logout();await assert.rejects(createClient(options).request('/auth/me'),e=>e.status===401);
 console.log('PASS: production mobile client in Node → real MySQL → web UI reschedule/Ready → mobile refresh; Delivered with ₹700 due; mobile ₹700 payment with lost-response restart/retry → web paid in full, one final payment; sign-out. No Android device execution claimed.');
}finally{await browser.close();}
