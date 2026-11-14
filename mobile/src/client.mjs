// Transport is injected so the native client can be tested against the real API.
export function createClient({base, fetcher, storage, onAccess=()=>{}}) {
  base=base.replace(/\/$/,'');
  let csrf=null, cookie='', loaded=false;
  async function load(){if(!loaded){cookie=await storage.get('session')||'';loaded=true;}}
  async function raw(path,options={}) {
    await load();
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try {
      const response=await fetcher(base+path,{...options,credentials:'omit',redirect:'error',signal:controller.signal,
        headers:{Accept:'application/json',...options.headers,...(cookie?{Cookie:cookie}:{})}});
      const set=response.headers.get('set-cookie');
      if(set){const match=set.match(/(?:^|,\s*)JSESSIONID=([^;,]*)/i);if(match){cookie=match[1]?'JSESSIONID='+match[1]:'';await storage.set('session',cookie);}}
      return response;
    } finally {clearTimeout(timer);}
  }
  async function token(){const r=await raw('/auth/csrf');if(!r.ok)throw Error('Connection failed');csrf=await r.json();}
  async function request(path,body,method='GET',retry=true){
    if(method!=='GET'&&!csrf)await token();
    const form=path==='/auth/login';
    const r=await raw(path,{method,headers:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json',...(method!=='GET'?{[csrf.headerName]:csrf.token}:{})},
      body:body===undefined?undefined:form?new URLSearchParams(body).toString():JSON.stringify(body)});
    if(!r.ok){const data=await r.json().catch(()=>({}));
      if(data.code==='CSRF_EXPIRED'&&retry){await token();return request(path,body,method,false);}
      const error=Object.assign(Error(data.message||data.code||'Request failed'),{status:r.status,code:data.code,fields:data.fields||{}});
      if(r.status===401&&path!=='/auth/login')onAccess('expired');
      if(data.code==='SHOP_SUSPENDED')onAccess('suspended');
      throw error;
    }
    return r.status===204?null:r.json();
  }
  return {request, async login(email,password){await token();await request('/auth/login',{email,password},'POST');csrf=null;await token();return request('/auth/me');},
    async logout(){await request('/auth/logout',undefined,'POST');cookie='';csrf=null;await storage.set('session','');},
    async forget(){cookie='';csrf=null;loaded=true;await storage.set('session','');}};
}
