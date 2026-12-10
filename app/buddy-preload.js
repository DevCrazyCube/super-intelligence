// The bridge for SI's desktop window: where the cursor is, presses and releases (a drag or a click), and its menu.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddy', {
  onFrame: cb => ipcRenderer.on('b:frame', (_e, d) => cb(d)),
  onVis: cb => ipcRenderer.on('b:vis', (_e, v) => cb(v)),
  down: () => ipcRenderer.send('b:down'),
  up: () => ipcRenderer.send('b:up'),
  menu: () => ipcRenderer.send('b:menu'),
});
