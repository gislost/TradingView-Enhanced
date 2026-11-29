// NinjaTrader Web (web-trader.ninjatrader.com) only. Its chart panel is TradingView's charting library inside a
// same-origin blob: iframe. The extension loads its scripts into every NinjaTrader frame; this one runs first and
// says which frame this is, so skin.js, colors.js, ntind.js and panel.js only run inside the chart iframe:
//   window.__tveNT = 'chart'  the TradingView chart iframe (backgrounds, colors, indicators and the panel run here)
//   'top'    NinjaTrader's own page: the panel button in its right sidebar, moving the chart's bars, hotkeys
//   'other'  any other frame (nothing runs)
// Only how the chart looks is touched. Nothing here reads, places, changes or cancels orders.
(() => {
  const chartFrame = location.protocol === 'blob:';
  window.__tveNT = chartFrame ? 'chart' : window === top ? 'top' : 'other';
  const flag = (key, def) => { try { return localStorage[key] ? localStorage[key] === 'on' : def; } catch { return def; } };

  if (chartFrame) {
    // The charting library's own API (window.tradingViewApi). TradingViewApi there only has linking.
    const tv = () => window.tradingViewApi;
    const col = () => window.chartWidgetCollection;
    window.__tveApi = {
      get ready() { try { return !!(col() && window.chartWidget?.model()); } catch { return false; } },
      chartsCount: () => 1,
      chart: () => ({
        applyOverrides: o => col().applyOverrides(o),
        chartModel: () => window.chartWidget.model().model(),
        getAllShapes: () => [],
      }),
    };
    // Type a number on the chart to change the interval, like on tradingview.com. NinjaTrader turns the
    // library's dialog for this off; it only changes the chart's candle size.
    window.__tveIntervalKey = on => { try { tv().setFeatureEnabled('show_interval_dialog_on_key_press', on); return true; } catch { return false; } };
    const t = setInterval(() => { if (window.__tveIntervalKey(flag('tveNtIntervalKey', true))) clearInterval(t); }, 1000);
    return;
  }

  if (window.__tveNT !== 'top') return;
  const iframes = () => [...document.querySelectorAll('iframe[id^="tradingview_"]')];
  const win = f => { try { return f.contentWindow; } catch { return null; } };
  const frames = () => iframes().map(win).filter(w => w?.__tvKeys);
  // The chart the panel button acts on: the one last clicked, else the first one on screen.
  const activeFrame = () => {
    const shown = iframes().filter(f => f.checkVisibility() && f.getBoundingClientRect().width > 0);
    const f = shown.includes(document.activeElement) ? document.activeElement : shown[0];
    const w = f && win(f);
    return w?.__tvPanel ? w : null;
  };

  // Hotkeys pressed while NinjaTrader's own page has focus (not the chart) still work.
  window.addEventListener('keydown', e => {
    const ws = frames(), keys = ws[0]?.__tvKeys;
    if (!keys || keys.recording) return;
    if (keys.is(e, 'skin')) {
      e.preventDefault(); e.stopPropagation();
      for (const w of ws) w.__tvSkin?.next?.();
    } else if (keys.is(e, 'panel')) {
      e.preventDefault(); e.stopPropagation();
      toggle();
    }
  }, true);
  // A click anywhere else on NinjaTrader's page closes the panel, like a click outside it inside the chart does.
  window.addEventListener('mousedown', e => {
    if (e.target.closest?.('.tve-panel, .tve-nav')) return;
    for (const w of frames()) if (w.__tvPanel?.isOpen?.()) w.__tvPanel.close();
  }, true);

  function toggle() {
    const open = frames().find(w => w.__tvPanel?.isOpen?.());
    if (open) return open.__tvPanel.close();
    activeFrame()?.__tvPanel.open();
  }

  // ── Panel button in NinjaTrader's right sidebar ─────────────────────────────
  // A copy of its own sidebar buttons (Customize workspace, Order ticket...), added at the end of the list.
  // It's a plain copy, so NinjaTrader's own code never sees its clicks.
  function mountNav() {
    const nav = document.querySelector('nav.strata-sidebar-v2-nav');
    const icon = frames().find(w => w.__tvPanel?.icon)?.__tvPanel.icon;
    if (!nav || !icon || nav.querySelector('.tve-nav')) return;
    const ref = [...nav.querySelectorAll(':scope > button.strata-navigation-button')].pop();
    if (!ref) return;
    const b = ref.cloneNode(true);
    for (const a of ['data-state', 'aria-describedby', 'id']) b.removeAttribute(a);
    b.classList.add('tve-nav');
    b.setAttribute('aria-label', 'TradingView Enhanced');
    b.setAttribute('aria-pressed', 'false');
    b.dataset.selected = 'false';
    b.title = 'TradingView Enhanced';
    // Its icons (outline and filled) become the palette; its text label, if it shows one, gets our name.
    for (const s of b.querySelectorAll('svg')) {
      const w = s.getAttribute('width') || '20';
      s.outerHTML = icon.replace(/width="28" height="28"/, `width="${w}" height="${w}"`);
    }
    for (const s of b.querySelectorAll('span, div')) {
      if (!s.querySelector('svg') && !s.children.length && s.textContent.trim()) s.textContent = 'TradingView Enhanced';
    }
    b.addEventListener('click', e => { e.stopPropagation(); toggle(); });
    nav.append(b);
  }

  // ── Docking, popping out and sizing the chart's bars ────────────────────────
  // Each chart widget is a column: trade controls (Position, Buy / Sell...), the interval bar (1m 5m ...
  // Indicators), the chart, then the range bar (5y 1y ...). Each of the two bars can stay on top, move down
  // ('bottom': the interval bar right under the chart, the trade controls at the very bottom) or pop out
  // ('float') as a box you drag anywhere by its handle. Only CSS changes: NinjaTrader's own elements stay
  // where they are in its page, so their buttons work the same.
  const BAR_KEYS = ['interval', 'trade'];
  const DEF = { mode: 'top', dock: 'top', scale: 1, x: null, y: null };
  let bars = {};
  try { bars = JSON.parse(localStorage.tveNtBars || 'null') || {}; } catch {}
  for (const k of BAR_KEYS) bars[k] = { ...DEF, ...bars[k] };
  // Settings saved before pop-out existed.
  if (flag('tveNtBarBottom', false) && !localStorage.tveNtBars) bars.interval.mode = bars.interval.dock = 'bottom';
  if (flag('tveNtTradeBottom', false) && !localStorage.tveNtBars) bars.trade.mode = bars.trade.dock = 'bottom';
  const save = () => { try { localStorage.tveNtBars = JSON.stringify(bars); } catch {} };

  const STYLE_PROPS = ['order', 'zoom', 'position', 'left', 'top', 'transform', 'transformOrigin', 'zIndex', 'width', 'background', 'boxShadow', 'borderRadius', 'border'];
  const reset = k => { if (!k.dataset.tveBar) return; for (const p of STYLE_PROPS) k.style[p] = ''; delete k.dataset.tveBar; };
  const handles = new Map(); // `${key}${widget}` -> the drag handle of a popped-out bar

  function handle(key, wi) {
    const id = key + wi;
    let h = handles.get(id);
    if (h?.isConnected) return h;
    h = document.createElement('div');
    h.className = 'tve-bar-handle';
    h.style.cssText = 'position:fixed;z-index:60;width:20px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:3px 0;box-sizing:border-box;' +
      'background:#1e222d;border:1px solid #363a45;border-radius:6px 0 0 6px;color:#b2b5be;font:12px/1 sans-serif;user-select:none;box-shadow:0 4px 14px rgba(0,0,0,.45)';
    const btn = (txt, title, fn) => {
      const b = document.createElement('button');
      b.textContent = txt; b.title = title;
      b.style.cssText = 'all:unset;width:16px;height:16px;display:flex;align-items:center;justify-content:center;border-radius:3px;cursor:pointer';
      b.onmouseenter = () => { b.style.background = '#2a2e39'; }; b.onmouseleave = () => { b.style.background = ''; };
      b.onclick = e => { e.stopPropagation(); fn(); };
      return b;
    };
    const grip = document.createElement('div');
    grip.textContent = '⠿'; grip.title = 'Drag to move';
    grip.style.cssText = 'cursor:grab;padding:2px 0;font-size:14px';
    let drag = null;
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      const s = bars[key];
      drag = { x: e.clientX, y: e.clientY, sx: s.x, sy: s.y };
      grip.setPointerCapture(e.pointerId);
      grip.style.cursor = 'grabbing';
    });
    grip.addEventListener('pointermove', e => {
      if (!drag) return;
      const s = bars[key];
      s.x = Math.min(innerWidth - 40, Math.max(0, drag.sx + e.clientX - drag.x));
      s.y = Math.min(innerHeight - 30, Math.max(0, drag.sy + e.clientY - drag.y));
      layout();
    });
    grip.addEventListener('pointerup', () => { drag = null; grip.style.cursor = 'grab'; save(); });
    h.append(grip,
      btn('+', 'Bigger', () => setBar(key, { scale: Math.min(2, +(bars[key].scale + 0.1).toFixed(2)) })),
      btn('−', 'Smaller', () => setBar(key, { scale: Math.max(0.5, +(bars[key].scale - 0.1).toFixed(2)) })),
      btn('⤓', 'Dock it back', () => setBar(key, { mode: bars[key].dock })));
    h.addEventListener('mousedown', e => e.stopPropagation());
    document.body.append(h);
    handles.set(id, h);
    return h;
  }

  function place(key, els, wi, col) {
    const s = bars[key];
    const h = handle(key, wi);
    if (!col.checkVisibility()) { h.style.display = 'none'; for (const k of els) k.style.visibility = 'hidden'; return; }
    h.style.display = 'flex';
    if (s.x == null) { s.x = Math.round(innerWidth / 2 - 200); s.y = key === 'interval' ? 90 : 150; save(); }
    const x = s.x + wi * 30, y = s.y + wi * 30;
    let dy = 0;
    for (const k of els) {
      k.dataset.tveBar = '1';
      Object.assign(k.style, {
        order: '', zoom: '', position: 'fixed', left: `${x + 20}px`, top: `${y + dy}px`, transform: `scale(${s.scale})`, transformOrigin: '0 0',
        zIndex: '60', width: 'max-content', background: '#131722', border: '1px solid #363a45', borderRadius: '0 6px 6px 0', boxShadow: '0 4px 14px rgba(0,0,0,.45)', visibility: '',
      });
      // A transformed ancestor would make "fixed" relative to it: nudge it back to where it should be.
      const r = k.getBoundingClientRect();
      if (Math.abs(r.left - (x + 20)) > 1) k.style.left = `${x + 20 + (x + 20 - r.left)}px`;
      if (Math.abs(r.top - (y + dy)) > 1) k.style.top = `${y + dy + (y + dy - r.top)}px`;
      dy += r.height;
    }
    Object.assign(h.style, { left: `${x}px`, top: `${y}px`, height: `${Math.max(dy, 66)}px` });
  }

  function layout() {
    const used = new Set();
    iframes().forEach((f, wi) => {
      const col = f.closest('.strata-widget')?.querySelector('.flex-col');
      if (!col?.contains(f)) return;
      const kids = [...col.children], ci = kids.findIndex(k => k.contains(f));
      if (ci < 1) return;
      const groups = { interval: [kids[ci - 1]], trade: kids.slice(0, ci - 1) };
      const anyChange = BAR_KEYS.some(k => bars[k].mode !== 'top' || bars[k].scale !== 1);
      for (const k of kids) if (!groups.interval.includes(k) && !groups.trade.includes(k)) {
        if (anyChange) { k.style.order = String(kids.indexOf(k) * 10); k.dataset.tveBar = '1'; } else reset(k);
      }
      for (const key of BAR_KEYS) {
        const s = bars[key], els = groups[key];
        if (s.mode === 'float') { place(key, els, wi, col); used.add(key + wi); continue; }
        els.forEach(k => {
          if (s.mode === 'top' && s.scale === 1 && !anyChange) return reset(k);
          for (const p of STYLE_PROPS) k.style[p] = '';
          k.dataset.tveBar = '1';
          const i = kids.indexOf(k);
          k.style.order = String(s.mode !== 'bottom' ? i * 10 : key === 'interval' ? ci * 10 + 5 : 1000 + i);
          if (s.scale !== 1) k.style.zoom = String(s.scale);
        });
      }
    });
    for (const [id, h] of handles) if (!used.has(id)) { h.remove(); handles.delete(id); }
  }

  function setBar(key, patch) {
    const s = bars[key];
    Object.assign(s, patch);
    if (patch.mode && patch.mode !== 'float') s.dock = patch.mode;
    save(); layout();
  }
  window.__tveNtBars = { get: key => ({ ...bars[key] }), set: setBar };
  window.__tveNtLayout = layout;

  setInterval(() => { mountNav(); layout(); }, 1000);
})();
