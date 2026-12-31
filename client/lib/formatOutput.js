export const separator = ' · ';

export function formatOutput(source, data, position = 'line', expanded = new Set(), editingLine, previousSource = source) {
    const groups = new Map();
    const current = source.split('\n');
    const previous = previousSource === source ? current : previousSource.split('\n');
    const lines = current.map(() => []);
    for (const [language, result] of [['PY', data.python], ['JS', data.javascript]]) {
        if (!result) continue;
        const entries = result.error
            ? [{ line: 1, error: true, text: 'Error: ' + result.error }]
            : JSON.parse(result.stdout).events;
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
            value, source: event.line, error: Boolean(event.error), origin: position === 'line' ? event.call : event.line,
        })));
        const valueWidth = parts.reduce((max, part) => Math.max(max, part.value.length), 0);
        const prefix = first.language + '  ';
        groups.set(index + 1, { prefix, parts, valueWidth, count: row.length, position, language: first.language });
        const value = expanded.has(index + 1) ? parts[0].value
            : parts.map(part => part.value).join(separator);
        return prefix + value;
    }).join('\n');
    return { text, groups };
}
