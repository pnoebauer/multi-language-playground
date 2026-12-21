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
        const existing = sectionLanguage(line.text);
        const indent = line.text.search(/\S|$/);
        const from = line.from + indent;
        const body = line.text.slice(indent);
        const prefix = existing ? body.match(/^#.*?\] ?/)?.[0] ?? body : '';
        const header = '# [' + language + ']';
        const insert = existing === language.toLowerCase()
            ? ''
            : header + (body.length > prefix.length ? ' ' : '');

        view.dispatch({
            annotations: isolateHistory.of('full'),
            changes: { from, to: from + prefix.length, insert },
            selection: { anchor: Math.max(from + insert.length, selection.main.head + insert.length - prefix.length) },
        });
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
