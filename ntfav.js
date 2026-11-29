// NinjaTrader Web only, inside its TradingView chart iframe (see ninja.js). Favorite drawing tools, like
// TradingView's favorites toolbar: NinjaTrader turned the library's own favoriting off, so this adds a ☆ to each
// item in the drawing tool menus and a small floating bar with the starred tools. Clicking one picks that tool,
// the same as picking it in the left toolbar. Only drawing tools; nothing here reads, places, changes or cancels orders.
(() => {
  if (window.__tveNT !== 'chart') return;
  window.__tveNtFav?.dispose?.();

  // The drawing menus' item names (data-name) and the ids the chart's selectLineTool() takes.
  const GROUPS = [
    ['Cursors', [['cursor', 'cursor', 'Cross'], ['dot', 'dot', 'Dot'], ['arrow', 'arrow_cursor', 'Arrow'], ['eraser', 'eraser', 'Eraser']]],
    ['Lines', [['TrendLine', 'trend_line', 'Trendline'], ['Ray', 'ray', 'Ray'], ['InfoLine', 'info_line', 'Info line'], ['Extended', 'extended', 'Extended line'],
      ['TrendAngle', 'trend_angle', 'Trend angle'], ['HorzLine', 'horizontal_line', 'Horizontal line'], ['HorzRay', 'horizontal_ray', 'Horizontal ray'],
      ['VertLine', 'vertical_line', 'Vertical line'], ['CrossLine', 'cross_line', 'Crossline'], ['ParallelChannel', 'parallel_channel', 'Parallel channel'],
      ['RegressionTrend', 'regression_trend', 'Regression trend'], ['FlatBottom', 'flat_bottom', 'Flat top/bottom'], ['DisjointAngle', 'disjoint_angle', 'Disjoint channel'],
      ['Pitchfork', 'pitchfork', 'Pitchfork'], ['SchiffPitchfork2', 'schiff_pitchfork', 'Schiff pitchfork'], ['SchiffPitchfork', 'schiff_pitchfork_modified', 'Modified Schiff pitchfork'],
      ['InsidePitchfork', 'inside_pitchfork', 'Inside pitchfork']]],
    ['Fib and Gann', [['FibRetracement', 'fib_retracement', 'Fib retracement'], ['TrendBasedFibExtension', 'fib_trend_ext', 'Trend-based fib extension'],
      ['FibChannel', 'fib_channel', 'Fib channel'], ['FibTimeZone', 'fib_timezone', 'Fib time zone'], ['FibSpeedResistanceFan', 'fib_speed_resist_fan', 'Fib speed resistance fan'],
      ['TrendBasedFibTime', 'fib_trend_time', 'Trend-based fib time'], ['FibCircles', 'fib_circles', 'Fib circles'], ['FibSpiral', 'fib_spiral', 'Fib spiral'],
      ['FibSpeedResistanceArcs', 'fib_speed_resist_arcs', 'Fib speed resistance arcs'], ['FibWedge', 'fib_wedge', 'Fib wedge'], ['Pitchfan', 'pitchfan', 'Pitchfan'],
      ['GannSquare', 'gannbox', 'Gann box'], ['GannFixed', 'gannbox_fixed', 'Gann square fixed'], ['GannComplex', 'gannbox_square', 'Gann square'], ['GannFan', 'gannbox_fan', 'Gann fan']]],
    ['Patterns', [['5PointsPattern', 'xabcd_pattern', 'XABCD pattern'], ['CypherPattern', 'cypher_pattern', 'Cypher pattern'], ['HeadAndShoulders', 'head_and_shoulders', 'Head and shoulders'],
      ['ABCD', 'abcd_pattern', 'ABCD pattern'], ['TrianglePattern', 'triangle_pattern', 'Triangle pattern'], ['ThreeDrivers', '3divers_pattern', 'Three drives pattern'],
      ['ElliottImpulse', 'elliott_impulse_wave', 'Elliott impulse wave'], ['ElliottCorrection', 'elliott_correction', 'Elliott correction wave'],
      ['ElliottTriangle', 'elliott_triangle_wave', 'Elliott triangle wave'], ['ElliottDoubleCombo', 'elliott_double_combo', 'Elliott double combo wave'],
      ['ElliottTripleCombo', 'elliott_triple_combo', 'Elliott triple combo wave'], ['CircleLines', 'cyclic_lines', 'Cyclic lines'], ['TimeCycles', 'time_cycles', 'Time cycles'], ['SineLine', 'sine_line', 'Sine line']]],
    ['Forecasting and measuring', [['RiskRewardLong', 'long_position', 'Long position'], ['RiskRewardShort', 'short_position', 'Short position'], ['Prediction', 'forecast', 'Position forecast'],
      ['BarsPattern', 'bars_pattern', 'Bars pattern'], ['GhostFeed', 'ghost_feed', 'Ghost feed'], ['Projection', 'projection', 'Sector'], ['AnchoredVWAP', 'anchored_vwap', 'Anchored VWAP'],
      ['FixedRangeVolumeProfile', 'fixed_range_volume_profile', 'Fixed range volume profile'], ['PriceRange', 'price_range', 'Price range'], ['DateRange', 'date_range', 'Date range'],
      ['DateAndPriceRange', 'date_and_price_range', 'Date and price range']]],
    ['Shapes', [['Brush', 'brush', 'Brush'], ['Highlighter', 'highlighter', 'Highlighter'], ['ArrowMarker', 'arrow_marker', 'Arrow marker'], ['Arrow', 'arrow', 'Arrow'],
      ['ArrowMarkUp', 'arrow_up', 'Arrow mark up'], ['ArrowMarkDown', 'arrow_down', 'Arrow mark down'], ['ArrowMarkLeft', 'arrow_left', 'Arrow mark left'], ['ArrowMarkRight', 'arrow_right', 'Arrow mark right'],
      ['Rectangle', 'rectangle', 'Rectangle'], ['RotatedRectangle', 'rotated_rectangle', 'Rotated rectangle'], ['Path', 'path', 'Path'], ['Circle', 'circle', 'Circle'], ['Ellipse', 'ellipse', 'Ellipse'],
      ['Polyline', 'polyline', 'Polyline'], ['Triangle', 'triangle', 'Triangle'], ['Arc', 'arc', 'Arc'], ['BezierQuadro', 'curve', 'Curve'], ['BezierCubic', 'double_curve', 'Double curve']]],
    ['Text and notes', [['Text', 'text', 'Text'], ['TextNote', 'text_note', 'Note'], ['PriceNote', 'price_note', 'Price note'], ['Note', 'note', 'Pin'], ['Table', 'table', 'Table'],
      ['Callout', 'callout', 'Callout'], ['Comment', 'comment', 'Comment'], ['PriceLabel', 'price_label', 'Price label'], ['Signpost', 'signpost', 'Signpost'], ['FlagMark', 'flag', 'Flag mark']]],
  ];
  const TOOLS = [];
  for (const [group, list] of GROUPS) for (const [n, id, label] of list) {
    const name = /^(cursor|dot|arrow|eraser)$/.test(n) && group === 'Cursors' ? n : 'LineTool' + n;
    TOOLS.push({ name, id, label, group });
  }
  const byName = new Map(TOOLS.map(t => [t.name, t]));
  const byId = new Map(TOOLS.map(t => [t.id, t]));
  const byLabel = new Map(TOOLS.filter(t => t.group !== 'Cursors').map(t => [t.label.toLowerCase(), t]));

  const load = (k, d) => { try { return JSON.parse(localStorage[k] || 'null') ?? d; } catch { return d; } };
  const store = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch {} };
  let favs = load('tveNtFav', ['trend_line', 'horizontal_ray', 'rectangle', 'fib_retracement', 'long_position', 'short_position', 'text']).filter(id => byId.has(id));
  let icons = load('tveNtFavIcons', {});            // tool id -> its icon's SVG, copied from the drawing menus
  let pos = load('tveNtFavPos', { x: 60, y: 44 });
  let shown = load('tveNtFavShow', true);

  const tv = () => window.tradingViewApi;
  const listeners = new Set();
  const changed = () => { store('tveNtFav', favs); draw(); for (const f of listeners) try { f(); } catch {} };

  // ── The floating bar ─────────────────────────────────────────────────────
  const bar = document.createElement('div');
  bar.className = 'tve-fav-bar';
  bar.style.cssText = 'position:fixed;z-index:60;display:flex;align-items:center;gap:1px;padding:2px;background:#1e222d;border:1px solid #363a45;' +
    'border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.4);color:#d1d4dc;user-select:none;font:12px -apple-system,BlinkMacSystemFont,"Trebuchet MS",Roboto,sans-serif';
  const grip = document.createElement('div');
  grip.title = 'Drag to move';
  grip.style.cssText = 'width:10px;height:28px;cursor:grab;background:radial-gradient(circle,#6a6d78 1px,transparent 1.5px) 0 0/5px 5px;opacity:.8;margin:0 2px';
  let drag = null;
  grip.addEventListener('pointerdown', e => { e.preventDefault(); drag = { x: e.clientX - pos.x, y: e.clientY - pos.y }; grip.setPointerCapture(e.pointerId); grip.style.cursor = 'grabbing'; });
  grip.addEventListener('pointermove', e => { if (!drag) return; pos = { x: e.clientX - drag.x, y: e.clientY - drag.y }; placeBar(); });
  grip.addEventListener('pointerup', () => { if (!drag) return; drag = null; grip.style.cursor = 'grab'; store('tveNtFavPos', pos); });

  function placeBar() {
    const w = bar.offsetWidth || 200, h = bar.offsetHeight || 34;
    pos.x = Math.max(0, Math.min(innerWidth - w, pos.x));
    pos.y = Math.max(0, Math.min(innerHeight - h, pos.y));
    bar.style.left = `${pos.x}px`; bar.style.top = `${pos.y}px`;
  }

  const abbr = label => label.split(/[\s/-]+/).filter(Boolean).map(w => w[0].toUpperCase()).join('').slice(0, 3);
  function draw() {
    const btns = favs.map(id => {
      const t = byId.get(id);
      const b = document.createElement('button');
      b.dataset.tool = id;
      b.title = t.label;
      b.style.cssText = 'all:unset;box-sizing:border-box;width:32px;height:32px;display:flex;align-items:center;justify-content:center;border-radius:4px;cursor:pointer;color:inherit;font-size:11px;font-weight:600';
      if (icons[id]) b.innerHTML = icons[id]; else b.textContent = abbr(t.label);
      b.onmouseenter = () => { if (!b.dataset.on) b.style.background = '#2a2e39'; };
      b.onmouseleave = () => { if (!b.dataset.on) b.style.background = ''; };
      b.onclick = () => {
        // Clicking the tool that's already picked goes back to the cursor, like the left toolbar does.
        const cur = tv()?.selectedLineTool?.();
        Promise.resolve(tv()?.selectLineTool?.(cur === id ? 'cursor' : id)).catch(() => {}).finally(sync);
      };
      return b;
    });
    bar.replaceChildren(grip, ...btns);
    bar.style.display = shown && favs.length ? 'flex' : 'none';
    if (!bar.isConnected && document.body) document.body.append(bar);
    placeBar(); sync();
  }

  // Lights up the picked tool.
  let lastTool = null;
  function sync() {
    let cur = null;
    try { cur = tv()?.selectedLineTool?.(); } catch {}
    lastTool = cur;
    for (const b of bar.querySelectorAll('button[data-tool]')) {
      const on = b.dataset.tool === cur;
      if (on) b.dataset.on = '1'; else delete b.dataset.on;
      b.style.background = on ? 'rgba(41,98,255,.25)' : '';
      b.style.color = on ? '#2962ff' : '';
    }
  }

  // ── Stars in the drawing menus ───────────────────────────────────────────
  const STAR = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/></svg>';
  const STAR_O = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  function starItems() {
    let newIcon = false;
    // The left toolbar's group buttons show the last tool picked in each group: copy those icons too.
    for (const b of document.querySelectorAll('[data-name^="linetool-group-"] button[data-tooltip]')) {
      const t = byLabel.get(b.dataset.tooltip.toLowerCase()), svg = b.querySelector('svg');
      if (t && svg && !icons[t.id]) { icons[t.id] = svg.outerHTML; newIcon = true; }
    }
    for (const item of document.querySelectorAll('[data-role="menuitem"][data-name]')) {
      const t = byName.get(item.dataset.name);
      if (!t) continue;
      const svg = item.querySelector('[class*="icon-"] svg');
      if (svg && !icons[t.id]) { icons[t.id] = svg.outerHTML; newIcon = true; }
      let s = item.querySelector(':scope > .tve-fav-star');
      if (!s) {
        s = document.createElement('span');
        s.className = 'tve-fav-star';
        s.style.cssText = 'display:flex;align-items:center;justify-content:center;width:24px;height:24px;margin-left:6px;border-radius:4px;flex:none;cursor:pointer';
        // Stop the menu from picking the tool and closing when the star is clicked.
        for (const ev of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'touchstart']) s.addEventListener(ev, e => e.stopPropagation());
        s.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); set(t.id, !favs.includes(t.id)); });
        item.append(s);
        item.addEventListener('mouseenter', () => paint(s, t, true));
        item.addEventListener('mouseleave', () => paint(s, t, false));
      }
      paint(s, t, item.matches(':hover'));
    }
    if (newIcon) { store('tveNtFavIcons', icons); draw(); }
  }
  function paint(s, t, hover) {
    const on = favs.includes(t.id);
    // Only touch the DOM when it changes: the menu watcher would otherwise wake itself up every frame.
    if (s.dataset.on !== String(on)) { s.dataset.on = String(on); s.innerHTML = on ? STAR : STAR_O; }
    s.style.color = on ? '#f7c548' : '#868993';
    s.style.visibility = on || hover ? 'visible' : 'hidden';
    s.title = on ? 'Remove from favorites' : 'Add to favorites';
  }

  let queued = false;
  const mo = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; starItems(); }); } });
  const start = () => {
    if (!document.body) return setTimeout(start, 200);
    mo.observe(document.body, { childList: true, subtree: true });
    draw(); starItems();
  };
  start();
  const timer = setInterval(() => {
    try { if (tv()?.selectedLineTool?.() !== lastTool) sync(); } catch {}
    if (!bar.isConnected && document.body) draw();
  }, 300);
  const onResize = () => placeBar();
  addEventListener('resize', onResize);

  function set(id, on) {
    if (!byId.has(id)) return;
    favs = favs.filter(x => x !== id);
    if (on) favs.push(id);
    changed();
    starItems();
  }

  window.__tveNtFav = {
    groups: GROUPS.map(([g]) => g),
    tools: TOOLS,
    get: id => favs.includes(id),
    set,
    shown: () => shown,
    show(v) { shown = !!v; store('tveNtFavShow', shown); draw(); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    dispose() { clearInterval(timer); mo.disconnect(); removeEventListener('resize', onResize); bar.remove(); document.querySelectorAll('.tve-fav-star').forEach(s => s.remove()); },
  };
})();
