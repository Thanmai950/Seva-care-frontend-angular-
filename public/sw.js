/** Keeps the app itself on the device, so it still opens without internet, and shows push messages. Patient data is never kept here. */
const CACHE = 'app-5';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(async c => c.addAll(['/', ...await fetch('/files.json').then(r => r.json()).catch(() => [])]))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname === '/live' || url.pathname === '/health') return;
  const put = r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request.mode === 'navigate' ? '/' : e.request, copy)); } return r; };
  // The page comes from the hospital first, so everyone gets a new version at once. Built files have a new name whenever they change.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(put).catch(() => caches.match('/')));
  else if (/\.(js|css|woff2?|png|json)$/.test(url.pathname)) e.respondWith(caches.match(e.request).then(r => r ?? fetch(e.request).then(put)));
});

self.addEventListener('push', e => {
  const m = e.data?.json() ?? {}, n = m.notification ?? {};
  e.waitUntil(self.registration.showNotification(n.title ?? 'SevaCare', { body: n.body ?? '', icon: '/icon-192.png', tag: m.data?.id, data: m.data ?? {} }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // Only a place inside this website, never another address.
  const { patientId = '', path: to = '' } = e.notification.data ?? {}, path = /^\/?[\w-]+(\/[\w-]+)?$/.test(to) ? to.replace(/^\//, '') : '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => {
    if (!all[0]) return self.clients.openWindow('/' + path);
    await all[0].focus(); all[0].postMessage({ path, patientId });
  }));
});
