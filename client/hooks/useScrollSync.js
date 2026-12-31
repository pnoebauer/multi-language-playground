import { useCallback, useState } from 'react';

export function useScrollSync(editor, results, onSourceScroll) {
    const [synced, setSynced] = useState(true);

    const alignOutput = useCallback(() => {
        const source = editor.current?.view?.scrollDOM;
        const output = results.current?.view?.scrollDOM;
        if (source && output) output.scrollTo({ top: source.scrollTop });
    }, [editor, results]);

    function toggleSync(enabled) {
        if (enabled) alignOutput();
        setSynced(enabled);
    }

    function syncScroll({ target }) {
        const source = editor.current?.view?.scrollDOM;
        const output = results.current?.view?.scrollDOM;
        if (target === source) onSourceScroll(source.scrollTop);
        if (!synced || !source || !output || source.scrollTop === output.scrollTop) return;
        if (target === source) output.scrollTo({ top: source.scrollTop });
        if (target === output) source.scrollTo({ top: output.scrollTop });
    }

    return { synced, toggleSync, syncScroll, alignOutput };
}
