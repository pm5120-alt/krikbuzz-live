const cacheName = "krik-shell-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const page = await fetch("/", { cache: "reload" });
      const html = await page.clone().text();
      const assets = [
        ...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
      ].map((m) => m[1]);
      await cache.addAll([...assets, "/manifest.webmanifest", "/ball.svg"]);
      await cache.put("/", page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== location.origin ||
    event.request.method !== "GET" ||
    url.pathname.startsWith("/api/")
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      try {
        const response = await fetch(event.request);
        if (
          response.ok &&
          (url.pathname === "/" || url.pathname.startsWith("/assets/"))
        )
          await cache.put(event.request, response.clone());
        return response;
      } catch {
        return (await cache.match(event.request)) || Response.error();
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  const { body, seq } = event.data.json();
  event.waitUntil(
    self.registration.showNotification("Wicket! · Krikbuzz", {
      body,
      tag: "wicket-" + seq,
      icon: "/ball.svg",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});
