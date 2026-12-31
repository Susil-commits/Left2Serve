function sanitizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/listings';
  if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    return rawUrl;
  }
  return '/listings';
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Left2Serve Food Alert',
    body: 'New surplus food is available near you!',
    url: '/listings',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  const safeUrl = sanitizeTargetUrl(payload.url);

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      data: { url: safeUrl },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeTargetUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Left2Serve</title><style>body{font-family:system-ui,sans-serif;background:#fafaf9;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}.card{max-width:380px;background:#fff;border:1px solid #e7e5e4;border-radius:16px;padding:32px}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#64748b;margin:0}</style></head><body><div class="card"><h1>You are offline</h1><p>Check your connection and try reloading to sync live surplus pickups and QR passes.</p></div></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          )
      )
    );
  }
});
