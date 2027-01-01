const { contextBridge, ipcRenderer } = require('electron');
ipcRenderer.on('engine-port', (e) => window.postMessage('engine-port', location.origin === 'null' ? '*' : location.origin, e.ports));
const EVENTS = ['engine-exit', 'screens', 'full', 'do', 'seen'];
contextBridge.exposeInMainWorld('host', {
  call: (name, arg) => ipcRenderer.invoke(name, arg),
  on: (name, fn) => { if (EVENTS.includes(name)) ipcRenderer.on(name, (_, data) => fn(data)); },
});
