import React, { useEffect, useRef, useState } from 'react';
import { requestOrders, todayGroups, groupDeliveries, indiaToday, statuses, nextStatus,
  measurements, rupees, balance, editOrder, changeStatus, newDraftId, storageKey, activeOrder } from './orders';
import { api, jsonWrite } from './api';
import { useT, useDate, englishStatus, englishMeasurements } from './language';
import { Fields, Transcript } from './OrderForms';

export function Queue({ today,saved,open,newOrder }) {
  const t=useT(), date=useDate();
  const [orders,setOrders]=useState(null),[error,setError]=useState(false),[loading,setLoading]=useState(false);
  const [form,setForm]=useState({q:'',status:'',dueDate:''}),[criteria,setCriteria]=useState({q:'',status:'',dueDate:''});
  const [offset,setOffset]=useState(0),[more,setMore]=useState(false),[attempt,setAttempt]=useState(0),[now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError(false);if(offset===0)setOrders(null);
    const query=new URLSearchParams({limit:100,offset,active:today});
    for(const [k,v] of Object.entries(criteria))if(v)query.set(k,v);
    requestOrders({signal:controller.signal},'?'+query).then(rows=>{
      setOrders(previous=>offset===0?rows:[...(previous||[]),...rows]);setMore(rows.length===100);
    }).catch(()=>{if(!controller.signal.aborted)setError(true);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[today,criteria,offset,attempt]);
  const grouped=orders&&(today?todayGroups(orders,now).map(([label,items],i)=>[t(label,['Overdue','Due today','Upcoming'][i]),items]):[...groupDeliveries(orders)].map(([d,items])=>[date(d),items]));
  return <><div className="page-heading"><div><p className="kicker">{today?'TODAY':'ORDERS'}</p><h1>{today?t('ఈ రోజు','Today'):t('అన్ని ఆర్డర్లు','Orders & history')}</h1></div>
    <button className="primary compact" onClick={newOrder}>{t('కొత్త ఆర్డర్','New order')}</button></div>
    <p className="intro">{today?date(indiaToday(now))+' · IST':t('అందించినవి, రద్దయినవి కూడా ఇక్కడ ఉంటాయి.','Delivered and cancelled orders remain in history.')}</p>
    {!today&&<form className="paper search-form" onSubmit={e=>{e.preventDefault();setOffset(0);setCriteria({...form});}}>
      <div className="fields customer-field"><label>{t('పేరు, ఫోన్ లేదా ఆర్డర్ నంబర్','Customer, phone or order number')}<input name="search" maxLength={100} value={form.q} onChange={e=>setForm({...form,q:e.target.value})}/></label></div>
      <div className="fields"><label>{t('స్థితి','Status')}<select name="statusFilter" value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="">{t('అన్ని','All statuses')}</option>{Object.keys(statuses).map(s=><option key={s} value={s}>{t(statuses[s],englishStatus[s])}</option>)}</select></label>
      <label>{t('ఇచ్చే తేదీ','Due date')}<input name="dueDateFilter" type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})}/></label></div>
      <div className="button-row"><button className="outline" disabled={loading}>{t('వెతకండి','Search')}</button><button type="button" className="secondary" onClick={()=>{const empty={q:'',status:'',dueDate:''};setForm(empty);setCriteria(empty);setOffset(0);}}>{t('ఫిల్టర్లు తొలగించండి','Clear filters')}</button></div>
    </form>}
    {saved&&<p role="status" className="notice success">{saved.orderNumber} · {t('ఆర్డర్ సేవ్ అయింది.','Order saved.')}</p>}
    <button className="text-button" disabled={loading} onClick={()=>{setOffset(0);setAttempt(n=>n+1);}}>{t('తాజా వివరాలు','Refresh')}</button>
    {error&&<div className="notice error" role="alert">{t('ఆర్డర్లు తెరవలేకపోయాం.','Could not load orders.')}<button className="outline" onClick={()=>setAttempt(n=>n+1)}>{t('మళ్లీ ప్రయత్నించండి','Retry')}</button></div>}
    {loading&&<p role="status">{t('ఆర్డర్లు తెరుస్తున్నాం…','Loading orders…')}</p>}
    {orders?.length===0&&<p className="paper">{t('ఆర్డర్లు కనిపించలేదు.','No orders found.')}</p>}
    {grouped?.map(([label,items])=>items.length>0&&<section className="day" key={label}><h2>{label} <small>({items.length})</small></h2><ul className="paper order-list">
      {items.map(o=><li key={o.id}><button className="order-card" onClick={()=>open(o.id)}>
        <span className="card-heading"><strong>{o.customer}</strong><span className={'status '+o.status}>{t(statuses[o.status],englishStatus[o.status])}</span></span>
        <span>{o.orderNumber} · {t('బ్లౌజ్','Blouse')}</span><span>{t('ఇచ్చే తేదీ','Due')}: {date(o.deliveryDate)}</span>
        <span className="open-label">{t('వివరాలు తెరవండి','Open order')} →</span>
      </button></li>)}</ul></section>)}
    {more&&!error&&<button className="outline" disabled={loading} onClick={()=>setOffset(offset+100)}>{t('మరిన్ని ఆర్డర్లు','Load more')}</button>}
  </>;
}

