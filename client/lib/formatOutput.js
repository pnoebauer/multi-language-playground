export const separator = ' · ';

function addReferences(parts, expanded, value) {
    const width = expanded ? parts.reduce((max, part) => Math.max(max, part.value.length), 0) : value.length;
    for (let start = 0; start < parts.length;) {
        const first = parts[start];
        let end = start + 1;
        while (end < parts.length && parts[end].source === first.source && parts[end].call === first.call) end++;
        const group = expanded ? parts.slice(start, end) : parts;
        const code = [...new Set(group.map(part => part.source))];
        const calls = [...new Set(group.map(part => part.call))];
        const targets = [['Code line ', code]];
        if (code.length > 1 || calls.length > 1 || code[0] !== calls[0]) targets.push(['Call line ', calls]);
        const label = targets.map(([prefix, numbers]) => prefix + numbers.join(', ')).join(' · ');
        first.reference = { targets, label, width, rows: expanded ? group.length : 1 };
        if (!expanded) break;
        start = end;
    }
}

export function formatOutput(source, data, position = 'line', expanded = new Set(), editingLine, previousSource = source) {
    const groups = new Map();
    const current = source.split('\n');
    const previous = previousSource === source ? current : previousSource.split('\n');
    const lines = current.map(() => []);
    for (const [language, result] of [['PY', data.python], ['JS', data.javascript]]) {
        if (!result) continue;
        const entries = result.error
            ? [{ line: result.startLine ?? 1, error: true, text: 'Error: ' + result.error }]
            : result.events;
        for (const entry of entries) {
            if (!result.error && entry.error && entry.line === editingLine) continue;
            const row = lines[(entry[position] ?? entry.line) - 1];
            if (!row) continue;
            row.push({ ...entry, language });
        }
    }
    const text = lines.map((row, index) => {
        if (!row.length) return '';
        if (current.length !== previous.length && current[index] !== previous[index]) return '';
        const first = row[0];
        const parts = row.flatMap(event => event.text.split(/\r\n?|\n/).map(value => ({
            value, source: event.line, call: event.call ?? event.line, error: Boolean(event.error),
        })));
        const prefix = first.language + '  ';
        const open = expanded.has(index + 1);
        const value = open ? parts[0].value : parts.map(part => part.value).join(separator);
        addReferences(parts, open, value);
        groups.set(index + 1, { prefix, parts, count: row.length, language: first.language });
        return prefix + value;
    }).join('\n');
    return { text, groups };
}
