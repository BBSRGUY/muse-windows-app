/**
 * Muse for Windows — unofficial open-source desktop wrapper.
 *
 * Loads https://muse.ai in a native window. Muse itself runs in Meta's
 * cloud (your own Muse VM), so this app does not re-implement Muse,
 * store your credentials, or talk to any private API. It only gives
 * the web app a desktop home: a window, a tray icon, and Alt+Space
 * quick chat, like the official Mac app's Option-Space.
 *
 * v0.2.0 adds Local Files: the user picks files/folders in the Windows
 * picker, and only those can be read — see local-files.js for the
 * security model. Nothing is uploaded on its own; a file reaches Muse
 * only when the user clicks Send to Muse. The remote muse.ai page
 * itself gets no file access.
 *
 * Not affiliated with, endorsed by, or sponsored by Meta.
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, shell, ipcMain, dialog, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const localFiles = require('./local-files');

const MUSE_URL = 'https://muse.ai';
const ALLOWED_HOSTS = new Set(['muse.ai', 'www.muse.ai', 'ai.meta.com', 'www.meta.com', 'meta.com', 'accountscenter.facebook.com', 'www.facebook.com', 'facebook.com']);

let mainWindow = null;
let quickWindow = null;
let localFilesWindow = null;
let tray = null;
let isQuitting = false;

const statePath = () => path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8');
    const s = JSON.parse(raw);
    if (s && typeof s.width === 'number' && typeof s.height === 'number') return s;
  } catch { /* first run — use defaults */ }
  return { width: 1280, height: 860 };
}

function saveWindowState() {
  if (!mainWindow) return;
  try {
    const b = mainWindow.getBounds();
    fs.writeFileSync(statePath(), JSON.stringify({ ...b, isMaximized: mainWindow.isMaximized() }));
  } catch { /* ignore — window state is best-effort */ }
}

function isAllowedUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return ALLOWED_HOSTS.has(host) || host.endsWith('.muse.ai') || host.endsWith('.meta.com');
  } catch {
    return false;
  }
}

function createMainWindow() {
  const saved = loadWindowState();
  mainWindow = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    x: saved.x,
    y: saved.y,
    minWidth: 900,
    minHeight: 600,
    title: 'Muse',
    backgroundColor: '#0f0f0f',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
    },
  });
  if (saved.isMaximized) mainWindow.maximize();

  mainWindow.loadURL(MUSE_URL);

  // Keep Muse navigation in-app; everything else opens in the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!isAllowedUrl(url)) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      saveWindowState();
      mainWindow.hide();
      if (tray) tray.displayBalloon({ title: 'Muse', content: 'Muse is still running in the tray. Right-click the tray icon to quit.' });
    } else {
      saveWindowState();
    }
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

