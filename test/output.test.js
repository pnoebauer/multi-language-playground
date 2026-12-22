import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOutput } from '../src/output/useOutput.js';

test('results preserve blank rows, repeated values and compact labels', () => {
    const data = {
        python: { stdout: JSON.stringify({ events: [{ line: 2, text: 'one' }, { line: 2, text: 'two\nthree' }] }) },
        javascript: { stdout: JSON.stringify({ events: [{ line: 4, text: '4' }] }) },
    };
    const { text, groups } = formatOutput('#%% py\nx\n#%% js\ny\n', data);
    assert.equal(text, '\nPY  one · two · three\n\nJS  4\n');
    assert.equal(groups.get(2).count, 2);
    assert.deepEqual(groups.get(2).parts.map(p => [p.value, p.continuation]), [
        ['one', false], ['two', false], ['three', true],
    ]);
});

test('runner errors keep their language and do not displace later rows', () => {
    assert.equal(formatOutput('#%% py\nx', { python: { error: 'timeout' } }).text, 'PY  Error: timeout\n');
});
