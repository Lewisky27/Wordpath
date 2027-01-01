// WordPath Service Worker — Notification Bar Reminders & Action Handling

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Display notification bar reminder requested by the active app
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'SHOW_REMINDER') return;

  const {
    title = 'Daily Bible Reading — WordPath',
    body = 'Time for your daily reading. Keep your streak glowing!',
    tag = 'wordpath-daily-reminder',
    requireInteraction = true,
    dayNumber = 1,
    silent = false,
  } = data;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag,
      renotify: true,
      requireInteraction,
      silent,
      vibrate: [120, 60, 120],
      data: {
        dayNumber,
        url: '/',
      },
      actions: [
        { action: 'read', title: 'Read Now' },
        { action: 'snooze', title: 'Snooze 15m' },
      ],
    })
  );
});

// Handle future push messages if ever connected to a push service
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Daily Bible Reading — WordPath',
    body: 'Time to read today’s Bible chapters and keep your streak alive.',
    dayNumber: 1,
  };
  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: 'wordpath-daily-reminder',
      renotify: true,
      requireInteraction: true,
      data: { dayNumber: payload.dayNumber, url: '/' },
      actions: [
        { action: 'read', title: 'Read Now' },
        { action: 'snooze', title: 'Snooze 15m' },
      ],
    })
  );
});

// Handle clicks on the notification bar alert or its action buttons
self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const notifData = event.notification.data || {};
  event.notification.close();

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      if (action === 'snooze') {
        if (windowClients.length > 0) {
          windowClients[0].postMessage({
            type: 'NOTIFICATION_ACTION',
            action: 'snooze',
            dayNumber: notifData.dayNumber,
          });
        }
        return;
      }

      // Default or 'read' action: focus existing tab or open WordPath
      if (windowClients.length > 0) {
        const client = windowClients[0];
        await client.focus();
        client.postMessage({
          type: 'NOTIFICATION_ACTION',
          action: 'read',
          dayNumber: notifData.dayNumber,
        });
      } else {
        await self.clients.openWindow(notifData.url || '/');
      }
    })()
  );
});
