export const states=['RECEIVED','IN_PROGRESS','READY','DELIVERED','CANCELLED'];
export const next={RECEIVED:'IN_PROGRESS',IN_PROGRESS:'READY',READY:'DELIVERED'};
export const labels={RECEIVED:['తీసుకున్నాం','Received'],IN_PROGRESS:['కుడుతున్నాం','In progress'],READY:['సిద్ధంగా ఉంది','Ready'],DELIVERED:['అందించాం','Delivered'],CANCELLED:['రద్దయింది','Cancelled']};
export function indiaDay(now=new Date()){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');}
export const balance=o=>o.quotedPrice==null?null:(Math.round(Number(o.quotedPrice)*100)-Math.round(Number(o.totalPaid)*100))/100;
export const money=n=>n==null?'—':'₹'+Number(n).toFixed(2);
export const blank=id=>({id,customer:'',phone:'',garment:'బ్లౌజ్',bust:'',waist:'',shoulder:'',length:'',advance:'',quotedPrice:'',notes:'',deliveryDate:'',transcript:''});
export const editBody=o=>Object.fromEntries(['version','customer','phone','bust','waist','shoulder','length','notes','quotedPrice','deliveryDate'].map(k=>[k,k==='quotedPrice'&&o[k]===''?null:o[k]]));
export const createBody=d=>({...d,quotedPrice:d.quotedPrice===''?null:d.quotedPrice,confirmed:true});
export function validate(d,creating=true){
  const errors={};
  if(!d.customer?.trim()||d.customer.length>100)errors.customer=true;
  for(const key of ['bust','waist','shoulder','length'])if(!/^\d{1,2}(\.\d{1,2})?$/.test(String(d[key]))||Number(d[key])<=0)errors[key]=true;
  for(const key of creating?['advance','quotedPrice']:['quotedPrice']){
    if(!/^\d{1,7}(\.\d{1,2})?$/.test(String(d[key])))errors[key]=true;
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.deliveryDate)||Number(d.deliveryDate.slice(0,4))<1000||!Number.isFinite(Date.parse(d.deliveryDate+'T00:00:00Z'))||new Date(d.deliveryDate+'T00:00:00Z').toISOString().slice(0,10)!==d.deliveryDate)errors.deliveryDate=true;
  const phone=String(d.phone||''),digits=phone.replace(/\D/g,'');
  if(!/^[+0-9 ()-]{1,25}$/.test(phone)||digits.length<7||digits.length>15
    ||phone.includes('+')&&!phone.trimStart().startsWith('+')
    ||(phone.match(/\+/g)||[]).length>1)errors.phone=true;
  if(d.quotedPrice!==''&&d.quotedPrice!=null&&Number(d.quotedPrice)<Number(creating?d.advance:d.totalPaid))errors.quotedPrice=true;
  return errors;
}
// Persist an immutable payload BEFORE sending. Even a lost response keeps its retry key.
export function createOutbox(storage){
  let inFlight=false;
  return {async send(key,payload,send){if(inFlight)throw Error('Already saving');inFlight=true;
    try {const previous=await storage.get(key);const fixed=previous||payload;if(!fixed)throw Error('Missing retry');
      if(!previous)await storage.set(key,fixed);
      const result=await send(fixed);await storage.set(key,null);return result;
    }finally{inFlight=false;}}
  };
}
