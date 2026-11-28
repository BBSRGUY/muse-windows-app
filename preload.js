/**
 * Preload — the only bridge between the web page and the desktop shell.
 * No Node APIs are exposed to muse.ai; only two safe actions.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('museApp', {
  version: '0.1.0',
  isDesktop: true,
  toggleQuickChat: () => ipcRenderer.send('muse:toggle-quick'),
  showMain: () => ipcRenderer.send('muse:show-main'),
});
