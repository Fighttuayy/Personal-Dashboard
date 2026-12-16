// Cache only this public offline notice. Private pages, APIs and files stay network-only.
const OFFLINE_CACHE='fortor-offline-v1';
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(OFFLINE_CACHE).then(cache=>cache.add(new Request('/offline.html',{credentials:'omit',cache:'reload'}))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('fortor-offline-')&&key!==OFFLINE_CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||request.mode!=='navigate'||url.origin!==self.location.origin||!['/','/login','/join','/receive'].includes(url.pathname))return;
 event.respondWith(fetch(request).catch(async()=>{
  const offline=await caches.match('/offline.html',{cacheName:OFFLINE_CACHE});
  return offline||new Response('You are offline. Reconnect to open your private workspace.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}});
 }));
});
