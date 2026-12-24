// The only bridge between the page and the desktop app: checking for, downloading and installing updates.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  onUpdate: (show) => { ipcRenderer.on('update', (_, info) => show(info)); },
  check: () => ipcRenderer.send('update:check'),
  download: () => ipcRenderer.send('update:download'),
  install: () => ipcRenderer.send('update:install'),
});
