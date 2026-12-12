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

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      data: { url: payload.url || '/listings' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/listings';
  event.waitUntil(clients.openWindow(targetUrl));
});
