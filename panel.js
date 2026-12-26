// Injected into the TradingView chart page. One panel for everything, opened from a button in
// TradingView's top toolbar (or a hotkey, Alt+Shift+C by default): Backgrounds, Colors, Templates and Settings tabs.
// Uses window.__tvSkin (skin.js), window.__tvColors (colors.js) and window.__tvTemplates (launch.mjs).
(() => {
  // NinjaTrader Web: the panel's code lives inside its TradingView chart iframe (see ninja.js). It opens from a
  // button ninja.js adds to NinjaTrader's right sidebar, and then shows on NinjaTrader's own page next to it;
  // without that sidebar, from a button in the chart's drawing toolbar (or a floating one). Templates, Pine
  // indicators and Ask Claude need a TradingView account, so the Indicators tab there is ntind.js instead.
  const NT = !!window.__tveNT;
  if (NT && window.__tveNT !== 'chart') return;
  window.__tvPanel?.dispose?.();

  const TABS = NT
    ? [['backgrounds', 'Backgrounds'], ['colors', 'Colors'], ['indicators', 'Indicators'], ['drawings', 'Drawings'], ['settings', 'Settings']]
    : [['backgrounds', 'Backgrounds'], ['colors', 'Colors'], ['templates', 'Templates'], ['indicators', 'Indicators'], ['settings', 'Settings']];
  let tab = 'backgrounds';
  try { if (TABS.some(([id]) => id === localStorage.tvePanelTab)) tab = localStorage.tvePanelTab; } catch {}

  // Close to TradingView's own dark and light dialog colors; picked from the page's theme class when opened.
  const THEME = {
    dark: '--bg:#1e1e1e;--surface:#2a2a2a;--hover:#333;--border:#3a3a3a;--text:#dbdbdb;--muted:#8c8c8c;--input:#141414',
    light: '--bg:#fff;--surface:#f2f2f2;--hover:#ebebeb;--border:#e0e0e0;--text:#131722;--muted:#6a6d78;--input:#fff',
  };
  const CSS = `
    .tve-panel{position:fixed;z-index:99999;width:400px;max-width:calc(100vw - 16px);height:min(560px,80vh);display:flex;flex-direction:column;
      background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;
      box-shadow:0 2px 4px rgba(0,0,0,.2),0 8px 24px rgba(0,0,0,.4);font:14px -apple-system,BlinkMacSystemFont,"Trebuchet MS",Roboto,Ubuntu,sans-serif;--accent:#2962ff}
    .tve-head{display:flex;align-items:center;gap:8px;padding:16px 16px 8px 20px}
    .tve-title{flex:1;font-size:16px;font-weight:600}
    .tve-ver{color:var(--muted);font-size:12px}
    .tve-x{width:28px;height:28px;border:0;border-radius:4px;background:none;color:var(--muted);cursor:pointer;font-size:16px}
    .tve-x:hover{background:var(--hover);color:var(--text)}
    .tve-tabs{display:flex;gap:4px;padding:0 16px;border-bottom:1px solid var(--border)}
    .tve-tab{padding:10px 8px;border:0;background:none;color:var(--muted);cursor:pointer;font:inherit;border-bottom:2px solid transparent;margin-bottom:-1px}
    .tve-tab:hover{color:var(--text)}
    .tve-tab[aria-selected=true]{color:var(--text);border-bottom-color:var(--accent)}
    .tve-body{flex:1;overflow:auto;padding:16px 20px}
    .tve-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .tve-tile{border:2px solid transparent;border-radius:6px;padding:0;background:none;color:inherit;cursor:pointer;text-align:left;font:inherit}
    .tve-tile canvas,.tve-tile .tve-none{display:block;width:100%;height:92px;border-radius:4px;background:var(--surface)}
    .tve-tile .tve-none{display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:12px}
    .tve-tile span{display:block;padding:6px 4px}
    .tve-tile:hover canvas,.tve-tile:hover .tve-none{outline:1px solid var(--border)}
    .tve-tile[aria-pressed=true]{border-color:var(--accent)}
    .tve-note{color:var(--muted);font-size:12px;line-height:1.5;margin:12px 0 0}
    .tve-input{width:100%;box-sizing:border-box;padding:7px 10px;border:1px solid var(--border);border-radius:6px;background:var(--input);color:var(--text);font:inherit}
    .tve-input:focus{outline:none;border-color:var(--accent)}
    .tve-row{display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:4px;cursor:pointer}
    .tve-row:hover{background:var(--hover)}
    .tve-row .tve-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tve-row .tve-src,.tve-row .tve-on{color:var(--muted);font-size:11px}
    .tve-row .tve-on{color:var(--accent);font-size:14px}
    .tve-sw{display:flex;align-items:flex-end;gap:3px;width:52px;height:22px;padding:0 6px;box-sizing:border-box;border-radius:3px;border:1px solid var(--border)}
    .tve-sw i{width:7px}
    .tve-btns{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}
    .tve-btn{padding:7px 14px;border-radius:6px;border:1px solid var(--border);background:none;color:var(--text);cursor:pointer;font:inherit}
    .tve-btn:hover{background:var(--hover)}
    .tve-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
    .tve-btn.primary:hover{background:#1e53e5}
    .tve-btn.danger{color:#f23645}
    .tve-btn:disabled{opacity:.5;cursor:default}
    .tve-chips{display:flex;flex-wrap:wrap;gap:6px}
    .tve-chip{padding:3px 8px;border-radius:4px;background:var(--surface);font-size:12px;color:var(--muted)}
    .tve-chip.on{color:var(--text)}
    .tve-log{white-space:pre-wrap;font:12px monospace;color:var(--muted);margin-top:10px}
    .tve-switch{display:flex;align-items:center;gap:12px;padding:8px 0;cursor:pointer}
    .tve-switch input{display:none}
    .tve-switch b{position:relative;flex:none;width:34px;height:18px;border-radius:9px;background:var(--border);transition:.15s}
    .tve-switch b:after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:.15s}
    .tve-switch input:checked+b{background:var(--accent)}
    .tve-switch input:checked+b:after{left:18px}
    .tve-bar{padding:6px 0 10px}
    .tve-bar-name{margin-bottom:6px}
    .tve-seg{display:flex;border:1px solid var(--border);border-radius:6px;overflow:hidden}
    .tve-seg button{flex:1;padding:6px 4px;border:0;background:none;color:var(--muted);cursor:pointer;font:12px inherit}
    .tve-seg button+button{border-left:1px solid var(--border)}
    .tve-seg button:hover{background:var(--hover);color:var(--text)}
    .tve-seg button[aria-pressed=true]{background:var(--accent);color:#fff}
    .tve-size{display:flex;align-items:center;gap:10px;margin-top:8px;color:var(--muted);font-size:12px}
    .tve-size input{flex:1;accent-color:var(--accent)}
    .tve-pct{width:36px;text-align:right;color:var(--text)}
    .tve-star{width:18px;text-align:center;color:var(--muted);font-size:15px}
    .tve-star.on{color:#f7c548}
    .tve-tfs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}
    .tve-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 9px;border:1px solid var(--border);border-radius:12px;font-size:12px}
    .tve-chip button{border:0;background:none;color:var(--muted);cursor:pointer;font-size:14px;line-height:1;padding:0 3px}
    .tve-chip button:hover{color:var(--text)}
    .tve-tf-add{display:flex;gap:6px}
    .tve-tf-in{flex:1;min-width:0;padding:5px 8px;border:1px solid var(--border);border-radius:6px;background:var(--input);color:var(--text);font:12px inherit}
    .tve-h{font-weight:600;margin:18px 0 8px}
    .tve-h:first-child{margin-top:0}
    .tve-keys td{padding:4px 12px 4px 0;color:var(--muted)}
    .tve-keys kbd,.tve-kbd{font:12px inherit;padding:2px 6px;border-radius:4px;background:var(--surface);color:var(--text)}
    .tve-kbd{border:1px solid var(--border);cursor:pointer;min-width:80px;text-align:left}
    .tve-kbd:hover{border-color:var(--muted)}
    .tve-kbd.rec{border-color:var(--accent);color:var(--accent)}
    .tve-link{border:0;background:none;padding:0;color:var(--accent);cursor:pointer;font:12px inherit}
    details.tve-paste{margin-top:12px}
    details.tve-paste summary{cursor:pointer;color:var(--muted);font-size:13px}
    details.tve-paste textarea{height:54px;margin-top:8px;font:12px monospace;resize:vertical}`;

  const el = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    for (const k of kids) if (k != null) e.append(k);
    return e;
  };

  let style = null, panel = null, button = null;

  // NinjaTrader: its right-sidebar button (made by ninja.js on its own page), when it's on screen.
  const navButton = () => {
    if (!NT) return null;
    try { const b = top.document.querySelector('.tve-nav'); return b?.checkVisibility() ? b : null; } catch { return null; }
  };
  const flag = (key, def) => { try { return localStorage[key] ? localStorage[key] === 'on' : def; } catch { return def; } };
  const setFlag = (key, v) => { try { localStorage[key] = v ? 'on' : 'off'; } catch {} };
  // The window the panel is shown in: this chart, or NinjaTrader's page around it.
  const host = () => panel?.ownerDocument.defaultView || window;

  function close() {
    panel?.remove(); panel = null;
    button?.setAttribute('aria-pressed', 'false');
    const nav = navButton();
    if (nav) { nav.dataset.selected = 'false'; nav.setAttribute('aria-pressed', 'false'); }
  }

  function open(which) {
    if (which) tab = which;
    if (panel) return render();
    const nav = navButton();
    const doc = nav ? nav.ownerDocument : document;
    if (nav) {
      if (!doc.getElementById('tve-panel-css')) doc.head.append(Object.assign(doc.createElement('style'), { id: 'tve-panel-css', textContent: CSS }));
    } else style ||= document.head.appendChild(el('style', { textContent: CSS }));
    const dark = NT || document.documentElement.classList.contains('theme-dark');
    panel = el('div', { className: 'tve-panel' });
    panel.style.cssText = THEME[dark ? 'dark' : 'light'];
    const r = button?.isConnected ? button.getBoundingClientRect() : null;
    panel.style.top = `${r ? r.bottom + 6 : 48}px`;
    panel.style.right = `${r ? Math.max(8, innerWidth - r.right) : 16}px`;
    // Keep TradingView's (and NinjaTrader's) own hotkeys from firing while typing in the panel.
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!window.__tvKeys?.recording) close(); } else e.stopPropagation(); });
    doc.body.append(panel);
    button?.setAttribute('aria-pressed', 'true');
    render();
    // NinjaTrader's right sidebar: open to the left of it, level with the button.
    if (nav) {
      nav.dataset.selected = 'true';
      nav.setAttribute('aria-pressed', 'true');
      const n = nav.getBoundingClientRect(), H = doc.defaultView.innerHeight, W = doc.defaultView.innerWidth;
      panel.style.right = `${Math.max(8, W - n.left + 8)}px`;
      panel.style.top = `${Math.max(8, Math.min(n.top, H - panel.offsetHeight - 8))}px`;
      return;
    }
    // NinjaTrader's drawing toolbar button: open to the right of it, kept inside the (often short) chart.
    if (r && button.classList.contains('tve-side')) {
      panel.style.right = '';
      panel.style.left = `${r.right + 6}px`;
      panel.style.top = `${Math.max(8, Math.min(r.top, innerHeight - panel.offsetHeight - 8))}px`;
    }
  }

  function render() {
    try { localStorage.tvePanelTab = tab; } catch {}
    const tabs = el('div', { className: 'tve-tabs', role: 'tablist' }, ...TABS.map(([id, label]) =>
      el('button', { className: 'tve-tab', role: 'tab', ariaSelected: String(id === tab), textContent: label, onclick: () => { tab = id; render(); } })));
    const body = el('div', { className: 'tve-body' });
    ({ backgrounds, colors, templates, indicators: NT ? ntIndicators : indicators, drawings: ntDrawings, settings })[tab](body);
    panel.replaceChildren(
      el('div', { className: 'tve-head' },
        el('div', { className: 'tve-title', textContent: 'TradingView Enhanced' }),
        el('span', { className: 'tve-ver', textContent: window.__tvVersion ? `v${window.__tvVersion}` : '' }),
        el('button', { className: 'tve-x', textContent: '✕', title: 'Close', onclick: close })),
      tabs, body);
  }

  // ── Tabs ─────────────────────────────────────────────────────────────────
  function backgrounds(body) {
    const skin = window.__tvSkin;
    if (!skin) return body.append(el('p', { className: 'tve-note', textContent: 'Backgrounds aren’t loaded.' }));
    const grid = el('div', { className: 'tve-grid' });
    for (const { id, label } of skin.list()) {
      // skin.js animates any canvas.tv-skin-preview with its data-skin.
      const preview = id === 'off'
        ? el('div', { className: 'tve-none', textContent: 'Plain chart' })
        : el('canvas', { className: 'tv-skin-preview' });
      if (id !== 'off') preview.dataset.skin = id;
      grid.append(el('button', {
        className: 'tve-tile', ariaPressed: String(skin.get() === id),
        onclick: () => { skin.set(id, true); render(); },
      }, preview, el('span', { textContent: label })));
    }
    body.append(grid, el('p', { className: 'tve-note', textContent: NT
      ? 'Tip: with a background on, pick a dark theme in Colors so the price scale matches. Only the look changes: it never touches orders or your account.'
      : 'Tip: with a background on, pick a dark theme in Colors so the price scale and legend match.' }));
  }

  function colors(body) {
    const c = window.__tvColors;
    if (!c) return body.append(el('p', { className: 'tve-note', textContent: 'Colors aren’t loaded.' }));
    const all = c.themes();
    const search = el('input', { className: 'tve-input', placeholder: `Search ${all.length} themes…` });
    const list = el('div', { style: 'margin-top:8px' });
    const msg = el('p', { className: 'tve-note' });
    const draw = () => {
      const q = search.value.toLowerCase(), cur = c.current();
      list.replaceChildren(...all.filter(t => t.name.toLowerCase().includes(q)).map(t => {
        // Theme colors are validated hex in colors.js; names only ever go in as text.
        const sw = el('span', { className: 'tve-sw' },
          el('i', { style: `height:12px;background:${t.bull}` }), el('i', { style: `height:8px;background:${t.bear}` }), el('i', { style: `height:15px;background:${t.bull}` }));
        sw.style.background = t.bg;
        return el('div', { className: 'tve-row', onclick: () => { c.apply(t); draw(); } },
          sw, el('span', { className: 'tve-name', textContent: t.name }),
          t.name === cur ? el('span', { className: 'tve-on', textContent: '✓' }) : el('span', { className: 'tve-src', textContent: t.source }));
      }));
    };
    search.oninput = draw;
    draw();
    const paste = el('textarea', { className: 'tve-input', placeholder: 'Hex colors from chartthemes.com, or: bull bear background text' });
    const details = el('details', { className: 'tve-paste' }, el('summary', { textContent: 'Paste your own colors' }), paste,
      el('div', { className: 'tve-btns' }, el('button', {
        className: 'tve-btn primary', textContent: 'Apply',
        onclick: () => { const t = c.parsePasted(paste.value); msg.textContent = t ? (c.apply(t), 'Applied your colors.') : 'Need at least 4 hex colors like #1A2B3C.'; draw(); },
      })));
    if (!window.__tvChartThemes?.length) msg.textContent = 'Couldn’t load the chartthemes.com list, so only the built-in themes are shown.';
    body.append(search, list, details, msg);
    setTimeout(() => search.focus());
  }

  // ── Templates that keep themselves up to date ────────────────────────────
  // Once the [TVE] templates are in the account, they're saved again by themselves when their colors or settings
  // change: after an update of these files, or when the chart goes from dark to light or back. Only the ones that
  // changed are saved. One you removed stays removed, and nothing is added for someone who never added them.
  const TPL_KEY = 'tveTplSaved'; // { "<template name>": hash of what was last saved }
  const tplAuto = () => { try { return localStorage.tveTplAuto !== 'off'; } catch { return false; } };
  const tplSaved = () => { try { return JSON.parse(localStorage[TPL_KEY] || 'null'); } catch { return null; } };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  // What each template would be saved as on the chart that's open now.
  const tplHashes = list => Object.fromEntries((window.__tvColors?.fitTemplates?.(list) || list).map(t => [t.name, hash(JSON.stringify(t.content))]));
  let tplBusy = false;
  async function saveTemplates(list, mode) {
    tplBusy = true;
    try {
      const T = window.__tvTemplates, hashes = tplHashes(list), out = await T.install(list, mode);
      try {
        if (mode === 'remove') delete localStorage[TPL_KEY];
        else {
          const rec = tplSaved() || {};
          for (const t of list) {
            const lines = out.filter(l => l.endsWith(` ${t.name}`));
            if (lines.some(l => /^(saved|updated|renamed)/.test(l)) && !lines.some(l => l.startsWith('FAILED'))) rec[t.name] = hashes[t.name];
          }
          localStorage[TPL_KEY] = JSON.stringify(rec);
        }
      } catch {}
      return out;
    } finally { tplBusy = false; }
  }
  async function autoTemplates() {
    const list = window.__tvTemplates.list, rec = tplSaved(), hashes = tplHashes(list);
    const changed = list.filter(t => rec?.[t.name] !== hashes[t.name]);
    if (!changed.length) return;
    const have = {};
    for (const tool of new Set(list.map(t => t.tool))) {
      const r = await fetch(`/drawing-templates/${tool}/`, { credentials: 'same-origin' });
      const names = r.ok ? await r.json() : null;
      if (!Array.isArray(names)) return; // signed out
      have[tool] = names;
    }
    const inAccount = t => have[t.tool].includes(t.name);
    if (!list.some(inAccount)) return;
    // Not in the account: a new template if we never saved it, otherwise one you removed.
    const todo = changed.filter(t => inAccount(t) || (rec && !(t.name in rec)));
    if (todo.length && !tplBusy && tplAuto()) await saveTemplates(todo, 'update');
  }
  // Runs once the background has been the same for two checks, then only when this tab's background changes, so two
  // tabs with different charts don't keep saving over each other.
  let shadeSeen = null, shadeDone = null;
  const tplTimer = NT ? 0 : setInterval(() => {
    const shade = window.__tvColors?.templateShade?.();
    if (!window.__tvTemplates || !shade || tplBusy || !tplAuto()) return;
    if (shade !== shadeSeen) { shadeSeen = shade; return; }
    if (shade === shadeDone) return;
    shadeDone = shade;
    autoTemplates().catch(e => console.warn('[tve-templates]', e));
  }, 4000);

  function templates(body) {
    const T = window.__tvTemplates;
    if (!T) return body.append(el('p', { className: 'tve-note', textContent: 'Templates aren’t loaded.' }));
    const chips = el('div', { className: 'tve-chips' });
    const log = el('div', { className: 'tve-log' });
    const btns = el('div', { className: 'tve-btns' });
    const refresh = async () => {
      const have = {};
      for (const tool of new Set(T.list.map(t => t.tool))) {
        try { have[tool] = await (await fetch(`/drawing-templates/${tool}/`, { credentials: 'same-origin' })).json(); } catch { have[tool] = []; }
      }
      const added = T.list.filter(t => have[t.tool].includes(t.name)).length;
      count.textContent = `${added} of ${T.list.length} added to your TradingView account.`;
      chips.replaceChildren(...T.list.map(t => el('span', { className: `tve-chip${have[t.tool].includes(t.name) ? ' on' : ''}`, textContent: t.name.replace(/^\[TVE\] /, '') })));
    };
    const run = mode => async () => {
      for (const b of btns.children) b.disabled = true;
      log.textContent = 'Working…';
      // TradingView loads each tool's template menu once and keeps it until restart, so a menu
      // that was already opened won't show the change yet.
      try {
        log.textContent = [...await saveTemplates(T.list, mode), '', 'If a drawing tool’s Template menu doesn’t show the change, restart TradingView.'].join('\n');
      } catch (e) { log.textContent = `Failed: ${e.message}`; }
      for (const b of btns.children) b.disabled = false;
      refresh();
    };
    let armed = false;
    const remove = el('button', { className: 'tve-btn danger', textContent: 'Remove all' });
    remove.onclick = () => {
      if (!armed) { armed = true; remove.textContent = 'Click again to remove'; return; }
      armed = false; remove.textContent = 'Remove all'; run('remove')();
    };
    btns.append(
      el('button', { className: 'tve-btn primary', textContent: 'Add to my account', onclick: run('install') }),
      el('button', { className: 'tve-btn', textContent: 'Update', onclick: run('update') }),
      remove);
    const count = el('p', { className: 'tve-note', style: 'margin:0 0 12px' });
    const auto = el('label', { className: 'tve-switch' },
      el('input', { type: 'checkbox', checked: tplAuto(), onchange: e => {
        try { localStorage.tveTplAuto = e.target.checked ? 'on' : 'off'; } catch {}
        shadeDone = null; // check again now
      } }), el('b'), el('span', { textContent: 'Update by themselves' }));
    body.append(
      el('p', { style: 'margin:0 0 6px', textContent: 'ICT drawing templates. They show up in each drawing tool’s template menu, starting with [TVE].' }),
      count, chips, btns, auto,
      el('p', { className: 'tve-note', style: 'margin:0', textContent: 'Your own templates are never changed. The [TVE] ones are saved again when a new version changes them or you switch between a dark and a light chart, so their colors show on the chart you have. Drawings you already made keep their colors until you pick the template again.' }),
      log);
    refresh();
  }

  // ZeroGEX gamma levels (zerogex.js): fills in that indicator from the site.
  let zgOff = null;
  function zeroGex(body) {
    const Z = window.__tvZeroGex;
    zgOff?.(); zgOff = null;
    if (!Z) return;
    const info = el('p', { className: 'tve-note', style: 'margin:0' });
    const add = el('button', { className: 'tve-btn', textContent: 'Add to this chart' });
    const now = el('button', { className: 'tve-btn', textContent: 'Fill in now', onclick: () => Z.fillNow() });
    let failed = '';
    add.onclick = async () => {
      add.disabled = true; failed = '';
      try { await Z.add(); } catch { failed = 'TradingView didn’t add it. You may be at your plan’s indicator limit.'; }
      add.disabled = false; draw();
    };
    const draw = () => {
      const s = Z.status(), n = v => v || 'none';
      add.style.display = s.on ? 'none' : '';
      now.style.display = s.on ? '' : 'none';
      now.disabled = s.waiting;
      info.textContent = failed || (!s.on ? 'The indicator isn’t on this layout.'
        : s.blocked ? `TradingView says: ${s.blocked}`
        : s.error ? s.error
        : !s.symbol ? `ZeroGEX has no levels for ${s.name || 'this symbol'}. It has SPX, SPY, QQQ, NDX, ES and NQ.`
        : s.row ? `${s.symbol}: call wall ${n(s.row.callWall)}, flip ${n(s.row.gammaFlip)}, put wall ${n(s.row.putWall)}, max pain ${n(s.row.maxPain)}. From ${s.row.asOf}.`
        : s.waiting ? 'Reading the levels…'
        : s.loaded ? `ZeroGEX isn’t showing ${s.symbol} levels right now.` : 'Not read yet.');
    };
    zgOff = Z.onChange(() => (body.isConnected ? draw() : (zgOff?.(), zgOff = null)));
    draw();
    body.append(
      el('div', { className: 'tve-h', textContent: 'ZeroGEX gamma levels' }),
      el('label', { className: 'tve-switch' },
        el('input', { type: 'checkbox', checked: Z.auto(), onchange: e => Z.setAuto(e.target.checked) }), el('b'), el('span', { textContent: 'Fill in by itself' })),
      info, el('div', { className: 'tve-btns' }, add, now),
      el('div', { className: 'tve-h', textContent: 'Your Pine indicators' }));
  }

  function indicators(body) {
    zeroGex(body);
    const I = window.__tvIndicators;
    if (!I?.list.length) return body.append(el('p', { className: 'tve-note', textContent: 'No indicators found. They come from the indicators folder of the GitHub repo and are pulled each time the launcher starts.' }));
    const log = el('div', { className: 'tve-log' });
    const list = el('div', { style: 'margin:0 0 10px' });
    for (const x of I.list) {
      const copy = el('button', { className: 'tve-link', textContent: 'Copy code', title: 'Copy the Pine code, to paste into the Pine Editor' });
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(x.source); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copy failed'; }
        setTimeout(() => { copy.textContent = 'Copy code'; }, 1500);
      };
      list.append(el('div', { style: 'padding:6px 0;border-bottom:1px solid rgba(128,128,128,.2)' },
        el('div', { style: 'display:flex;gap:8px;align-items:baseline' },
          el('b', { textContent: x.title, style: 'flex:1' }), copy),
        el('div', { className: 'tve-note', style: 'margin:2px 0 0', textContent: x.allInOne ? 'All of the above in one indicator. Each part has its own on/off switch in Settings.' : x.description })));
    }
    const btns = el('div', { className: 'tve-btns' });
    const run = mode => async () => {
      for (const b of btns.children) b.disabled = true;
      log.textContent = mode === 'check' ? 'Checking…' : 'Saving…';
      try {
        const out = await I.save(I.list, mode);
        log.textContent = out.map(r => `${r.ok ? '✓' : '✗'} ${r.title}: ${r.text}`).join('\n')
          + (mode === 'save' && out.some(r => r.ok) ? '\n\nAdd them from Indicators → My scripts. TradingView keeps that list until restart, so restart it to see new ones or updates.' : '');
      } catch (e) { log.textContent = `Failed: ${e.message}`; }
      for (const b of btns.children) b.disabled = false;
    };
    btns.append(
      el('button', { className: 'tve-btn primary', textContent: 'Save / update in my TradingView', onclick: run('save') }),
      el('button', { className: 'tve-btn', textContent: 'Check', onclick: run('check') }));
    body.append(
      el('p', { style: 'margin:0 0 6px', textContent: 'Pine indicators from the indicators folder of the GitHub repo, saved as your own private scripts. Only scripts with these names are changed.' }),
      list, btns, log);
  }

  // NinjaTrader: the ICT indicators from ntind.js, drawn from the candles the chart has loaded.
  function ntIndicators(body) {
    const I = window.__tveNtInd;
    if (!I) return body.append(el('p', { className: 'tve-note', textContent: 'Indicators aren’t loaded.' }));
    let group = null;
    for (const x of I.list) {
      if (x.group !== group) body.append(el('div', { className: 'tve-h', textContent: (group = x.group) }));
      const name = el('span', {}, el('span', { textContent: x.label, style: `color:${x.color};font-weight:600` }),
        el('div', { className: 'tve-note', style: 'margin:2px 0 0', textContent: x.about }));
      body.append(el('label', { className: 'tve-switch' },
        el('input', { type: 'checkbox', checked: I.get(x.id), onchange: e => I.set(x.id, e.target.checked) }), el('b'), name));
    }
    body.append(el('p', { className: 'tve-note', textContent: 'Times are New York. They’re worked out from the candles the chart has loaded, on minute and second charts only, so a short chart (like 15 seconds) may only reach back an hour or two: use a bigger interval or scroll back to load more days. The boxes extend right with a dashed CE line and can’t be selected; switch them off here.' }));
  }

  // NinjaTrader: favorite drawing tools (ntfav.js), like TradingView's favorites toolbar.
  function ntDrawings(body) {
    const F = window.__tveNtFav;
    if (!F) return body.append(el('p', { className: 'tve-note', textContent: 'Drawing favorites aren’t loaded.' }));
    body.append(
      el('label', { className: 'tve-switch' },
        el('input', { type: 'checkbox', checked: F.shown(), onchange: e => F.show(e.target.checked) }), el('b'), el('span', { textContent: 'Show the favorites toolbar' })),
      el('p', { className: 'tve-note', style: 'margin:0 0 4px', textContent: 'Star tools here, or with the ☆ next to each tool in the left toolbar’s menus. Drag the toolbar by its dotted end.' }));
    let group = null;
    for (const t of F.tools) {
      if (t.group !== group) body.append(el('div', { className: 'tve-h', textContent: (group = t.group) }));
      const star = el('span', { className: 'tve-star' });
      const paint = () => { const on = F.get(t.id); star.textContent = on ? '★' : '☆'; star.classList.toggle('on', on); };
      paint();
      body.append(el('div', { className: 'tve-row', onclick: () => { F.set(t.id, !F.get(t.id)); paint(); } }, star, el('span', { className: 'tve-name', textContent: t.label })));
    }
  }

  function settings(body) {
    const c = window.__tvColors;
    const sw = (label, checked, onchange) => el('label', { className: 'tve-switch' },
      el('input', { type: 'checkbox', checked, onchange: e => onchange(e.target.checked) }), el('b'), el('span', { textContent: label }));
    // NinjaTrader: dock each of its two chart bars on top or below, or pop it out, and size it (ninja.js does it).
    const barControls = () => {
      const B = (() => { try { return top.__tveNtBars; } catch { return null; } })();
      if (!B) return [];
      return [['interval', 'Interval bar', 'Under the chart'], ['trade', 'Position and Buy / Sell bar', 'At the bottom']].map(([key, label, low]) => {
        const box = el('div', { className: 'tve-bar' });
        const draw = () => {
          const s = B.get(key);
          const seg = el('div', { className: 'tve-seg' }, ...[['top', 'On top'], ['bottom', low], ['float', 'Pop out']].map(([m, t]) =>
            { const b = el('button', { textContent: t, onclick: () => { B.set(key, { mode: m }); draw(); } }); b.setAttribute('aria-pressed', String(s.mode === m)); return b; }));
          const pct = el('span', { className: 'tve-pct', textContent: `${Math.round(s.scale * 100)}%` });
          const range = el('input', { type: 'range', min: 50, max: 200, step: 5, value: Math.round(s.scale * 100),
            oninput: e => { pct.textContent = `${e.target.value}%`; B.set(key, { scale: e.target.value / 100 }); } });
          box.replaceChildren(el('div', { className: 'tve-bar-name', textContent: label }), seg,
            el('label', { className: 'tve-size' }, el('span', { textContent: 'Size' }), range, pct));
        };
        draw();
        return box;
      });
    };
    // NinjaTrader: favorite intervals, shown as extra buttons in its interval bar (nttf.js does it).
    const tfFavs = () => {
      const T = (() => { try { return top.__tveNtTf; } catch { return null; } })();
      if (!T) return [];
      const box = el('div', { className: 'tve-tfs' });
      const msg = el('p', { className: 'tve-note', style: 'margin:6px 0 0' });
      const input = el('input', { className: 'tve-tf-in', placeholder: 'e.g. 3m, 2h, 15s, W', maxLength: 8 });
      const add = () => {
        const r = T.parse(input.value);
        if (!r) { msg.textContent = `“${input.value}” isn’t an interval. Try 3m, 2h, 15s, D or W.`; return; }
        T.set(r, true); input.value = ''; msg.textContent = ''; draw();
      };
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') add(); };
      const draw = () => box.replaceChildren(...(T.list().length ? T.list().map(r => el('span', { className: 'tve-chip' },
        el('span', { textContent: T.label(r) }), el('button', { textContent: '×', title: 'Remove', onclick: () => { T.set(r, false); draw(); } })))
        : [el('span', { className: 'tve-note', style: 'margin:0', textContent: 'None yet.' })]));
      draw();
      return [el('div', { className: 'tve-bar-name', style: 'margin-top:12px', textContent: 'Favorite intervals' }), box,
        el('div', { className: 'tve-tf-add' }, input, el('button', { className: 'tve-btn', textContent: 'Add', onclick: add })), msg,
        el('p', { className: 'tve-note', style: 'margin:6px 0 6px', textContent: 'They show in the interval bar after D. You can also star an interval you added with the \u2606 in the bar\u2019s \u25be menu.' })];
    };
    const K = window.__tvKeys;
    const keys = el('table', { className: 'tve-keys' });
    const keyNote = el('p', { className: 'tve-note', style: 'margin:6px 0 0', textContent: 'Click a hotkey, then press the new keys. Esc cancels.' });
    for (const [name, what] of [['panel', 'Open or close this panel'], ['skin', 'Next background']]) {
      const btn = el('button', { className: 'tve-kbd', textContent: K.label(K.get(name)), title: 'Click to change' });
      btn.onclick = () => record(name, btn);
      const reset = K.get(name) !== K.defaults[name]
        ? el('button', { className: 'tve-link', textContent: 'Reset', onclick: () => { K.set(name, null); render(); } }) : null;
      keys.append(el('tr', {}, el('td', {}, btn), el('td', { textContent: what }), el('td', {}, reset)));
    }
    keys.append(el('tr', {}, el('td', {}, el('kbd', { textContent: 'Esc' })), el('td', { textContent: 'Close this panel' })));

    // Waits for the next key combo. Needs Ctrl, Alt or Win (or an F-key) so it can't steal normal typing.
    function record(name, btn) {
      K.recording = true;
      btn.textContent = 'Press keys…';
      btn.classList.add('rec');
      const win = host();
      const done = msg => {
        K.recording = false;
        win.removeEventListener('keydown', onRec, true);
        render();
        if (msg) panel?.querySelector('.tve-keys + .tve-note')?.replaceChildren(msg);
      };
      const onRec = e => {
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Escape') return done();
        const c = K.combo(e);
        if (!(e.ctrlKey || e.altKey || e.metaKey) && !/^F\d+$/.test(e.code)) return done(`${K.label(c)} needs Ctrl, Alt or Win with it (F-keys work alone).`);
        const other = Object.keys(K.defaults).find(n => n !== name && K.get(n) === c);
        if (other) return done(`${K.label(c)} is already used for ${other === 'panel' ? 'opening the panel' : 'next background'}.`);
        K.set(name, c);
        done();
      };
      win.addEventListener('keydown', onRec, true);
    }
    body.append(
      ...(c && !NT ? [
        el('div', { className: 'tve-h', textContent: 'Drawings' }),
        sw('Keep drawing text readable', c.autoFix(), on => c.setAutoFix(on)),
        el('p', { className: 'tve-note', style: 'margin:0', textContent: 'Text that’s hard to read on the current background is made lighter or darker, keeping its color. Your original colors come back on backgrounds they read well on.' }),
      ] : []),
      ...(NT ? [
        el('div', { className: 'tve-h', textContent: 'Chart' }),
        sw('Type a number to change the interval', flag('tveNtIntervalKey', true), on => { setFlag('tveNtIntervalKey', on); window.__tveIntervalKey?.(on); }),
        el('p', { className: 'tve-note', style: 'margin:0 0 6px', textContent: 'Click the chart and type a number, like 5 for 5 minutes (or 1D, 30S), then Enter, like on TradingView.' }),
        ...tfFavs(),
        sw('Risk calculator ($ Risk button)', flag('tveNtRiskBtn', true), on => setFlag('tveNtRiskBtn', on)),
        el('p', { className: 'tve-note', style: 'margin:0 0 6px', textContent: 'A $ Risk button next to Add TP/SL works out how many contracts your $ risk is, from a typed stop or a Long / Short market preview whose SL / TP lines you drag. Its Buy / Sell button sets the Qty and TP/SL (in ticks) and presses NinjaTrader’s own Buy / Sell: a market order.' }),
        sw('Stay logged in', flag('tveNtKeepLogin', false), on => { setFlag('tveNtKeepLogin', on); if (!on) try { localStorage.removeItem('tveNtAuth'); } catch {} }),
        el('p', { className: 'tve-note', style: 'margin:0 0 6px', textContent: 'NinjaTrader logs you out when you close its tab. This keeps your login in this browser until it expires or you log out, so anyone using this browser can open your account. Turning it off deletes the saved login.' }),
        ...barControls(),
        el('p', { className: 'tve-note', style: 'margin:0', textContent: 'Pop out makes a box you drag by its ⠿ handle, with + and − to size it and ⤓ to dock it back. Only where NinjaTrader’s bars sit and how big they are changes; their buttons work the same.' }),
      ] : []),
      el('div', { className: 'tve-h', textContent: 'Hotkeys' }), keys, keyNote,
      el('div', { className: 'tve-h', textContent: 'Updates' }),
      el('p', { className: 'tve-note', style: 'margin:0', textContent: `Version ${window.__tvVersion ?? '?'}. ` + (NT
        ? 'To update, run TVE Browser Extension.cmd again, then reload the extension and this tab.'
        : 'Updates install by themselves when you start TradingView with the TradingView Enhanced shortcut.') }));
  }

  // ── Toolbar button ───────────────────────────────────────────────────────
  // Copies the look of one of TradingView's own top toolbar buttons and sits just before it: the first of these
  // that's on screen. TradingView took Quick search and Fullscreen out of its toolbar (seen December 2026).
  const ANCHORS = ['Quick search', 'Fullscreen mode', 'Take a snapshot'];
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="28" height="28"><path fill="currentColor" d="M14 5a9 9 0 0 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.4A4.6 4.6 0 0 0 24 11.9C24 8 19.5 5 14 5zm0 1c5.1 0 9 2.7 9 5.9 0 2-1.6 3.6-3.6 3.6H17a3 3 0 0 0-3 3c0 .7.3 1.4.7 1.9.2.2.3.4.3.6 0 .5-.4 1-1 1A8 8 0 0 1 14 6z"/><circle fill="currentColor" cx="9.5" cy="13" r="1.5"/><circle fill="currentColor" cx="12" cy="9.5" r="1.5"/><circle fill="currentColor" cx="16.5" cy="9.5" r="1.5"/><circle fill="currentColor" cx="19.5" cy="12.5" r="1.5"/></svg>';
  // NinjaTrader Web: a small round button you can drag anywhere (its spot is remembered), so it never has to
  // sit on top of NinjaTrader's own controls. A click without dragging opens the panel.
  function mountFloating() {
    if ((button?.isConnected && button.classList.contains('tve-float')) || !document.body) return;
    // The drawing toolbar is hidden: drop its button and float one over the chart instead.
    button?.closest('.tve-group')?.remove();
    // Default: the bottom-right corner of the chart pane, clear of the price and time scales.
    let pos = { right: 96, bottom: 72 };
    try { pos = { ...pos, ...JSON.parse(localStorage.tveNinjaButtonPos || '{}') }; } catch {}
    pos.right = Math.min(Math.max(0, innerWidth - 40), Math.max(0, pos.right));
    pos.bottom = Math.min(Math.max(0, innerHeight - 40), Math.max(0, pos.bottom));
    button = el('button', { className: 'tve-float', title: 'TradingView Enhanced (drag to move)' });
    button.innerHTML = ICON;
    button.style.cssText = `position:fixed;z-index:99998;right:${pos.right}px;bottom:${pos.bottom}px;width:34px;height:34px;padding:2px;border-radius:50%;
      border:1px solid #3a3a3a;background:#1e1e1e;color:#dbdbdb;cursor:pointer;opacity:.75;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center`;
    button.querySelector('svg')?.setAttribute('width', '24');
    button.querySelector('svg')?.setAttribute('height', '24');
    button.addEventListener('mouseenter', () => { button.style.opacity = '1'; });
    button.addEventListener('mouseleave', () => { button.style.opacity = '.75'; });
    let drag = null;
    button.addEventListener('pointerdown', e => {
      e.stopPropagation();
      drag = { x: e.clientX, y: e.clientY, right: pos.right, bottom: pos.bottom, moved: false };
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      pos.right = Math.min(innerWidth - 40, Math.max(0, drag.right - dx));
      pos.bottom = Math.min(innerHeight - 40, Math.max(0, drag.bottom - dy));
      button.style.right = `${pos.right}px`; button.style.bottom = `${pos.bottom}px`;
    });
    button.addEventListener('pointerup', e => {
      e.stopPropagation();
      const moved = drag?.moved;
      drag = null;
      if (moved) { try { localStorage.tveNinjaButtonPos = JSON.stringify(pos); } catch {} return; }
      panel ? close() : open();
      if (panel) {
        const r = button.getBoundingClientRect();
        panel.style.top = `${Math.max(8, Math.min(r.top - 6, innerHeight - 40) - panel.offsetHeight)}px`;
        if (r.top < panel.offsetHeight + 20) panel.style.top = `${r.bottom + 6}px`;
        panel.style.right = `${Math.max(8, innerWidth - r.right)}px`;
      }
    });
    button.addEventListener('mousedown', e => e.stopPropagation());
    button.addEventListener('click', e => e.stopPropagation());
    document.body.append(button);
  }

  // NinjaTrader Web: a button at the end of the chart's left drawing toolbar, copied from its own Measure button.
  // Returns false when that toolbar is hidden, so the floating button is used instead.
  function mountSidebar() {
    const shown = b => b?.isConnected && b.checkVisibility({ visibilityProperty: true });
    if (shown(button) && button.classList.contains('tve-side')) return true;
    const ref = document.querySelector('button[data-name="measure"]');
    const group = ref?.closest('[class^="group-"]');
    if (!shown(ref) || !group) return false;
    button?.closest('.tve-group')?.remove();
    button?.remove();
    button = ref.cloneNode(false);
    for (const a of [...button.attributes]) if (a.name.startsWith('data-') || a.name.startsWith('aria-') || a.name === 'id') button.removeAttribute(a.name);
    for (const c of [...button.classList]) if (c.startsWith('isActive')) button.classList.remove(c);
    button.classList.add('tve-side');
    button.setAttribute('aria-label', 'TradingView Enhanced');
    button.setAttribute('data-tooltip', 'TradingView Enhanced');
    button.setAttribute('aria-pressed', String(!!panel));
    button.innerHTML = ref.innerHTML;
    const svg = button.querySelector('svg');
    if (svg) svg.outerHTML = ICON; else button.innerHTML = ICON;
    button.addEventListener('click', e => { e.stopPropagation(); panel ? close() : open(); });
    const wrap = group.cloneNode(false);
    wrap.classList.add('tve-group');
    wrap.append(button);
    // At the top: NinjaTrader's chart panes are often shorter than the toolbar, which then scrolls.
    group.parentElement.prepend(wrap);
    return true;
  }

  function mountButton() {
    if (NT) {
      // NinjaTrader's right sidebar has the button: none needed in the chart.
      if (navButton()) { button?.closest('.tve-group')?.remove(); button?.remove(); button = null; return; }
      if (!mountSidebar()) mountFloating();
      return;
    }
    const shown = b => b?.isConnected && b.checkVisibility({ visibilityProperty: true });
    if (shown(button)) return;
    const ref = ANCHORS.flatMap(l => [...document.querySelectorAll(`[aria-label="${l}"]`)]).find(shown);
    const group = ref?.parentElement;
    if (!group) return;
    button?.closest('.tve-group')?.remove();
    button = ref.cloneNode(false);
    for (const a of [...button.attributes]) if (a.name.startsWith('data-') || a.name.startsWith('aria-') || a.name === 'id') button.removeAttribute(a.name);
    button.setAttribute('aria-label', 'TradingView Enhanced');
    button.setAttribute('data-tooltip', 'TradingView Enhanced');
    button.setAttribute('aria-pressed', String(!!panel));
    button.innerHTML = ref.innerHTML;
    const svg = button.querySelector('svg');
    if (svg) svg.outerHTML = ICON; else button.innerHTML = ICON;
    button.addEventListener('click', e => { e.stopPropagation(); panel ? close() : open(); });
    const wrap = group.cloneNode(false);
    wrap.classList.add('tve-group');
    wrap.append(button);
    group.before(wrap);
  }
  const mountTimer = setInterval(mountButton, 1000);
  mountButton();

  function onKey(e) {
    if (window.__tvKeys?.recording) return;
    if (window.__tvKeys?.is(e, 'panel')) { e.preventDefault(); e.stopPropagation(); panel ? close() : open(); }
    else if (e.key === 'Escape' && panel) close();
  }
  function onDown(e) {
    if (panel && !panel.contains(e.target) && !button?.contains(e.target)) close();
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('mousedown', onDown, true);
  const onSkin = () => panel && tab === 'backgrounds' && render();
  window.addEventListener('tv-skin-change', onSkin);

  window.__tvPanel = {
    open, close, isOpen: () => !!panel, icon: ICON,
    // skin.js animates the preview tiles in here too when the panel shows on NinjaTrader's page.
    el: () => panel,
    dispose() {
      close(); style?.remove(); button?.closest('.tve-group')?.remove();
      if (NT) button?.remove();
      clearInterval(mountTimer);
      clearInterval(tplTimer);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('tv-skin-change', onSkin);
    },
  };
})();
