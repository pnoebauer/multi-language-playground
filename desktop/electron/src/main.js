import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { join } from 'node:path';
import process from 'node:process';
import { start } from '../../server.js';
import { workspace } from './workspace.js';

const root = app.getAppPath();
process.env.PATH = join(root, '.venv/bin') + ':/usr/bin:/bin';
process.env.PYTHONDONTWRITEBYTECODE = '1';
process.env.PYTHONNOUSERSITE = '1';
process.chdir(app.getPath('home'));

function launch(url) {
    const win = new BrowserWindow({
        width: 1180, height: 780, useContentSize: true, show: false,
        webPreferences: { preload: join(import.meta.dirname, 'preload.cjs'), sandbox: true },
    });
    const web = win.webContents;
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    web.on('will-navigate', event => event.preventDefault());
    web.session.setPermissionRequestHandler((_web, _permission, callback) => callback(false));
    const filename = process.argv.includes('--examples') ? 'examples.json' : 'session.json';
    const tabs = workspace(join(app.getPath('userData'), filename), dialog, win);
    function attempt(action) {
        try { action(); }
        catch (error) { dialog.showErrorBox('Playground', error.message); }
    }
    ipcMain.on('workspace', (event, message) => {
        if (event.senderFrame === web.mainFrame && web.getURL() === url) attempt(() => tabs.message(message));
    });
    win.on('close', event => {
        try { tabs.persist(); }
        catch (error) { event.preventDefault(); dialog.showErrorBox('Cannot save workspace', error.message); }
    });
    const item = (label, accelerator, action) => ({ label, accelerator, click: () => attempt(action) });
    const zoom = step => web.setZoomFactor(step ? Math.min(3, Math.max(.5, web.getZoomFactor() + step)) : 1);
    Menu.setApplicationMenu(Menu.buildFromTemplate([
        { role: 'appMenu' },
        { label: 'File', submenu: [
            item('New Tab', 'Cmd+N', tabs.create), item('Open…', 'Cmd+O', tabs.open),
            item('Open Examples', undefined, tabs.examples), { type: 'separator' },
            item('Save', 'Cmd+S', tabs.save), item('Save As…', 'Cmd+Shift+S', () => tabs.save(undefined, true)),
            item('Close Tab', 'Cmd+W', tabs.close),
        ] },
        { role: 'editMenu' },
        { label: 'View', submenu: [
            item('Zoom In', 'Cmd+=', () => zoom(.1)), item('Zoom Out', 'Cmd+-', () => zoom(-.1)),
            item('Actual Size', 'Cmd+0', () => zoom(0)),
        ] },
        { label: 'Window', submenu: [
            { role: 'minimize' }, { role: 'close' },
            item('Next Tab', 'Cmd+Alt+Right', () => tabs.cycle(1)),
            item('Previous Tab', 'Cmd+Alt+Left', () => tabs.cycle(-1)),
        ] },
    ]));
    web.on('before-input-event', (event, key) => {
        if (key.type !== 'keyDown') return;
        if (key.control && key.code === 'Tab') tabs.cycle(key.shift ? -1 : 1);
        else if (key.meta && key.key === '+') zoom(.1);
        else return;
        event.preventDefault();
    });
    win.once('ready-to-show', () => win.showInactive());
    win.loadURL(url);
}
app.whenReady().then(() => start(launch));
app.on('window-all-closed', () => app.quit());
