import { EditorState } from '@codemirror/state';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { pythonLanguage } from '@codemirror/lang-python';
import { Decoration, EditorView } from '@codemirror/view';
import { highlightCode, highlightTree, tagHighlighter, tags } from '@lezer/highlight';

export const errorPattern = /^(?:\w*Error|\w*Exception|StopIteration|Stopped):/;
const languages = { PY: pythonLanguage, JS: javascriptLanguage };
const labels = {
    PY: Decoration.mark({ class: 'result-label python', attributes: { title: 'Python' } }),
    JS: Decoration.mark({ class: 'result-label javascript', attributes: { title: 'JavaScript' } }),
};
const error = Decoration.line({ class: 'cm-run-error' });
const literals = tagHighlighter([
    { tag: tags.string, class: 'result-string' },
    { tag: [tags.number, tags.bool, tags.null], class: 'result-literal' },
]);

export function renderOutputValue(row, language, value) {
    if (errorPattern.test(value)) {
        row.classList.add('cm-run-error');
        row.textContent = value;
        return;
    }
    const tree = languages[language].parser.parse(value);
    highlightCode(value, tree, literals, (text, style) => {
        if (!style) return row.append(text);
        const span = document.createElement('span');
        span.className = style;
        span.textContent = text;
        row.append(span);
    }, () => row.append('\n'));
}

export const resultHighlights = EditorView.decorations.compute(['doc'], ({ doc }) => {
    const marks = [];
    for (let i = 1; i <= doc.lines; i++) {
        const line = doc.line(i);
        if (!line.text) continue;
        const prefix = line.text.match(/^(PY|JS) {2}/);
        const language = prefix && languages[prefix[1]];
        const start = line.from + (prefix?.[0].length ?? 0);
        const value = doc.sliceString(start, line.to);
        if (language) marks.push(labels[prefix[1]].range(line.from, start));

        if (errorPattern.test(value)) {
            marks.push(error.range(line.from));
        } else if (language) {
            highlightTree(language.parser.parse(value), literals, (from, to, style) => {
                marks.push(Decoration.mark({ class: style }).range(start + from, start + to));
            });
        }
    }
    return Decoration.set(marks, true);
});

export const preserveOutputLines = EditorState.transactionFilter.of(transaction => {
    if (!transaction.docChanged) return transaction;
    const before = transaction.startState.doc;
    const after = transaction.newDoc;
    const changes = [];
    for (let i = 1; i <= Math.min(before.lines, after.lines); i++) {
        const line = before.line(i);
        const text = after.line(i).text;
        if (line.text !== text) changes.push({ from: line.from, to: line.to, insert: text });
    }
    if (after.lines > before.lines) {
        changes.push({ from: before.length, insert: after.sliceString(after.line(before.lines).to) });
    } else if (after.lines < before.lines) {
        changes.push({ from: before.line(after.lines).to, to: before.length });
    }
    return { changes };
});
