import assert from 'node:assert/strict';
import test from 'node:test';
import { formatOutput } from '../formatOutput.js';

function printed(...events) {
    return { events };
}

test('a Python failure leaves later JavaScript results on their original lines', () => {
    const source = `# [Python]
slow()
# [JavaScript]
6 * 7`;
    const results = {
        python: { error: 'timeout', startLine: 2 },
        javascript: printed({ line: 4, text: '42' }),
    };

    const { text } = formatOutput(source, results);

    assert.deepEqual(text.split('\n'), ['', 'PY  Error: timeout', '', 'JS  42']);
});

test('a multiline print with a blank line still counts as one output', () => {
    const results = { python: printed({ line: 1, text: 'first\n\nlast' }) };

    const { groups } = formatOutput('print(message)', results);
    const print = groups.get(1);

    assert.equal(print.count, 1);
    assert.deepEqual(print.parts.map(part => part.value), ['first', '', 'last']);
});

test('two identical prints remain separate results', () => {
    const message = { line: 1, text: 'hello' };
    const { text } = formatOutput('repeat()', { javascript: printed(message, message) });

    assert.equal(text, 'JS  hello · hello');
});

const source = `def greet(name):
    print(name)
greet("Ada")
greet("Lin")`;
const greetings = { python: printed(
    { line: 2, call: 3, text: 'Ada' },
    { line: 2, call: 4, text: 'Lin' },
) };

test('source mode puts both greetings beside print in the order they ran', () => {
    const { text } = formatOutput(source, greetings, 'line');
    assert.deepEqual(text.split('\n'), ['', 'PY  Ada · Lin', '', '']);
});

test('call mode puts each greeting beside its own invocation', () => {
    const { text } = formatOutput(source, greetings, 'call');
    assert.deepEqual(text.split('\n'), ['', '', 'PY  Ada', 'PY  Lin']);
});

test('a runner failure stays visible even while editing the first line', () => {
    const failure = { python: { error: 'timeout' } };
    const { text } = formatOutput('slow()', failure, 'line', new Set(), 1);
    assert.equal(text, 'PY  Error: timeout');
});

test('collapsed greetings list both callers once beside the shared print', () => {
    const { groups } = formatOutput(source, greetings);
    const [first] = groups.get(2).parts;
    assert.equal(first.reference.label, 'Code line 2 · Call line 3, 4');
});

test('expanding greetings pairs each name with its own caller', () => {
    const { groups } = formatOutput(source, greetings, 'line', new Set([2]));
    const [ada, lin] = groups.get(2).parts;
    assert.equal(ada.reference.label, 'Code line 2 · Call line 3');
    assert.equal(lin.reference.label, 'Code line 2 · Call line 4');
});
