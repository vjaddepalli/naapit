import Admin from './Admin';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {api,logout,refreshCsrf} from './api';
import {Language,useT} from './language';
import {SignIn,Settings} from './AccountScreens';
import {Record,Review} from './OrderForms';
import {Queue,Details} from './OrderBook';
import {readDraft,writeDraft,confirmOrder,setDraftScope,clearLocalWork,storageKey} from './orders';
import './style.css';

function route(){const h=window.location.hash.slice(1);return /^(today|orders|record|review|settings|order\/[0-9a-f-]{36})$/i.test(h)?h:'today';}
function Workspace({session,onSession,onLogout}) {
  const t=useT(),[entry,setEntry]=useState(readDraft),[screen,setScreen]=useState(route),[busy,setBusy]=useState(false);
  const [saved,setSaved]=useState(null),[error,setError]=useState(''),[fields,setFields]=useState({}),[recordKey,setRecordKey]=useState(0);
  const saving=useRef(false),main=useRef(null);
  useEffect(()=>{const listener=()=>setScreen(route());window.addEventListener('hashchange',listener);return()=>window.removeEventListener('hashchange',listener);},[]);
  useEffect(()=>{main.current?.focus();},[screen]);
  function go(value){window.location.hash=value;setScreen(value);}
  function update(value){writeDraft(value);setEntry(value);setError('');setFields({});}
  function discard(){
    if(entry?.pending||busy)return;
    if(!window.confirm(t('ఈ సేవ్ చేయని డ్రాఫ్ట్ తొలగించాలా?','Discard this unsaved draft?')))return;
    update(null);sessionStorage.removeItem(storageKey('input'));setRecordKey(n=>n+1);go('record');
  }
  async function save(){
    if(saving.current)return;saving.current=true;setBusy(true);
    try{update({...entry,pending:true});const result=await confirmOrder(entry.draft,true);update(null);sessionStorage.removeItem(storageKey('input'));setSaved(result);go('orders');}
    catch(f){if(f.status===400){update({...entry,pending:false});setFields(f.fields);setError(t('పేరు, ఫోన్ నంబర్, కొలతలు, మొత్తం ధర, అడ్వాన్స్ మరియు తేదీ సరిచూడండి.','Check the name, phone number, measurements, total price, advance and date.'));}
      else setError(t('సేవ్ అయిందో తెలియలేదు. ఇదే ఆర్డర్‌ను మళ్లీ ప్రయత్నించండి.','The save result is uncertain. Retry this same order.'));}
    finally{saving.current=false;setBusy(false);}
  }
  const pages=[['today',t('ఈ రోజు','Today')],['record',t('కొత్త ఆర్డర్','New order')],['orders',t('ఆర్డర్లు','Orders')],['settings',t('సెట్టింగ్స్','Settings')]];
  if(entry)pages.splice(2,0,['review',t('డ్రాఫ్ట్','Draft')]);
  return <><nav aria-label={t('ప్రధాన పేజీలు','Main navigation')} style={{gridTemplateColumns:'repeat('+pages.length+',1fr)'}}>
    {pages.map(([name,label])=><button key={name} disabled={busy} aria-current={screen===name||(name==='orders'&&screen.startsWith('order/'))?'page':undefined} onClick={()=>{setSaved(null);go(name);}}>{label}</button>)}</nav>
    <main ref={main} tabIndex={-1}>
      {screen==='record'&&<Record key={recordKey} entry={entry} discard={discard} start={draft=>{if(!entry)update({draft,pending:false});go('review');}}/>}
      {screen==='review'&&(entry?<Review entry={entry} update={update} save={save} busy={busy} error={error} fields={fields} back={()=>go('record')} discard={discard}/>:<button className="primary" onClick={()=>go('record')}>{t('కొత్త ఆర్డర్','New order')}</button>)}
      {['today','orders'].includes(screen)&&<Queue key={screen} today={screen==='today'} saved={saved} open={id=>go('order/'+id)} newOrder={()=>go('record')}/>}
      {screen.startsWith('order/')&&<Details key={screen} id={screen.slice(6)} busy={busy} setBusy={setBusy}/>}
      {screen==='settings'&&<Settings session={session} onSession={onSession} onLogout={onLogout}/>}
    </main></>;
}
function App(){
  const [session,setSession]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [expired,setExpired]=useState(false),[suspended,setSuspended]=useState(false),[anonymousLanguage,setAnonymousLanguage]=useState('te');
  async function check(){
    setError('');
    try{await refreshCsrf();const current=await api('/auth/me');accept(current);}
    catch(f){if(f.status===401){if(session)setExpired(true);}else setError('కనెక్ట్ కాలేదు. / Cannot connect to the server.');}
    finally{setLoading(false);}
  }
  function accept(current){
    if(current.role==='ADMIN')window.history.replaceState(null,'','/admin');
    else if(window.location.pathname==='/admin')window.history.replaceState(null,'','/');
    if(current.shop)setDraftScope(current.accountId,current.shop.id);
    if(session&&session.accountId!==current.accountId){window.location.hash='today';}
    setSession(current);setExpired(false);setSuspended(false);setError('');
  }
  useEffect(()=>{check();},[]);
  useEffect(()=>{
    const expire=()=>setExpired(true),suspend=()=>setSuspended(true);
    window.addEventListener('naapit-session-expired',expire);window.addEventListener('naapit-shop-suspended',suspend);
    return()=>{window.removeEventListener('naapit-session-expired',expire);window.removeEventListener('naapit-shop-suspended',suspend);};
  },[]);
  async function signOut(){
    try{await logout();clearLocalWork();setSession(null);setExpired(false);setSuspended(false);window.location.hash='today';}
    catch{setError('సైన్ అవుట్ కాలేదు. మళ్లీ ప్రయత్నించండి. / Could not sign out. Please retry.');}
  }
  const language=session?.shop?.language||anonymousLanguage;
  const hidden=expired||suspended;
  return <Language.Provider value={language}><div className="shell">
    <header><span className="wordmark">NaapIt</span><span className="shop-name">{session&&!hidden?session.shop?.name||session.email:'కుట్టు పుస్తకం'}</span></header>
    {!session&&<div className="language-choice"><button className="text-button" onClick={()=>setAnonymousLanguage('te')}>తెలుగు</button><button className="text-button" onClick={()=>setAnonymousLanguage('en')}>English</button></div>}
    {error&&<div role="alert" className="notice error">{error}<button className="outline" onClick={check}>Retry / మళ్లీ ప్రయత్నించండి</button></div>}
    {loading?<p role="status">తెరుస్తున్నాం… / Loading…</p>:!session?<SignIn onLogin={accept}/>:<>
      {expired&&<SignIn expired onLogin={accept}/>}
      {suspended&&<div className="paper"><h1>Shop access suspended</h1><p>మీ పైలట్ నిర్వాహకుడిని సంప్రదించండి. / Contact your pilot administrator.</p><button className="secondary" onClick={signOut}>Sign out / సైన్ అవుట్</button></div>}
      <div hidden={hidden}>
        {session.role==='ADMIN'?<Admin onLogout={signOut}/>:
          !session.shop.setupComplete?<main><Settings key={session.accountId} first session={session} onSession={accept} onLogout={signOut}/></main>:
          <Workspace key={session.accountId} session={session} onSession={accept} onLogout={signOut}/>}
      </div>
    </>}
  </div></Language.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);

