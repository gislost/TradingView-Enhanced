// Browser extension, background worker. Runs Ask Claude (claude-core.js) with the official Anthropic SDK
// (anthropic.js, bundled from @anthropic-ai/sdk). The API key is kept in the extension's own storage and
// never reaches the TradingView page. Read-only: Claude's only tool is web search, as in the launcher.
import Anthropic from './anthropic.js';
import { createClaude } from './claude-core.js';
import { handleZeroGex } from './zerogex-core.js';
import { server, listSessions, createSession, logTrade, updateTrade, uploadChart } from './gt-api.js';

// The worker is stopped when idle, so chats are kept in session storage (cleared when the browser closes)
// and follow-up questions still have the earlier answers.
const KEEP = 10;
const convos = new Map();
const ready = chrome.storage.session.get('convos')
  .then(r => { for (const [k, v] of r.convos || []) convos.set(k, v); })
  .catch(() => {});
const persist = () => {
  while (convos.size > KEEP) convos.delete(convos.keys().next().value);
  chrome.storage.session.set({ convos: [...convos] }).catch(() => {});
};

const handle = createClaude({
  Anthropic,
  getKey: async () => (await chrome.storage.local.get('claudeKey')).claudeKey || null,
  saveKey: key => chrome.storage.local.set({ claudeKey: key }),
  keyNote: 'Saved only in this browser, in the TradingView Enhanced extension. The key stays in the extension and is never put into the TradingView page.',
  convos,
  persist,
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'claude' || !/^https:\/\/([\w-]+\.)*tradingview\.com$/.test(port.sender?.origin || '')) return port.disconnect();
  port.onMessage.addListener(async payload => {
    if (typeof payload !== 'string') return;
    const reply = obj => { try { port.postMessage(obj); } catch {} };
    if (handleZeroGex(payload, reply)) return; // gamma levels from zerogex.io
    await ready;
    handle(payload, reply);
  });
});

// Backtest logging for the Send button on alltra.app (gt-alltra.js). Only that site's content
// script may ask. The requests go to the server address you set (gt-api.js) with your own signed-in
// session there; with no address set they go nowhere and the answer says so.
const ALLTRA = /^https:\/\/([\w-]+\.)*alltra\.app$/;
async function gtHandle(m, sender) {
  switch (m.type) {
    case 'gt-sessions':
      return { sessions: (await listSessions()).map(b => ({ id: b.id, name: b.name, instrument: b.instrument || '' })) };
    case 'gt-create': {
      const backtest = await createSession({ name: String(m.name || 'Alltra session').slice(0, 80), instrument: String(m.instrument || '').slice(0, 30), notes: String(m.notes || '').slice(0, 4000), win_r: 2, is_public: false });
      await chrome.storage.local.set({ gtSession: backtest.id });
      return { session: backtest, url: `${await server()}/backtests/${backtest.id}` };
    }
    case 'gt-log': {
      const shots = (m.shots || []).filter(s => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 4);
      const out = await logTrade(+m.session, m.trade || {}, shots);
      return { ok: true, id: out?.trade?.id || null, url: `${await server()}/backtests/${+m.session}` };
    }
    case 'gt-options':
      // The settings page, where the server address is set (content scripts can't open it themselves).
      await chrome.runtime.openOptionsPage();
      return { ok: true };
    case 'gt-update':
      await updateTrade(+m.id, m.trade || {});
      return { ok: true };
    case 'gt-chart': {
      // A candle window read from Alltra's chart data, with the trade's entry, exit and stop as marks.
      const c = m.chart || {};
      const chart = await uploadChart({
        interval: c.interval, symbol: c.symbol, instrument: c.instrument, date: c.date, source: 'Alltra',
        candles: c.candles, marks: c.marks, entry_price: c.entry, exit_price: c.exit, direction: c.direction,
      });
      return { chart };
    }
    case 'gt-capture':
      try {
        return { url: await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' }) };
      } catch {
        throw new Error("Couldn't screenshot this tab. Open the extension's toolbar popup to log the trade with a screenshot.");
      }
  }
  throw new Error('Unknown request');
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!String(m?.type).startsWith('gt-') || sender.id !== chrome.runtime.id || !ALLTRA.test(sender.origin || '')) return;
  gtHandle(m, sender).then(reply, e => reply({ error: e.message || String(e), status: e.status || 0, code: e.code || null }));
  return true;
});
