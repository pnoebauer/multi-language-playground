import { disclosures } from './output/disclosures.js';
import { linkedLine, linkSelection } from './editor/linkedLine.js';
import { EditorView } from '@codemirror/view';
import { SplitPane } from './editor/SplitPane.jsx';
import { useOutput } from './output/useOutput.js';
import { resultHighlights, preserveOutputLines } from './output/resultHighlights.js';
import { enterTab, navigate, trackCursor } from './editor/navigation.js';
import { useEffect, useState, useRef, useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { editorExtensions } from './editor/playgroundLanguage.js';

import { Tabs } from './Tabs.jsx';
import './App.css';


const outputExtensions = [
    resultHighlights, preserveOutputLines, linkedLine,
    EditorView.contentAttributes.of({ tabindex: '0' }),
];

function App({ tab, session, native }) {

    const editor = useRef(null);
    const results = useRef(null);
    const clickedResult = useRef(null);

    const [editingLine, setEditingLine] = useState(null);

    useEffect(() => {
        function onKey(event) {
            if (!event.ctrlKey || event.metaKey || event.altKey || event.code !== 'Minus') return;
            event.preventDefault();
            navigate(!event.shiftKey, session.tabs, editor.current.view, native);
        }
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [session, native]);

    function onUpdate(update) {
        const { view, selectionSet, focusChanged, docChanged } = update;
        if (view === editor.current?.view && (selectionSet || docChanged)) trackCursor(tab.id, update);
        if (view === editor.current?.view && (selectionSet || docChanged || focusChanged)) {
            const { doc, selection } = view.state;
            const line = doc.lineAt(selection.main.head).number;
            if (!view.hasFocus) setEditingLine(null);
            else if (docChanged) setEditingLine(line);
            else setEditingLine(previous => previous === line ? line : null);
        }
        if (native && selectionSet && view === editor.current?.view) {
            native.postMessage({ action: 'cursor', id: tab.id, cursor: view.state.selection.main.head });
        }
        if (docChanged && view === results.current?.view) {
            syncScroll({ target: editor.current?.view?.scrollDOM });
        }
        if (selectionSet || focusChanged || docChanged) {
            if (selectionSet || docChanged || (view === results.current?.view && view.hasFocus)) clickedResult.current = null;
            queueMicrotask(() => linkSelection(editor.current?.view, results.current?.view, clickedResult.current));
        }
    }

    const [synced, setSynced] = useState(true);

    function syncScroll({ target }) {
        const left = editor.current?.view?.scrollDOM;
        const right = results.current?.view?.scrollDOM;
        const other = target === left ? right : target === right ? left : null;
        if (!other) return;
        if (target === left) native?.postMessage({ action: 'scroll', id: tab.id, top: left.scrollTop });

        if (!synced || target.scrollTop === other.scrollTop) return;
        other.scrollTo({ top: target.scrollTop });
    }

    const [source, setSource] = useState(tab.text);
    const [position, setPosition] = useState(tab.position ?? 'line');
    const [expanded, setExpanded] = useState(new Set());
    const mixed = !/\.(py|[cm]?js)$/i.test(tab.path ?? "");
    const { text, groups } = useOutput(source, position, tab.language, expanded, editingLine, mixed);
    const expandable = [...groups.keys()].filter(line => groups.get(line).parts.length > 1);
    const allExpanded = expandable.length > 0 && expandable.every(line => expanded.has(line));
    const base = useMemo(() => editorExtensions(tab.language, mixed), [tab.language, mixed]);
    const sourceExtensions = useMemo(() => [
        ...base, linkedLine, synced ? disclosures(groups, expanded) : [],
    ], [base, groups, expanded, synced]);
    const resultExtensions = useMemo(() => [
        ...outputExtensions, disclosures(groups, expanded, line => setExpanded(previous => {
            const next = new Set(previous);
            if (!next.delete(line)) next.add(line);
            return next;
        })),
    ], [groups, expanded]);

    function revealSource(event) {
        const value = event.target.closest('[data-source], [data-jump]')
            ?? event.target.closest('.output-details > div')?.querySelector('[data-source]');
        if (!value || (!value.matches('button') && !window.getSelection().isCollapsed)) return;
        const view = editor.current.view;
        const line = Number(value.dataset.jump ?? value.dataset.source);
        if (!line || line > view.state.doc.lines) return;
        const { from, to } = view.state.doc.line(line);
        view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
        view.focus();
        clickedResult.current = { line: Number(value.dataset.row), part: Number(value.dataset.part) };
        linkSelection(view, results.current.view, clickedResult.current);
    }

    function update(text, mode) {
        setSource(text);
        setPosition(mode);
        native?.postMessage({ action: 'edit', id: tab.id, text, position: mode });
    }

    return (
        <>
            {native && <Tabs session={session} native={native} dirty={source !== tab.saved} />}
            <header>
                <h1>Multi-language Playground</h1>
                <span className="hint">Runs automatically as you type.</span>
                <label className="output-title">
                    Output by
                    <select title="Source line shows where a value was printed. Call site shows where the function was called. Direct expressions stay in place."
                        value={position} onChange={event => update(source, event.target.value)}>
                        <option value="line">Source line</option>
                        <option value="call">Call site</option>
                    </select>
                </label>
                <button className="group-action"
                    title={expandable.length ? undefined : 'Expansion requires multiple results on one line.'}
                    disabled={!expandable.length}
                    onClick={() => setExpanded(new Set(allExpanded ? [] : expandable))}>
                    <span aria-hidden={allExpanded}>Expand all results</span>
                    <span aria-hidden={!allExpanded}>Collapse all results</span>
                </button>
                <label className="sync">
                    <input type="checkbox" checked={synced} onChange={event => {
                        if (event.target.checked) results.current.view.scrollDOM.scrollTop = editor.current.view.scrollDOM.scrollTop;
                        setSynced(event.target.checked);
                    }} />
                    Sync scrolling
                </label>
            </header>

            <SplitPane onScrollCapture={syncScroll} initialWidth={tab.split}
                onResize={width => native?.postMessage({ action: 'resize', id: tab.id, width })}
                left={
                <CodeMirror
                    basicSetup={{ foldGutter: false, codeFolding: false, tabSize: 4, autocompletion: false }}
                    value={source}
                    ref={editor}
                    className={synced ? 'source synced' : 'source'}
                    height="100%"
                    theme="dark"
                    extensions={sourceExtensions}
                    onUpdate={onUpdate}
                    onChange={text => update(text, position)}
                    autoFocus={Boolean(native)}
                    onCreateEditor={view => {
                        enterTab(tab.id, Math.min(tab.cursor ?? 0, view.state.doc.length));
                        if (tab.cursor) view.dispatch({ selection: { anchor: Math.min(tab.cursor, view.state.doc.length) }, scrollIntoView: !tab.scrollTop });
                        if (tab.scrollTop) view.scrollDOM.scrollTop = tab.scrollTop;
                    }}
                />
            } right={
                <CodeMirror
                    ref={results}
                    onClick={revealSource}
                    onUpdate={onUpdate}
                    className="output"
                    aria-label="Output"
                    extensions={resultExtensions}
                    value={text}
                    height="100%"
                    theme="dark"
                    editable={false}
                    readOnly
                    basicSetup={{ lineNumbers: false, foldGutter: false, highlightActiveLine: false, highlightActiveLineGutter: false }}
                />
            } />
        </>
    );
}

export default App;
