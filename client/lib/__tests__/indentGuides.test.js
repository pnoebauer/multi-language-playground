import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { indentGuides } from '../indentGuides.js';

function guides(doc) {
    const state = EditorState.create({ doc, extensions: [indentGuides] });
    const lines = new Map();
    state.facet(EditorView.decorations)[0].between(0, doc.length, (from, _, mark) => {
        lines.set(state.doc.lineAt(from).number, mark.spec.attributes.style);
    });
    return lines;
}

test('a blank line retains only indentation shared by both neighbours', () => {
    const marks = guides('def f():\n    if x:\n        work()\n\n    done()\n\nf()');
    assert.equal(marks.get(4), marks.get(5));
    assert.notEqual(marks.get(4), marks.get(3));
    assert.deepEqual([...marks.keys()], [2, 3, 4, 5]);
});

test('tabs and equivalent spaces draw guides at the same columns', () => {
    const doc = 'outer\n\tinner\n\t\tvalue';
    assert.deepEqual(guides(doc), guides(doc.replaceAll('\t', '    ')));
});
