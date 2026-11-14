export function createVaultStorage(secure,uuid){
  const queue=new Map();
  return function vault(prefix){
    const key=k=>prefix+'.'+k;
    async function get(k){
      await queue.get(key(k));
      const manifest=JSON.parse(await secure.getItemAsync(key(k))||'null');if(!manifest)return null;
      let value='';for(let i=0;i<manifest.n;i++){const part=await secure.getItemAsync(key(k)+'.'+manifest.id+'.'+i);if(part==null)throw Error('Saved work could not be read');value+=part;}
      return JSON.parse(value);
    }
    function set(k,value){const name=key(k);const task=(queue.get(name)||Promise.resolve()).catch(()=>{}).then(async()=>{
      const old=JSON.parse(await secure.getItemAsync(name)||'null');
      if(value==null){await secure.deleteItemAsync(name);}else{
        // Unicode code points keep Telugu and emoji intact across secure-store chunks.
        const chars=Array.from(JSON.stringify(value)),id=uuid(),n=Math.ceil(chars.length/400);
        for(let i=0;i<n;i++)await secure.setItemAsync(name+'.'+id+'.'+i,chars.slice(i*400,(i+1)*400).join(''));
        await secure.setItemAsync(name,JSON.stringify({id,n}));
      }
      if(old)for(let i=0;i<old.n;i++)await secure.deleteItemAsync(name+'.'+old.id+'.'+i).catch(()=>{});
    });queue.set(name,task);task.finally(()=>{if(queue.get(name)===task)queue.delete(name);}).catch(()=>{});return task;}
    return {get,set};
  };
}
