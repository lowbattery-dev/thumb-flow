const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('thumbflow', {
  onMessage: (cb) => ipcRenderer.on('kf', (_e, msg) => cb(msg)),
  sendAudio: (arrayBuffer) => ipcRenderer.send('audio-captured', new Uint8Array(arrayBuffer)),
  audioError: (message) => ipcRenderer.send('audio-error', message),
  trayInfo: () => ipcRenderer.invoke('tray-info'),
  trayReady: (height) => ipcRenderer.send('tray-ready', height),
  trayAction: (name) => ipcRenderer.send('tray-action', name),
  pong: () => ipcRenderer.send('overlay-pong'),
  toggleRecord: () => ipcRenderer.send('toggle-record'),
  micAdded: (labels) => ipcRenderer.send('mic-added', labels),
  setMouseIgnore: (ignore) => ipcRenderer.send('set-mouse-ignore', ignore),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (patch) => ipcRenderer.invoke('save-settings', patch),
  getHistory: () => ipcRenderer.invoke('get-history'),
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  getUsage: () => ipcRenderer.invoke('get-usage'),
  sharingStatus: () => ipcRenderer.invoke('sharing-status'),
  sharingChoose: (yes) => ipcRenderer.invoke('sharing-choose', yes),
  signUp: (person) => ipcRenderer.invoke('sign-up', person),
  removeSignUp: () => ipcRenderer.invoke('sign-up-remove'),
  localStatus: () => ipcRenderer.invoke('local-status'),
  testKey: (key) => ipcRenderer.invoke('test-key', key),
  installLocal: () => ipcRenderer.invoke('install-local'),
  onLocalProgress: (cb) => ipcRenderer.on('local-progress', (_e, msg) => cb(msg)),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url)
});
