'use strict';
// Test only: a window that is not a plugin host, with direct access to the plugin channel.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('raw', (...args) => ipcRenderer.invoke('plugin', ...args).catch(error => ({ thrown: String(error.message) })));
