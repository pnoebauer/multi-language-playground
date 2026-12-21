import { useEffect, useState } from 'react';

export function formatOutput(source, data) {
    const lines = source.split('\n').map(() => '');
    for (const [language, result] of [['PY', data.python], ['JS', data.javascript]]) {
        if (!result) continue;
        const outputs = result.error
            ? { 1: ['Error: ' + result.error] }
            : JSON.parse(result.stdout).outputs;

        for (const [line, values] of Object.entries(outputs)) {
            const index = Number(line) - 1;
            if (index < 0 || index >= lines.length) continue;
            const text = values.join(' · ').replace(/\r\n?|\n/g, ' ↵ ');
            const prefix = lines[index] ? lines[index] + ' · ' : '';
            lines[index] = prefix + language + '  ' + text;
        }
    }
    return lines.join('\n');
}

export function useOutput(source) {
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
                const response = await fetch('/run', {
                    signal,
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ source }),
                });
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Run failed.');
                if (!signal.aborted) setResult({ source, text: formatOutput(source, data) });
            } catch (error) {
                if (!signal.aborted) setResult({ source, text: 'Error: ' + error.message });
            }
        }
        run();
        return () => controller.abort();
    }, [source, revision]);
    // Keep the scroll range while a new document is running.
    return result?.source === source ? result.text : source.replace(/[^\n]+/g, '');
}
