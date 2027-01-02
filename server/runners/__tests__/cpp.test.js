import test from 'node:test';
import assert from 'node:assert/strict';
import { runCpp } from '../cpp.js';

async function run(...programs) {
    const sections = programs.map((code, i) => ({ start: 10 * i + 1, lines: code.split('\n') }));
    const result = await runCpp(sections, new AbortController().signal, 2000);
    return JSON.parse(result.stdout).events;
}

test('a function printing several lines and a bare expression point to their own calls', async () => {
    const events = await run(
        'void count(int n) { for(int i=1; i<=n; ++i) std::cout << i << "\\n"; }\ncount(3);\n6 * 7;'
    );
    assert.deepEqual(events, [{ line: 2, text: '1\n2\n3' }, { line: 3, text: '42' }]);
});

test('compile diagnostics point to the original line and the next complete program runs', async () => {
    const [error, result] = await run('\nint x = 4;\nmissing(x);', '#include <iostream>\nint main(){ std::cout << 42; }');
    assert.equal(error.line, 3);
    assert.equal(error.error, true);
    assert.match(error.text, /missing/);
    assert.deepEqual(result, { line: 11, text: '42' });
});

test('a hung native program is stopped and a later section still runs', async () => {
    const [error, result] = await run('int main(){ for(;;) {} }', '6 * 7;');
    assert.equal(error.error, true);
    assert.match(error.text, /timed out/);
    assert.equal(result.text, '42');
});
