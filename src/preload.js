const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('game', {
  save: {
    list: () => ipcRenderer.invoke('save:list'),
    get: (slot) => ipcRenderer.invoke('save:get', slot),
    create: (slot, mode, players) =>
      ipcRenderer.invoke('save:create', { slot, mode, players }),
    update: (slot, patch) =>
      ipcRenderer.invoke('save:update', { slot, patch }),
    remove: (slot) => ipcRenderer.invoke('save:delete', slot)
  },
  app: {
    exit: () => ipcRenderer.invoke('app:exit')
  }
});
