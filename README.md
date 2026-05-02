<p align="center">
  <img src="assets/logo.png" width="120" alt="Byway logo" />
</p>

<h1 align="center">Byway</h1>

<p align="center">
  Minimal, local-first Markdown journaling app.<br/>
  No server. No database. No accounts. Just your files.
</p>

<p align="center">
  <strong>Built with Tauri + Rust for filesystem safety.</strong><br/>
  All file operations validated in Rust before touching disk.
</p>

<p align="center">
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT"/></a>
  <img src="https://img.shields.io/badge/built%20with-Tauri-blue?logo=tauri" alt="Built with Tauri"/>
  <img src="https://img.shields.io/badge/Rust-orange?logo=rust" alt="Rust"/>
  <img src="https://img.shields.io/badge/React-blue?logo=react" alt="React"/>
</p>

---

## About

Byway is built for people who want a journaling app that respects their privacy.

Your notes are plain Markdown files in a folder you choose. You own them completely. 
They're not locked into a proprietary format or stored on someone else's server.

The Tauri + Rust backend ensures that even if the frontend were compromised, the app 
cannot read, write, or delete files outside your vault. Every filesystem operation is 
validated in compiled Rust code before it executes.

Perfect for daily journaling, fitness tracking, project notes, or anything you want 
to keep private and portable.

---

## Screenshots

**Edit Mode** — write in plain Markdown with a minimal, distraction-free editor
![Edit Mode](assets/screenshot-edit.png)

**Preview Mode** — rendered Markdown with clickable wiki-links, tags, and charts (`⌘/Ctrl + E` to toggle)
![Preview Mode](assets/screenshot-preview.png)

**Tags** — inline `#tags` are automatically indexed and filterable from the sidebar
![Tags](assets/screenshot-tags.png)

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

## Security & Privacy

Most note-taking apps store your data on someone else's server. Byway doesn't.

All notes are plain `.md` files in a folder you choose — your filesystem is the 
database. There is no cloud, no sync engine, no account, and no telemetry.

### Filesystem Safety

Every file operation in Byway goes through a Rust backend (via Tauri's IPC bridge)
rather than directly from the browser. The frontend cannot touch your filesystem 
freely — it can only call specific, named commands exposed by the Rust backend.

Every one of those commands runs a path validation check before touching disk:

- The requested path is resolved to its absolute, canonical form
- It is then verified to be inside your chosen vault folder
- If it isn't, the operation is rejected before any read or write occurs

This means the app cannot — even if the frontend were compromised — read, write,
or delete files outside your vault. Your Downloads folder, your SSH keys, your 
Documents — none of it is reachable.

### Why Rust

The backend is written in Rust, which means:

- No garbage collector pausing during file operations
- Memory safety guaranteed at compile time — entire classes of bugs (buffer 
  overflows, use-after-free, null pointer dereferences) cannot exist
- The compiled binary is small, fast, and has no runtime dependencies

### Why This Matters

Most Electron apps give the frontend full Node.js access — your entire filesystem
is one `require('fs')` call away. Tauri's architecture separates the renderer 
(a sandboxed WebView) from system access (Rust commands). Byway uses that 
separation intentionally, so the attack surface for a compromised dependency or 
malicious note content is as small as possible.

Your notes stay on your machine, readable by any text editor, syncable by any 
tool you already trust (iCloud, Dropbox, git). Byway is just the interface.

---

## Setup

**Requirements:**

- [Node.js](https://nodejs.org/) ≥ 18
- [Rust](https://rustup.rs/) toolchain
- Tauri v1 system dependencies — see [Tauri prerequisites](https://tauri.app/v1/guides/getting-started/prerequisites/)

**Run:**

````bash
# Install JS dependencies
npm install

# Start in dev mode (opens the desktop window with hot reload)
npm run tauri dev

# Build a production bundle (.app / .exe / .deb)
npm run tauri build
````

> First build takes a few minutes — Cargo compiles the Tauri runtime once. Subsequent runs are fast.

---

## Usage

1. Click **⌂** in the top-left to pick a vault folder. The choice is remembered between launches and can be changed at any time.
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

## Project Structure
```
byway/
├── index.html                 Vite root HTML
├── package.json               Frontend deps (React, marked, uPlot)
├── vite.config.js             Vite config (port 5173 for Tauri)
├── assets/                    Screenshots and static assets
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

MIT — Copyright (c) 2025 Braden White
