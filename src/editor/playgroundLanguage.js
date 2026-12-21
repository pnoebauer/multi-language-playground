import { suggest } from './completions.js';
import { acceptCompletion, autocompletion, completeFromList, ifNotIn } from '@codemirror/autocomplete';
import { isolateHistory } from '@codemirror/commands';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { languageOf, markerPattern, sectionLanguage } from '../sections.js';
import { defineLanguageFacet, Language, languageDataProp } from '@codemirror/language';
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { NodeType, Parser, Tree } from '@lezer/common';

const data = defineLanguageFacet();
const documentType = NodeType.define({
    id: 0, name: 'Playground', top: true, props: [[languageDataProp, data]],
});

class PlaygroundParser extends Parser {
    createParse(input) {
        const text = input.read(0, input.length);
        const markers = [...text.matchAll(markerPattern)];
        const children = [];
        const positions = [];
        let index = 0;
        let end = input.length;

        return {
            get parsedPos() { return positions[index - 1] ?? 0; },
            get stoppedAt() { return end === input.length ? null : end; },
            stopAt(pos) { end = pos; },
            advance() {
                const marker = markers[index];
                if (!marker || marker.index >= end) {
                    return new Tree(documentType, children, positions, end);
                }
                const to = Math.min(markers[++index]?.index ?? end, end);
                const language = languageOf(marker) === 'python' ? pythonLanguage : javascriptLanguage;
                const section = text.slice(marker.index, to);
                const code = language === pythonLanguage ? section : section.replace(/#./, '//');
                positions.push(marker.index);
                children.push(language.parser.parse(code));
                return null;
            },
        };
    }
}

export const playgroundLanguage = new Language(data, new PlaygroundParser());

function toggleSection(language) {
    return view => {
        const { doc, selection } = view.state;
        const line = doc.lineAt(selection.main.head);
        const previous = line.number > 1 ? doc.line(line.number - 1) : null;
        const marker = sectionLanguage(line.text) ? line : previous;
        const existing = marker && sectionLanguage(marker.text);
        const header = '# [' + language + ']';
        const annotations = isolateHistory.of('full');

        if (!existing) {
            const insert = header + '\n';
            view.dispatch({
                annotations,
                changes: { from: line.from, insert },
                selection: { anchor: selection.main.head + insert.length },
            });
        } else {
            const remove = existing === language.toLowerCase();
            const to = remove ? Math.min(marker.to + 1, doc.length) : marker.to;
            view.dispatch({
                annotations,
                changes: { from: marker.from, to, insert: remove ? '' : header },
            });
        }
        return true;
    };
}

export const sectionKeys = keymap.of([
    { key: 'Mod-Alt-1', run: toggleSection('Python') },
    { key: 'Mod-Alt-2', run: toggleSection('JavaScript') },
]);

const globals = ['console', 'Math', 'JSON', 'Array', 'Object', 'String', 'Number', 'Promise', 'Date'];

export const editorExtensions = [
    playgroundLanguage,
    python().support,
    javascript().support,
    javascriptLanguage.data.of({
        autocomplete: ifNotIn(['String', 'LineComment', 'BlockComment'], completeFromList(globals)),
    }),
    autocompletion({ interactionDelay: 0, filterStrict: true, override: [suggest] }),
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
    sectionKeys,
];