function PaymentSummary({ order }) {
  const t=useT(), due=balance(order);
  return <section className="paper payment-summary"><h2>{t('డబ్బుల వివరాలు','Payment summary')}</h2><dl>
    <div><dt>{t('మొత్తం ధర','Quoted price')}</dt><dd>{order.quotedPrice==null?t('తెలియదు','Not agreed'):rupees(order.quotedPrice)}</dd></div>
    <div><dt>{t('మొత్తం అందిన డబ్బు','Total received')}</dt><dd>{rupees(order.totalPaid)}</dd></div>
    <div><dt>{t('మిగతా మొత్తం','Balance due')}</dt><dd>{due==null?t('ముందు ధర నమోదు చేయండి','Unknown — enter the quote first'):rupees(due)}</dd></div></dl>
    {order.status==='DELIVERED'&&due>0&&<p>{t('దుస్తులు అందించాం. మిగతా డబ్బు ఇంకా రావాలి.','The garment is delivered. The remaining payment is still due.')}</p>}
  </section>;
}

function paymentMethodLabel(method,t) {
  if(method==='CASH')return t('నగదు','Cash');
  if(method==='UPI')return 'UPI';
  if(method==='OTHER')return t('ఇతర','Other');
  return t('నమోదు కాలేదు','Not recorded');
}

