/* eslint-disable no-restricted-globals */
// Nation Path India — Background Push Notification Service Worker (FCM Web Push compatible)
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "Nation Path India Breaking", body: event.data.text() } };
  }
  const notification = payload.notification || payload.data || {};
  const title = notification.title || "Nation Path India";
  const options = {
    body: notification.body || "Tap to read the latest update.",
    icon: "/assets/nationpathassets/web-app-manifest-192x192_996b3564.png",
    badge: "/assets/nationpathassets/favicon-96x96_5f9c9d94.png",
    data: { link: (payload.fcmOptions && payload.fcmOptions.link) || notification.link || "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.link) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
