// Injected into the TradingView chart page. Chart color themes and readable drawing text; the UI is in panel.js.
// Themes: built-in presets matching the skins, plus every theme from chartthemes.com
// (launch.mjs fetches that list and sets window.__tvChartThemes), plus pasted hex colors.
(() => {
  // NinjaTrader Web: only inside its TradingView chart iframe (see ninja.js).
  if (window.__tveNT && window.__tveNT !== 'chart') return;
  window.__tvColors?.dispose?.();
  // TradingView's chart API, or on NinjaTrader the stand-in ninja.js makes from the charting library.
  const tvApi = () => window.__tveApi || window.TradingViewApi;

  const PRESETS = [
    { name: 'Synthwave', bull: '#2EE6A6', bear: '#FF4F7B', bg: '#0A0214', text: '#C9B8E8' },
    { name: 'Aurora', bull: '#19FFB0', bear: '#FF5D8F', bg: '#020611', text: '#A7C4D4' },
    ...(window.__tveNT ? [{ name: 'NinjaTrader', bull: '#03946C', bear: '#F80746', bg: '#07090E', text: '#B3B8BF' }] : []),
    { name: 'Matrix', bull: '#39FF7A', bear: '#0D3D1F', bearBorder: '#39FF7A', bearWick: '#39FF7A', bg: '#020A04', text: '#7DFFA8' },
    // NQCam's posted chart settings. hideEth: no shading over electronic trading hours.
    { name: 'NQCam', bull: '#B2B5BE', bullWick: '#000000', bullBorder: '#000000', bear: '#434651', bearWick: '#000000', bearBorder: '#000000', bg: '#D1D4DC', text: '#000000', hideEth: true },
  ];

  // chartthemes.com JSON -> our shape
  const fromChartThemes = t => ({
    name: t.name, source: 'chartthemes.com',
    bull: t.bullish_color, bullWick: t.bullish_wick_color, bullBorder: t.bullish_border_color,
    bear: t.bearish_color, bearWick: t.bearish_wick_color, bearBorder: t.bearish_border_color,
    bg: t.background_color, text: t.text_color,
  });

  // Remote theme data is untrusted: only well-formed hex colors and escaped names reach the DOM.
  const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v);
  const valid = t => ['bull', 'bear', 'bg', 'text', 'bullWick', 'bullBorder', 'bearWick', 'bearBorder'].every(k => t[k] === undefined || isHex(t[k]));

  const withAlpha = (hex, a) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  };

  // With an animated skin on, the chart area is see-through but the price/time scales and legend boxes still
  // paint the theme background. A light theme (e.g. "Love For The Game", #FFF0F5) then shows as washed-out
  // boxes over the dark scene, so the skin's own backdrop color stands in for the theme background.
  // With the skin off, the theme's real background is used.
  const themeBg = t => window.__tvSkin?.backdrop?.() || t.bg;
  function overridesFor(t) {
    const up = t.bull, down = t.bear;
    const bg = themeBg(t);
    let text = t.text;
    if (bg !== t.bg) {
      const fixed = readable(parseColor(t.text), parseColor(bg));
      if (fixed) text = '#' + fixed.map(v => v.toString(16).padStart(2, '0')).join('');
    }
    const o = {
      'paneProperties.backgroundType': 'solid',
      'paneProperties.background': bg,
      'paneProperties.vertGridProperties.color': withAlpha(text, 0.06),
      'paneProperties.horzGridProperties.color': withAlpha(text, 0.06),
      'scalesProperties.textColor': text,
      'scalesProperties.lineColor': withAlpha(text, 0.15),
      'mainSeriesProperties.barStyle.upColor': up,
      'mainSeriesProperties.barStyle.downColor': down,
    };
    for (const style of ['candleStyle', 'hollowCandleStyle', 'haStyle']) {
      Object.assign(o, {
        [`mainSeriesProperties.${style}.upColor`]: up,
        [`mainSeriesProperties.${style}.downColor`]: down,
        [`mainSeriesProperties.${style}.borderUpColor`]: t.bullBorder || up,
        [`mainSeriesProperties.${style}.borderDownColor`]: t.bearBorder || down,
        [`mainSeriesProperties.${style}.wickUpColor`]: t.bullWick || up,
        [`mainSeriesProperties.${style}.wickDownColor`]: t.bearWick || down,
        [`mainSeriesProperties.${style}.drawWick`]: true,
        [`mainSeriesProperties.${style}.drawBorder`]: true,
      });
    }
    return o;
  }

  // The shading behind electronic trading hours. A theme with hideEth makes it fully see-through; the next theme
  // without it puts back what was there before.
  function ethShading(chart, i, hide) {
    try {
      const v = chart.chartModel().sessions().properties().childs().sessionHighlight.childs().backgrounds.childs().electronic.childs().transparency;
      const key = `tveEthShading${i}`, saved = localStorage[key];
      if (hide) {
        if (saved === undefined) localStorage[key] = v.value();
        v.setValue(100);
      } else if (saved !== undefined) {
        v.setValue(Number(saved));
        delete localStorage[key];
      }
    } catch {}
  }

  // Applies to every chart in the layout.
  function apply(t) {
    const api = tvApi();
    const n = api.chartsCount ? api.chartsCount() : 1;
    for (let i = 0; i < n; i++) {
      api.chart(i).applyOverrides(overridesFor(t));
      ethShading(api.chart(i), i, t.hideEth === true);
    }
    try { localStorage.tvColorTheme = t.name; localStorage.tvColorThemeData = JSON.stringify(t); } catch {}
  }

  // The theme last picked (stored, or looked up by name for themes picked before it was stored).
  function lastTheme() {
    try {
      const t = JSON.parse(localStorage.tvColorThemeData || 'null');
      if (t && valid(t) && isHex(t.bg) && isHex(t.text)) return t;
    } catch {}
    const name = current();
    return name ? themes().find(x => x.name === name) || null : null;
  }
  // Re-apply it when the skin changes, since the backdrop changes with it.
  function reapply() {
    const t = lastTheme();
    if (t && tvApi()?.chart) apply(t);
  }
  window.addEventListener('tv-skin-change', reapply);
  // Once at startup: fix a chart whose background doesn't match the theme + skin (e.g. a light theme picked
  // before this fix). Leaves it alone when it already matches, so manual tweaks elsewhere aren't overwritten.
  const startupTimer = setInterval(() => {
    let chart;
    try { chart = tvApi().chart(0); chart.chartModel().backgroundColor().value(); } catch { return; }
    clearInterval(startupTimer);
    const t = lastTheme();
    if (!t) return;
    const have = parseColor(chart.chartModel().backgroundColor().value()), want = parseColor(themeBg(t));
    if (!have || have.slice(0, 3).join() !== want.slice(0, 3).join()) apply(t);
  }, 1500);

  // Accepts chartthemes.com hex values pasted in page order
  // (bear body, bear wick, bear border, bull body, bull wick, bull border, background, foreground, text),
  // or just "bull bear background text".
  function parsePasted(s) {
    const hex = s.match(/#[0-9a-f]{6}\b/gi) || [];
    if (hex.length >= 9) return { name: 'Pasted', bear: hex[0], bearWick: hex[1], bearBorder: hex[2], bull: hex[3], bullWick: hex[4], bullBorder: hex[5], bg: hex[6], text: hex[8] };
    if (hex.length >= 4) return { name: 'Pasted', bull: hex[0], bear: hex[1], bg: hex[2], text: hex[3] };
    return null;
  }

  // ── Readable drawing text ────────────────────────────────────────────────
  // Every few seconds, any drawing text that's hard to read against what's actually behind the chart
  // (the skin, or the chart background) is nudged darker or lighter, keeping its hue. The original
  // color is remembered per drawing, so changing skin/theme recomputes from it, not from the nudged one.
  const parseColor = s => {
    let m = /^#([0-9a-f]{6})/i.exec(s);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
    m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+))?/i.exec(s);
    return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
  };
  const lum = ([r, g, b]) => {
    const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const MIN_CONTRAST = 4.5;
  function readable(col, bg) {
    if (contrast(col, bg) >= MIN_CONTRAST) return null;
    const to = lum(bg) > 0.4 ? 0 : 255;
    for (let k = 0.05; k <= 1.001; k += 0.05) {
      const c = col.slice(0, 3).map(v => Math.round(v + (to - v) * k));
      if (contrast(c, bg) >= MIN_CONTRAST) return c;
    }
    return [to, to, to];
  }

  const ORIG_KEY = 'tvTextOrig'; // { "<shapeId>|<prop>": { orig, written } }
  let origs = {};
  try { origs = JSON.parse(localStorage[ORIG_KEY] || '{}'); } catch {}
  const autoFix = () => { try { return localStorage.tvTextFix !== 'off'; } catch { return true; } };

  function backdrop(chart) {
    const skin = window.__tvSkin?.backdrop?.();
    if (skin) return parseColor(skin);
    try { return parseColor(chart.chartModel().backgroundColor().value()); } catch { return null; }
  }

  // Drawing templates, colored for the chart they're saved from. Their colors are made for dark charts, so on a light
  // one each color too pale to see is darkened, keeping its hue. NQCam's own templates are already made for light.
  const templateBg = () => { try { return backdrop(tvApi().chart(0)); } catch { return null; } };
  // What the templates' colors depend on: 'dark' (they're all the same there), or a light background's color. Null
  // until the chart is ready.
  const templateShade = () => { const bg = templateBg(); return bg && (lum(bg) > 0.4 ? bg.slice(0, 3).join() : 'dark'); };
  function fitTemplates(list) {
    const bg = templateBg();
    if (!bg || lum(bg) <= 0.4) return list;
    const fit = v => {
      if (typeof v === 'string') {
        const col = /^rgba?\(/i.test(v) && parseColor(v), c = col && readable(col, bg);
        return c ? `rgba(${c.join(', ')}, ${col[3]})` : v;
      }
      return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fit(x)])) : v;
    };
    return list.map(t => (/\bNQCam\b/.test(t.name) ? t : { ...t, content: fit(t.content) }));
  }

  function fixText() {
    const api = tvApi();
    if (!api?.chart) return;
    let changed = false;
    const n = api.chartsCount ? api.chartsCount() : 1;
    for (let i = 0; i < n; i++) {
      const chart = api.chart(i), bg = backdrop(chart);
      if (!bg) continue;
      for (const { id } of chart.getAllShapes()) {
        let shape, props;
        try { shape = chart.getShapeById(id); props = shape.getProperties(); } catch { continue; }
        for (const key of Object.keys(props)) {
          if (!/^text_?color$/i.test(key) || typeof props[key] !== 'string') continue;
          const k = `${id}|${key}`, cur = props[key], rec = origs[k];
          // If the user recolored it since we last touched it, their color is the new original.
          const orig = rec && rec.written === cur ? rec.orig : cur;
          const col = parseColor(orig);
          if (!col) continue;
          const fixed = autoFix() ? readable(col, bg) : null;
          const want = fixed ? `rgba(${fixed.join(', ')}, ${col[3]})` : orig;
          if (want !== cur) { shape.setProperties({ [key]: want }); changed = true; }
          if (want !== orig) origs[k] = { orig, written: want };
          else if (rec) { delete origs[k]; changed = true; }
        }
      }
    }
    if (changed) try { localStorage[ORIG_KEY] = JSON.stringify(origs); } catch {}
  }
  const fixTimer = setInterval(() => { try { fixText(); } catch (e) { console.warn('[tv-colors]', e); } }, 2000);

  const themes = () => [...PRESETS.map(p => ({ ...p, source: 'built-in' })), ...(window.__tvChartThemes || []).map(fromChartThemes)].filter(valid);
  const current = () => { try { return localStorage.tvColorTheme || null; } catch { return null; } };
  const setAutoFix = on => { try { localStorage.tvTextFix = on ? 'on' : 'off'; } catch {} fixText(); };

  window.__tvColors = { apply, themes, current, parsePasted, autoFix, setAutoFix, fixText, fitTemplates, templateShade, presets: PRESETS,
    dispose: () => { clearInterval(fixTimer); clearInterval(startupTimer); window.removeEventListener('tv-skin-change', reapply); },
  };
})();
