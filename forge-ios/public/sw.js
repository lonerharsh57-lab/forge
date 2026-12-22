const KEY="forge-ios-shell-1";
const ASSETS=["/","/index.html","/style.css","/font.css","/assets.js","/engine.js","/anatomy.js","/web-storage.js","/app.js","/manifest.webmanifest","/icon-180.png","/icon-192.png","/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil((async()=>{
 const cache=await caches.open(KEY);
 for(const path of ASSETS){
  const response=await fetch(path,{cache:"reload"});
  if(!response.ok||response.redirected)throw Error("Could not cache "+path);
  await cache.put(path,response);
 }
 // Activate when the previous app windows close; avoid mixing shell versions.
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith("forge-ios-shell-")&&key!==KEY)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=="GET"||url.origin!==location.origin)return;
 const path=e.request.mode==="navigate"?"/":url.pathname;
 if(!ASSETS.includes(path))return;
 // A versioned app shell uses one consistent set of JS and CSS, including offline.
 e.respondWith((async()=>{const cache=await caches.open(KEY);const result=await cache.match(path);return result||fetch(e.request)})());
});
