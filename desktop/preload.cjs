const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('albumDesktop', {
  restore: () => ipcRenderer.invoke('album:restore'),
  chooseFolder: () => ipcRenderer.invoke('album:choose-folder'),
  refresh: (includeSubfolders) => ipcRenderer.invoke('album:refresh', includeSubfolders),
});
