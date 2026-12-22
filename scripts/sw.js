// The game's service worker. The build (vite.config.ts) fills in what there is to keep: every file, with a mark that changes when it does.
const FILES = /* files */ {};
const STORE = 'autofocus-files';
const scope = self.registration.scope;
const keyOf = (path) => `${scope}${path}?kept=${FILES[path]}`;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const store = await caches.open(STORE);
    const wanted = Object.keys(FILES);
    // A few at a time. What hasn't changed since the last version is here already.
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let path = wanted.pop(); path !== undefined; path = wanted.pop()) {
        if (await store.match(keyOf(path))) continue;
        const r = await fetch(scope + path, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`${path}: ${r.status}`);
        await store.put(keyOf(path), r);
      }
    }));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const store = await caches.open(STORE);
    const keep = new Set(Object.keys(FILES).map(keyOf));
    await Promise.all((await store.keys()).filter((r) => !keep.has(r.url)).map((r) => store.delete(r)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'switch') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { method, url } = e.request;
  if (method !== 'GET' || !url.startsWith(scope)) return;
  const path = decodeURI(url.slice(scope.length).replace(/[?#].*$/, '')) || 'index.html';
  if (!(path in FILES)) return;
  e.respondWith(caches.open(STORE).then((s) => s.match(keyOf(path))).then((r) => r ?? fetch(e.request)));
});
