// Only same-origin document navigations get a fallback. No financial data is cached.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", event => {
  const note = event.data?.json() || {};
  event.waitUntil(Promise.all([
    self.registration.showNotification(note.title || "FinPal", {
      body: note.body, tag: note.id, icon: "/icon-192x192.png", data: { path: note.path },
    }),
    windows().then(list => list.forEach(client => client.postMessage({ type: "notified" }))),
  ]));
});

// Reuse an open window without reloading it, so a half-typed entry elsewhere in the app survives.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const path = event.notification.data?.path || "/dashboard";
  event.waitUntil(windows().then(([client]) => {
    if (!client) return self.clients.openWindow(path);
    client.postMessage({ type: "open", path });
    return client.focus();
  }));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.mode !== "navigate" || request.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>FinPal · Offline</title>
    <style>body{margin:0;background:#101916;color:#e2f5ec;font:17px system-ui;display:grid;min-height:100dvh;place-items:center}main{max-width:26rem;padding:2rem}a{display:inline-block;background:#aff4d1;color:#133125;border-radius:2rem;padding:.9rem 1.6rem;text-decoration:none;font-weight:600}p{line-height:1.6}</style>
    <main>FinPal<h1>You’re offline</h1><p>Reconnect to view balances or record transactions. Changes aren’t queued offline.</p><a href="">Try again</a></main></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});
