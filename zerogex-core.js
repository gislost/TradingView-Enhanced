// Reads today's gamma levels from ZeroGEX's free public page, for the launcher (launch.mjs, Node) and the browser
// extension (ext-background.js). The TradingView page can't fetch another site itself, so zerogex.js asks here.
// One page has all six symbols (SPX, SPY, QQQ, NDX, ES, NQ), about 15 minutes delayed, no login. Nothing about you
// or your chart is sent: it's a plain page request without cookies, at most once every 5 minutes.
const URL = 'https://zerogex.io/spx-gamma-levels';
export const SYMBOLS = ['SPX', 'SPY', 'QQQ', 'NDX', 'ES', 'NQ'];
const FIELDS = { callWall: 'Call wall', gammaFlip: 'Gamma flip', putWall: 'Put wall', maxPain: 'Max pain' };
const MAX_AGE = 5 * 60e3, RETRY = 60e3;

// Each symbol has a card: <h2>NQ</h2> … rows of label, note, value … "Snapshot: <date>".
// Returns { NQ: { callWall, gammaFlip, putWall, maxPain, asOf } }. A level ZeroGEX leaves blank is null.
// A card that doesn't look as expected is left out, so a redesign of the site can't put wrong numbers on a chart.
export function parseLevels(html) {
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, '');
  const out = {};
  for (const part of text.split(/<h2\b[^>]*>/).slice(1)) {
    const sym = part.match(/^\s*([A-Z]+)\s*<\/h2>/)?.[1];
    if (!SYMBOLS.includes(sym) || out[sym]) continue;
    const cells = part.split(/<[^>]*>/).map(s => s.trim()).filter(Boolean);
    const end = cells.findIndex(c => c.startsWith('Snapshot:'));
    if (end < 0) continue;
    const row = { asOf: cells[end].slice(9).trim() };
    const ok = Object.entries(FIELDS).every(([key, label]) => {
      const i = cells.indexOf(label);
      if (i < 0 || i + 2 >= end) return false;
      const v = cells[i + 2].replace(/[$,]/g, ''); // label, note, value
      if (/^\d+(\.\d+)?$/.test(v) && +v > 0) row[key] = +v;
      else if (/^(—|–|-|n\/a)$/i.test(v)) row[key] = null;
      else return false;
      return true;
    });
    if (ok && /\d{4}/.test(row.asOf) && Object.keys(FIELDS).some(k => row[k])) out[sym] = row;
  }
  return out;
}

let cache = null, failed = null, busy = null;
async function load() {
  const r = await fetch(URL, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`ZeroGEX answered HTTP ${r.status}.`);
  const levels = parseLevels(await r.text());
  if (!Object.keys(levels).length) throw new Error('ZeroGEX’s page has changed, so the levels couldn’t be read.');
  return { levels, at: Date.now() };
}
export async function getLevels() {
  if (cache && Date.now() - cache.at < MAX_AGE) return cache;
  if (failed && Date.now() - failed.at < RETRY) throw failed.error;
  busy ||= load().then(c => { cache = c; failed = null; return c; }, error => { failed = { error, at: Date.now() }; throw error; })
    .finally(() => { busy = null; });
  return busy;
}

// Page request {"type":"zerogex"}. Returns true if it was one, so anything else goes on to Ask Claude.
export function handleZeroGex(payload, reply) {
  let m;
  try { m = JSON.parse(payload); } catch { return false; }
  if (m?.type !== 'zerogex') return false;
  getLevels().then(c => reply({ type: 'zerogex', ...c }), e => reply({ type: 'zerogex', error: e.message || String(e) }));
  return true;
}
