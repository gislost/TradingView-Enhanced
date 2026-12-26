// Builds the TradingView Enhanced browser extension (Chrome, Edge, Brave and other Chromium browsers) in the
// extension/ folder next to this file. It loads the same page scripts the launcher injects into TradingView
// Desktop (skin.js, colors.js, zerogex.js, panel.js, ai.js) into tradingview.com chart tabs.
//   node extension.mjs    pull the indicators, fetch the color themes, then (re)build extension/
// launch.mjs also rebuilds it on every launch, so it stays current with updates. After a rebuild, click the
// reload button on the extension in the browser's extensions page.
//
// What the extension can do: run those page scripts on tradingview.com/chart pages, run the backgrounds,
// color themes, ICT indicators and the panel (ntkeep.js, ninja.js, nttf.js, ntrisk.js, skin.js, colors.js, ntind.js, ntfav.js, panel.js) in NinjaTrader Web's TradingView chart
// (web-trader.ninjatrader.com), and call the Claude API
// (api.anthropic.com) from its background worker for Ask Claude. The worker also reads the public gamma levels
// page on zerogex.io, to fill in the ZeroGEX indicator (zerogex.js). Its toolbar popup (gt-popup.js) logs
// backtest trades to a journal server and, through activeTab, screenshots only the tab it was opened on.
// On alltra.app (gt-alltra.js) it adds a button that sends the optimizer chart to that server. The server
// has no built-in address: you type it in the popup or on the settings page (gt-options.js), and only then
// does the browser ask to let the extension reach that one site. Nothing else: no other sites, no tabs,
// history, cookies or downloads permissions.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATES, pageInstall } from './templates.mjs';
import { pull as pullIndicators, load as loadIndicators, pageSave as saveIndicators } from './indicators.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const EXT_DIR = join(here, 'extension');

