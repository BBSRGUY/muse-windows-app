/**
 * Preload for the windows that load muse.ai (main window and Quick Chat).
 *
 * These windows show a remote web page, so this bridge exposes only
 * harmless window actions. It has no file access of any kind: Local Files
 * lives in preload-local-files.js, which only the app's own local
 * Local Files window loads. The main process also refuses Local Files
 * requests from any other window (see main.js, handleLocalFiles).
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('museApp', {
  version: '0.2.1',
  isDesktop: true,
  toggleQuickChat: () => ipcRenderer.send('muse:toggle-quick'),
  showMain: () => ipcRenderer.send('muse:show-main'),
});
