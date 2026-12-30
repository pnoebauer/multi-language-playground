import test from 'node:test';
import assert from 'node:assert/strict';
import { formatOutput } from './formatOutput.js';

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

const source = 'def greet(name):\n    print(name)\ngreet("Ada")\ngreet("Lin")';
const greetings = { python: { stdout: JSON.stringify({ events: [
    { line: 2, call: 3, text: 'Ada' },
    { line: 2, call: 4, text: 'Lin' },
] }) } };

test('source grouping retains both call targets in execution order', () => {
    const { groups } = formatOutput(source, greetings, 'line');
    assert.deepEqual(groups.get(2).parts.map(part => part.origin), [3, 4]);
});

test('each call group links back to the same print statement', () => {
    const { groups } = formatOutput(source, greetings, 'call');
    assert.deepEqual([...groups.keys()], [3, 4]);
    for (const group of groups.values()) {
        assert.equal(group.parts[0].source, 2);
        assert.equal(group.parts[0].origin, 2);
    }
});
