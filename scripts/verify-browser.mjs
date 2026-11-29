import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
const {chromium}=await import(process.env.NAAPIT_PLAYWRIGHT_MODULE?pathToFileURL(process.env.NAAPIT_PLAYWRIGHT_MODULE).href:'playwright');
const base=process.env.NAAPIT_WEB_URL||'http://127.0.0.1:5173';
const email=process.env.NAAPIT_TEST_EMAIL,password=process.env.NAAPIT_TEST_PASSWORD;
assert.ok(email&&password&&process.env.NAAPIT_TEST_EMAIL_B&&process.env.NAAPIT_TEST_PASSWORD_B,'Use dedicated fictional owner accounts and set test credentials.');
const browser=await chromium.launch({headless:true,executablePath:process.env.NAAPIT_CHROME||undefined});
const desktop=await browser.newContext({viewport:{width:1280,height:900}});
const phone=await browser.newContext({viewport:{width:390,height:844}});
const page=await desktop.newPage(),mobile=await phone.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));mobile.on('pageerror',e=>errors.push(e.message));
const artifacts=path.resolve(import.meta.dirname,'../docs/screenshots');
async function signIn(p,user=email,pass=password){
  const english=p.getByRole('button',{name:'English',exact:true});if(await english.isVisible())await english.click();
  await p.locator('input[name=email]').fill(user);await p.locator('input[name=password]').fill(pass);
  await p.getByRole('button',{name:/^(Sign in|సైన్ ఇన్)$/}).click();
  await p.locator('input[name=email]').waitFor({state:'hidden'});
}
const named=(p,name)=>p.locator('[name="'+name+'"]');
async function status(p,action){await p.getByRole('button',{name:action,exact:true}).click();await p.getByRole('button',{name:'Confirm status',exact:true}).click();await p.getByText('Changes saved.',{exact:true}).waitFor();}
try{
  await page.goto(base);await signIn(page);
  if(await named(page,'shopName').isVisible()){
    await named(page,'shopName').fill('Fictional browser shop');await named(page,'language').selectOption('en');
    await page.getByRole('button',{name:/^(Save settings|సేవ్ చేయండి)$/}).click();
  }
  await page.getByRole('button',{name:'New order',exact:true}).first().click();
  await page.locator('#transcript').fill('పేరు లక్ష్మి, ఫోన్ నంబర్ 9000012345, ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300, motham 1200, ఇచ్చే తేదీ 19/06/2031.');
  await page.getByRole('button',{name:'Review details',exact:true}).click();
  await page.getByText('Original input',{exact:true}).waitFor();
  assert.equal(await named(page,'customer').inputValue(),'లక్ష్మి');
  assert.equal(await named(page,'phone').inputValue(),'9000012345');
  assert.equal(await named(page,'quotedPrice').inputValue(),'1200');
  const customer='Fictional browser '+randomUUID().slice(0,8);
  await named(page,'customer').fill(customer);await named(page,'bust').fill('35.5');
  await named(page,'advance').fill('500');await named(page,'quotedPrice').fill('1200');await named(page,'deliveryDate').fill('2031-06-19');
  assert.ok(await page.getByRole('button',{name:'Confirm and save',exact:true}).isDisabled());
  await page.getByRole('checkbox').check();await named(page,'notes').fill('Fictional blouse order');
  assert.equal(await page.getByRole('checkbox').isChecked(),false);
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm and save',exact:true}).dblclick();
  await page.getByText(/Order saved/).waitFor();
  await page.getByRole('button',{name:new RegExp(customer)}).click();
  await page.getByRole('button',{name:'Edit / Reschedule',exact:true}).waitFor();
  const hash=new URL(page.url()).hash;
  await mobile.goto(base+'/'+hash);await signIn(mobile);
  await mobile.getByRole('button',{name:'Edit / Reschedule',exact:true}).click();await named(mobile,'deliveryDate').fill('2031-06-20');
  await mobile.getByRole('button',{name:'Save changes',exact:true}).click();await mobile.getByText('Changes saved.',{exact:true}).waitFor();
  await status(mobile,'Start work');await status(mobile,'Mark Ready');
  await page.reload();await page.locator('.status.READY').waitFor();await page.getByText(/20 June 2031/).first().waitFor();
  await status(page,'Mark Delivered');
  await page.getByText('₹700.00',{exact:true}).first().waitFor();
  let loseResponse=true;
  await page.route('**/api/orders/*/payments',async route=>{
    if(route.request().method()==='POST'&&loseResponse){loseResponse=false;const response=await route.fetch();assert.equal(response.status(),200);await route.abort('failed');}
    else await route.continue();
  });
  await named(page,'amount').fill('700');await named(page,'method').selectOption('UPI');
  await page.getByRole('checkbox',{name:'I have received this payment',exact:true}).check();
  await page.getByRole('button',{name:'Record payment',exact:true}).click();
  await page.getByRole('button',{name:'Retry this payment',exact:true}).waitFor();
  await page.reload();await page.getByRole('button',{name:'Retry this payment',exact:true}).click();
  await page.getByText('Payment recorded.',{exact:true}).waitFor();await page.getByText('Paid in full.',{exact:true}).waitFor();
  const rows=await page.evaluate(async()=>{const id=location.hash.split('/')[1];return (await fetch('/api/orders/'+id+'/payments')).json();});
  assert.equal(rows.length,2);
  await mobile.reload();await mobile.getByText('Paid in full.',{exact:true}).waitFor();
  await fs.mkdir(artifacts,{recursive:true});await page.screenshot({path:path.join(artifacts,'milestone2-desktop.png'),fullPage:true});await mobile.screenshot({path:path.join(artifacts,'milestone2-phone.png'),fullPage:true});
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  // Expired session: preserve the reviewed payload and sign in as the same owner.
  await page.getByRole('button',{name:'New order',exact:true}).first().click();await page.getByRole('button',{name:'Enter manually',exact:true}).click();
  await named(page,'customer').fill('Fictional session recovery');for(const [k,v] of Object.entries({bust:'34',waist:'28',shoulder:'14',length:'15',advance:'0',deliveryDate:'2031-06-21'}))await named(page,k).fill(v);
  await page.getByRole('checkbox').check();await desktop.clearCookies();await page.getByRole('button',{name:'Confirm and save',exact:true}).click();
  await page.getByText('Sign in again',{exact:true}).waitFor();await signIn(page);
  assert.equal(await named(page,'customer').inputValue(),'Fictional session recovery');
  await page.getByRole('button',{name:'Retry save',exact:true}).click();await page.getByText(/Order saved/).waitFor();

  await page.getByRole('button',{name:'Settings',exact:true}).click();await named(page,'language').selectOption('te');await page.getByRole('button',{name:'Save settings',exact:true}).click();
  await page.getByRole('button',{name:'సెట్టింగ్స్',exact:true}).waitFor();
  await named(page,'language').selectOption('en');await page.getByRole('button',{name:'సేవ్ చేయండి',exact:true}).click();
  await page.getByRole('button',{name:'Settings',exact:true}).waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).click();await signIn(page,process.env.NAAPIT_TEST_EMAIL_B,process.env.NAAPIT_TEST_PASSWORD_B);
  await page.getByRole('button',{name:'Orders',exact:true}).click();await named(page,'search').fill(customer);await page.getByRole('button',{name:'Search',exact:true}).click();
  await page.getByText('No orders found.',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Draft',exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS: live browser/API/MySQL: sign-in and setup, Telugu review, duplicate click, two-device reschedule/Ready/Delivered, final payment with lost-response retry after refresh, session-expiry recovery, language switch, sign-out and other-shop isolation.');
}catch(e){await fs.mkdir(artifacts,{recursive:true});await page.screenshot({path:path.join(artifacts,'milestone2-failure.png'),fullPage:true});console.error('Browser failure:',await page.locator('body').innerText());throw e;}
finally{await browser.close();}

