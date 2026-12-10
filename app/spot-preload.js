// The bridge for SI's popup on the desktop, and the invisible window behind it. The conversation lives in the app's
// window; this only asks, shows, and saves pasted images.
const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, cb) => ipcRenderer.on(ch, (_e, ...a) => cb(...a));
contextBridge.exposeInMainWorld('spot', {
  ask: (q, files) => ipcRenderer.send('spot:ask', q, files || []),
  act: (a, v) => ipcRenderer.send('spot:act', a, v),
  pull: () => ipcRenderer.send('spot:pull'),
  close: () => ipcRenderer.send('spot:close'),
  full: () => ipcRenderer.send('spot:full'),
  size: h => ipcRenderer.send('spot:size', h),
  paste: (bytes, type) => ipcRenderer.invoke('paste:save', bytes, type),
  onThread: cb => on('s:thread', cb),
  onOpen: cb => on('s:open', cb),
  onClose: cb => on('s:close', cb),
  onLook: cb => on('s:look', cb),
});
