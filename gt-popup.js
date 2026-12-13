// Browser extension: the toolbar popup (top right). Logs a backtest trade into a GrayTrading session:
// pick the session (the last one is remembered), set direction, strategy, tags, note and date, then
// Win / Loss / BE (or a custom R). A screenshot of the current tab is attached when the popup opens;
// Ctrl+V adds a pasted image. If the tab has a chart the extension can read (see gt-page.js), its
// direction, prices and R are filled in. Trades go to the server address you set here or on the settings
// page (gt-options.js); until one is set, the popup asks for it and sends nothing.
import { getServer, serverHost, allowAccess, NO_SERVER, NO_ACCESS, listSessions, getSession, lastSession, rememberSession, logTrade, today, rFromPrices } from './gt-api.js';
import { serverForm } from './gt-options.js';

const CSS = `
:root { color-scheme: dark; --bg:#131722; --card:#1e222d; --line:#2a2e39; --text:#d1d4dc; --muted:#868b98; --acc:#2962ff;
  --win:#26a69a; --loss:#ef5350; --be:#787b86; }
* { box-sizing: border-box; }
body { margin:0; width: 360px; background: var(--bg); color: var(--text); font: 13px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { padding: 12px; display: grid; gap: 10px; }
header { display:flex; align-items:center; gap:8px; }
header b { font-size: 14px; flex:1; }
a { color: #6e9bff; text-decoration: none; }
a:hover { text-decoration: underline; }
label { display:grid; gap:3px; font-size: 11px; color: var(--muted); }
input, select, textarea { width:100%; background: var(--card); color: var(--text); border:1px solid var(--line); border-radius:6px;
  padding:6px 8px; font: inherit; outline: none; }
input:focus, select:focus, textarea:focus { border-color: var(--acc); }
textarea { resize: vertical; min-height: 44px; }
.row { display:flex; gap:8px; align-items:end; }
.row > * { flex:1; min-width: 0; }
.seg { display:flex; border:1px solid var(--line); border-radius:6px; overflow:hidden; }
.seg button { flex:1; background: var(--card); color: var(--muted); border:0; padding:6px 0; font: inherit; cursor:pointer; }
.seg button.on[data-dir=long] { background: rgba(38,166,154,.2); color: var(--win); }
.seg button.on[data-dir=short] { background: rgba(239,83,80,.2); color: var(--loss); }
.shots { display:flex; gap:6px; flex-wrap: wrap; }
.shot { position:relative; width: 78px; height: 50px; border-radius:5px; overflow:hidden; border:1px solid var(--line); background:#000; }
.shot img { width:100%; height:100%; object-fit: cover; display:block; }
.shot button { position:absolute; top:2px; right:2px; width:18px; height:18px; border-radius:50%; border:0; background: rgba(0,0,0,.7);
  color:#fff; cursor:pointer; font-size: 11px; line-height: 18px; padding:0; }
.addshot { width: 78px; height: 50px; border:1px dashed var(--line); border-radius:5px; background: none; color: var(--muted); cursor:pointer; font: inherit; font-size: 11px; }
.addshot:hover { color: var(--text); border-color: var(--muted); }
.chips { display:flex; gap:4px; flex-wrap: wrap; }
.chip { border:1px solid var(--line); background: var(--card); color: var(--muted); border-radius: 10px; padding: 1px 8px; font: inherit; font-size: 11px; cursor:pointer; }
.chip.on { border-color: var(--acc); color: var(--text); }
details summary { cursor:pointer; color: var(--muted); font-size: 11px; }
details .row { margin-top: 6px; }
.res { display:grid; grid-template-columns: 1.4fr 1fr 1fr; gap:6px; }
.res button, .custom button { border:0; border-radius:6px; padding:8px 0; font: inherit; font-weight: 600; color:#fff; cursor:pointer; }
.res button:disabled, .custom button:disabled { opacity:.5; cursor: default; }
.win { background: var(--win); display:flex; align-items:center; justify-content:center; gap:4px; }
.win input { width: 42px; padding: 1px 4px; text-align:center; background: rgba(0,0,0,.25); border-color: transparent; color:#fff; }
.loss { background: var(--loss); } .be { background: var(--be); }
kbd { font: 10px ui-monospace, monospace; opacity:.7; }
.custom { display:flex; gap:6px; }
.custom input { flex:1; }
.custom button { background: var(--acc); padding: 0 14px; }
.status { min-height: 16px; font-size: 12px; color: var(--muted); }
.status.ok { color: var(--win); } .status.err { color: var(--loss); }
.page { font-size: 11px; color: var(--muted); background: var(--card); border-radius: 6px; padding: 5px 8px; }
.gate { padding: 18px 12px; text-align:center; display:grid; gap: 10px; }
.gate .btn { background: var(--acc); color:#fff; border-radius:6px; padding:8px; border:0; font: inherit; cursor:pointer; }
.gate .sub { font-size: 12px; }
.srvline { font-size: 11px; color: var(--muted); display:flex; gap:6px; }
.srvline span { flex:1; overflow:hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmtR = r => `${r > 0 ? '+' : ''}${Math.round(r * 100) / 100}R`;

const state = { server: null, sessions: [], session: null, shots: [], dir: 'long', tags: [], winR: {}, busy: false, recentTags: [] };

document.head.insertAdjacentHTML('beforeend', `<style>${CSS}</style>`);

// A message instead of the form. `link` adds a button that opens the server; a "Change server address"
// link is there whenever an address is set.
function gate(msg, link = false) {
  const srv = state.server;
  document.body.innerHTML = `<div class="gate"><b>GrayTrading backtests</b><div>${esc(msg)}</div>
    ${link && srv ? `<a class="btn" href="${esc(srv)}/" target="_blank">Open ${esc(serverHost(srv))}</a>` : ''}
    ${srv ? '<a href="#" class="sub" id="change">Change server address</a>' : ''}</div>`;
  $('#change')?.addEventListener('click', e => { e.preventDefault(); askServer(true); });
}

// The server address form: before the first use, or to change it.
async function askServer(canCancel = false) {
  const form = await serverForm({ onDone: s => { if (s) start(); }, onCancel: canCancel ? () => start() : null });
  document.body.innerHTML = `<div class="gate"><b>GrayTrading backtests</b>
    <div>${state.server ? 'Where should backtest trades go?' : 'Set your server address to log backtest trades.'}</div></div>`;
  document.querySelector('.gate').append(form);
  $('#srv-input').focus();
}

// The browser hasn't allowed access to the saved server yet (refused, or the prompt was closed).
function askAccess() {
  gate(`Let the extension reach ${serverHost(state.server)} so it can send your backtest trades there.`);
  const btn = Object.assign(document.createElement('button'), { className: 'btn', textContent: `Allow access to ${serverHost(state.server)}` });
  btn.onclick = async () => { if (await allowAccess(state.server)) start(); };
  document.querySelector('.gate > div').after(btn);
}

function render() {
  document.body.innerHTML = `<main>
    <header><b>Log backtest trade</b><a href="#" id="open" title="Open this session in GrayTrading">Open ↗</a></header>
    <label>Session<select id="session">${state.sessions.map(b =>
      `<option value="${b.id}">${esc(b.name)}${b.instrument ? ` · ${esc(b.instrument)}` : ''} (${b.trades || 0})</option>`).join('')}</select></label>
    <div id="page" class="page" hidden></div>
    <div class="shots" id="shots"></div>
    <div class="row">
      <label>Direction<div class="seg"><button type="button" data-dir="long">Long</button><button type="button" data-dir="short">Short</button></div></label>
      <label>Date<input type="date" id="date" /></label>
    </div>
    <label>Strategy<input id="setup" list="setups" maxlength="40" placeholder="e.g. FVG retest" /><datalist id="setups"></datalist></label>
    <label>Tags<input id="tags" placeholder="comma separated" /></label>
    <div class="chips" id="chips"></div>
    <label>Note<textarea id="note" maxlength="2000" placeholder="What you saw"></textarea></label>
    <details id="prices"><summary>Prices (optional)</summary><div class="row">
      <label>Entry<input id="entry" inputmode="decimal" /></label>
      <label>Stop<input id="stop" inputmode="decimal" /></label>
      <label>Exit<input id="exit" inputmode="decimal" /></label></div></details>
    <div class="res">
      <button type="button" class="win" data-res="win">Win <input id="winr" inputmode="decimal" title="R a Win logs (remembered per strategy)" />R <kbd>W</kbd></button>
      <button type="button" class="loss" data-res="loss">Loss <kbd>L</kbd></button>
      <button type="button" class="be" data-res="be">BE <kbd>B</kbd></button>
    </div>
    <div class="custom"><input id="customr" inputmode="decimal" placeholder="Custom R, e.g. 1.5 or -0.5" /><button type="button" id="logcustom">Log</button></div>
    <div class="status" id="status"></div>
    <div class="srvline"><span title="${esc(state.server)}">Server: ${esc(serverHost(state.server))}</span><a href="#" id="change">Change</a></div>
  </main>`;
  $('#session').value = state.session?.id;
  $('#date').value = today();
  $('#session').onchange = () => chooseSession(+$('#session').value);
  $('#open').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: `${state.server}/backtests/${state.session?.id || ''}` }); };
  $('#change').onclick = e => { e.preventDefault(); askServer(true); };
  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => setDir(b.dataset.dir));
  document.querySelectorAll('.res button').forEach(b => b.onclick = e => { if (e.target.id !== 'winr') logResult(b.dataset.res); });
  $('#winr').onclick = e => e.stopPropagation();
  $('#winr').onchange = () => { const v = +$('#winr').value; if (v > 0) { state.winR[$('#setup').value.trim()] = v; saveForm(); } };
  $('#setup').oninput = () => { showWinR(); saveForm(); };
  $('#tags').oninput = () => { state.tags = splitTags($('#tags').value); drawChips(); saveForm(); };
  $('#logcustom').onclick = () => logResult('custom');
  $('#customr').onkeydown = e => { if (e.key === 'Enter') logResult('custom'); };
  setDir(state.dir);
  drawShots();
}

const splitTags = s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 12);

function setDir(d) {
  state.dir = d === 'short' ? 'short' : 'long';
  document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.dir === state.dir));
  saveForm();
}

function showWinR() {
  const v = state.winR[$('#setup').value.trim()] ?? state.session?.win_r ?? 2;
  $('#winr').value = v;
}

function drawChips() {
  const all = [...new Set([...state.tags, ...state.recentTags])].slice(0, 16);
  $('#chips').innerHTML = all.map(t => `<button type="button" class="chip${state.tags.includes(t) ? ' on' : ''}">${esc(t)}</button>`).join('');
  $('#chips').querySelectorAll('.chip').forEach(c => c.onclick = () => {
    const t = c.textContent;
    state.tags = state.tags.includes(t) ? state.tags.filter(x => x !== t) : [...state.tags, t].slice(0, 12);
    $('#tags').value = state.tags.join(', ');
    drawChips();
    saveForm();
  });
}

function drawShots() {
  const box = $('#shots');
  box.innerHTML = state.shots.map((s, i) => `<div class="shot"><img src="${s.url}" alt="" /><button type="button" data-i="${i}" title="Remove">✕</button></div>`).join('')
    + (state.shots.length < 4 ? `<button type="button" class="addshot" id="addshot" title="Screenshot the current tab (Ctrl+V pastes an image)">+ Screenshot</button>` : '');
  box.querySelectorAll('.shot button').forEach(b => b.onclick = () => { state.shots.splice(+b.dataset.i, 1); drawShots(); });
  $('#addshot')?.addEventListener('click', captureTab);
}

function status(msg, kind = '') {
  const s = $('#status');
  if (!s) return;
  s.className = `status ${kind}`;
  s.innerHTML = msg;
}

async function captureTab() {
  if (state.shots.length >= 4) return;
  try {
    const url = await chrome.tabs.captureVisibleTab({ format: 'png' });
    state.shots.push({ url });
    drawShots();
  } catch {
    status("Couldn't screenshot this tab (browser pages can't be captured). Paste an image with Ctrl+V instead.", 'err');
  }
}

async function chooseSession(id) {
  state.session = state.sessions.find(b => b.id === id) || state.sessions[0];
  await rememberSession(state.session.id);
  showWinR();
  // Strategies and tags already used in this session, as suggestions.
  try {
    const { trades = [] } = await getSession(state.session.id);
    const setups = [...new Set(trades.map(t => t.setup).filter(Boolean).reverse())].slice(0, 30);
    $('#setups').innerHTML = setups.map(s => `<option value="${esc(s)}"></option>`).join('');
    const counts = {};
    for (const t of trades.slice(-300)) for (const g of t.tags || []) counts[g] = (counts[g] || 0) + 1;
    state.recentTags = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 12);
    drawChips();
  } catch {}
}

// Direction, strategy, tags and per-strategy Win R stay from trade to trade (as on the site).
function saveForm() {
  chrome.storage.local.set({ gtForm: { dir: state.dir, setup: $('#setup')?.value || '', tags: state.tags, winR: state.winR } });
}

async function logResult(res) {
  if (state.busy || !state.session) return;
  let r;
  if (res === 'win') r = +$('#winr').value || state.session.win_r || 2;
  else if (res === 'loss') r = -1;
  else if (res === 'be') r = 0;
  else {
    const v = $('#customr').value.trim().replace(/[−–—]/g, '-').replace(/r$/i, '');
    r = v === '' ? rFromPrices({ direction: state.dir, entry: $('#entry').value, stop: $('#stop').value, exit: $('#exit').value }) : +v;
    if (r == null || !Number.isFinite(r) || Math.abs(r) > 1000) return status('Type the result in R, e.g. 1.5 or -0.5 (or fill in all three prices).', 'err');
  }
  state.busy = true;
  document.querySelectorAll('.res button, #logcustom').forEach(b => b.disabled = true);
  status(state.shots.length ? `Uploading ${state.shots.length} screenshot${state.shots.length > 1 ? 's' : ''}…` : 'Logging…');
  try {
    const setup = $('#setup').value.trim();
    await logTrade(state.session.id, {
      date: $('#date').value, direction: state.dir, r, setup, tags: state.tags, note: $('#note').value,
      entry: $('#entry').value, stop: $('#stop').value, exit: $('#exit').value,
    }, state.shots.map(s => s.url));
    state.session.trades = (state.session.trades || 0) + 1;
    const opt = $(`#session option[value="${state.session.id}"]`);
    if (opt) opt.textContent = opt.textContent.replace(/\(\d+\)$/, `(${state.session.trades})`);
    status(`Logged ${fmtR(r)} ${state.dir} to ${esc(state.session.name)} ✓`, 'ok');
    // Ready for the next one: clear what belongs to this trade only.
    state.shots = [];
    for (const id of ['note', 'customr', 'entry', 'stop', 'exit']) $('#' + id).value = '';
    $('#page').hidden = true;
    drawShots();
  } catch (e) {
    status(esc(e.message), 'err');
  } finally {
    state.busy = false;
    document.querySelectorAll('.res button, #logcustom').forEach(b => b.disabled = false);
  }
}

