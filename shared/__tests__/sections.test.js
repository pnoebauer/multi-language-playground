import test from 'node:test';
import assert from 'node:assert/strict';
import { splitMixedSource } from '../sections.js';

test('mixed markers preserve blank lines, aliases and CRLF offsets', () => {
    const source = 'ignored\r\n #%% PY\r\n\r\n1*2\r\n# %% js\r\n3+4';
    assert.deepEqual(splitMixedSource(source), {
        python: [{ start: 3, lines: ['', '1*2'] }],
        javascript: [{ start: 6, lines: ['3+4'] }],
    });
});
