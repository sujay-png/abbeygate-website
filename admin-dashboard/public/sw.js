/* Shows new-order alerts, even when the app is closed (sent by src/lib/push/send.ts).
 * It caches nothing, so everyone always gets the latest version and live store data. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {}
  // Always show something: browsers withdraw permission after silent pushes.
  event.waitUntil(
    self.registration.showNotification(message.title || "Abbeygate Business", {
      body: message.body || "",
      icon: "/icons/icon-192.png",
      tag: message.tag,
      data: { view: message.view || "overview" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const view = event.notification.data?.view || "overview";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).pathname === "/");
      if (!open) return self.clients.openWindow(`/?view=${encodeURIComponent(view)}`);
      // Tell the open window instead of reloading it, so nothing half-typed is lost.
      open.postMessage({ view });
      return open.focus();
    })(),
  );
});
