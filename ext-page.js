// Browser extension, page side (runs in the TradingView page before ai.js). Gives ai.js the same
// window.__tvClaude(json) it gets from the launcher, but passes requests to the extension's bridge
// (ext-bridge.js) with window.postMessage. Replies come back the same way and go to window.__tvAI.receive(),
// or to window.__tvZeroGex.receive() for the gamma levels zerogex.js asks for.
(() => {
  const TAG = 'tve-ext';
  window.__tvClaude = payload => window.postMessage({ [TAG]: 'to-ext', payload: String(payload) }, location.origin);
  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== location.origin || e.data?.[TAG] !== 'to-page') return;
    const msg = e.data.msg;
    (msg?.type === 'zerogex' ? window.__tvZeroGex : window.__tvAI)?.receive(msg);
  });
})();
