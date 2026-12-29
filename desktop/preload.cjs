const { contextBridge, ipcRenderer } = require('electron');
const api = { server: 'https://kaptury.onrender.com/' };
if (process.platform === 'win32') {
  api.confineCursor = (on) => ipcRenderer.send('game:confine-cursor', on === true);
}
contextBridge.exposeInMainWorld('kaptury', api);
