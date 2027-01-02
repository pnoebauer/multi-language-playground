import { formatShortcut } from './format.js';
import { lintCommands } from './lint.js';
import { goToDefinition } from './definition.js';
import { indentGuides } from './indentGuides.js';
import { suggest, signatureHelp } from './completions.js';
import { acceptCompletion, autocompletion } from '@codemirror/autocomplete';
import { isolateHistory } from '@codemirror/commands';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { languageOf, markerPattern, sectionLanguage } from '../../shared/sections.js';
import { defineLanguageFacet, indentNodeProp, Language, languageDataProp } from '@codemirror/language';
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript';
import { cpp, cppLanguage } from '@codemirror/lang-cpp';
import { python, pythonLanguage } from '@codemirror/lang-python';
import { NodeType, Parser, Tree } from '@lezer/common';

const languages = { python: pythonLanguage, javascript: javascriptLanguage, cpp: cppLanguage };
const data = defineLanguageFacet();
const documentType = NodeType.define({
    id: 0, name: 'Playground', top: true,
    props: [
        [languageDataProp, data],
        [indentNodeProp, context => {
            const section = context.node.childBefore(context.pos);
            if (section?.type === pythonLanguage.parser.topNode && context.pos === context.simulatedBreak) {
                return context.lineIndent(context.pos, -1);
            }
            return 0;
        }],
    ],
});

class PlaygroundParser extends Parser {
    constructor(initial, mixed = true) {
        super();
        this.initial = initial;
        this.mixed = mixed;
    }

    createParse(input) {
        const text = input.read(0, input.length);
        const markers = this.mixed ? [...text.matchAll(markerPattern)] : [];
        if (this.initial && markers[0]?.index !== 0) markers.unshift({ index: 0, initial: this.initial });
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
                const language = languages[marker.initial ?? languageOf(marker)];
                const section = text.slice(marker.index, to);
                const code = marker.initial || language === pythonLanguage ? section : section.replace(/#./, '//');
                positions.push(marker.index);
                children.push(language.parser.parse(code));
                return null;
            },
        };
    }
}

export const playgroundLanguage = new Language(data, new PlaygroundParser());

function toggleSection(language, id = language.toLowerCase()) {
    return view => {
        const { doc, selection } = view.state;
        const line = doc.lineAt(selection.main.head);
        const existing = sectionLanguage(line.text);
        const indent = line.text.search(/\S|$/);
        const from = line.from + indent;
        const body = line.text.slice(indent);
        const prefix = existing ? body.match(/^#.*?\] ?/)?.[0] ?? body : '';
        const header = '# [' + language + ']';
        const insert = existing === id
            ? ''
            : header + (body.length > prefix.length ? ' ' : '');

        view.dispatch({
            annotations: isolateHistory.of('full'),
            changes: { from, to: from + prefix.length, insert },
            selection: { anchor: from + insert.length + Math.max(0, selection.main.head - from - prefix.length) },
        });
        return true;
    };
}

export const sectionKeys = keymap.of([
    { key: 'Mod-Alt-1', run: toggleSection('Python') },
    { key: 'Mod-Alt-2', run: toggleSection('JavaScript') },
    { key: 'Mod-Alt-3', run: toggleSection('C++', 'cpp') },
]);


export const editorExtensions = (initial, mixed = true) => [
    initial ? new Language(data, new PlaygroundParser(initial, mixed)) : playgroundLanguage,
    lintCommands,
    formatShortcut(initial, mixed),
    indentGuides,
    goToDefinition,
    python().support,
    javascript().support,
    cpp().support,
    signatureHelp,
    autocompletion({ interactionDelay: 0, filterStrict: true, override: [suggest] }),
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
    mixed ? Prec.highest(sectionKeys) : [],
];