// W / L / B when you're not typing; Ctrl+V adds a pasted image.
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  const res = { w: 'win', l: 'loss', b: 'be' }[e.key.toLowerCase()];
  if (res) { e.preventDefault(); logResult(res); }
});
document.addEventListener('paste', e => {
  const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (!file || state.shots.length >= 4) return;
  e.preventDefault();
  const rd = new FileReader();
  rd.onload = () => { state.shots.push({ url: rd.result }); drawShots(); };
  rd.readAsDataURL(file);
});

// Chart details from the page, when the extension knows how to read that site (gt-alltra.js on alltra.app).
async function readPage(tab) {
  try {
    const d = await chrome.tabs.sendMessage(tab.id, { type: 'gt-read' });
    if (!d) return;
    // The GrayTrading session this page is linked to (an Alltra optimizer session).
    if (d.session && d.session !== state.session?.id && state.sessions.some(b => b.id === d.session)) {
      $('#session').value = d.session;
      await chooseSession(d.session);
    }
    if (d.direction) setDir(d.direction);
    for (const k of ['entry', 'stop', 'exit']) if (d[k] != null) { $('#' + k).value = d[k]; $('#prices').open = true; }
    if (d.date) $('#date').value = d.date;
    const r = d.r ?? rFromPrices({ direction: state.dir, ...d });
    if (r != null) $('#customr').value = r;
    const bits = [d.symbol, d.direction, r != null && fmtR(r)].filter(Boolean);
    if (bits.length) { $('#page').hidden = false; $('#page').textContent = `From the chart: ${bits.join(' · ')}`; }
  } catch {}
}

