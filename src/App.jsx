import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import Editor from "./components/Editor.jsx";
import {
  pickVaultFolder,
  listVault,
  readNote,
  writeNote,
  deleteNote,
  createFolder,
  searchNotes,
  collectTags,
} from "./api.js";
import {
  joinPath,
  basename,
  ensureMdExtension,
  todayStamp,
  shiftDate,
} from "./paths.js";

// We persist the last-opened vault path in localStorage so the app reopens
// to the same place. (No DB — just one string.)
const VAULT_KEY = "byway.vault";

export default function App() {
  const [vault, setVault] = useState(() => localStorage.getItem(VAULT_KEY) || null);
  const [tree, setTree] = useState(null);
  const [tags, setTags] = useState([]);
  const [activePath, setActivePath] = useState(null);
  const [content, setContent] = useState("");
  const [mode, setMode] = useState("edit"); // "edit" | "preview"

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [activeTag, setActiveTag] = useState(null);

  // Track whether the in-memory `content` differs from disk so we don't
  // overwrite a freshly-loaded file with stale text.
  const loadedRef = useRef({ path: null, content: "" });

  // ---- Vault loading ---------------------------------------------------------

  const refreshTree = useCallback(async (v) => {
    if (!v) return;
    try {
      const t = await listVault(v);
      setTree(t);
      const ts = await collectTags(v);
      setTags(ts);
    } catch (e) {
      console.error(e);
      alert("Failed to read vault: " + e);
    }
  }, []);

  useEffect(() => {
    if (vault) refreshTree(vault);
  }, [vault, refreshTree]);

  const handlePickVault = async () => {
    const picked = await pickVaultFolder();
    if (picked) {
      setVault(picked);
      localStorage.setItem(VAULT_KEY, picked);
      setActivePath(null);
      setContent("");
    }
  };

  // ---- Note open / save ------------------------------------------------------

  const openNote = useCallback(async (path) => {
    try {
      const text = await readNote(vault, path);
      loadedRef.current = { path, content: text };
      setActivePath(path);
      setContent(text);
      setMode("edit");
      setSearchQuery("");
    } catch (e) {
      alert("Failed to open note: " + e);
    }
  }, [vault]);

  // Debounced autosave: 500ms after the user stops typing, flush to disk.
  // We compare against the last-loaded content so an open-without-edits
  // doesn't trigger a write (and so a stale state doesn't clobber disk).
  useEffect(() => {
    if (!activePath) return;
    if (loadedRef.current.path !== activePath) return;
    if (loadedRef.current.content === content) return;

    const handle = setTimeout(async () => {
      try {
        await writeNote(vault, activePath, content);
        loadedRef.current = { path: activePath, content };
        // Refresh tags index — tag chips in the sidebar should stay in sync.
        const ts = await collectTags(vault);
        setTags(ts);
      } catch (e) {
        console.error("Save failed:", e);
      }
    }, 500);

    return () => clearTimeout(handle);
  }, [content, activePath, vault]);

  // ---- New note / folder / delete -------------------------------------------

  // Name is supplied by the Sidebar's inline input — no window.prompt() here.
  // (window.prompt is silently blocked by WKWebView on macOS in Tauri v1.)
  const handleNewNote = async (name) => {
    const rel = ensureMdExtension(name);
    const full = joinPath(vault, rel);
    try {
      const title = basename(rel).replace(/\.md$/, "");
      await writeNote(vault, full, `# ${title}\n\n`);
      await refreshTree(vault);
      await openNote(full);
    } catch (e) {
      console.error("[handleNewNote] failed:", e);
      alert("Could not create note: " + e);
    }
  };

  const handleNewFolder = async (name) => {
    try {
      await createFolder(vault, joinPath(vault, name));
      await refreshTree(vault);
    } catch (e) {
      console.error("[handleNewFolder] failed:", e);
      alert("Could not create folder: " + e);
    }
  };

  const handleDelete = async (path) => {
    try {
      await deleteNote(vault, path);
      if (activePath === path) {
        setActivePath(null);
        setContent("");
      }
      await refreshTree(vault);
    } catch (e) {
      alert("Delete failed: " + e);
    }
  };

  // ---- Daily note ------------------------------------------------------------
  // A daily note lives at <vault>/Daily/<YYYY-MM-DD>.md. We auto-create it
  // on first open. The editor toolbar shows ←/→ to walk between days.

  const dailyPathFor = useCallback(
    (stamp) => joinPath(vault, "Daily", `${stamp}.md`),
    [vault]
  );

  const openDailyNote = useCallback(
    async (stamp) => {
      const path = dailyPathFor(stamp);
      try {
        // Try to read; if it fails, create with a header.
        try {
          await readNote(vault, path);
        } catch {
          await writeNote(vault, path, `# ${stamp}\n\n`);
          await refreshTree(vault);
        }
        await openNote(path);
      } catch (e) {
        alert("Could not open daily note: " + e);
      }
    },
    [vault, dailyPathFor, openNote, refreshTree]
  );

  const isDailyNote = useMemo(() => {
    if (!activePath || !vault) return false;
    return (
      activePath.startsWith(joinPath(vault, "Daily")) &&
      /\d{4}-\d{2}-\d{2}\.md$/.test(activePath)
    );
  }, [activePath, vault]);

  const currentDailyStamp = useMemo(() => {
    if (!isDailyNote) return null;
    const m = activePath.match(/(\d{4}-\d{2}-\d{2})\.md$/);
    return m ? m[1] : null;
  }, [activePath, isDailyNote]);

  const handlePrevDay = () => {
    if (currentDailyStamp) openDailyNote(shiftDate(currentDailyStamp, -1));
  };
  const handleNextDay = () => {
    if (currentDailyStamp) openDailyNote(shiftDate(currentDailyStamp, 1));
  };

  // ---- Wiki links ------------------------------------------------------------
  // [[Some Note]] -> open <vault>/Some Note.md (creating if absent).

  const handleWikiLink = useCallback(
    async (target) => {
      const rel = ensureMdExtension(target);
      const full = joinPath(vault, rel);
      try {
        try {
          await readNote(vault, full);
        } catch {
          await writeNote(vault, full, `# ${target}\n\n`);
          await refreshTree(vault);
        }
        openNote(full);
      } catch (e) {
        alert("Could not open link: " + e);
      }
    },
    [vault, openNote, refreshTree]
  );

  // ---- Search ----------------------------------------------------------------
  // FIX: removed `activeTag` from dependency array — it was causing an infinite
  // re-render loop because the effect also called setActiveTag(null).
  useEffect(() => {
    if (!vault) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    // Typing a search query always exits tag-filter mode (they're mutually exclusive).
    setActiveTag(null);
    const handle = setTimeout(async () => {
      try {
        console.log("[search] query:", q);
        const hits = await searchNotes(vault, q);
        setSearchResults(hits);
      } catch (e) {
        console.error("[search] failed:", e);
      }
    }, 150);
    return () => clearTimeout(handle);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, vault]);

  const handleTagClick = useCallback(
    async (tag) => {
      setSearchQuery("");
      setActiveTag(tag);
      try {
        // Tag filter = full-text search for `#tag`. Keeps things simple
        // and matches the way users actually find tagged notes.
        const hits = await searchNotes(vault, `#${tag}`);
        setSearchResults(hits);
      } catch (e) {
        console.error(e);
      }
    },
    [vault]
  );

  const handleClearTag = () => {
    setActiveTag(null);
    setSearchResults([]);
  };

  // ---- Render ----------------------------------------------------------------

  return (
    <div className="app">
      <Sidebar
        vault={vault}
        tree={tree}
        tags={tags}
        activePath={activePath}
        searchQuery={searchQuery}
        searchResults={searchResults}
        onSearchQueryChange={setSearchQuery}
        onPickVault={handlePickVault}
        onOpen={openNote}
        onDelete={handleDelete}
        onNewNote={handleNewNote}
        onNewFolder={handleNewFolder}
        onOpenToday={() => openDailyNote(todayStamp())}
        onTagClick={handleTagClick}
        activeTag={activeTag}
        onClearTag={handleClearTag}
      />
      <Editor
        path={activePath}
        content={content}
        mode={mode}
        onContentChange={setContent}
        onModeToggle={() => setMode(mode === "edit" ? "preview" : "edit")}
        onWikiLinkClick={handleWikiLink}
        onTagClick={handleTagClick}
        onPrevDay={handlePrevDay}
        onNextDay={handleNextDay}
        isDailyNote={isDailyNote}
      />
    </div>
  );
}
