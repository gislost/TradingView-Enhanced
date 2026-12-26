// Injected into the TradingView chart page. Fills in the "ZeroGEX Daily Gamma Levels" indicator (by mikejb124, on
// TradingView), which otherwise needs its numbers typed in, with the levels for the chart's symbol. The numbers come
// from zerogex-core.js outside the page, reached through window.__tvClaude. The switch is in the panel's Indicators tab.
// It only changes that indicator's symbol, date and four level inputs. Your colors and other settings stay.
(() => {
  window.__tvZeroGex?.dispose?.();

  const PINE_ID = 'PUB;8cb09fb90ef3482bb00787b45dca09b2';
  const REFRESH = 5 * 60e3, RETRY = 60e3, TIMEOUT = 30e3;
  const KEY = 'tveZeroGex', FILLED = 'tveZeroGexFilled';
  const INPUTS = { callWall: 'Call Wall', gammaFlip: 'Gamma Flip', putWall: 'Put Wall', maxPain: 'Max Pain' };

  let data = null, error = null, asked = 0, waiting = false;
  const listeners = new Set();
  const changed = () => { for (const f of listeners) try { f(); } catch {} };
  const auto = () => { try { return localStorage[KEY] !== 'off'; } catch { return true; } };

  // ZeroGEX symbol for a TradingView one, or null. Type matters: ES and NQ are also stock tickers.
  // Micros trade at the same price as the E-minis. Later contracts (NQ2!) don't, so they're left out.
  function symbolFor(ext) {
    if (!ext) return null;
    const name = String(ext.symbol || '').toUpperCase(), full = String(ext.pro_name || ext.full_name || '').toUpperCase();
    if (ext.type === 'futures') return /^CME/.test(full) ? name.match(/^M?(ES|NQ)(1!|[FGHJKMNQUVXZ]\d{1,4})$/)?.[1] || null : null;
    if (name === 'SPX' || name === 'NDX') return /^(SP|SPCFD|CBOE|TVC|NASDAQ|CBOEFTSE)(_\w+)?:/.test(full) ? name : null;
    if (name === 'SPY' || name === 'QQQ') return /^(AMEX|NASDAQ|CBOE|BATS|NYSE|ARCA)(_\w+)?:/.test(full) ? name : null;
    return null;
  }

  function charts() {
    const A = window.TradingViewApi, out = [];
    try { for (let i = 0; i < A.chartsCount(); i++) out.push(A.chart(i)); } catch {}
    return out;
  }
  // Every copy of the indicator in the layout, with the symbol of the chart it's on.
  function studies() {
    const out = [];
    for (const c of charts()) {
      try {
        const ext = c.symbolExt();
        for (const s of c.getAllStudies()) {
          if (!/^ZeroGEX/i.test(s.name)) continue;
          const api = c.getStudyById(s.id), meta = api._study.metaInfo();
          if (String(meta.id).includes(PINE_ID)) out.push({ id: s.id, api, meta, ext, symbol: symbolFor(ext) });
        }
      } catch {}
    }
    return out;
  }

  const filled = () => { try { return JSON.parse(localStorage[FILLED] || '{}') || {}; } catch { return {}; } };
  const remember = (id, sig) => {
    const f = filled();
    delete f[id];
    if (sig) f[id] = sig;
    try { localStorage[FILLED] = JSON.stringify(Object.fromEntries(Object.entries(f).slice(-40))); } catch {}
  };

  // TradingView's own state for an indicator: type 0 while it's being added, and an error if your plan doesn't allow it.
  const state = s => { try { return s.api.status() || {}; } catch { return {}; } };
  const blocked = s => { const e = state(s).errorDescription; return e?.studyAccessBlocked ? e.error : null; };

  // Sets one indicator's inputs. Only touches the ones that differ. Returns true if it's now right.
  function fill(s) {
    const id = (name, type) => s.meta.inputs.find(i => i.name === name && i.type === type)?.id;
    const ids = Object.fromEntries(Object.entries(INPUTS).map(([k, name]) => [k, id(name, 'float')]));
    const forId = id('Levels are for', 'text'), dateId = id('Levels date (optional)', 'text');
    if (!forId || Object.values(ids).some(v => !v)) throw new Error('This version of the indicator has different inputs, so it can’t be filled in.');
    const now = Object.fromEntries(s.api.getInputValues().map(v => [v.id, v.value]));
    const sig = () => Object.values(ids).map(i => +now[i]).join('/');
    const row = s.symbol && data?.levels[s.symbol];
    // No levels for this symbol: take away numbers filled in for another one, never ones you typed.
    // The same symbol's earlier numbers stay, with their date.
    if (!row && (filled()[s.id] !== sig() || now[forId] === s.symbol)) return false;
    const want = { [forId]: row ? s.symbol : 'Other', ...(dateId ? { [dateId]: row ? row.asOf : '' } : {}) };
    for (const [k, i] of Object.entries(ids)) want[i] = row?.[k] || 0; // 0 hides a level
    const diff = Object.entries(want).filter(([i, v]) => now[i] !== v).map(([i, value]) => ({ id: i, value }));
    if (diff.length) s.api.setInputValues(diff);
    Object.assign(now, want);
    if (filled()[s.id] !== (row ? sig() : undefined)) remember(s.id, row && sig());
    return !!row;
  }

  function ask() {
    if (typeof window.__tvClaude !== 'function') { error = 'Not connected. Restart the launcher or reload the extension.'; return changed(); }
    asked = Date.now(); waiting = true;
    window.__tvClaude(JSON.stringify({ type: 'zerogex' }));
    changed();
  }
  function receive(m) {
    waiting = false;
    if (m.levels) { data = { levels: m.levels, at: Date.now() }; error = null; }
    else error = m.error || 'Couldn’t read the levels.';
    if (auto()) apply();
    changed();
  }
  function apply() {
    for (const s of studies()) try { if (state(s).type !== 0 && !blocked(s)) fill(s); } catch (e) { error = e.message; }
  }

  function tick() {
    if (waiting && Date.now() - asked > TIMEOUT) { waiting = false; error = 'No answer. Restart the launcher or reload the extension.'; changed(); }
    if (!auto() || !studies().length) return;
    if (!document.hidden && !waiting && Date.now() - asked > (error ? RETRY : REFRESH)) ask();
    apply();
  }
  const timer = setInterval(tick, 3000);

  window.__tvZeroGex = {
    receive, auto, symbolFor,
    setAuto(v) { try { localStorage[KEY] = v ? 'on' : 'off'; } catch {} if (v) tick(); changed(); },
    // Fill in once, also with the switch off.
    fillNow() { if (data && !error && Date.now() - data.at < REFRESH) { apply(); changed(); } else if (!waiting) { ask(); const off = this.onChange(() => { if (!waiting) { off(); apply(); } }); } },
    // The indicator isn't in TradingView's indicator search, so the panel can add it.
    async add() { await window.TradingViewApi.activeChart()._createStudy({ type: 'pine', pineId: PINE_ID }); tick(); setTimeout(changed, 1500); },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    status() {
      let ext = null;
      try { ext = window.TradingViewApi.activeChart().symbolExt(); } catch {}
      const symbol = symbolFor(ext);
      const list = studies();
      return { on: list.length, blocked: list.map(blocked).find(Boolean) || null, name: ext?.symbol || '', symbol, row: symbol ? data?.levels[symbol] || null : null, loaded: !!data, waiting, error };
    },
    dispose() { clearInterval(timer); listeners.clear(); },
  };
})();