let tab = null;
// Loads the sessions from the server and shows the form, or says what's missing first: the server
// address, the browser's access to it, or your sign-in there. Runs again after the address changes.
async function start() {
  state.server = await getServer();
  if (!state.server) return askServer();
  document.body.innerHTML = '<div class="gate">Loading your backtests…</div>';
  try {
    state.sessions = await listSessions();
  } catch (e) {
    if (e.code === NO_SERVER) return askServer();
    if (e.code === NO_ACCESS) return askAccess();
    if (e.status === 401) return gate(`Sign in to ${serverHost(state.server)} in this browser, then open this again.`, true);
    return gate(e.message, e.status !== 0);
  }
  if (!state.sessions.length) return gate('No backtest sessions yet. Make one under Backtests in GrayTrading, then open this again.', true);
  const { gtForm = {} } = await chrome.storage.local.get('gtForm');
  state.dir = gtForm.dir || 'long';
  state.tags = gtForm.tags || [];
  state.winR = gtForm.winR || {};
  const last = await lastSession();
  state.session = state.sessions.find(b => b.id === last) || state.sessions[0];
  render();
  $('#setup').value = gtForm.setup || '';
  $('#tags').value = state.tags.join(', ');
  drawChips();
  await chooseSession(state.session.id);
  if (tab) await readPage(tab);
}

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  // Screenshot first, while the tab is exactly as you left it.
  if (tab && !/^(chrome|edge|brave|about|chrome-extension):/.test(tab.url || '')) {
    try { state.shots.push({ url: await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' }) }); } catch {}
  }
  await start();
})();
