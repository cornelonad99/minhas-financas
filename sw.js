/* Minhas Finanças — fresh HTML on launch, offline fallback. */
const CACHE = 'minhas-financas-v4-pwa-refresh';
const SCOPE = self.registration.scope;
const INDEX = new URL('index.html', SCOPE).href;
const ASSETS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
async function freshIndex() {
  const url = new URL(INDEX);
  url.searchParams.set('__mf_fresh', Date.now().toString(36));
  const response = await fetch(url.href, {cache:'no-store', credentials:'same-origin'});
  if (!response.ok || !(response.headers.get('content-type') || '').includes('text/html')) throw new Error('HTML unavailable');
  const html = await response.text();
  if (!/<head\b[^>]*>/i.test(html) || !html.includes('minhas_financas_v1')) throw new Error('Unexpected HTML');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(html));
  const version = Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
  const marked = html.replace(/<head\b[^>]*>/i, tag => tag + '<meta name="mf-content-version" content="'+version+'">');
  const headers = new Headers(response.headers);
  ['content-length','content-encoding','etag','last-modified'].forEach(k => headers.delete(k));
  headers.set('content-type','text/html; charset=utf-8');
  headers.set('cache-control','no-store');
  const page = new Response(marked,{status:200,headers});
  try { const cache = await caches.open(CACHE); await cache.put(INDEX,page.clone()); } catch (_) {}
  return {page,version};
}
async function offlineIndex() {
  const current = await caches.open(CACHE);
  const cached = await current.match(INDEX);
  if(cached) return cached;
  // Retain prior offline copies until a new one has been saved successfully.
  for (const key of await caches.keys()) {
    if (key === CACHE || !key.startsWith('minhas-financas-')) continue;
    const old = await caches.open(key);
    const page = await old.match(INDEX) || await old.match(SCOPE);
    if(page) return page;
  }
  return new Response('Sin conexión. Abre Minhas Finanças cuando tengas internet.',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}});
}
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    // A temporary network error must not prevent this worker from installing.
    try { await freshIndex(); } catch (_) {}
    try { const cache = await caches.open(CACHE); await Promise.allSettled(ASSETS.map(asset=>cache.add(new Request(new URL(asset,SCOPE).href,{cache:'reload'})))); } catch (_) {}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  const isIndex = url.pathname === new URL(INDEX).pathname || url.pathname === new URL(SCOPE).pathname;
  if (isIndex && url.searchParams.has('__mf_check')) {
    event.respondWith((async()=>{
      try { const {version} = await freshIndex(); return new Response(JSON.stringify({version}),{headers:{'content-type':'application/json','cache-control':'no-store'}}); }
      catch (_) { return new Response('{}',{status:503,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
    })());
    return;
  }
  if (isIndex && request.mode === 'navigate') {
    event.respondWith((async()=>{try{return (await freshIndex()).page;}catch(_){return offlineIndex();}})());
    return;
  }
  event.respondWith((async()=>{
    try {
      const response = await fetch(request,{cache:'no-store'});
      if(response.ok){try{const cache=await caches.open(CACHE);await cache.put(request,response.clone());}catch(_){}}
      return response;
    } catch (_) {return await caches.match(request) || Response.error();}
  })());
});
