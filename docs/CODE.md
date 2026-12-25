# How the code is organized

```
Rithmic or the simulated market
        │
crates/core      data, order book, recordings, journal, settings. Knows nothing about screens
        │
crates/server    gives the pages to the window, and the data over a WebSocket. Reachable from this computer only
        │
ui               everything you see. Draws on canvas
        │
app              the window (Tauri), notifications, installing updates
```

A line only ever goes one way: `core` does not use `server`, and `server` does not use `app`.

## Rust

| Folder | What it does |
|---|---|
| `crates/core/src/feeds` | Where data comes from: `rithmic` and `demo` (the simulated market). Both speak the same `Feed` language |
| `crates/core/src/market` | Markets, order book, past prices, trading hours |
| `crates/core/src/orders` | Follows large waiting orders: filled, pulled, possible iceberg |
| `crates/core/src/engine` | Puts a feed, the book and the followed orders together, and sends the result to the screens |
| `crates/core/src/storage` | Files in the user's folder: login, recordings, journal, settings |
| `crates/core/src/updates.rs` | Looks for a new version, downloads it and checks it |
| `crates/server/src/routes` | One file per group of addresses. `guard.rs` refuses requests from other websites |
| `app/src` | The window. `windows/` has what only Windows has. Pages get no access to Tauri |
| `app/icons` | The logo: `icon.svg`, `icon-small.svg` for 32 pixels and less, and the files for Windows made from them |
| `tools/rithmic-test` | The separate program for Rithmic's conformance test |

## Screens (`ui`)

`main.js` starts everything, `state.js` holds what is open now, `options.js` lists every setting of a chart with its usual value and limits.

| Folder | What it does |
|---|---|
| `common` | Small helpers: canvas, colors, math, inputs, pop-ups, icons. Uses nothing from the other folders except `state.js` and the colors |
| `market` | Receives data and builds bars, profiles and sessions from it |
| `chart` | Candles, footprint, TPO, profiles, levels, scales and the panes below a chart |
| `heatmap` | The heatmap, bubbles, best bid and ask, filters |
| `drawings` | Drawing tools. `tools/` has one file per group of tools, `settings/` their windows |
| `indicators` | Ready-made and own indicators. Own code runs in a closed worker |
| `panels` | DOM, tape, events, news, list of indicators |
| `trading` | Practice trading. `fills.js` decides what fills and only calculates, `account.js` follows the market, `panel.js` is the panel, `menu.js` its part of the right-click menu, `draw.js` and `hand.js` the lines on the chart |
| `journal` | Notes, limits and journal |
| `tiles` | How the parts of the screen are arranged, moved and resized |
| `settings` | The settings window, the small window of one tool, the color window |
| `app` | Toolbars, workspaces, mouse and keys, saving |
| `alerts`, `replay`, `study`, `theme`, `time` | What their names say. `study` is the signal check |

### Adding something
- **A setting**: its usual value in `options.js` (limits in `LEAST` and `MOST`, or choices in `ALLOWED`), and a row in the right file in `settings/topics/`.
- **A drawing tool**: an entry in the right file in `drawings/tools/`.
- **A part of the screen**: an entry in `MODULES` in `tiles/modules.js` and its element in `index.html`.

### Rules
- Any module can be the first one to load, so no module uses another one while it is loading. A test checks this.
- Drawing happens only in `app/frame.js`, once per picture and only if something changed. Everything else calls `redraw()`.
- Simulated data is always labeled and never mixed with real data. Nothing in the program can send an order; `trading` is filled inside the program.

## Run it

```sh
cargo run -p flowdex-server     # simulated market at http://localhost:8431, reads ui/ from disk: reload to see a change
cargo run -p flowdex            # in its own window
```

## Test it

```sh
cargo test --workspace
cargo clippy --workspace -- -D warnings

cargo build -p flowdex-server   # the screen tests use this program
cd tests/ui && npm ci && npx playwright install chromium && npm test
```

`tests/ui` opens the real screens in a browser: every setting on every chart type, all drawing tools, moving the parts, the settings window.
`tests/windows/try_it.py` installs the setup file on a Windows machine, updates from version 1.3 and clicks through it. It installs and removes programs, so
it is meant for GitHub and not for your own computer.

## Make a new version

Raise the number in `version.json` and in `Cargo.toml`, write what is new, and push to `main`. GitHub builds the setup file and tries it on Windows. Only if all of
that works does it become a release, and every installed Flowdex then offers it.
