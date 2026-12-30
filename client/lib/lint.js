import { EditorState, Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { language } from '@codemirror/language';
import { diagnosticCount, linter, openLintPanel, setDiagnostics } from '@codemirror/lint';

function checkDocument(view) {
    const { state } = view;
    const text = state.doc.toString();
    const diagnostics = [];
    const tree = state.facet(language).parser.parse(text);
    tree.iterate({
        enter({ type, from, to }) {
            if (!type.isError) return;
            const line = state.doc.lineAt(from);
            const token = text.slice(from, to);
            const message = token ? 'Unexpected ' + token : 'Incomplete syntax';
            diagnostics.push({ from, to, severity: 'error', message: `Line ${line.number} — ${message}` });
        },
    });
    for (const match of text.matchAll(/[ \t]+$/gm)) {
        const from = match.index;
        diagnostics.push({
            from, to: from + match[0].length, severity: 'warning',
            message: `Line ${state.doc.lineAt(from).number} — Trailing whitespace`,
        });
    }
    view.dispatch(setDiagnostics(state, diagnostics));
    return openLintPanel(view);
}

export const lintCommands = [
    linter(null),
    Prec.highest(keymap.of([{ key: 'Mod-Alt-f', run: checkDocument }])),
    EditorState.transactionExtender.of(transaction => {
        if (transaction.docChanged && diagnosticCount(transaction.startState)) {
            return setDiagnostics(transaction.startState, []);
        }
        return null;
    }),
];
