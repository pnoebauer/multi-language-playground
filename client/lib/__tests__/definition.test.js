import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { definition } from '../definition.js';
import { playgroundLanguage } from '../playgroundLanguage.js';

function findDefinitionLine(source, call) {
    const state = EditorState.create({ doc: source, extensions: [playgroundLanguage] });
    const target = definition(state, source.lastIndexOf(call));
    return target && state.doc.lineAt(target.from).text;
}

test('a call uses the latest earlier definition in its own language', () => {
    const source = `# [Python]
def greet(): return "old"
def greet(): return "latest"
# [JavaScript]
function greet() {}
# [Python]
greet()`;

    assert.equal(findDefinitionLine(source, 'greet()'), 'def greet(): return "latest"');
});

test('a function declared after the call is not a jump target', () => {
    const source = `# [JavaScript]
double(4);
function double(n) { return n * 2; }`;

    assert.equal(findDefinitionLine(source, 'double(4)'), undefined);
});
