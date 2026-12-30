import { EditorView } from '@codemirror/view';
import { Prec, Text } from '@codemirror/state';
import { isolateHistory } from '@codemirror/commands';
import { openLintPanel, setDiagnostics } from '@codemirror/lint';

async function formatDocument(view, language, mixed) {
    const { doc, selection } = view.state;
    try {
        const response = await fetch('./run/format', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source: doc.toString(), language, mixed }),
        });
        const { text, error } = await response.json();
        if (!response.ok) throw new Error(error);
        if (view.state.doc !== doc || text === doc.toString()) return;
        const cursor = doc.lineAt(selection.main.head);
        const formatted = Text.of(text.split('\n'));
        const line = formatted.line(Math.min(cursor.number, formatted.lines));
        const anchor = line.from + Math.min(selection.main.head - cursor.from, line.length);
        view.dispatch({
            changes: { from: 0, to: doc.length, insert: formatted },
            selection: { anchor },
            annotations: isolateHistory.of('full'),
        });
    } catch (error) {
        if (view.state.doc !== doc) return;
        view.dispatch(setDiagnostics(view.state, [{
            from: 0, to: 0, severity: 'error', message: 'Formatting failed — ' + error.message,
        }]));
        openLintPanel(view);
    }
}

export const formatShortcut = (language, mixed) => Prec.highest(EditorView.domEventHandlers({
    keydown(event, view) {
        if (event.code !== 'KeyF' || !event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey) return false;
        event.preventDefault();
        if (!event.repeat) formatDocument(view, language, mixed);
        return true;
    },
}));
