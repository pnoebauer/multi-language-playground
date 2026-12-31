import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze } from '../index.js';

test('JavaScript suggestions skip Python names but keep original line numbers', async () => {
    const code = `# [Python]
totalPython = 1
# [JavaScript]
const totalJS = 2;
# [Python]
totalOther = 3
# [JavaScript]
total`;

    const suggestions = await analyze(code, false);
    const totals = suggestions.filter(item => item.label.startsWith('total'));

    assert.deepEqual(totals.map(item => item.label), ['totalJS']);
    assert.match(totals[0].detail, /line 4$/);
});
