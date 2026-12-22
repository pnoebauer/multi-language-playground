import { useEffect, useState } from 'react';

export function formatOutput(source, data, position = 'line') {
    const lines = source.split('\n').map(() => []);
    for (const [language, result] of [['PY', data.python], ['JS', data.javascript]]) {
        if (!result) continue;
        const entries = result.error
            ? [{ line: 1, text: 'Error: ' + result.error }]
            : JSON.parse(result.stdout).events;
        for (const entry of entries) {
            const row = lines[(entry[position] ?? entry.line) - 1];
            if (!row) continue;
            const prefix = row.length ? '' : language + '  ';
            row.push(prefix + entry.text.replace(/\r\n?|\n/g, ' ↵ '));
        }
    }
    return lines.map(row => row.join(' · ')).join('\n');
}

export function useOutput(source, position, language) {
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
                    body: JSON.stringify({ source, language }),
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
    }, [source, revision, language]);
    // Keep the scroll range while a new document is running.
    if (result?.source !== source) return source.replace(/[^\n]+/g, '');
    return result.error ?? formatOutput(source, result.data, position);
}
