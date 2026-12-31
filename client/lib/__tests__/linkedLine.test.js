import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { linkedLine, linkSelection } from '../linkedLine.js';

function pane(doc, hasFocus = false) {
    return {
        hasFocus, state: EditorState.create({ doc, extensions: [linkedLine] }),
        dispatch(spec) { this.state = this.state.update(spec).state; },
    };
}

test('a clicked iteration stays selected while its producer is highlighted separately', () => {
    const code = pane('print(i)\nrun()', true);
    const output = pane('\nresults');
    linkSelection(code, output, { line: 2, part: 4 });
    assert.deepEqual(code.state.field(linkedLine), { line: 1, part: 0 });
    assert.deepEqual(output.state.field(linkedLine), { line: 2, part: 4 });
});

test('moving to a blank result clears the highlight in both panes', () => {
    const code = pane('42\nx=0', true);
    const output = pane('42\n');
    linkSelection(code, output);
    assert.equal(output.state.field(linkedLine).line, 1);
    code.dispatch({ selection: { anchor: 3 } });
    linkSelection(code, output);
    for (const view of [code, output]) assert.equal(view.state.field(linkedLine).line, 0);
});
