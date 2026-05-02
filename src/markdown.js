// Markdown rendering pipeline.
//
// We use `marked` (tiny, dependency-free) and add three custom behaviors:
//   1. [[wiki-links]]   -> clickable spans with data-wiki="<target>"
//   2. #inline-tags     -> clickable spans with data-tag="<name>"
//   3. ```chart``` blocks -> placeholder divs with a data-chart="<base64-yaml>"
//      attribute; the React side replaces those placeholders with real charts.
//
// Doing it this way keeps the renderer pure (string in, string out) and
// lets React handle interactivity by attaching one delegated click listener.

import { marked } from "marked";

// ---- helpers ----------------------------------------------------------------

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Base64-encode a UTF-8 string safely for use in HTML attributes.
function b64(s) {
  return btoa(unescape(encodeURIComponent(s)));
}
export function b64decode(s) {
  return decodeURIComponent(escape(atob(s)));
}

// ---- marked extensions ------------------------------------------------------

// Intercept ```chart blocks and emit a placeholder div.
// In marked v5+, marked.use() is the correct way to extend the renderer.
// Returning `false` from a renderer method falls through to the default.
marked.use({
  breaks: true,  // single newlines become <br> — feels right for journals
  gfm: true,
  renderer: {
    // code(code, infostring, escaped) in marked v5+
    code(code, lang) {
      if (lang === "chart") {
        // Embed the raw spec as base64 in a data attribute.
        // React's useEffect in Editor.jsx will find these placeholders and
        // mount real uPlot charts into them after the preview renders.
        return `<div class="chart-placeholder" data-chart="${b64(code)}"></div>`;
      }
      // Return false to fall through to the built-in code renderer.
      return false;
    },
  },
});

// ---- preprocessing for wiki-links and tags ----------------------------------
//
// We do these as a preprocessing pass on the raw markdown before handing it
// to marked. We must avoid touching code blocks (fenced ``` or indented),
// otherwise we'd mangle source code that happens to contain # or [[.

function transformLine(line) {
  // [[wiki-link]]  or  [[wiki-link|alias]]
  line = line.replace(/\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g, (_, target, alias) => {
    const text = (alias || target).trim();
    const t = target.trim();
    return `<a href="#" class="wiki-link" data-wiki="${escapeHtml(t)}">${escapeHtml(text)}</a>`;
  });

  // Inline #tags. Only match when preceded by start-of-string or whitespace
  // to avoid matching inside URLs or code-ish text.
  line = line.replace(
    /(^|\s)#([A-Za-z][A-Za-z0-9_-]*)/g,
    (_, pre, tag) => `${pre}<a href="#" class="tag-link" data-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</a>`
  );

  return line;
}

function preprocess(md) {
  // Walk line by line, skipping fenced code blocks.
  const lines = md.split("\n");
  const out = [];
  let inFence = false;
  for (const raw of lines) {
    if (/^```/.test(raw)) {
      inFence = !inFence;
      out.push(raw);
      continue;
    }
    // Indented (4-space) code blocks: leave untouched.
    if (!inFence && !/^ {4}/.test(raw)) {
      out.push(transformLine(raw));
    } else {
      out.push(raw);
    }
  }
  return out.join("\n");
}

export function renderMarkdown(md) {
  if (!md) return "";
  return marked.parse(preprocess(md));
}

// Pull every #tag out of a string (for indexing the open note).
export function extractTags(md) {
  const tags = new Set();
  const re = /(^|\s)#([A-Za-z][A-Za-z0-9_-]*)/g;
  let m;
  while ((m = re.exec(md)) !== null) tags.add(m[2]);
  return [...tags];
}
