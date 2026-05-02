import React, { useEffect, useRef } from "react";
import { renderMarkdown, b64decode } from "../markdown.js";
import { parseChartSpec, renderChartInto } from "../chart.js";

export default function Editor({
  path,
  content,
  mode,
  onContentChange,
  onModeToggle,
  onWikiLinkClick,
  onTagClick,
  onPrevDay,
  onNextDay,
  isDailyNote,
}) {
  const previewRef = useRef(null);
  const textareaRef = useRef(null);

  // ---- Preview-side effects --------------------------------------------------
  // After rendering markdown, walk the result and:
  //   - render each chart placeholder with uPlot
  //   - attach a delegated click handler for wiki-links and tags

  useEffect(() => {
    if (mode !== "preview" || !previewRef.current) return;
    const root = previewRef.current;

    // 1. Mount charts.
    //    renderChartInto now returns { destroy() } (wrapping uPlot + ResizeObserver).
    //    We collect those so we can tear them down when mode changes or content changes.
    const chartEls = root.querySelectorAll(".chart-placeholder");
    const cleanups = [];
    chartEls.forEach((el) => {
      try {
        const raw = b64decode(el.getAttribute("data-chart") || "");
        const spec = parseChartSpec(raw);
        console.debug("[chart] mounting spec:", spec);
        const cleanup = renderChartInto(el, spec, content);
        if (cleanup) cleanups.push(cleanup);
      } catch (e) {
        console.error("[chart] render failed:", e);
        el.textContent = "chart: failed to render (" + e.message + ")";
        el.classList.add("chart-error");
      }
    });

    // 2. Click delegation for wiki-links & tag links.
    const onClick = (e) => {
      const wiki = e.target.closest("[data-wiki]");
      if (wiki) {
        e.preventDefault();
        onWikiLinkClick(wiki.getAttribute("data-wiki"));
        return;
      }
      const tag = e.target.closest("[data-tag]");
      if (tag) {
        e.preventDefault();
        onTagClick(tag.getAttribute("data-tag"));
      }
    };
    root.addEventListener("click", onClick);

    return () => {
      root.removeEventListener("click", onClick);
      // Destroy all chart instances and their ResizeObservers.
      cleanups.forEach((c) => c.destroy());
    };
  }, [mode, content, onWikiLinkClick, onTagClick]);

  // Cmd/Ctrl+E toggles edit/preview, like Obsidian.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        onModeToggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onModeToggle]);

  if (!path) {
    return (
      <main className="editor empty-state">
        <div>
          <h2>Welcome</h2>
          <p>Open a vault folder, then create or pick a note from the sidebar.</p>
          <p className="hint">Press <kbd>⌘/Ctrl + E</kbd> to toggle edit/preview.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="editor">
      <div className="editor-toolbar">
        <div className="path">{path}</div>
        <div className="toolbar-right">
          {isDailyNote && (
            <>
              <button onClick={onPrevDay} title="Previous day">←</button>
              <button onClick={onNextDay} title="Next day">→</button>
            </>
          )}
          <button onClick={onModeToggle}>
            {mode === "edit" ? "Preview" : "Edit"}
          </button>
        </div>
      </div>

      {mode === "edit" ? (
        <textarea
          ref={textareaRef}
          className="md-editor"
          value={content}
          onChange={(e) => onContentChange(e.target.value)}
          spellCheck="true"
          placeholder="Start writing…"
        />
      ) : (
        <div
          ref={previewRef}
          className="md-preview"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
        />
      )}
    </main>
  );
}
