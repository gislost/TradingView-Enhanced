// NinjaTrader Web only, inside its TradingView chart iframe (see ninja.js). The TVE ICT indicators, worked out in
// JavaScript from the candles the chart has loaded and drawn as locked chart shapes (the Pine versions need a
// TradingView account): New Day / New Week Opening Gaps, the Opening Range Gap and the first presented FVGs.
// The shapes aren't saved with the layout and can't be selected; turning a switch off in the panel removes them.
// Only draws on the chart. Nothing here reads, places, changes or cancels orders.
(() => {
  if (window.__tveNT !== 'chart') return;
  window.__tveNtInd?.dispose?.();

  const LIST = [
    { id: 'fpfvg', group: 'First presented FVGs', label: 'FPFVG', color: '#FFC857', alpha: 0.22, about: 'First FVG in 09:30–10:00 New York. Faded with ✗ if its middle candle didn’t break the range so far.' },
    { id: 'fpdfvg', group: 'First presented FVGs', label: 'FPDFVG', color: '#FF8A3D', alpha: 0.25, about: 'First FVG in 09:30–10:00 whose middle candle is a displacement (body 1.5× the 20-candle average).' },
    { id: 'fprfvg', group: 'First presented FVGs', label: 'FPRFVG', color: '#B388FF', alpha: 0.2, about: 'First FVG the other way after the FPFVG, until 16:00.' },
    { id: 'sb', group: 'First presented FVGs', label: 'SB FPFVG', color: '#22D3EE', alpha: 0.2, about: 'First true FVG in the 10:00–11:00 Silver Bullet window.' },
    { id: 'ndog', group: 'Opening gaps', label: 'NDOG', color: '#B388FF', alpha: 0.15, about: 'New Day Opening Gap: the 17:00 close to the 18:00 open. Last 5.' },
    { id: 'nwog', group: 'Opening gaps', label: 'NWOG', color: '#FFC857', alpha: 0.2, about: 'New Week Opening Gap: Friday’s close to Sunday’s open. Last 4.' },
    { id: 'org', group: 'Opening Range Gap', label: 'ORG', color: '#4FC3F7', alpha: 0.15, about: 'Previous 16:15 close to the 09:30 open, with 25 / 50 / 75% lines. Last 3 days.' },
  ];
  const KEY = 'tveNtInd';
  let on = {};
  try { on = JSON.parse(localStorage[KEY] || '{}'); } catch {}
  const enabled = id => on[id] !== false;

  const tv = () => window.tradingViewApi;
  const chart = () => tv().activeChart();
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  // ── Candles in New York time ─────────────────────────────────────────────
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
  const cache = new Map();
  function ny(t) {
    let p = cache.get(t);
    if (p) return p;
    const o = {};
    for (const { type, value } of fmt.formatToParts(new Date(t * 1000))) o[type] = value;
    p = { date: `${o.year}-${o.month}-${o.day}`, md: `${o.month}/${o.day}`, wd: o.weekday, m: +o.hour * 60 + +o.minute, day: Date.UTC(+o.year, +o.month - 1, +o.day) / 864e5 };
    if (cache.size > 20000) cache.clear();
    cache.set(t, p);
    return p;
  }

  function candles() {
    const bars = window.chartWidget.model().model().mainSeries().bars();
    const out = [];
    for (let i = bars.firstIndex(); i <= bars.lastIndex(); i++) {
      const v = bars.valueAt(i);
      if (v && v[1] != null) out.push({ t: v[0], o: v[1], h: v[2], l: v[3], c: v[4], ...ny(v[0]) });
    }
    return out;
  }
  const intraday = () => /^\d+[ST]?$/.test(String(chart().resolution()));

  // ── The indicators ───────────────────────────────────────────────────────
  // Each returns boxes: { id, t1, t2, top, bottom, text, lines?: [fraction, style][], faded? }.
  function openingGaps(cs) {
    // Futures trade days start at 18:00 New York, so 6 hours later is the trade day's own date.
    const tradeDay = c => ny(c.t + 6 * 3600);
    const days = [], weeks = [];
    for (let i = 1; i < cs.length; i++) {
      const a = tradeDay(cs[i - 1]), b = tradeDay(cs[i]);
      if (a.date === b.date) continue;
      const box = { t1: cs[i - 1].t, t2: cs[i].t, top: Math.max(cs[i - 1].c, cs[i].o), bottom: Math.min(cs[i - 1].c, cs[i].o), lines: [[0.5, 2]] };
      if (Math.floor((a.day + 3) / 7) !== Math.floor((b.day + 3) / 7)) weeks.push({ ...box, id: 'nwog', text: `NWOG ${b.md}` });
      else days.push({ ...box, id: 'ndog', text: `NDOG ${b.md}` });
    }
    return [...days.slice(-5), ...weeks.slice(-4)];
  }

  function openingRangeGaps(cs) {
    const out = [];
    let last = null; // the last regular-session candle: its close and the date it was on
    for (const c of cs) {
      if (c.m < 570 || c.m >= 975) continue; // 09:30–16:15
      if (last && last.date !== c.date) {
        out.push({ id: 'org', t1: last.t, t2: c.t, top: Math.max(last.c, c.o), bottom: Math.min(last.c, c.o), text: `ORG ${c.md}`, lines: [[0.25, 0], [0.5, 2], [0.75, 0]] });
      }
      last = c;
    }
    return out.slice(-3);
  }

  function firstPresented(cs) {
    const out = [], byDay = new Map();
    // The forming candle can still change, so a gap only counts once its third candle has closed.
    const done = cs.slice(0, -1);
    done.forEach((c, i) => { c.i = i; });
    for (const c of done) { if (!byDay.has(c.date)) byDay.set(c.date, []); byDay.get(c.date).push(c); }
    const body = c => Math.abs(c.c - c.o);
    const gapAt = i => {
      const a = done[i - 2], b = done[i - 1], c = done[i];
      if (!a || a.date !== c.date) return null;
      if (c.l > a.h) return { bull: true, top: c.l, bottom: a.h, a, b, c };
      if (c.h < a.l) return { bull: false, top: a.l, bottom: c.h, a, b, c };
      return null;
    };
    // True gap: its middle candle breaks above (bull) or below (bear) every candle since the window opened.
    const isTrue = (g, from) => {
      const before = done.slice(0, g.b.i).filter(x => x.date === g.c.date && x.m >= from);
      return g.bull ? before.every(x => g.b.h > x.h) : before.every(x => g.b.l < x.l);
    };
    const box = (id, g, text, faded) => ({ id, t1: g.a.t, t2: g.c.t, top: g.top, bottom: g.bottom, text, lines: [[0.5, 2]], faded });
    for (const day of [...byDay.values()].slice(-5)) {
      const wd = day[0].wd;
      const inWin = (c, from, to) => c.m >= from && c.m < to;
      let fp = null, fpd = null, fpr = null, sb = null;
      for (const c of day) {
        const g = gapAt(c.i);
        if (!g) continue;
        if (inWin(g.a, 570, 600) && inWin(c, 570, 600)) {
          if (!fp) fp = g;
          if (!fpd) {
            const prev = done.slice(Math.max(0, g.b.i - 20), g.b.i);
            const avg = prev.reduce((s, x) => s + body(x), 0) / (prev.length || 1);
            if (prev.length && body(g.b) >= 1.5 * avg) fpd = g;
          }
        }
        if (fp && !fpr && c.i > fp.c.i && g.bull !== fp.bull && c.m < 960) fpr = g;
        if (!sb && inWin(g.a, 600, 660) && inWin(c, 600, 660) && isTrue(g, 600)) sb = g;
      }
      if (fp) { const ok = isTrue(fp, 570); out.push(box('fpfvg', fp, `FPFVG ${wd}${ok ? '' : ' ✗'}`, !ok)); }
      if (fpd) out.push(box('fpdfvg', fpd, `FPDFVG ${wd}`));
      if (fpr) out.push(box('fprfvg', fpr, `FPRFVG ${wd}`));
      if (sb) out.push(box('sb', sb, `SB FPFVG ${wd}`));
    }
    return out;
  }

  // ── Drawing ──────────────────────────────────────────────────────────────
  const OPTS = { lock: true, disableSelection: true, disableSave: true, disableUndo: true, showInObjectsTree: false };
  let ids = [], drawn = '', gen = 0;

  function clear() {
    gen++;
    for (const id of ids) try { chart().removeEntity(id, { disableUndo: true }); } catch {}
    ids = []; drawn = '';
  }

  function add(p) {
    const my = gen;
    const keep = id => {
      if (id == null) return;
      if (my === gen) ids.push(id);
      else try { chart().removeEntity(id, { disableUndo: true }); } catch {}
    };
    // The library returns the id, or a promise of it in some versions.
    if (typeof p?.then === 'function') p.then(keep, () => {}); else keep(p);
  }

  function draw(boxes) {
    const c = chart();
    for (const b of boxes) {
      const d = LIST.find(x => x.id === b.id);
      const a = b.faded ? d.alpha / 2.5 : d.alpha, line = b.faded ? rgba(d.color, 0.45) : d.color;
      add(c.createMultipointShape([{ time: b.t1, price: b.top }, { time: b.t2, price: b.bottom }], { ...OPTS, shape: 'rectangle', text: b.text, overrides: {
        backgroundColor: rgba(d.color, a), color: rgba(d.color, b.faded ? 0.3 : 0.6), linewidth: 1, extendRight: true, fillBackground: true,
        showLabel: true, textColor: line, horzLabelsAlign: 'right', vertLabelsAlign: 'middle', fontSize: 11, bold: false, italic: false,
      } }));
      for (const [f, style] of b.lines || []) {
        const price = b.bottom + (b.top - b.bottom) * f;
        add(c.createMultipointShape([{ time: b.t1, price }, { time: b.t2, price }], { ...OPTS, shape: 'trend_line', overrides: {
          linecolor: line, linestyle: style, linewidth: 1, extendRight: true, showLabel: false,
        } }));
      }
    }
  }

  // Works the boxes out again every few seconds and only redraws when they changed (a new day, another
  // interval or symbol, more history loaded), or when the chart dropped the shapes.
  function update() {
    if (!tv()?.activeChart || !window.chartWidget) return;
    let boxes = [];
    if (LIST.some(x => enabled(x.id)) && intraday()) {
      const cs = candles();
      boxes = [...openingGaps(cs), ...openingRangeGaps(cs), ...firstPresented(cs)].filter(b => enabled(b.id));
    }
    const sig = JSON.stringify(boxes);
    let missing = false;
    try { missing = ids.length > 0 && !chart().getShapeById(ids[0]); } catch { missing = true; }
    if (sig === drawn && !missing) return;
    clear();
    drawn = sig;
    draw(boxes);
  }
  const run = () => { try { update(); } catch (e) { console.warn('[tve-ind]', e); } };
  const timer = setInterval(run, 3000);

  window.__tveNtInd = {
    list: LIST,
    get: enabled,
    set(id, v) { on[id] = !!v; try { localStorage[KEY] = JSON.stringify(on); } catch {} drawn = '\0'; run(); },
    refresh: () => { drawn = '\0'; run(); },
    dispose() { clearInterval(timer); clear(); },
  };
})();
