// Browser extension: talks to GrayTrading (trading.grayhub.dev) for backtest logging. Used by the toolbar
// popup (gt-popup.js) and the background worker (ext-background.js, for the in-page Send button).
// Requests carry the site's own sign-in cookie (the extension has host permission for trading.grayhub.dev),
// so you stay signed in there and the extension never sees or stores a password.
export const GT = 'https://trading.grayhub.dev';

async function call(path, opts = {}) {
  let res;
  try {
    res = await fetch(GT + path, { credentials: 'include', cache: 'no-store', ...opts });
  } catch {
    throw Object.assign(new Error("Couldn't reach GrayTrading. Check your connection."), { status: 0 });
  }
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw Object.assign(new Error(data.error || `GrayTrading said ${res.status}`), { status: res.status });
  return data;
}

export const listSessions = async () => (await call('/api/backtests')).backtests || [];
export const getSession = id => call(`/api/backtests/${+id}`);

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
