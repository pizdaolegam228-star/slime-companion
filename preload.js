const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('host', {
  on: (name, fn) => ipcRenderer.on(name, (e, d) => fn(d)),
  hit: v => ipcRenderer.send('hit', v)
});
