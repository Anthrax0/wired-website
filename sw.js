const CACHE = "wired-pwa-shared-layout-29";
const FILES = ["./", "./assets/profile/thorn-garden/chat-bubble.webp", "./assets/profile/glitched/chat-bubble.webp", "./assets/profile/emo-kitty/chat-bubble.webp", "./index.html", "./styles.css?v=notification-swipe-1", "./app.js?v=watch-viewer-count-1-avatar-presence-profile-audio-16mb-music-heading-profile-video-25mb-video-banner-upload-banner-section", "./wired-comic.css?v=29-shared-layout", "./manifest.webmanifest?v=w-brand-4", "./assets/wired-launch-icon-192.png?v=w-brand-4", "./assets/wired-launch-icon-512.png?v=w-brand-4"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("wired-pwa-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Never cache authenticated or cross-origin API responses. Old cached /pets
  // responses caused released yokai to reappear in the owner's collection.
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope) || request.headers.has("Authorization") || url.pathname.includes("/functions/v1/")) return;
  const isAppAsset = /\/(?:index\.html|app\.js|styles\.css|manifest\.webmanifest)$/.test(url.pathname);
  if (request.mode === "navigate" || isAppAsset) {
    event.respondWith(fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    }).catch(() => caches.open(CACHE).then(cache => cache.match(request).then(cached => cached || (request.mode === "navigate" ? cache.match("./index.html") : Response.error())))));
    return;
  }
  if (!FILES.some(file => new URL(file, self.registration.scope).href === url.href) && !url.pathname.startsWith(new URL("./assets/", self.registration.scope).pathname)) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
    }
    return response;
  })));
});
