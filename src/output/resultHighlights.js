import { javascriptLanguage } from '@codemirror/lang-javascript';
import { pythonLanguage } from '@codemirror/lang-python';
import { Decoration, EditorView } from '@codemirror/view';
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight';

const languages = { PY: pythonLanguage, JS: javascriptLanguage };
const label = Decoration.mark({ class: 'result-label' });
const error = Decoration.line({ class: 'cm-run-error' });
const literals = tagHighlighter([
    { tag: tags.string, class: 'result-string' },
    { tag: [tags.number, tags.bool, tags.null], class: 'result-literal' },
]);

export const resultHighlights = EditorView.decorations.compute(['doc'], ({ doc }) => {
    const marks = [];
    for (let i = 1; i <= doc.lines; i++) {
        const line = doc.line(i);
        if (!line.text) continue;
        const prefix = line.text.match(/^(PY|JS) {2}/);
        const language = prefix && languages[prefix[1]];
        const start = line.from + (prefix?.[0].length ?? 0);
        const value = doc.sliceString(start, line.to);
        if (language) marks.push(label.range(line.from, start));

        if (/^(?:\w*Error|\w*Exception|Stopped):/.test(value)) {
            marks.push(error.range(line.from));
        } else if (language) {
            highlightTree(language.parser.parse(value), literals, (from, to, style) => {
                marks.push(Decoration.mark({ class: style }).range(start + from, start + to));
            });
        }
    }
    return Decoration.set(marks, true);
});
