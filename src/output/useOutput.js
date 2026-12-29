import { useEffect, useMemo, useState } from 'react';

export function formatOutput(source, data, position = 'line', expanded = new Set(), editingLine, previousSource = source) {
    const groups = new Map();
    const current = source.split('\n');
    const previous = previousSource === source ? current : previousSource.split('\n');
    const lines = current.map(() => []);
    for (const [language, result] of [['PY', data.python], ['JS', data.javascript]]) {
        if (!result) continue;
        const entries = result.error
            ? [{ line: 1, text: 'Error: ' + result.error }]
            : JSON.parse(result.stdout).events;
        for (const entry of entries) {
            if (entry.error && entry.line === editingLine) continue;
            const row = lines[(entry[position] ?? entry.line) - 1];
            if (!row) continue;
            row.push({ ...entry, language });
        }
    }
    const text = lines.map((row, index) => {
        if (!row.length) return '';
        if (current.length !== previous.length && current[index] !== previous[index]) return '';
        const first = row[0];
        const parts = row.flatMap(event => event.text.split(/\r\n?|\n/).map((value, i) => ({
            value, source: event.line, continuation: i > 0, origin: position === 'line' ? event.call : event.line,
        })));
        const valueWidth = parts.reduce((max, part) => Math.max(max, part.value.length), 0);
        groups.set(index + 1, { parts, valueWidth, count: row.length, position, language: first.language });
        const value = expanded.has(index + 1) ? parts[0].value
            : parts.map(part => part.value).join(' · ');
        return first.language + '  ' + value;
    }).join('\n');
    return { text, groups };
}

export function useOutput(source, position, language, expanded, editingLine, mixed) {
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!import.meta.hot) return;
        const rerun = () => setRevision(value => value + 1);
        import.meta.hot.on('playground:rerun', rerun);
        return () => import.meta.hot.off('playground:rerun', rerun);
    }, []);

    const [result, setResult] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function run() {
            try {
                const response = await fetch('./run', {
                    signal,
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ source, language, mixed }),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Run failed.');
                if (!signal.aborted) setResult({ source, data });
            } catch (error) {
                if (!signal.aborted) setResult({ source, error: 'Error: ' + error.message });
            }
        }
        run();
        return () => controller.abort();
    }, [source, revision, language, mixed]);
    return useMemo(() => {
        if (!result) return { text: source.replace(/[^\n]+/g, ''), groups: new Map() };
        if (result.error) return formatOutput(source, { [language]: { error: result.error } }, position);
        return formatOutput(source, result.data, position, expanded, editingLine, result.source);
    }, [source, result, language, position, expanded, editingLine]);
}
