// Prevents an extra console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

// -----------------------------------------------------------------------------
// Data types shared with the frontend (JSON-serialized via serde).
// -----------------------------------------------------------------------------

/// One entry in the file tree returned to the frontend.
/// Either a folder (with children) or a markdown file.
#[derive(Serialize, Deserialize, Debug)]
struct FileNode {
    name: String,        // display name (file or folder name only)
    path: String,        // absolute path on disk
    is_dir: bool,
    children: Vec<FileNode>,
}

/// One match returned by full-text search.
#[derive(Serialize, Deserialize, Debug)]
struct SearchHit {
    path: String,
    name: String,
    snippet: String,     // a short line of context around the match
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

/// Reject any path that escapes the vault root. This is the single safety
/// gate for every read/write command — the frontend can pass arbitrary
/// strings, but we never touch anything outside the user's vault.
fn ensure_inside_vault(vault: &str, target: &str) -> Result<(), String> {
    let vault_path = Path::new(vault)
        .canonicalize()
        .map_err(|e| format!("Bad vault path: {}", e))?;

    let target_path = PathBuf::from(target);

    // Walk up the ancestor chain to find the deepest existing ancestor.
    // This correctly handles creating notes in brand-new subdirectories:
    //   e.g. <vault>/Work/Projects/ideas.md  where Work/Projects/ doesn't exist yet.
    // We must not call canonicalize() on a path that doesn't exist on disk.
    let existing_ancestor = {
        let mut p: &Path = &target_path;
        loop {
            if p.exists() {
                break p.to_path_buf();
            }
            match p.parent() {
                Some(parent) => p = parent,
                // If we've walked all the way to the filesystem root without
                // finding anything, something is very wrong — bail out.
                None => return Err(format!(
                    "Could not find any existing ancestor for path: {}",
                    target
                )),
            }
        }
    };

    let canon_ancestor = existing_ancestor
        .canonicalize()
        .map_err(|e| format!("canonicalize error: {}", e))?;

    if !canon_ancestor.starts_with(&vault_path) {
        return Err(format!(
            "Path is outside the vault.\n  vault: {}\n  target: {}",
            vault, target
        ));
    }
    Ok(())
}

/// Recursively build a FileNode tree, skipping hidden files/folders
/// (anything starting with ".") and including only .md files.
fn build_tree(dir: &Path) -> FileNode {
    let name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| dir.to_string_lossy().to_string());

    let mut node = FileNode {
        name,
        path: dir.to_string_lossy().to_string(),
        is_dir: true,
        children: vec![],
    };

    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return node,
    };

    let mut dirs: Vec<PathBuf> = vec![];
    let mut files: Vec<PathBuf> = vec![];

    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = path.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();

        // Skip hidden items (".git", ".obsidian", ".DS_Store", etc.)
        if file_name.starts_with('.') {
            continue;
        }

        if path.is_dir() {
            dirs.push(path);
        } else if path.extension().and_then(|s| s.to_str()) == Some("md") {
            files.push(path);
        }
    }

    // Sort alphabetically, folders first then files (typical file-tree behavior).
    dirs.sort();
    files.sort();

    for d in dirs {
        node.children.push(build_tree(&d));
    }
    for f in files {
        node.children.push(FileNode {
            name: f
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default(),
            path: f.to_string_lossy().to_string(),
            is_dir: false,
            children: vec![],
        });
    }

    node
}

// -----------------------------------------------------------------------------
// Tauri commands — these are invoked from the React frontend via `invoke()`.
// -----------------------------------------------------------------------------

/// Return the full folder/file tree for the given vault.
#[tauri::command]
fn list_vault(vault: String) -> Result<FileNode, String> {
    eprintln!("[list_vault] vault={:?}", vault);
    let p = Path::new(&vault);
    if !p.exists() || !p.is_dir() {
        let msg = format!("Vault path does not exist or is not a directory: {:?}", vault);
        eprintln!("[list_vault] ERROR: {}", msg);
        return Err(msg);
    }
    Ok(build_tree(p))
}

/// Read a markdown file's contents.
#[tauri::command]
fn read_note(vault: String, path: String) -> Result<String, String> {
    eprintln!("[read_note] vault={:?} path={:?}", vault, path);
    ensure_inside_vault(&vault, &path)?;
    fs::read_to_string(&path).map_err(|e| {
        eprintln!("[read_note] ERROR reading {:?}: {}", path, e);
        e.to_string()
    })
}

/// Write a markdown file. Creates parent folders if needed.
#[tauri::command]
fn write_note(vault: String, path: String, content: String) -> Result<(), String> {
    eprintln!("[write_note] vault={:?} path={:?} ({} bytes)", vault, path, content.len());
    ensure_inside_vault(&vault, &path)?;
    if let Some(parent) = Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|e| {
            eprintln!("[write_note] ERROR creating dirs {:?}: {}", parent, e);
            e.to_string()
        })?;
    }
    fs::write(&path, content).map_err(|e| {
        eprintln!("[write_note] ERROR writing {:?}: {}", path, e);
        e.to_string()
    })
}

