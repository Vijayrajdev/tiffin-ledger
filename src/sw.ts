/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { firebaseConfig, isFirebaseConfigured } from './firebase';

declare let self: ServiceWorkerGlobalScope;

// Offline app shell: every built file is cached; any page URL serves index.html.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/__\//, /^\/api\//] }));

self.skipWaiting();
clientsClaim();

// Daily reminders. Messages carry a `notification`, which the Firebase SDK shows for us
// when the app is closed. Data-only messages are shown here so a push never goes silent.
if (isFirebaseConfigured) {
  const messaging = getMessaging(initializeApp(firebaseConfig));
  onBackgroundMessage(messaging, (payload) => {
    if (payload.notification) return;
    const title = payload.data?.title ?? 'Tiffin Ledger';
    return self.registration.showNotification(title, {
      body: payload.data?.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: 'daily-reminder',
      data: { url: payload.data?.url ?? '/' },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  // Notification messages are opened by the Firebase SDK (via fcmOptions.link); this covers the rest.
  const url: string = event.notification.data?.url ?? '/';
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        return existing.navigate(url).catch(() => undefined);
      }
      return self.clients.openWindow(url);
    })(),
  );
});
