import React, { useState } from 'react';
import { login, api, jsonWrite } from './api';
import { useT } from './language';
export function SignIn({ onLogin, expired=false }) {
  const t=useT(), [busy,setBusy]=useState(false), [error,setError]=useState('');
  async function submit(e) {
    e.preventDefault(); if(busy)return; setBusy(true);setError('');
    const data=new FormData(e.currentTarget);
    try {onLogin(await login(data.get('email'),data.get('password')));}
    catch(f){setError(f.status===429?t('కొద్దిసేపటి తర్వాత ప్రయత్నించండి.','Too many attempts. Try again in a few minutes.'):f.status===401?t('ఈమెయిల్ లేదా పాస్‌వర్డ్ సరిచూడండి.','Check your email and password.'):t('కనెక్ట్ కాలేదు. మళ్లీ ప్రయత్నించండి.','Could not connect. Please retry.'));}
    finally{setBusy(false);}
  }
  return <section className="auth-card paper"><h1>{expired?t('మళ్లీ సైన్ ఇన్ చేయండి','Sign in again'):t('స్వాగతం','Welcome back')}</h1>
    <p className="intro">{expired?t('సెషన్ ముగిసింది. మీ మార్పులు ఈ పేజీలోనే ఉన్నాయి.','Your session expired. Unsaved work is still on this page.'):t('మీ షాప్ ఖాతాతో సైన్ ఇన్ చేయండి.','Sign in with your shop account.')}</p>
    <form onSubmit={submit}><fieldset disabled={busy} className="fields customer-field">
      <label>{t('ఈమెయిల్','Email')}<input name="email" type="email" autoComplete="username" maxLength={254} required/></label>
      <label>{t('పాస్‌వర్డ్','Password')}<input name="password" type="password" autoComplete="current-password" maxLength={128} required/></label>
    </fieldset>
    {error&&<p role="alert" className="notice error">{error}</p>}
    <button className="primary" disabled={busy}>{busy?t('సైన్ ఇన్ చేస్తున్నాం…','Signing in…'):t('సైన్ ఇన్','Sign in')}</button></form>
    <p className="muted">{t('ఖాతా కోసం మీ పైలట్ నిర్వాహకుడిని సంప్రదించండి.','For account access, contact your pilot administrator.')}</p>
  </section>;
}
export function Settings({ session,onSession,onLogout,first=false }) {
  const t=useT(), [name,setName]=useState(session.shop.name),[language,setLanguage]=useState(session.shop.language);
  const [version,setVersion]=useState(session.shop.version),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
  async function save(e) {
    e.preventDefault(); if(busy)return;setBusy(true);setError('');setSaved(false);
    try {const shop=await api('/shop',jsonWrite('PUT',{name,language,version}));setVersion(shop.version);onSession({...session,shop});setSaved(true);}
    catch(f){setError(f.status===409?t('షాప్ వివరాలు మారాయి. తాజా వివరాలు తెరవండి.','Settings changed elsewhere. Reload the latest settings.'):t('సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి.','Could not save. Please retry.'));}
    finally{setBusy(false);}
  }
  return <><p className="kicker">{first?'SHOP SETUP':'SETTINGS'}</p><h1>{first?t('మీ షాప్ వివరాలు','Set up your shop'):t('సెట్టింగ్స్','Settings')}</h1>
    <p className="intro">{session.email}</p><form onSubmit={save}><fieldset className="paper fields customer-field" disabled={busy}>
      <label>{t('షాప్ పేరు','Shop name')}<input name="shopName" value={name} onChange={e=>setName(e.target.value)} maxLength={100} required/></label>
      <label>{t('భాష','Language')}<select name="language" value={language} onChange={e=>setLanguage(e.target.value)}><option value="te">తెలుగు</option><option value="en">English</option></select></label>
    </fieldset>{error&&<p className="notice error" role="alert">{error}</p>}{saved&&<p role="status" className="notice success">{t('సేవ్ అయింది.','Settings saved.')}</p>}
    <button className="primary" disabled={busy}>{busy?t('సేవ్ చేస్తున్నాం…','Saving…'):t('సేవ్ చేయండి','Save settings')}</button></form>
    {error&&<button className="outline" disabled={busy} onClick={async()=>{try{const shop=await api('/shop');setName(shop.name);setLanguage(shop.language);setVersion(shop.version);setError('');}catch{setError(t('కనెక్ట్ కాలేదు.','Could not connect.'));}}}>{t('తాజా వివరాలు తెరవండి','Reload settings')}</button>}
    <button className="secondary" disabled={busy} onClick={onLogout}>{t('సైన్ అవుట్','Sign out')}</button>
    <p className="muted">{t('సైన్ అవుట్ చేస్తే ఈ పరికరంలోని సేవ్ చేయని డ్రాఫ్ట్‌లు తొలగుతాయి.','Signing out removes unsaved drafts on this device.')}</p>
  </>;
}

