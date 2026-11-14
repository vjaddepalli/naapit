export class ApiClient {
  constructor(base=process.env.NAAPIT_BASE_URL||'http://127.0.0.1:8080/api') { this.base=base.replace(/\/$/,'');this.cookies=new Map();this.csrf=null; }
  async raw(path,options={},withCsrf=true) {
    const method=options.method||'GET';
    const response=await fetch(this.base+path,{...options,redirect:'manual',headers:{
      ...options.headers,Cookie:[...this.cookies].map(([k,v])=>k+'='+v).join('; '),
      ...(withCsrf&&method!=='GET'&&this.csrf?{[this.csrf.headerName]:this.csrf.token}:{})
    }});
    for(const item of response.headers.getSetCookie()) {
      const [pair]=item.split(';');const at=pair.indexOf('=');this.cookies.set(pair.slice(0,at),pair.slice(at+1));
    }
    return response;
  }
  async token(){const r=await this.raw('/auth/csrf');if(!r.ok)throw Error('CSRF endpoint failed: '+r.status);this.csrf=await r.json();}
  async signIn(email,password){
    if(!email||!password)throw Error('Set test account email/password environment variables.');
    await this.token();
    const r=await this.raw('/auth/login',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email,password}).toString()});
    if(r.status!==204)throw Error('Sign-in failed: '+r.status);
    await this.token();return this.json('/auth/me');
  }
  async json(path,body,method='GET',expected=200){
    const r=await this.raw(path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    if(r.status!==expected)throw Error(method+' '+path+': expected '+expected+', got '+r.status+' '+await r.text());
    return r.status===204?null:r.json();
  }
}
export const editBody=o=>Object.fromEntries(['version','customer','phone','bust','waist','shoulder','length','notes','quotedPrice','deliveryDate'].map(k=>[k,o[k]]));
export async function signedInClient(){
  const endpoint=process.env.NAAPIT_TEST_URL;
  const client=new ApiClient(endpoint?endpoint.replace(/\/orders$/,''):undefined);
  await client.signIn(process.env.NAAPIT_TEST_EMAIL,process.env.NAAPIT_TEST_PASSWORD);
  return client;
}

