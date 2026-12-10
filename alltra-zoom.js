// Browser extension, page script on alltra.app (runs in the page, not the extension's isolated world).
// TradingView-style scroll zoom: Alltra's chart zooms around wherever the mouse is, TradingView keeps the
// right edge (the newest bars) where it is and zooms from there. This makes Alltra read every wheel event
// over the chart as if the mouse were just left of the price scale, so its own zoom anchors there. The real
// event still goes through (nothing is faked or re-sent); only its mouse position is changed. Scrolling over
// the price scale or the time scale, and sideways (trackpad) scrolling, are left alone.
// gt-alltra.js switches it on and off from the GrayTrading card: <html data-tve-tv-zoom="1">.
(() => {
  if (window.__tveAlltraZoom) return;
  window.__tveAlltraZoom = true;
  const AXIS = 72; // price scale width on the right, px
  const TIME = 28; // time scale height at the bottom, px
  addEventListener('wheel', e => {
    if (document.documentElement.dataset.tveTvZoom !== '1' || !e.isTrusted) return;
    const box = e.target instanceof Element && e.target.closest('.chart-canvas');
    if (!box || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) return;
    const r = box.getBoundingClientRect();
    if (e.clientX > r.right - AXIS || e.clientY > r.bottom - TIME) return;
    const dx = r.right - AXIS - 8 - e.clientX;
    for (const k of ['clientX', 'x', 'pageX', 'screenX', 'offsetX', 'layerX']) {
      const v = e[k] + dx;
      Object.defineProperty(e, k, { get: () => v, configurable: true });
    }
  }, { capture: true, passive: true });
})();
