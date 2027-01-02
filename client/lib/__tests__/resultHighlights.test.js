import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { preserveOutputLines, resultHighlights } from '../resultHighlights.js';

for (const [label, literal] of [['PY', 'True'], ['JS', 'true'], ['C++', 'true']]) {
    test(label + ' distinguishes strings from unquoted literals', () => {
        const doc = label + '  ["42", 42, ' + literal + ']';
        const groups = new Map([[1, { language: label, prefix: label + '  ', parts: [{ error: false }] }]]);
        const state = EditorState.create({ doc, extensions: [resultHighlights(groups)] });
        const spans = {};
        state.facet(EditorView.decorations)[0].between(0, doc.length, (from, to, mark) => {
            spans[doc.slice(from, to)] = mark.spec.class;
        });
        assert.equal(spans['"42"'], 'result-string');
        assert.equal(spans['42'], 'result-literal');
        assert.equal(spans[literal], 'result-literal');
    });
}

test('a changed first result keeps a selection on the unchanged second result', () => {
    const doc = '1\nselected\nremoved';
    const state = EditorState.create({ doc, selection: { anchor: 2, head: 10 }, extensions: [preserveOutputLines] });
    const next = state.update({ changes: { from: 0, to: doc.length, insert: 'longer\nselected' } }).state;
    assert.equal(next.sliceDoc(next.selection.main.from, next.selection.main.to), 'selected');
    assert.equal(next.doc.lines, 2);
});
