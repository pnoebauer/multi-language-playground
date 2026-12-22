import { errorPattern } from './resultHighlights.js';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';

function originLabel(group, part, line) {
    if (part.continuation) return 'Continuation of previous output';
    if (!part.origin || part.origin === line) return '';
    return (group.position === 'call' ? 'printed on line ' : 'called on line ') + part.origin;
}

function reference(group, part) {
    return (group.position === 'call' ? 'source ' : 'call ') + 'L' + part.origin;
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
    constructor(group, line, spacer) {
        super();
        Object.assign(this, { group, line, spacer });
    }

    toDOM() {
        const block = document.createElement('div');
        block.className = 'output-details';
        const { parts } = this.group;
        if (this.spacer) {
            block.setAttribute('aria-hidden', 'true');
            block.style.blockSize = (parts.length - 1) + 'lh';
        } else {
            let previous = parts[0].origin;
            for (const part of parts.slice(1)) {
                const row = document.createElement('div');
                row.dataset.source = part.source;
                row.title = originLabel(this.group, part, this.line);
                if (part.origin !== previous && row.title && !part.continuation) {
                    row.dataset.reference = reference(this.group, part);
                    if (this.group.position === 'line') row.dataset.newCall = '';
                }
                previous = part.origin;
                if (errorPattern.test(part.value)) row.className = 'cm-run-error';
                row.textContent = part.value;
                block.append(row);
            }
        }
        return block;
    }
}

export function disclosures(groups, expanded, toggle) {
    return EditorView.decorations.compute(['doc'], ({ doc }) => {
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
                        const attributes = { 'data-source': String(part.source) };
                        marks.push(Decoration.mark({ attributes }).range(start, end));
                    }
                    if (open) break;
                    start = end + ' · '.length;
                }
            }
            if (toggle && (open || group.parts.length === 1)) {
                const title = originLabel(group, group.parts[0], line);
                if (title) {
                    const attributes = open ? { title, 'data-reference': reference(group, group.parts[0]) } : { title };
                    marks.push(Decoration.line({ attributes }).range(from));
                }
            }
            if (toggle && group.parts.length > 1 && to - from >= 4) {
                const widget = new Summary(group, line, open, toggle);
                marks.push(Decoration.widget({ widget, side: 1 }).range(from + 4));
            }
            if (open) {
                const widget = new Details(group, line, !toggle);
                marks.push(Decoration.widget({ widget, block: true, side: 1 }).range(to));
            }
        }
        return Decoration.set(marks, true);
    });
}
