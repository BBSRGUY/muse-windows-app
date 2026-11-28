/**
 * Preload — the only bridge between web pages / local windows and the
 * desktop shell. No Node APIs are exposed to muse.ai; only safe actions.
 * Local Files are exposed only to the app's own local-files.html window,
 * never to muse.ai — the remote page gets no file access at all.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('museApp', {
  version: '0.2.0',
  isDesktop: true,
  toggleQuickChat: () => ipcRenderer.send('muse:toggle-quick'),
  showMain: () => ipcRenderer.send('muse:show-main'),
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
