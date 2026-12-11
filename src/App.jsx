import { useState, useEffect } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';

import './App.css';

const starter = `# %% python
x = 10
y = 20
x + y
print("Hello from Python")

dictExample = { "a": 10, "b": 'test'}
print(dictExample)

# %% javascript
const answer = 6 * 7;
console.log("Hello from JavaScript", answer);
const obj = { c:20, b: 'test'};
console.log(obj);

// Try editing either section.
# %% python
[x * 2 for x in range(5)]
`;

function App() {
    const [source, setSource] = useState(starter);
    const [output, setOutput] = useState([]);

    useEffect(() => {
        async function run() {
            try {
                const response = await fetch('/run', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ source }),
                });

                const data = await response.json();
                if (!response.ok) throw new Error(data.error || 'Run failed.');

                const rows = [];

                for (const [language, result] of [
                    ['Python', data.python],
                    ['JavaScript', data.javascript],
                ]) {
                    if (!result) continue;

                    if (result.error) {
                        rows.push({ line: 0, language, text: result.error, error: true });
                        continue;
                    }

                    const parsed = JSON.parse(result.stdout || '{}');

                    for (const [line, values] of Object.entries(parsed.outputs || {})) {
                        for (const value of values) {
                            rows.push({ line: Number(line), language, text: value });
                        }
                    }
                }

                rows.sort((a, b) => a.line - b.line);
                setOutput(rows);
            } catch (error) {
                setOutput([{ line: 0, language: 'Error', text: error.message, error: true }]);
            }
        }

        run();
    }, [source]);

    return (
        <>
            <header>
                <h1>Polyglot Playground</h1>
                <span className="hint">Runs automatically as you type.</span>
            </header>

            <main>
                <CodeMirror value={source} height="100%" theme="dark" extensions={[javascript(), python()]} onChange={setSource} />

                <aside>
                    <h2>Output</h2>
                    {output.length ? (
                        output.map((row, index) => (
                            <div key={index} className={`result${row.error ? ' error' : ''}`}>
                                <div className="line">{row.line ? `L${row.line} · ${row.language}` : row.language}</div>
                                <div>{row.text}</div>
                            </div>
                        ))
                    ) : (
                        <div className="empty">Your results will appear here.</div>
                    )}
                </aside>
            </main>
        </>
    );
}

export default App;
