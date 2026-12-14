const scope = new URL(self.registration.scope);
const cachePrefix = `ta3al7lni:${scope.href}:`;
// Bump the version whenever a deployed file in the precache changes.
const cacheName = `${cachePrefix}v6`;
const home = new URL('index.html', scope);
const assets = new Set([
  'index.html',
  'styles.css',
  'js/app.mjs',
  'js/bank.mjs',
  'js/engine.mjs',
  'js/i18n.mjs',
  'js/storage.mjs',
  'data/catalog.json',
  'assets/ch2-s11-8.png',
  'assets/ch2-s31-15.png',
  'assets/ch2-s35-16.png',
  'assets/ch2-s42-17.png',
  'assets/ch2-s5-4.png',
  'assets/ch2-s6-5.png',
  'assets/ch2-s7-6.png',
  'assets/ch2-s7-7.png',
  'assets/ch3-s10-5.png',
  'assets/ch3-s21-6.png',
  'assets/ch3-s27-20.png',
  'assets/ch3-s34-21.png',
  'assets/ch3-s36-22.png',
  'assets/ch3-s7-3.png',
  'assets/ch3-s9-4.png',
  'assets/ch4-s13-6.png',
  'assets/ch4-s15-7.png',
  'assets/ch4-s17-8.png',
  'assets/ch4-s17-9.png',
  'assets/ch4-s18-10.png',
  'assets/ch4-s20-11.png',
  'assets/ch4-s22-12.png',
  'assets/ch4-s26-13.png',
  'assets/ch4-s28-14.png',
  'assets/ch4-s33-16.png',
  'assets/ch4-s7-4.png',
  'assets/ch4-s9-5.png',
  'data/secure-protocols/introduction.json',
  'data/secure-protocols/network-security.json',
  'data/secure-protocols/osi-tcp-ip.json',
  'data/secure-protocols/tls-ssl.json'
].map(path => new URL(path, scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  const isHome = request.mode === 'navigate' && [scope.pathname, home.pathname].includes(url.pathname);
  const key = isHome ? home.href : url.href;
  if (!assets.has(key)) return;

  event.respondWith(caches.match(key, { cacheName }).then(response => response ?? fetch(request)));
});
