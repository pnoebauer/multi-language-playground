import { errorPattern } from './resultHighlights.js';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';

function originLabel(group, part, line) {
    if (part.continuation) return '↳';
    if (!part.origin || part.origin === line) return '';
    return (group.position === 'call' ? 'printed on line ' : 'called on line ') + part.origin;
}

class Summary extends WidgetType {
    constructor(group, line, open, toggle) {
        super();
        Object.assign(this, { group, line, open, toggle });
    }

    toDOM() {
        const { count, parts } = this.group;
        const multiple = parts.length > 1;
        const node = document.createElement(multiple ? 'button' : 'span');
        node.className = 'output-summary';
        const origin = originLabel(this.group, parts[0], this.line);
        if (multiple) {
            const label = count > 1 ? count + ' outputs' : parts.length + ' lines';
            node.dataset.label = (this.open ? '▾ ' : '▸ ') + label;
            if (parts.some(part => errorPattern.test(part.value))) {
                node.classList.add('cm-run-error');
                node.dataset.label += ' · error';
            }
            node.setAttribute('aria-label', node.dataset.label.slice(2) + ' on line ' + this.line);
            node.setAttribute('aria-expanded', this.open);
            node.onclick = () => this.toggle(this.line);
        }
        if (origin && (!multiple || this.open)) node.dataset.origin = origin;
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
            for (const part of parts.slice(1)) {
                const row = document.createElement('div');
                row.dataset.origin = originLabel(this.group, part, this.line);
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
                const widget = new Summary(group, line, open, toggle);
                marks.push(Decoration.widget({ widget, side: -1 }).range(from));
            }
            if (open) {
                const widget = new Details(group, line, !toggle);
                marks.push(Decoration.widget({ widget, block: true, side: 1 }).range(to));
            }
        }
        return Decoration.set(marks, true);
    });
}
