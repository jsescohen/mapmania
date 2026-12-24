// Stands in for src/preload.js in the update test: records what the page asks for and lets the test answer.
const { contextBridge } = require('electron');
let show; const asked = [];
contextBridge.exposeInMainWorld('desktop', { onUpdate: (f) => { show = f; }, check: () => asked.push('check'), download: () => asked.push('download'), install: () => asked.push('install') });
contextBridge.exposeInMainWorld('fake', { send: (info) => show(info), asked: () => asked.splice(0).join(',') });
