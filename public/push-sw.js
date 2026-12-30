// Notification handlers: show phone/desktop notifications for web push.
// Loaded by the app's service worker (/sw.js); it does not cache anything itself.
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      try {
        // Caches left behind by a much older version of the app.
        const names = await caches.keys();
        const old = names.filter((n) => /^html-v\d+$/.test(n) || /^assets-v\d+$/.test(n));
        await Promise.allSettled(old.map((n) => caches.delete(n)));
      } catch { /* ignore */ }
    })(),
  ),
);

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { message: event.data && event.data.text() }; }
  const title = data.title || "New notification";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.message || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || undefined,
      renotify: !!data.tag,
      vibrate: [300, 150, 300],
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of wins) {
        if (w.url.startsWith(self.location.origin)) {
          try { await w.focus(); return w.navigate(target); } catch { /* fallthrough */ }
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
