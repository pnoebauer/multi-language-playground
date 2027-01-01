const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('playground', {
    postMessage: data => ipcRenderer.send('workspace', data),
    onTabs: render => { ipcRenderer.on('tabs', (_, data) => render(data)); },
});
