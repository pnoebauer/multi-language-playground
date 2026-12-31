import assert from 'node:assert/strict';
import test from 'node:test';
import { javascript } from '../javascript.js';

test('a comma inside a nested call does not advance the outer argument hint', () => {
    const code = `function send(name, amount, currency) {}
send("Ada", Math.max(1, 2),`;
    const [hint] = javascript(code, true);

    assert.equal(hint.params[hint.active], 'currency');
});

test('a user-defined Date class takes precedence over the built-in constructor', () => {
    const code = 'class Date { constructor(birthday) {} }\nnew Date(';
    const [hint] = javascript(code, true);

    assert.deepEqual(hint.params, ['birthday']);
});
