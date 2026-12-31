import assert from 'node:assert/strict';
import test from 'node:test';
import { runPythonTool } from '../python.js';

async function suggest(source, signature = false) {
    const input = JSON.stringify({ source, signature });
    const response = await runPythonTool(['server/intelligence/python.py'], input);
    return JSON.parse(response);
}

test('Python completion shows parameters and the definition line of a local function', async () => {
    const options = await suggest('def greet(name): pass\ngree');
    const greet = options.find(item => item.label === 'greet');

    assert.equal(greet.type, 'function');
    assert.equal(greet.detail, '(name) · line 1');
});

test('Python argument hints omit the bound instance parameter', async () => {
    const code = `class Cart:
    def add(self, product, count): pass
Cart().add("tea",`;
    const [hint] = await suggest(code, true);

    assert.deepEqual(hint.params, ['product', 'count']);
    assert.equal(hint.params[hint.active], 'count');
});
