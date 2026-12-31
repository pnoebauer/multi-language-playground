import assert from 'node:assert/strict';
import test from 'node:test';
import { postJson } from '../api.js';

test('a failed request surfaces the server explanation', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'Invalid section' }, { status: 422 }));
    await assert.rejects(postJson('./run', {}), { message: 'Invalid section' });
});

test('cancelling an edit reaches its in-flight request', async t => {
    const controller = new AbortController();
    t.mock.method(globalThis, 'fetch', (_, { signal }) => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
    }));
    const request = postJson('./run', {}, controller.signal);
    controller.abort();
    await assert.rejects(request, { name: 'AbortError' });
});
