const cacheName = "krik-shell-v4";
const staticFiles = [
  "/manifest.webmanifest",
  "/ball.svg",
  "/fonts/manrope-latin-wght-normal.woff2",
  "/fonts/barlow/barlow-condensed-latin-800-italic.woff2",
  "/rivalry.webp",
  "/chase.webp",
];
async function refreshShell(cache) {
  const page = await fetch("/", { cache: "no-store" });
  if (!page.ok) return;
  const html = await page.clone().text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
    (m) => m[1],
  );
  if (
    !assets.some((path) => path.endsWith(".js")) ||
    !html.includes('id="root"')
  )
    return;
  const required = [...assets, ...staticFiles];
  const missing = [];
  for (const path of required)
    if (!(await cache.match(path))) missing.push(path);
  await cache.addAll(missing);
  await cache.put("/", page);
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await refreshShell(cache);
      if (!(await cache.match("/"))) throw Error("App shell unavailable");
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      await caches.delete("krik-shell-v1");
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || event.request.method !== "GET") return;
  if (url.pathname === "/") {
    const cache = caches.open(cacheName);
    const cached = cache.then((c) => c.match("/"));
    event.respondWith(cached.then((page) => page ?? fetch(event.request)));
    event.waitUntil(cache.then(refreshShell).catch(() => {}));
  } else if (
    url.pathname.startsWith("/assets/") ||
    staticFiles.includes(url.pathname)
  ) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (c) => (await c.match(event.request)) ?? fetch(event.request),
        ),
    );
  }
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
