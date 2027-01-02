import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { localApi } from '../server.js';

const server = createServer(localApi);

function byLine(stdout) {
    const rows = {};
    for (const { line, text } of JSON.parse(stdout).events) (rows[line] ??= []).push(text);
    return rows;
}

before(async () => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
});
after(() => server.close());

function post(body, headers = {}) {
    return fetch('http://127.0.0.1:' + server.address().port + '/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body,
    });
}

for (const body of ['{', 'null', '{"source":3}']) {
    test('reject invalid request ' + body, async () => {
        const response = await post(body);
        assert.equal(response.status, 400);
        assert.ok((await response.json()).error);
    });
}

test('reject requests from unrelated browser origins', async () => {
    const response = await post('{}', { Origin: 'https://example.org' });
    assert.equal(response.status, 403);
});

test('reject plain text before parsing the request', async () => {
    const response = await post('{}', { 'Content-Type': 'text/plain' });
    assert.equal(response.status, 415);
});

async function run(source) {
    const response = await post(JSON.stringify({ source }));
    assert.equal(response.status, 200);
    return response.json();
}

for (const [language, marker, failure, error] of [
    ['python', 'py', '1/0', 'ZeroDivisionError'],
    ['python', 'py', 'if True', 'SyntaxError'],
    ['javascript', 'js', 'missing.total', 'ReferenceError'],
    ['javascript', 'js', 'const bad = ;', 'SyntaxError'],
]) {
    test(language + ' resumes after ' + error, async () => {
        const source = ['#%% ' + marker, failure, '#%% ' + marker, '7*6'];
        const data = await run(source.join('\n'));
        const outputs = byLine(data[language].stdout);
        assert.equal(outputs[2][0].split(':')[0], error);
        assert.deepEqual(outputs[4], ['42']);
    });
}

test('same variable name retains independent values across language switches', async () => {
    const data = await run(`#%% py
x = 7
#%% js
const x = 9;
#%% py
x
#%% js
x`);
    assert.deepEqual(byLine(data.python.stdout), { 6: ['7'] });
    assert.deepEqual(byLine(data.javascript.stdout), { 8: ['9'] });
});

for (const decorated of [false, true]) {
    for (const nested of [false, true]) {
        test(`Python ${decorated ? 'decorator' : 'wrapper'} with return in ${nested ? 'inner' : 'outer'} function`, async () => {
            const data = await run(`# [Python]
def dec_fct(fct):
    def wrapped_fct():
        print('******')
        fct()
        print('******---')
    ${nested ? '    ' : ''}return wrapped_fct

${decorated ? '@dec_fct' : ''}
def greet():
    print('hello')

t = ${decorated ? 'greet' : 'dec_fct(greet)'}
t()`);
            const outputs = byLine(data.python.stdout);
            if (nested) {
                assert.deepEqual(outputs[14], ["TypeError: 'NoneType' object is not callable"]);
            } else {
                assert.deepEqual(outputs[4], ['******']);
                assert.deepEqual(outputs[11], ['hello']);
                assert.deepEqual(outputs[6], ['******---']);
            }
        });
    }
}

async function comparePrograms(py, js, expected) {
    const result = await run('# [Python]\n' + py + '\n# [JavaScript]\n' + js);
    for (const [language, output] of Object.entries(result)) {
        assert.ok(!output.error, output.error);
        const events = JSON.parse(output.stdout).events;
        assert.deepEqual(events.map(event => event.text), expected, language);
    }
}

test('inherited methods, decorators and curried closures retain independent state', async () => {
    await comparePrograms(`def traced(fn):
    def wrapped(self, x):
        print("enter", x)
        return fn(self, x)
    return wrapped

def scale(a):
    return lambda b: a * b

class Base:
    def apply(self, x):
        return scale(3)(x)

class Child(Base):
    @traced
    def apply(self, x):
        return super().apply(x) + 1

item = Child()
item.apply(4)
item.apply(-2)`,
    `const traced = fn => function(x) {
    console.log("enter", x);
    return fn.call(this, x);
};
const scale = a => b => a * b;
class Base {
    apply(x) { return scale(3)(x); }
}
class Child extends Base {
    apply(x) { return super.apply(x) + 1; }
}
const item = new Child();
const apply = traced(item.apply).bind(item);
apply(4);
apply(-2);`, ['enter 4', '13', 'enter -2', '-5']);
});

test('breadth-first search visits cycles, duplicate edges and disconnected vertices once', async () => {
    await comparePrograms(`from collections import deque
graph = {0:[2,1,2], 1:[3], 2:[0,3], 3:[3], 4:[]}
def bfs(start):
    queue, seen = deque([start]), {start}
    while queue:
        v = queue.popleft()
        print(v)
        for w in graph[v]:
            if w not in seen:
                seen.add(w)
                queue.append(w)
bfs(0)
bfs(4)`,
    `const graph = new Map([[0,[2,1,2]], [1,[3]], [2,[0,3]], [3,[3]], [4,[]]]);
function bfs(start) {
    const queue = [start], seen = new Set(queue);
    for (const v of queue) {
        console.log(v);
        for (const w of graph.get(v)) if (!seen.has(w)) {
            seen.add(w);
            queue.push(w);
        }
    }
}
bfs(0);
bfs(4);`, ['0', '2', '1', '3', '4']);
});

