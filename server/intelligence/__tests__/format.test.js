import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDocument } from '../format.js';

test('formatting keeps blank lines and empty sections between languages', async () => {
    const code = `# [Python]
x=1

# [Python]

# [JavaScript]
const y=2`;

    const formatted = await formatDocument(code, 'python', true);

    assert.equal(formatted, `# [Python]
x = 1

# [Python]

# [JavaScript]
const y = 2;`);
});

test('a broken second section rejects the whole formatting request', async () => {
    const code = '# [Python]\nx=1\n# [JavaScript]\nconst y =';
    await assert.rejects(formatDocument(code, 'python', true), SyntaxError);
});
