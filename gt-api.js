// Browser extension: talks to your GrayTrading server for backtest logging. Used by the toolbar popup
// (gt-popup.js), the settings page (gt-options.js) and the background worker (ext-background.js, for the
// in-page Send button on alltra.app).
// There is no built-in address. You type your server's address once (kept in the extension's storage as
// gtServer), and the extension asks the browser for access to that one site. Until both are done nothing
// is sent anywhere. Requests carry that site's own sign-in cookie, so you stay signed in there and the
// extension never sees or stores a password.

// Checks and tidies an address someone typed: http(s) only, no user name, query or #, no trailing slash.
// A bare host ("trading.example.com") gets https:// in front. Returns the address or throws saying what's wrong.
export function cleanServer(input) {
  let s = String(input ?? '').trim();
  if (!s) throw new Error('Type your server address, like https://trading.example.com');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { throw new Error("That isn't a web address. Type one like https://trading.example.com"); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('The address has to start with https:// (or http://).');
  if (!u.hostname) throw new Error("That address has no site name. Type one like https://trading.example.com");
  // The browser escapes odd characters in a site name ("exa mple.com" becomes exa%20mple.com) instead of refusing it.
  if (!/^([a-z\d-]+(\.[a-z\d-]+)*\.?|\[[\da-f:.]+\])$/i.test(u.hostname)) throw new Error("That isn't a web address. Type one like https://trading.example.com");
  if (u.username || u.password) throw new Error('Leave the user name and password out of the address.');
  return (u.origin + u.pathname).replace(/\/+$/, '');
}

// The browser permission for a server: that host, any port and path.
export const accessPattern = server => { const u = new URL(server); return `${u.protocol}//${u.hostname}/*`; };
export const serverHost = server => { try { return new URL(server).host; } catch { return String(server || ''); } };

export const getServer = async () => (await chrome.storage.local.get('gtServer')).gtServer || null;
export const hasAccess = server => chrome.permissions.contains({ origins: [accessPattern(server)] });

// The two states before anything can be sent. Errors carry them as .code (with .status 0).
export const NO_SERVER = 'no-server', NO_ACCESS = 'no-access';

// The server to call. Throws a NO_SERVER or NO_ACCESS error instead of calling anything.
export async function server() {
  const s = await getServer();
  if (!s) throw Object.assign(new Error('Set your server address first.'), { status: 0, code: NO_SERVER });
  if (!(await hasAccess(s))) {
    throw Object.assign(new Error(`Allow the extension to reach ${serverHost(s)} first.`), { status: 0, code: NO_ACCESS, server: s });
  }
  return s;
}

// Saves the address and asks the browser for access to that site. Call it straight from a click: the
// browser only shows its prompt for one. `current` is the address saved now, if any. Changing to another
// address forgets the session picks that belonged to the old server and gives up access to its site.
// Returns { server, granted }.
export async function saveServer(input, current = null) {
  const s = cleanServer(input);
  const pattern = accessPattern(s);
  // The request goes first, while the click still counts; the save doesn't wait for the answer, so it
  // sticks even if the browser closes the popup to show its prompt.
  const ask = chrome.permissions.request({ origins: [pattern] });
  const saved = Promise.all(s === current ? [] : [
    chrome.storage.local.set({ gtServer: s }),
    current ? chrome.storage.local.remove(['gtSession', 'gtAlltraLinks', 'gtAlltraAsked']) : null,
  ]);
  let granted = false;
  try { granted = await ask; } catch {}
  await saved;
  if (current && current !== s) await dropAccess(current, pattern);
  return { server: s, granted };
}

// Asks again for access to the saved server (after it was refused). Call it straight from a click.
export const allowAccess = s => chrome.permissions.request({ origins: [accessPattern(s)] }).catch(() => false);

// Forgets the address and gives up access to its site.
export async function clearServer(current) {
  await chrome.storage.local.remove(['gtServer', 'gtSession', 'gtAlltraLinks', 'gtAlltraAsked']);
  if (current) await dropAccess(current);
}

// Access to a site the extension always has (alltra.app, api.anthropic.com) can't be removed; that's fine.
async function dropAccess(old, keep = null) {
  try {
    const p = accessPattern(old);
    if (p !== keep) await chrome.permissions.remove({ origins: [p] });
  } catch {}
}

async function call(path, opts = {}) {
  const base = await server();
  let res;
  try {
    res = await fetch(base + path, { credentials: 'include', cache: 'no-store', ...opts });
  } catch {
    throw Object.assign(new Error(`Couldn't reach ${serverHost(base)}. Check the address and your connection.`), { status: 0 });
  }
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw Object.assign(new Error(data.error || `GrayTrading said ${res.status}`), { status: res.status });
  return data;
}

export const listSessions = async () => (await call('/api/backtests')).backtests || [];
export const getSession = id => call(`/api/backtests/${+id}`);
export const createSession = async b => (await call('/api/backtests', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b),
})).backtest;

