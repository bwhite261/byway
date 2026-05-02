// Chart support.
//
// A chart code block looks like:
//
//   ```chart
//   type: line
//   x: date
//   y: weight
//   ```
//
// On its own this block defines what to plot but not the data. We follow
// a simple convention: data lives in the SAME note, in a markdown table
// somewhere above or below the chart block, with column headers matching
// the `x` and `y` field names.
//
// Example note:
//
//   | date       | weight |
//   |------------|--------|
//   | 2025-01-01 | 78.2   |
//   | 2025-01-08 | 77.6   |
//
//   ```chart
//   type: line
//   x: date
//   y: weight
//   ```
//
// This keeps everything in plain Markdown — the table is human-readable
// even without the app.

import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

// Parse the spec block (very forgiving YAML-subset: just `key: value` lines).
export function parseChartSpec(block) {
  const spec = {};
  for (const line of block.split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+?)\s*$/);
    if (m) spec[m[1]] = m[2];
  }
  return spec;
}

// Find every markdown table in the note and return them as arrays of objects
// keyed by column header.
export function parseTables(md) {
  const lines = md.split("\n");
  const tables = [];
  let i = 0;
  while (i < lines.length) {
    const headerLine = lines[i];
    const sepLine = lines[i + 1];
    // A table needs a header row of pipes and a separator row of dashes.
    if (
      headerLine && headerLine.includes("|") &&
      sepLine && /^\s*\|?\s*:?-{2,}/.test(sepLine) && sepLine.includes("|")
    ) {
      const headers = splitRow(headerLine);
      const rows = [];
      let j = i + 2;
      while (j < lines.length && lines[j].includes("|")) {
        const cells = splitRow(lines[j]);
        if (cells.length === 0) break;
        const obj = {};
        headers.forEach((h, k) => (obj[h] = cells[k] ?? ""));
        rows.push(obj);
        j++;
      }
      tables.push({ headers, rows });
      i = j;
    } else {
      i++;
    }
  }
  return tables;
}

function splitRow(line) {
  // Split on `|`, drop leading/trailing empty cells caused by edge pipes.
  const cells = line.split("|").map((c) => c.trim());
  if (cells.length && cells[0] === "") cells.shift();
  if (cells.length && cells[cells.length - 1] === "") cells.pop();
  return cells;
}

// Given a chart spec and the note text, find a table that contains both
// the x and y columns and return paired numeric data ready for uPlot.
export function buildSeries(spec, md) {
  const tables = parseTables(md);
  for (const t of tables) {
    if (t.headers.includes(spec.x) && t.headers.includes(spec.y)) {
      const xs = [];
      const ys = [];
      for (const row of t.rows) {
        const xRaw = row[spec.x];
        const yRaw = row[spec.y];
        const x = parseX(xRaw);
        const y = parseFloat(yRaw);
        if (x !== null && !Number.isNaN(y)) {
          xs.push(x);
          ys.push(y);
        }
      }
      // Sort by x so the line draws left-to-right even if the table isn't sorted.
      const pairs = xs.map((x, i) => [x, ys[i]]).sort((a, b) => a[0] - b[0]);
      return [pairs.map((p) => p[0]), pairs.map((p) => p[1])];
    }
  }
  return null;
}

function parseX(raw) {
  if (!raw) return null;
  // Try as YYYY-MM-DD date first (uPlot wants seconds since epoch).
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const t = Date.parse(raw + "T00:00:00") / 1000;
    return Number.isFinite(t) ? t : null;
  }
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

// Mount a uPlot line chart into `el`. Returns a cleanup function (or null on error).
//
// KEY FIX: uPlot renders to an HTML5 Canvas element. Canvas 2D drawing APIs
// do NOT resolve CSS custom properties (var(--accent) etc.). We must pass
// resolved literal colors. We read them from the computed style of document.body
// at render time, which correctly picks up whatever theme is active.
export function renderChartInto(el, spec, md) {
  const data = buildSeries(spec, md);
  if (!data) {
    el.textContent = `chart: no table with columns "${spec.x}" and "${spec.y}" found`;
    el.classList.add("chart-error");
    return null;
  }

  // Resolve CSS variables to literal colors for canvas use.
  // We read from document.body's computed style so dark/light theme is respected.
  function resolveCssVar(varExpr, fallback) {
    // varExpr may be "var(--accent, #4f8cff)" or a plain color.
    const m = varExpr && varExpr.match(/var\((--[^,)]+)(?:,\s*([^)]+))?\)/);
    if (!m) return varExpr || fallback;
    try {
      const val = getComputedStyle(document.body)
        .getPropertyValue(m[1])
        .trim();
      return val || m[2] || fallback;
    } catch {
      return m[2] || fallback;
    }
  }

  const accentColor   = resolveCssVar("var(--accent)", "#4f8cff");
  const dimColor      = resolveCssVar("var(--text-dim)", "#888888");
  const bgColor       = resolveCssVar("var(--bg)", "#ffffff");

  // Decide if x is dates or raw numbers.
  const isTime = /^\d{4}-\d{2}-\d{2}/.test(
    (parseTables(md).find((t) => t.headers.includes(spec.x))?.rows?.[0] || {})[
      spec.x
    ] || ""
  );

  function buildOpts(width) {
    return {
      width,
      height: 240,
      title: spec.title || `${spec.y} over ${spec.x}`,
      scales: { x: { time: isTime } },
      series: [
        {},
        {
          label: spec.y,
          stroke: accentColor,
          width: 2,
          points: { show: true, size: 5, fill: accentColor },
        },
      ],
      axes: [
        { stroke: dimColor, grid: { stroke: dimColor + "33" } },
        { stroke: dimColor, label: spec.y, grid: { stroke: dimColor + "33" } },
      ],
      background: bgColor,
    };
  }

  // Use the parent's width if the element itself has no layout yet.
  // el.clientWidth is 0 before the browser has done layout.
  const initialWidth =
    el.clientWidth || el.parentElement?.clientWidth || 600;

  el.innerHTML = "";
  let instance = new uPlot(buildOpts(initialWidth), data, el);

  // ResizeObserver keeps the chart sized correctly when the pane is resized
  // (e.g. user drags the sidebar splitter, or toggles fullscreen).
  let ro = null;
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver((entries) => {
      const newWidth = entries[0]?.contentRect.width;
      if (newWidth && Math.abs(newWidth - instance.width) > 4) {
        instance.setSize({ width: newWidth, height: 240 });
      }
    });
    // Observe the parent container, not el itself (el changes on each redraw).
    const target = el.parentElement || el;
    ro.observe(target);
  }

  // Return a cleanup object so the Editor can destroy both uPlot and the observer.
  return { destroy: () => { instance.destroy(); ro?.disconnect(); } };
}
