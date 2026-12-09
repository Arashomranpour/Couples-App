// Push notification handlers, loaded by the generated service worker.
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {
    /* plain text */
  }
  const url = d.url || '/chat';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      // Already looking at the chat: the message appears there, so no notification.
      const inChat = url === '/chat' && wins.some((w) => w.visibilityState === 'visible' && new URL(w.url).pathname.startsWith('/chat'));
      if (inChat) return;
      return self.registration.showNotification(d.title || 'Our Space', {
        body: d.body || '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: url === '/chat' ? 'chat' : 'misc',
        renotify: true,
        data: { url },
      });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/chat';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ('focus' in w) {
          w.navigate(url).catch(() => {});
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