// chartthemes.com ships its theme list as JSON inside its JS bundle. Fetched fresh each launch;
// if the site changes or is down, the picker still has the built-in presets.
export async function chartThemes() {
  try {
    const html = await (await fetch('https://chartthemes.com/', { signal: AbortSignal.timeout(8000) })).text();
    const src = html.match(/src="(\/static\/js\/main\.[^"]+\.js)"/)[1];
    const js = await (await fetch(`https://chartthemes.com${src}`, { signal: AbortSignal.timeout(8000) })).text();
    const raw = js.match(/JSON\.parse\('(\[\{"created_at".*?\])'\)/)[1];
    return JSON.parse(raw.replace(/\\'/g, "'")).filter(t => !t.is_hidden);
  } catch {
    return [];
  }
}

// The globals the page scripts read (color themes, version, drawing templates, indicators).
export function pageData({ themes, indicators, version }) {
  return [
    `window.__tvChartThemes = ${JSON.stringify(themes)};`,
    `window.__tvVersion = ${JSON.stringify(version)};`,
    `window.__tvTemplates = { list: ${JSON.stringify(TEMPLATES)}, install: ${pageInstall} };`,
    `window.__tvIndicators = { list: ${JSON.stringify(indicators)}, save: ${saveIndicators} };`,
  ].join('\n');
}

const COPY = {
  'skin.js': 'skin.js', 'colors.js': 'colors.js', 'zerogex.js': 'zerogex.js', 'zerogex-core.js': 'zerogex-core.js', 'panel.js': 'panel.js', 'ai.js': 'ai.js',
  'page.js': 'ext-page.js', 'bridge.js': 'ext-bridge.js', 'background.js': 'ext-background.js',
  'anthropic.js': 'ext-anthropic.js', 'claude-core.js': 'claude-core.js', 'ninja.js': 'ninja.js', 'ntind.js': 'ntind.js', 'ntfav.js': 'ntfav.js', 'nttf.js': 'nttf.js', 'ntrisk.js': 'ntrisk.js', 'ntkeep.js': 'ntkeep.js',
  'gt-api.js': 'gt-api.js', 'gt-popup.js': 'gt-popup.js', 'gt-options.js': 'gt-options.js', 'gt-alltra.js': 'gt-alltra.js', 'alltra-zoom.js': 'alltra-zoom.js',
};

export function buildExtension({ themes, indicators, version }) {
  mkdirSync(EXT_DIR, { recursive: true });
  const charts = ['https://*.tradingview.com/chart/*'];
  // NinjaTrader Web's chart is TradingView's charting library in a blob: iframe. all_frames plus
  // match_origin_as_fallback (Chrome 119+) loads the scripts into that iframe; ninja.js decides per frame
  // what runs. Templates, indicators and Ask Claude need a TradingView account, so they aren't loaded there.
  const ninja = ['https://web-trader.ninjatrader.com/*'];
  const manifest = {
    manifest_version: 3,
    name: 'TradingView Enhanced',
    version: `1.0.${Number(version) || 0}`,
    description: 'Chart skins, color themes, ICT drawing templates and indicators, and Ask Claude for TradingView charts. Chart backgrounds and color themes for NinjaTrader Web.',
    minimum_chrome_version: '119',
    // activeTab: the toolbar popup screenshots the tab you opened it on, for the backtest trade.
    permissions: ['storage', 'activeTab'],
    // alltra.app: the Send-to-backtest button on Alltra's optimizer, and screenshots of that tab.
    // zerogex.io: the free gamma levels page.
    host_permissions: ['https://api.anthropic.com/*', 'https://zerogex.io/*', 'https://alltra.app/*', 'https://*.alltra.app/*'],
    // Your journal server: none is granted at install. When you save its address, the extension asks
    // for that one site (chrome.permissions.request), and gives it up again when you change or remove it.
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: { default_title: 'Log a backtest trade', default_popup: 'popup.html' },
    options_ui: { page: 'options.html', open_in_tab: true },
    background: { service_worker: 'background.js', type: 'module' },
    content_scripts: [
      { matches: charts, js: ['data.js', 'page.js', 'skin.js', 'colors.js', 'zerogex.js', 'panel.js', 'ai.js'], world: 'MAIN', run_at: 'document_idle' },
      { matches: charts, js: ['bridge.js'], run_at: 'document_idle' },
      { matches: ['https://alltra.app/*', 'https://*.alltra.app/*'], js: ['gt-alltra.js'], run_at: 'document_idle' },
      { matches: ['https://alltra.app/*', 'https://*.alltra.app/*'], js: ['alltra-zoom.js'], world: 'MAIN', run_at: 'document_start' },
      // Stay logged in (off unless switched on): must run before NinjaTrader's own scripts, in its top page only.
      { matches: ninja, js: ['ntkeep.js'], world: 'MAIN', run_at: 'document_start' },
      { matches: ninja, js: ['data-ninja.js', 'ninja.js', 'nttf.js', 'ntrisk.js', 'skin.js', 'colors.js', 'ntind.js', 'ntfav.js', 'panel.js'], world: 'MAIN', run_at: 'document_idle', all_frames: true, match_origin_as_fallback: true },
    ],
  };
  writeFileSync(join(EXT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(join(EXT_DIR, 'data.js'), pageData({ themes, indicators, version }) + '\n');
  // Only the chart iframe (blob:) needs the theme list; the scripts also load into NinjaTrader's other frames.
  writeFileSync(join(EXT_DIR, 'data-ninja.js'), [
    `if (location.protocol === 'blob:') window.__tvChartThemes = ${JSON.stringify(themes)};`,
    `window.__tvVersion = ${JSON.stringify(version)};`,
  ].join('\n') + '\n');
  writeFileSync(join(EXT_DIR, 'popup.html'), '<!doctype html><html><head><meta charset="utf-8"><title>Backtest journal</title></head><body><script type="module" src="gt-popup.js"></script></body></html>\n');
  writeFileSync(join(EXT_DIR, 'options.html'), '<!doctype html><html data-page="options"><head><meta charset="utf-8"><title>TradingView Enhanced settings</title></head><body><script type="module" src="gt-options.js"></script></body></html>\n');
  for (const [to, from] of Object.entries(COPY)) writeFileSync(join(EXT_DIR, to), readFileSync(join(here, from)));
  return EXT_DIR;
}

if (process.argv[1]?.endsWith('extension.mjs')) {
  console.log('Indicators:', await pullIndicators());
  const version = JSON.parse(readFileSync(join(here, 'version.json'), 'utf8')).version;
  const dir = buildExtension({ themes: await chartThemes(), indicators: loadIndicators(), version });
  console.log(`Built the browser extension (version ${version}) in:\n  ${dir}`);
  if (!existsSync(join(dir, 'manifest.json'))) process.exitCode = 1;
}
