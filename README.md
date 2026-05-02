[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

# Byway

Minimal, local-first Markdown journaling app.  
Standalone Tauri desktop app. No server, no database, no accounts.  
Notes are plain `.md` files in a folder you choose.

---

## Features

- **Notes** — create, edit, delete plain Markdown files in nested folders
- **Editor** — textarea editor with toggle to rendered Markdown preview (`⌘/Ctrl + E`)
- **Search** — fast full-text search across the whole vault
- **Tags** — inline `#tags` are indexed; click a tag to filter notes
- **Wiki links** — `[[Some Note]]` opens or creates that note
- **Daily notes** — one click opens today's `Daily/YYYY-MM-DD.md`, with `←` / `→` to walk between days
- **Charts** — a `chart` code block renders a line chart from a Markdown table in the same note

---

## Project Structure

```
byway/
├── index.html                 Vite root HTML
├── package.json               Frontend deps (React, marked, uPlot)
├── vite.config.js             Vite config (port 5173 for Tauri)
├── src/                       React frontend
│   ├── main.jsx               Entry point
│   ├── App.jsx                Top-level state & wiring
│   ├── api.js                 Wrappers around Tauri invoke()
│   ├── markdown.js            Marked + wiki-link / tag / chart preprocessing
│   ├── chart.js               Chart spec parser + uPlot renderer
│   ├── paths.js               Cross-platform path helpers
│   ├── styles.css             All styles (light + dark via prefers-color-scheme)
│   └── components/
│       ├── Sidebar.jsx        File tree, search, tag list
│       └── Editor.jsx         Edit/preview pane
└── src-tauri/                 Rust backend
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json        App config & permission allowlist
    ├── icons/                 App icons (all sizes)
    └── src/
        └── main.rs            All filesystem commands (read/write/search/tags)
```

---

## Setup

**Requirements:**

- [Node.js](https://nodejs.org/) ≥ 18
- [Rust](https://rustup.rs/) toolchain
- Tauri v1 system dependencies — see [Tauri prerequisites](https://tauri.app/v1/guides/getting-started/prerequisites/)

**Run:**

```bash
# Install JS dependencies
npm install

# Start in dev mode (opens the desktop window with hot reload)
npm run tauri dev

# Build a production bundle (.app / .exe / .deb)
npm run tauri build
```

> First build takes a few minutes — Cargo compiles the Tauri runtime once. Subsequent runs are fast.

---

## Usage

1. Click **⌂** in the top-left to pick a vault folder. The choice is remembered between launches.
2. **`+ Note`** — type a name in the inline field and press Enter. Include subfolders: `Work/ideas` → `Work/ideas.md`.
3. **`+ Folder`** — creates an empty folder inside the vault.
4. **`Today`** — opens (or creates) `Daily/YYYY-MM-DD.md` for the current date.
5. **Right-click** a note in the file tree to delete it.
6. **`⌘/Ctrl + E`** — toggle between edit and preview mode.
7. Type `[[Other Note]]` in preview to jump to that note (created if it doesn't exist).
8. Type `#mytag` anywhere — the tag appears in the sidebar and is clickable.

### Charts

Add a Markdown table and a `chart` code block to any note:

````markdown
| date       | weight |
|------------|--------|
| 2025-01-01 | 78.2   |
| 2025-01-08 | 77.6   |
| 2025-01-15 | 77.0   |

```chart
type: line
x: date
y: weight
title: Weight over time
```
````

Switch to preview (`⌘/Ctrl + E`) to see the chart. Dates in `YYYY-MM-DD` format render on a time axis automatically.

---

## Design Notes

- **No database.** The vault folder is the source of truth. Sync via iCloud, Dropbox, or git.
- **No backend.** All filesystem access goes through Tauri commands in `src-tauri/src/main.rs`. Every command validates paths are inside the vault before touching disk.
- **Autosave** — debounced 500ms after the last keystroke.
- **Search** — plain substring scan, 200-result cap. Fast enough for thousands of notes.

---

## Extending

- **Backlinks** — parse `[[links]]` across all notes and show inbound references for the open note.
- **More chart types** — `chart.js` is self-contained; add a `type: bar` branch to `renderChartInto`.
- **Custom theme** — all colors are CSS variables in `src/styles.css`.
- **Frontmatter** — strip and parse YAML frontmatter in `markdown.js` before passing to `marked`.

---

## License

MIT - see LICENSE file for details.


## Features

- **Notes** — create, edit, delete plain Markdown files in nested folders
- **Editor** — simple textarea editor with toggle to a rendered Markdown preview (`⌘/Ctrl + E`)
- **Search** — fast full-text search across the whole vault
- **Tags** — inline `#tags` are indexed; click a tag to filter notes
- **Wiki links** — `[[Some Note]]` opens or creates that note
- **Daily notes** — one click opens today's `Daily/YYYY-MM-DD.md`, with `←` / `→` to walk between days
- **Charts** — a `​```chart` code block renders a line chart from a Markdown table in the same note

## Project Structure

```
byway/
├── index.html                 Vite root HTML
├── package.json               Frontend deps (React, marked, uPlot)
├── vite.config.js             Vite config (port 5173 for Tauri)
├── src/                       React frontend
│   ├── main.jsx               Entry point
│   ├── App.jsx                Top-level state & wiring
│   ├── api.js                 Wrappers around Tauri invoke()
│   ├── markdown.js            Marked + wiki-link / tag / chart preprocessing
│   ├── chart.js               Chart spec parser + uPlot renderer
│   ├── paths.js               Cross-platform path helpers
│   ├── styles.css             All styles (light + dark via prefers-color-scheme)
│   └── components/
│       ├── Sidebar.jsx        File tree, search, tag list
│       └── Editor.jsx         Edit/preview pane
└── src-tauri/                 Rust backend
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json        App config & permission allowlist
    ├── icons/                 (place icons here before bundling)
    └── src/
        └── main.rs            All filesystem commands (read/write/search/tags)
```

## Setup

You need:

- **Node.js** ≥ 18
- **Rust** toolchain (install via <https://rustup.rs>)
- Platform prerequisites for Tauri — see <https://tauri.app/v1/guides/getting-started/prerequisites/>

Then:

```bash
# 1. Install JS deps
npm install

# 2. Run in dev mode (opens the desktop window with hot reload)
npm run tauri dev

# 3. Build a production bundle (.app / .exe / .deb depending on OS)
npm run tauri build
```

> First `tauri dev` build can take several minutes — Cargo compiles the entire Tauri runtime once. Subsequent runs are fast.

## Using the App

1. Click the `⌂` icon in the top-left to pick a vault folder. The choice is remembered between launches.
2. **`+ Note`** creates a note. You can include folders in the name: `Work/ideas` becomes `Work/ideas.md`.
3. **`+ Folder`** creates an empty folder.
4. **`Today`** opens (or creates) `Daily/YYYY-MM-DD.md`.
5. Right-click a note in the tree to delete it.
6. Press `⌘/Ctrl + E` to toggle between edit and preview.
7. Type `[[Other Note]]` and click it in preview to jump there (it's created if missing).
8. Type `#mytag` anywhere — the tag appears in the sidebar's tag list and is clickable.

### Charts

Put a Markdown table with the columns you want to plot, then a `chart` code block referencing those columns:

````markdown
| date       | weight |
|------------|--------|
| 2025-01-01 | 78.2   |
| 2025-01-08 | 77.6   |
| 2025-01-15 | 77.0   |

```chart
type: line
x: date
y: weight
title: Weight over time
```
````

The chart renders in preview mode. Dates in `YYYY-MM-DD` format are auto-detected and rendered on a time axis.

## Design Notes

- **No database.** The vault on disk is the source of truth. Sync via iCloud, Dropbox, or git on your own.
- **No build-time hosted services.** All filesystem access goes through Tauri commands defined in `src-tauri/src/main.rs`. Every command validates that the target path is inside the vault before touching the filesystem.
- **Autosave** is debounced 500ms after the last keystroke. Closing the window with edits in flight isn't safe — give it a moment.
- **Search** is a plain substring scan with a 200-result cap. Fast enough for thousands of notes; if your vault outgrows that, an index would be the next step.

## Extending

A few easy next steps if you want to grow this:

- **Backlinks panel** — walk every note, parse `[[links]]`, show inbound references for the open note.
- **More chart types** — `chart.js` already isolates the rendering. Add a switch on `spec.type` to draw bar / scatter / area.
- **Custom theme** — the entire UI is themed through CSS variables in `styles.css`.
- **Frontmatter** — strip and parse YAML frontmatter in `markdown.js` before rendering.

## License

MIT — do whatever.
