import { countColumn } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';

export const indentGuides = EditorView.decorations.compute(['doc', 'tabSize'], ({ doc, tabSize }) => {
    const guides = [];
    const levels = [0];
    let previous = 0;
    for (let number = 1; number <= doc.lines; number++) {
        const line = doc.line(number);
        const start = line.text.search(/\S/);
        if (start < 0) continue;
        const depth = countColumn(line.text.slice(0, start), tabSize);
        while (levels.at(-1) > depth) levels.pop();
        const shared = levels.length - 1;
        if (depth > levels.at(-1)) levels.push(depth);

        for (let i = previous + 1; i <= number; i++) {
            const count = i === number ? levels.length - 1 : shared;
            if (!count) continue;
            const positions = levels.slice(0, count).map(column => column + 'ch 0').join(',');
            const images = Array(count).fill('var(--indent-guide)').join(',');
            const style = 'background-image:' + images + ';background-position:' + positions;
            guides.push(Decoration.line({ class: 'guided', attributes: { style } }).range(doc.line(i).from));
        }
        previous = number;
    }
    return Decoration.set(guides);
});
