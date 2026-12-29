import { linkedLine } from '../editor/linkedLine.js';
import { errorPattern, renderOutputValue } from './resultHighlights.js';
import { Decoration, EditorView, WidgetType } from '@codemirror/view';

function reference(group, index, line, collapsed = false) {
    const { parts, position } = group;
    const { origin } = parts[index];
    if (index && origin === parts[index - 1].origin) return null;
    let end = index + 1;
    while (end < parts.length && parts[end].origin === origin) end++;
    const values = collapsed ? parts : parts.slice(index, end);
    const origins = [...new Set(values.map(part => part.origin ?? line))];
    const code = position === 'call' ? origins : [line];
    const call = position === 'call' ? [line] : origins;
    const targets = [['Code line ', code]];
    if (origins.length > 1 || origins[0] !== line) targets.push(['Call line ', call]);
    const label = targets.map(([prefix, numbers]) => prefix + numbers.join(', ')).join(' · ');
    const width = collapsed ? values.map(part => part.value).join(' · ').length
        : values.reduce((max, part) => Math.max(max, part.value.length), 0);
    return { targets, attributes: {
        title: label,
        'data-reference': label,
        style: `--rows: ${collapsed ? 1 : values.length}; --value-width: ${width}ch`,
    } };
}

class References extends WidgetType {
    constructor(targets, line, part) {
        super();
        Object.assign(this, { targets, line, part });
    }

    toDOM() {
        const links = document.createElement('span');
        links.className = 'line-links';
        for (const [index, [prefix, numbers]] of this.targets.entries()) {
            for (const [i, number] of numbers.entries()) {
                if (i || index) {
                    const separator = document.createElement('span');
                    separator.dataset.caption = i ? ', ' : ' · ';
                    links.append(separator);
                }
                const button = document.createElement('button');
                button.dataset.jump = number;
                button.dataset.row = this.line;
                button.dataset.part = this.part;
                button.dataset.caption = (i ? '' : prefix) + number;
                button.setAttribute('aria-label', prefix + number);
                links.append(button);
            }
        }
        return links;
    }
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
                const result = document.createElement('span');
                result.dataset.source = part.source;
                result.dataset.row = this.line;
                result.dataset.part = i;
                if (i === this.selected) row.classList.add('linked-line');
                const ref = reference(this.group, i, this.line);
                for (const [name, value] of Object.entries(ref?.attributes ?? {})) {
                    row.setAttribute(name, value);
                }
                renderOutputValue(result, this.group.language, part.value);
                row.append(result);
                if (ref) row.append(new References(ref.targets, this.line, i).toDOM());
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
                const { attributes, targets } = reference(group, 0, line, !open);
                marks.push(Decoration.line({ attributes }).range(from));
                const widget = new References(targets, line, 0);
                marks.push(Decoration.widget({ widget, side: 1 }).range(to));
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
