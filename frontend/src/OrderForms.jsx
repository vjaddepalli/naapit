import React, { useRef, useState } from 'react';
import { measurements, sampleDraft, blankDraft, storageKey } from './orders';
import { transcriptDraft } from './transcript';
import { useT, useDate, englishMeasurements } from './language';

export function Fields({ draft, edit, creating=false, errors={} }) {
  const t=useT();
  return <>
    <div className="fields customer-field">
      <label>{t('కస్టమర్ పేరు','Customer name')}<input name="customer" value={draft.customer} onChange={edit} required maxLength={100} aria-invalid={!!errors.customer}/></label>
      <label>{t('ఫోన్ నంబర్','Phone number')}<input name="phone" type="tel" autoComplete="tel" pattern="[+0-9 ()-]+" required maxLength={25} value={draft.phone||''} onChange={edit} aria-invalid={!!errors.phone}/>
        <small>{t('7 నుంచి 15 అంకెలు. దేశ కోడ్ ఐచ్ఛికం.','Enter 7-15 digits; country code is optional.')}</small></label>
    </div>
    <p className="garment">{t('దుస్తులు: బ్లౌజ్','Garment: Blouse')}</p>
    <h2>{t('కొలతలు (అంగుళాలు)','Measurements (inches)')}</h2>
    <div className="fields">{measurements.map(([name,te])=><label key={name}>{t(te,englishMeasurements[name])}
      <input name={name} type="number" inputMode="decimal" min=".01" max="99.99" step=".01" required value={draft[name]} onChange={edit} aria-invalid={!!errors[name]}/>
    </label>)}</div>
    <div className="fields terms">
      <label>{t('మొత్తం ధర (₹)','Total order price (₹)')}<input name="quotedPrice" type="number" inputMode="decimal" min={draft.totalPaid??draft.advance??0} max="9999999.99" step=".01" required value={draft.quotedPrice??''} onChange={edit} aria-invalid={!!errors.quotedPrice}/>
        <small>{t('ఆర్డర్ మొత్తం ధర తప్పనిసరిగా నమోదు చేయండి.','Enter the agreed total order price.')}</small></label>
      {creating&&<label>{t('అడ్వాన్స్ (₹)','Advance received (₹)')}<input name="advance" type="number" inputMode="decimal" min="0" max="9999999.99" step=".01" required value={draft.advance} onChange={edit} aria-invalid={!!errors.advance}/></label>}
      <label>{t('ఇచ్చే తేదీ','Delivery date')}<input name="deliveryDate" type="date" min="1000-01-01" max="9999-12-31" required value={draft.deliveryDate} onChange={edit} aria-invalid={!!errors.deliveryDate}/></label>
    </div>
    <label className="notes-label">{t('గమనికలు','Notes')}<textarea name="notes" rows={3} maxLength={2000} value={draft.notes||''} onChange={edit}/></label>
  </>;
}
export function Transcript({ value }) {
  const t=useT();
  return value?<div className="paper transcript source"><h2>{t('మీరు ఇచ్చిన వివరాలు','Original input')}</h2><p className="pre-wrap">{value}</p>
    <small>{t('తెలుగు, English కలిపి చెప్పినప్పుడు కొన్ని వివరాలు తప్పవచ్చు. ప్రతి వివరాన్ని సరిచూడండి.','Mixed Telugu and English can miss or misfill fields. Check every value before confirming.')}</small></div>:null;
}
export function Record({ entry,start,discard }) {
  const t=useT(), date=useDate();
  const [input,setInput]=useState(()=>sessionStorage.getItem(storageKey('input'))||'');
  const [listening,setListening]=useState(false),[voiceError,setVoiceError]=useState('');
  const recognition=useRef(null);
  function startVoice(){
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech){setVoiceError(t('ఈ బ్రౌజర్‌లో మైక్ అందుబాటులో లేదు. కీబోర్డ్ మైక్ లేదా టైపింగ్ వాడండి.','Voice is unavailable in this browser. Use keyboard dictation or type.'));return;}
    const r=new Speech();recognition.current=r;r.lang='te-IN';r.continuous=true;r.interimResults=false;
    r.onresult=event=>{let text='';for(let i=event.resultIndex;i<event.results.length;i++)if(event.results[i].isFinal)text+=event.results[i][0].transcript+' ';if(text)setInput(previous=>{const next=(previous+' '+text).trimStart().slice(0,10000);sessionStorage.setItem(storageKey('input'),next);return next;});};
    r.onerror=()=>{setVoiceError(t('మైక్ పని చేయలేదు. అనుమతి, ఇంటర్నెట్ సరిచూసి మళ్లీ ప్రయత్నించండి.','Microphone failed. Check permission and connection, then retry.'));setListening(false);};
    r.onend=()=>{recognition.current=null;setListening(false);};
    try{setVoiceError('');r.start();setListening(true);}catch{setListening(false);setVoiceError(t('మైక్ ప్రారంభం కాలేదు.','Could not start the microphone.'));}
  }
  const sample=useRef(null); if(!sample.current) sample.current=sampleDraft();
  return <><p className="kicker">NEW ORDER</p><h1>{t('ఆర్డర్ తీసుకోండి','Take an order')}</h1>
    <p className="intro">{t('కీబోర్డ్ మైక్‌తో చెప్పండి లేదా టైప్ చేయండి.','Use your keyboard microphone or type the details.')}</p>
    {entry?<div className="paper"><p>{t('సేవ్ చేయని డ్రాఫ్ట్ ఉంది.','You have an unfinished draft.')}</p><button className="primary" onClick={()=>start(entry.draft)}>{t('డ్రాఫ్ట్ తెరవండి','Resume draft')}</button><button className="secondary danger" disabled={entry.pending} onClick={discard}>{t('డ్రాఫ్ట్ రద్దు చేయండి','Cancel draft')}</button>{entry.pending&&<p className="muted">{t('సేవ్ ఫలితం తెలియలేదు. ముందుగా అదే ఆర్డర్‌ను మళ్లీ సేవ్ చేయండి.','Save result is uncertain. Retry the same order first.')}</p>}</div>:<>
      <div className="paper transcript"><label className="dictation-label" htmlFor="transcript">{t('ఆర్డర్ వివరాలు','Order input')}</label>
        <button type="button" className="outline" onClick={()=>listening?recognition.current?.stop():startVoice()}>{listening?t('వినడం ఆపండి','Stop listening'):t('🎙️ మాట్లాడండి','🎙️ Start voice')}</button>
        {listening&&<p role="status">{t('వింటున్నాం… పూర్తయ్యాక ఆపండి.','Listening… stop when finished.')}</p>}
        {voiceError&&<p role="alert" className="notice error">{voiceError}</p>}
        <p id="voice-help">{t('ఈ బాక్స్‌లో కర్సర్ పెట్టి తెలుగు కీబోర్డ్ మైక్ నొక్కండి. Windowsలో Win + H ఉపయోగించండి. టైప్ లేదా పేస్ట్ చేయొచ్చు.','Tap this box and use the microphone on your Telugu keyboard. On Windows use Win + H. You can also type or paste.')}</p>
        <textarea id="transcript" rows={5} lang="te" maxLength={10000} value={input} aria-describedby="voice-help" onChange={e=>{setInput(e.target.value);sessionStorage.setItem(storageKey('input'),e.target.value);}}/>
        <small>{t('ఉదాహరణ','Example')}: పేరు లక్ష్మి, ఫోన్ నంబర్ 9876543210, ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300, మొత్తం 1200, ఇచ్చే తేదీ 22/11/2026.</small>
        <button className="primary" disabled={!input.trim()||listening} onClick={()=>start(transcriptDraft(input))}>{t('వివరాలు సరిచూడండి','Review details')}</button>
      </div>
      <button className="outline" onClick={()=>start(blankDraft())}>{t('చేతితో వివరాలు నింపండి','Enter manually')}</button>
      {input&&!listening&&<button className="secondary danger" onClick={discard}>{t('ఇన్‌పుట్ రద్దు చేయండి','Cancel input')}</button>}
      <details className="paper sample"><summary>{t('కల్పిత నమూనా','Fictional example')}</summary>
        <p>లక్ష్మి · 34 / 28 / 14 / 15″ · ₹300 · {date(sample.current.deliveryDate)}</p>
        <button className="secondary" onClick={()=>start({...sample.current,transcript:'కల్పిత నమూనా: లక్ష్మి. ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300.'})}>{t('నమూనాతో మొదలుపెట్టండి','Use sample')}</button>
      </details>
    </>}
  </>;
}
export function Review({ entry,update,save,busy,error,fields,back,discard }) {
  const t=useT(), [confirmed,setConfirmed]=useState(false);
  const {draft,pending}=entry;
  const edit=e=>{setConfirmed(false);update({...entry,draft:{...draft,[e.target.name]:e.target.value}});};
  return <><p className="kicker">REVIEW</p><h1>{t('ఆర్డర్ సరిచూడండి','Review the order')}</h1><p className="intro">{t('ఖాళీ వివరాలు నింపి, కొలతలు మరియు తేదీ సరిచూడండి.','Fill missing fields and check the measurements and date.')}</p>
    <Transcript value={draft.transcript}/>
    <form onSubmit={e=>{e.preventDefault();if(pending||confirmed)save();}}>
      <fieldset className="paper" disabled={busy||pending}><Fields draft={draft} edit={edit} creating errors={fields}/></fieldset>
      <label className="confirm"><input type="checkbox" checked={pending||confirmed} disabled={busy||pending} onChange={e=>setConfirmed(e.target.checked)}/>{t('వివరాలు సరిచూశాను','I have reviewed these details')}</label>
      {error&&<p role="alert" className="notice error">{error}</p>}
      <button className="primary" disabled={busy||(!pending&&!confirmed)}>{busy?t('సేవ్ చేస్తున్నాం…','Saving…'):pending?t('మళ్లీ సేవ్ చేయండి','Retry save'):t('నిర్ధారించి సేవ్ చేయండి','Confirm and save')}</button>
      <button type="button" className="secondary" disabled={busy} onClick={back}>{t('వెనుకకు','Back')}</button>
      <button type="button" className="secondary danger" disabled={busy||pending} onClick={discard}>{t('డ్రాఫ్ట్ రద్దు చేయండి','Cancel draft')}</button>
    </form>
  </>;
}

