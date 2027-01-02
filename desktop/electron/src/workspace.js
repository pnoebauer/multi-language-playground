import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { readFileSync, writeFileSync, renameSync, existsSync, rmSync } from 'node:fs';

function write(path, text) {
    const temp = join(dirname(path), '.' + randomUUID());
    try {
        writeFileSync(temp, text, { flag: 'wx', mode: 0o600 });
        renameSync(temp, path);
    } finally {
        rmSync(temp, { force: true });
    }
}

function file(path, saved) {
    return { path, saved, name: basename(path), language: /\.[cm]?js$/i.test(path) ? 'javascript' : 'python' };
}

export function workspace(session, dialog, window) {
    const state = existsSync(session) ? JSON.parse(readFileSync(session, 'utf8')) : { tabs: [], active: 0 };
    const { tabs } = state;
    if (existsSync(session) && !tabs[state.active]) throw Error('Invalid workspace');
    let example, timer;
    const current = () => tabs[state.active];
    function persist() {
        clearTimeout(timer);
        if (tabs.length) write(session, JSON.stringify(state));
    }
    function update() {
        window.setDocumentEdited(current().text !== current().saved);
        clearTimeout(timer);
        timer = setTimeout(persist, 300);
    }
    function select(index) {
        state.active = index;
        window.setTitle(current().name + ' — Multi-language Playground');
        window.webContents.send('tabs', {
            active: index,
            tabs: tabs.map(({ text, saved, ...tab }, i) =>
                i === index ? tabs[i] : { ...tab, dirty: text !== saved }),
        });
        update();
    }
    function create(text = '') {
        let n = 1;
        while (tabs.some(tab => tab.name === 'Untitled ' + n + '.playground')) n++;
        const name = text ? 'Examples.playground' : 'Untitled ' + n + '.playground';
        tabs.push({ id: randomUUID(), name, text, saved: '', language: 'python', cursor: 0, position: 'line' });
        select(tabs.length - 1);
    }
    function open() {
        const paths = dialog.showOpenDialogSync(window, {
            properties: ['openFile', 'multiSelections'], buttonLabel: 'Open and Run',
            message: 'Only open trusted files. Code runs automatically with your account permissions.',
        });
        for (const path of paths ?? []) {
            const index = tabs.findIndex(tab => tab.path === path);
            if (index !== -1) select(index);
            else {
                const text = new TextDecoder('utf8', { fatal: true }).decode(readFileSync(path));
                tabs.push({ id: randomUUID(), text, ...file(path, text), cursor: 0, position: 'line' });
                select(tabs.length - 1);
            }
        }
    }
    const ask = (message, buttons) => dialog.showMessageBoxSync(window, {
        message, buttons, cancelId: buttons.indexOf('Cancel'),
    });
    function save(tab = current(), asNew = false) {
        let path = tab.path;
        if (!path || asNew) {
            const mixed = !path && tab.text.includes('# [JavaScript]');
            path = dialog.showSaveDialogSync(window, { defaultPath: mixed ? 'Mixed.playground' : tab.name });
        }
        if (!path) return false;
        if (tabs.some(other => other !== tab && other.path === path)) throw Error('This file is already open in another tab.');
        if (path === tab.path && (!existsSync(path) || readFileSync(path, 'utf8') !== tab.saved) &&
            !ask('The file changed on disk. Replace it with your edits?', ['Cancel', 'Replace'])) return false;
        write(path, tab.text);
        Object.assign(tab, file(path, tab.text));
        select(state.active);
        return true;
    }
    function close(index = state.active) {
        const tab = tabs[index];
        if (tab.text !== tab.saved) {
            const choice = ask('Save changes to ' + tab.name + '?', ['Save', 'Cancel', 'Discard']);
            if (choice === 1 || (choice === 0 && !save(tab))) return;
        }
        tabs.splice(index, 1);
        if (!tabs.length) return create();
        select(Math.min(state.active - Number(index < state.active), tabs.length - 1));
    }
    function message(data) {
        if (data.action === 'ready') {
            example = data.example;
            return tabs.length ? select(state.active) : create(session.endsWith('/examples.json') ? example : '');
        }
        if (data.action === 'new') return create();
        const index = tabs.findIndex(tab => tab.id === data.id);
        if (index < 0) return;
        const tab = tabs[index];
        switch (data.action) {
            case 'close': return close(index);
            case 'select': return select(index);
            case 'navigate':
                tab.cursor = data.cursor;
                delete tab.scrollTop;
                return select(index);
            case 'edit': tab.text = data.text; tab.position = data.position; break;
            case 'resize': tab.split = data.width; break;
            case 'scroll': tab.scrollTop = data.top; break;
            case 'cursor': tab.cursor = data.cursor; break;
            default: return;
        }
        update();
    }
    function cycle(step) {
        select((state.active + step + tabs.length) % tabs.length);
    }
    return { create, open, save, close, cycle, message, persist, examples: () => create(example) };
}
