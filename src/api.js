// All filesystem work goes through these wrappers around Tauri's `invoke()`.
// Keeping the surface small means the rest of the UI never touches Tauri
// directly — easier to test, and easier to stub out later if needed.

import { invoke } from "@tauri-apps/api/tauri";
import { open } from "@tauri-apps/api/dialog";

// Thin logging wrapper: every IPC call is visible in the browser console.
async function call(cmd, args) {
  console.debug(`[ipc] ${cmd}`, args);
  try {
    const result = await invoke(cmd, args);
    return result;
  } catch (err) {
    console.error(`[ipc] ${cmd} FAILED`, { args, err });
    throw err;
  }
}

export async function pickVaultFolder() {
  // Native folder picker. Returns a string path, or null if user cancelled.
  console.debug("[ipc] dialog:open (pick vault folder)");
  return await open({ directory: true, multiple: false });
}

export const listVault    = (vault)                => call("list_vault",    { vault });
export const readNote     = (vault, path)          => call("read_note",     { vault, path });
export const writeNote    = (vault, path, content) => call("write_note",    { vault, path, content });
export const deleteNote   = (vault, path)          => call("delete_note",   { vault, path });
export const createFolder = (vault, path)          => call("create_folder", { vault, path });
export const searchNotes  = (vault, query)         => call("search_notes",  { vault, query });
export const collectTags  = (vault)                => call("collect_tags",  { vault });
