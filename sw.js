const CACHE='forge-shell-v4';
const assets=['/','/sync.js','/avatar.js','/physique.json','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  for(const url of assets){
    const res=await fetch(url,{cache:'reload',credentials:'same-origin'});
    if(!res.ok||res.redirected||res.headers.get('x-forge-app')!=='2')throw Error('app shell unavailable');
    await cache.put(url,res);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('forge-shell-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const u=new URL(event.request.url);
  if(u.origin!==location.origin||event.request.method!=='GET'||u.pathname.startsWith('/api/')||(!assets.includes(u.pathname)&&event.request.mode!=='navigate'))return;
  if(event.request.mode==='navigate'&&u.pathname!=='/'&&u.pathname!=='/index.html')return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    try{
      const res=await fetch(event.request);
      if(res.ok&&!res.redirected&&res.headers.get('x-forge-app')==='2')await cache.put(u.pathname==='/index.html'?'/':u.pathname,res.clone());
      return res;
    }catch{return await cache.match(u.pathname==='/index.html'?'/':u.pathname)||new Response('forge is offline; reconnect to finish setup.',{status:503})}
  })());
});
