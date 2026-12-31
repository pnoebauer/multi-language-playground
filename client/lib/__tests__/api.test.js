import assert from 'node:assert/strict';
import test from 'node:test';
import { postJson, runCode } from '../api.js';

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

test('a failed language leaves the other language’s output available', async t => {
    const events = [{ line: 4, call: 6, text: 'Hello' }];
    t.mock.method(globalThis, 'fetch', async () => Response.json({
        python: { error: 'timeout' },
        javascript: { stdout: JSON.stringify({ events }) },
    }));

    const result = await runCode({ source: 'greet()' });
    assert.equal(result.python.error, 'timeout');
    assert.deepEqual(result.javascript.events, events);
});

for (const [broken, working] of [['python', 'javascript'], ['javascript', 'python']]) {
    test(`invalid ${broken} output cannot discard valid ${working} events`, async t => {
        const events = [{ line: 4, text: '42' }];
        t.mock.method(globalThis, 'fetch', async () => Response.json({
            [broken]: { stdout: 'bad json' },
            [working]: { stdout: JSON.stringify({ events }) },
        }));

        const results = await runCode({ source: '6 * 7' });
        assert.match(results[broken].error, /invalid results/);
        assert.deepEqual(results[working].events, events);
    });
}
