/**
 * Local Files — explicit, user-granted access to this PC's files.
 *
 * Honest limit, read this first:
 * Muse itself runs in Meta's cloud. This wrapper cannot give that cloud
 * VM direct, silent access to the whole PC — the official Mac app does
 * that through Meta's own paired-device protocol, which no open-source
 * wrapper can replicate. What this module does instead, and all it does:
 *
 *  - The user picks files or folders in the Windows picker. A picked file
 *    shares that one file; a picked folder shares that folder and what is
 *    inside it. Nothing else is ever readable.
 *  - Grants live in memory only. They end when the app quits, and are
 *    never written to disk. (v0.2.0 saved them to allowed-folders.json;
 *    init() deletes that old file so earlier grants do not linger.)
 *  - Nothing is uploaded, synced, or sent anywhere on its own. A file
 *    reaches Muse only when the user clicks "Send to Muse" (copies its
 *    text to the clipboard and focuses the chat) or drags it into the
 *    chat themselves. There is no network server, watcher or telemetry.
 *
 * Safety rules enforced here, in the main process only:
 *  - Grants are stored by their real path (symlinks and junctions resolved).
 *  - Every requested path is resolved to its real path and must be a shared
 *    file or sit inside a shared folder, so symlinks cannot lead out.
 *  - On Windows, paths are compared case-insensitively.
 *  - Text reads are capped at 1 MB; binary files are never read as text.
 */
const fs = require('fs');
const path = require('path');

const MAX_TEXT_BYTES = 1 * 1024 * 1024;
const MAX_LIST_ENTRIES = 500;
const TEXT_EXTS = new Set(['.txt', '.md', '.markdown', '.json', '.js', '.ts', '.jsx', '.tsx', '.py', '.html', '.css', '.csv', '.log', '.xml', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.sql', '.sh', '.ps1', '.bat', '.c', '.cpp', '.h', '.java', '.rs', '.go']);
const LEGACY_GRANTS_FILE = 'allowed-folders.json';

// key (normalised real path) -> { path, isDirectory }
const grants = new Map();

function keyOf(p) {
  return process.platform === 'win32' ? p.toLowerCase() : p;
}

function init(app) {
  grants.clear();
  // Remove the grant list v0.2.0 persisted, so old grants cannot come back.
  try { fs.unlinkSync(path.join(app.getPath('userData'), LEGACY_GRANTS_FILE)); } catch { /* not there */ }
}

function listAllowed() {
  return [...grants.values()].map((g) => ({ ...g }));
}

function addAllowed(p) {
  const real = fs.realpathSync(path.resolve(p));
  const isDirectory = fs.statSync(real).isDirectory();
  grants.set(keyOf(real), { path: real, isDirectory });
  return listAllowed();
}

function removeAllowed(p) {
  const resolved = path.resolve(p);
  grants.delete(keyOf(resolved));
  try { grants.delete(keyOf(fs.realpathSync(resolved))); } catch { /* gone from disk */ }
  return listAllowed();
}

// True if `target` (already a real path) is a shared file, a shared folder,
// or inside a shared folder.
function isAllowed(target) {
  const k = keyOf(path.resolve(target));
  for (const g of grants.values()) {
    const root = keyOf(g.path);
    if (k === root) return true;
    if (g.isDirectory) {
      const prefix = root.endsWith(path.sep) ? root : root + path.sep;
      if (k.startsWith(prefix)) return true;
    }
  }
  return false;
}

function assertAllowed(target) {
  if (typeof target !== 'string' || !target) throw new Error('No path given.');
  let real;
  try {
    real = fs.realpathSync(path.resolve(target));
  } catch {
    throw new Error('That file or folder no longer exists.');
  }
  // Checked on the real path, so a symlink cannot lead out of a shared folder.
  if (!isAllowed(real)) throw new Error('Not shared with Muse. Pick it first with Share files / Share a folder.');
  return real;
}

function listDirectory(dir) {
  const real = assertAllowed(dir);
  const stat = fs.statSync(real);
  if (!stat.isDirectory()) throw new Error('Not a folder.');
  const entries = fs.readdirSync(real, { withFileTypes: true }).slice(0, MAX_LIST_ENTRIES).map((e) => {
    const full = path.join(real, e.name);
    let size = 0;
    const isDir = e.isDirectory();
    try { size = fs.statSync(full).size; } catch { /* broken entry */ }
    return { name: e.name, path: full, isDirectory: isDir, size };
  });
  entries.sort((a, b) => (b.isDirectory - a.isDirectory) || a.name.localeCompare(b.name));
  return { path: real, entries };
}

function getFileInfo(file) {
  const real = assertAllowed(file);
  const stat = fs.statSync(real);
  const ext = path.extname(real).toLowerCase();
  return {
    name: path.basename(real),
    path: real,
    size: stat.size,
    isDirectory: stat.isDirectory(),
    isText: TEXT_EXTS.has(ext) && stat.size <= MAX_TEXT_BYTES,
    ext,
  };
}

function readTextFile(file) {
  const info = getFileInfo(file);
  if (info.isDirectory) throw new Error('That is a folder, not a file.');
  if (!info.isText) throw new Error('Not a readable text file (or over 1 MB). For images, PDFs and other files, drag the file into the Muse chat instead.');
  return { ...info, content: fs.readFileSync(info.path, 'utf8') };
}

function saveTextFile(file, content) {
  if (typeof content !== 'string' || content.length > MAX_TEXT_BYTES) throw new Error('Content too large to save (1 MB limit).');
  const target = path.resolve(file);
  // Save only over a shared file or into a shared folder, never elsewhere.
  let real;
  try {
    real = fs.realpathSync(target); // existing file: check where it really is
  } catch {
    real = path.join(assertAllowed(path.dirname(target)), path.basename(target)); // new file
  }
  if (!isAllowed(real)) throw new Error('Save only inside a folder you shared with Muse.');
  fs.writeFileSync(real, content, 'utf8');
  return getFileInfo(real);
}

module.exports = { init, listAllowed, addAllowed, removeAllowed, isAllowed, listDirectory, getFileInfo, readTextFile, saveTextFile };
