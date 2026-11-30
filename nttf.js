// NinjaTrader Web only, its own page (window.__tveNT === 'top'). Favorite intervals: starred intervals get their
// own buttons in the chart's interval bar, after NinjaTrader's 1m 5m ... D, like tradingview.com's favorites.
// Star one with the ☆ next to it in the bar's interval menu (the ▾ after D), or add it in the panel's Settings.
// A button changes the chart's candle size through the charting library, which NinjaTrader follows (its own
// buttons and menu update). Nothing here reads, places, changes or cancels orders.
(() => {
  if (window.__tveNT !== 'top') return;
  const KEY = 'tveNtTfFav';
  const load = () => { try { const a = JSON.parse(localStorage[KEY] || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch { return []; } };
  let favs = load();
  const listeners = new Set();
  const save = () => { try { localStorage[KEY] = JSON.stringify(favs); } catch {} for (const f of listeners) try { f(); } catch {} refresh(); };

  // Library resolutions ('1S', '15', '120', '1D', '1W') <-> NinjaTrader's labels ('1S', '15m', '2h', 'D', 'W').
  const label = r => {
    let m;
    if ((m = /^(\d+)$/.exec(r))) { const n = +m[1]; return n >= 60 && n % 60 === 0 ? `${n / 60}h` : `${n}m`; }
    if ((m = /^(\d*)([DWM])$/.exec(r))) return (m[1] && m[1] !== '1' ? m[1] : '') + m[2];
    return r;
  };
  // NinjaTrader's labels and typed text: '5', '5m', '5min', '2h', '15s', 'D', '1d', '2W', '3M' (a capital M is
  // months, a small m minutes, like NinjaTrader's own labels).
  const parse = t => {
    const s = String(t).trim().replace(/\s+/g, ''); let m;
    if ((m = /^(\d+)(m|min)?$/i.exec(s)) && (m[2] || '') !== 'M') return +m[1] > 0 ? String(+m[1]) : null;
    if ((m = /^(\d+)h$/i.exec(s))) return +m[1] > 0 ? String(+m[1] * 60) : null;
    if ((m = /^(\d+)s$/i.exec(s))) return +m[1] > 0 ? `${+m[1]}S` : null;
    if ((m = /^(\d*)([dw]|M)$/i.exec(s)) && (m[2] !== 'm')) return `${m[1] ? Math.max(1, +m[1]) : 1}${m[2].toUpperCase()}`;
    return null;
  };

  const has = r => favs.includes(r);
  const set = (r, on) => {
    if (!r) return;
    if (on && !has(r)) favs.push(r);
    else if (!on && has(r)) favs = favs.filter(x => x !== r);
    else return;
    favs.sort((a, b) => order(a) - order(b));
    save();
  };
  const order = r => { const m = /^(\d*)([SDWM]?)$/.exec(r); if (!m) return 1e9; const n = +(m[1] || 1); return n * ({ S: 1 / 60, '': 1, D: 1440, W: 10080, M: 43200 })[m[2]]; };

  // The chart a toolbar belongs to: the TradingView iframe in the same chart column.
  const chartFor = bar => {
    for (let p = bar.parentElement; p && p !== document.body; p = p.parentElement) {
      const f = p.querySelector('iframe[id^="tradingview_"]');
      if (f) { try { return f.contentWindow.tradingViewApi.activeChart(); } catch { return null; } }
    }
    return null;
  };

  // NinjaTrader's own classes for an interval button (copied from its buttons when they're there).
  const OFF = 'px-2.5 py-2 text-sm rounded transition-colors cursor-pointer text-skin-text-secondary font-[350] hover:text-skin-text-primary hover:bg-skin-bg-fill-neutral-ghost';
  const ON = 'px-2.5 py-2 text-sm rounded transition-colors cursor-pointer text-skin-text-primary font-semibold bg-skin-bg-fill-neutral-muted';
  const classes = group => {
    const natives = [...group.querySelectorAll('button[data-testid^="chart-timeframe-"]:not([data-testid="chart-timeframe-more"]):not([data-tve-tf])')];
    const on = natives.find(b => /font-semibold/.test(b.className)), off = natives.find(b => !/font-semibold/.test(b.className));
    return { on: on?.className || ON, off: off?.className || OFF };
  };

  function refresh() {
    for (const bar of document.querySelectorAll('[data-testid="chart-toolbar"]')) {
      const more = bar.querySelector('[data-testid="chart-timeframe-more"]');
      const group = more?.parentElement;
      if (!group) continue;
      const native = new Set([...group.querySelectorAll('button[data-testid^="chart-timeframe-"]:not([data-tve-tf])')].map(b => b.dataset.testid.slice(16)));
      const want = favs.filter(r => !native.has(r));
      const mine = [...group.querySelectorAll('button[data-tve-tf]')];
      if (mine.map(b => b.dataset.tveTf).join() !== want.join() || (mine.length && mine.at(-1).nextElementSibling !== more)) {
        mine.forEach(b => b.remove());
        for (const r of want) {
          const b = document.createElement('button');
          b.type = 'button'; b.dataset.tveTf = r; b.textContent = label(r); b.title = `${label(r)} (favorite)`;
          b.addEventListener('click', e => {
            e.stopPropagation();
            const c = chartFor(bar);
            try { c?.setResolution(r); } catch {}
            setTimeout(refresh, 300);
          });
          group.insertBefore(b, more);
        }
      }
      let cur = null; try { cur = chartFor(bar)?.resolution(); } catch {}
      const cls = classes(group);
      for (const b of group.querySelectorAll('button[data-tve-tf]')) {
        const c = b.dataset.tveTf === cur ? cls.on : cls.off;
        if (b.className !== c) b.className = c;
      }
    }
    starMenu();
  }

  // ☆ next to each interval in NinjaTrader's interval menu. The star swallows the pointer events so the menu
  // doesn't pick that interval or close.
  const STAR = '<svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z" fill="FILL" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  function starMenu() {
    const menu = document.querySelector('[data-testid="chart-interval-menu"]');
    if (!menu) return;
    // Only the intervals you added (NinjaTrader's presets are on the bar already).
    for (const item of menu.querySelectorAll('[role="menuitemradio"][data-testid^="chart-interval-menu-recent-"]')) {
      const r = parse(item.dataset.testid.slice('chart-interval-menu-recent-'.length));
      if (!r) continue;
      let star = item.querySelector('.tve-tf-star');
      if (!star) {
        star = document.createElement('span');
        star.className = 'tve-tf-star';
        star.setAttribute('role', 'button');
        for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'])
          star.addEventListener(ev, e => { e.stopPropagation(); e.preventDefault(); if (ev === 'click') set(r, !has(r)); });
        // Its own slot at the row's right end (the row is a flex row and its label part grows), so
        // NinjaTrader's own layout isn't touched.
        item.append(star);
      }
      const on = has(r) ? '1' : '0';
      if (star.dataset.on !== on) {
        star.dataset.on = on;
        star.innerHTML = STAR.replace('FILL', on === '1' ? 'currentColor' : 'none');
        star.title = on === '1' ? 'Remove from the interval bar' : 'Add to the interval bar';
      }
    }
  }

  const css = document.createElement('style');
  css.textContent = `.tve-tf-star{flex:none;align-self:center;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin-left:6px;border-radius:4px;color:#8a8f98;opacity:.35;cursor:pointer}
[role="menuitemradio"]:hover .tve-tf-star,.tve-tf-star[data-on="1"]{opacity:1}
.tve-tf-star[data-on="1"]{color:#f7c548}
.tve-tf-star:hover{color:#f7c548}`;
  (document.head || document.documentElement).append(css);

  let queued = false;
  new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; starMenu(); }); })
    .observe(document.body, { childList: true, subtree: true });
  setInterval(refresh, 500);
  refresh();

  window.__tveNtTf = {
    list: () => favs.slice(), has, set, label, parse,
    onChange: f => { listeners.add(f); return () => listeners.delete(f); },
  };
})();