test('recursive generator traverses a binary tree with empty branches', async () => {
    await comparePrograms(`def walk(tree):
    if tree:
        left, value, right = tree
        yield from walk(left)
        yield value
        yield from walk(right)
tree = ((None, 1, None), 2, ((None, 3, None), 4, None))
for value in walk(tree): print(value)`,
    `function* walk(tree) {
    if (tree) {
        const [left, value, right] = tree;
        yield* walk(left);
        yield value;
        yield* walk(right);
    }
}
const tree = [[null,1,null],2,[[null,3,null],4,null]];
for (const value of walk(tree)) console.log(value);`, ['1','2','3','4']);
});

test('sorting and binary search agree on 10000 signed values with duplicate keys', async () => {
    const input = Array.from({ length: 10000 }, (_, i) => i * 37 % 997 - 500);
    const expected = [-501, -20, 0, 490, 497].map(key => String(input.filter(x => x < key).length));
    await comparePrograms(`from bisect import bisect_left
items = sorted(i * 37 % 997 - 500 for i in range(10000))
for key in [-501, -20, 0, 490, 497]:
    print(bisect_left(items, key))`,
    `const items = Array.from({length:10000}, (_, i) => i * 37 % 997 - 500).sort((a,b) => a-b);
for (const key of [-501,-20,0,490,497]) {
    let lo = 0, hi = items.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (items[mid] < key) lo = mid + 1;
        else hi = mid;
    }
    console.log(lo);
}`, expected);
});

test('a thousand iterations preserve every event and its order', async () => {
    await comparePrograms('for i in range(1000): print(i * i)',
        'for (let i = 0; i < 1000; i++) console.log(i * i);',
        Array.from({ length: 1000 }, (_, i) => String(i * i)));
});

function algorithm(name, expected) {
    test(name + ' produces matching results in both languages', async () => {
        const source = readFileSync('examples/algorithms/' + name + '.playground', 'utf8');
        const results = await run(source);
        for (const language of ['python', 'javascript']) {
            const result = results[language];
            assert.ok(result?.stdout, result?.error);
            const { events } = JSON.parse(result.stdout);
            assert.deepEqual(events.map(event => event.text), expected.map(String), language);
        }
    });
}

algorithm('linked-list', ['8 2 -1 2', '2 -1 2 8', 0]);
algorithm('union-find', [7, 6, 5, 5, 5, 4]);
algorithm('trie', [5, 3, 2, 1, 0, 1]);
algorithm('shortest-path', [0, 3, 1, 3, -1]);
algorithm('queens', [1, 1, 0, 0, 2, 10, 4, 40, 92]);
algorithm('brackets', [1, 1, 0, 0, 0, 1]);
algorithm('fibonacci', [0, 1, '354224848179261915075', 102334155,
    '222232244629420445529739893461909967206666939096499764990979600', '354224848179261915075']);

test('direct Python output keeps its source line and leaves JavaScript results intact', async () => {
    const results = await run(`# [Python]
import sys
sys.stdout.write("hi")
# [JavaScript]
6 * 7`);

    assert.deepEqual(byLine(results.python.stdout)[3], ['hi', '2']);
    assert.deepEqual(byLine(results.javascript.stdout)[5], ['42']);
});

test('a native stdout write cannot corrupt either runner response', async () => {
    const results = await run(`# [Python]
import os
os.write(1, b"raw")
# [JavaScript]
console.log("done")`);

    assert.deepEqual(byLine(results.python.stdout)[2], ['raw']);
    assert.deepEqual(byLine(results.python.stdout)[3], ['3']);
    assert.deepEqual(byLine(results.javascript.stdout)[5], ['done']);
});

test('the Python runner keeps internal arguments out of user scripts', async () => {
    const result = await run('# [Python]\nimport sys\nsys.argv[1:]');
    assert.deepEqual(byLine(result.python.stdout)[3], ['[]']);
});

test('a Python process that exits without results leaves JavaScript running', async () => {
    const results = await run('# [Python]\nimport os\nos._exit(0)\n# [JavaScript]\n6 * 7');
    assert.match(results.python.error, /invalid results/);
    assert.deepEqual(byLine(results.javascript.stdout)[5], ['42']);
});

test('running totals retain independent class state in Python, JavaScript and C++', async () => {
    const source = readFileSync('examples/running-total.playground', 'utf8');
    const results = await run(source);
    for (const language of ['python', 'javascript', 'cpp']) {
        const rows = byLine(results[language].stdout);
        assert.deepEqual(Object.values(rows), [['3'], ['2'], ['7']], language);
        for (const line of Object.keys(rows)) assert.match(source.split('\n')[line - 1], /^total\.add/);
    }
});
