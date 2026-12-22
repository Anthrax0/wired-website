/* Store-only optical preview sizing. Original image URLs and live cosmetics are unchanged. */
(() => {
  "use strict";
  const scope = "#view .wired-shop-content";
  const imageSelector = scope + " .store-item-art img.store-cosmetic-image," +
    scope + " .store-item-art .wired-nameplate-sample > img";
  const bubbleSelector = scope + " .store-item-art .wired-bubble-sample.profile-chat-text";
  const cache = new Map(), observed = new WeakSet(), sources = new WeakMap();
  const observer = new ResizeObserver(entries => {
    for (const {target} of entries) fit(target);
  });
  function alphaBounds(img) {
    const url = img.currentSrc || img.src;
    if (cache.has(url)) return cache.get(url);
    if (!img.naturalWidth || !img.naturalHeight) return null;
    try {
      const ratio = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = c.getContext("2d", {willReadFrequently: true});
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
      let l = c.width, t = c.height, r = -1, b = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (pixels[(y * c.width + x) * 4 + 3] < 16) continue;
        l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x); b = Math.max(b, y);
      }
      if (r < l || b < t) return null;
      // Leave a pixel of antialiasing room around the measured art.
      l = Math.max(0, l - 1); t = Math.max(0, t - 1);
      r = Math.min(c.width, r + 2); b = Math.min(c.height, b + 2);
      const result = {left:l/c.width, top:t/c.height, right:r/c.width, bottom:b/c.height};
      cache.set(url, result);
      return result;
    } catch (_) { return null; }
  }
  function fitImage(img) {
    if (!img.complete || !img.naturalWidth) return;
    const a = alphaBounds(img), w = img.clientWidth, h = img.clientHeight;
    if (!a || !w || !h) return;
    const contain = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * contain, ih = img.naturalHeight * contain;
    const aw = (a.right-a.left)*iw, ah = (a.bottom-a.top)*ih;
    if (!aw || !ah) return;
    const scale = Math.min(w / aw, h / ah);
    const x = -((a.left+a.right)/2-.5)*iw*scale;
    const y = -((a.top+a.bottom)/2-.5)*ih*scale;
    img.style.setProperty("transform",
      "translate("+x.toFixed(3)+"px,"+y.toFixed(3)+"px) scale("+scale.toFixed(5)+")","important");
    img.style.setProperty("transform-origin","center","important");
    img.dataset.shopOptical = "image";
  }
  function fitBubble(el) {
    const stage = el.closest(".wired-theme-set-piece") || el.closest(".store-item-art");
    if (!stage) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    const css = getComputedStyle(stage);
    const space = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const vertical = stage.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const target = stage.matches(".wired-theme-set-piece") ? 40 : 46;
    // Uniform preview-only transform of the original live nine-slice sample.
    const scale = Math.min(target/h, Math.max(1,space-8)/w, Math.max(1,vertical-8)/h);
    if (!Number.isFinite(scale) || scale <= 0) return;
    el.style.setProperty("transform", "scale("+scale.toFixed(5)+")","important");
    el.style.setProperty("transform-origin","center","important");
    el.dataset.shopOptical = "bubble";
  }
  function fit(el) {
    if (!el.isConnected) return;
    if (el.matches(imageSelector)) fitImage(el);
    else if (el.matches(bubbleSelector)) fitBubble(el);
  }
  function attach(el) {
    if (!observed.has(el)) {
      observed.add(el);
      observer.observe(el);
      if (el instanceof HTMLImageElement) el.addEventListener("load", () => fit(el));
    }
    if (el instanceof HTMLImageElement) {
      if (sources.get(el) !== el.src) {
        sources.set(el, el.src);
        el.removeAttribute("data-shop-optical");
        el.style.removeProperty("transform");
        el.style.removeProperty("transform-origin");
      }
    }
    fit(el);
  }
  const selector = imageSelector + "," + bubbleSelector;
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(selector)) attach(node);
    node.querySelectorAll(selector).forEach(attach);
  }
  function start() {
    scan(document.body);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "attributes") {
          if (record.target.matches(selector)) attach(record.target);
        } else {
          for (const node of record.addedNodes) scan(node);
        }
      }
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});
    window.addEventListener("resize", () => document.querySelectorAll(selector).forEach(fit), {passive:true});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
