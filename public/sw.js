/* Bingazo: la app, siempre la última si hay conexión; las voces se guardan una vez y ya no gastan datos */
const APP='bingazo-v23',VOZ='bingazo-voces',SUF='-2.mp3';
const CORE=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-180.png'],EXTRA=['./fonts/inter.woff2','./lib/qrcode.js','./lib/jspdf.umd.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(APP).then(c=>c.addAll(CORE).then(()=>Promise.all(EXTRA.map(u=>c.add(u).catch(()=>{}))))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!==APP&&k!==VOZ)await caches.delete(k);
  const v=await caches.open(VOZ);for(const r of await v.keys())if(!r.url.endsWith(SUF))await v.delete(r);
  await self.clients.claim();
})())});
async function voz(e,url){
  const c=await caches.open(VOZ),rg=e.request.headers.get('range'),m=await c.match(url);
  if(!m){
    const res=await fetch(rg?e.request:url);
    if(!rg&&res.status===200)e.waitUntil(c.put(url,res.clone()));
    return res;
  }
  if(!rg)return m;
  /* Safari pide el audio por trozos y exige respuestas 206 */
  const b=await m.arrayBuffer(),x=/bytes=(\d+)-(\d*)/.exec(rg)||[0,0,''],a=+x[1],z=x[2]?Math.min(+x[2],b.byteLength-1):b.byteLength-1;
  return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Range':`bytes ${a}-${z}/${b.byteLength}`,'Content-Length':String(z-a+1)}});
}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin===location.origin){
    if(/\/(api|ws)\//.test(u.pathname))return;
    if(u.pathname.includes('/audio/')){e.respondWith(voz(e,u.origin+u.pathname));return}
    e.respondWith(fetch(r).then(res=>{if(res.status===200){const cp=res.clone();e.waitUntil(caches.open(APP).then(c=>c.put(r,cp)))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('./index.html'))));
    return;
  }
  if(/^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)$/.test(u.hostname)){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();e.waitUntil(caches.open(APP).then(c=>c.put(r,cp)))}return res})));
  }
});
