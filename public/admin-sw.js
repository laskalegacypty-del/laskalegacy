// Service worker for the Laska Legacy Admin app. Shows push notifications; does no caching on purpose
// so the admin always shows live data.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Laska Legacy', {
    body: data.body || '',
    icon: '/logo-icon.png',
    badge: '/logo-icon.png',
    tag: data.tag,
    data: { url: data.url || '/admin' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/admin';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).pathname.startsWith('/admin') && 'focus' in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});
