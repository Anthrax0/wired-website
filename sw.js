const CACHE = "wired-pwa-community-drawer-1";
const FILES = ["./wired-global-drawer.css?v=community-drawer-1","./wired-browse-polish.css?v=4","./assets/brand/livewire-favicon-20261224.png","./assets/brand/livewire-apple-touch-20261224.png","./assets/brand/livewire-icon-192-20261224.png","./assets/brand/livewire-icon-512-20261224.png","./wired-home-polish.css?v=community-hold-1","./wired-banana.css?v=2","./wired-banana.js?v=1","./wired-orange-cat.css?v=2","./wired-orange-cat.js?v=1","./wired-anarchy-staff-bubble.css?v=1","./assets/profile/wired-staff/anarchy-background-v3.svg","./assets/wired-anarchy-w.svg?v=2","./wired-livewire-staff-bubble.css?v=1","./wired-livewire-staff-bubble.js?v=1","./wired-original-staff.css?v=1","./wired-toilet-paper.css?v=1","./wired-toilet-paper.js?v=1","./wired-green-iguana.css?v=1","./wired-green-iguana.js?v=2","./wired-pink-pig.css?v=1","./wired-pink-pig.js?v=1","./assets/profile/pink-pig/frame.webp","./wired-fluffy-dog.css?v=5","./wired-fluffy-dog.js?v=5","./assets/profile/fluffy-dog/frame.webp","./wired-boneyard.css?v=1","./wired-boneyard.js?v=1","./assets/profile/boneyard/chat-bubble.webp","./wired-glitched.css?v=1","./wired-glitched.js?v=1","./wired-emo-kitty.css?v=1","./wired-emo-kitty.js?v=1","./assets/profile/emo-kitty/frame.webp","./assets/livewire-rebellion/background.webp","./assets/livewire-rebellion/rail-left.webp","./assets/livewire-rebellion/rail-right.webp","./assets/livewire-rebellion/header.webp","./assets/livewire-rebellion/utility-button.webp","./assets/livewire-rebellion/hero.webp","./assets/livewire-rebellion/action.webp","./assets/livewire-rebellion/search.webp","./assets/livewire-rebellion/section.webp","./assets/livewire-rebellion/card.webp","./assets/livewire-rebellion/dock.webp","./assets/livewire-rebellion/slogan.webp","./assets/wired-logo-cable-frame.svg","./assets/wired-livewire-welcome-distressed.svg","./wired-neon.css?v=dec12-release-1","./assets/wired-electric-icon.svg?v=electric-3","./assets/wired-electric-w-pink.svg?v=1","./assets/wired-electric-ired.webp?v=electric-3","./assets/wired-livewire-w.webp?v=1","./assets/wired-livewire-wordmark.webp?v=1","./assets/profile/wired-staff-livewire/frame.webp","./assets/profile/wired-staff-livewire/banner.webp","./assets/profile/wired-staff-livewire/nameplate.webp","./assets/profile/wired-staff-livewire/background.webp","./assets/profile/wired-staff-livewire/chat-bubble.webp","./wired-livewire.css?v=utility-polish-1","./wired-appearance.js?v=livewire-brand-1","./assets/wired-electric-atmosphere.webp?v=1","./","./assets/profile/thorn-garden/chat-bubble.webp","./assets/profile/glitched/chat-bubble.webp","./assets/profile/emo-kitty/chat-bubble.webp","./index.html","./profile-frame-fit.js?v=dec12-release-1","./styles.css?v=compact-animal-3","./app.js?v=community-drawer-1","./wired-layout.css?v=yokai-compact-1","./wired-social.css?v=shop-preview-2","./manifest.webmanifest?v=livewire-icons-20261224","./assets/wired-anarchy-w.svg?v=2","./assets/wired-anarchy-ired.svg?v=2","./assets/wired-livewire-w.webp?v=brand-20261222","./assets/wired-home-anarchy-banner.png?v=1","./assets/wired-home-anarchy-background.png?v=1"];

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
  const isAppAsset = /\/(?:index\.html|app\.js|wired-(?:emo-kitty|glitched|boneyard|fluffy-dog|pink-pig|green-iguana|orange-cat|banana|toilet-paper)\.(?:js|css)|profile-frame-fit\.js|wired-appearance\.js|wired-livewire\.css|styles\.css|wired-social\.css|wired-neon\.css|wired-layout\.css|manifest\.webmanifest)$/.test(url.pathname);
  if (request.mode === "navigate" || isAppAsset) {
    event.respondWith(fetch(request, {cache: 'no-cache'}).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
      }
      return response;
    }).catch(() => caches.open(CACHE).then(cache => cache.match(request).then(cached => cached || (request.mode === "navigate" ? cache.match("./index.html") : Response.error())))));
    return;
  }
  // Cosmetic artwork can change independently of the app shell. Revalidate
  // online and never cache an HTML error page as a profile image.
  const profileAssetPath = new URL("./assets/profile/", self.registration.scope).pathname;
  if (url.pathname.startsWith(profileAssetPath) && /\.(?:webp|png|jpe?g|gif|svg|avif)$/i.test(url.pathname)) {
    const isImage = response => response && response.ok &&
      /^image\//i.test(response.headers.get("Content-Type") || "");
    const cachedImage = () => caches.open(CACHE).then(cache => cache.match(request))
      .then(response => isImage(response) ? response : Response.error());
    event.respondWith(fetch(request, {cache: "no-cache"}).then(response => {
      if (!isImage(response)) return cachedImage();
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {}));
      return response;
    }).catch(cachedImage));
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
