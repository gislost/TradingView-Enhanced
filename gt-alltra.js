// Browser extension, content script on alltra.app. Adds a "GrayTrading" button to Alltra's optimizer
// pages that records the trades you took there (entry, stop, exit, R and a candle chart, read from Alltra's
// own data) or sends the chart as a screenshot into a GrayTrading backtest session, and, the first time you open an Alltra optimizer session, offers to create a matching
// GrayTrading session and link the two. All GrayTrading calls go through the background worker
// (ext-background.js, gt-api.js), which sends them to the server address you set in the extension's
// settings, with your own signed-in session there. With no address set, nothing is sent and the card says so.
(() => {
  if (window.top !== window || window.__gtAlltra) return;
  window.__gtAlltra = true;

  const send = msg => chrome.runtime.sendMessage(msg).then(r => {
    if (r?.error) throw Object.assign(new Error(r.error), { status: r.status, code: r.code });
    return r;
  });
  const get = async k => (await chrome.storage.local.get(k))[k];
  const set = (k, v) => chrome.storage.local.set({ [k]: v });

  // The server address (set on the extension's settings page), kept current for links and messages.
  let srv = null;
  get('gtServer').then(v => { srv = v || null; });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.gtServer) srv = c.gtServer.newValue || null; });
  const srvHost = () => { try { return new URL(srv).host; } catch { return 'your server'; } };
  const openSettings = text => h('a', { href: '#', textContent: text, onclick: ev => { ev.preventDefault(); send({ type: 'gt-options' }).catch(() => {}); } });
  // Errors that mean the address isn't set, or the browser hasn't allowed access to it.
  const setupErr = e => e?.code === 'no-server' || e?.code === 'no-access';

  // The Alltra session the page is on. Every session opens at the same address (/optimizer/sessions/studio),
  // so the session is read from what Alltra keeps in this site's localStorage: `optimizer:current-session`
  // ({ sessionId, name, symbol, ... }). Only the studio (chart) page counts, not the session list.
  const readJson = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const onStudio = () => /^\/optimizer\/sessions\/studio\/?$/i.test(location.pathname);
  const onOptimizer = () => /^\/optimizer(\/|$)/i.test(location.pathname);
  const current = () => { const c = readJson('optimizer:current-session'); return c && typeof c.sessionId === 'string' ? c : null; };
  function alltraSession() {
    return onStudio() ? current()?.sessionId || null : null;
  }
  const sessionName = () => String(current()?.name || 'Alltra session').slice(0, 80);
  const guessInstrument = () => String(current()?.symbol || '').slice(0, 30);

  // ---- trades taken in the session: Alltra's ledger, `optimizer:ledger:<sessionId>` ----
  // Each: { key, symbol, side (1 long, -1 short), qty, entryTime, entryPrice, exitTime, exitPrice, exitReason,
  // initialStopPrice, riskPts, points, ... }, times in epoch seconds. Newest first here.
  function ledger() {
    const id = alltraSession();
    const list = id ? readJson(`optimizer:ledger:${id}`) : null;
    return (Array.isArray(list) ? list : [])
      .filter(t => t && Number.isFinite(+t.entryTime) && Number.isFinite(+t.entryPrice) && Number.isFinite(+t.exitTime) && Number.isFinite(+t.exitPrice))
      .sort((x, y) => y.exitTime - x.exitTime);
  }
  const tradeR = t => {
    const risk = +t.riskPts || Math.abs(+t.entryPrice - +t.initialStopPrice);
    const pts = Number.isFinite(+t.points) ? +t.points : (t.side < 0 ? t.entryPrice - t.exitPrice : t.exitPrice - t.entryPrice);
    return risk > 0 ? Math.round(pts / risk * 100) / 100 : null;
  };
  // New York date of a time, as YYYY-MM-DD.
  // Alltra's times are New York wall-clock time written as if it were UTC (09:30 open = 09:30Z), and so are
  // GrayTrading's charts, so they're read back in UTC: no time-zone shift.
  const nyDate = sec => new Date(sec * 1000).toLocaleDateString('en-CA', { timeZone: 'UTC' });
  const nyTime = sec => new Date(sec * 1000).toLocaleString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  // ...but GrayTrading's charts store real UTC and show it in New York time, so the chart gets real UTC.
  const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const nyOff = t => { const p = Object.fromEntries(nyFmt.formatToParts(new Date(t * 1000)).map(x => [x.type, +x.value]));
    return (Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) / 1000) - t; };
  const realUtc = w => w - nyOff(w + 5 * 3600);
  const tradeLabel = t => {
    const r = tradeR(t);
    return `${nyTime(t.entryTime)} · ${t.side < 0 ? 'Short' : 'Long'} ${t.symbol || ''} · ${r == null ? '?' : `${r > 0 ? '+' : ''}${r}R`}`;
  };

  // Candles around a trade from Alltra's own chart data (the same requests its chart makes): 1-minute bars
  // from 3 hours before the entry to 1 hour after the exit. Returns { t, o, h, l, c, v } columns.
  const BEFORE = 3 * 3600, AFTER = 3600, TF = '1m', TF_S = 60, MAX_BARS = 6000;
  async function candles(symbol, from, to) {
    const t = [], o = [], hi = [], lo = [], c = [], v = [];
    let after = from - TF_S;
    for (let i = 0; i < 12 && t.length < MAX_BARS; i++) {
      const q = new URLSearchParams({ mode: 'more', symbol, tf: TF, base: '1', after: String(after), count: '1500', fv: '13' });
      const res = await fetch(`/api/proxy/v1/backtest-data/candles?${q}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Alltra's candle data said ${res.status}`);
      const data = await res.json();
      const bars = Array.isArray(data.bars) ? data.bars : [];
      let last = after;
      for (const b of bars) {
        const bt = +b[0];
        if (!(bt > after) || bt < from || bt > to) { if (bt > last) last = bt; continue; }
        if (t.length && bt <= t[t.length - 1]) continue;
        t.push(bt); o.push(+b[1]); hi.push(+b[2]); lo.push(+b[3]); c.push(+b[4]); v.push(+b[5] || 0);
        last = bt;
      }
      if (!bars.length || data.done || last >= to || last <= after) break;
      after = last;
    }
    return { t, o, h: hi, l: lo, c, v };
  }

  // Uploads the trade's candles and marks as a GrayTrading chart; returns its key.
  async function tradeChart(tr) {
    const symbol = tr.symbol || guessInstrument();
    const k = await candles(symbol, tr.entryTime - BEFORE, tr.exitTime + AFTER);
    if (k.t.length < 2) throw new Error("Alltra didn't return candles for this trade.");
    const dir = tr.side < 0 ? 'short' : 'long';
    k.t = k.t.map(realUtc);
    const marks = [
      { k: 'entry', t: realUtc(tr.entryTime), p: tr.entryPrice },
      { k: 'exit', t: realUtc(tr.exitTime), p: tr.exitPrice },
    ];
    if (Number.isFinite(+tr.initialStopPrice)) marks.push({ k: 'level', p: +tr.initialStopPrice, c: 'down', l: 'Stop' });
    const out = await send({ type: 'gt-chart', chart: {
      interval: TF, symbol, instrument: symbol, date: nyDate(tr.entryTime), candles: k, marks,
      entry: tr.entryPrice, exit: tr.exitPrice, direction: dir,
    } });
    return out.chart.key;
  }

  // ---- screenshot: the chart canvases, drawn into one image where they sit on screen ----
  function canvasesIn(doc, dx = 0, dy = 0, out = []) {
    for (const c of doc.querySelectorAll('canvas')) {
      const r = c.getBoundingClientRect();
      if (r.width >= 40 && r.height >= 40 && getComputedStyle(c).visibility !== 'hidden') out.push({ c, x: r.left + dx, y: r.top + dy, w: r.width, h: r.height });
    }
    for (const f of doc.querySelectorAll('iframe')) {
      try { const r = f.getBoundingClientRect(); if (f.contentDocument) canvasesIn(f.contentDocument, dx + r.left, dy + r.top, out); } catch {}
    }
    return out;
  }
  async function chartShot() {
    const list = canvasesIn(document);
    if (!list.length) return null;
    // The area the canvases cover, clipped to the window.
    const x0 = Math.max(0, Math.min(...list.map(l => l.x))), y0 = Math.max(0, Math.min(...list.map(l => l.y)));
    const x1 = Math.min(innerWidth, Math.max(...list.map(l => l.x + l.w))), y1 = Math.min(innerHeight, Math.max(...list.map(l => l.y + l.h)));
    if (x1 - x0 < 100 || y1 - y0 < 100) return null;
    const dpr = devicePixelRatio || 1;
    const out = document.createElement('canvas');
    out.width = Math.round((x1 - x0) * dpr); out.height = Math.round((y1 - y0) * dpr);
    const g = out.getContext('2d');
    // The chart's background, so transparent layers don't come out black.
    let bg = '#131722';
    for (let el = list[0].c; el && el.nodeType === 1; el = el.parentElement) {
      const b = getComputedStyle(el).backgroundColor;
      if (b && !/rgba?\(0, 0, 0, 0\)|transparent/.test(b)) { bg = b; break; }
    }
    g.fillStyle = bg; g.fillRect(0, 0, out.width, out.height);
    for (const l of list) g.drawImage(l.c, (l.x - x0) * dpr, (l.y - y0) * dpr, l.w * dpr, l.h * dpr);
    try { return out.toDataURL('image/png'); } catch { return null; } // a canvas from another site can't be read
  }
  // The chart image, else a screenshot of the visible tab taken by the background worker.
  async function screenshot() {
    const shot = await chartShot();
    if (shot) return shot;
    ui.hide();
    await new Promise(r => setTimeout(r, 80));
    try { return (await send({ type: 'gt-capture' })).url; } finally { ui.show(); }
  }

  // ---- styles ----
  const css = `
  #gt-root{position:fixed;right:16px;bottom:16px;z-index:2147483646;font:13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#e6e8ee}
  #gt-root *{box-sizing:border-box;font:inherit}
  #gt-fab{display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;border:1px solid #2f3545;background:#1b1f2b;color:#e6e8ee;cursor:pointer;box-shadow:0 4px 18px #0006}
  #gt-fab:hover{background:#242a39}
  #gt-fab b{color:#7aa2ff}
  .gt-card{position:absolute;right:0;bottom:46px;width:300px;padding:12px;border-radius:12px;border:1px solid #2f3545;background:#161a24;box-shadow:0 10px 30px #0008}
  .gt-card h4{margin:0 0 8px;font-weight:600;font-size:13px}
  .gt-row{display:flex;gap:6px;margin:6px 0;align-items:center}
  .gt-card select,.gt-card input{flex:1;min-width:0;padding:6px 8px;border-radius:7px;border:1px solid #2f3545;background:#0f121a;color:#e6e8ee}
  .gt-btn{padding:6px 10px;border-radius:7px;border:1px solid #2f3545;background:#222838;color:#e6e8ee;cursor:pointer}
  .gt-btn:hover{background:#2b3245}
  .gt-btn[disabled]{opacity:.5;cursor:default}
  .gt-btn.on{border-color:#7aa2ff;background:#26314d}
  .gt-win{background:#173a2a;border-color:#1f6b46}.gt-loss{background:#3d1d22;border-color:#7a2f39}
  .gt-pri{background:#2d4ea8;border-color:#3d63c9}
  .gt-grow{flex:1}
  .gt-msg{margin-top:6px;min-height:16px;color:#9aa3b5;font-size:12px}
  .gt-msg.err{color:#ff8a8a}.gt-msg.ok{color:#7ee0a5}
  .gt-x{position:absolute;top:6px;right:8px;border:0;background:none;color:#9aa3b5;cursor:pointer;font-size:15px}
  .gt-small{font-size:12px;color:#9aa3b5}
  .gt-card a{color:#7aa2ff}
  #gt-root.gt-rail{bottom:auto;top:64px}
  #gt-root.gt-rail #gt-fab{display:none}
  #gt-root.gt-rail .gt-card{bottom:auto;top:0;max-height:calc(100vh - 80px);overflow:auto}`;

  // ---- UI ----
  const h = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    for (const k of kids.flat()) if (k != null) e.append(k);
    return e;
  };
  const root = h('div', { id: 'gt-root' });
  const fab = h('button', { id: 'gt-fab', title: 'Send this chart as a trade to your GrayTrading backtest session' }, h('b', { textContent: '◆' }), 'GrayTrading');
  root.append(h('style', { textContent: css }), fab);
  let card = null;
  const ui = {
    hide: () => { root.style.visibility = 'hidden'; },
    show: () => { root.style.visibility = ''; },
    close: () => { card?.remove(); card = null; },
  };
  const mount = () => { if (!root.isConnected && document.body) document.body.append(root); };

  function signInMsg(el, e) {
    el.className = 'gt-msg err';
    el.replaceChildren();
    if (e.code === 'no-server') el.append('Set your GrayTrading server address first: ', openSettings('open the settings'), ', then try again.');
    else if (e.code === 'no-access') el.append(`Let the extension reach ${srvHost()} first: `, openSettings('open the settings'), ' and press Allow access.');
    else if (e.status === 401 && srv) el.append(`Sign in to ${srvHost()} first: `, h('a', { href: `${srv}/`, target: '_blank', textContent: `open ${srvHost()}` }), ', then try again.');
    else el.textContent = e.message;
  }

  async function sessionsSelect(selected) {
    const list = await send({ type: 'gt-sessions' });
    const sel = h('select');
    for (const b of list.sessions) sel.append(h('option', { value: b.id, textContent: `${b.name}${b.instrument ? ` · ${b.instrument}` : ''}`, selected: b.id === +selected }));
    return { sel, list: list.sessions };
  }

  // The send card: session, direction, result.
  async function openSend() {
    if (card?.dataset.kind === 'send') return ui.close();
    ui.close();
    const msg = h('div', { className: 'gt-msg', textContent: 'Loading your sessions…' });
    card = h('div', { className: 'gt-card' }, h('button', { className: 'gt-x', textContent: '✕', onclick: ui.close }), h('h4', { textContent: 'Send to GrayTrading backtest' }), msg, autoRow(), zoomRow());
    card.dataset.kind = 'send';
    root.append(card);
    const aId = alltraSession();
    const links = (await get('gtAlltraLinks')) || {};
    const form = (await get('gtForm')) || {};
    let sel;
    try {
      ({ sel } = await sessionsSelect(links[aId] || await get('gtSession')));
    } catch (e) { return signInMsg(msg, e); }
    if (!sel.options.length) {
      msg.textContent = 'No backtest sessions yet. ';
      msg.append(h('a', { href: '#', textContent: 'Create one for this page', onclick: ev => { ev.preventDefault(); ui.close(); openLink(true); } }));
      return;
    }
    let dir = form.dir === 'short' ? 'short' : 'long';
    const long = h('button', { className: 'gt-btn gt-grow', textContent: 'Long' });
    const short = h('button', { className: 'gt-btn gt-grow', textContent: 'Short' });
    const paint = () => { long.classList.toggle('on', dir === 'long'); short.classList.toggle('on', dir === 'short'); };
    long.onclick = () => { dir = 'long'; paint(); };
    short.onclick = () => { dir = 'short'; paint(); };
    paint();
    const setup = h('input', { placeholder: 'Strategy (optional)', value: form.setup || '', maxLength: 40 });
    const winR = h('input', { type: 'number', step: '0.1', min: '0.1', value: (form.winR && form.winR[form.setup || '']) || 2, title: 'R for a win', style: 'flex:0 0 64px' });
    const r = h('input', { type: 'number', step: '0.1', placeholder: 'R', title: 'Custom R (e.g. 1.5 or -0.5)', style: 'flex:0 0 64px' });
    const note = h('input', { placeholder: 'Note (optional)', maxLength: 2000 });
    const btns = [];
    const go = async res => {
      const rv = res === 'win' ? +winR.value || 2 : res === 'loss' ? -1 : res === 'be' ? 0 : +r.value;
      if (res === 'custom' && (r.value === '' || !Number.isFinite(rv))) { msg.className = 'gt-msg err'; msg.textContent = 'Type an R first.'; return; }
      btns.forEach(b => (b.disabled = true));
      msg.className = 'gt-msg'; msg.textContent = 'Taking the screenshot…';
      try {
        const shot = await screenshot();
        msg.textContent = 'Sending…';
        const s = setup.value.trim();
        const wr = { ...(form.winR || {}), [s]: +winR.value || 2 };
        await set('gtForm', { ...form, dir, setup: s, winR: wr });
        const out = await send({ type: 'gt-log', session: +sel.value, shots: shot ? [shot] : [],
          trade: { direction: dir, r: rv, setup: s, tags: form.tags || [], note: note.value, date: new Date().toLocaleDateString('en-CA') } });
        if (aId) await set('gtAlltraLinks', { ...links, [aId]: +sel.value });
        msg.className = 'gt-msg ok';
        msg.replaceChildren(`Logged ${rv > 0 ? '+' : ''}${rv}R${shot ? ' with the chart' : ''}. `, h('a', { href: out.url, target: '_blank', textContent: 'Open ↗' }));
        note.value = ''; r.value = '';
      } catch (e) { signInMsg(msg, e); }
      btns.forEach(b => (b.disabled = false));
    };
    btns.push(
      h('button', { className: 'gt-btn gt-grow gt-win', textContent: 'Win', onclick: () => go('win') }),
      h('button', { className: 'gt-btn gt-grow gt-loss', textContent: 'Loss', onclick: () => go('loss') }),
      h('button', { className: 'gt-btn gt-grow', textContent: 'BE', onclick: () => go('be') }),
      h('button', { className: 'gt-btn gt-pri', textContent: 'Log R', onclick: () => go('custom') }),
    );
    // Record a trade taken in this Alltra session: its prices, R and candle chart, read from Alltra's data.
    const trades = ledger().slice(0, 40);
    let rec = null;
    if (trades.length) {
      const done = (await get('gtAlltraDone')) || {};
      const pickT = h('select', { title: 'A trade from this Alltra session' });
      const fill = () => pickT.replaceChildren(...trades.map((t, i) => h('option', { value: String(i), textContent: `${typeof done[t.key] === 'number' ? '✓ ' : ''}${tradeLabel(t)}` })));
      fill();
      const withShot = h('input', { type: 'checkbox', checked: true, style: 'flex:0 0 auto' });
      const recBtn = h('button', { className: 'gt-btn gt-pri', textContent: 'Record trade' });
      recBtn.onclick = async () => {
        const tr0 = trades[+pickT.value];
        if (tr0 && tradeR(tr0) != null && (!done[tr0.key] || confirm('This trade was already recorded. Record it again?'))) {
          recBtn.disabled = true; btns.forEach(b => (b.disabled = true));
          msg.className = 'gt-msg';
          try {
            const s = setup.value.trim();
            await set('gtForm', { ...form, setup: s });
            const out = await recordTrade(tr0, +sel.value, { setup: s, tags: form.tags || [], note: note.value, shot: withShot.checked, say: t => (msg.textContent = t) });
            Object.assign(done, (await get('gtAlltraDone')) || {});
            fill(); pickT.value = String(trades.indexOf(tr0));
            msg.className = 'gt-msg ok';
            msg.replaceChildren(`Recorded ${out.r > 0 ? '+' : ''}${out.r}R with the chart. `, h('a', { href: out.url, target: '_blank', textContent: 'Open ↗' }));
            note.value = '';
          } catch (e) { signInMsg(msg, e); }
          recBtn.disabled = false; btns.forEach(b => (b.disabled = false));
          return;
        }
        if (tr0 && tradeR(tr0) == null) { msg.className = 'gt-msg err'; msg.textContent = "This trade has no stop, so its R can't be worked out."; }
      };
      rec = h('div', {},
        h('div', { className: 'gt-small', textContent: 'Trades you took in this Alltra session' }),
        h('div', { className: 'gt-row' }, pickT),
        h('div', { className: 'gt-row' }, h('label', { className: 'gt-small gt-grow', style: 'display:flex;gap:6px;align-items:center' }, withShot, 'with a screenshot'), recBtn),
        h('div', { className: 'gt-small', style: 'margin:8px 0 2px;border-top:1px solid #2f3545;padding-top:8px', textContent: 'Or log this chart by hand' }));
    }
    msg.textContent = '';
    card.insertBefore(h('div', {},
      h('div', { className: 'gt-row' }, sel),
      rec,
      h('div', { className: 'gt-row' }, long, short),
      h('div', { className: 'gt-row' }, setup, h('span', { className: 'gt-small', textContent: 'win' }), winR),
      h('div', { className: 'gt-row' }, note),
      h('div', { className: 'gt-row' }, btns[0], btns[1], btns[2]),
      h('div', { className: 'gt-row' }, r, btns[3]),
    ), msg);
  }

  // The link card: create a matching GrayTrading session, or link one you already have.
  async function openLink(manual = false) {
    const aId = alltraSession();
    if (!aId && !manual) return;
    ui.close();
    const msg = h('div', { className: 'gt-msg' });
    const name = h('input', { value: sessionName(), maxLength: 80, placeholder: 'Session name' });
    const inst = h('input', { value: guessInstrument(), maxLength: 30, placeholder: 'Instrument', style: 'flex:0 0 90px' });
    const create = h('button', { className: 'gt-btn gt-pri gt-grow', textContent: 'Create on GrayTrading' });
    const later = h('button', { className: 'gt-btn', textContent: 'Not now' });
    const never = h('a', { href: '#', textContent: "Don't ask for this session" });
    const pick = h('div', { className: 'gt-row' });
    card = h('div', { className: 'gt-card' },
      h('button', { className: 'gt-x', textContent: '✕', onclick: () => { ui.close(); } }),
      h('h4', { textContent: 'Create a matching GrayTrading session?' }),
      h('div', { className: 'gt-small', textContent: 'Trades you send from this Alltra session will go into it.' }),
      h('div', { className: 'gt-row' }, name, inst),
      h('div', { className: 'gt-row' }, create, later),
      pick, msg,
      aId ? h('div', { className: 'gt-small' }, never) : null);
    root.append(card);
    const thisCard = card;
    let busy = false;
    const dismiss = async () => { if (aId) await set('gtAlltraAsked', { ...((await get('gtAlltraAsked')) || {}), [aId]: true }); ui.close(); };
    later.onclick = () => { asked.add(aId); ui.close(); };
    never.onclick = ev => { ev.preventDefault(); dismiss(); };
    create.onclick = async () => {
      busy = true; create.disabled = true; msg.className = 'gt-msg'; msg.textContent = 'Creating…';
      try {
        const out = await send({ type: 'gt-create', name: name.value.trim() || 'Alltra session', instrument: inst.value.trim(),
          notes: aId ? `Alltra optimizer session "${sessionName()}" (${aId})` : '' });
        if (aId) await set('gtAlltraLinks', { ...((await get('gtAlltraLinks')) || {}), [aId]: out.session.id });
        await dismiss();
        flash(`Created "${out.session.name}" on GrayTrading and linked it.`, out.url);
      } catch (e) { create.disabled = false; signInMsg(msg, e); } finally { busy = false; }
    };
    // With no server address there's nowhere to create it yet: say so and link to the settings. The card
    // checks again when the address is saved and when you come back to this tab (after allowing access).
    async function fill() {
      if (card !== thisCard) { if (linkWatch === fill) linkWatch = null; return; }
      if (busy) return;
      pick.replaceChildren();
      msg.className = 'gt-msg';
      msg.replaceChildren();
      if (!(await get('gtServer'))) {
        create.disabled = true;
        msg.append('No GrayTrading server address is set yet. ', openSettings('Add it in the settings'), ', then come back here to create the session.');
        return;
      }
      create.disabled = false;
      // Link one you already have instead.
      try {
        const { sel, list } = await sessionsSelect(null);
        if (card !== thisCard || !list.length) return;
        sel.prepend(h('option', { value: '', textContent: 'Or link an existing session…', selected: true }));
        sel.onchange = async () => {
          if (!sel.value) return;
          if (aId) await set('gtAlltraLinks', { ...((await get('gtAlltraLinks')) || {}), [aId]: +sel.value });
          await dismiss();
          flash(`Linked to "${sel.selectedOptions[0].textContent}".`);
        };
        pick.replaceChildren(sel);
      } catch (e) { if (e.status === 401 || setupErr(e)) signInMsg(msg, e); }
    }
    linkWatch = fill;
    await fill();
  }
  // The open link card's refresh (see fill above), run when the address changes or the tab is shown again.
  let linkWatch = null;
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.gtServer) linkWatch?.(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) linkWatch?.(); });

  function flash(text, url, extra = null) {
    ui.close();
    card = h('div', { className: 'gt-card' }, h('button', { className: 'gt-x', textContent: '✕', onclick: ui.close }),
      h('div', { className: 'gt-msg ok' }, text, url ? ' ' : null, url ? h('a', { href: url, target: '_blank', textContent: 'Open ↗' }) : null,
        extra ? ' ' : null, extra));
    root.append(card);
    setTimeout(() => { if (card && card.textContent.includes(text)) ui.close(); }, 5000);
  }

  // TradingView-style scroll zoom (alltra-zoom.js does the work in the page): on unless switched off.
  const zoomOn = v => { document.documentElement.dataset.tveTvZoom = v === false ? '0' : '1'; };
  get('alltraTvZoom').then(zoomOn);
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.alltraTvZoom) zoomOn(c.alltraTvZoom.newValue); });
  const zoomRow = () => {
    const box = h('input', { type: 'checkbox', checked: document.documentElement.dataset.tveTvZoom !== '0', onchange: () => set('alltraTvZoom', box.checked) });
    box.style.flex = '0 0 auto';
    return h('label', { className: 'gt-row gt-small', title: 'Scrolling over the chart zooms from its right edge, like TradingView, instead of around the mouse' }, box, 'TradingView-style scroll zoom');
  };

  // Log one Alltra trade into a GrayTrading session: prices, R, its 1-minute candle chart and (optionally)
  // a screenshot. Remembered in gtAlltraDone so it isn't sent twice. Returns { id, r, url }.
  async function recordTrade(tr, session, { setup = '', tags = [], note = '', shot = true, say = () => {} } = {}) {
    const r = tradeR(tr);
    if (r == null) throw new Error("This trade has no stop, so its R can't be worked out.");
    say('Reading the candles…');
    const chart = await tradeChart(tr);
    let img = null;
    if (shot) { say('Taking the screenshot…'); img = await screenshot().catch(() => null); }
    say('Sending…');
    const trade = { direction: tr.side < 0 ? 'short' : 'long', r, setup, tags, note,
      date: nyDate(tr.entryTime), entry: tr.entryPrice, stop: tr.initialStopPrice, exit: tr.exitPrice, chart };
    const out = await send({ type: 'gt-log', session, shots: img ? [img] : [], trade });
    await set('gtAlltraDone', { ...((await get('gtAlltraDone')) || {}), [tr.key]: session });
    const aId = alltraSession();
    if (aId) await set('gtAlltraLinks', { ...((await get('gtAlltraLinks')) || {}), [aId]: session });
    return { id: out.id, r, url: out.url, trade };
  }

  // ---- auto-send: each trade is sent to the linked GrayTrading session when it closes ----
  // Alltra adds a trade to its ledger when the position closes (open positions aren't stored anywhere
  // the page can read), so that is when it goes. Only trades closed after auto-send first saw the session
  // count (gtAlltraSince), so switching it on doesn't send a session's old trades. Off: alltraAuto = false.
  let autoBusy = false, setupWarned = false;
  const journalQueue = [];
  async function autoSend() {
    const aId = alltraSession();
    if (autoBusy || !aId || !srv || (await get('alltraAuto')) === false) return;
    const session = ((await get('gtAlltraLinks')) || {})[aId];
    if (!session) return; // not linked yet: the create prompt asks first
    const since = (await get('gtAlltraSince')) || {};
    const list = ledger();
    const newest = list.length ? +list[0].exitTime : 0;
    if (since[aId] == null) { await set('gtAlltraSince', { ...since, [aId]: newest }); return; }
    const done = (await get('gtAlltraDone')) || {};
    const fresh = list.filter(t => +t.exitTime > since[aId] && !done[t.key] && tradeR(t) != null).reverse();
    if (!fresh.length) return;
    autoBusy = true;
    const form = (await get('gtForm')) || {};
    try {
      for (const tr of fresh) {
        try {
          const out = await recordTrade(tr, session, { setup: form.setup || '', tags: form.tags || [] });
          journalQueue.push({ tr, ...out });
        } catch (e) {
          // Not set up, or signed out: stop here and try again later; these trades aren't marked as failed.
          if (setupErr(e)) {
            if (!setupWarned) { setupWarned = true; flash(`Trades can't be sent yet: ${e.message}`, null, openSettings('Open the settings')); }
            break;
          }
          if (e.status === 401) { flash(`Sign in to ${srvHost()} so trades can be sent.`, `${srv}/`); break; }
          // Don't retry a trade GrayTrading refused (e.g. the session is full) every second.
          await set('gtAlltraDone', { ...((await get('gtAlltraDone')) || {}), [tr.key]: 'failed' });
          flash(`Couldn't send the ${tradeLabel(tr)} trade: ${e.message}`);
        }
      }
      await set('gtAlltraSince', { ...((await get('gtAlltraSince')) || {}), [aId]: Math.max(newest, since[aId]) });
    } finally { autoBusy = false; }
    nextJournal();
  }

  // ---- journal prompt after a trade is sent: the note goes on the GrayTrading trade ----
  function nextJournal() {
    if (card || !journalQueue.length) return;
    const j = journalQueue.shift();
    const setupIn = h('input', { placeholder: 'Setup (e.g. FVG retest)', value: j.trade.setup || '', maxLength: 40 });
    const text = h('textarea', { rows: 5, maxLength: 2000, placeholder: 'Why did you take it? What did price do, what did you do well, and what would you do differently?' });
    text.style.cssText = 'flex:1;min-width:0;resize:vertical;padding:6px 8px;border-radius:7px;border:1px solid #2f3545;background:#0f121a;color:#e6e8ee';
    const msg = h('div', { className: 'gt-msg' });
    const saveBtn = h('button', { className: 'gt-btn gt-pri gt-grow', textContent: 'Save to journal' });
    const close = () => { ui.close(); setTimeout(nextJournal, 300); };
    saveBtn.onclick = async () => {
      if (!j.id) { msg.className = 'gt-msg err'; msg.textContent = 'GrayTrading did not say which trade this is. Add the note there.'; return; }
      saveBtn.disabled = true; msg.className = 'gt-msg'; msg.textContent = 'Saving…';
      try {
        const s = setupIn.value.trim();
        await send({ type: 'gt-update', id: j.id, trade: { ...j.trade, setup: s, note: text.value.trim() } });
        if (s) await set('gtForm', { ...((await get('gtForm')) || {}), setup: s });
        flash('Saved to the trade.', j.url);
        setTimeout(nextJournal, 5200);
      } catch (e) { signInMsg(msg, e); saveBtn.disabled = false; }
    };
    ui.close();
    card = h('div', { className: 'gt-card' }, h('button', { className: 'gt-x', textContent: '✕', onclick: close }),
      h('h4', { textContent: `${j.r > 0 ? 'Win' : j.r < 0 ? 'Loss' : 'Break-even'}: ${tradeLabel(j.tr)}` }),
      h('div', { className: 'gt-small' }, 'Sent to GrayTrading with its chart. ', h('a', { href: j.url, target: '_blank', textContent: 'Open ↗' }), ' Write about it while it\'s fresh:'),
      h('div', { className: 'gt-row' }, setupIn),
      h('div', { className: 'gt-row' }, text),
      h('div', { className: 'gt-row' }, saveBtn, h('button', { className: 'gt-btn', textContent: 'Skip', onclick: close })),
      msg);
    card.dataset.kind = 'journal';
    root.append(card);
    text.focus();
  }
  setInterval(() => { if (onStudio()) autoSend().catch(() => { autoBusy = false; }); }, 1500);
  const autoRow = () => {
    const box = h('input', { type: 'checkbox', onchange: () => set('alltraAuto', box.checked) });
    box.style.flex = '0 0 auto';
    get('alltraAuto').then(v => { box.checked = v !== false; });
    return h('label', { className: 'gt-row gt-small', title: 'When a trade closes in this Alltra session, send it to the linked GrayTrading session and ask for a journal note' }, box, 'Send each trade when it closes, then journal it');
  };

  // ---- a GrayTrading button in Alltra's right-hand tool rail (the floating button stays where there's no rail) ----
  const railBtn = h('button', { type: 'button', className: 'opt-ur__btn ported-nav-row st-navtool', title: 'GrayTrading' });
  railBtn.setAttribute('aria-label', 'GrayTrading');
  railBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5 21.5 12 12 21.5 2.5 12Z"/><path d="M12 8 16 12 12 16 8 12Z" fill="currentColor"/></svg>';
  railBtn.onclick = () => openSend();
  railBtn.oncontextmenu = ev => { ev.preventDefault(); openLink(true); };
  function placeRail() {
    const rail = document.querySelector('.st-utilityrail .opt-ur');
    if (rail && railBtn.parentElement !== rail) rail.append(railBtn);
    const on = !!rail && railBtn.isConnected;
    root.classList.toggle('gt-rail', on);
    if (on) { const r = rail.getBoundingClientRect(); root.style.right = `${Math.round(innerWidth - r.left + 8)}px`; }
    else root.style.right = '';
  }

  fab.onclick = openSend;
  fab.oncontextmenu = ev => { ev.preventDefault(); openLink(true); };

  // ---- watch the page: Next.js changes the URL without reloading, and every session has the same URL ----
  const asked = new Set();
  let last = '';
  async function check() {
    const aId = alltraSession();
    const now = `${location.pathname}|${aId || ''}`;
    if (now === last) return;
    last = now;
    if (!onOptimizer()) { ui.close(); root.remove(); railBtn.remove(); return; }
    mount();
    if (!aId || asked.has(aId)) return;
    // Offered even with no server address set: the card then says so and links to the settings.
    asked.add(aId);
    const [links, never] = [(await get('gtAlltraLinks')) || {}, (await get('gtAlltraAsked')) || {}];
    if (links[aId] || never[aId]) return;
    // Give the page a moment to settle.
    setTimeout(() => { if (alltraSession() === aId && !card) openLink(); }, 1500);
  }
  check();
  setInterval(() => { check(); if (onOptimizer()) placeRail(); }, 700);

  // The toolbar popup asks which GrayTrading session this page is linked to.
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m?.type !== 'gt-read') return;
    get('gtAlltraLinks').then(links => reply({ session: (links || {})[alltraSession()] || null, date: new Date().toLocaleDateString('en-CA') }));
    return true;
  });
})();
