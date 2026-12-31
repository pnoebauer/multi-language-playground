import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import process from 'node:process';
import { createInterface } from 'node:readline';

test('only the private desktop URL accepts requests from the app', async t => {
    const host = spawn(process.execPath, ['desktop/server.js']);
    t.after(() => host.stdin.end());
    const lines = createInterface({ input: host.stdout });
    const [address] = await once(lines, 'line', { signal: AbortSignal.timeout(5000) });
    const app = new URL(address);

    async function run(base) {
        return fetch(new URL('run', base), {
            method: 'POST',
            headers: { Origin: app.origin, 'Content-Type': 'application/json' },
            body: JSON.stringify({ source: '' }),
        });
    }

    assert.equal((await run(app.origin)).status, 404);
    assert.equal((await run(app)).status, 200);
});
