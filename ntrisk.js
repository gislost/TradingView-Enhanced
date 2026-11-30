// NinjaTrader Web only, its own page (window.__tveNT === 'top'). Risk calculator, like tradingview.com's
// Long/Short position tool: say how many dollars you want to risk and where your stop is, and it works out how
// many contracts that is. The stop comes from a market preview (Long / Short: a Market line that follows the price
// plus SL / TP lines you drag, like clicking Buy / Sell on tradingview.com), a Long or Short position drawing, or a
// number of ticks or points you type.
// "Fill Qty" only types the number into NinjaTrader's Qty box. With a preview or drawing, the Buy / Sell button places
// a market order the way you would by hand: NinjaTrader's Qty, its TP/SL form (in ticks) and its own Buy / Sell
// button, only when you click it. Nothing here talks to the order system directly or touches orders otherwise.
(() => {
  if (window.__tveNT !== 'top') return;
  const ON_KEY = 'tveNtRiskBtn', KEY = 'tveNtRisk', PV_KEY = 'tveNtRiskPv', POS_KEY = 'tveNtRiskPos';
  const enabled = () => { try { return localStorage[ON_KEY] !== 'off'; } catch { return true; } };
  const loadJ = (k, d) => { try { const v = JSON.parse(localStorage[k] || 'null'); return v && typeof v === 'object' ? v : d; } catch { return d; } };
  const st = Object.assign({ usd: 200, stop: 20, unit: 'ticks', auto: false }, loadJ(KEY, {}));
  const save = () => { try { localStorage[KEY] = JSON.stringify(st); } catch {} };
  const pvMine = loadJ(PV_KEY, {});

  // Dollars per 1.0 of price for one contract (CME / CBOT / NYMEX / COMEX specs).
  const PV = {
    NQ: 20, MNQ: 2, ES: 50, MES: 5, YM: 5, MYM: 0.5, RTY: 50, M2K: 5, EMD: 100, NKD: 5,
    CL: 1000, MCL: 100, QM: 500, NG: 10000, QG: 2500, RB: 42000, HO: 42000,
    GC: 100, MGC: 10, SI: 5000, SIL: 1000, HG: 25000, MHG: 2500, PL: 50, PA: 100,
    ZB: 1000, UB: 1000, ZN: 1000, TN: 1000, ZF: 1000, ZT: 2000,
    '6E': 125000, M6E: 12500, '6B': 62500, M6B: 6250, '6J': 12500000, '6A': 100000, M6A: 10000,
    '6C': 100000, '6S': 125000, '6N': 100000, '6M': 500000,
    BTC: 5, MBT: 0.1, ETH: 50, MET: 0.1,
    ZC: 50, ZS: 50, ZW: 50, KE: 50, ZM: 100, ZL: 600, HE: 400, LE: 400, GF: 500,
  };
  // 'NQZ6' -> 'NQ', 'M2KH7' -> 'M2K', '6EZ26' -> '6E'.
  const root = name => { const m = /^([A-Z0-9]+?)[FGHJKMNQUVXZ]\d{1,2}$/.exec(String(name || '').toUpperCase()); return m ? m[1] : String(name || '').toUpperCase(); };

  // The chart an order bar belongs to: the TradingView iframe in the same chart column.
  const chartFor = el => {
    for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
      const f = p.querySelector('iframe[id^="tradingview_"]');
      if (f) { try { return f.contentWindow.tradingViewApi.activeChart(); } catch { return null; } }
    }
    return null;
  };
  const info = c => {
    try {
      const s = c.symbolExt();
      const tick = +s.library_custom_fields?.priceSpec?.tickSize || (s.minmov && s.pricescale ? s.minmov / s.pricescale : 0);
      const r = root(s.name || s.ticker);
      return { root: r, tick, pv: +pvMine[r] || PV[r] || 0 };
    } catch { return null; }
  };
  // The newest Long or Short position drawing on that chart.
  const posTool = c => {
    try {
      const all = c.getAllShapes().filter(s => s.name === 'long_position' || s.name === 'short_position');
      if (!all.length) return null;
      const s = all.at(-1), sh = c.getShapeById(s.id), p = sh.getProperties(), pts = sh.getPoints();
      return { id: s.id, long: s.name === 'long_position', entry: pts[0]?.price, stopTicks: +p.stopLevel, profitTicks: +p.profitLevel };
    } catch { return null; }
  };

  const money = n => '$' + (Math.round(n * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const num = n => (Math.round(n * 1e6) / 1e6).toString();

  // The numbers for one chart.
  const calc = (c, btn) => {
    const i = c && info(c);
    if (!i || !i.tick) return { err: 'Can’t read this chart’s symbol yet.' };
    const tool = prev && btn && prev.btn === btn ? prev : posTool(c);
    const ticks = tool ? tool.stopTicks : st.unit === 'points' ? +st.stop / i.tick : +st.stop;
    const out = { ...i, tool, ticks };
    if (!i.pv) return { ...out, err: `Enter ${i.root}’s $ per point below.` };
    if (!(ticks > 0)) return { ...out, err: tool?.preview ? 'The market is past your stop: drag it or type ticks.' : 'Set a stop.' };
    out.perContract = ticks * i.tick * i.pv;
    out.qty = Math.floor((+st.usd + 1e-9) / out.perContract);
    out.risk = out.qty * out.perContract;
    if (tool && tool.profitTicks > 0) { out.rr = tool.profitTicks / ticks; out.target = out.qty * tool.profitTicks * i.tick * i.pv; }
    return out;
  };

  // NinjaTrader's Qty box (React): set it the way typing would.
  const fillQty = (bar, n) => {
    const box = bar.closest('[data-tve-risk-scope]') || bar.parentElement?.parentElement?.parentElement;
    const input = box?.querySelector('[data-testid="chart-quantity-stepper"] input');
    if (!input || !(n > 0)) return false;
    if (input.value === String(n)) return true;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(input, String(n));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    return true;
  };

  // ---- Placing the order through NinjaTrader's own order bar ----
  // On your click only: sets NinjaTrader's Qty, fills its own "Take profit / stop loss" form in ticks from the
  // position drawing, presses its Apply, then presses its own Buy or Sell (a market order, with NinjaTrader's
  // TP/SL attached). Every step is checked; if one doesn't work out it stops before Buy / Sell.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 2500) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) return null; await wait(40); } };
  const setValue = (input, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  };
  // Radix menus open and pick on pointer events with a mouse, or on click otherwise; try both.
  const mouse = (el, type) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerdown' ? 1 : 0, isPrimary: true }));
  const choose = async (el, done) => {
    el.click(); if (await until(done, 600)) return true;
    mouse(el, 'pointerdown'); mouse(el, 'pointerup'); if (await until(done, 600)) return true;
    el.focus?.(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return !!(await until(done, 800));
  };
  const scopeOf = btn => btn.closest('[data-tve-risk-scope]');

  let busy = false;
  const trade = async (btn, long, say) => {
    if (busy) return;
    // A preview's stop / target stay put: measure them from the market right now.
    const pr = prev && prev.btn === btn ? prev : null;
    if (pr) { const b = await lastBar(pr.c); if (b && prev === pr && isFinite(b[4])) { pr.entry = b[4]; syncPrev(pr); } }
    const c = chartFor(btn), r = calc(c, btn), scope = scopeOf(btn);
    if (!r.tool || r.err || !(r.qty > 0)) return say('Click Long or Short first.');
    if (r.tool.long !== long) return say(`Your preview is a ${r.tool.long ? 'Long' : 'Short'}.`);
    const sl = Math.round(r.tool.stopTicks), tp = Math.round(r.tool.profitTicks);
    if (!(sl > 0) || !(tp > 0)) return say(r.tool.preview ? 'The market is past your stop or target.' : 'It needs a stop and a target.');
    if (!scope) return say('Can’t find NinjaTrader’s order bar.');
    busy = true;
    try {
      // 1. Qty.
      const qty = scope.querySelector('[data-testid="chart-quantity-stepper"] input');
      if (!qty) return say('Can’t find the Qty box.');
      setValue(qty, r.qty);
      if (!(await until(() => qty.value === String(r.qty), 800))) return say('Qty didn’t take. Nothing was sent.');

      // 2. NinjaTrader's Take profit / stop loss form.
      const dlgSel = '[data-testid="chart-trade-tpsl-dialog"]';
      let dlg = document.querySelector(dlgSel);
      if (!dlg) {
        const trig = scope.querySelector('[data-testid="chart-trade-tpsl"] [role="combobox"], [data-testid="chart-trade-tpsl"] button');
        if (!trig) return say('Can’t find Add TP/SL. Nothing was sent.');
        const item = () => [...document.querySelectorAll('[data-testid^="chart-trade-tpsl-item-"]')].find(e => !/-atm-/.test(e.dataset.testid));
        if (!(await choose(trig, item))) return say('Couldn’t open TP/SL. Nothing was sent.');
        if (!(await choose(item(), () => document.querySelector(dlgSel)))) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return say('Couldn’t open the TP/SL form. Nothing was sent.'); }
        dlg = document.querySelector(dlgSel);
      }
      const q = s => dlg.querySelector(`[data-testid="${s}"]`);
      const cancel = msg => { q('chart-trade-tpsl-cancel')?.click(); return say(msg + ' Nothing was sent.'); };
      for (const k of ['tp', 'sl']) {
        const tog = q(`bracket-${k}-toggle-0`);
        if (tog && tog.getAttribute('aria-checked') !== 'true') { tog.click(); await until(() => tog.getAttribute('aria-checked') === 'true', 600); }
        if (!/tick/i.test(q(`bracket-${k}-unit-0`)?.textContent || '')) return cancel('Set NinjaTrader’s TP/SL units to Ticks first.');
      }
      const tpIn = q('bracket-tp-offset-0'), slIn = q('bracket-sl-offset-0');
      if (!tpIn || !slIn) return cancel('Can’t find the TP/SL boxes.');
      setValue(tpIn, tp); setValue(slIn, sl);
      if (!(await until(() => tpIn.value === String(tp) && slIn.value === String(sl), 800))) return cancel('TP/SL didn’t take.');
      const apply = q('chart-trade-tpsl-apply');
      if (!apply || apply.disabled) return cancel('NinjaTrader won’t apply this TP/SL.');
      apply.click();
      if (!(await until(() => !document.querySelector(dlgSel), 1500))) return cancel('TP/SL wasn’t applied.');

      // 3. Last check, then NinjaTrader's own Buy / Sell.
      await wait(120);
      if (qty.value !== String(r.qty)) return say('Qty changed. Nothing was sent.');
      const go = scope.querySelector(`[data-testid="chart-trade-${long ? 'buy' : 'sell'}"]`);
      if (!go || go.disabled) return say(`Can’t press ${long ? 'Buy' : 'Sell'}. Nothing was sent.`);
      go.click();
      if (r.tool.preview) clearPrev();
      say(`${long ? 'Buy' : 'Sell'} ${r.qty} sent to NinjaTrader (SL ${sl}, TP ${tp} ticks). Check it in NinjaTrader.`, true);
    } finally { busy = false; }
  };

  // Draws a Long or Short position at the last price, with the typed stop and a 2R target.
  const draw = async (c, long) => {
    const i = info(c); if (!i) return;
    let last = null;
    try { const d = await c.exportData({ includeTime: true, includeSeries: true, includedStudies: [] }); last = d.data.at(-1); } catch {}
    if (!last) return;
    const ticks = Math.max(1, Math.round(st.unit === 'points' ? +st.stop / i.tick : +st.stop) || 20);
    try {
      await c.createShape({ time: last[0], price: last[4] }, { shape: long ? 'long_position' : 'short_position', overrides: { stopLevel: ticks, profitLevel: ticks * 2 } });
    } catch {}
  };

  // ---- Market preview, like clicking Buy / Sell on tradingview.com ----
  // Three lines on the chart: Market (follows the last price), and a stop and a target you drag. The stop and target
  // stay at their price while the market moves; their distance in ticks from the market (what goes into
  // NinjaTrader's TP/SL) and the contracts follow. Lines only: drawing them doesn't send anything.
  let prev = null;
  const call = (o, f, ...a) => { try { return typeof o?.[f] === 'function' ? o[f](...a) : undefined; } catch { return undefined; } };
  const lastBar = async (c, from) => {
    try { const d = await c.exportData({ includeTime: true, includeSeries: true, includedStudies: [], ...(from ? { from } : {}) }); return d.data.at(-1) || null; } catch { return null; }
  };
  const iframeFor = el => { for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) { const f = p.querySelector('iframe[id^="tradingview_"]'); if (f) return f; } return null; };
  const canPreview = c => typeof c?.createOrderLine === 'function';

  const clearPrev = () => {
    const p = prev; if (!p) return;
    prev = null; clearInterval(p.timer); p.unhook?.();
    for (const l of [p.entryL, p.slL, p.tpL]) call(l, 'remove');
  };
  let onPrev = null; // the open popup's refresh
  const onTick = (p, x) => Math.round(x / p.tick) * p.tick;
  // Ticks from the market to the stop / target (0 or less once the market is past it).
  const syncPrev = p => {
    const sgn = p.long ? 1 : -1;
    p.stopTicks = Math.round((p.entry - p.slPx) * sgn / p.tick);
    p.profitTicks = Math.round((p.tpPx - p.entry) * sgn / p.tick);
  };
  // Typed ticks: put the stop / target that far from the market now.
  const setBracket = (p, k, t) => {
    const sgn = p.long ? 1 : -1;
    if (k === 'sl') p.slPx = onTick(p, p.entry - sgn * t * p.tick); else p.tpPx = onTick(p, p.entry + sgn * t * p.tick);
    syncPrev(p);
  };
  // Texts and contracts on the three lines; safe while one is being dragged.
  const labelPrev = () => {
    const p = prev; if (!p) return;
    const r = calc(p.c, p.btn), q = r.qty > 0 ? String(r.qty) : '0';
    call(p.entryL, 'setText', `${p.long ? 'Buy' : 'Sell'} · Market`); call(p.entryL, 'setQuantity', q);
    call(p.slL, 'setQuantity', q); call(p.tpL, 'setQuantity', q);
    call(p.slL, 'setText', p.stopTicks <= 0 ? 'SL · market is past it' : r.qty > 0 ? `SL −${money(r.risk)} · ${p.stopTicks}t` : `SL ${p.stopTicks}t · 1 contract = −${money(r.perContract || 0)}`);
    call(p.tpL, 'setText', p.profitTicks <= 0 ? 'TP · market is past it' : r.qty > 0 && r.rr ? `TP +${money(r.target)} · ${Math.round(r.rr * 100) / 100}R` : `TP ${p.profitTicks}t`);
  };
  const renderPrev = () => {
    const p = prev; if (!p) return;
    syncPrev(p);
    if (!p.drag) { call(p.entryL, 'setPrice', p.entry); call(p.slL, 'setPrice', p.slPx); call(p.tpL, 'setPrice', p.tpPx); }
    labelPrev();
  };
  // Returns false when the preview can't be shown; toggles it off when the same side is clicked again.
  const startPrev = async (btn, long) => {
    const same = prev && prev.btn === btn && prev.long === long;
    clearPrev(); if (same) return true;
    const c = chartFor(btn), i = c && info(c);
    if (!i?.tick || !canPreview(c)) return false;
    const bar = await lastBar(c); if (!bar) return false;
    const slT = Math.max(1, Math.round(st.unit === 'points' ? +st.stop / i.tick : +st.stop) || 20);
    const p = { btn, c, long, tick: i.tick, entry: bar[4], barT: bar[0], preview: true, drag: false };
    setBracket(p, 'sl', slT); setBracket(p, 'tp', slT * 2);
    const mk = async () => { let l = c.createOrderLine(); if (l && typeof l.then === 'function') l = await l; return l; };
    try { p.entryL = await mk(); p.slL = await mk(); p.tpL = await mk(); } catch {}
    if (!p.entryL || !p.slL || !p.tpL || popFor !== btn || prev) { for (const l of [p.entryL, p.slL, p.tpL]) call(l, 'remove'); return false; }
    const paint = (l, col, edit) => {
      for (const f of ['setLineColor', 'setBodyBorderColor', 'setBodyTextColor', 'setQuantityBackgroundColor', 'setQuantityBorderColor', 'setCancelButtonBorderColor', 'setCancelButtonIconColor']) call(l, f, col);
      call(l, 'setBodyBackgroundColor', '#1b1e24'); call(l, 'setCancelButtonBackgroundColor', '#1b1e24');
      call(l, 'setLineStyle', edit ? 2 : 0); call(l, 'setEditable', edit); call(l, 'setExtendLeft', true);
    };
    paint(p.entryL, '#4c8dff', false); paint(p.slL, '#f0616d', true); paint(p.tpL, '#3fb27f', true);
    call(p.slL, 'setCancellable', false); call(p.tpL, 'setCancellable', false);
    call(p.entryL, 'onCancel', () => { if (prev === p) clearPrev(); });
    // Reads where a line is now (also mid-drag) and updates the ticks, $ and contracts. On release a line dropped on
    // the wrong side of the market goes 1 tick away from it.
    const live = (k, settle) => {
      let px = +call(k === 'sl' ? p.slL : p.tpL, 'getPrice');
      if (!isFinite(px) || prev !== p) return;
      px = onTick(p, px);
      const key = k === 'sl' ? 'slPx' : 'tpPx';
      if (px === p[key] && !settle) return;
      p[key] = px; syncPrev(p);
      if (settle && (k === 'sl' ? p.stopTicks : p.profitTicks) < 1) setBracket(p, k, 1);
      if (k === 'sl' && p.stopTicks > 0) st.stop = st.unit === 'points' ? +num(p.stopTicks * p.tick) : p.stopTicks;
      labelPrev(); onPrev?.();
    };
    const moved = k => { live(k, true); if (k === 'sl') save(); p.drag = false; renderPrev(); };
    call(p.slL, 'onMove', () => moved('sl')); call(p.tpL, 'onMove', () => moved('tp'));
    call(p.slL, 'onMoving', () => live('sl')); call(p.tpL, 'onMoving', () => live('tp'));
    // Don't move lines under the mouse while you drag one.
    const win = iframeFor(btn)?.contentWindow;
    if (win) {
      let t = 0, poll = 0;
      // While the mouse is down, keep reading the lines in case the chart has no onMoving.
      const down = () => { clearTimeout(t); p.drag = true; clearInterval(poll); poll = setInterval(() => { live('sl'); live('tp'); }, 60); };
      const up = () => { clearTimeout(t); clearInterval(poll); live('sl'); live('tp'); t = setTimeout(() => { p.drag = false; }, 250); };
      try { win.addEventListener('pointerdown', down, true); win.addEventListener('pointerup', up, true); } catch {}
      p.unhook = () => { clearInterval(poll); try { win.removeEventListener('pointerdown', down, true); win.removeEventListener('pointerup', up, true); } catch {} };
    }
    // Follow the market.
    let polling = false;
    p.timer = setInterval(async () => {
      if (polling || prev !== p) return; polling = true;
      try { const b = await lastBar(c, p.barT); if (b && prev === p && isFinite(b[4])) { p.entry = b[4]; p.barT = b[0]; } } finally { polling = false; }
      renderPrev();
    }, 400);
    prev = p; renderPrev();
    return true;
  };

  // ---- UI ----
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let pop = null, popFor = null, timer = 0;

  const close = () => { clearPrev(); onPrev = null; pop?.remove(); pop = null; popFor = null; clearInterval(timer); timer = 0; };

  const open = btn => {
    if (popFor === btn) return close();
    close();
    popFor = btn;
    const c = () => chartFor(btn);
    const usd = el('input', { className: 'tve-rk-in', value: st.usd, inputMode: 'decimal' });
    const stop = el('input', { className: 'tve-rk-in', value: st.stop, inputMode: 'decimal' });
    const unit = el('select', { className: 'tve-rk-in tve-rk-unit' }, el('option', { value: 'ticks', textContent: 'ticks' }), el('option', { value: 'points', textContent: 'points' }));
    unit.value = st.unit;
    const pv = el('input', { className: 'tve-rk-in', inputMode: 'decimal' });
    const auto = el('input', { type: 'checkbox', checked: !!st.auto });
    const stopRow = el('div', { className: 'tve-rk-row' }, el('label', { textContent: 'Stop' }), el('div', { className: 'tve-rk-pair' }, stop, unit));
    const toolNote = el('div', { className: 'tve-rk-tool' });
    // With a market preview: its SL / TP distances in ticks, typed here or dragged on the chart.
    const slIn = el('input', { className: 'tve-rk-in', inputMode: 'numeric' }), tpIn = el('input', { className: 'tve-rk-in', inputMode: 'numeric' });
    const bracketRow = el('div', { className: 'tve-rk-row' }, el('label', { textContent: 'SL / TP' }),
      el('div', { className: 'tve-rk-pair' }, el('span', { className: 'tve-rk-sl', textContent: 'SL' }), slIn, el('span', { className: 'tve-rk-tp', textContent: 'TP' }), tpIn, el('span', { className: 'tve-rk-dim', textContent: 'ticks' })));
    const bracketNote = el('div', { className: 'tve-rk-dim tve-rk-small', textContent: 'Type ticks, or drag the dashed SL / TP lines on the chart.' });
    const res = el('div', { className: 'tve-rk-res' });
    const big = el('div', { className: 'tve-rk-big' });
    const fill = el('button', { className: 'tve-rk-btn', textContent: 'Set', title: 'Type this number into NinjaTrader’s Qty box' });
    const msg = el('div', { className: 'tve-rk-msg' });
    let msgT = 0;
    const say = (t, ok) => { msg.textContent = t; msg.classList.toggle('tve-rk-bad', !ok); clearTimeout(msgT); msgT = setTimeout(() => { msg.textContent = ''; }, ok ? 5000 : 8000); };
    const buy = el('button', { className: 'tve-rk-btn tve-rk-go tve-rk-buy', onclick: () => trade(btn, true, say) });
    const sell = el('button', { className: 'tve-rk-btn tve-rk-go tve-rk-sell', onclick: () => trade(btn, false, say) });
    const goRow = el('div', { className: 'tve-rk-gorow' }, buy, sell);
    const side = async long => {
      const ch = c();
      if (!canPreview(ch)) return draw(ch, long);
      if (!(await startPrev(btn, long))) say('Couldn’t show the preview on this chart.');
      update();
    };
    const longB = el('button', { className: 'tve-rk-btn tve-rk-long', textContent: 'Long', title: 'Show a Long market preview (click again to hide)', onclick: () => side(true) });
    const shortB = el('button', { className: 'tve-rk-btn tve-rk-short', textContent: 'Short', title: 'Show a Short market preview (click again to hide)', onclick: () => side(false) });
    const swallow = e => e.stopPropagation();
    const ticksOf = i => Math.max(1, Math.round(parseFloat(i.value) || 0));
    slIn.oninput = () => { if (!prev || prev.btn !== btn || !(parseFloat(slIn.value) > 0)) return; const t = ticksOf(slIn); setBracket(prev, 'sl', t); st.stop = st.unit === 'points' ? +num(t * prev.tick) : t; save(); renderPrev(); update(); };
    tpIn.oninput = () => { if (!prev || prev.btn !== btn || !(parseFloat(tpIn.value) > 0)) return; setBracket(prev, 'tp', ticksOf(tpIn)); renderPrev(); update(); };
    for (const i of [usd, stop, pv, slIn, tpIn]) { i.addEventListener('keydown', swallow); i.addEventListener('keyup', swallow); }

    const head = el('div', { className: 'tve-rk-head', title: 'Drag to move. Long / Short show a Market line that follows the price, with SL and TP lines. Buy / Sell set NinjaTrader’s Qty and TP/SL (in ticks) and press its own Buy / Sell: a market order. NinjaTrader keeps that TP/SL for its own buttons until you change it.' },
      el('b', { textContent: 'Risk → Contracts' }), el('button', { className: 'tve-rk-x', textContent: '×', title: 'Close', onclick: close }));
    pop = el('div', { className: 'tve-rk' }, head,
      el('div', { className: 'tve-rk-row' }, el('label', { textContent: 'Risk $' }), usd),
      el('div', { className: 'tve-rk-draw' }, el('span', { textContent: 'Market preview' }), longB, shortB),
      stopRow, bracketRow, bracketNote, toolNote,
      big, res,
      goRow, msg,
      el('div', { className: 'tve-rk-row tve-rk-gap' }, el('label', { textContent: '$ / point' }), pv),
      el('div', { className: 'tve-rk-acts' }, el('span', { className: 'tve-rk-dim', textContent: 'NinjaTrader Qty' }), fill,
        el('label', { className: 'tve-rk-auto', title: 'Keeps NinjaTrader’s Qty box at this number as you change the stop, for when you use NinjaTrader’s own Buy / Sell' }, auto, el('span', { textContent: 'Keep synced' }))));
    pop.addEventListener('pointerdown', swallow);
    pop.addEventListener('mousedown', swallow);
    document.body.append(pop);

    // Where you dragged it last, else above the button and left of the chart's price scale.
    const place = () => {
      const w = pop.offsetWidth, h = pop.offsetHeight, at = loadJ(POS_KEY, null);
      let x, y;
      if (at && isFinite(at.x) && isFinite(at.y)) { x = at.x; y = at.y; } else {
        const r = btn.getBoundingClientRect();
        x = r.right - w - 90; y = r.bottom + 6;
        if (y + h > innerHeight - 8) y = r.top - h - 6;
      }
      x = Math.min(Math.max(8, x), innerWidth - w - 8); y = Math.min(Math.max(8, y), innerHeight - h - 8);
      pop.style.left = x + 'px'; pop.style.top = y + 'px';
    };
    head.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      const ox = e.clientX - pop.offsetLeft, oy = e.clientY - pop.offsetTop;
      const mv = ev => { try { localStorage[POS_KEY] = JSON.stringify({ x: ev.clientX - ox, y: ev.clientY - oy }); } catch {} place(); };
      const up = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true);
    });

    let lastRoot = null;
    onPrev = () => update();
    const update = () => {
      if (!btn.isConnected) return close();
      const r = calc(c(), btn);
      if (r.root && r.root !== lastRoot) { lastRoot = r.root; pv.value = r.pv ? num(r.pv) : ''; pv.placeholder = `${r.root}: $ per 1.0`; }
      const pr = prev && prev.btn === btn ? prev : null;
      longB.classList.toggle('tve-rk-on', !!pr?.long); shortB.classList.toggle('tve-rk-on', !!pr && !pr.long);
      if (pr && document.activeElement !== stop) stop.value = st.stop;
      if (pr && document.activeElement !== slIn) slIn.value = pr.stopTicks;
      if (pr && document.activeElement !== tpIn) tpIn.value = pr.profitTicks;
      bracketRow.style.display = bracketNote.style.display = pr ? '' : 'none';
      stopRow.style.display = r.tool ? 'none' : '';
      const drawing = r.tool && !r.tool.preview;
      toolNote.textContent = drawing ? `Stop from your ${r.tool.long ? 'Long' : 'Short'} position drawing: ${num(r.ticks)} ticks (${num(r.ticks * r.tick)} pts). Delete the drawing to type a stop.` : '';
      toolNote.style.display = drawing ? '' : 'none';
      const t = r.tool, canGo = !r.err && t && r.qty > 0 && t.stopTicks > 0 && t.profitTicks > 0;
      goRow.style.display = canGo ? '' : 'none';
      if (canGo) {
        const f = p => (Math.round(p / r.tick) * r.tick).toFixed(Math.max(0, (String(r.tick).split('.')[1] || '').length));
        const sgn = t.long ? 1 : -1, slP = f(t.entry - sgn * t.stopTicks * r.tick), tpP = f(t.entry + sgn * t.profitTicks * r.tick);
        const lbl = `${r.qty} @ Mkt · SL ${slP} · TP ${tpP}`;
        buy.textContent = `Buy ${lbl}`; sell.textContent = `Sell ${lbl}`;
        buy.style.display = t.long ? '' : 'none'; sell.style.display = t.long ? 'none' : '';
        buy.disabled = sell.disabled = busy;
      }
      if (r.err) { big.textContent = '–'; res.textContent = r.err; fill.disabled = true; return place(); }
      big.textContent = r.qty > 0 ? `${r.qty} contract${r.qty === 1 ? '' : 's'}` : '0 contracts';
      const lines = [`${r.root}: ${num(r.ticks)} ticks × ${money(r.tick * r.pv)} = ${money(r.perContract)} per contract`];
      lines.push(r.qty > 0 ? `Risk: ${money(r.risk)} of ${money(+st.usd)}` : `1 contract risks ${money(r.perContract)}, more than ${money(+st.usd)}.`);
      if (r.rr) lines.push(`Target: ${money(r.target)} (${(Math.round(r.rr * 100) / 100)}R)`);
      res.replaceChildren(...lines.map(t => el('div', { textContent: t })));
      fill.disabled = !(r.qty > 0);
      if (st.auto && r.qty > 0) fillQty(btn, r.qty);
      place();
    };

    const num0 = v => { const n = parseFloat(String(v).replace(/[$,\s]/g, '')); return n >= 0 ? n : 0; };
    usd.oninput = () => { st.usd = num0(usd.value); save(); update(); };
    stop.oninput = () => { st.stop = num0(stop.value); save(); update(); };
    unit.onchange = () => {
      const i = info(c());
      if (i?.tick && st.stop) { st.stop = unit.value === 'points' ? +num(st.stop * i.tick) : Math.round(st.stop / i.tick); stop.value = st.stop; }
      st.unit = unit.value; save(); update();
    };
    pv.oninput = () => { if (!lastRoot) return; const n = num0(pv.value); if (n) pvMine[lastRoot] = n; else delete pvMine[lastRoot]; try { localStorage[PV_KEY] = JSON.stringify(pvMine); } catch {} update(); };
    auto.onchange = () => { st.auto = auto.checked; save(); update(); };
    fill.onclick = () => { const r = calc(c(), btn); msg.textContent = r.qty > 0 && fillQty(btn, r.qty) ? `Qty set to ${r.qty}.` : 'Couldn’t find the Qty box.'; setTimeout(() => { msg.textContent = ''; }, 2500); };

    update();
    timer = setInterval(update, 300);
  };

  document.addEventListener('pointerdown', e => { if (e.isTrusted && !busy && pop && !pop.contains(e.target) && !popFor?.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) close(); }, true);

  // The "$ Risk" button, at the end of the order bar's TIF / Add TP/SL row.
  const refresh = () => {
    const on = enabled();
    for (const tp of document.querySelectorAll('[data-testid="chart-trade-tpsl"]')) {
      const row = tp.parentElement?.parentElement;
      if (!row) continue;
      let wrap = row.querySelector(':scope > [data-tve-risk]');
      if (!on) { if (wrap) { if (popFor && wrap.contains(popFor)) close(); wrap.remove(); } continue; }
      if (wrap) continue;
      const btn = el('button', { type: 'button', className: 'strata-select-trigger strata-select-trigger--xs tve-rk-open', title: 'Risk calculator: $ risk → contracts' },
        el('span', { className: 'tve-rk-dollar', textContent: '$' }), el('span', { textContent: 'Risk' }));
      btn.addEventListener('click', e => { e.stopPropagation(); open(btn); });
      wrap = el('div', { className: 'tve-rk-wrap' }, btn);
      wrap.dataset.tveRisk = '1';
      row.append(wrap);
      // Remember the whole order bar so "Fill Qty" finds this chart's Qty box.
      const scope = row.parentElement; if (scope) scope.dataset.tveRiskScope = '1';
    }
    // Keep Auto going while the calculator is closed too.
    if (on && st.auto && !pop) {
      for (const btn of document.querySelectorAll('.tve-rk-open')) { const r = calc(chartFor(btn), btn); if (r.qty > 0 && r.tool) fillQty(btn, r.qty); }
    }
  };

  const css = document.createElement('style');
  css.textContent = `.tve-rk-wrap{flex:none;display:flex}
.tve-rk-open{width:auto!important;gap:4px;padding:0 10px!important;cursor:pointer;white-space:nowrap}
.tve-rk-dollar{font-weight:700;color:#3fb27f}
.tve-rk{position:fixed;z-index:2147483000;width:280px;padding:10px 12px;border-radius:8px;background:#1b1e24;color:#e6e8eb;border:1px solid #343944;box-shadow:0 8px 28px rgba(0,0,0,.45);font:12px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}
.tve-rk-head{display:flex;align-items:center;justify-content:space-between;margin:-10px -12px 8px;padding:8px 12px 6px;font-size:13px;cursor:move;user-select:none}
.tve-rk-dim{color:#8a8f98}.tve-rk-small{font-size:11px;margin:-2px 0 4px 72px}.tve-rk-gap{margin-top:12px}
.tve-rk-sl,.tve-rk-tp{align-self:center;font-weight:600}.tve-rk-sl{color:#f0616d}.tve-rk-tp{color:#3fb27f}
.tve-rk-pair>.tve-rk-dim{align-self:center}
.tve-rk-x{border:0;background:none;color:#8a8f98;font-size:18px;line-height:1;cursor:pointer;padding:0 2px}.tve-rk-x:hover{color:#e6e8eb}
.tve-rk-row{display:flex;align-items:center;gap:8px;margin:5px 0}
.tve-rk-row>label{width:64px;flex:none;color:#9aa0aa}
.tve-rk-pair{display:flex;gap:6px;flex:1;min-width:0}
.tve-rk-in{flex:1;min-width:0;height:26px;padding:0 8px;border:1px solid #343944;border-radius:5px;background:#12141a;color:#e6e8eb;font:inherit}
.tve-rk-in:focus{outline:none;border-color:#4c8dff}
.tve-rk-unit{flex:none;width:76px;padding:0 4px}
.tve-rk-tool{margin:5px 0;padding:6px 8px;border-radius:5px;background:rgba(76,141,255,.12);color:#b9cdf5}
.tve-rk-big{margin:10px 0 2px;font-size:20px;font-weight:700}
.tve-rk-res{color:#9aa0aa}
.tve-rk-acts{display:flex;align-items:center;gap:8px;margin-top:6px}.tve-rk-acts>.tve-rk-dim{flex:1}
.tve-rk-btn{height:26px;padding:0 10px;border:1px solid #343944;border-radius:5px;background:#252932;color:#e6e8eb;font:inherit;cursor:pointer}
.tve-rk-btn:hover:not(:disabled){background:#2e333d}.tve-rk-btn:disabled{opacity:.45;cursor:default}
.tve-rk-main{flex:1;background:#2c5fd6;border-color:#2c5fd6;font-weight:600}.tve-rk-main:hover:not(:disabled){background:#3a6ee6}
.tve-rk-auto{display:flex;align-items:center;gap:4px;color:#9aa0aa;cursor:pointer}
.tve-rk-draw{display:flex;align-items:center;gap:6px;margin:8px 0 6px;color:#9aa0aa}.tve-rk-draw span{flex:1}
.tve-rk-long{color:#3fb27f}.tve-rk-short{color:#f0616d}.tve-rk-on{border-color:currentColor;background:#2e333d}
.tve-rk-msg{min-height:0;margin-top:6px;color:#3fb27f}.tve-rk-msg:empty{display:none}.tve-rk-msg.tve-rk-bad{color:#f0a35e}
.tve-rk-gorow{display:flex;margin-top:10px}
.tve-rk-go{flex:1;height:32px;font-weight:700;border:0;color:#fff}
.tve-rk-buy{background:#1f8a5b}.tve-rk-buy:hover:not(:disabled){background:#25a06a}
.tve-rk-sell{background:#c23b47}.tve-rk-sell:hover:not(:disabled){background:#d64552}
.tve-rk-note{margin-top:8px;color:#6f7580;font-size:11px}`;
  (document.head || document.documentElement).append(css);

  setInterval(refresh, 700);
  refresh();
})();
