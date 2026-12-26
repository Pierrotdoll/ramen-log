/* Storage for the web version: the same small interface the page uses inside Claude, kept in this browser's IndexedDB. Nothing is sent anywhere. */
{
const open=new Promise((ok,no)=>{const q=indexedDB.open('ramen-log',1);q.onupgradeneeded=()=>{q.result.createObjectStore('docs');q.result.createObjectStore('photos')};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const run=async(store,mode,f)=>{const d=await open;return new Promise((ok,no)=>{const t=d.transaction(store,mode),r=f(t.objectStore(store));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error?.name==='QuotaExceededError'?{code:'quota_exceeded'}:t.error)})};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const urls=new Map,cols=new Map;
function collection(path){
  if(cols.has(path))return cols.get(path);
  const m=new Map,subs=new Set,one=new Map;
  const ready=run('docs','readonly',o=>o.get(path)).then(v=>{for(const[k,d]of Object.entries(v||{}))m.set(k,d)});
  const snap=id=>({id,exists:m.has(id),data:()=>m.get(id),metadata:{fromCache:false}});
  const tell=()=>{for(const f of subs)f({docs:[...m.keys()].map(snap),empty:!m.size,size:m.size,metadata:{fromCache:false}});for(const[f,id]of one)f(snap(id))};
  let queue=ready;
  const change=f=>{const p=queue.then(async()=>{const old=new Map(m);f();try{await run('docs','readwrite',o=>o.put(Object.fromEntries(m),path))}catch(e){m.clear();for(const[k,v]of old)m.set(k,v);throw e}tell()});queue=p.catch(()=>{});return p};
  const c={doc:(id=newId())=>({id,set:d=>change(()=>m.set(id,JSON.parse(JSON.stringify(d)))),delete:()=>change(()=>m.delete(id)),onSnapshot:(f,e)=>{ready.then(()=>{one.set(f,id);f(snap(id))}).catch(x=>e?.(x));return()=>one.delete(f)}}),
    onSnapshot:(f,e)=>{ready.then(()=>{subs.add(f);tell()}).catch(x=>e?.(x));return()=>subs.delete(f)},
    putAll:o=>change(()=>{for(const[k,v]of Object.entries(o))m.set(k,v)}),all:()=>ready.then(()=>Object.fromEntries(m))};
  cols.set(path,c);return c;
}
const U='data/users/me',LISTS={log:U,want:U+'/lists/want',pref:U+'/lists/pref',info:U+'/lists/info',area:U+'/lists/area',own:U+'/lists/own'};
const assets={upload:async b=>{const id=newId();await run('photos','readwrite',o=>o.put(b,id));urls.set(id,URL.createObjectURL(b));return{id}},delete:async id=>{await run('photos','readwrite',o=>o.delete(id));URL.revokeObjectURL(urls.get(id));urls.delete(id)}};
const photos=()=>open.then(d=>new Promise((ok,no)=>{const l=[],q=d.transaction('photos').objectStore('photos').openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return ok(l);l.push([c.key,c.value]);c.continue()};q.onerror=()=>no(q.error)}));
const start=photos().then(l=>{for(const[k,b]of l)urls.set(k,URL.createObjectURL(b))});
const b64=b=>new Promise((ok,no)=>{const r=new FileReader;r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(b)});
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
navigator.storage?.persist?.().catch(()=>{});
window.ramenLocal={
  use:async n=>{await start;return{db:{collection},user:{id:async()=>'me'},assets}[n]||null},
  pic:id=>urls.get(id)||'',
  all:k=>collection(LISTS[k]).all(),
  dump:async()=>{const o={app:'ramen-log',photos:{}};for(const k in LISTS)o[k]=await collection(LISTS[k]).all();for(const[k,b]of await photos())o.photos[k]=await b64(b);return o},
  load:async d=>{
    let n=0;
    for(const[k,v]of Object.entries(isObj(d.photos)?d.photos:{})){const m=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(v);if(!m)continue;const b=new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]});await run('photos','readwrite',o=>o.put(b,k));urls.set(k,URL.createObjectURL(b))}
    for(const k in LISTS){const o=Object.fromEntries(Object.entries(isObj(d[k])?d[k]:{}).filter(([i,v])=>/^[\w-]{1,80}$/.test(i)&&isObj(v)));if(Object.keys(o).length){await collection(LISTS[k]).putAll(o);n+=Object.keys(o).length}}
    return n;
  }
};
}
