const CACHE = "wired-pwa-nuppeppo-stage-4-stage-3-stage-1-2-yanari-evolutions-1-latest-post-grid-1-community-feed-1-yokai-care-xp-1-techmythos-room-cover-1-featured-management-1-profile-social-strip-1-goth-punk-preview-4-jinmenken-skills-1-yokai-evolution-1-chat-inbox-rail-1-chat-restore-1-chat-layout-1-community-home-1-amino-phase-1-home-1-community-1-nav-1-chat-1-profile-1-qa-1-composer-1-message-actions-1-my-reports-1-staff-report-routing-1-flags-1-flag-center-1-escalate-1";
const FILES = ["./wired-social.css?v=amino-phase-1-home-1-community-1-nav-1-chat-1-profile-1-qa-1-composer-1-message-actions-1-flags-1-flag-center-1","./","./assets/profile/thorn-garden/chat-bubble.webp","./assets/profile/glitched/chat-bubble.webp","./assets/profile/emo-kitty/chat-bubble.webp","./index.html","./styles.css?v=notification-swipe-1-glitched-nameplate-post-author-row-1-community-profile-layout-1-centered-avatar-1-aesthetic-upload-1-member-profile-nameplate-1-linked-community-cards-1-global-profile-row-1-bonded-challenge-right-1-profile-quick-actions-1-glitched-nameplate-clearance-1-fit-all-nameplates-1-badge-lettering-1-shared-global-nameplate-1-community-badge-parity-1-nameplate-fit-2-citrus-slim-1-aesthetic-uploads-visible-1-yokai-evolution-1-community-feed-1","./app.js?v=chat-author-profile-1-techmythos-room-1-watch-viewer-count-1-avatar-presence-profile-audio-16mb-music-heading-profile-video-25mb-video-banner-upload-banner-section-video-autoplay-duel-music-shared-duel-music-1-duel-audio-ios-2-duel-autoplay-3-battle-only-audio-4-hidden-duel-audio-5-duel-draw-popup-1-center-duel-results-1-victory-audio-2-duel-notification-labels-1-duel-loss-audio-2-duel-draw-audio-1-community-nav-1-home-community-pins-1-unified-inbox-1-focused-community-menu-1-community-content-1-inbox-pins-1-inbox-mute-1-yokai-care-ready-1-inbox-unread-refresh-1-unread-filter-1-inbox-position-1-community-switcher-pins-1-all-community-search-1-joined-community-filter-1-inbox-community-back-1-yokai-care-filter-1-integrated-home-discovery-1-inbox-community-icons-1-community-post-xp-1-profile-audio-visibility-1-profile-audio-toggle-1-app-audio-setting-1-home-welcome-banner-1-member-order-1-community-cards-1-community-profile-layout-1-shared-aesthetic-1-community-reorder-1-your-communities-1-discover-heading-1-member-directory-search-1-member-profile-nameplate-1-linked-community-cards-1-profile-follow-menu-1-bonded-challenge-right-1-full-width-global-preview-1-group-media-rooms-1-profile-quick-actions-1-account-logout-1-fit-all-nameplates-1-clean-profile-duplicates-1-shared-global-nameplate-1-community-badge-parity-1-chat-content-flagging-1-community-quiz-1-quiz-modes-1-remove-recents-1-inbox-member-avatars-1-yokai-bond-days-1-bond-rewards-1-nameplate-fit-2-citrus-slim-1-rune-posts-1-aesthetic-upload-1-linked-picker-1-community-background-1-aesthetic-uploads-visible-1-home-featured-1-shared-folder-1-custom-stickers-1-shared-folder-albums-1-move-gallery-images-1-december-release-notes-1-wco-hyperbeam-1-community-feed-layout-1-post-image-layout-1-community-appearance-1-full-artwork-previews-1-chat-room-appearance-1-member-chat-rooms-1-techmythos-room-cover-1-featured-management-1-shironeri-1-jinmenken-skills-1-yokai-evolution-1-home-search-1-chat-inbox-rail-1-chat-restore-1-chat-layout-1-community-home-1-yokai-care-xp-1-community-feed-1-latest-post-grid-1-yanari-evolutions-1-nuppeppo-stage-1-2-stage-3-stage-4-aka-manto-stage-4-composer-1-message-actions-1-my-reports-1-staff-report-routing-1-flags-1-flag-center-1-escalate-1","./wired-comic.css?v=36-chat-author-profile-community-background-1-home-featured-1-featured-management-1-profile-social-strip-1-goth-punk-preview-4-chat-layout-1-community-home-1-community-feed-1-latest-post-grid-1","./manifest.webmanifest?v=w-brand-4","./assets/wired-launch-icon-192.png?v=w-brand-4","./assets/wired-launch-icon-512.png?v=w-brand-4"];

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
  const isAppAsset = /\/(?:index\.html|app\.js|styles\.css|wired-social\.css|manifest\.webmanifest)$/.test(url.pathname);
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
