import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOutput } from '../src/output/useOutput.js';

test('results preserve blank rows, repeated values and compact labels', () => {
    const data = {
        python: { stdout: JSON.stringify({ outputs: { 2: ['one', 'two\nthree'] } }) },
        javascript: { stdout: JSON.stringify({ outputs: { 4: ['4'] } }) },
    };
    assert.equal(formatOutput('#%% py\nx\n#%% js\ny\n', data), '\nPY  one · two ↵ three\n\nJS  4\n');
});

test('runner errors keep their language and do not displace later rows', () => {
    assert.equal(formatOutput('#%% py\nx', { python: { error: 'timeout' } }), 'PY  Error: timeout\n');
});
