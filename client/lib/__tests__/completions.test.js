import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorState } from '@codemirror/state';
import { CompletionContext } from '@codemirror/autocomplete';
import { pythonLanguage } from '@codemirror/lang-python';
import { suggest } from '../completions.js';

function complete(doc) {
    const state = EditorState.create({ doc, extensions: [pythonLanguage] });
    return suggest(new CompletionContext(state, doc.length, false));
}

test('strings and comments do not trigger completion requests', async t => {
    const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected request'));
    assert.equal(await complete('# ignore'), null);
    assert.equal(await complete('"unfinished'), null);
    assert.equal(fetch.mock.callCount(), 0);
});

test('member completion replaces only the partial property name', async t => {
    t.mock.method(globalThis, 'fetch', async () => Response.json([{ label: 'upper' }]));
    const doc = 'name.up';
    const result = await complete(doc);
    assert.equal(doc.slice(0, result.from) + result.options[0].label, 'name.upper');
});
