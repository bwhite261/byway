// Tiny path helpers that work for both forward- and back-slash separators
// (Windows uses \, macOS/Linux use /). We don't pull in Node's `path`
// because Tauri's renderer is a browser context.

export function sep(p) {
  // Return the separator used in this string (default to OS-ish guess).
  return p.includes("\\") ? "\\" : "/";
}

export function joinPath(...parts) {
  // Pick the separator from the first part if possible, else "/" (Tauri
  // accepts forward slashes on Windows for most operations too).
  const s = parts.find((p) => p && (p.includes("\\") || p.includes("/")));
  const slash = s ? sep(s) : "/";
  return parts
    .filter(Boolean)
    .map((p) => p.replace(/[\\/]+$/, ""))
    .join(slash);
}

export function basename(p) {
  if (!p) return "";
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1];
}

export function dirname(p) {
  if (!p) return "";
  const parts = p.split(/[\\/]/);
  parts.pop();
  return parts.join(sep(p));
}

export function stripMdExtension(name) {
  return name.endsWith(".md") ? name.slice(0, -3) : name;
}

export function ensureMdExtension(name) {
  return name.endsWith(".md") ? name : name + ".md";
}

export function relativeToVault(vault, full) {
  if (!vault || !full) return full;
  if (full.startsWith(vault)) {
    return full.slice(vault.length).replace(/^[\\/]+/, "");
  }
  return full;
}

// Today's date as YYYY-MM-DD (used for daily notes).
export function todayStamp(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Add or subtract days from a YYYY-MM-DD string.
export function shiftDate(stamp, deltaDays) {
  const [y, m, d] = stamp.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return todayStamp(dt);
}
