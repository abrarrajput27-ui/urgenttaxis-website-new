// Urgent Taxis CRM — Strict Security, Network-Only Service Worker (v2)
// NEVER caches authenticated pages, API responses, customer data, invoices,
// payment records, private documents, session cookies, or tokens.

const STATIC_ICON_CACHE = 'urgent-taxis-crm-icons-v3';
const SAFE_STATIC_ASSETS = [
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/crm-logo.jpg',
  '/logo.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_ICON_CACHE).then((cache) => cache.addAll(SAFE_STATIC_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_ICON_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strict security: never intercept cross-origin, API, auth, or CRM routes.
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/auth') ||
    url.pathname.startsWith('/_next/')
  ) {
    return; // Browser handles directly via network (zero stale chunk / data risk)
  }

  // Only serve harmless static icon/logo files from cache-first.
  if (SAFE_STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
  }
});

// Background Push Notification Handler (for 6-hour booking alarms & urgent alerts)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Urgent Taxis Alarm', body: event.data ? event.data.text() : 'New booking alarm!' };
  }
  const title = payload.title || 'Urgent Taxis — Booking Alarm';
  const options = {
    body: payload.body || 'Ek upcoming booking par action required hai.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [250, 120, 250, 120, 400],
    requireInteraction: true,
    renotify: true,
    tag: payload.tag || 'urgent-taxis-booking-alarm',
    data: { url: payload.url || '/admin/bookings' },
    actions: [{ action: 'open', title: 'Open CRM' }],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/admin/bookings';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client && client.url.includes('/admin')) {
          if ('navigate' in client) client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(targetUrl) : undefined;
    })
  );
});
