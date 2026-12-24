const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 640,
    backgroundColor: '#000000', title: 'Mapmania', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.js') },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// Updates come from the GitHub releases. Nothing downloads or installs until the player says so.
function setUpUpdates() {
  const tell = (info) => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update', info); };
  // app-update.yml only exists in installers built with the GitHub repo configured.
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) {
    ipcMain.on('update:check', () => tell({ state: 'dev' }));
    return;
  }
  const { autoUpdater } = require('electron-updater');
  let downloading = false;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on('update-available', ({ version }) => tell({ state: 'available', version }));
  autoUpdater.on('update-not-available', () => tell({ state: 'none' }));
  autoUpdater.on('download-progress', ({ percent }) => tell({ state: 'downloading', percent }));
  autoUpdater.on('update-downloaded', () => { downloading = false; tell({ state: 'ready' }); });
  autoUpdater.on('error', (e) => {
    console.error('Update:', e.message);
    tell({ state: downloading ? 'failed' : 'error' });
    downloading = false;
  });
  // Problems arrive through the error event above.
  ipcMain.on('update:check', () => { if (!downloading) autoUpdater.checkForUpdates().catch(() => {}); });
  ipcMain.on('update:download', () => { if (!downloading) { downloading = true; autoUpdater.downloadUpdate().catch(() => {}); } });
  ipcMain.on('update:install', () => autoUpdater.quitAndInstall(true, true));
}

app.setAppUserModelId('com.mapmania.app');
app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  setUpUpdates();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
