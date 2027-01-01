import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView } from '@codemirror/view';
import { disclosures, outputGroups } from '../lib/disclosures.js';
import { linkedLine } from '../lib/linkedLine.js';
import { resultHighlights, preserveOutputLines } from '../lib/resultHighlights.js';
import './OutputPanel.css';

const setup = { lineNumbers: false, foldGutter: false, highlightActiveLine: false, highlightActiveLineGutter: false };
const focusable = EditorView.contentAttributes.of({ tabindex: '0' });

export function OutputPanel({ ref, text, groups, expanded, onToggle, onReveal, onUpdate }) {
    const extensions = useMemo(() => [
        preserveOutputLines, linkedLine, focusable, outputGroups(expanded), resultHighlights(groups),
        disclosures(groups, expanded, onToggle),
    ], [groups, expanded, onToggle]);

    function followLink({ target }) {
        const value = target.closest('[data-source], [data-jump]')
            ?? target.closest('.output-details > div')?.querySelector('[data-source]');
        if (!value || (!value.matches('button') && !window.getSelection().isCollapsed)) return;
        const { jump, source, row, part } = value.dataset;
        onReveal(Number(jump ?? source), { line: Number(row), part: Number(part) });
    }

    return (
        <CodeMirror ref={ref} value={text} onClick={followLink} onUpdate={onUpdate}
            className="output" aria-label="Output" extensions={extensions}
            height="100%" theme="dark" editable={false} readOnly basicSetup={setup} />
    );
}
