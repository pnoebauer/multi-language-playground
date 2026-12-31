import assert from 'node:assert/strict';
import test from 'node:test';
import { createNavigation } from '../navigation.js';
import { EditorState } from '@codemirror/state';

test('back skips a closed file and forward returns to the last active cursor', () => {
    const { enterTab, navigate } = createNavigation();
    const tabs = [{ id: 'first' }, { id: 'last' }];
    const messages = [];
    const native = { postMessage: message => messages.push(message) };
    enterTab('first', 7);
    enterTab('closed', 1);
    enterTab('last', 2);
    navigate(true, tabs, null, native);
    assert.deepEqual(messages.pop(), { action: 'navigate', id: 'first', cursor: 7 });
    navigate(false, tabs, null, native);
    assert.deepEqual(messages.pop(), { action: 'navigate', id: 'last', cursor: 2 });
});

test('back tracks the original text after inserting a line above it', () => {
    const { enterTab, navigate, trackCursor } = createNavigation();
    const doc = 'a\nb\nc';
    let state = EditorState.create({ doc, selection: { anchor: 2 } });
    enterTab('edit', 2);
    for (const spec of [{ selection: { anchor: 4 } }, { changes: { from: 0, insert: 'new\n' } }]) {
        const update = state.update(spec);
        trackCursor('edit', update);
        state = update.state;
    }
    const view = { dispatch(spec) { state = state.update(spec).state; }, focus() {} };
    navigate(true, [{ id: 'edit' }], view);
    assert.equal(state.doc.lineAt(state.selection.main.head).text, 'b');
});

test('back cannot visit a tab from a different workspace', () => {
    const first = createNavigation();
    first.enterTab('a', 1);
    first.enterTab('b', 2);
    const second = createNavigation();
    second.enterTab('b', 2);
    const messages = [];
    second.navigate(true, [{ id: 'a' }, { id: 'b' }], null, { postMessage: message => messages.push(message) });
    assert.deepEqual(messages, []);
});
