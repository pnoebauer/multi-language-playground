import { keymap } from '@codemirror/view';
import { languageOf, markerPattern } from '../sections.js';
import { defineLanguageFacet, Language, languageDataProp } from '@codemirror/language';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { pythonLanguage } from '@codemirror/lang-python';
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

function insertSection(language) {
    return view => {
        const line = view.state.doc.lineAt(view.state.selection.main.head);
        const insert = `#%% ${language}\n`;
        view.dispatch({
            changes: { from: line.from, insert },
            selection: { anchor: line.from + insert.length },
            scrollIntoView: true,
            userEvent: 'input',
        });
        return true;
    };
}

export const sectionKeys = keymap.of([
    { key: 'Mod-Alt-1', run: insertSection('py') },
    { key: 'Mod-Alt-2', run: insertSection('js') },
]);
