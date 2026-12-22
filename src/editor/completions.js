import { javascriptLanguage } from '@codemirror/lang-javascript';
import { syntaxTree } from '@codemirror/language';
import { ifNotIn } from '@codemirror/autocomplete';
import { StateEffect, StateField } from '@codemirror/state';
import { EditorView, showTooltip } from '@codemirror/view';

async function assist(state, pos, signature, signal) {
    try {
        const response = await fetch('./run/assist', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source: state.sliceDoc(0, pos), signature,
                language: javascriptLanguage.isActiveAt(state, 0) ? 'javascript' : 'python',
            }),
            signal,
        });
        return response.ok ? await response.json() : [];
    } catch {
        return [];
    }
}

export const suggest = ifNotIn(['String', 'FormatString', 'Comment', 'LineComment', 'BlockComment'], async context => {
    const { state, pos } = context;
    const word = context.matchBefore(/[\w$]+/);
    const from = word?.from ?? pos;
    if (!word && !context.explicit && state.sliceDoc(pos - 1, pos) !== '.') return null;
    const controller = new AbortController();
    context.addEventListener('abort', () => controller.abort(), { onDocChange: true });
    const options = await assist(state, pos, false, controller.signal);
    return { from, options, validFor: /^[\w$]*$/ };
});

const setHint = StateEffect.define();
const hint = StateField.define({
    create: () => null,
    update(value, transaction) {
        if (transaction.docChanged || transaction.selection) return null;
        return transaction.effects.find(effect => effect.is(setHint))?.value ?? value;
    },
    provide: field => showTooltip.from(field),
});

function render({ prefix, params, suffix, active }) {
    const dom = document.createElement('div');
    dom.className = 'signature-help';
    dom.append(prefix);
    params.forEach((param, index) => {
        if (index) dom.append(', ');
        const part = document.createElement(index === active ? 'strong' : 'span');
        part.textContent = param;
        dom.append(part);
    });
    dom.append(suffix);
    return { dom };
}

export const signatureHelp = [
    hint,
    EditorView.updateListener.of(({ view, state, docChanged, selectionSet }) => {
        if (!docChanged && !selectionSet) return;
        const pos = state.selection.main.head;
        let node = syntaxTree(state).resolveInner(pos, -1);
        if (node.name === ')') node = node.parent?.parent;
        while (node && node.name !== 'ArgList') node = node.parent;
        if (!node) return;
        setTimeout(async () => {
            const current = () => view.state.doc === state.doc && view.state.selection.eq(state.selection);
            if (!current()) return;
            const items = await assist(state, pos, true);
            if (items.length && current()) {
                view.dispatch({ effects: setHint.of({ pos, above: true, create: () => render(items[0]) }) });
            }
        }, 150);
    }),
];
