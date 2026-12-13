// Browser extension: the server address for backtest logging, on the settings page (options.html) and in
// the toolbar popup (gt-popup.js). It's where backtest trades are sent (gt-api.js). There's no address
// until you type one, and saving it asks the browser for access to that one site.
import { getServer, saveServer, clearServer, hasAccess, allowAccess, cleanServer, serverHost } from './gt-api.js';

const CSS = `
.srv { display:grid; gap:8px; text-align:left; }
.srv label { display:grid; gap:3px; font-size:11px; color: var(--muted, #868b98); }
.srv input { width:100%; box-sizing:border-box; background: var(--card, #1e222d); color: var(--text, #d1d4dc); border:1px solid var(--line, #2a2e39);
  border-radius:6px; padding:7px 8px; font: inherit; font-size:13px; outline:none; }
.srv input:focus { border-color: var(--acc, #2962ff); }
.srv .srv-row { display:flex; gap:8px; align-items:center; flex-wrap: wrap; }
.srv-btn { border:1px solid var(--line, #2a2e39); background: var(--card, #1e222d); color: var(--text, #d1d4dc); border-radius:6px; padding:7px 12px;
  font: inherit; cursor:pointer; }
.srv-btn:disabled { opacity:.5; cursor:default; }
.srv-pri { background: var(--acc, #2962ff); border-color: var(--acc, #2962ff); color:#fff; }
.srv-link { background:none; border:0; padding:0; color:#6e9bff; font: inherit; font-size:12px; cursor:pointer; }
.srv-link:hover { text-decoration: underline; }
.srv-msg { font-size:12px; color: var(--muted, #868b98); min-height:16px; }
.srv-msg.ok { color: var(--win, #26a69a); } .srv-msg.err { color: var(--loss, #ef5350); }
.srv-help { font-size:11px; color: var(--muted, #868b98); line-height:1.45; }
`;

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
};

// The form. onDone(server) runs after a save the browser allowed access for, and onDone(null) after Remove.
// onCancel, if given, adds a Cancel button.
export async function serverForm({ onDone, onCancel } = {}) {
  if (!document.getElementById('srv-css')) document.head.append(el('style', { id: 'srv-css', textContent: CSS }));
  let current = await getServer();
  const input = el('input', { type: 'text', inputMode: 'url', spellcheck: false, autocomplete: 'off', id: 'srv-input',
    placeholder: 'https://trading.example.com', value: current || '' });
  const msg = el('div', { className: 'srv-msg', id: 'srv-msg' });
  const save = el('button', { type: 'submit', className: 'srv-btn srv-pri', textContent: 'Save', id: 'srv-save' });
  const allow = el('button', { type: 'button', className: 'srv-btn', textContent: 'Allow access', id: 'srv-allow', hidden: true });
  const remove = el('button', { type: 'button', className: 'srv-link', textContent: 'Remove address', id: 'srv-remove', hidden: !current });
  const cancel = onCancel ? el('button', { type: 'button', className: 'srv-btn', textContent: 'Cancel', onclick: onCancel }) : null;
  const say = (text, kind = '') => { msg.className = `srv-msg ${kind}`; msg.textContent = text; };
  const form = el('form', { className: 'srv' },
    el('label', {}, 'Server address', input),
    el('div', { className: 'srv-row' }, save, allow, cancel, remove),
    msg,
    el('div', { className: 'srv-help', textContent: 'The address of the GrayTrading server you sign in to. Backtest trades from the toolbar popup and the Alltra button go there, with the sign-in you already have on that site in this browser. When you save, the browser asks you to let the extension reach that site, and only that site.' }));

  // What the saved address can do now.
  async function showState() {
    remove.hidden = !current;
    allow.hidden = true;
    if (!current) return say('No server address yet, so nothing is sent anywhere.');
    if (await hasAccess(current)) return say(`Backtest trades go to ${serverHost(current)}.`, 'ok');
    allow.hidden = false;
    say(`The browser hasn't let the extension reach ${serverHost(current)} yet, so nothing can be sent there.`, 'err');
  }

  form.onsubmit = async e => {
    e.preventDefault();
    try { cleanServer(input.value); } catch (err) { input.focus(); return say(err.message, 'err'); }
    save.disabled = true;
    say('Waiting for the browser to allow access…');
    try {
      // Nothing is awaited before this call: the browser only shows its prompt during the click.
      const out = await saveServer(input.value, current);
      current = out.server;
      input.value = out.server;
      await showState();
      if (out.granted) onDone?.(out.server);
    } catch (err) {
      say(err.message || String(err), 'err');
    } finally { save.disabled = false; }
  };
  allow.onclick = async () => {
    if (await allowAccess(current)) { await showState(); onDone?.(current); } else await showState();
  };
  remove.onclick = async () => {
    await clearServer(current);
    current = null;
    input.value = '';
    await showState();
    onDone?.(null);
  };
  await showState();
  return form;
}

// The settings page itself.
if (document.documentElement.dataset.page === 'options') {
  document.head.append(el('style', { textContent: `
    :root { color-scheme: dark; --bg:#131722; --card:#1e222d; --line:#2a2e39; --text:#d1d4dc; --muted:#868b98; --acc:#2962ff; --win:#26a69a; --loss:#ef5350; }
    body { margin:0; background: var(--bg); color: var(--text); font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    main { max-width: 560px; margin: 40px auto; padding: 0 20px; display:grid; gap: 14px; }
    h1 { font-size: 20px; margin: 0; } h2 { font-size: 15px; margin: 10px 0 0; }
    p { margin: 0; color: var(--muted); font-size: 13px; }` }));
  const main = el('main', {},
    el('h1', { textContent: 'TradingView Enhanced' }),
    el('h2', { textContent: 'Backtest logging (GrayTrading)' }),
    el('p', { textContent: 'Set the server address to log backtest trades from the toolbar popup and from Alltra. Leave it empty and the extension sends nothing anywhere.' }));
  document.body.append(main);
  main.append(await serverForm());
  document.getElementById('srv-input').focus();
}
