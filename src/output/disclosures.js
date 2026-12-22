import { linkedLine } from '../editor/linkedLine.js';
import { errorPattern, renderOutputValue } from './resultHighlights.js';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';

function originLabel(group, part, line) {
    if (part.continuation) return 'Continuation of previous output';
    if (!part.origin || part.origin === line) return '';
    return (group.position === 'call' ? 'printed on line ' : 'called on line ') + part.origin;
}

function reference(group, index, line) {
    const { parts, position } = group;
    const { origin } = parts[index];
    if (!origin || origin === line || origin === parts[index - 1]?.origin) return {};
    let end = index + 1;
    while (parts[end]?.origin === origin) end++;
    const label = position === 'call' ? 'Source line ' : 'Called from line ';
    const width = parts.slice(index, end).reduce((max, part) => Math.max(max, part.value.length), 0);
    return {
        'data-reference': label + origin,
        style: `--rows: ${end - index}; --value-width: ${width}ch`,
    };
}

class Summary extends WidgetType {
    constructor(group, line, open, toggle) {
        super();
        Object.assign(this, { group, line, open, toggle });
    }

    toDOM() {
        const { count, parts } = this.group;
        const node = document.createElement('button');
        node.className = 'output-summary';
        const label = count > 1 ? count + ' outputs' : parts.length + ' lines';
        const error = parts.some(part => errorPattern.test(part.value));
        if (error) node.classList.add('cm-run-error');
        node.title = (this.open ? 'Collapse ' : 'Expand ') + label + (error ? ' · error' : '');
        node.setAttribute('aria-label', node.title + ' on line ' + this.line);
        node.setAttribute('aria-expanded', this.open);
        node.onclick = () => this.toggle(this.line);
        return node;
    }
}

class Details extends WidgetType {
    constructor(group, line, spacer, selected) {
        super();
        Object.assign(this, { group, line, spacer, selected });
    }

    eq(other) {
        return this.group === other.group && this.selected === other.selected;
    }

    updateDOM(block, view, previous) {
        if (previous?.group !== this.group) return false;
        block.querySelector('.linked-line')?.classList.remove('linked-line');
        block.children[this.selected - 1]?.classList.add('linked-line');
        return true;
    }

    toDOM() {
        const block = document.createElement('div');
        block.className = 'output-details';
        const { parts } = this.group;
        if (this.spacer) block.setAttribute('aria-hidden', 'true');
        for (let i = 1; i < parts.length; i++) {
            const part = parts[i];
            const row = document.createElement('div');
            if (this.group.position === 'line' && part.origin !== parts[i - 1].origin) {
                row.classList.add('new-call');
            }
            if (!this.spacer) {
                row.dataset.source = part.source;
                row.title = originLabel(this.group, part, this.line);
                row.dataset.row = this.line;
                row.dataset.part = i;
                if (i === this.selected) row.classList.add('linked-line');
                for (const [name, value] of Object.entries(reference(this.group, i, this.line))) {
                    row.setAttribute(name, value);
                }
                renderOutputValue(row, this.group.language, part.value);
            }
            block.append(row);
        }
        return block;
    }
}

export function disclosures(groups, expanded, toggle) {
    return EditorView.decorations.compute(toggle ? ['doc', linkedLine] : ['doc'], state => {
        const { doc } = state;
        const selected = toggle && state.field(linkedLine);
        const marks = [];
        for (const [line, group] of groups) {
            if (line > doc.lines) continue;
            const { from, to } = doc.line(line);
            const open = expanded.has(line) && group.parts.length > 1;
            if (toggle) {
                let start = from + 4;
                for (const part of group.parts) {
                    const end = start + part.value.length;
                    if (end > to) break;
                    if (end > start) {
                        const attributes = { 'data-source': String(part.source), 'data-row': String(line), 'data-part': '0' };
                        marks.push(Decoration.mark({ attributes }).range(start, end));
                    }
                    if (open) break;
                    start = end + ' · '.length;
                }
            }
            if (toggle && (open || group.parts.length === 1)) {
                const title = originLabel(group, group.parts[0], line);
                if (title) {
                    const attributes = { title, ...reference(group, 0, line) };
                    marks.push(Decoration.line({ attributes }).range(from));
                }
            }
            if (toggle && group.parts.length > 1 && to - from >= 4) {
                const widget = new Summary(group, line, open, toggle);
                marks.push(Decoration.widget({ widget, side: -1 }).range(from));
            }
            if (open) {
                const widget = new Details(group, line, !toggle, selected?.line === line ? selected.part : 0);
                marks.push(Decoration.widget({ widget, block: true, side: 1 }).range(to));
            }
        }
        return Decoration.set(marks, true);
    });
}
