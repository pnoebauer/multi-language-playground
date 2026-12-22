import { linkedLine, linkSelection } from './editor/linkedLine.js';
import { EditorView } from '@codemirror/view';
import { SplitPane } from './editor/SplitPane.jsx';
import { useOutput } from './output/useOutput.js';
import { resultHighlights, preserveOutputLines } from './output/resultHighlights.js';
import { useState, useRef } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { editorExtensions } from './editor/playgroundLanguage.js';

import starter from '../examples/batch.txt?raw';
import './App.css';


const outputExtensions = [
    resultHighlights, preserveOutputLines, linkedLine,
    EditorView.contentAttributes.of({ tabindex: '0' }),
];

const sourceExtensions = [...editorExtensions, linkedLine];

function App() {
    const editor = useRef(null);
    const results = useRef(null);

    function onUpdate({ view, selectionSet, focusChanged, docChanged }) {
        if (docChanged && view === results.current?.view) {
            syncScroll({ target: editor.current?.view?.scrollDOM });
        }
        if (selectionSet || focusChanged || docChanged) {
            queueMicrotask(() => linkSelection(editor.current?.view, results.current?.view));
        }
    }

    const mirrored = useRef(new WeakMap());

    function syncScroll({ target }) {
        const left = editor.current?.view?.scrollDOM;
        const right = results.current?.view?.scrollDOM;
        const other = target === left ? right : target === right ? left : null;
        if (!other) return;

        // A scroll we just copied can arrive after the user moves the other pane.
        const copied = mirrored.current.get(target);
        mirrored.current.delete(target);
        if (target.scrollTop === copied || target.scrollTop === other.scrollTop) return;
        other.scrollTop = target.scrollTop;
        mirrored.current.set(other, other.scrollTop);
    }

    const [source, setSource] = useState(starter);
    const [position, setPosition] = useState('line');
    const output = useOutput(source, position);

    return (
        <>
            <header>
                <h1>Multi-language Playground</h1>
                <span className="hint">Runs automatically as you type.</span>
                <label className="output-title">
                    Output by
                    <select value={position} onChange={event => setPosition(event.target.value)}>
                        <option value="line">Source line</option>
                        <option value="call">Call site</option>
                    </select>
                </label>
            </header>

            <SplitPane onScrollCapture={syncScroll} left={
                <CodeMirror
                    basicSetup={{ foldGutter: false, codeFolding: false, tabSize: 4, autocompletion: false }}
                    value={source}
                    ref={editor}
                    className="source"
                    height="100%"
                    theme="dark"
                    extensions={sourceExtensions}
                    onUpdate={onUpdate}
                    onChange={setSource}
                />
            } right={
                <CodeMirror
                    ref={results}
                    onUpdate={onUpdate}
                    className="output"
                    aria-label="Output"
                    extensions={outputExtensions}
                    value={output}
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
