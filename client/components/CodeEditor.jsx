import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { editorExtensions } from '../lib/playgroundLanguage.js';
import { disclosures } from '../lib/disclosures.js';
import { linkedLine } from '../lib/linkedLine.js';
import './CodeEditor.css';

const setup = { foldGutter: false, codeFolding: false, tabSize: 4, autocompletion: false };

export function CodeEditor({ ref, tab, source, mixed, groups, expanded, synced, autoFocus,
    onEnter, onChange, onUpdate }) {
    const base = useMemo(() => editorExtensions(tab.language, mixed), [tab.language, mixed]);
    const extensions = useMemo(() => [
        ...base, linkedLine, synced ? disclosures(groups, expanded) : [],
    ], [base, groups, expanded, synced]);

    function restore(view) {
        const cursor = Math.min(tab.cursor ?? 0, view.state.doc.length);
        onEnter(tab.id, cursor);
        if (cursor) view.dispatch({ selection: { anchor: cursor }, scrollIntoView: !tab.scrollTop });
        if (tab.scrollTop) view.scrollDOM.scrollTop = tab.scrollTop;
    }

    return (
        <CodeMirror ref={ref} value={source} autoFocus={autoFocus} onCreateEditor={restore}
            className={synced ? 'source synced' : 'source'} height="100%" theme="dark"
            extensions={extensions} basicSetup={setup} onChange={onChange} onUpdate={onUpdate} />
    );
}
