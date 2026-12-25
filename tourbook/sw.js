const CACHE='nyc-tourbook-b12756e229353d';
const shell=["index.html","app.css","app.js","core.js","detail.js","app.webmanifest","head.woff2","icon.png","touch.png","door.svg","OFL.txt","houses.js"].map(f=>new URL(f,self.registration.scope).href);
self.addEventListener('install',e=>e.waitUntil((async()=>{
const cache=await caches.open(CACHE);await cache.addAll(shell.map(f=>new Request(f,{cache:'reload'})));await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
for(const k of await caches.keys())if(k.startsWith('nyc-tourbook-')&&k!==CACHE)await caches.delete(k);
await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
if(e.request.method!=='GET')return;
const url=new URL(e.request.url);url.hash='';url.search='';
if(url.href===self.registration.scope)url.pathname+='index.html';
if(shell.includes(url.href))e.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.href))||fetch(e.request)))
});