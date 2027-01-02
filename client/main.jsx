import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import starter from '../examples/batch.txt?raw';
import graph from '../examples/algorithms/reachability.playground?raw';
import outputs from '../examples/outputs.playground?raw';
import runningTotal from '../examples/running-total.playground?raw';
import welcome from '../examples/welcome.txt?raw';

const root = createRoot(document.getElementById('root'));
const native = window.playground ?? window.webkit?.messageHandlers?.workspace;
function render(session) {
    root.render(<StrictMode>
        <App session={session} native={native} />
    </StrictMode>);
}

if (native) {
    if (native.onTabs) native.onTabs(render);
    else window.showWorkspace = render;
    native.postMessage({ action: 'ready', example: welcome + "\n" + starter });
} else {
    const params = new URLSearchParams(location.search);
    const example = params.get('examples');
    const showOutputs = example === 'outputs';
    let text = example === 'graph' ? graph : showOutputs ? outputs
        : params.has('examples') ? welcome + "\n" + starter : '';
    if (example === 'total') text = runningTotal.trimEnd();
    if (example === 'algorithms') {
        const files = import.meta.glob('../examples/{cache,algorithms/*}.playground', { query: '?raw', import: 'default' });
        const { '../examples/cache.playground': cache, ...algorithms } = files;
        const programs = await Promise.all([cache, ...Object.values(algorithms)].map(load => load()));
        text = programs.join('\n');
    }
    render({ tabs: [{ id: 'browser', language: 'python', text, position: showOutputs ? 'call' : 'line' }], active: 0 });
}
