/**
 * Muse for Windows — unofficial open-source desktop wrapper.
 *
 * Loads https://muse.ai in a native window. Muse itself runs in Meta's
 * cloud (your own Muse VM), so this app does not re-implement Muse,
 * store your credentials, or talk to any private API. It only gives
 * the web app a desktop home: a window, a tray icon, and Alt+Space
 * quick chat, like the official Mac app's Option-Space.
 *
 * Not affiliated with, endorsed by, or sponsored by Meta.
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, globalShortcut, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const MUSE_URL = 'https://muse.ai';
const ALLOWED_HOSTS = new Set(['muse.ai', 'www.muse.ai', 'ai.meta.com', 'www.meta.com', 'meta.com', 'accountscenter.facebook.com', 'www.facebook.com', 'facebook.com']);

let mainWindow = null;
let quickWindow = null;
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

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('Muse');
  const menu = Menu.buildFromTemplate([
    { label: 'Open Muse', click: showMainWindow },
    { label: 'Quick Chat (Alt+Space)', click: toggleQuickChat },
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
        { label: 'About Muse for Windows', click: () => dialog.showMessageBox({ type: 'info', title: 'Muse for Windows', message: 'Muse for Windows v' + app.getVersion(), detail: 'Unofficial open-source wrapper for muse.ai.\nNot affiliated with, endorsed by, or sponsored by Meta.\n\nMuse runs in Meta\'s cloud — this app just gives it a desktop window, tray icon and quick chat.' }) },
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
