import test from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { formatDocument } from '../format.js';

function editorWith(text) {
    return {
        state: EditorState.create({ doc: text }),
        dispatch(change) { this.state = this.state.update(change).state; },
        get text() { return this.state.doc.toString(); },
    };
}

test('formatting leaves newer edits intact when the formatter replies late', async t => {
    const editor = editorWith('x=1');
    const reply = Promise.withResolvers();
    t.mock.method(globalThis, 'fetch', () => reply.promise);

    const formatting = formatDocument(editor, 'python', false);
    editor.dispatch({ changes: { from: editor.text.length, insert: '2' } });
    reply.resolve(Response.json({ text: 'x = 1' }));
    await formatting;

    assert.equal(editor.text, 'x=12');
});

test('formatting keeps the cursor on the same line when earlier lines grow', async t => {
    const editor = editorWith('x=1\nprint(x)');
    editor.dispatch({ selection: { anchor: editor.text.indexOf('print') } });
    t.mock.method(globalThis, 'fetch', async () => Response.json({ text: 'x = 1\nprint(x)' }));

    await formatDocument(editor, 'python', false);

    assert.equal(editor.text, 'x = 1\nprint(x)');
    assert.equal(editor.state.selection.main.head, editor.text.indexOf('print'));
});
