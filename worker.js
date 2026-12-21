const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers});
const MAX_BODY=2_000_000;
const latest=(db,owner)=>db.prepare('SELECT revision, snapshot, saved_at FROM forge_snapshots WHERE owner = ? ORDER BY revision DESC LIMIT 1').bind(owner).first();
function result(row,owner){return {owner,revision:row?.revision||0,data:row?JSON.parse(row.snapshot):null,savedAt:row?.saved_at||null}}
async function api(request,env,url){
  const owner=request.headers.get('oai-authenticated-user-id');
  if(!owner)return json({error:'sign in to access your journal'},401);
  if(!env.DB)return json({error:'storage temporarily unavailable'},503);
  const db=env.DB;
  if(url.pathname==='/api/journal'&&request.method==='GET')return json(result(await latest(db,owner),owner));
  if(url.pathname==='/api/history'&&request.method==='GET'){
    const rows=await db.prepare('SELECT revision, saved_at FROM forge_snapshots WHERE owner = ? ORDER BY revision DESC LIMIT 50').bind(owner).all();
    return json({versions:rows.results});
  }
  const version=url.pathname.match(/^\/api\/history\/(\d+)$/);
  if(version&&request.method==='GET'){
    const row=await db.prepare('SELECT revision, snapshot, saved_at FROM forge_snapshots WHERE owner = ? AND revision = ?').bind(owner,Number(version[1])).first();
    return row?json(result(row,owner)):json({error:'version not found'},404);
  }
  if(url.pathname!=='/api/journal'||request.method!=='PUT')return json({error:'not found'},404);
  if(request.headers.get('origin')!==url.origin)return json({error:'invalid origin'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'invalid content type'},415);
  if(Number(request.headers.get('content-length'))>MAX_BODY)return json({error:'journal too large; export your backup'},413);
  const reader=request.body?.getReader();if(!reader)return json({error:'missing journal'},400);
  const bytes=[];let length=0;while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>MAX_BODY){await reader.cancel();return json({error:'journal too large; export your backup'},413)}bytes.push(value)}
  const raw=new Uint8Array(length);let offset=0;for(const chunk of bytes){raw.set(chunk,offset);offset+=chunk.length}
  let body;try{body=JSON.parse(new TextDecoder().decode(raw))}catch{return json({error:'invalid json'},400)}
  if(!Number.isSafeInteger(body?.revision)||body.revision<0||!validSnapshot(body.data))return json({error:'invalid journal'},400);
  const current=await latest(db,owner);
  if(current&&same(JSON.parse(current.snapshot),body.data))return json(result(current,owner));
  if((current?.revision||0)!==body.revision)return json({...result(current,owner),error:'revision conflict'},409);
  const next=body.revision+1,stamp=new Date().toISOString();
  // Unique owner/revision serializes simultaneous writes. Never delete prior snapshots.
  const inserted=await db.prepare('INSERT INTO forge_snapshots (owner, revision, snapshot, saved_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner, revision) DO NOTHING').bind(owner,next,JSON.stringify(body.data),stamp).run();
  if(inserted.meta?.changes!==1)return json({...result(await latest(db,owner),owner),error:'revision conflict'},409);
  return json({owner,revision:next,data:body.data,savedAt:stamp});
}
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/')){
    try{return await api(request,env,url)}catch(e){console.error('journal storage request failed',e?.name);return json({error:'storage temporarily unavailable; your device copy is untouched'},503)}
  }
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('method not allowed',{status:405});
  const path=url.pathname==='/'?'/index.html':url.pathname;
  const asset=ASSETS[path];
  if(!asset)return new Response('not found',{status:404});
  return new Response(request.method==='HEAD'?null:asset.base64?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):asset.body,{headers:{'content-type':asset.type,'cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer','permissions-policy':'camera=(), microphone=(), geolocation=()','x-forge-app':'2'}});
}};