function Payments({ order,onUpdated,busy,setBusy }) {
  const t=useT();
  const key=storageKey('payment.'+order.id);
  const [history,setHistory]=useState(null),[historyError,setHistoryError]=useState(false),[attempt,setAttempt]=useState(0);
  const [pending,setPending]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}});
  const [form,setForm]=useState({amount:'',method:'CASH',note:''}),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const saving=useRef(false);
  useEffect(()=>{const c=new AbortController();setHistoryError(false);api('/orders/'+order.id+'/payments',{signal:c.signal}).then(setHistory).catch(()=>{if(!c.signal.aborted)setHistoryError(true);});return()=>c.abort();},[order.id,order.version,attempt]);
  function edit(e){setConfirmed(false);setForm({...form,[e.target.name]:e.target.value});}
  async function save(body) {
    if(saving.current)return;saving.current=true;setBusy(true);setError('');setNotice('');
    const payload=body||{...form,requestId:newDraftId()};
    setPending(payload);sessionStorage.setItem(key,JSON.stringify(payload));
    try {const result=await api('/orders/'+order.id+'/payments',jsonWrite('POST',payload));setHistory(result.payments);onUpdated(result.order);setPending(null);sessionStorage.removeItem(key);setForm({amount:'',method:'CASH',note:''});setConfirmed(false);setNotice(t('అందిన డబ్బు నమోదు అయింది.','Payment recorded.'));}
    catch(f){if(f.status===400){setPending(null);sessionStorage.removeItem(key);setConfirmed(false);setError(t('మొత్తం మిగతా బాకీ కంటే ఎక్కువగా ఉండకూడదు. ధర, స్థితి సరిచూడండి.','Check the amount and current balance. A quote is required; cancelled orders cannot receive payments.'));}
      else if(f.status===409)setError(t('ఈ చెల్లింపు ఐడీ ఇప్పటికే వాడారు. చెల్లింపుల జాబితా సరిచూడండి.','This payment ID was already used. Check the payment history before making another entry.'));
      else setError(t('నమోదు అయిందో తెలియలేదు. అదే చెల్లింపును మళ్లీ ప్రయత్నించండి.','The result is uncertain. Retry this same payment; do not enter it again.'));}
    finally{saving.current=false;setBusy(false);}
  }
  const canPay=order.quotedPrice!=null&&balance(order)>0&&order.status!=='CANCELLED';
  return <section className="paper payments"><h2>{t('అందిన డబ్బు','Payments received')}</h2>
    {historyError?<p role="alert">{t('చెల్లింపుల జాబితా తెరవలేకపోయాం.','Could not load payment history.')}<button className="secondary" onClick={()=>setAttempt(n=>n+1)}>{t('మళ్లీ ప్రయత్నించండి','Retry history')}</button></p>:history===null?<p role="status">{t('తెరుస్తున్నాం…','Loading…')}</p>:history.length===0?<p>{t('ఇంకా చెల్లింపులు లేవు.','No payments yet.')}</p>:
      <ul className="payment-list">{history.map(p=><li key={p.id}><strong>{rupees(p.amount)}</strong><span>{p.kind==='LEGACY_ADVANCE'?t('పాత అడ్వాన్స్','Legacy advance'):p.kind==='ADVANCE'?t('అడ్వాన్స్','Advance'):t('చెల్లింపు','Payment')} · {t('చెల్లింపు విధానం','Payment method')}: {paymentMethodLabel(p.method,t)}</span>
        <small>{p.recordedAt?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(p.recordedAt))+' IST':t('అసలు తేదీ తెలియదు','Original date unknown')}</small>{p.note&&<p className="pre-wrap">{p.note}</p>}</li>)}</ul>}
    {notice&&<p role="status" className="notice success">{notice}</p>}{error&&<p role="alert" className="notice error">{error}</p>}
    {pending?<div className="confirmation-box"><p>{t('నమోదు చేయాల్సిన మొత్తం','Pending payment')}: {rupees(pending.amount)} · {t('చెల్లింపు విధానం','Payment method')}: {paymentMethodLabel(pending.method,t)}</p><button className="primary" disabled={busy} onClick={()=>save(pending)}>{t('అదే చెల్లింపును మళ్లీ ప్రయత్నించండి','Retry this payment')}</button></div>:canPay?<form onSubmit={e=>{e.preventDefault();if(confirmed)save();}}>
      <p className="intro">{t('బయట అందుకున్న డబ్బును మాత్రమే ఇక్కడ నమోదు చేయండి.','Record money you have already received outside this app.')}</p>
      <fieldset className="fields" disabled={busy}>
        <label>{t('అందిన మొత్తం (₹)','Amount received (₹)')}<input name="amount" type="number" inputMode="decimal" min=".01" max={balance(order)} step=".01" value={form.amount} onChange={edit} required/></label>
        <label>{t('విధానం','Method')}<select name="method" value={form.method} onChange={edit}><option value="CASH">{t('నగదు','Cash')}</option><option value="UPI">UPI</option><option value="OTHER">{t('ఇతర','Other')}</option></select></label>
        <label className="full-width">{t('గమనిక (ఐచ్ఛికం)','Note (optional)')}<input name="note" maxLength={500} value={form.note} onChange={edit}/></label>
      </fieldset>
      <label className="confirm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>{t('ఈ డబ్బు అందుకుంది','I have received this payment')}</label>
      <button className="primary" disabled={busy||!confirmed}>{busy?t('నమోదు చేస్తున్నాం…','Recording…'):t('చెల్లింపు నమోదు చేయండి','Record payment')}</button>
    </form>:<p className="muted">{order.quotedPrice==null?t('మరిన్ని చెల్లింపుల కోసం ముందు ధర నమోదు చేయండి.','Enter the quoted price before recording additional payments.'):balance(order)===0?t('బాకీ లేదు.','Paid in full.'):t('రద్దయిన ఆర్డర్‌పై చెల్లింపు నమోదు చేయలేరు.','Payments cannot be added to cancelled orders.')}</p>}
  </section>;
}

