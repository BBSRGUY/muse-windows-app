// Renderer for the Local Files window. Talks to the main process only
// through window.museApp.localFiles (preload). No Node APIs here.
const api = window.museApp && window.museApp.localFiles;
const $ = (id) => document.getElementById(id);
let currentDir = null;

function setStatus(msg, isError) {
  const el = $('status');
  el.textContent = msg || '';
  el.className = isError ? 'error' : '';
}
function fmtSize(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// Preview / Send to Muse buttons, used in both the grants list and folder view.
function bindFileButtons(root) {
  root.querySelectorAll('[data-preview]').forEach((b) => b.onclick = async () => {
    try {
      const f = await api.readTextFile(b.dataset.preview);
      $('preview').innerHTML = '<h3 style="font-size:14px">' + esc(f.name) + '</h3><pre>' + esc(f.content.slice(0, 8000)) + '</pre>';
    } catch (e) { setStatus(e.message || String(e), true); }
  });
  root.querySelectorAll('[data-send]').forEach((b) => b.onclick = async () => {
    try {
      const r = await api.sendToMuse(b.dataset.send);
      setStatus(r.message);
    } catch (e) { setStatus(e.message || String(e), true); }
  });
}

function isSameOrInside(p, root) {
  const norm = (s) => s.replace(/[\\/]+$/, '').toLowerCase();
  const a = norm(p), r = norm(root);
  return a === r || a.startsWith(r + '\\') || a.startsWith(r + '/');
}

async function renderGrants() {
  if (!api) return;
  const list = await api.listAllowed();
  const box = $('grants');
  if (!list.length) { box.innerHTML = '<span class="muted">Nothing shared yet. Shared files and folders are forgotten when Muse quits.</span>'; return; }
  box.innerHTML = list.map((g) => {
    const p = esc(g.path);
    const actions = g.isDirectory
      ? `<button data-open="${p}">Open</button>`
      : `<button data-send="${p}">Send to Muse</button> <button data-preview="${p}">Preview</button>`;
    return `<div class="grant"><span>${g.isDirectory ? '📁 ' : '📄 '}${p}</span><span>${actions} <button data-revoke="${p}">Revoke</button></span></div>`;
  }).join('');
  box.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => openDir(b.dataset.open));
  bindFileButtons(box);
  box.querySelectorAll('[data-revoke]').forEach((b) => b.onclick = async () => {
    await api.revoke(b.dataset.revoke);
    setStatus('Revoked: ' + b.dataset.revoke);
    if (currentDir && isSameOrInside(currentDir, b.dataset.revoke)) { currentDir = null; $('preview').innerHTML = ''; }
    renderGrants(); renderList();
  });
}

async function openDir(dir) {
  currentDir = dir;
  await renderList();
}

async function renderList() {
  if (!api || !currentDir) { $('list').innerHTML = ''; $('crumbs').textContent = ''; return; }
  try {
    const res = await api.listDirectory(currentDir);
    $('crumbs').innerHTML = 'Folder: ' + esc(res.path);
    const rows = res.entries.map((e) => `<tr><td>${e.isDirectory ? '📁 ' : ''}${esc(e.name)}</td><td class="muted">${e.isDirectory ? '' : fmtSize(e.size)}</td><td class="actions">${e.isDirectory ? `<button data-dir="${esc(e.path)}">Open</button>` : `<button data-send="${esc(e.path)}">Send to Muse</button> <button data-preview="${esc(e.path)}">Preview</button>`}</td></tr>`).join('');
    $('list').innerHTML = rows || '<tr><td colspan="3" class="muted">Empty folder.</td></tr>';
    const list = $('list');
    list.querySelectorAll('[data-dir]').forEach((b) => b.onclick = () => openDir(b.dataset.dir));
    bindFileButtons(list);
  } catch (e) { setStatus(e.message || String(e), true); }
}

$('pickFiles').onclick = async () => {
  const picked = await api.pickFiles();
  if (picked && picked.length) { setStatus('Shared ' + picked.length + ' file(s) — only those files, not their folder.'); await renderGrants(); }
};
$('pickFolder').onclick = async () => {
  const dir = await api.pickFolder();
  if (dir) { setStatus('Shared folder: ' + dir); await renderGrants(); await openDir(dir); }
};
$('refresh').onclick = async () => { await renderGrants(); await renderList(); };

renderGrants();
