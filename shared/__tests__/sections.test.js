import test from 'node:test';
import assert from 'node:assert/strict';
import { splitMixedSource } from '../sections.js';

test('mixed markers preserve blank lines, aliases and CRLF offsets', () => {
    const source = 'ignored\r\n #%% PY\r\n\r\n1*2\r\n# %% js\r\n3+4';
    assert.deepEqual(splitMixedSource(source), {
        python: [{ start: 3, lines: ['', '1*2'] }],
        cpp: [],
        javascript: [{ start: 6, lines: ['3+4'] }],
    });
});

test('C++ headers preserve includes and return to JavaScript at the next marker', () => {
    const sections = splitMixedSource('# [C++]\n#include <vector>\n# [JavaScript]\n6*7\n#%% cpp\n1+2;');
    assert.deepEqual(sections.cpp, [{ start: 2, lines: ['#include <vector>'] }, { start: 6, lines: ['1+2;'] }]);
    assert.deepEqual(sections.javascript, [{ start: 4, lines: ['6*7'] }]);
});
