import { CodeEditor } from './components/CodeEditor.jsx';
import { linkSelection } from './lib/linkedLine.js';
import { OutputPanel } from './components/OutputPanel.jsx';
import { useScrollSync } from './hooks/useScrollSync.js';
import { useOutput } from './hooks/useOutput.js';
import { createNavigation } from './lib/navigation.js';
import { useCallback, useEffect, useState, useRef } from 'react';
import { SplitPane } from './components/SplitPane.jsx';
import { Toolbar } from './components/Toolbar.jsx';
import { Tabs } from './components/Tabs.jsx';
import './App.css';

function App({ session, native }) {
    const [navigation] = useState(createNavigation);
    const active = session.tabs[session.active];
    const tab = /\.(cpp|cxx|cc)$/i.test(active.path) ? { ...active, language: 'cpp' } : active;
    return <Playground key={tab.id} tab={tab} session={session} native={native} navigation={navigation} />;
}

function Playground({ tab, session, native, navigation }) {
    const { enterTab, navigate, trackCursor } = navigation;

    const editor = useRef(null);
    const results = useRef(null);
    const clickedResult = useRef(null);

    const { synced, toggleSync, syncScroll, alignOutput } = useScrollSync(editor, results,
        top => native?.postMessage({ action: 'scroll', id: tab.id, top }));
    const [editingLine, setEditingLine] = useState(null);

    useEffect(() => {
        function onKey(event) {
            if (!event.ctrlKey || event.metaKey || event.altKey || event.code !== 'Minus') return;
            event.preventDefault();
            const view = editor.current?.view;
            if (view) navigate(!event.shiftKey, session.tabs, view, native);
        }
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [session, native, navigate]);

    const onUpdate = useCallback(update => {
        const { view, selectionSet, focusChanged, docChanged } = update;
        if (!selectionSet && !focusChanged && !docChanged) return;

        const isOutput = view === results.current?.view;
        if (view === editor.current?.view) {
            if (selectionSet || docChanged) trackCursor(tab.id, update);
            const cursor = view.state.selection.main.head;
            if (selectionSet) native?.postMessage({ action: 'cursor', id: tab.id, cursor });

            const line = view.state.doc.lineAt(cursor).number;
            if (!view.hasFocus) setEditingLine(null);
            else if (docChanged) setEditingLine(line);
            else setEditingLine(previous => previous === line ? line : null);
        }
        if (isOutput && docChanged && synced) alignOutput();
        if (selectionSet || docChanged || (isOutput && view.hasFocus)) clickedResult.current = null;
        linkSelection(editor.current?.view, results.current?.view, clickedResult.current);
    }, [alignOutput, native, synced, tab.id, trackCursor]);

    const [source, setSource] = useState(tab.text);
    const [position, setPosition] = useState(tab.position ?? 'line');
    const [expanded, setExpanded] = useState(new Set());
    const mixed = tab.language !== 'cpp' && !/\.(py|[cm]?js)$/i.test(tab.path ?? "");
    const { text, groups } = useOutput(source, position, tab.language, expanded, editingLine, mixed);
    const expandable = [...groups.keys()].filter(line => groups.get(line).parts.length > 1);
    const allExpanded = expandable.length > 0 && expandable.every(line => expanded.has(line));
    const toggle = useCallback(line => setExpanded(previous => {
        const next = new Set(previous);
        if (!next.delete(line)) next.add(line);
        return next;
    }), []);

    function revealSource(line, result) {
        const view = editor.current?.view;
        if (!view || line < 1 || line > view.state.doc.lines) return;
        const { from, to } = view.state.doc.line(line);
        view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
        view.focus();
        clickedResult.current = result;
        linkSelection(view, results.current?.view, result);
    }

    const update = useCallback((text, mode) => {
        setSource(text);
        setPosition(mode);
        native?.postMessage({ action: 'edit', id: tab.id, text, position: mode });
    }, [native, tab.id]);
    const editSource = useCallback(text => update(text, position), [update, position]);

    return (
        <>
            {native && <Tabs session={session} native={native} dirty={source !== tab.saved} />}
            <Toolbar
                position={position}
                onPosition={mode => update(source, mode)}
                canExpand={expandable.length > 0}
                allExpanded={allExpanded}
                onExpand={() => setExpanded(new Set(allExpanded ? [] : expandable))}
                synced={synced}
                onSync={toggleSync}
            />

            <SplitPane onScrollCapture={syncScroll} initialWidth={tab.split}
                onResize={width => native?.postMessage({ action: 'resize', id: tab.id, width })}
                left={
                    <CodeEditor ref={editor} tab={tab} source={source} mixed={mixed}
                        groups={groups} expanded={expanded} synced={synced} autoFocus={Boolean(native)}
                        onEnter={enterTab} onUpdate={onUpdate} onChange={editSource} />
                }
                right={
                    <OutputPanel ref={results} text={text} groups={groups} expanded={expanded}
                        onToggle={toggle} onReveal={revealSource} onUpdate={onUpdate} />
                }
            />
        </>
    );
}

export default App;
