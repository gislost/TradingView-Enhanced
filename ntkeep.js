// NinjaTrader Web only, its own page, loaded before NinjaTrader's scripts (document_start). Optional "Stay logged
// in" (off by default; Settings -> Chart in the panel). NinjaTrader keeps its login in the tab's sessionStorage, so
// closing the tab logs you out. With the switch on, the login is copied to this browser's localStorage and put
// back when a new NinjaTrader tab opens, until it expires or you log out.
// The login never leaves this browser: nothing here sends it anywhere, and turning the switch off deletes the copy.
// Anyone who can use this browser profile can open your NinjaTrader account while it's on.
(() => {
  if (window !== top) return;
  const KEYS = ['tradovate-auth', 'nwt-session-admission'];
  const SAVED = 'tveNtAuth';
  const on = () => { try { return localStorage.tveNtKeepLogin === 'on'; } catch { return false; } };
  const read = () => { try { return JSON.parse(localStorage[SAVED] || 'null'); } catch { return null; } };
  const forget = () => { try { localStorage.removeItem(SAVED); } catch {} };

  if (!on()) { forget(); return; }
  // Put the saved login back before NinjaTrader looks for it.
  try {
    const saved = read();
    if (saved && !sessionStorage.getItem(KEYS[0]))
      for (const k of KEYS) if (typeof saved[k] === 'string') sessionStorage.setItem(k, saved[k]);
  } catch {}

  // Keep the copy current (NinjaTrader renews the login while you're in). When the login is gone from the tab
  // (you logged out, or it expired and NinjaTrader sent you to its login page), the copy goes too.
  let seen = false;
  const sync = () => {
    if (!on()) return forget();
    try {
      const auth = sessionStorage.getItem(KEYS[0]);
      if (auth) {
        seen = true;
        const next = {};
        for (const k of KEYS) { const v = sessionStorage.getItem(k); if (v != null) next[k] = v; }
        const s = JSON.stringify(next);
        if (localStorage[SAVED] !== s) localStorage[SAVED] = s;
      } else if (seen || location.pathname.startsWith('/welcome')) {
        forget();
      }
    } catch {}
  };
  setInterval(sync, 2000);
  addEventListener('pagehide', sync);
  addEventListener('visibilitychange', sync);
})();
