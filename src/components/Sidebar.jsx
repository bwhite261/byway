import React, { useEffect, useRef, useState } from "react";
import { stripMdExtension } from "../paths.js";

// Recursive tree row. Folders toggle on click; files invoke `onOpen`.
// Right-click no longer calls window.confirm() — instead it lifts the
// deletion request up to Sidebar via `onRequestDelete`, which renders
// an inline confirmation that works inside WKWebView (Tauri/macOS).
function TreeNode({ node, depth, onOpen, onRequestDelete, activePath }) {
  const [open, setOpen] = useState(depth === 0);

  if (node.is_dir) {
    return (
      <div>
        {depth > 0 && (
          <div
            className="tree-row tree-folder"
            style={{ paddingLeft: depth * 12 }}
            onClick={() => setOpen(!open)}
          >
            <span className="tree-icon">{open ? "▾" : "▸"}</span>
            <span className="tree-name">{node.name}</span>
          </div>
        )}
        {open &&
          node.children.map((c) => (
            <TreeNode
              key={c.path}
              node={c}
              depth={depth + 1}
              onOpen={onOpen}
              onRequestDelete={onRequestDelete}
              activePath={activePath}
            />
          ))}
      </div>
    );
  }

  const active = node.path === activePath;
  return (
    <div
      className={`tree-row tree-file ${active ? "active" : ""}`}
      style={{ paddingLeft: depth * 12 + 14 }}
      onClick={() => onOpen(node.path)}
      onContextMenu={(e) => {
        e.preventDefault();
        // Lift to Sidebar — renders an inline confirm bar, no window.confirm().
        onRequestDelete(node);
      }}
      title="Right-click to delete"
    >
      <span className="tree-name">{stripMdExtension(node.name)}</span>
    </div>
  );
}

// Inline input bar — replaces window.prompt() for note/folder creation.
// Appears directly below the action buttons inside the sidebar.
function InlineInput({ label, placeholder, onCommit, onCancel }) {
  const [value, setValue] = useState("");
  const inputRef = useRef(null);

  // Auto-focus when the bar appears.
  useEffect(() => { inputRef.current?.focus(); }, []);

  const commit = () => {
    const v = value.trim();
    if (v) onCommit(v);
    else onCancel();
  };

  return (
    <div className="inline-input-bar">
      <span className="inline-input-label">{label}</span>
      <input
        ref={inputRef}
        className="inline-input"
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") onCancel();
        }}
      />
      <button className="inline-btn-ok" onClick={commit}>OK</button>
      <button className="inline-btn-cancel" onClick={onCancel}>✕</button>
    </div>
  );
}

// Inline delete confirmation bar — replaces window.confirm().
function DeleteConfirm({ node, onConfirm, onCancel }) {
  return (
    <div className="inline-input-bar inline-delete-bar">
      <span className="inline-input-label" title={node.name}>
        Delete "{stripMdExtension(node.name)}"?
      </span>
      <button className="inline-btn-danger" onClick={onConfirm}>Delete</button>
      <button className="inline-btn-cancel" onClick={onCancel}>Cancel</button>
    </div>
  );
}

export default function Sidebar({
  vault,
  tree,
  tags,
  activePath,
  searchQuery,
  searchResults,
  onSearchQueryChange,
  onPickVault,
  onOpen,
  onDelete,
  onNewNote,
  onNewFolder,
  onOpenToday,
  onTagClick,
  activeTag,
  onClearTag,
}) {
  // null | "note" | "folder" — which inline input bar is visible
  const [inputMode, setInputMode] = useState(null);
  // node object awaiting delete confirmation, or null
  const [pendingDelete, setPendingDelete] = useState(null);

  const cancelInput = () => setInputMode(null);

  const commitNote = (name) => {
    setInputMode(null);
    onNewNote(name);   // passes the name directly — see App.jsx patch below
  };

  const commitFolder = (name) => {
    setInputMode(null);
    onNewFolder(name);
  };

  const commitDelete = () => {
    if (pendingDelete) onDelete(pendingDelete.path);
    setPendingDelete(null);
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="vault-name" title={vault || ""}>
          {vault ? vault.split(/[\\/]/).pop() : "No vault"}
        </div>
        <button className="btn-icon" onClick={onPickVault} title="Open vault">
          ⌂
        </button>
      </div>

      <div className="sidebar-actions">
        {/* Clicking sets inputMode — never calls window.prompt() */}
        <button
          onClick={() => { setPendingDelete(null); setInputMode("note"); }}
          disabled={!vault}
        >+ Note</button>
        <button
          onClick={() => { setPendingDelete(null); setInputMode("folder"); }}
          disabled={!vault}
        >+ Folder</button>
        <button onClick={onOpenToday} disabled={!vault}>Today</button>
      </div>

      {/* Inline input bars — rendered in place of the native dialogs */}
      {inputMode === "note" && (
        <InlineInput
          label="Note:"
          placeholder="name or Folder/name"
          onCommit={commitNote}
          onCancel={cancelInput}
        />
      )}
      {inputMode === "folder" && (
        <InlineInput
          label="Folder:"
          placeholder="folder name"
          onCommit={commitFolder}
          onCancel={cancelInput}
        />
      )}
      {pendingDelete && (
        <DeleteConfirm
          node={pendingDelete}
          onConfirm={commitDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}

      <input
        className="search-input"
        type="text"
        placeholder="Search notes…"
        value={searchQuery}
        onChange={(e) => onSearchQueryChange(e.target.value)}
        disabled={!vault}
      />

      {searchQuery.trim() ? (
        <div className="search-results">
          {searchResults.length === 0 && (
            <div className="empty">No results</div>
          )}
          {searchResults.map((hit) => (
            <div
              key={hit.path}
              className="search-hit"
              onClick={() => onOpen(hit.path)}
            >
              <div className="search-hit-name">{stripMdExtension(hit.name)}</div>
              <div className="search-hit-snippet">{hit.snippet}</div>
            </div>
          ))}
        </div>
      ) : activeTag ? (
        <div className="search-results">
          <div className="tag-filter-bar">
            <span>#{activeTag}</span>
            <button className="btn-link" onClick={onClearTag}>clear</button>
          </div>
          {searchResults.length === 0 && <div className="empty">No notes with this tag</div>}
          {searchResults.map((hit) => (
            <div
              key={hit.path}
              className="search-hit"
              onClick={() => onOpen(hit.path)}
            >
              <div className="search-hit-name">{stripMdExtension(hit.name)}</div>
              <div className="search-hit-snippet">{hit.snippet}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="tree">
          {tree ? (
            <TreeNode
              node={tree}
              depth={0}
              onOpen={onOpen}
              onRequestDelete={setPendingDelete}
              activePath={activePath}
            />
          ) : (
            <div className="empty">
              {vault ? "Empty vault" : "Pick a folder to start"}
            </div>
          )}
        </div>
      )}

      {tags.length > 0 && (
        <div className="tags-panel">
          <div className="tags-head">Tags</div>
          <div className="tags-list">
            {tags.map((t) => (
              <span
                key={t}
                className={`tag-chip ${activeTag === t ? "active" : ""}`}
                onClick={() => onTagClick(t)}
              >
                #{t}
              </span>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}

