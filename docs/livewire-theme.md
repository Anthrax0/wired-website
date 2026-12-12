# Livewire customization — phase 1

Owner-approved direction: metallic silver, graphite and electric red; realistic electrical cables, no blood-like splatter or cartoon art. Preserve Anarchy as a selectable fallback.

Implemented: device-local appearance preferences, live preview, reset, cancel, seven shared visual systems plus community accent policy; scoped styling for global and community surfaces. Existing community cover/background and equipped cosmetics must be retained.

Not yet implemented: exact approved raster wordmark and W icon ingestion, staff-exclusive cosmetic set, cloud sync, custom community-specific theme storage, realistic cable and electrical background artwork, distinct loading animation. No substitute logo should be generated or deployed as if approved.

Before merge: check iPhone Safari/PWA and desktop, global drawer and account appearance entry, theme reload and cancel, community owner artwork, profile cosmetics, watch party fullscreen and chat bubbles, Yokai rarity colors, contrast, reduced motion, existing service-worker updates. Test both Anarchy and Livewire.
## Approved logo integration

The app now checks the two Livewire raster assets before applying them to the top bar, global drawer, community fallback image, staff emblem and runtime favicon. Until both respective files are available, the matching Anarchy artwork remains in place. Add `assets/wired-livewire-wordmark.webp` and `assets/wired-livewire-w.webp` from the owner's approved artwork; do not use a redrawn substitute. Static share metadata, install icons and manifest are unchanged until raster assets are committed and verified. Confirm header fit, staff emblem, theme switching and refresh on iPhone and desktop before merge.

## Industrial surfaces pass

Added Livewire-only steel/graphite material overrides for global and community cards, matching section frames, drawers, navigation, default banners, dialogs and unthemed community chats. The cable-edge background is CSS-generated, not the final approved raster artwork. Existing custom cover images, room art and equipped cosmetics are excluded from broad material rules. Browser and visual regression tests remain required.

## Staff assets and release gate

All seven approved WebP assets are present in the branch. Separate Livewire cosmetic identifiers and rendering are implemented. The existing staff sets remain unchanged. Run the dedicated Livewire smoke workflow (desktop Chromium and mobile-sized WebKit), then manually test authenticated global/community profile, inventory, chats, and watch party before deploying. The smoke fixture is not an end-to-end authenticated test. After frontend deployment, run docs/livewire-staff-release.sql and verify staff ownership and unauthorized denial. No production grants have been applied.

## Opt-in preview rollout

Anarchy remains the default when no appearance preference exists; select Livewire (preview) in App Appearance and save to enable it on the current device. Reset Livewire explicitly selects the Livewire defaults. The preview is opt-in, not access restricted, and must not be described as a completed authenticated test. Staff grants follow verified frontend deployment. No forced global switch.

## Appearance controls

App Appearance groups Livewire materials, layout and community settings. Panel border, section title style, text contrast and traveling current are optional device-local settings. The current preview and welcome banner respect reduced motion. The Home preview uses the live layout.
