/**
 * Preload for the app's own Local Files window (local-files.html) only.
 *
 * This is the only place the Local Files API is exposed. Windows that load
 * muse.ai use preload.js, which has no file access. The main process
 * checks the sender of every Local Files request as well, so a page that
 * somehow got this bridge from another window would still be refused.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('museApp', {
  version: '0.2.1',
  isDesktop: true,
  localFiles: {
    listAllowed: () => ipcRenderer.invoke('muse:local-files:list-allowed'),
    pickFiles: () => ipcRenderer.invoke('muse:local-files:pick-files'),
    pickFolder: () => ipcRenderer.invoke('muse:local-files:pick-folder'),
    revoke: (p) => ipcRenderer.invoke('muse:local-files:revoke', p),
    listDirectory: (dir) => ipcRenderer.invoke('muse:local-files:list', dir),
    readTextFile: (file) => ipcRenderer.invoke('muse:local-files:read', file),
    sendToMuse: (file) => ipcRenderer.invoke('muse:local-files:send', file),
  },
});
