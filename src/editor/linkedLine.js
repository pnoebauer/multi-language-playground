import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';

const setLine = StateEffect.define();
const mark = Decoration.line({ class: 'linked-line' });

export const linkedLine = StateField.define({
    create: () => ({ line: 0, part: 0 }),
    update(line, transaction) {
        return transaction.effects.find(effect => effect.is(setLine))?.value ?? line;
    },
    provide: field => EditorView.decorations.compute([field, 'doc'], state => {
        const { line, part } = state.field(field);
        if (part || !line || line > state.doc.lines) return Decoration.none;
        return Decoration.set([mark.range(state.doc.line(line).from)]);
    }),
});

export function linkSelection(source, output, clicked) {
    if (!source || !output) return;
    const active = output.hasFocus ? output : source.hasFocus ? source : null;
    const row = active && active.state.doc.lineAt(active.state.selection.main.head).number;
    const line = row && row <= output.state.doc.lines && output.state.doc.line(row).length ? row : 0;
    for (const view of [source, output]) {
        const next = view === output && clicked ? clicked : { line: clicked ? row : line, part: 0 };
        const current = view.state.field(linkedLine);
        if (current.line !== next.line || current.part !== next.part) {
            view.dispatch({ effects: setLine.of(next) });
        }
    }
}
