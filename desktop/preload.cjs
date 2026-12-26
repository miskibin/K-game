const { contextBridge } = require('electron');
/** The only thing the page learns about the application: where the tables are kept. */
contextBridge.exposeInMainWorld('kaptury', { server: 'https://kaptury.onrender.com/' });
