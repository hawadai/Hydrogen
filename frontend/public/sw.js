// Shows scam-warning push notifications. Nothing is cached.
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil(
    self.registration.showNotification(data.title || 'CyberSaathi', { body: data.body || '', icon: '/favicon.svg', data: { url: data.url || '/scam-dashboard' } }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only pages of this site are ever opened.
  const url = new URL(event.notification.data.url, self.location.origin);
  if (url.origin === self.location.origin) event.waitUntil(self.clients.openWindow(url.href));
});
