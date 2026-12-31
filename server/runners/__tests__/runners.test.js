import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import process from 'node:process';

function byLine(stdout) {
    const rows = {};
    for (const { line, text } of JSON.parse(stdout).events) (rows[line] ??= []).push(text);
    return rows;
}

function execute(language, sections) {
    const python = language === 'python';
    const stdout = execFileSync(python ? 'python3' : process.execPath,
        [python ? 'server/runners/python.py' : 'server/runners/javascript.js'],
        { input: JSON.stringify(sections), timeout: 5000 });
    return byLine(stdout);
}

for (const language of ['python', 'javascript']) {
    test(language + ' preserves source offsets for a bare expression', () => {
        for (const start of [1, 12, 101]) {
            const result = execute(language, [{ start, code: '1*2' }]);
            assert.deepEqual(result, { [start]: ['2'] });
        }
    });

    test(language + ' shows strings both at the start and later in a section', () => {
        const code = '"hello"\n\n"world"';
        assert.deepEqual(execute(language, [{ start: 1, code }]), { 1: ["'hello'"], 3: ["'world'"] });
    });
}

test('Python preserves docstrings without emitting them as separate values', () => {
    const code = `class A:
    "class docs"
def f():
    "function docs"
    return 42
A.__doc__
f.__doc__`;
    assert.deepEqual(execute('python', [{ start: 1, code }]), {
        6: ["'class docs'"], 7: ["'function docs'"],
    });
});

test('all prints from one loop stay in order on the same line', () => {
    const code = 'for i in range(3): print(i)';
    assert.deepEqual(execute('python', [{ start: 1, code }]), { 1: ['0', '1', '2'] });
});

test('Python records expressions in class methods without name mangling', () => {
    const code = 'class Demo:\n    def run(self):\n        6 * 7\nDemo().run()';
    assert.deepEqual(execute('python', [{ start: 1, code }]), { 3: ['42'] });
});

for (const [language, code] of [
    ['python', '_record = 6\n__record = 7\n_record * __record'],
    ['javascript', 'const __record = 6;\nconst _record = 7;\n__record * _record'],
]) {
    test(language + ' leaves recorder-like variable names available', () => {
        assert.deepEqual(execute(language, [{ start: 1, code }]), { 3: ['42'] });
    });
}

test('recording leaves JavaScript strict mode in force', () => {
    const code = '"use strict";\nundeclaredValue = 7;';
    assert.match(execute('javascript', [{ start: 1, code }])[2][0], /^ReferenceError:/);
});

test('Python resumes after an exhausted generator without restarting the file', () => {
    const code = `items = iter([7])
next(items)
next(items)
class Later:
    value = 42
Later.value`;
    const rows = execute('python', [{ start: 1, code }]);
    assert.deepEqual(rows[2], ['7']);
    assert.match(rows[3][0], /^StopIteration: iterator exhausted/);
    assert.deepEqual(rows[6], ['42']);
});

for (const [language, cases] of [
    ['python', [
        ['bad = 1 / 0', 'ZeroDivisionError'],
        ['def fail():\n    return {}["missing"]\nfail()', 'KeyError'],
        ['for i in [1, 0, 2]:\n    print(1 / i)', 'ZeroDivisionError'],
        ['int("oops")', 'ValueError'],
    ]],
    ['javascript', [
        ['missing.property', 'ReferenceError'],
        ['function fail() { null.x; }\nfail();', 'TypeError'],
        ['for (const i of [1, 0, 2]) { if (!i) throw new RangeError(); }', 'RangeError'],
        ['throw "oops";', 'Error'],
    ]],
]) {
    for (const [failure, type] of cases) {
        test(language + ' continues after ' + failure.split('\n')[0], () => {
            const code = '6 * 7\n' + failure + '\n7 * 8';
            const rows = execute(language, [{ start: 3, code }]);
            assert.deepEqual(rows[3], ['42']);
            assert.ok(Object.values(rows).flat().some(text => text.startsWith(type + ':')));
            assert.deepEqual(rows[code.split('\n').length + 2], ['56']);
        });
    }
}

test('user exception handlers run before playground recovery', () => {
    const code = 'try:\n    1 / 0\nexcept ZeroDivisionError:\n    print("caught")';
    assert.deepEqual(execute('python', [{ start: 1, code }]), { 4: ['caught'] });
});

test('a failed JS declaration explains why later lines are skipped', () => {
    const code = 'const x = missing;\n42';
    assert.match(execute('javascript', [{ start: 1, code }])[1][0], /section stopped/);
});
