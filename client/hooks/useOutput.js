import { useEffect, useMemo, useState } from 'react';
import { formatOutput } from '../lib/formatOutput.js';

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
