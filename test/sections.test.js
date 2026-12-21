import { pythonLanguage } from '@codemirror/lang-python';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitMixedSource } from '../src/sections.js';
import { playgroundLanguage } from '../src/editor/playgroundLanguage.js';

test('mixed markers preserve blank lines, aliases and CRLF offsets', () => {
    const source = 'ignored\r\n #%% PY\r\n\r\n1*2\r\n# %% js\r\n3+4';
    assert.deepEqual(splitMixedSource(source), {
        python: [{ start: 3, lines: ['', '1*2'] }],
        javascript: [{ start: 6, lines: ['3+4'] }],
    });
});

for (const [marker, language, code] of [
    ['py', pythonLanguage, 'def twice(x): return x * 2'],
    ['js', javascriptLanguage, 'const twice = x => x * 2;'],
]) {
    test(marker + ' uses the native syntax tree after a language switch', () => {
        const other = marker === 'py' ? 'js' : 'py';
        const prefix = '#%% ' + other + '\n1+2\n';
        const section = '#%% ' + marker + '\n' + code;
        const native = marker === 'js' ? section.replace('#%', '//') : section;
        const mixed = playgroundLanguage.parser.parse(prefix + section).topNode.lastChild;
        assert.equal(mixed.from, prefix.length);
        assert.equal(mixed.toString(), language.parser.parse(native).toString());
    });
}
