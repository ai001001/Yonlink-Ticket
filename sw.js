/* Service Worker：缓存应用外壳，支持离线打开 */
const VERSION = 'yl-v6-20261212';
const SHELL = ['./', './index.html', './css/app.css', './manifest.webmanifest', './manifest-portal.webmanifest',
  './js/util.js', './js/seed.js', './js/seed-itsm.js', './js/store.js', './js/automation.js', './js/views-core.js', './js/views-ext.js',
  './js/views-itsm.js', './js/views-more.js', './js/views-plus.js', './js/i18n.js', './js/views-mobile.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/portal-192.png', './icons/portal-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 网络优先（保证拿到最新版本），离线时回退缓存
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
// 点击系统通知时打开对应工单
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { const c = cs.find(x => 'focus' in x); if (c) { c.navigate(url); return c.focus(); } return self.clients.openWindow(url); }));
});
