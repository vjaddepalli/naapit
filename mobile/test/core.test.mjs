import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {transcriptDraft} from '../../shared/transcript.js';
import {blank,validate,createBody,createOutbox,indiaDay,balance} from '../src/domain.mjs';
import {createClient} from '../src/client.mjs';
import {createVaultStorage} from '../src/secure-vault.mjs';
const memory=()=>{const values=new Map();return {get:async k=>values.get(k),set:async(k,v)=>values.set(k,v)};};
test('same Telugu parser, editable measurement, missing date remains empty',()=>{
 const id=randomUUID(),draft={...blank(id),...transcriptDraft('పేరు లక్ష్మి, ఫోన్ నంబర్ 9876543210, ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300, మొత్తం 1200.',id)};
 assert.equal(draft.customer,'లక్ష్మి');assert.equal(draft.phone,'9876543210');assert.equal(draft.bust,'34');assert.equal(draft.quotedPrice,'1200');assert.equal(draft.deliveryDate,'');assert.ok(validate(draft).deliveryDate);
 draft.bust='35.5';draft.deliveryDate='2031-06-19';assert.deepEqual(validate(draft),{});assert.equal(createBody(draft).id,id);assert.equal(createBody(draft).bust,'35.5');
});
test('India day boundary, decimal validation and delivered balance',()=>{
 assert.equal(indiaDay(new Date('2026-11-11T18:29:59Z')),'2026-11-11');assert.equal(indiaDay(new Date('2026-11-11T18:30:00Z')),'2026-11-12');
 assert.equal(balance({quotedPrice:1200,totalPaid:500,status:'DELIVERED'}),700);assert.equal(balance({quotedPrice:null,totalPaid:500}),null);
 assert.ok(validate({...blank('x'),deliveryDate:'2031-02-29'}).deliveryDate);assert.ok(validate({...blank('x'),bust:'34.123'}).bust);
});
test('lost response and restarted app reuse the exact persisted payment',async()=>{
 const storage=memory(),payload={requestId:randomUUID(),amount:'700.00'},first=createOutbox(storage);let calls=0;
 await assert.rejects(first.send('payment',payload,async p=>{assert.deepEqual(await storage.get('payment'),p);calls++;throw Error('lost response');}));
 const restarted=createOutbox(storage);await restarted.send('payment',{requestId:randomUUID(),amount:'1'},async p=>{assert.deepEqual(p,payload);calls++;return {};});
 assert.equal(calls,2);assert.equal(await storage.get('payment'),null);
});
test('storage failure prevents sending; duplicate tap is refused',async()=>{
 let calls=0;const box=createOutbox({get:async()=>null,set:async()=>{throw Error('disk');}});
 await assert.rejects(box.send('p',{},async()=>calls++));assert.equal(calls,0);
 let release;const pending=new Promise(r=>release=r),other=createOutbox(memory());const one=other.send('p',{},async()=>pending);
 await assert.rejects(other.send('p',{},async()=>{}),/Already saving/);release({});await one;
});
test('session cookie rotates, restores from storage, expires and signs out',async()=>{
 const storage=memory();let expired=false,authenticated=false;
 const fake=async(url,options)=>{
   assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
   if(url.endsWith('/auth/csrf'))return new Response(JSON.stringify({headerName:'X-CSRF-TOKEN',token:'test-token'}),{headers:authenticated?{}:{'set-cookie':'JSESSIONID=initial; HttpOnly'}});
   if(url.endsWith('/auth/login')){assert.equal(options.headers.Cookie,'JSESSIONID=initial');authenticated=true;return new Response(null,{status:204,headers:{'set-cookie':'JSESSIONID=rotated; HttpOnly'}});}
   if(url.endsWith('/auth/logout'))return new Response(null,{status:204});
   if(expired)return new Response('{"code":"SIGN_IN_REQUIRED"}',{status:401});
   return new Response('{"role":"OWNER"}');
 };
 const c=createClient({base:'https://example.test/api',fetcher:fake,storage});await c.login('fictional@example.test','secret');
 assert.equal(await storage.get('session'),'JSESSIONID=rotated');let reason='';const restored=createClient({base:'https://example.test/api',fetcher:fake,storage,onAccess:r=>reason=r});
 assert.equal((await restored.request('/auth/me')).role,'OWNER');expired=true;await assert.rejects(restored.request('/orders'));assert.equal(reason,'expired');
 expired=false;await restored.logout();assert.equal(await storage.get('session'),'');
});
test('secure vault preserves Telugu/emoji, isolates owners and survives partial writes',async()=>{
 const items=new Map();let fail=false;
 const adapter={getItemAsync:async k=>items.get(k),setItemAsync:async(k,v)=>{if(fail&&k.endsWith('.1'))throw Error('disk full');assert.ok(Buffer.byteLength(v)<2048);items.set(k,v);},deleteItemAsync:async k=>items.delete(k)};
 const vault=createVaultStorage(adapter,randomUUID),a=vault('server.ownerA'),b=vault('server.ownerB');
 const draft={notes:'లక్ష్మి 🧵'.repeat(1100),id:randomUUID()};await a.set('work',draft);assert.deepEqual(await a.get('work'),draft);assert.equal(await b.get('work'),null);
 fail=true;await assert.rejects(a.set('work',{...draft,notes:'new 🧵'.repeat(2000)}));fail=false;
 assert.deepEqual(await a.get('work'),draft);await a.set('work',null);assert.equal(await a.get('work'),null);
});