/// Delete a markdown file.
#[tauri::command]
fn delete_note(vault: String, path: String) -> Result<(), String> {
    eprintln!("[delete_note] vault={:?} path={:?}", vault, path);
    ensure_inside_vault(&vault, &path)?;
    fs::remove_file(&path).map_err(|e| {
        eprintln!("[delete_note] ERROR: {}", e);
        e.to_string()
    })
}

/// Create a new folder inside the vault.
#[tauri::command]
fn create_folder(vault: String, path: String) -> Result<(), String> {
    eprintln!("[create_folder] vault={:?} path={:?}", vault, path);
    ensure_inside_vault(&vault, &path)?;
    fs::create_dir_all(&path).map_err(|e| {
        eprintln!("[create_folder] ERROR: {}", e);
        e.to_string()
    })
}

/// Full-text search across all .md files in the vault.
/// Returns the path, filename, and a short snippet around the first match.
/// Case-insensitive, simple substring search — fast enough for thousands of
/// notes and keeps the implementation tiny (no index, no dependencies).
#[tauri::command]
fn search_notes(vault: String, query: String) -> Result<Vec<SearchHit>, String> {
    eprintln!("[search_notes] vault={:?} query={:?}", vault, query);
    if query.trim().is_empty() {
        return Ok(vec![]);
    }
    let needle = query.to_lowercase();
    let mut hits: Vec<SearchHit> = vec![];

    for entry in WalkDir::new(&vault).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();

        // Skip hidden directories entirely.
        if path
            .components()
            .any(|c| c.as_os_str().to_string_lossy().starts_with('.'))
        {
            continue;
        }
        if !path.is_file() {
            continue;
        }
        if path.extension().and_then(|s| s.to_str()) != Some("md") {
            continue;
        }

        if let Ok(content) = fs::read_to_string(path) {
            let lower = content.to_lowercase();
            if let Some(idx) = lower.find(&needle) {
                // Find the line containing the match for a readable snippet.
                let start = lower[..idx].rfind('\n').map(|i| i + 1).unwrap_or(0);
                let end = lower[idx..]
                    .find('\n')
                    .map(|i| idx + i)
                    .unwrap_or(content.len());
                let line = content[start..end].trim();
                let snippet = if line.len() > 200 { &line[..200] } else { line };

                hits.push(SearchHit {
                    path: path.to_string_lossy().to_string(),
                    name: path
                        .file_name()
                        .map(|s| s.to_string_lossy().to_string())
                        .unwrap_or_default(),
                    snippet: snippet.to_string(),
                });
            }
        }

        // Hard cap to keep the UI snappy on huge vaults.
        if hits.len() >= 200 {
            break;
        }
    }

    Ok(hits)
}

/// Walk every .md file and return all unique inline #tags found in their text.
/// Used by the sidebar to show a clickable list of tags.
#[tauri::command]
fn collect_tags(vault: String) -> Result<Vec<String>, String> {
    eprintln!("[collect_tags] vault={:?}", vault);
    use std::collections::BTreeSet;
    let mut tags: BTreeSet<String> = BTreeSet::new();

    for entry in WalkDir::new(&vault).into_iter().filter_map(|e| e.ok()) {
        let path = entry.path();
        if path
            .components()
            .any(|c| c.as_os_str().to_string_lossy().starts_with('.'))
        {
            continue;
        }
        if !path.is_file() {
            continue;
        }
        if path.extension().and_then(|s| s.to_str()) != Some("md") {
            continue;
        }

        if let Ok(content) = fs::read_to_string(path) {
            // Match #word characters (letters, digits, underscore, hyphen).
            // Reject things that look like markdown headers (`# heading`) or
            // hashes inside URLs by requiring a non-word char (or start) before #.
            let bytes = content.as_bytes();
            let mut i = 0;
            while i < bytes.len() {
                if bytes[i] == b'#' {
                    let prev_ok = i == 0 || {
                        let p = bytes[i - 1];
                        !(p.is_ascii_alphanumeric() || p == b'_' || p == b'/')
                    };
                    // Header lines start with '#' at column 0 followed by space — skip those.
                    let is_header = (i == 0 || bytes[i - 1] == b'\n')
                        && i + 1 < bytes.len()
                        && (bytes[i + 1] == b' ' || bytes[i + 1] == b'#');
                    if prev_ok && !is_header {
                        let mut j = i + 1;
                        while j < bytes.len() {
                            let c = bytes[j];
                            if c.is_ascii_alphanumeric() || c == b'_' || c == b'-' {
                                j += 1;
                            } else {
                                break;
                            }
                        }
                        if j > i + 1 {
                            // Require at least one letter (so "#123" alone isn't a tag).
                            let raw = &content[i + 1..j];
                            if raw.chars().any(|c| c.is_alphabetic()) {
                                tags.insert(raw.to_string());
                            }
                            i = j;
                            continue;
                        }
                    }
                }
                i += 1;
            }
        }
    }

    Ok(tags.into_iter().collect())
}

// -----------------------------------------------------------------------------
// Entry point
// -----------------------------------------------------------------------------

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_vault,
            read_note,
            write_note,
            delete_note,
            create_folder,
            search_notes,
            collect_tags,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