// Stores a candle window as a GrayTrading chart (POST /api/charts/upload). Returns { key, bars, ... }.
export async function uploadChart(c) {
  const data = await call('/api/charts/upload', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c),
  });
  return data.chart;
}

// Last session used, kept in the extension's storage.
export const lastSession = async () => (await chrome.storage.local.get('gtSession')).gtSession || null;
export const rememberSession = id => chrome.storage.local.set({ gtSession: +id });

// The session to log into: the one asked for, else the last one used if it still exists, else the newest.
export async function pickSession(id) {
  const list = await listSessions();
  if (!list.length) throw Object.assign(new Error('No backtest sessions yet. Make one in GrayTrading first.'), { status: 404 });
  const want = id || await lastSession();
  return list.find(b => b.id === +want) || list[0];
}

// A data: URL from captureVisibleTab -> WebP (JPEG if WebP isn't available) at most 1600px on the long
// side and under 1 MB, the same limits GrayTrading's own uploader keeps to.
const MAX_SIDE = 1600, MAX_BYTES = 1024 * 1024;
export async function shrink(src) {
  const bmp = await createImageBitmap(src instanceof Blob ? src : await (await fetch(src)).blob());
  let side = MAX_SIDE;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const q = [0.85, 0.75, 0.65][attempt] ?? 0.6;
    let blob = await canvas.convertToBlob({ type: 'image/webp', quality: q }).catch(() => null);
    if (!blob || blob.type !== 'image/webp') blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: q });
    if (blob.size <= MAX_BYTES) return { blob, width: w, height: h };
    if (attempt >= 2) side = Math.round(side * 0.75);
  }
  throw new Error('That screenshot is still over 1 MB after shrinking.');
}

export async function uploadImage(src) {
  const { blob, width, height } = await shrink(src);
  const data = await call('/api/images', {
    method: 'POST',
    headers: { 'content-type': blob.type, 'x-width': String(width), 'x-height': String(height) },
    body: blob,
  });
  return data.image;
}

const num = v => (v === '' || v == null || !Number.isFinite(+v) ? null : +v);
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Uploads the screenshots (data: URLs or Blobs, at most 4), then adds the trade. Returns { trade, session }.
// The fields GrayTrading keeps on a backtest trade, cleaned up.
const tradeBody = t => ({
    date: /^\d{4}-\d{2}-\d{2}$/.test(t.date || '') ? t.date : today(),
    direction: t.direction === 'short' ? 'short' : 'long',
    r: Math.round(+t.r * 100) / 100,
    setup: String(t.setup || '').slice(0, 40),
    tags: (t.tags || []).map(x => String(x).trim()).filter(Boolean).slice(0, 12),
    note: String(t.note || '').slice(0, 2000),
    entry: num(t.entry), stop: num(t.stop), exit: num(t.exit),
});

export async function logTrade(sessionId, t, shots = []) {
  const ids = [];
  for (const s of shots.slice(0, 4)) ids.push((await uploadImage(s)).id);
  const body = { ...tradeBody(t), images: ids };
  if (typeof t.chart === 'string' && /^[0-9a-f]{32}$/.test(t.chart)) body.chart = t.chart;
  const data = await call(`/api/backtests/${+sessionId}/trades`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  await rememberSession(sessionId);
  return data;
}

// Change a logged trade (all its fields are sent again; its screenshots and chart stay as they are).
export async function updateTrade(id, t) {
  return call(`/api/bt-trades/${+id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tradeBody(t)) });
}

// R from prices when the page gives entry/stop/exit but no R.
export function rFromPrices({ direction, entry, stop, exit }) {
  [entry, stop, exit] = [num(entry), num(stop), num(exit)];
  if (entry == null || stop == null || exit == null || entry === stop) return null;
  const risk = Math.abs(entry - stop);
  const r = (direction === 'short' ? entry - exit : exit - entry) / risk;
  return Math.round(r * 100) / 100;
}
