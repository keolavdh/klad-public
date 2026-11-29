// Offline support: keeps the app's own files on the device. Notes themselves live in IndexedDB.
const VERSION = 'klad-1.0.1';
const SHELL = [
  '/', '/index.html', '/app.css', '/js/app.js', '/js/ink.js', '/js/store.js', '/js/samsung.js', '/js/structure.js', '/js/fonts.js', '/js/colour.js',
  '/lib/perfect-freehand.mjs', '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png', '/icons/favicon.svg', '/icons/logo.svg', '/icons/logo-dark.svg'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { credentials: 'same-origin' })))).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'klad-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const good = res => res && res.ok && res.type === 'basic';

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/cdn-cgi/')) return;

  if (req.mode === 'navigate') {
    // Online: the network (so Cloudflare Access can ask you to sign in). Offline: the saved app.
    e.respondWith(fetch(req).then(res => {
      if (good(res)) caches.open(VERSION).then(c => c.put('/', res.clone()));
      return res;
    }).catch(() => caches.match('/')));
    return;
  }

  // App files: use the saved copy straight away and refresh it in the background.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(cached => {
    const fresh = fetch(req).then(res => {
      if (good(res)) caches.open(VERSION).then(c => c.put(req, res.clone()));
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
