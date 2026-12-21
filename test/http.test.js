import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { server } from '../server.js';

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

function post(body) {
    return fetch('http://127.0.0.1:' + server.address().port + '/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
}

for (const body of ['{', 'null', '{"source":3}']) {
    test('reject invalid request ' + body, async () => {
        const response = await post(body);
        assert.equal(response.status, 400);
        assert.ok((await response.json()).error);
    });
}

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