export function Details({ id,busy,setBusy }) {
  const t=useT(),date=useDate();
  const [order,setOrder]=useState(null),[draft,setDraft]=useState(null),[error,setError]=useState(''),[fields,setFields]=useState({});
  const [attempt,setAttempt]=useState(0),[notice,setNotice]=useState(''),[editing,setEditing]=useState(false),[pending,setPending]=useState(null),[target,setTarget]=useState(null),[conflict,setConflict]=useState(false);
  const working=useRef(false);
  useEffect(()=>{
    const c=new AbortController();setOrder(null);setError('');setConflict(false);setPending(null);setTarget(null);setEditing(false);
    requestOrders({signal:c.signal},'/'+id).then(o=>{setOrder(o);setDraft(o);}).catch(f=>{if(!c.signal.aborted)setError(f.status===404?t('ఆర్డర్ కనిపించలేదు.','Order not found.'):t('ఆర్డర్ తెరవలేకపోయాం.','Could not load order.'));});
    return()=>c.abort();
  },[id,attempt]);
  function updated(o){setOrder(o);setDraft(o);}
  async function write(action) {
    if(working.current)return;working.current=true;setBusy(true);setError('');setFields({});setPending(action);
    try {const o=action.type==='edit'?await editOrder(action.order):await changeStatus(action.order,action.status);updated(o);setEditing(false);setPending(null);setTarget(null);setNotice(t('మార్పులు సేవ్ అయ్యాయి.','Changes saved.'));}
    catch(f){if([400,404,409].includes(f.status)){setPending(null);setFields(f.fields);setConflict(f.status===409);setError(f.status===409?t('ఆర్డర్ మరో చోట మారింది. మీ మార్పులు ఇక్కడ ఉన్నాయి.','This order changed elsewhere. Your edits are still here.'):t('వివరాలు సరిచూడండి. ధర అందిన డబ్బు కంటే తక్కువగా ఉండకూడదు.','Check the fields. The quote cannot be below the total already received.'));}
      else setError(t('సేవ్ అయిందో తెలియలేదు. మళ్లీ ప్రయత్నించండి.','The save result is uncertain. Retry the same change.'));}
    finally{working.current=false;setBusy(false);}
  }
  if(!order)return <div className="paper">{error?<><p role="alert">{error}</p><button className="outline" onClick={()=>setAttempt(n=>n+1)}>{t('మళ్లీ ప్రయత్నించండి','Retry')}</button></>:<p role="status">{t('ఆర్డర్ తెరుస్తున్నాం…','Loading order…')}</p>}</div>;
  const next=nextStatus[order.status];
  return <><p className="kicker">{order.orderNumber} / ORDER DETAILS</p><h1>{order.customer}</h1>
    <p className="intro"><span className={'status '+order.status}>{t(statuses[order.status],englishStatus[order.status])}</span> · {date(order.deliveryDate)}</p>
    {notice&&<p className="notice success" role="status">{notice}</p>}{error&&<p className="notice error" role="alert">{error}</p>}
    {conflict&&<button className="outline" disabled={busy} onClick={()=>setAttempt(n=>n+1)}>{t('మార్పులు వదిలి తాజా ఆర్డర్ తెరవండి','Discard edits and reload')}</button>}
    {pending&&!busy&&<button className="primary" onClick={()=>write(pending)}>{t('అదే మార్పును మళ్లీ సేవ్ చేయండి','Retry this change')}</button>}
    <PaymentSummary order={order}/>
    {editing?<form onSubmit={e=>{e.preventDefault();write({type:'edit',order:draft});}}>
      <fieldset className="paper" disabled={busy||!!pending||conflict}><legend>{t('వివరాలు మార్చండి','Edit order')}</legend><Fields draft={draft} errors={fields} edit={e=>setDraft({...draft,[e.target.name]:e.target.value})}/></fieldset>
      <button className="primary" disabled={busy||!!pending||conflict}>{t('మార్పులు సేవ్ చేయండి','Save changes')}</button>
      <button className="secondary" type="button" disabled={busy||!!pending} onClick={()=>{setEditing(false);setDraft(order);setError('');setConflict(false);}}>{t('మార్పులు వదిలేయండి','Discard edits')}</button>
    </form>:<section className="paper"><h2>{t('ఆర్డర్ వివరాలు','Order details')}</h2><p>{t('బ్లౌజ్','Blouse')} · {order.phone||t('ఫోన్ నమోదు చేయలేదు','No phone recorded')}</p>
      <dl>{measurements.map(([k,label])=><div key={k}><dt>{t(label,englishMeasurements[k])}</dt><dd>{order[k]}″</dd></div>)}</dl><p className="notes pre-wrap">{order.notes||t('గమనికలు లేవు.','No notes.')}</p>
      <button className="outline" disabled={busy||!!pending||conflict} onClick={()=>{setEditing(true);setTarget(null);setNotice('');}}>{t('వివరాలు / తేదీ మార్చండి','Edit / Reschedule')}</button>
    </section>}
    {!editing&&activeOrder(order)&&<section className="paper lifecycle"><h2>{t('పని స్థితి','Progress')}</h2><p className="muted">{t('తీసుకున్నాం → కుడుతున్నాం → సిద్ధం → అందించాం','Received → In progress → Ready → Delivered')}</p>
      {target?<div className="confirmation-box"><p>{t('స్థితి మార్చాలా?','Change status to')} {t(statuses[target],englishStatus[target])}?</p>{target==='DELIVERED'&&<p>{t('దుస్తులు అందించిన తర్వాతే నిర్ధారించండి. మిగతా డబ్బు అలాగే ఉంటుంది.','Confirm only after handing over the garment. Any unpaid balance stays due.')}</p>}
        <button className="primary" disabled={busy||!!pending||conflict} onClick={()=>write({type:'status',order,status:target})}>{t('స్థితి నిర్ధారించండి','Confirm status')}</button>
        <button className="secondary" disabled={busy||!!pending} onClick={()=>setTarget(null)}>{t('వద్దు','Back')}</button></div>:<>
        {next&&<button className="primary" disabled={busy||!!pending||conflict} onClick={()=>setTarget(next)}>{next==='IN_PROGRESS'?t('పని మొదలుపెట్టండి','Start work'):next==='READY'?t('సిద్ధంగా ఉంది','Mark Ready'):t('అందించాం','Mark Delivered')}</button>}
        <button className="secondary danger" disabled={busy||!!pending||conflict} onClick={()=>setTarget('CANCELLED')}>{t('ఆర్డర్ రద్దు చేయండి','Cancel order')}</button></>}
    </section>}
    {!editing&&<Payments order={order} onUpdated={updated} busy={busy} setBusy={setBusy}/>}
    <Transcript value={order.transcript}/>
  </>;
}

