# TradingView Enhanced

Chart skins, a chart color picker, readable drawing text and ICT drawing templates for TradingView Desktop, or for tradingview.com in Chrome, Edge or Brave.

## Install

1. Install [Node.js](https://nodejs.org/en/download) (the LTS version). If you skip this, the launcher tells you and opens the download page.
2. Download the zip from the [latest release](https://github.com/gislost/TradingView-Enhanced/releases/latest) and unzip it somewhere you'll keep it, like `C:\Users\<you>\TradingView-Enhanced`.
3. Double-click **TradingView Skinned.cmd**. If TradingView is already open, it closes it and opens it again with the mod.

The first run also adds a **TradingView Enhanced** shortcut to your desktop and Start menu, with a message saying how to pin it. Use that from then on. To pin it, open Start, find **TradingView Enhanced** under All apps, right-click it and choose **Pin to taskbar**. (Versions before 16 used a small `TradingView Enhanced.exe` instead. Windows Defender's machine-learning check can mistake it for a trojan and quarantine it along with its shortcuts, so it's gone now. If that happened to you, double-click **TradingView Skinned.cmd** once to get the new shortcuts, then pin again.) Don't pin the TradingView icon that shows while it's running: that one opens TradingView without the mod. If TradingView is already running with the mod, it brings TradingView to the front.

It updates itself: each time you start TradingView this way, it downloads the newest version if there is one.

The palette button, backgrounds and hotkeys only work when TradingView was started this way. If you open TradingView normally, only the chart color themes stay. While it's running, a minimized "TradingView skins" window stays open. That's the launcher, and it closes by itself when TradingView closes. If something doesn't start, `tve-launch.log` and `tve-launcher.log` in the same folder say what happened.

### In a browser (Chrome, Edge, Brave)

TradingView Enhanced also works on tradingview.com as a browser extension, with the same panel, skins, colors, templates, indicators and Ask Claude.

1. Do steps 1 and 2 above (Node.js, and the unzipped folder).
2. Double-click **TVE Browser Extension.cmd**. It updates TradingView Enhanced and builds the extension in the `extension` folder. It doesn't open or change your browser.
3. In your browser, open `chrome://extensions` (Edge: `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick that `extension` folder.
4. Reload your TradingView chart tab. The palette button shows in the top toolbar.

Updating: run **TVE Browser Extension.cmd** again (starting TradingView Desktop with the launcher also rebuilds it), then click the reload button on **TradingView Enhanced** in the extensions page and reload the chart tab.

#### NinjaTrader Web

The same extension also works on [NinjaTrader Web](https://web-trader.ninjatrader.com), whose chart panel is TradingView's charting library. **Backgrounds**, **Colors**, **Indicators**, drawing and interval favorites and the hotkeys work there. Templates and Ask Claude need a TradingView account, so they're TradingView-only. Needs Chrome/Edge/Brave 119 or newer.

- Open the panel with the palette button at the bottom of NinjaTrader's right sidebar, or **Alt+Shift+C**. It opens next to the sidebar. When the sidebar is folded away (narrow windows), the button is at the top of the chart's left drawing toolbar instead, or, with that hidden too, a small round button in the bottom-right corner of the chart (drag it anywhere and it remembers the spot). **Alt+Shift+S** cycles the backgrounds.
- **Indicators**: the ICT indicators (NDOG / NWOG, ORG, and FPFVG, FPDFVG, FPRFVG and SB FPFVG), each with its own switch. They're worked out from the candles the chart has loaded, in New York time, on minute and second charts, and drawn as boxes extended right with a CE line and their name at the right edge. A short interval like 15 seconds only loads an hour or two, so use 1–5 minutes (or scroll back) to see past days. They can't be selected or moved; switch them off in the panel.
- **Drawings**: a favorites toolbar for drawing tools, like tradingview.com's. Star a tool with the ☆ next to it in the menus of the chart's left drawing toolbar, or in the panel's **Drawings** tab. Starred tools go on a small floating bar over the chart: click one to draw with it, and click it again to go back to the cursor. Drag the bar by its dotted end; it remembers the spot. Turn it off with **Show the favorites toolbar**. A tool's icon shows on the bar once its menu has been opened (or it's the one shown in the left toolbar); until then it shows a short name.
- **Type a number to change the interval**: click the chart and type, say, `5` (5 minutes), `1D` or `30S`, then Enter, like on tradingview.com. Turn it off in **Settings**.
- **Favorite intervals**: extra buttons in NinjaTrader's interval bar, after its 1m 5m … D. Star an interval you added with the ☆ next to it in the bar's ▾ menu, or type one (`3m`, `2h`, `15s`, `W`) under **Settings** → **Chart** → **Favorite intervals**, where × removes it. Click a button to switch the chart to it; the current one is highlighted like NinjaTrader's own.
- **Risk calculator**: a **$ Risk** button next to NinjaTrader's **Add TP/SL** works out how many contracts to trade for the dollars you want to risk, like tradingview.com's Long / Short position tool. Type your risk in $ and a stop in ticks or points, or click **Long** / **Short** for a market preview like clicking Buy / Sell on tradingview.com: a **Market** line that follows the price, with **SL** and **TP** lines you drag on the chart (a Long / Short position drawing works too); it then shows the contracts, the $ at risk and the target in $ and R. The $ per point is filled in for common futures (NQ, MNQ, ES, MES, CL, GC, …) and can be changed. **Fill Qty** types the number into NinjaTrader's Qty box (**Auto** keeps it there while you drag). With a preview showing, a **Buy** / **Sell** button places a market order through NinjaTrader's own buttons: it sets the Qty, fills NinjaTrader's TP/SL form with the stop and target distances in ticks, presses Apply, then presses NinjaTrader's Buy or Sell. NinjaTrader's TP/SL units must be Ticks, and NinjaTrader keeps that TP/SL for its own buttons until you change it. Try it on a Simulation account first. Hide the button in **Settings** → **Chart**.
- **Settings** → **Chart** docks, pops out and sizes NinjaTrader's two chart bars: the interval bar (1m 5m … Indicators) and the Position and Buy / Sell bar. Each can stay **On top**, go below (the interval bar right under the chart, the trade bar at the very bottom) or **Pop out** into a floating box. Drag a popped-out box by its ⠿ handle, make it bigger or smaller with **+** / **−**, and dock it back with **⤓**. The **Size** slider (50–200%) works docked or popped out. Positions and sizes are remembered. Only where the bars sit and how big they are changes; their buttons work the same.
- **Stay logged in** (Settings → **Chart**, off by default): NinjaTrader logs you out whenever its tab closes, because it keeps your login only in that tab. With this on, the login is also kept in your browser and put back when you open NinjaTrader again, until it expires or you log out. Anyone who can use your browser can then open your NinjaTrader account, so only use it on your own computer. Turning it off deletes the saved login. Turn it on while logged in and your current login is kept right away.
- Pick **None** in Backgrounds to get NinjaTrader's own chart color back, and the **NinjaTrader** theme in Colors to get its own candle and scale colors back.
- It never reads, changes or cancels orders, and only places one when you press the risk calculator's **Buy** / **Sell** button (which presses NinjaTrader's own Buy / Sell). Apart from **Stay logged in**, which only keeps your login in your own browser and never sends it anywhere, it doesn't touch your account.

#### Backtest logging

Click the extension's icon in the browser toolbar (top right; pin it from the puzzle-piece menu) to log a backtest trade into one of your backtest sessions on a journal server. Sign in to that server in the same browser first; the extension uses that sign-in and never sees your password.

- **Server address**: the extension has no built-in server. The first time you open the popup, it asks for your server's address (like `https://trading.example.com`); type it and press **Save**. The browser then asks you to let the extension reach that site; allow it. The address must start with `https://` (or `http://`, for a server on your own PC); a bare name like `trading.example.com` gets `https://` added. Change or remove it with **Change** at the bottom of the popup, or on the extension's settings page (right-click its icon → **Options**). Changing it gives up access to the old site and forgets which sessions you picked there. Until an address is set and allowed, nothing is sent anywhere.
- Pick the **Session**. The last one you used is picked next time.
- A screenshot of the tab you're on is attached when the popup opens. **✕** removes it, **+ Screenshot** takes another, and **Ctrl+V** pastes an image (up to 4).
- Set **Long** / **Short**, the **Date** (today by default), **Strategy**, **Tags** (comma separated, or click a tag you've used in that session) and a **Note**. Direction, strategy and tags stay for the next trade.
- **Win** logs the R in its box (remembered per strategy, starting at the session's default win), **Loss** logs −1R and **BE** 0R. Or type any R and press **Log**; with entry, stop and exit filled in under **Prices** and no R typed, the R is worked out from them. **W**, **L** and **B** do the same when you're not typing.

**On Alltra** (alltra.app): the optimizer pages get a **◆ Journal** button at the bottom right. Click it, pick the session, Long/Short, and press **Win**, **Loss**, **BE** or type an R and **Log R**. The chart (candles and your drawings) is sent with the trade. To bring in a trade you actually took in the Alltra session, pick it under **Trades you took in this Alltra session** and press **Record trade**: its date, direction, entry, stop, exit and R come from Alltra's own record of the session, and its 1-minute candles (3 hours before the entry to 1 hour after the exit, about 15–50 KB) are saved as a journal chart with the entry, exit and stop marked. Press **Chart** on the trade in your journal to see it. Trades already recorded have a ✓. The first time you open an Alltra optimizer session it asks whether to **Create a matching journal session** (name and instrument filled in from the page) or link one you already have; trades from that Alltra session then go there, and the toolbar popup picks it too. Right-click the button to bring that prompt back. With no server address set, the cards say so and link to the settings page; once you've saved one there (and allowed access), come back to the Alltra tab and the prompt lets you create the session. On the studio page the button sits at the bottom of Alltra's right-hand tool rail (◆ under the trophy) instead of floating.

**Auto-send and journal (Alltra):** once an Alltra session is linked to a journal session, every trade you close there is sent on its own (R, entry, stop, exit, the 1-minute candle chart and a screenshot), and a card asks you to write about it; **Save to journal** puts the note and setup on that journal trade, **Skip** leaves it blank. Trades go when they close, because Alltra only records a trade once it's closed. Only trades closed after the link count, not the session's older ones. Switch it off with **Send each trade when it closes** in the journal card.

**TradingView-style scroll zoom (Alltra):** Alltra's chart zooms around the mouse; with this on (the default), scrolling over the chart zooms from its right edge, keeping the newest bars in place, like TradingView. Scrolling over the price or time scale and sideways scrolling are unchanged. Switch it off in the journal card.

The extension only runs on `tradingview.com/chart` pages, `web-trader.ninjatrader.com` and `alltra.app`. Its other permissions are `api.anthropic.com`, for Ask Claude, `zerogex.io`, to read its free gamma levels page, `alltra.app`, for the Send button there, the one server address you enter for backtest logging (asked for when you save it, and dropped when you change or remove it), and `activeTab`, which lets the toolbar popup screenshot the tab you opened it on (only when you open it). It can't read other sites, your history or cookies, and it can't place, change or cancel orders. For Ask Claude, the browser keeps its own copy of your API key in the extension's storage (paste it once in the Ask Claude popup), never in the TradingView page.

## Use

Click the palette button in TradingView's top toolbar (next to the search button), or press **Alt+Shift+C**. It opens the TradingView Enhanced panel:

- **Backgrounds**: animated chart backgrounds (Synthwave, Aurora, Galaxy, Matrix) or none. **Alt+Shift+S** cycles them without opening the panel.
- **Colors**: chart color themes (built-in ones plus the chartthemes.com collection), or paste your own hex colors. These change the chart's own colors, so they stay after TradingView restarts, even without the launcher. **NQCam** is a light grey look that also hides the electronic trading hours shading; pick **None** in Backgrounds with it, and add the matching `[TVE] NQCam` drawing templates from **Templates**.
- **Templates**: add the ICT drawing templates to your account, update them, or remove them. They all start with `[TVE]`, so they're easy to tell apart from your own, and your own templates are never changed or deleted. The gaps that stay relevant (NWOG, NDOG and the first presented gaps FPFVG, FPRFVG and FPDFVG) extend right with their label, so they stay on the chart as reference levels; group them in Object Tree folders to show or hide them together. Once added, they update by themselves when a new version changes them or you switch between a dark and a light chart, in colors that show on that chart (**Update by themselves** turns this off). Drawings you already made keep their colors until you pick the template again. If you edit a `[TVE]` template, save it under your own name, because updates replace it.
- **Indicators**: Pine indicators from this repo's `indicators/` folder, saved to your account as private scripts. See [Indicators](#indicators) below.
- **Settings**: "Keep drawing text readable" makes drawing text that's hard to read on the current background lighter or darker (same hue). Your original colors come back on backgrounds they read well on.

You can change both hotkeys in **Settings**: click one and press the new keys. Esc or clicking outside closes the panel.

### Indicators

Each time it starts, the launcher downloads every `.pine` file in the repo's `indicators/` folder into the local `indicators` folder. Files that only exist on your PC are kept, so you can also drop your own there. In the panel, **Indicators** → **Save / update in my TradingView** compiles each one and saves it as a private script; only scripts with the same names are changed. Then add them from **Indicators → My scripts** on the chart. TradingView keeps that list until it restarts, so restart it to see new scripts or updates.

- **TVE First Presented FVGs**: for the New York session, it shows FPFVG (the first FVG in 09:30–10:00), FPDFVG (the first one with a displacement candle), FPRFVG (the first opposite FVG after the FPFVG) and SB FPFVG (the first FVG in the 10:00–11:00 Silver Bullet window). They extend right with a CE line, with their names at the right edge next to the price scale, and the last 5 days are shown by default. Gaps are found on 1-minute candles whatever the chart's timeframe (**Find gaps on** in Settings), so they stay the same when you switch timeframes, and the boxes end on the latest candle so they don't disappear when you zoom. Each type has its own on/off switch and color, and the windows and the displacement size can be changed.
  - **True FPFVG** (on by default, **FPFVG rule** in Settings): the FPFVG and SB FPFVG only count if the gap's middle candle breaks above (bullish) or below (bearish) the range of every candle since the window opened. A gap still inside that range isn't a true inefficiency. **Disqualified first gap** picks what happens then: show it faded with a ✗ (default), use the next gap that qualifies, or show no FPFVG that day. Set **FPFVG rule** to *First gap* for the old behavior.
  - **Fix a day**: picking the FPFVG is discretionary, so Settings has 5 correction slots. Set a slot to *Use this candle* and choose the type and the date and time of the gap's middle candle, and that gap replaces the automatic pick for that day (its label gets a ✎). *Hide that day* removes that type for that day.
- **TVE NDOG NWOG**: New Day and New Week Opening Gaps, extended right with a CE line and their names at the right edge. Keeps the last 5 NDOGs and 4 NWOGs, and each can be turned off.
- **TVE ORG**: the Opening Range Gap, between the previous regular-session close (16:15 New York for index futures) and the 09:30 open. **Grade lines** draws quadrants (25/50/75%), octants (every 12.5%) or none inside it, **keep last (days)** sets how many days stay on the chart (3 by default), and unticking **ORG** turns them all off (also in the All-in-One). For stocks, set the session to 0930-1600. The close and open are exact on 1–15 minute charts.
- **TVE All-in-One**: built automatically from all the others, so one indicator slot holds everything. Each part has a master switch at the top of its section in Settings (**Show first presented FVGs**, **Show NDOG / NWOG**, **ORG**), plus its own switches for each type.

Writing your own: put one indicator per `.pine` file in `indicators/`, and add a line `// @tve-body` after the `indicator(...)` call. Everything below that line is copied into the All-in-One, so give your variables and functions their own prefix (`fp_`, `og_`, ...) so they can't clash with another indicator's. `node indicators.mjs --check` compiles them all, and `--build` writes the All-in-One to `indicators/TVE All-in-One.pine` (not committed).

### ZeroGEX gamma levels

The [ZeroGEX Daily Gamma Levels](https://www.tradingview.com/script/FyyCXQwa-ZeroGEX-Daily-Gamma-Levels/) indicator needs its numbers typed in every day. With it on a chart, the call wall, gamma flip, put wall and max pain are filled in from [zerogex.io](https://zerogex.io/spx-gamma-levels), along with the symbol and the time the numbers are from. **Indicators** → **Add to this chart** adds it (TradingView's indicator search may not list it).

- Works on SPX, SPY, QQQ, NDX, ES and NQ, and MES and MNQ. Every chart in the layout gets the levels for its own symbol. On other symbols, filled-in levels are hidden.
- The free levels are about 15 minutes delayed, and are checked every 5 minutes while the indicator is on a chart. Outside market hours they're the last ones ZeroGEX published; the indicator's info box shows when.
- Levels you type yourself are replaced on those symbols. Turn off **Fill in by itself** to keep your own. Colors and other settings are never changed.
- If ZeroGEX can't be read or its page changes, the levels on the chart stay as they were and the panel says why.

### Ask Claude (ICT)

Your own version of TradingView's AI range feature, using your Claude API key. Select a range on the chart and click **✦ Ask Claude** (it shows under TradingView's range menu), or press **Alt+Shift+Q** to ask about the current selection or the visible range. Pick **Explain the move**, **News behind it**, **PD arrays & liquidity** or **Narrative & bias**, or type your own question. Follow-up questions keep the conversation.

Claude gets the bars in New York time plus ICT reference levels computed from the loaded bars (previous day, Asia, London and NY AM highs and lows, midnight/08:30/09:30 opens), and can search the web for news. Answers use ICT terms: killzones, liquidity sweeps, MSS/BOS, FVGs, order blocks, premium/discount, OTE, Power of 3.

- **Key**: the first time, paste your key into the popup. It's saved in `claude-key.txt` in this folder (or set `ANTHROPIC_API_KEY`). The key stays in the launcher process and is never put into the TradingView page. `.gitignore` keeps it out of git.
- In the browser extension, the key is saved in the extension's storage instead (see [In a browser](#in-a-browser-chrome-edge-brave)).
- **Read-only**: Claude's only tool is web search. It cannot place, change or cancel orders, touch your broker, or draw on or change the chart. Its answers are shown as text and are never run.
- **Cost**: each question is billed to your API account. Model: `claude-opus-5-5` (set `TVE_CLAUDE_MODEL` to use another).
- The first launch after updating installs the Anthropic SDK (`npm install`) automatically.

## Good to know

While the launcher is running, TradingView listens on local port 9222. Any program on this PC can control the app through that port.