function createQuickWindow() {
  if (quickWindow) return quickWindow;
  quickWindow = new BrowserWindow({
    width: 480,
    height: 640,
    minWidth: 380,
    minHeight: 480,
    title: 'Muse — Quick Chat',
    backgroundColor: '#0f0f0f',
    autoHideMenuBar: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  quickWindow.loadURL(MUSE_URL);
  quickWindow.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
  quickWindow.on('blur', () => { if (quickWindow) quickWindow.hide(); });
  quickWindow.on('closed', () => { quickWindow = null; });
  return quickWindow;
}

function toggleQuickChat() {
  const win = createQuickWindow();
  if (win.isVisible()) {
    win.hide();
  } else {
    win.show();
    win.focus();
  }
}

function showMainWindow() {
  if (!mainWindow) createMainWindow();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createLocalFilesWindow() {
  if (localFilesWindow) {
    localFilesWindow.show();
    localFilesWindow.focus();
    return localFilesWindow;
  }
  localFilesWindow = new BrowserWindow({
    width: 900,
    height: 700,
    minWidth: 700,
    minHeight: 500,
    title: 'Muse — Local Files',
    backgroundColor: '#0f0f0f',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  localFilesWindow.loadFile(path.join(__dirname, 'local-files.html'));
  localFilesWindow.on('closed', () => { localFilesWindow = null; });
  return localFilesWindow;
}

async function pickFilesToShare() {
  const win = mainWindow || localFilesWindow;
  const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
  if (res.canceled) return [];
  const shared = [];
  for (const f of res.filePaths) {
    localFiles.addAllowed(path.dirname(f));
    shared.push(f);
  }
  return shared;
}

async function pickFolderToShare() {
  const win = mainWindow || localFilesWindow;
  const res = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths.length) return null;
  localFiles.addAllowed(res.filePaths[0]);
  return res.filePaths[0];
}

// Send to Muse: copy the file's text to the clipboard and focus the chat.
// The user pastes with Ctrl+V. Nothing is sent over the network by the app.
async function sendFileToMuse(file) {
  const f = localFiles.readTextFile(file);
  const wrapped = `File: ${f.name} (${f.path})\n\`\`\`\n${f.content}\n\`\`\``;
  clipboard.writeText(wrapped);
  showMainWindow();
  return { message: `Copied ${f.name} to the clipboard — paste with Ctrl+V in the Muse chat.` };
}

function registerLocalFilesIpc() {
  ipcMain.handle('muse:local-files:list-allowed', () => localFiles.loadAllowed());
  ipcMain.handle('muse:local-files:pick-files', async () => pickFilesToShare());
  ipcMain.handle('muse:local-files:pick-folder', async () => pickFolderToShare());
  ipcMain.handle('muse:local-files:revoke', (_e, p) => localFiles.removeAllowed(p));
  ipcMain.handle('muse:local-files:list', (_e, dir) => localFiles.listDirectory(dir));
  ipcMain.handle('muse:local-files:read', (_e, file) => localFiles.readTextFile(file));
  ipcMain.handle('muse:local-files:send', async (_e, file) => sendFileToMuse(file));
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Muse');
  const menu = Menu.buildFromTemplate([
    { label: 'Open Muse', click: showMainWindow },
    { label: 'Quick Chat (Alt+Space)', click: toggleQuickChat },
    { label: 'Local Files…', click: createLocalFilesWindow },
    { type: 'separator' },
    { label: 'Open muse.ai in browser', click: () => shell.openExternal(MUSE_URL) },
    { label: 'Run at startup', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) },
    { type: 'separator' },
    { label: 'Quit Muse', click: () => { isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', showMainWindow);
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Quick Chat', accelerator: 'Alt+Space', click: toggleQuickChat },
        { label: 'Local Files…', accelerator: 'CmdOrCtrl+Shift+L', click: createLocalFilesWindow },
        { label: 'Share files with Muse…', click: async () => { await pickFilesToShare(); createLocalFilesWindow(); } },
        { label: 'Share a folder with Muse…', click: async () => { await pickFolderToShare(); createLocalFilesWindow(); } },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => mainWindow && mainWindow.reload() },
        { type: 'separator' },
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => { isQuitting = true; app.quit(); } },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'zoomIn', accelerator: 'CmdOrCtrl+Plus' },
        { role: 'zoomOut', accelerator: 'CmdOrCtrl+-' },
        { role: 'resetZoom', accelerator: 'CmdOrCtrl+0' },
        { type: 'separator' },
        { role: 'toggleDevTools' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'About Muse for Windows', click: () => dialog.showMessageBox({ type: 'info', title: 'Muse for Windows', message: 'Muse for Windows v' + app.getVersion(), detail: 'Unofficial open-source wrapper for muse.ai.\nNot affiliated with, endorsed by, or sponsored by Meta.\n\nMuse runs in Meta\'s cloud — this app just gives it a desktop window, tray icon, quick chat, and user-granted Local Files. Local Files never uploads on its own.' }) },
        { label: 'Report an issue on GitHub', click: () => shell.openExternal('https://github.com/BBSRguy/muse-windows-app/issues') },
        { label: 'Open muse.ai', click: () => shell.openExternal(MUSE_URL) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  // Single instance: a second launch just focuses the existing window.
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  app.on('second-instance', showMainWindow);

  localFiles.init(app);
  registerLocalFilesIpc();
  createMainWindow();
  createTray();
  buildMenu();

  // Alt+Space = Windows equivalent of the Mac app's Option-Space quick chat.
  // If Windows reserves it, the app still works from the tray / File menu.
  const ok = globalShortcut.register('Alt+Space', toggleQuickChat);
  if (!ok) globalShortcut.register('Alt+Shift+M', toggleQuickChat);

  app.on('activate', showMainWindow);
});

app.on('window-all-closed', (e) => { e.preventDefault(); /* keep running in tray */ });
app.on('before-quit', () => { isQuitting = true; saveWindowState(); });
app.on('will-quit', () => globalShortcut.unregisterAll());

ipcMain.on('muse:toggle-quick', toggleQuickChat);
ipcMain.on('muse:show-main', showMainWindow);
