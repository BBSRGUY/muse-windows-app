/**
 * Local Files — explicit, user-granted access to this PC's files.
 *
 * Honest limit, read this first:
 * Muse itself runs in Meta's cloud. This wrapper cannot give that cloud
 * VM direct, silent access to the whole PC — the official Mac app does
 * that through Meta's own paired-device protocol, which no open-source
 * wrapper can replicate. What this module does instead, and all it does:
 *
 *  - The user picks files / folders in the Windows picker. Only those
 *    paths are ever readable, and only while this app is running.
 *  - Nothing is uploaded, synced, or sent anywhere on its own. A file
 *    reaches Muse only when the user clicks "Send to Muse" (copies its
 *    text to the clipboard and focuses the chat) or drags it into the
 *    chat themselves.
 *  - Grants are stored locally in userData/allowed-folders.json and can
 *    be revoked at any time from the Local Files window. There is no
 *    network server, no background watcher, no telemetry.
 *
 * Safety rules enforced here, in the main process only:
 *  - Every path is resolved and must sit inside an allowed root.
 *  - Text reads are capped at 1 MB; binary files are never read as text.
 *  - Symlinks are not followed outside an allowed root.
 */
const fs = require('fs');
const path = require('path');

const MAX_TEXT_BYTES = 1 * 1024 * 1024;
const MAX_LIST_ENTRIES = 500;
const TEXT_EXTS = new Set(['.txt', '.md', '.markdown', '.json', '.js', '.ts', '.jsx', '.tsx', '.py', '.html', '.css', '.csv', '.log', '.xml', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.sql', '.sh', '.ps1', '.bat', '.c', '.cpp', '.h', '.java', '.rs', '.go']);

let appRef = null;
let allowedFile = null;

function init(app) {
  appRef = app;
  allowedFile = path.join(app.getPath('userData'), 'allowed-folders.json');
}

function loadAllowed() {
  try {
    const raw = fs.readFileSync(allowedFile, 'utf8');
    const list = JSON.parse(raw);
    if (Array.isArray(list)) return list.filter((p) => typeof p === 'string');
  } catch { /* first run */ }
  return [];
}

function saveAllowed(list) {
  fs.mkdirSync(path.dirname(allowedFile), { recursive: true });
  fs.writeFileSync(allowedFile, JSON.stringify(list, null, 2));
}

function addAllowed(p) {
  const resolved = path.resolve(p);
  const list = loadAllowed();
  if (!list.includes(resolved)) {
    list.push(resolved);
    saveAllowed(list);
  }
  return list;
}

function removeAllowed(p) {
  const resolved = path.resolve(p);
  const list = loadAllowed().filter((x) => path.resolve(x) !== resolved);
  saveAllowed(list);
  return list;
}

function isAllowed(target) {
  const resolved = path.resolve(target);
  return loadAllowed().some((root) => {
    const r = path.resolve(root);
    return resolved === r || resolved.startsWith(r + path.sep);
  });
}

function assertAllowed(target) {
  if (!isAllowed(target)) throw new Error('Not in a folder you shared with Muse. Pick it first with Share files / Share a folder.');
  // Do not follow a symlink out of the allowed root.
  const real = fs.realpathSync(target);
  if (!isAllowed(real)) throw new Error('That path leads outside a shared folder.');
  return real;
}

function listDirectory(dir) {
  const real = assertAllowed(dir);
  const stat = fs.statSync(real);
  if (!stat.isDirectory()) throw new Error('Not a folder.');
  const entries = fs.readdirSync(real, { withFileTypes: true }).slice(0, MAX_LIST_ENTRIES).map((e) => {
    const full = path.join(real, e.name);
    let size = 0;
    let isDir = e.isDirectory();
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
  const real = path.resolve(file);
  // Saving is allowed only inside an allowed folder, never elsewhere.
  if (!isAllowed(path.dirname(real)) && !isAllowed(real)) throw new Error('Save only inside a folder you shared with Muse.');
  fs.mkdirSync(path.dirname(real), { recursive: true });
  fs.writeFileSync(real, content, 'utf8');
  return getFileInfo(real);
}

module.exports = { init, loadAllowed, addAllowed, removeAllowed, isAllowed, listDirectory, getFileInfo, readTextFile, saveTextFile };
