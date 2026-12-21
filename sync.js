(function(){
'use strict';
const status=document.getElementById('sync-status'),notice=document.getElementById('sync-notice');
const metaKey='forge-sync-v2';
let meta={owner:null,revision:0,base:null},running=false,rerun=false,conflict=null,scheduled=0,installPrompt=null,localError=false;
try {const m=JSON.parse(localStorage.getItem(metaKey));if(m&&Number.isSafeInteger(m.revision)&&m.revision>=0&&(!m.base||validSnapshot(m.base)))meta=m;}catch{}
function show(label,detail='',kind=''){
  status.textContent=label;status.dataset.kind=kind;status.title=detail;
  notice.hidden=!detail;notice.textContent=detail;
  if(detail)notice.dataset.kind=kind;else delete notice.dataset.kind;
}
function storeLocal(){
  try{
    localStorage.setItem(key,JSON.stringify(db));localStorage.setItem(metaKey,JSON.stringify(meta));
    localError=false;
  }catch{
    localError=true;show('storage warning','device storage is unavailable. keep this app open until cloud sync succeeds, or export a backup.','warning');
  }
}
function pristine(x){
  return Object.values(x.days).every(d=>!d.sets.length&&!d.food.length&&!d.water&&!d.kg&&!d.finished&&!d.plan&&!d.moves)&&!x.custom.length&&same(x.week,initial().week)&&x.weight===initial().weight&&x.kcal===initial().kcal&&x.protein===initial().protein;
}
function updateView(){render();storeLocal()}
function cloudSaved(){show('cloud saved',localError?'device storage unavailable; data is saved to your account.':'','ok')}
function pause(local,remote,paths){
  conflict={local:copy(local),remote,paths};
  storeLocal();show('review changes','changes from another device need your review. both versions are preserved; tap sync status.','warning');
}
async function api(path,options={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('sign in to connect your account');
  const value=await res.json();
  if(!res.ok&&res.status!==409)throw Error(value.error||'cloud storage unavailable');
  return {value,status:res.status};
}
async function reconcile(remote){
  if(remote.data&&!validSnapshot(remote.data))throw Error('cloud backup could not be validated');
  if(meta.owner&&remote.owner!==meta.owner){
    // Keep the previous account's device journal separately; never send it to a new owner.
    try {localStorage.setItem('forge-recovery-'+meta.owner,JSON.stringify({data:db,meta}))}
    catch{throw Error('cannot preserve the previous account’s data; export a backup first')}
    db=remote.data?copy(remote.data):initial();meta={owner:remote.owner,revision:remote.revision,base:remote.data};updateView();
    return true;
  }
  if(!meta.owner){
    meta.owner=remote.owner;
    if(remote.data){
      if(pristine(db)||same(db,remote.data)){db=copy(remote.data);meta.revision=remote.revision;meta.base=copy(remote.data);updateView();return true}
      pause(db,remote,['existing local journal']);return false;
    }
  }
  if(remote.revision<meta.revision)throw Error('cloud version is older than the device; export before retrying');
  if(remote.revision!==meta.revision){
    if(!remote.data)throw Error('cloud record unavailable');
    if(same(db,remote.data)||same(db,meta.base)){
      db=copy(remote.data);meta={owner:remote.owner,revision:remote.revision,base:copy(remote.data)};updateView();return true;
    }
    if(!meta.base){pause(db,remote,['independent journals']);return false}
    const merged=mergeSnapshots(meta.base,db,remote.data);
    if(merged.conflicts.length){pause(db,remote,merged.conflicts);return false}
    db=merged.data;meta={owner:remote.owner,revision:remote.revision,base:copy(remote.data)};updateView();
  }
  storeLocal();return true;
}
async function sync(){
  if(conflict)return;
  if(running){rerun=true;return}
  running=true;
  try{
    if(!navigator.onLine){show('offline',localError?'device storage is unavailable. export a backup immediately.':'your changes are on this device. reconnect to back them up.','warning');return}
    if(!validSnapshot(db)){show('review journal','a journal entry is invalid. export a copy before editing.','warning');return}
    show('syncing…','','');
    const remote=(await api('/api/journal')).value;
    if(!await reconcile(remote))return;
    // Freeze the sent copy: edits made during the request remain queued.
    if(!same(db,meta.base)&&!(meta.revision===0&&pristine(db))){
      const snapshot=copy(db),rev=meta.revision;
      const response=await api('/api/journal',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({revision:rev,data:snapshot})});
      if(response.status===409){
        if(await reconcile(response.value))rerun=true;
        return;
      }
      meta={owner:response.value.owner,revision:response.value.revision,base:copy(response.value.data)};
      storeLocal();
      if(!same(db,meta.base)){rerun=true;show('changes pending','','warning');return}
    }
    cloudSaved();
  }catch(e){
    show(localError?'storage warning':'device saved',localError?'device and cloud storage are unavailable. export a backup immediately.':'cloud sync paused · '+e.message+'. changes remain on this device.','warning');
  }finally{running=false;if(rerun){rerun=false;queue(150)}}
}
function queue(delay=350){
  if(conflict){show('review changes','changes are preserved on this device, but cloud sync is paused until you review both versions.','warning');return}
  clearTimeout(scheduled);scheduled=setTimeout(sync,delay);
}
function exportData(data,filename){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function review(){
  if(!conflict){pop('<h2>your journal</h2><p class=gap>the cloud keeps every saved revision and your device keeps a local copy. offline changes sync when you reconnect.</p><div class="row wrap gap"><button onclick="box.close();forgeSync.now()">retry sync</button><button onclick="forgeSync.history()">version history</button><button onclick="backup()">export backup</button><button onclick="forgeSync.recovery()">device recovery</button></div>');return}
  pop('<h2>review sync conflict</h2><p class=gap>the device and cloud changed the same data. export both versions before deciding which to keep. previous cloud versions stay in history.</p><div class="row wrap gap"><button onclick="forgeSync.exportLocal()">export device</button><button onclick="forgeSync.exportRemote()">export cloud</button></div><div class="row wrap gap"><button class=primary onclick="forgeSync.keepLocal()">keep device version</button><button onclick="forgeSync.keepRemote()">use cloud version</button></div>');
}
function choose(local){
  if(!conflict)return;
  const remote=conflict.remote;
  if(!confirm(local?'Save this device’s journal as the next cloud version? The previous cloud version stays in history.':'Replace this device’s journal with the saved cloud version? A recovery copy will be kept on this device.'))return;
  try{localStorage.setItem('forge-conflict-'+Date.now(),JSON.stringify({device:db,cloud:remote.data,revision:remote.revision}))}
  catch{exportData(db,'forge-conflict-device-'+today()+'.json');alert('device storage is full. a backup was downloaded; review it before continuing.');return}
  if(!local)db=copy(remote.data);
  meta={owner:remote.owner,revision:remote.revision,base:copy(remote.data)};conflict=null;
  box.close();updateView();queue(0);
}
async function history(){
  try{
    const data=(await api('/api/history')).value;
    const rows=data.versions.map(v=>'<div class="spread item"><div><b>version '+Number(v.revision)+'</b><p>'+new Date(v.saved_at).toLocaleString()+'</p></div><button onclick="forgeSync.downloadVersion('+Number(v.revision)+')">download</button></div>').join('');
    pop('<h2>cloud versions</h2><p class=gap>download a snapshot and import it to restore it as a new version. the most recent 50 saved versions are listed.</p>'+(rows||'<p class=gap>no versions saved yet.</p>')+'<button class=gap onclick="forgeSync.importFile()">import backup</button>');
  }catch(e){pop('<h2>version history</h2><p class=gap>cloud storage is unavailable. reconnect and retry.</p>')}
}
function recovery(){
  try{
    const keys=Object.keys(localStorage).filter(k=>/^forge-(restore|conflict|recovery|invalid-recovery)-[a-zA-Z0-9_.:-]+$/.test(k));
    pop('<h2>device recovery</h2><p class=gap>download recovery copies made before conflicting edits, account changes or backup restores. keep these files private.</p>'+keys.map((k,i)=>'<div class="spread item"><span>recovery copy '+(i+1)+'</span><button onclick="forgeSync.downloadRecovery('+i+')">download</button></div>').join('')+(keys.length?'':'<p class=gap>no recovery copies on this device.</p>'));
  }catch{alert('device storage is unavailable.')}
}
function downloadRecovery(i){
  try{
    const keys=Object.keys(localStorage).filter(k=>/^forge-(restore|conflict|recovery|invalid-recovery)-[a-zA-Z0-9_.:-]+$/.test(k));
    const raw=localStorage.getItem(keys[i]),value=JSON.parse(raw);
    if(validSnapshot(value))exportData(value,'forge-recovery-'+i+'.json');
    else if(validSnapshot(value.data))exportData(value.data,'forge-recovery-'+i+'.json');
    else if(validSnapshot(value.device)){exportData(value.device,'forge-recovery-device-'+i+'.json');if(value.cloud)exportData(value.cloud,'forge-recovery-cloud-'+i+'.json')}
    else exportData(value,'forge-recovery-raw-'+i+'.json');
  }catch{alert('recovery copy could not be read.')}
}
async function downloadVersion(revision){
  try{const v=(await api('/api/history/'+revision)).value;if(!validSnapshot(v.data))throw Error();exportData(v.data,'forge-cloud-v'+revision+'.json')}catch{alert('could not download this version. try again when online.')}
}
function importFile(){
  const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.onchange=async()=>{
    try{
      const f=i.files?.[0];if(!f)return;if(f.size>2_000_000)throw Error('file too large');
      const d=JSON.parse(await f.text());if(!validSnapshot(d))throw Error('not a valid forge backup');
      if(!confirm('Restore this backup as your current journal? Your existing device journal will be saved as a recovery copy.'))return;
      localStorage.setItem('forge-restore-'+Date.now(),JSON.stringify(db));db=copy(d);box.close();save();queue(0);
    }catch(e){alert('backup could not be restored: '+e.message)}
  };i.click();
}
function install(){
  if(installPrompt){const p=installPrompt;installPrompt=null;p.prompt();return}
  pop('<h2>install forge</h2><p class=gap><b>iphone</b> · open forge in safari, tap share, add to home screen, and enable open as web app.</p><p class=gap><b>windows</b> · open forge in microsoft edge, choose menu → apps → install this site as an app. pin it to your taskbar.</p><p class=gap>sign in to the same account on both devices to sync your journal. after the first online launch, the app can open offline.</p>');
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
addEventListener('online',()=>queue(0));
addEventListener('offline',()=>show('offline','your changes stay on this device until you reconnect.','warning'));
addEventListener('focus',()=>queue(0));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)queue(0);else storeLocal()});
window.forgeSync={save(){storeLocal();queue()},now(){queue(0)},review,history,downloadVersion,recovery,downloadRecovery,importFile,install,exportLocal(){exportData(db,'forge-device-'+today()+'.json')},exportRemote(){if(conflict)exportData(conflict.remote.data,'forge-cloud-'+today()+'.json')},keepLocal(){choose(true)},keepRemote(){choose(false)}};
status.addEventListener('click',review);
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
queue(0);setInterval(()=>{if(!document.hidden&&navigator.onLine)queue(0)},30000);
})();
