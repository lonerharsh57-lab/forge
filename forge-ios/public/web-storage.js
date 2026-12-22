"use strict";
// Synchronous active snapshot plus transactional IndexedDB version history.
// Every journal is validated by the same engine used by the desktop app.
// No user data leaves this origin over the network.
(() => {
 const KEY="forge-pwa-current-v4", DB="forge-pwa-v4", MAX=1800000;
 let opened=null,current=null,raw=null,status="Opening journal",pending=Promise.resolve(),readyError=null;
 const ok=value=>({ok:true,value});
 const fail=e=>({ok:false,error:e?.message||String(e)});
 const safe=fn=>(...args)=>{try{return ok(fn(...args))}catch(e){return fail(e)}};
 const asyncSafe=fn=>async(...args)=>{try{return ok(await fn(...args))}catch(e){return fail(e)}};
 function changeStatus(s){status=s;const n=document.getElementById("storage-state");if(n)n.textContent=s}
 function validate(value){
   if(!validSnapshot(value))throw Error("Invalid journal");
   const json=JSON.stringify(value);
   if(json.length>MAX)throw Error("Journal is too large for browser storage. Export a backup to Files.");
   return json;
 }
 function parse(text){
  if(!text)return null;
  const v=JSON.parse(text);
  if(!Number.isSafeInteger(v.id)||v.id<=0||typeof v.date!=="string")throw Error("Damaged local record");
  const value=migrate(v.data);
  validate(value);
  return {id:v.id,date:v.date,data:value};
 }
 function openDB(){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore("versions",{keyPath:"id"});db.createObjectStore("photos");};
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db)};
  req.onerror=()=>reject(req.error||Error("Version history unavailable"));
  req.onblocked=()=>reject(Error("Close other Forge tabs and retry"));
 })}
 function access(store,mode,work){return new Promise((resolve,reject)=>{
  if(!opened){reject(Error("Browser database unavailable"));return}
  const tx=opened.transaction(store,mode);let request,result;
  tx.oncomplete=()=>resolve(result);
  tx.onerror=()=>reject(tx.error||Error("Database transaction failed"));
  tx.onabort=()=>reject(tx.error||Error("Database transaction aborted"));
  try{request=work(tx.objectStore(store));if(request)request.onsuccess=()=>{result=request.result}}catch(e){tx.abort();reject(e)}
 })}
 async function backup(v){
  await access("versions","readwrite",store=>store.put(v));
  const keys=await access("versions","readonly",store=>store.getAllKeys());
  if(keys.length>80)await access("versions","readwrite",store=>{keys.sort((a,b)=>b-a).slice(80).forEach(k=>store.delete(k))});
 }
 function enqueue(v){
  pending=pending.catch(()=>{}).then(async()=>{await backup(v);changeStatus("Saved on this iPhone · version backup ready")}).catch(()=>changeStatus("Saved locally · version backup unavailable. Export a copy."));
 }
 async function initialize(){
  let localError;
  try{raw=localStorage.getItem(KEY);current=parse(raw)}
  catch(e){localError=e}
  try{opened=await openDB();const records=await access("versions","readonly",s=>s.getAll());
   const last=records.sort((a,b)=>b.id-a.id).find(v=>{try{return !!parse(JSON.stringify(v))}catch{return false}});
   if(!current&&last&&localError){readyError="Active journal damaged. Use Saved versions to recover.";changeStatus(readyError);return}
   if(last&&(!current||last.id>current.id)){current=parse(JSON.stringify(last));const text=JSON.stringify(current);localStorage.setItem(KEY,text);raw=text}
   if(current)enqueue(current);else changeStatus("Ready · journal stored on this device");
  }catch(e){changeStatus("Version backups unavailable · export to Files regularly")}
  if(localError&&!current)readyError=localError.message;
  if(!current&&!readyError){
   // Also accept a compatible legacy same-origin journal if present.
   try{const legacy=localStorage.getItem("forge-v1");if(legacy){const data=migrate(JSON.parse(legacy));validate(data);save(data)}}
   catch(e){readyError="Previous journal could not be migrated. Its original copy is unchanged."}
  }
  try{if(navigator.storage?.persist&&!await navigator.storage.persisted())await navigator.storage.persist()}catch{}
 }
 function save(data){
  if(readyError)throw Error(readyError);
  const json=validate(data);
  const stored=localStorage.getItem(KEY);
  if(stored!==raw)throw Error("Another Forge window changed the journal. Export these edits, then reload before importing.");
  if(current&&JSON.stringify(current.data)===json)return current.id;
  const v={id:Math.max(Date.now()*1000+Math.floor(Math.random()*1000),(current?.id||0)+1),date:new Date().toISOString(),data:JSON.parse(json)};
  const text=JSON.stringify(v);
  localStorage.setItem(KEY,text); // A successful return means the active journal was written.
  raw=text;current=v;changeStatus("Saved locally · preparing version backup");enqueue(v);return v.id;
 }
 async function history(){
  await pending;
  const rows=opened?await access("versions","readonly",s=>s.getAll()):[];
  if(current&&!rows.some(x=>x.id===current.id))rows.push(current);
  return rows.sort((a,b)=>b.id-a.id).map(({id,date})=>({id,date}));
 }
 async function restore(id){
  if(!confirm("Restore this saved version? The current journal remains in version history."))return null;
  await pending;
  const v=current?.id===id?current:await access("versions","readonly",s=>s.get(id));
  if(!v)throw Error("Version unavailable");
  const data=parse(JSON.stringify(v)).data;
  if(localStorage.getItem(KEY)!==raw)throw Error("Another window modified the journal. Reload first.");
  if(readyError){readyError=null;current=null}
  save(data);return data;
 }
 async function shareFile(text,name,type){
  const file=new File([text],name,{type});
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file],title:name});return true}
   catch(e){if(e.name==="AbortError")return false}
  }
  const link=document.createElement("a");link.download=name;link.href=URL.createObjectURL(file);document.body.append(link);link.click();setTimeout(()=>{URL.revokeObjectURL(link.href);link.remove()},15000);return true;
 }
 const stamp=()=>new Date().toISOString().slice(0,10);
 async function photo(key,value){
  if(key==="list")return await access("photos","readonly",s=>s.getAllKeys());
  if(!validDate(key))throw Error("Invalid photo date");
  if(value==="delete"){await access("photos","readwrite",s=>s.delete(key));return true}
  if(value){if(typeof value!=="string"||!value.startsWith("data:image/jpeg;base64,")||value.length>4000000)throw Error("Invalid photo");await access("photos","readwrite",s=>s.add(value,key));return true}
  return await access("photos","readonly",s=>s.get(key));
 }
 window.addEventListener("storage",e=>{if(e.key===KEY&&e.newValue!==raw)changeStatus("Another Forge window saved. Reload before editing.")});
 window.forgeDesktop={
   ready:initialize(),load:safe(()=>{if(readyError)throw Error(readyError);return current?.data||null}),
   save:safe(save),history:asyncSafe(history),restore:asyncSafe(restore),photo:asyncSafe(photo),
   export:asyncSafe(data=>shareFile(JSON.stringify(data,null,2),"forge-"+stamp()+".json","application/json")),
   csv:asyncSafe(text=>shareFile(text,"forge-"+stamp()+".csv","text/csv")),
   status:()=>status
 };
 if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
})();
