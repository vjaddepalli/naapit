import React,{useEffect,useRef,useState} from 'react';
import {View,Text,ScrollView,KeyboardAvoidingView,Platform,BackHandler,Alert,RefreshControl} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import {fetch as nativeFetch} from 'expo/fetch';
import {createClient} from './src/client.mjs';
import {vault} from './src/storage';
import {Language,useT,Button,Field,Check,Message,s} from './src/ui';
import OrderFields from './src/OrderFields';
import {transcriptDraft} from '../shared/transcript';
import {blank,createBody,editBody,validate,indiaDay,balance,money,states,labels,next,createOutbox} from './src/domain.mjs';

const base=Constants.expoConfig?.extra?.apiUrl;
const localHttp=Constants.expoConfig?.extra?.allowLocalHttp;
const validUrl=(()=>{try{const u=new URL(base);return !u.username&&!u.password&&!u.search&&!u.hash&&(u.protocol==='https:'||(localHttp&&u.protocol==='http:'));}catch{return false;}})();
const serverKey='naapit.'+Array.from(base||'').map(c=>c.charCodeAt(0).toString(16)).join('');
const sessionStorage=vault(serverKey);

export default function App(){return <SafeAreaProvider><Root/></SafeAreaProvider>;}
function Root(){
  const [session,setSession]=useState(null),[access,setAccess]=useState('loading'),[language,setLanguage]=useState('te'),[error,setError]=useState('');
  const client=useRef(createClient({base:base||'',fetcher:nativeFetch,storage:sessionStorage,onAccess:setAccess})).current;
  const accept=current=>{if(current.role!=='OWNER'){setSession(current);setAccess('admin');return;}setSession(current);setLanguage(current.shop.language);setAccess('ok');setError('');};
  async function restore(){setAccess('loading');try{accept(await client.request('/auth/me'));}catch(e){setAccess(e.code==='SHOP_SUSPENDED'?'suspended':e.status===401?'expired':'offline');}}
  useEffect(()=>{if(validUrl)restore();},[]);
  async function signOut(){try{await client.logout();if(session?.shop)await vault(serverKey+'.'+session.accountId+'.'+session.shop.id).set('work',null);setSession(null);setAccess('expired');}catch{setError('సైన్ అవుట్ కాలేదు. మళ్లీ ప్రయత్నించండి. / Sign-out failed. Retry.');}}
  return <Language.Provider value={language}><SafeAreaView style={s.safe}><View style={s.header}><Text style={s.brand}>NaapIt</Text><Text style={s.small}>{access==='ok'?session?.shop?.name:''}</Text></View>
    {!validUrl?<Message error>Configure an HTTPS EXPO_PUBLIC_API_URL. Local HTTP requires NAAPIT_LOCAL_HTTP=true.</Message>:<>
    <Message error>{error}</Message>
    {['loading','offline'].includes(access)&&<View style={s.content}><Message>{access==='loading'?'తెరుస్తున్నాం… / Loading…':'కనెక్ట్ కాలేదు. / Cannot connect.'}</Message>{access==='offline'&&<Button onPress={restore}>మళ్లీ ప్రయత్నించండి / Retry</Button>}</View>}
    {access==='expired'&&<SignIn client={client} accept={accept} language={language} setLanguage={setLanguage}/>}
    {['suspended','admin'].includes(access)&&<View style={s.content}><Message>{access==='admin'?'ఈ యాప్ షాప్ యజమానుల కోసం. / Use a shop owner account.':'షాప్ యాక్సెస్ నిలిపివేశారు. నిర్వాహకుడిని సంప్రదించండి. / Shop suspended. Contact your administrator.'}</Message><Button onPress={signOut}>సైన్ అవుట్ / Sign out</Button></View>}
    {session?.role==='OWNER'&&<View style={{flex:1,display:access==='ok'?'flex':'none'}}><Workspace key={session.accountId} session={session} client={client} accept={accept} signOut={signOut}/></View>}
    </>}</SafeAreaView></Language.Provider>;
}
function SignIn({client,accept,language,setLanguage}){const t=useT(),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function login(){if(busy)return;setBusy(true);setError('');try{accept(await client.login(email.trim(),password));setPassword('');}catch(e){setPassword('');setError(e.status===401?t('ఈమెయిల్ లేదా పాస్‌వర్డ్ సరిచూడండి.','Check your email and password.'):e.status===429?t('కొద్దిసేపటి తర్వాత ప్రయత్నించండి.','Too many attempts. Try later.'):t('సైన్ ఇన్ కాలేదు. కనెక్షన్ సరిచూసి మళ్లీ ప్రయత్నించండి.','Could not sign in. Check your connection and retry.'));}finally{setBusy(false);}}
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"><View style={s.row}><Button secondary onPress={()=>setLanguage('te')}>తెలుగు</Button><Button secondary onPress={()=>setLanguage('en')}>English</Button></View><Text style={s.title}>{t('సైన్ ఇన్','Sign in')}</Text><Text style={s.small}>{t('సెషన్ ముగిస్తే అదే ఖాతాతో మళ్లీ సైన్ ఇన్ చేయండి. సేవ్ కాని పని అలాగే ఉంటుంది.','If your session expired, sign in with the same account to resume saved work.')}</Text><Field label={t('ఈమెయిల్','Email')} testID="email" value={email} onChange={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"/><Field label={t('పాస్‌వర్డ్','Password')} testID="password" value={password} onChange={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password"/><Message error>{error}</Message><Button disabled={busy||!email||!password} onPress={login}>{busy?t('సైన్ ఇన్ అవుతోంది…','Signing in…'):t('సైన్ ఇన్','Sign in')}</Button></ScrollView></KeyboardAvoidingView>;
}
function Workspace({session,client,accept,signOut}){
  const t=useT(),store=useRef(vault(serverKey+'.'+session.accountId+'.'+session.shop.id)).current;
  const [work,setWork]=useState(null),[screen,setScreen]=useState('today'),[id,setId]=useState(null),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(''),[fields,setFields]=useState({}),[rejected,setRejected]=useState(false);
  const lock=useRef(false),current=useRef(null);
  const outbox=useRef(createOutbox({get:async()=>current.current.pending,set:async(k,pending)=>{
    const value={...current.current,pending};await store.set('work',value);current.current=value;setWork(value);
  }})).current;
  async function init(){try{const value=await store.get('work')||{input:'',draft:null,pending:null};current.current=value;setWork(value);}catch{setError(t('సేవ్ చేసిన పని తెరవలేదు. మళ్లీ ప్రయత్నించండి.','Could not read saved work. Retry.'));}}
  useEffect(()=>{init();},[]);
  async function persist(value){current.current=value;setWork(value);await store.set('work',value);}
  function update(patch){persist({...current.current,...patch}).catch(()=>setError(t('ఫోన్‌లో డ్రాఫ్ట్ సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.','Could not save draft on this phone. Retry before leaving.')));setFields({});}
  function open(orderId){setId(orderId);setScreen('details');setRevision(x=>x+1);setError('');}
  useEffect(()=>{const h=BackHandler.addEventListener('hardwareBackPress',()=>{if(screen!=='today'){setScreen('today');return true;}return false;});return()=>h.remove();},[screen]);
  async function mutate(path,body,method='POST',kind='edit'){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');setRejected(false);
    const pending=current.current.pending||{path,body,method,kind};
    try{const result=await outbox.send('pending',pending,p=>client.request(p.path,p.body,p.method));
      if(pending.kind==='create')await persist({...current.current,draft:null,input:''});setFields({});
      if(pending.kind==='settings')accept({...session,shop:result});else open((result.order||result).id);
      setRevision(x=>x+1);
    }catch(e){setFields(e.fields||{});setRejected([400,409,404].includes(e.status));setError(e.status===409?t('మరొక పరికరంలో మార్పు జరిగింది. తాజా వివరాలు తెరిచి సరిచూడండి.','This changed on another device. Reload and review before saving.'):e.status===400?t('వివరాలు సరిచూడండి. తప్పులను సరిచేసి మళ్లీ సేవ్ చేయండి.','Check the fields, quote and current balance. Correct before saving.'):t('ఫలితం తెలియలేదు. ఇదే అభ్యర్థనతో మళ్లీ ప్రయత్నించండి.','Result uncertain. Retry this same request.'));}
    finally{lock.current=false;setBusy(false);}
  }
  async function discard(){await persist({...current.current,pending:null});setRejected(false);setError('');setRevision(x=>x+1);}
  async function logout(){if(current.current?.pending){setError(t('ముందుగా పెండింగ్ సేవ్ ఫలితాన్ని సరిచూడండి.','Resolve the pending save before signing out.'));return;}Alert.alert(t('సైన్ అవుట్?','Sign out?'),t('ఫోన్‌లోని సేవ్ కాని డ్రాఫ్ట్ తొలగుతుంది.','The unsaved draft on this phone will be removed.'),[{text:t('వద్దు','Cancel'),style:'cancel'},{text:t('సైన్ అవుట్','Sign out'),onPress:signOut}]);}
  if(!work)return <View style={s.content}><Message error>{error}</Message><Button onPress={init}>{t('మళ్లీ ప్రయత్నించండి','Retry')}</Button></View>;
  const pending=work.pending;
  return <><View style={s.nav}>{[['today','ఈ రోజు','Today'],['new','కొత్త ఆర్డర్','New order'],['orders','ఆర్డర్లు','Orders'],['settings','సెట్టింగ్స్','Settings']].map(([key,te,en])=><View key={key} style={s.navItem}><Button secondary={screen!==key} disabled={busy} onPress={()=>{setScreen(key);setError('');}}>{t(te,en)}</Button></View>)}</View>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={busy} onRefresh={()=>setRevision(x=>x+1)}/>}> 
    <Message error>{error}</Message>
    {pending&&<View style={s.card}><Message>{t('సేవ్ నిర్ధారణ పెండింగ్‌లో ఉంది. కొత్త మార్పుకు ముందు ఇదే అభ్యర్థనను ప్రయత్నించండి.','A save is pending. Retry it before making another change.')}</Message><Button disabled={busy} onPress={()=>mutate()}>{t('ఇదే సేవ్ మళ్లీ ప్రయత్నించండి','Retry pending save')}</Button>{rejected&&<Button secondary disabled={busy} onPress={()=>discard().catch(()=>setError('Could not update saved work'))}>{t('పెండింగ్ అభ్యర్థన తీసేసి తాజా వివరాలు తెరవండి','Discard rejected request and reload')}</Button>}</View>}
    {!session.shop.setupComplete||screen==='settings'?<Settings session={session} save={body=>mutate('/shop',body,'PUT','settings')} reload={async()=>{try{accept(await client.request('/auth/me'));}catch{setError(t('తెరవలేదు. మళ్లీ ప్రయత్నించండి.','Could not reload. Retry.'));}}} signOut={logout} disabled={busy||!!pending}/>:
    screen==='new'?<NewOrder work={work} update={update} errors={fields} locked={busy||!!pending} save={draft=>{const e=validate(draft);setFields(e);if(Object.keys(e).length){setError(t('గుర్తించిన ఫీల్డులు పూరించండి.','Complete the highlighted fields.'));return;}mutate('/orders',createBody(draft),'POST','create');}}/>:
    screen==='details'?<Details key={id} id={id} client={client} revision={revision} mutate={mutate} disabled={busy||!!pending} fields={fields}/>:
    <Queue key={screen} today={screen==='today'} client={client} revision={revision} open={open}/>}
    </ScrollView></KeyboardAvoidingView></>;
}
function NewOrder({work,update,save,locked,errors}){const t=useT(),[confirmed,setConfirmed]=useState(false);
  const draft=work.draft;
  function start(manual){const id=Crypto.randomUUID();update({draft:manual?blank(id):{...blank(id),...transcriptDraft(work.input,id)}});setConfirmed(false);}
  return <><Text style={s.title}>{draft?t('వివరాలు సరిచూడండి','Review order'):t('కొత్త బ్లౌజ్ ఆర్డర్','New blouse order')}</Text>
    <Text style={s.small}>{t('ఫోన్ కీబోర్డ్ మైక్ నొక్కి తెలుగులో మాట్లాడండి లేదా టైప్ చేయండి. ఇది కీబోర్డ్ డిక్టేషన్.','Tap the phone keyboard microphone to dictate in Telugu, or type. This uses keyboard dictation.')}</Text>
    {!draft?<><Field label={t('మాట్లాడిన లేదా టైప్ చేసిన వివరాలు','Spoken or typed input')} testID="transcript" value={work.input} onChange={v=>update({input:v})} multiline maxLength={10000}/><Button disabled={locked||!work.input.trim()} onPress={()=>start(false)}>{t('వివరాలు సరిచూడండి','Review details')}</Button><Button secondary disabled={locked} onPress={()=>start(true)}>{t('చేతితో నమోదు చేయండి','Enter manually')}</Button></>:
    <><Text style={s.label}>{t('అసలు ఇన్‌పుట్','Original input')}</Text><Text selectable style={s.small}>{draft.transcript||t('చేతితో నమోదు','Manual entry')}</Text><Message>{t('మిశ్రమ తెలుగు/ఇంగ్లీష్ వల్ల తప్పులు రావచ్చు. ప్రతి ఫీల్డ్ సరిచూడండి.','Mixed Telugu/English can miss or misfill fields. Check every field.')}</Message><OrderFields draft={draft} errors={errors} locked={locked} onChange={d=>{update({draft:d});setConfirmed(false);}}/><Check disabled={locked} value={confirmed} onChange={setConfirmed}>{t('వివరాలు, కొలతలు, డబ్బు, తేదీ సరిచూశాను','I reviewed the details, measurements, money and date')}</Check><Button testID="confirm-order" disabled={!confirmed||locked} onPress={()=>save(draft)}>{t('నిర్ధారించి సేవ్ చేయండి','Confirm and save')}</Button><Button secondary disabled={locked} onPress={()=>Alert.alert(t('డ్రాఫ్ట్ తొలగించాలా?','Discard draft?'),'', [{text:t('వద్దు','Cancel')},{text:t('తొలగించండి','Discard'),onPress:()=>{update({draft:null});setConfirmed(false);}}])}>{t('డ్రాఫ్ట్ తొలగించండి','Discard draft')}</Button></>}
  </>;
}
function Queue({today,client,revision,open}){const t=useT(),[rows,setRows]=useState([]),[query,setQuery]=useState(''),[status,setStatus]=useState(''),[date,setDate]=useState(''),[filter,setFilter]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[more,setMore]=useState(false);const generation=useRef(0);
  async function load(append=false){const gen=++generation.current;setBusy(true);setError('');try{const data=await client.request('/orders?limit=100&offset='+(append?rows.length:0)+(today?'&active=true':filter));if(gen===generation.current){setRows(append?[...rows,...data]:data);setMore(data.length===100);}}catch{if(gen===generation.current)setError(t('ఆర్డర్లు తెరవలేదు. మళ్లీ ప్రయత్నించండి.','Could not load orders. Retry.'));}finally{if(gen===generation.current)setBusy(false);}}
  useEffect(()=>{load();return()=>{generation.current++;};},[revision,filter]);
  const day=indiaDay(),groups=today?[[t('గడువు దాటినవి','Overdue'),rows.filter(o=>o.deliveryDate<day)],[t('ఈ రోజు ఇవ్వాల్సినవి','Due today'),rows.filter(o=>o.deliveryDate===day)],[t('రాబోయేవి','Upcoming'),rows.filter(o=>o.deliveryDate>day)]]:[[t('ఆర్డర్లు మరియు చరిత్ర','Orders and history'),rows]];
  return <><Text style={s.title}>{today?t('ఈ రోజు','Today'):t('ఆర్డర్లు','Orders')}</Text>{!today&&<><Field label={t('పేరు, ఫోన్ లేదా ఆర్డర్ నంబర్','Name, phone or order number')} value={query} onChange={setQuery} maxLength={100}/><View style={s.row}>{['',...states].map(k=><Button key={k} secondary={status!==k} onPress={()=>setStatus(k)}>{k?t(...labels[k]):t('అన్నీ','All')}</Button>)}</View><Field label={t('డెలివరీ తేదీ ఫిల్టర్ (YYYY-MM-DD)','Due date filter (YYYY-MM-DD)')} value={date} onChange={setDate} maxLength={10}/><Button disabled={busy} onPress={()=>setFilter('&q='+encodeURIComponent(query)+(status?'&status='+status:'')+(date?'&dueDate='+encodeURIComponent(date):''))}>{t('వెతకండి','Search')}</Button></>}
    <Message error>{error}</Message><Button secondary disabled={busy} onPress={()=>load()}>{busy?t('తెరుస్తున్నాం…','Loading…'):t('రిఫ్రెష్ / మళ్లీ ప్రయత్నించండి','Refresh / Retry')}</Button>
    {groups.map(([title,list])=><View key={title}><Text style={s.label}>{title}</Text>{!busy&&!list.length&&<Text style={s.small}>{t('ఆర్డర్లు లేవు.','No orders found.')}</Text>}{list.map(o=><View key={o.id} style={s.card}><Text style={s.text}>{o.orderNumber} · {o.customer}</Text><Text style={s.small}>{o.deliveryDate} · {t(...labels[o.status])}</Text><Button secondary onPress={()=>open(o.id)}>{t('ఆర్డర్ తెరవండి','Open order')}</Button></View>)}</View>)}{more&&<Button disabled={busy} onPress={()=>load(true)}>{t('మరిన్ని ఆర్డర్లు','Load more')}</Button>}
  </>;
}
function Details({id,client,revision,mutate,disabled,fields}){const t=useT(),[order,setOrder]=useState(null),[payments,setPayments]=useState([]),[edit,setEdit]=useState(null),[errors,setErrors]=useState({}),[error,setError]=useState(''),[loading,setLoading]=useState(false),[amount,setAmount]=useState(''),[method,setMethod]=useState('CASH'),[note,setNote]=useState(''),[received,setReceived]=useState(false);const gen=useRef(0);
  async function load(){const g=++gen.current;setLoading(true);setError('');try{const o=await client.request('/orders/'+id),p=await client.request('/orders/'+id+'/payments');if(g===gen.current){setOrder(o);setPayments(p);}}catch{if(g===gen.current)setError(t('ఆర్డర్ తెరవలేదు. మళ్లీ ప్రయత్నించండి.','Could not open order. Retry.'));}finally{if(g===gen.current)setLoading(false);}}
  useEffect(()=>{load();return()=>{gen.current++;};},[revision]);
  useEffect(()=>{setEdit(null);setAmount('');setNote('');setReceived(false);},[revision]);
  function status(value){Alert.alert(t('స్థితి మార్చాలా?','Change status?'),t(...labels[value]),[{text:t('వద్దు','Cancel'),style:'cancel'},{text:t('నిర్ధారించండి','Confirm'),onPress:()=>mutate('/orders/'+id+'/status',{version:order.version,status:value})}]);}
  if(!order)return <><Message error>{error}</Message><Button disabled={loading} onPress={load}>{t('మళ్లీ ప్రయత్నించండి','Retry')}</Button></>;
  const due=balance(order),locked=disabled||loading;
  return <><Text style={s.title}>{order.orderNumber} · {order.customer}</Text><Text style={s.text}>{t(...labels[order.status])} · {order.deliveryDate}</Text><Message error>{error}</Message><Button secondary disabled={locked} onPress={()=>{setEdit(null);load();}}>{t('తాజా వివరాలు తెరవండి','Refresh order')}</Button>
    {edit?<><OrderFields creating={false} draft={edit} onChange={setEdit} errors={{...fields,...errors}} locked={locked}/><Button disabled={locked} onPress={()=>{const e=validate(edit,false);setErrors(e);if(!Object.keys(e).length){mutate('/orders/'+id,editBody(edit),'PUT');}}}>{t('మార్పులు సేవ్ చేయండి','Save changes')}</Button><Button secondary disabled={locked} onPress={()=>setEdit(null)}>{t('వద్దు','Cancel edit')}</Button></>:
    <><View style={s.card}><Text style={s.text}>{order.phone||t('ఫోన్ ఇవ్వలేదు','No phone')} · {t('బ్లౌజ్','Blouse')}</Text>{[['bust','ఛాతీ','Bust'],['waist','నడుము','Waist'],['shoulder','భుజం','Shoulder'],['length','పొడవు','Length']].map(([k,te,en])=><Text key={k} style={s.text}>{t(te,en)}: {order[k]} in</Text>)}<Text style={s.text}>{order.notes}</Text>{order.transcript&&<><Text style={s.label}>{t('అసలు ఇన్‌పుట్','Original input')}</Text><Text selectable style={s.small}>{order.transcript}</Text></>}</View><Button secondary disabled={locked} onPress={()=>setEdit({...order})}>{t('మార్చండి / తేదీ మార్చండి','Edit / Reschedule')}</Button>{next[order.status]&&<Button disabled={locked} onPress={()=>status(next[order.status])}>{t('స్థితి: ','Mark ')}{t(...labels[next[order.status]])}</Button>}{!['DELIVERED','CANCELLED'].includes(order.status)&&<Button secondary disabled={locked} onPress={()=>status('CANCELLED')}>{t('ఆర్డర్ రద్దు చేయండి','Cancel order')}</Button>}</>}
    <View style={s.divider}/><Text style={s.title}>{t('చెల్లింపులు','Payments')}</Text><Text style={s.text}>{t('మొత్తం ధర','Quoted price')}: {money(order.quotedPrice)}</Text><Text style={s.text}>{t('అందిన మొత్తం','Total paid')}: {money(order.totalPaid)}</Text><Text style={s.text}>{t('బాకీ','Balance')}: {due==null?t('ధర నమోదు చేసే వరకు తెలియదు','Unknown until quoted'):money(due)}</Text>
    {payments.map(p=><View key={p.id} style={s.card}><Text style={s.text}>{money(p.amount)} · {p.method}</Text><Text style={s.small}>{p.kind==='LEGACY_ADVANCE'?t('పాత అడ్వాన్స్','Legacy advance'):p.kind==='ADVANCE'?t('మొదటి అడ్వాన్స్','Initial advance'):t('చెల్లింపు','Payment')} · {p.recordedAt?new Date(p.recordedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}):t('తేదీ తెలియదు','Date unknown')}</Text><Text style={s.small}>{p.note}</Text></View>)}
    {due>0&&order.status!=='CANCELLED'&&!edit&&<><Field label={t('అందుకున్న డబ్బు ₹','Amount collected ₹')} testID="payment-amount" value={amount} onChange={v=>{setAmount(v);setReceived(false);}} number maxLength={10}/><View style={s.row}>{[['CASH','నగదు','Cash'],['UPI','UPI','UPI'],['OTHER','ఇతర','Other']].map(([k,te,en])=><Button key={k} secondary={method!==k} disabled={locked} onPress={()=>{setMethod(k);setReceived(false);}}>{t(te,en)}</Button>)}</View><Field label={t('చెల్లింపు గమనిక','Payment note')} value={note} onChange={v=>{setNote(v);setReceived(false);}} maxLength={500}/><Check disabled={locked} value={received} onChange={setReceived}>{t('యాప్ బయట ఈ డబ్బు అందుకున్నాను','I received this money outside the app')}</Check><Button disabled={locked||!received} onPress={()=>{if(!/^\d{1,7}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0||Number(amount)>due){setError(t('డబ్బు బాకీ కంటే ఎక్కువ కాకూడదు.','Enter a positive amount no greater than the balance.'));return;}mutate('/orders/'+id+'/payments',{requestId:Crypto.randomUUID(),amount,method,note},'POST','payment');}}>{t('చెల్లింపు నమోదు చేయండి','Record payment')}</Button></>}
  </>;
}
function Settings({session,save,reload,signOut,disabled}){const t=useT(),[name,setName]=useState(session.shop.name),[language,setLanguage]=useState(session.shop.language);useEffect(()=>{setName(session.shop.name);setLanguage(session.shop.language);},[session.shop.version]);return <><Text style={s.title}>{t('షాప్ సెట్టింగ్స్','Shop settings')}</Text><Field label={t('షాప్ పేరు','Shop name')} value={name} onChange={setName} maxLength={100}/><View style={s.row}><Button secondary={language!=='te'} disabled={disabled} onPress={()=>setLanguage('te')}>తెలుగు</Button><Button secondary={language!=='en'} disabled={disabled} onPress={()=>setLanguage('en')}>English</Button></View><Button disabled={disabled||!name.trim()} onPress={()=>save({name,language,version:session.shop.version})}>{t('సెట్టింగ్స్ సేవ్ చేయండి','Save settings')}</Button><Button secondary disabled={disabled} onPress={reload}>{t('తాజా సెట్టింగ్స్ తెరవండి','Reload settings')}</Button><Button secondary disabled={disabled} onPress={signOut}>{t('సైన్ అవుట్','Sign out')}</Button></>;}
