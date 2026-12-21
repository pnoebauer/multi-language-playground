import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { server } from '../server.js';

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
        const { outputs } = JSON.parse(data[language].stdout);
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
    assert.deepEqual(JSON.parse(data.python.stdout).outputs, { 6: ['7'] });
    assert.deepEqual(JSON.parse(data.javascript.stdout).outputs, { 8: ['9'] });
});
