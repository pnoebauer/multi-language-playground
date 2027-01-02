import { cppLanguage } from '@codemirror/lang-cpp';
import { pythonLanguage } from '@codemirror/lang-python';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import test from 'node:test';
import assert from 'node:assert/strict';
import { playgroundLanguage } from '../playgroundLanguage.js';

for (const [marker, language, code] of [
    ['py', pythonLanguage, 'def twice(x): return x * 2'],
    ['cpp', cppLanguage, 'int twice(int x) { return x * 2; }'],
    ['js', javascriptLanguage, 'const twice = x => x * 2;'],
]) {
    test(marker + ' uses the native syntax tree after a language switch', () => {
        const other = marker === 'py' ? 'js' : 'py';
        const prefix = '#%% ' + other + '\n1+2\n';
        const section = '#%% ' + marker + '\n' + code;
        const native = marker !== 'py' ? section.replace('#%', '//') : section;
        const mixed = playgroundLanguage.parser.parse(prefix + section).topNode.lastChild;
        assert.equal(mixed.from, prefix.length);
        assert.equal(mixed.toString(), language.parser.parse(native).toString());
    });
}
