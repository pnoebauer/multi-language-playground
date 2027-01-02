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

test('a declaration after an evaluated expression reports its own document line', async () => {
    const [error] = await run('int z = 1;\n6 * 7;\nint bad = ;');
    assert.equal(error.error, true);
    assert.equal(error.line, 3);
});

test('an unfinished function cannot send the diagnostic outside the editor', async () => {
    const [error] = await run('int sum(int n) {');
    assert.equal(error.error, true);
    assert.equal(error.line, 1);
});
