import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';

const home = mkdtempSync(join(tmpdir(), 'playground-tauri-'));
const data = join(home, 'Library/Application Support/local.pnoebauer.playground.tauri');
const session = join(data, 'session.json');
const result = join(home, 'result');

async function launchUntil(file, ...args) {
    const app = spawn('dist-mac/Playground Tauri.app/Contents/MacOS/playground-tauri', args, {
        env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home },
        stdio: 'inherit',
        detached: true,
    });
    const exit = once(app, 'exit');
    try {
        for (let i = 0; i < 150 && !existsSync(file); i++) {
            assert.equal(app.exitCode, null, 'App exited during startup');
            await wait(100);
        }
        assert.ok(existsSync(file), 'Missing ' + file);
    } finally {
        if (app.pid && app.exitCode === null) process.kill(-app.pid);
        await exit;
    }
}

try {
    await launchUntil(session);
    const state = JSON.parse(readFileSync(session));
    assert.equal(state.tabs[0].text, '');
    state.tabs[0].text = 'from pathlib import Path\nPath(' + JSON.stringify(result) + ').write_text(str(6 * 7))';
    writeFileSync(session, JSON.stringify(state));
    await launchUntil(result);
    assert.equal(readFileSync(result, 'utf8'), '42');
    const total = join(home, 'total');
    const example = readFileSync('examples/running-total.playground', 'utf8');
    state.tabs[0].text = example.replace('# [C++]', '# [C++]\n#include <fstream>')
        + 'std::ofstream saved(' + JSON.stringify(total) + ');\nsaved << total.add(0);';
    writeFileSync(session, JSON.stringify(state));
    await launchUntil(total);
    assert.equal(readFileSync(total, 'utf8'), '7');
    console.log('PASS compiled running total from a mixed draft');
    const examples = join(data, 'examples.json');
    await launchUntil(examples, '--examples');
    assert.match(JSON.parse(readFileSync(examples)).tabs[0].text, /JavaScript/);
    assert.equal(JSON.parse(readFileSync(session)).tabs[0].text, state.tabs[0].text);
    console.log('PASS blank startup, restored Python draft and separate examples');
} finally {
    rmSync(home, { recursive: true, force: true });
}
